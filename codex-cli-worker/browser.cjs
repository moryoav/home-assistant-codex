// A bounded, observational HA browser. No click, evaluate, or arbitrary URL tool.
const { chromium } = require('playwright-core');
const { ResourcePolicy, createExternalFetcher } = require('./browser_resources.cjs');
const { BrowserPermissions, CommandTracker, LIMITS, raster, boundedResult } = require('./browser_permissions.cjs');

const MAX_FINDINGS = 40;
const MAX_FINDING_MESSAGE_LENGTH = 300;

const READ_MESSAGES = new Set([
  'get_config', 'get_states', 'get_services', 'auth/current_user', 'supported_features',
  'subscribe_entities', 'unsubscribe_events', 'ping',
  'lovelace/config', 'lovelace/dashboards/list', 'lovelace/resources',
  'lovelace/resources/list', 'frontend/get_themes', 'frontend/get_user_data',
  'frontend/get_translations', 'frontend/subscribe_extra_js', 'config/entity_registry/list',
  'frontend/subscribe_user_data', 'frontend/subscribe_system_data', 'recorder/info',
  'repairs/list_issues', 'brands/access_token', 'frontend/get_icons',
  'render_template', 'sensor/numeric_device_classes', 'weather/subscribe_forecast',
  'labs/subscribe', 'persistent_notification/subscribe', 'frontend/get_system_data', 'lovelace/info',
  'config/entity_registry/get_entries',
  'config/entity_registry/list_for_display', 'config/device_registry/list',
  'config/area_registry/list', 'config/floor_registry/list',
  'config/label_registry/list', 'config/category_registry/list',
  'history/history_during_period', 'recorder/statistics_during_period', 'recorder/statistic_during_period',
  'recorder/get_statistics_metadata', 'recorder/list_statistic_ids',
  'energy/get_prefs', 'energy/info', 'get_panels', 'manifest/list', 'camera/capabilities',
]);

/** Recognize bounded built-in predicates; Core still validates their values. */
function readOnlyCondition(condition) {
  let remaining = 512;
  const bounded = (value, depth = 0) => {
    if (--remaining < 0 || depth > LIMITS.depth) return false;
    if (typeof value === 'string') return value.length <= 4096;
    if (value && typeof value === 'object') return Object.values(value).every(item => bounded(item, depth + 1));
    return value === null || typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value));
  };
  const predicate = value => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
    const common = ['condition', 'alias', 'enabled'];
    if (['and', 'or', 'not'].includes(value.condition))
      return Object.keys(value).every(key => [...common, 'conditions'].includes(key)) &&
        Array.isArray(value.conditions) && value.conditions.every(predicate);
    const fields = value.condition === 'state' ? ['entity_id', 'state', 'attribute', 'for', 'match'] :
      value.condition === 'numeric_state' ? ['entity_id', 'attribute', 'above', 'below', 'value_template'] : null;
    return !!fields && Object.keys(value).every(key => [...common, ...fields].includes(key)) &&
      Object.hasOwn(value, 'entity_id') && (value.condition === 'state' ? Object.hasOwn(value, 'state') :
        Object.hasOwn(value, 'above') || Object.hasOwn(value, 'below'));
  };
  // Bound the whole value before serializing or traversing the predicate tree.
  return bounded(condition) && Buffer.byteLength(JSON.stringify(condition)) <= 16 * 1024 && predicate(condition);
}

/**
 * Return whether a known WebSocket read can run automatically, before checking
 * for an exact owner grant.
 */
function allowMessage(message) {
  if (!message || typeof message !== 'object' || Array.isArray(message)) return false;
  if (message.type === 'subscribe_condition')
    return Object.keys(message).every(key => ['id', 'type', 'condition'].includes(key)) && readOnlyCondition(message.condition);
  // These handlers only return configuration or listen for rotation events.
  // Reporting navigation results requires approval because it updates HA state.
  if (['knob_swipe_navigation/config', 'knob_swipe_navigation/subscribe_rotations'].includes(message.type))
    return Object.keys(message).every(key => ['id', 'type'].includes(key));
  // These custom_icons handlers only return active sets, icon lists, cached
  // icons, or one icon. Selection/download handlers remain blocked. Bound names
  // before forwarding because local icon handlers construct filesystem paths.
  if (message.type === 'custom_icons/activesets')
    return Object.keys(message).every(key => ['id', 'type'].includes(key));
  if (['custom_icons/list', 'custom_icons/icon_cache', 'custom_icons/icon'].includes(message.type)) {
    const icon = message.type === 'custom_icons/icon';
    return Object.keys(message).every(key => ['id', 'type', 'set', ...(icon ? ['icon'] : [])].includes(key)) &&
      typeof message.set === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(message.set) &&
      (!icon || (typeof message.icon === 'string' && message.icon.length <= 256 && /^[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*$/.test(message.icon)));
  }
  if (message.type === 'subscribe_events') return new Set([
    'state_changed', 'themes_updated', 'panels_updated', 'lovelace_updated',
    'entity_registry_updated', 'device_registry_updated', 'area_registry_updated',
    'floor_registry_updated', 'label_registry_updated', 'category_registry_updated',
    'services_updated', 'service_registered', 'service_removed', 'core_config_updated', 'component_loaded',
    'repairs_issue_registry_updated',
  ]).has(message.event_type);
  return READ_MESSAGES.has(message.type);
}

/**
 * Return whether the dashboard may send an HTTP request to Home Assistant: a
 * same-origin GET or HEAD for the frontend's files, files under /local or
 * /hacsfiles, the dashboard page itself, or one of a few read-only API paths.
 */
function allowRequest(url, origin, method, dashboardPath) {
  if (url.origin !== origin || !['GET', 'HEAD'].includes(method)) return false;
  if (/%|\\/.test(url.pathname)) return false;
  // No arbitrary API GETs: integrations can have state-changing GET handlers.
  if (url.pathname.startsWith('/api/')) {
    return /^\/api\/(onboarding|config|states(?:\/[a-z0-9_.]+)?|calendars\/calendar\.[a-z0-9_]+|history\/period(?:\/[0-9T:Z.+-]+)?|camera_proxy\/[a-z0-9_.]+|image\/serve\/[a-f0-9]{32}\/(?:256x256|512x512|original))$/.test(url.pathname);
  }
  return /^\/(frontend_latest|frontend_es5|static|local|hacsfiles)\//.test(url.pathname)
    || (dashboardPath && url.pathname === dashboardPath)
    || url.pathname === '/';
}

/** Take the pathname only. Source URLs can carry credentials and signed query parameters. */
function scriptPath(value) {
  try {
    const url = new URL(value);
    if (['http:', 'https:'].includes(url.protocol) && url.pathname.length <= LIMITS.path_length)
      return url.pathname;
  } catch (_) { /* The browser may omit a URL or supply an opaque location. */ }
  return null;
}

/** Normalize script error text before grouping or reporting it. */
function scriptErrorMessage(text) {
  // Apply the worker's labeled credential redactions before this text becomes a grouping key.
  const safe = text
    // Scan each scheme-character run once. Keep punctuation that precedes the scheme.
    .replace(/(?<![a-z0-9+.-])([0-9+.-]*)([a-z][a-z0-9+.-]*:\/\/\S+)|(?<![\w/])\/\/\S+/gi,
      (url, prefix, absolute) => `${prefix ?? ''}${scriptPath(absolute ?? `https:${url}`) || '[URL]'}`)
    .replace(/(authorization:\s*bearer\s+)[A-Za-z0-9._~+/=-]+/gi, '$1[redacted]')
    .replace(/((?:api[_-]?key|token)['"\s:=]+)[A-Za-z0-9._~+/=-]{16,}/gi, '$1[redacted]');
  const message = safe.length <= 3 || safe === 'Object' ? `Unspecified dashboard script error (${safe})` : safe;
  return message.slice(0, MAX_FINDING_MESSAGE_LENGTH);
}

/** Keep only a validated pathname and one-based coordinates for each frame. */
function scriptLocation(url, line, column) {
  const pathname = scriptPath(url);
  if (!pathname || !Number.isSafeInteger(line) || line < 1 || !Number.isSafeInteger(column) || column < 1)
    return null;
  return { pathname, line, column };
}

/** Keep the reported source plus up to four distinct source locations in total. */
function scriptLocations(location, stack = '') {
  const first = scriptLocation(location.url, location.line + 1, location.column + 1);
  const locations = first ? [first] : [];
  if (typeof stack !== 'string') return locations;
  for (const row of stack.slice(0, 8192).split('\n')) {
    const frame = /^at (?:[^(]*\()?(https?:\/\/\S+):(\d+):(\d+)\)?$/i.exec(row.trim());
    if (!frame) continue;
    const next = scriptLocation(frame[1], Number(frame[2]), Number(frame[3]));
    if (next && !locations.some(item => item.pathname === next.pathname && item.line === next.line && item.column === next.column))
      locations.push(next);
    if (locations.length >= 4) break;
  }
  return locations;
}

/** Collect Chromium's own preview of an uncaught object without evaluating it in the page. */
async function watchObjectExceptions(context, page, onException) {
  try {
    const session = await context.newCDPSession(page);
    session.on('Runtime.exceptionThrown', ({exceptionDetails: {exception, stackTrace}}) => {
      if (exception?.description !== 'Object') return;
      const frames = stackTrace?.callFrames.slice(0, 4) ?? [];
      if (!frames.length) return;
      const properties = exception.preview?.properties ?? [];
      /** Read a complete scalar field since a preview can abbreviate a credential-bearing URL. */
      const field = name => {
        const value = properties.find(prop => prop.name === name &&
          (prop.type === 'string' || (name === 'code' && prop.type === 'number')))?.value;
        return typeof value === 'string' && !value.includes('\u2026') ? value.trim() : undefined;
      };
      const message = field('message');
      const code = field('code');
      const {url, lineNumber, columnNumber} = frames[0];
      onException({url, line: lineNumber, column: columnNumber}, {
        message: code ? `${message || 'Dashboard script error'} (${code})` : message,
        locations: frames.map(({url, lineNumber, columnNumber}) =>
          scriptLocation(url, lineNumber + 1, columnNumber + 1)).filter(Boolean),
      });
    });
    await session.send('Runtime.enable');
  } catch (_) { /* Playwright still reports errors if this optional session cannot open. */ }
}

/**
 * Load a Home Assistant dashboard in headless Chromium at a desktop and a
 * mobile size and save a screenshot of each. Requests and WebSocket messages
 * from the page pass only if the rules above and the resource policy allow
 * them, and the real access token never reaches the page scripts. Returns the
 * screenshots with the errors, blocked items, and findings; the status is
 * unavailable, with the stage reached, when the capture could not finish.
 * Throws for an invalid origin or dashboard path.
 */
async function inspect(input) {
  const target = new URL(input.url);
  const origin = target.origin;
  if (!['http:', 'https:'].includes(target.protocol) || target.username || target.password || origin.includes(','))
    throw Error('Invalid Home Assistant origin');
  if (!/^\/[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)?\/?$/.test(input.path)) throw Error('Invalid dashboard path');
  // Core's WebSocket is opened with Node's built-in client (Node.js 22 or newer).
  if (typeof WebSocket !== 'function')
    return { status: 'unavailable', stage: 'launch', message: 'Dashboard verification needs Node.js 22 or newer for its Home Assistant connection.' };
  const errors = 'errors', blocked = 'blocked', screenshots = [];
  const findings = new Map();
  let nextFindingOrder = 0;
  // Share the condition limit across sockets so opening another cannot bypass it.
  const conditionBudget = {active: 0, limit: LIMITS.condition_subscriptions};
  let omitted = 0;
  const policy = new ResourcePolicy(origin, input.resources);
  const permissions = new BrowserPermissions(input.permissions);
  let mapToken;
  // Core connections opened for the current page; closed with it.
  const upstreams = new Set();
  const closeUpstreams = () => {
    for (const socket of [...upstreams]) try { socket.close(); } catch (_) { /* Already closing. */ }
    upstreams.clear();
  };
  const fetchExternal = createExternalFetcher(policy);
  const blockedURLs = new Set();
  /** Name a resource by its path, preceded by the host when it is external. */
  const resourceLabel = url => `${url.origin === origin ? '' : url.host}${url.pathname}`;
  let stage = 'launch';
  let browser, activePage, activeViewport;
  const objectErrors = new Map();
  let priorExactObjectSources = new Set();
  let priorShownObjectSources = new Map();
  let newObjectSources = 0;
  let extraRepeatedObjectSources = 0;
  const newObjectPreviews = new Set();
  /** Use the same identity for reported findings and their deferred previews. */
  const findingKey = (kind, message, details) => JSON.stringify([kind, message, details]);
  /**
   * Record a bounded message, its occurrences, and the viewports where it appeared.
   * Deferred object errors have their own capture limit and can precede later findings.
   */
  const add = (list, value, kind = list === errors ? 'dashboard' : 'policy', details = {}, count = 1, deferredOrder) => {
    const message = String(value).slice(0, MAX_FINDING_MESSAGE_LENGTH);
    const key = findingKey(kind, message, details);
    const order = deferredOrder ?? nextFindingOrder++;
    let record = findings.get(key);
    if (!record) {
      if (deferredOrder === undefined && findings.size >= MAX_FINDINGS) { omitted += count; return; }
      record = {list, order, finding: {kind, message, count: 0, viewports: [], ...details}};
      findings.set(key, record);
    }
    record.order = Math.min(record.order, order);
    const {finding} = record;
    finding.count += count;
    if (activeViewport && !finding.viewports.includes(activeViewport.name)) finding.viewports.push(activeViewport.name);
  };
  /** Report the decision that kept a request from reaching Home Assistant. */
  const reportBlocked = (label, decision, kind = 'policy') => {
    const message = decision.reason ? `${label}. ${decision.reason}` : label;
    // The worker confirms whether the candidate made it into the final review list.
    // Group optional diagnostics so repeated log variants don't crowd out other findings.
    const details = decision.status !== 'held' ? { permission_status: 'unavailable' }
      : kind === 'diagnostic' ? {} : { permission_id: decision.id };
    add(kind === 'diagnostic' ? null : blocked, message, kind, details);
  };
  /** Record a sanitized error message with its source locations. */
  const addScriptError = (message, locations, count = 1, order) => {
    add(errors, message, 'dashboard', { script_locations: locations }, count, order);
  };
  const unspecifiedObjectError = scriptErrorMessage('Object');

  /** Count both streams by source and retain only distinct preview details. */
  const recordObjectError = (location, details) => {
    const key = JSON.stringify([location.url, location.line, location.column]);
    let group = objectErrors.get(key);
    if (!group) {
      const [shownSource] = scriptLocations(location);
      const sourceKey = shownSource ? JSON.stringify(shownSource) : key;
      // Reserve the exact URL and the first alternate URL for each previous source.
      // Further variants can share a bounded overflow pool after new sources fill up.
      if (!priorExactObjectSources.has(key)) {
        if (priorShownObjectSources.get(sourceKey)) priorShownObjectSources.set(sourceKey, false);
        else if (newObjectSources < MAX_FINDINGS) newObjectSources++;
        else if (extraRepeatedObjectSources < MAX_FINDINGS && priorShownObjectSources.has(sourceKey)) extraRepeatedObjectSources++;
        else {
          if (!details) addScriptError(unspecifiedObjectError, scriptLocations(location));
          return;
        }
      }
      group = {location, sourceKey, reports: 0, previewCount: 0, previews: new Map()};
      objectErrors.set(key, group);
    }
    const order = nextFindingOrder++;
    if (!details) {
      group.firstOrder ??= order;
      group.reports++;
      return;
    }
    group.previewCount++;
    const normalized = {message: scriptErrorMessage(details.message || 'Object'), locations: details.locations};
    const signature = findingKey('dashboard', normalized.message, {script_locations: normalized.locations});
    const preview = group.previews.get(signature);
    const alreadyRetained = findings.has(signature) || newObjectPreviews.has(signature);
    if (preview) preview.count++;
    else if (alreadyRetained || newObjectPreviews.size < MAX_FINDINGS) {
      group.previews.set(signature, {...normalized, count: 1, order});
      if (!alreadyRetained) newObjectPreviews.add(signature);
    } else group.firstDiscardedOrder ??= order;
  };

  /** Use previews only where the page session accounts for every report at that source. */
  const flushObjectErrors = () => {
    const exactSources = new Set(), shownSources = new Map();
    for (const [key, group] of objectErrors) {
      if (group.reports) {
        exactSources.add(key);
        shownSources.set(group.sourceKey, true);
      }
      let remaining = group.reports;
      let fallbackOrder = group.firstOrder;
      // Playwright also reports errors from workers, which can share a source
      // with the page but are absent from the page's DevTools session.
      if (group.reports === group.previewCount) {
        let first = true;
        for (const preview of group.previews.values()) {
          const order = first ? group.firstOrder : Math.max(group.firstOrder, preview.order);
          addScriptError(preview.message, preview.locations, preview.count, order);
          first = false;
          remaining -= preview.count;
        }
        if (group.firstDiscardedOrder !== undefined)
          fallbackOrder = Math.max(fallbackOrder, group.firstDiscardedOrder);
      }
      if (remaining) addScriptError(unspecifiedObjectError, scriptLocations(group.location), remaining, fallbackOrder);
    }
    objectErrors.clear();
    priorExactObjectSources = exactSources;
    priorShownObjectSources = shownSources;
    newObjectSources = 0;
    extraRepeatedObjectSources = 0;
    newObjectPreviews.clear();
  };
  /** Keep the earliest findings even when object details were collected later. */
  const evidence = () => {
    const ordered = [...findings.values()].sort((left, right) => left.order - right.order);
    const kept = ordered.slice(0, MAX_FINDINGS);
    const messages = list => [...new Set(kept.filter(record => record.list === list).map(record => record.finding.message))];
    return {
      errors: messages(errors), blocked: messages(blocked), findings: kept.map(record => record.finding),
      findings_omitted: ordered.slice(MAX_FINDINGS).reduce((total, record) => total + record.finding.count, omitted),
      ...permissions.evidence(),
    };
  };
  const policyNote = result => result.blocked.length
    ? ' Some requests could not run in the inspection browser. See the findings for details.' : '';
  try {
    browser = await chromium.launch({
      executablePath: process.env.HA_BROWSER_EXECUTABLE || '/usr/bin/chromium-browser',
      headless: true,
      args: ['--disable-dev-shm-usage', '--disable-background-networking', '--renderer-process-limit=2', '--js-flags=--max-old-space-size=192',
        // Intercepted pages need local-network permission for their WebSocket.
        // Chromium only grants it to secure contexts. Scope the HTTP exception
        // to the broker-selected Core origin, never all sites or network checks.
        ...(target.protocol === 'http:' ? [`--unsafely-treat-insecure-origin-as-secure=${origin}`] : [])],
      // The app already runs as root in a confined container. See VERIFICATION.md.
      chromiumSandbox: false,
    });
    stage = 'context';
    const context = await browser.newContext({ serviceWorkers: 'block', acceptDownloads: false });
    context.on('weberror', event => {
      if (event.page() !== activePage) return;
      const error = event.error();
      const location = event.location();
      if (error.message === 'Object' && !error.stack) recordObjectError(location);
      else addScriptError(scriptErrorMessage(error.message), scriptLocations(location, error.stack));
    });
    // Intercepted documents need explicit local access on recent Chromium.
    // Authenticated HTTP and WebSocket traffic remains restricted to Core.
    stage = 'permissions';
    await context.grantPermissions(['local-network-access'], { origin });
    stage = 'routing';
    await context.route('**/*', async route => {
      const req = route.request(), url = new URL(req.url());
      if (policy.remote(url, req.method(), req.resourceType())) {
        try {
          const response = await fetchExternal(url, req.method(), req.resourceType());
          return await route.fulfill(response);
        } catch (error) {
          add(blocked, `External resource ${resourceLabel(url)}: ${error.message}`, 'resource');
          if (blockedURLs.size < 256) blockedURLs.add(url.href);
          return route.abort('blockedbyclient').catch(() => {});
        }
      }
      if (!allowRequest(url, origin, req.method(), input.path) && !policy.local(url, req.method(), req.resourceType())) {
        const decision = permissions.http(url, origin, req.method(), activeViewport?.name);
        if (decision.status !== 'allowed') {
          reportBlocked(`${req.method()} ${resourceLabel(url)}`, decision, 'resource');
          if (blockedURLs.size < 256) blockedURLs.add(url.href);
          return route.abort('blockedbyclient').catch(() => {});
        }
      }
      // Fetch without redirects: Playwright does not re-route redirect hops.
      const headers = { ...req.headers() };
      if (url.pathname.startsWith('/api/') && headers.authorization === 'Bearer verification-session')
        headers.authorization = `Bearer ${input.access_token}`;
      const fetchURL = new URL(url);
      if (raster(url)) {
        if (fetchURL.searchParams.get('token') === 'verification-map-session') {
          if (!mapToken) return route.abort('blockedbyclient').catch(() => {});
          fetchURL.searchParams.set('token', mapToken);
        }
        if (headers['x-map-tiles-token'] === 'verification-map-session') {
          if (!mapToken) return route.abort('blockedbyclient').catch(() => {});
          headers['x-map-tiles-token'] = mapToken;
        }
      }
      let response;
      try {
        response = await route.fetch({ url: fetchURL.href, headers, maxRedirects: 0, timeout: 15000 });
        if (response.status() >= 300 && response.status() < 400) {
          reportBlocked(`Redirect ${url.pathname}`, { status: 'unavailable', reason: 'The inspection browser does not follow redirects.' }, 'resource');
          if (blockedURLs.size < 256) blockedURLs.add(url.href);
          return await route.abort('blockedbyclient');
        }
        if ((response.headers()['content-type'] || '').startsWith('text/css'))
          policy.cssDependencies(await response.body(), url);
        return await route.fulfill({ response });
      } catch (_) {
        add(errors, `Request failed ${url.pathname}`, 'resource');
        await route.abort('failed').catch(() => {});
      } finally {
        // Playwright retains fetched bodies until context close unless disposed.
        // Wait for delivery before releasing them, including failed/redirected requests.
        await response?.dispose().catch(() => {});
      }
    });
    await context.routeWebSocket('**/*', route => {
      const url = new URL(route.url());
      if (url.host !== new URL(origin).host || url.pathname !== '/api/websocket' ||
          url.protocol !== (origin.startsWith('https:') ? 'wss:' : 'ws:')) {
        reportBlocked(`WebSocket ${resourceLabel(url)}`, { status: 'unavailable', reason: 'The inspection browser can connect only to the Home Assistant WebSocket API.' });
        route.close().catch(() => {}); return;
      }
      // Open Core's socket here in Node. Playwright's connectToServer() opens it
      // inside the page, where page scripts could read raw frames, capture the
      // real access token and send commands that bypass these checks.
      const upstream = new WebSocket(url.href);
      upstream.binaryType = 'arraybuffer';
      upstreams.add(upstream);
      const commands = new CommandTracker(1000, conditionBudget);
      const pending = [];
      let authenticated = false, closed = false;
      /** Send to Core once it is connected; nothing is sent after either side closes. */
      const toCore = data => {
        if (closed) return;
        if (upstream.readyState === WebSocket.OPEN) upstream.send(data);
        else pending.push(data);
      };
      /** Close both sides, recording why the controller ended the connection. */
      const closeBoth = (reason, kind = 'home_assistant') => {
        if (closed) return;
        closed = true;
        commands.close();
        add(errors, `Dashboard connection closed: ${reason}`, kind);
        route.close({ code: 4008, reason: 'Blocked by dashboard verification' }).catch(() => {});
        try { upstream.close(); } catch (_) { /* Already closing. */ }
      };
      upstream.addEventListener('open', () => {
        for (const data of pending.splice(0)) upstream.send(data);
      });
      upstream.addEventListener('error', () => {
        if (!closed) add(errors, 'Home Assistant WebSocket connection failed', 'home_assistant');
      });
      upstream.addEventListener('close', () => {
        upstreams.delete(upstream);
        if (closed) return;
        closed = true;
        commands.close();
        route.close().catch(() => {});
      });
      upstream.addEventListener('message', event => {
        if (closed) return;
        if (typeof event.data !== 'string') return closeBoth('Home Assistant sent an unsupported frame');
        let parsed;
        try { parsed = JSON.parse(event.data); } catch (_) { return closeBoth('Home Assistant sent an invalid frame'); }
        const messages = Array.isArray(parsed) ? parsed : [parsed];
        // Validate the whole frame and scrub token responses before anything
        // else; unexpected frames close the connection and are never forwarded.
        if (messages.some(message => !message || typeof message !== 'object' || Array.isArray(message)))
          return closeBoth('Home Assistant sent an invalid frame');
        let outgoing = event.data;
        for (const message of messages) {
          if (message.type !== 'result' || !message.success || commands.type(message.id) !== 'map_tiles/access_token') continue;
          if (typeof message.result?.token === 'string') mapToken = message.result.token;
          else add(errors, 'Home Assistant returned an unexpected map token response', 'home_assistant');
          message.result = { token: 'verification-map-session' };
          outgoing = JSON.stringify(parsed);
        }
        for (const message of messages) {
          const type = commands.type(message.id);
          if (message.type === 'result' && message.success &&
              ['lovelace/resources', 'lovelace/resources/list'].includes(type) && Array.isArray(message.result))
            for (const resource of message.result.slice(0, 256)) policy.register(resource?.url);
          if (message.type === 'result' && message.success === false) {
            const denied = message.error?.code === 'unauthorized';
            add(errors, `Home Assistant ${type || 'request'}: ${message.error?.code || 'error'}${denied
              ? '. Home Assistant denied access for the read-only browser account.' : ''}`, 'home_assistant',
            denied ? { permission_status: 'rejected' } : {});
          }
          commands.settle(message);
        }
        route.send(outgoing);
      });
      route.onClose(() => {
        if (closed) return;
        closed = true;
        commands.close();
        try { upstream.close(); } catch (_) { /* Already closing. */ }
      });
      route.onMessage(raw => {
        if (closed) return;
        let message;
        try { message = JSON.parse(String(raw)); } catch (_) { return closeBoth('the dashboard sent an invalid message', 'dashboard'); }
        if (!message || typeof message !== 'object' || Array.isArray(message))
          return closeBoth('the dashboard sent an invalid message', 'dashboard');
        const service = message.type === 'call_service' && typeof message.domain === 'string' && typeof message.service === 'string' &&
          /^[a-z_]+$/.test(message.domain) && /^[a-z_]+$/.test(message.service)
          ? `${message.domain}.${message.service}` : '';
        const diagnostic = ['system_log.write', 'persistent_notification.create'].includes(service);
        if (message.type === 'auth' && !authenticated) {
          authenticated = true;
          toCore(JSON.stringify({ type: 'auth', access_token: input.access_token }));
          return;
        }
        // Only offer requests that can be forwarded with this connection's ID and resource limits.
        const refusal = authenticated ? commands.refusal(message) : 'The dashboard must connect to Home Assistant first';
        const automatic = !refusal && allowMessage(message);
        const decision = refusal ? { status: 'unavailable', reason: `${refusal}.` }
          : automatic ? { status: 'allowed' } : permissions.message(message, activeViewport?.name, diagnostic);
        if (decision.status === 'allowed') {
          commands.accept(message);
          // Forward the parsed fields used for exact approval matching.
          toCore(automatic ? String(raw) : JSON.stringify(message));
          return;
        }
        const type = typeof message.type === 'string' && /^[a-z0-9_/]{1,160}$/.test(message.type) ? message.type : 'request';
        const event = type === 'subscribe_events' && typeof message.event_type === 'string' &&
          /^[a-z0-9_.-]{1,80}$/.test(message.event_type) ? message.event_type : '';
        const target = service || event;
        reportBlocked(`WebSocket ${type}${target ? ` (${target})` : ''}`, decision, diagnostic ? 'diagnostic' : 'policy');
        const explanation = decision.status === 'held' ? 'This request needs approval.' : `${decision.reason} Approval is unavailable.`;
        if (Number.isInteger(message.id)) route.send(JSON.stringify({
          id: message.id, type: 'result', success: false,
          error: { code: refusal?.includes('ID') ? 'id_reuse' : 'unauthorized', message: `Blocked by dashboard verification: ${explanation}` },
        }));
      });
    });
    // The frontend sees only a placeholder. The controller substitutes the real
    // short-lived token on the authenticated WebSocket, never in page scripts.
    await context.addInitScript(() => {
      window.externalApp = {
        /** Answer the frontend's token request with the placeholder token. */
        getExternalAuth: raw => {
          const options = JSON.parse(raw);
          if (options.callback === 'externalAuthSetToken')
            window.externalAuthSetToken(true, { access_token: 'verification-session', expires_in: 180 });
        },
        /** Confirm a token revocation to the frontend. */
        revokeExternalAuth: () => window.externalAuthRevokeToken?.(true),
      };
    });
    for (const [name, width, height] of [['desktop', 1440, 1000], ['mobile', 390, 844]]) {
      const page = await context.newPage();
      activePage = page;
      activeViewport = {name, width, height};
      await page.setViewportSize({ width, height });
      await watchObjectExceptions(context, page, (location, details) => {
        if (page === activePage) recordObjectError(location, details);
      });
      page.on('console', msg => {
        if (msg.type() !== 'error') return;
        const text = msg.text();
        // HTTP and failed-request events below provide the URL/status instead.
        if (text.startsWith('Failed to load resource:')) return;
        if (/Blocked by dashboard verification/.test(text) && /system log|notification/i.test(text))
          add(null, 'Dashboard diagnostic logging or notification was blocked', 'diagnostic');
        else addScriptError(scriptErrorMessage(text), scriptLocations(msg.location()));
      });
      page.on('requestfailed', req => {
        if (!blockedURLs.has(req.url()))
          add(errors, `Resource failed ${resourceLabel(new URL(req.url()))}: ${req.failure()?.errorText || 'network error'}`, 'resource');
      });
      page.on('response', response => {
        if (response.status() >= 400) {
          const url = new URL(response.url());
          const fromCore = url.origin === origin && url.pathname.startsWith('/api/');
          const denied = fromCore && [401, 403].includes(response.status());
          add(errors, `HTTP ${response.status()} ${resourceLabel(url)}`, fromCore ? 'home_assistant' : 'resource',
            denied ? { permission_status: 'rejected' } : {});
        }
      });
      stage = 'navigation';
      await page.goto(`${origin}${input.path}?external_auth=1`, { waitUntil: 'domcontentloaded', timeout: 30000 });
      stage = 'authentication';
      await page.waitForFunction(() => {
        const ha = document.querySelector('home-assistant');
        return Boolean(ha?.hass?.connection && ha?.hass?.user);
      }, { }, { timeout: 20000 });
      stage = 'dashboard';
      await page.locator('hui-view, hui-panel-view, hui-sections-view, hui-masonry-view').first().waitFor({ timeout: 20000 });
      await page.waitForLoadState('networkidle', {timeout: 6000}).catch(() => {});
      await page.evaluate(() => Promise.race([document.fonts.ready, new Promise(resolve => setTimeout(resolve, 3000))]));
      await page.waitForTimeout(1500);
      const requestedPath = input.path.replace(/\/$/, '');
      const actualPath = new URL(page.url()).pathname.replace(/\/$/, '');
      if (actualPath !== requestedPath && !(requestedPath.split('/').length === 2 && actualPath.startsWith(requestedPath + '/'))) {
        add(errors, 'Home Assistant redirected to a different dashboard or view');
      }
      const layout = await page.evaluate(() => {
        const messages = [];
        /** Collect visible error card messages, shadow roots included. */
        function visit(root) {
          for (const el of root.querySelectorAll('*')) {
            if (el.localName === 'hui-error-card' && el.checkVisibility({visibilityProperty: true, opacityProperty: true}))
              messages.push(String(el._config?.message || el._config?.error || el.textContent.trim() || 'Dashboard error card').slice(0, 300));
            if (el.shadowRoot) visit(el.shadowRoot);
          }
        }
        visit(document);
        return { error_cards: messages.slice(0, 20), document_overflow: document.documentElement.scrollWidth > innerWidth };
      });
      for (const error of layout.error_cards) add(errors, error);
      const file = `${input.directory}/${name}.png`;
      await page.screenshot({ path: file, fullPage: false, timeout: 10000 });
      screenshots.push({ name, file, width, height, ...layout });
      await page.close();
      activePage = undefined;
      flushObjectErrors();
      closeUpstreams();
    }
    await context.close();
    const result = evidence();
    return boundedResult({ status: result.errors.length || result.blocked.length || result.findings_omitted ? 'issues' : 'captured', ...result, screenshots,
      message: 'Screenshots captured for visual inspection. This is not proof of correct layout or automation behavior.' + policyNote(result) });
  } catch (_) {
    if (activePage && !activePage.isClosed()) {
      try {
        const file = `${input.directory}/${activeViewport.name}.png`;
        await activePage.screenshot({path: file, timeout: 5000});
        screenshots.push({...activeViewport, file});
      } catch (_) { /* The page may already have crashed. */ }
    }
    flushObjectErrors();
    const result = evidence();
    return boundedResult({ status: 'unavailable', stage, ...result, screenshots,
      message: `Dashboard verification could not finish during ${stage}.` + policyNote(result) });
  } finally {
    closeUpstreams();
    await browser?.close();
  }
}

if (require.main === module) {
  let input = '', inputBytes = 0;
  // The worker checks the same shared limit before it starts the controller.
  // This is independent of the 64 KiB output cap.
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', data => {
    inputBytes += Buffer.byteLength(data);
    if (inputBytes > LIMITS.controller_input_bytes) process.exit(2);
    input += data;
  });
  process.stdin.on('end', async () => {
    let output, code = 0;
    try { output = JSON.stringify(await inspect(JSON.parse(input))); }
    catch (_) {
      output = JSON.stringify({ status: 'unavailable', message: 'Browser verification could not load the dashboard. Check local access, authentication, browser availability, and dashboard permissions.' });
      code = 1;
    }
    // Exit once the result is written, so a Core socket still closing cannot keep the controller alive.
    process.stdout.write(`${output}\n`, () => process.exit(code));
  });
}
module.exports = { allowRequest, allowMessage, inspect };
