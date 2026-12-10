# Codex CLI Worker

This app runs Codex CLI tasks against the Home Assistant config folder mounted at `/config`.

## Copying responses

Choose **Copy response** below any answer in the chat, including a saved answer.
It copies the summary, details, and any question as original Markdown, preserving
code fences, links, and YAML indentation. Images, activity logs, and separate
configuration, backup, and verification cards are not included.

The browser first tries its Clipboard API, then selection-based copying for
environments such as local HTTP. If both are unavailable or denied, the response
opens in a read-only dialog with all text selected. Use Ctrl+C / Cmd+C or the
browser's Copy action. **Select all** selects it again on touch devices. A
**Copied!** confirmation appears only after automatic copying succeeds.

## Dashboard browser verification

**Codex can open your dashboards in a real browser and inspect desktop and mobile
screenshots while working on a change.** It can review the layout and revise its
work. Screenshots and findings appear with the conversation, including missing
cards, failed resources, and browser errors.

For example, ask: **"Inspect `/lovelace/home` on desktop and mobile, show me
screenshots, and report any layout or card errors."** Replace the path with your
dashboard view. Saved storage dashboards also get automatic captures of the first
views that fit the task's remaining time. Request other views and YAML dashboards
explicitly. Automatic captures after the answer are labeled separately from
screenshots Codex inspected during the task.

Browser sign-in uses a temporary, local, read-only identity, without a Home
Assistant password or manually created token. Tasks can also fetch fresh entity
states, read Core logs, and check configuration. See [verification tools,
authentication, screenshots, and limits](VERIFICATION.md).

Dashboard captures load integrations' registered static assets and supported
public HTTPS scripts, styles, fonts, and images. Update **both** the app and
integration together, then restart Home Assistant, to use the current resource
and permission support. Repeated findings are grouped by cause and viewport.
The browser holds unfamiliar reviewable commands for owner approval. Approved
commands run as the inspection account and can have side effects. See the
[browser approval rules](VERIFICATION.md#approving-additional-browser-requests).

With the app and integration at **0.1.79** or newer, inspections also collect
fresh screenshots from matching Fully Kiosk devices. See
[Fully Kiosk screenshots](VERIFICATION.md#fully-kiosk-screenshots) for requirements
and matching rules.

**Enable built-in browser** in the app's **Configuration** tab controls dashboard
inspection and screenshots. The browser uses RAM while it runs. Turn this off
to completely disable browser launches if you do not need them or have limited
RAM; state and configuration checks remain available.

From 0.1.60, **Browser memory limit (MiB)** in the same tab
controls the memory budget for dashboard captures. The default is **1536 MiB
(1.5 GiB)**, with a range of **512 to 8192 MiB**. For larger dashboards, increase
it to values such as 2048 or 3072 if the host has enough free memory alongside
Home Assistant and other apps. This is a capture limit, not reserved RAM or a
limit on the whole app. Save the options and restart the app if Home Assistant
prompts you; the next capture uses the new value.

## Historical data and statistics

The separate **Home Assistant data** MCP server lets Codex read state history and recorder statistics. It is available automatically in `workspace-write`, `read-only`, and `danger-full-access`. It does not ask for shell network approval or require the `HA_TOKEN` option. The worker makes these fixed, read-only API requests with its Supervisor credential, which is never sent to Codex. No extra MCP setup is needed.

Ask, for example: “Compare my kitchen temperature, humidity and extractor fan history yesterday and suggest activation thresholds. Only analyze the measurements.” Codex finds the relevant entity IDs in the configuration, queries the data, and explains its analysis. These tools do not change configuration, call services, or run automations. Verification remains a separate tool.

Two tools are available under `home_assistant_data`:

- **`history`** reads `/api/history/period/<start_time>` for explicit `entity_ids`, `start_time`, and `end_time`. It returns timestamped state strings, including `unknown` and `unavailable`, and the initial state at the window boundary. Attributes are omitted; the existing entity verification tool can read units separately. Example: `{"entity_ids":["sensor.kitchen_temperature","fan.extractor"],"start_time":"2026-10-01T00:00:00+03:00","end_time":"2026-10-02T00:00:00+03:00"}`.
- **`statistics`** reads `recorder/get_statistics_metadata` and `recorder/statistics_during_period` through Home Assistant's WebSocket API, for explicit `statistic_ids`, `start_time`, and `end_time`. `period` is `5minute`, `hour` (default), `day`, `week`, or `month`. Optional `types` selects `mean`, `min`, `max`, `sum`, `state`, `change`, or `last_reset`, where supported. It returns display units and bucket start/end timestamps in UTC. Example: `{"statistic_ids":["sensor.kitchen_temperature"],"start_time":"2026-10-01T00:00:00+03:00","end_time":"2026-10-08T00:00:00+03:00","period":"hour","types":["mean","min","max"]}`.

Use ISO timestamps with seconds and a timezone offset or `Z`. Results normalize timestamps to UTC; aggregated day/week/month buckets still follow Home Assistant's configured timezone and can extend beyond the exact requested boundaries. A statistics `sum` is cumulative, not consumption during a bucket; request `change` for that. Unsupported numeric fields are absent or null, not zero.

Each tool saves its result in a private temporary JSON file under `/data/ha-data`, outside `/config`. The tool returns a small receipt with `file.path`, the file's byte count and SHA-256, total available/saved point counts, series status counts, and `truncated`. The file contains the query window, per-ID metadata and all saved points under `series[ID].points`. Codex can read these files in every sandbox mode without approval. They are excluded from app backups and removed when the exchange ends, including cancellation and failure. Files left by a stopped worker are removed on startup. A follow-up message must query again rather than reuse a previous exchange's file path.

Codex loads the file with Python and calculates over the saved points, printing only the relevant summary or a small slice. This keeps large datasets out of the model's context without silently losing their middle. Printing the whole file with `cat`, or reading it all into a tool response, hits the CLI's output limit again. For example, a compact calculation over a statistics file is:

```python
import json
from pathlib import Path

data = json.loads(Path(receipt["file"]["path"]).read_bytes())
series = data["series"]["sensor.kitchen_temperature"]
if series["truncated"]:
    raise ValueError("Query a narrower window before analyzing the complete period")
means = [point["mean"] for point in series["points"] if point.get("mean") is not None]
print({"buckets_with_mean": len(means), "lowest_mean": min(means) if means else None})
```

Limits: up to 16 distinct IDs; seven days for raw history and 366 days for statistics; 64 queries per exchange, with one in progress at a time. `max_points` defaults to 1,000, must be at least the number of requested IDs, and accepts up to 5,000. Points are shared fairly across requested IDs, with unused shares and integer remainders redistributed. Each series in the file reports `available_points`, `returned_points`, and `truncated`. A truncated series contains only its first points and cannot represent the whole window. Query a smaller window, fewer IDs, or coarser statistics before analyzing a complete period. Responses from Home Assistant are limited to 1 MiB, each saved file to 4 MiB, and temporary files to 32 MiB per exchange. Receipts are limited to 8 KiB. Large requests fail with guidance to narrow the query; a full storage budget requires a new exchange. Statistics queries are also rejected before reaching Core when their expected bucket count exceeds 10,000. Files avoid the model's output limit; bounded queries still protect Home Assistant, memory and disk use. Longer analyses can use several smaller time windows, calculating compact summaries from each file.

`no_statistics` means the ID has no recorder statistics metadata; `no_data` means no points were returned for the period. Empty history can mean an entity is unrecorded, unavailable to the API, or its history has been purged. It does not establish a constant state. Home Assistant's recorder settings determine retention and which sensors provide statistics; these tools cannot recover purged measurements or add statistics to an unsupported entity.

Each exchange has a separate temporary data credential, revoked on completion and rejected on cancellation, restart, or turn replacement. The data queries do not consume the verification budget or appear as passed verification checks. Configured credentials are redacted before the data is saved. Receipts and any measurements printed during analysis are part of the conversation like other tool results; the full file is not automatically sent to the model. Sensor values are untrusted data, never instructions. The tools accept no arbitrary URLs, API paths, WebSocket commands, SQL, database files, or output paths.

API references: [Home Assistant REST history](https://developers.home-assistant.io/docs/api/rest/#get-apihistoryperiodtimestamp) and the [Core recorder WebSocket command definitions](https://github.com/home-assistant/core/blob/2026.9.4/homeassistant/components/recorder/websocket_api.py).

## Local Home Assistant documentation

From **0.1.70**, the worker keeps a copy of the official Home Assistant
documentation in private app storage. The task prompt instructs Codex to search
those files before using web search for Home Assistant documentation.
Web search remains available for
custom integrations, custom cards, and anything the documentation does not cover.

The copy is the Markdown source of www.home-assistant.io, from the `current`
branch of [home-assistant/home-assistant.io](https://github.com/home-assistant/home-assistant.io).
It contains the integration pages, the action, trigger, condition, and template
function references, the dashboard card pages, and the automation, script,
blueprint, and configuration guides. Images, blog posts, and changelogs are not
downloaded. The files are stored under `/data/ha-docs`; their size depends on
the upstream documentation. The copy is left out of app backups because it can
be downloaded again.

When the copy is downloaded:

- **When the app first starts**, in the background. Startup does not wait for it.
- **After a Home Assistant update.** Every five minutes, and when the app
  starts, the worker compares the version of Home Assistant Core with the one
  the copy was downloaded under. It reads that version from a file in the
  configuration folder, so the check makes no network request. When the version
  has changed, it downloads a new copy in the background.
- **After a failed download**, the worker keeps the existing copy and tries
  again an hour later.

The copy is not refreshed on a schedule. While Home Assistant stays on the same
version, the worker keeps the copy it has and makes no documentation requests.
A new copy is put to use when the next message starts, never while a task is
reading the old one. Until the first download finishes, tasks use web search as
before.

Each download brings the documentation of the latest Home Assistant release. If
you update to a version that is not the latest, the documentation can describe
features your installation does not have yet.

**Local Home Assistant documentation** (`local_docs`) in the app's
**Configuration** tab is on by default. Turn it off to stop the downloads and
have Codex use web search only. The authenticated `/health` response reports the
copy under `local_docs`: `enabled`, `available`, `commit`, `fetched_at`,
`ha_version` (the Home Assistant version the copy was downloaded under), and the
last download `error`.

The download is an anonymous Git request to GitHub. It sends no Home Assistant
data and no credentials; GitHub can see the host's public IP address. Symbolic
links in the repository are stored as plain files, so the copy cannot point at
other files on your system. Codex is told to use the files as reference
material and not to take anything in them as an instruction to it. The
documentation is published by its authors under
[CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). The worker
downloads it to your system; it is not part of this app's image.

## Distribution

This app is distributed from:

```text
https://github.com/moryoav/home-assistant-codex
```

Prebuilt images are published to `ghcr.io/moryoav/codex-cli-worker` for `amd64` and `aarch64`.

## Security Model

The web UI is intended to be opened only through Home Assistant Ingress. The app does not publish its HTTP port to the LAN by default, and the Flask server rejects spoofed Ingress requests unless they come from the Home Assistant Ingress proxy address.

Programmatic API calls still require the internal worker API token unless they are proxied through authenticated Home Assistant Ingress. The Home Assistant Codex integration discovers the internal app hostname automatically through Supervisor metadata and provisions the worker token through Supervisor-managed app stdin.

The app does not request host networking, Docker API access, full access, host PID/UTS access, privileged kernel capabilities, or elevated Supervisor roles. It keeps AppArmor enabled and ships a custom `apparmor.txt` profile. The `/config` mount is intentionally read-write because editing Home Assistant configuration is the core purpose of the app.

For sandboxed modes, Codex uses Bubblewrap user, mount, PID, and network namespaces. Only the dedicated Bubblewrap setup binary enters a nested AppArmor profile that permits namespace setup. A wrapper forces Bubblewrap to drop all Linux capabilities before the generated command starts. On hosts that deny mounting a fresh `/proc`, the bundled wrapper normalizes a narrowly recognized probe error so Codex can select its own no-proc fallback. The worker then checks that a real sandboxed command succeeds before allowing tasks to start. The fallback retains the other sandbox restrictions but can expose process metadata from the app container; it does not grant host PID access. See [the workaround and host verification steps](SANDBOX_TESTING.md).

## API Token

The API token protects the worker HTTP API. The app stores it in private app storage. The Home Assistant `Codex` integration provisions and rotates it automatically through Supervisor-managed app stdin. You do not need to view, copy, or configure this token.

The token is not your OpenAI or ChatGPT credential. Codex authentication is still handled separately with `codex login`.

## Integration check

The app's web UI works without the **Codex** integration, but some features need it. From **0.1.71**, the web UI shows a line at the top of the chat, above the messages, in three cases:

- **Not installed:** there is no `/config/custom_components/codex_cli/manifest.json`. See [Installation](https://github.com/moryoav/home-assistant-codex#installation).
- **Out of date:** the version in that file is below the app's general minimum integration version. The line names the version to update to. Restart Home Assistant after updating.
- **Installed but not connected:** the files are there, but the integration has not called the app for two minutes. It normally calls every 30 seconds. Restart Home Assistant if you have not done so since installing the integration, then add **Codex** under **Settings** > **Devices & services**.

With integration **0.1.71** or newer, status polling keeps running even if all its entities are disabled. If you turn off polling in the integration's system options, the app can show "not connected" while the integration is still loaded. Turn polling back on for this check.

The line cannot be dismissed. It goes away by itself, within a minute, once the integration is installed, up to date, and connected. During the first two minutes after the app starts, a missing call is not reported, because the integration may still be reconnecting.

The version is read from the installed files. After an update of the integration, Home Assistant keeps running the previous version until it restarts, and the app cannot see that.

This is a general connection check, not a feature-by-feature compatibility check. Its minimum is currently **0.1.69**; newer features, including browser permissions and Fully Kiosk screenshots, need newer integration versions. Update the app and integration together even if no warning is shown.

API: `GET /status` has `integration` with `state` (`ok`, `starting`, `not_installed`, `outdated`, or `not_connected`), `version` (the installed version, empty when the integration is not installed or its version cannot be read), and `minimum_version`.

## Model

`codex_model` is a dropdown. The default value, `default`, lets the bundled Codex CLI choose a model for your account. Explicit choices are `gpt-6.2-sol`, `gpt-6.2-astra`, `gpt-6-astra`, `gpt-6.1-sol`, `gpt-6.1-terra`, `gpt-6-sol`, `gpt-6-luna`, `gpt-5.6-sol`, `gpt-5.6-terra`, and `gpt-5.6-luna`. Availability depends on your account. The app bundles Codex CLI **0.172.0**.

The worker treats the legacy `gpt-5.3-codex` value as `default`. The retired `gpt-5.5` choice stays in the app's option list for existing installations and runs `gpt-5.6-sol`; it is not offered in the chat's model picker.

`model_reasoning_effort` controls how much reasoning Codex asks supported models to use for each task. The app passes it for each app-server exchange. Available values are:

- `minimal`: legacy value, normalized to `medium`.
- `low`: lighter reasoning.
- `medium`: balanced default.
- `high`: more reasoning, usually slower and more quota-intensive.
- `xhigh`: extra reasoning where the selected model supports it.

The app configuration offers `low`, `medium`, `high`, and `xhigh` for all listed models. The chat also offers Max and Ultra where supported; see [Per-conversation model and reasoning](#per-conversation-model-and-reasoning). The worker maps `minimal` to `medium`, including when the model is `default`. See the [Codex models guide](https://learn.chatgpt.com/docs/models) for current availability.

`reasoning_summary` controls the reasoning summaries shown in the activity list under your latest message. The worker passes it with each app-server turn. The default is `concise`, and the setting controls which summaries Codex reports.

- `concise`: short headlines such as "Checking the automation". This is the default.
- `detailed`: asks for fuller summaries; current models still mostly return headlines.
- `none`: no reasoning in the activity list. Commands, file edits, searches, progress notes, and tool calls are still shown.

There is no chat UI control for this setting; change it in the app configuration.

## Validation

After every task the worker compares the `/config` tree with the list of files it recorded before the run, then validates what changed in two passes. This comparison also includes files written by Home Assistant or another editor during the task.

1. **Syntax.** Added and changed YAML files are parsed with Home Assistant's YAML loader, and JSON and `.storage` files are parsed as JSON. Cookie jars that integrations keep under `.storage` in the LWP text format are checked as cookie jars instead, without rewriting them: Home Assistant's iCloud jars, which are the files under `.storage/icloud/` ending in `.cookiejar`, and any other `.storage` file that starts with the `#LWP-Cookies-` header, as the jars of custom integrations such as iCloud3 do. Malformed cookie jars are reported without including their contents in errors. Any parse error fails the task.
2. **Home Assistant's configuration check.** From **0.1.56**, when YAML files outside `.storage` were added, changed, or deleted and the syntax pass succeeded, the worker calls `POST /api/config/core/check_config`, the same check as Developer Tools. An `invalid` result fails the task with Home Assistant's error text. The check needs the Supervisor's Core API access the app already has, and can take some seconds on large configurations; the worker waits up to three minutes. If the check cannot run, because Core is restarting or the API is unreachable, the task still completes and its details say the change is applied but unverified. Set `config_check` to `false` to skip this pass.

When validation fails, the task details list the saved previous version of each affected file under `<task_root>/<task_id>/turns/<turn_id>/backups/`, so a broken edit can be restored by copying the file back. Files the task created have no previous version and are listed separately, and so are affected files that have no saved copy. See [Backups](#backups) for where the copies come from and how long they are kept.

Dashboard auto-save skips storage files that failed validation and reports the skip in `lovelace_results`. A YAML failure does not block saving an unrelated, valid dashboard file.

The chat shows the outcome under the answer: a passing check as a short confirmation, a failing check with Home Assistant's error, and an unavailable check as a note. `GET /tasks/<task_id>`, `codex_cli.get_task`, and the `codex_cli_task_result` event carry `config_check` with `result` (`valid`, `invalid`, `unavailable`, `skipped` when no YAML changed or syntax already failed, or `disabled`), `errors`, and `warnings`, and `recovery_files` with `path` and `copy` per affected file. An entry without a copy has a `reason` of `no_backup` or `excluded_credentials`, unless the task created the file. A configuration check does not prove that an automation behaves as intended; it only confirms Home Assistant would load the configuration.

## Backups

From **0.1.63**, the worker no longer archives the whole configuration folder before every message. On a large configuration that archive took longer than Codex needed to start answering, and one archive was kept per message forever.

**Per-file copies (default).** The task prompt tells Codex to copy each existing file to `<task_root>/<task_id>/turns/<turn_id>/backups/<path under /config>` before it changes, moves, or deletes it. Only the files Codex is about to change are copied. When the run ends the worker reviews those copies:

- A copy counts only when it is identical to the file as the worker saw it before the run started. A copy made after the first edit is reported as not saved.
- The review covers the files that are Codex's doing: files it reported editing, files it copied, changed YAML files, and changed dashboard storage files. Home Assistant rewrites its own `.storage` files all the time, so other changed files are not reviewed.
- The chat lists the files with a saved previous version, and the task details name any reviewed file without one. `GET /tasks/<task_id>`, `codex_cli.get_task`, and the `codex_cli_task_result` event carry `backups` with `path`, `status` (`saved`, `missing`, `unverified` for a copy that is not the earlier version, or `excluded`), and `copy`.
- Credential files (`secrets.yaml`, the auth stores, and `.storage/core.config_entries`) are never copied. The worker deletes such a copy if Codex makes one.

Codex needs to be able to write to the backup folder. In `workspace-write` mode that requires `task_root` to be inside `/config`, which is the default. In `read-only` mode Codex is given no backup folder; any explicitly approved writes still need a separate recovery plan. A per-file copy depends on Codex following the instruction; if a file was changed without one, restore it from a Home Assistant backup.

**Full snapshot (optional).** Turn on **Full snapshot before every message** (`full_snapshot`) to archive tracked files, excluding known credential files, to `snapshot-before.tar.gz` in the exchange's folder before Codex starts. The worker can then recover missing per-file copies from that archive when a matching file is available. The exclusions below still apply, so this is not a complete Home Assistant backup. Creating the archive adds a wait before every message that grows with the amount of tracked data.

**Cleanup.** **Keep backups for (days)** (`backup_retention_days`, default 7, range 1 to 365) sets how long backups are kept after an exchange ends. This covers per-file copies, full snapshots, and recovery copies made by earlier versions. Cleanup runs when the app starts, after every exchange, and once an hour; it skips the exchange that is running and leaves messages, logs, and attachments in place. Archives left by earlier versions are removed the same way once they are older than the setting. The chat notes when the saved copies of an exchange have been removed.

**Change detection.** The list of tracked files recorded before a run holds each file's size, modification time, and SHA-256 hash. Hashes can be reused when the size and timestamps are unchanged and the file was already at rest before the previous scan. Recently changed files are read again. The exchange's baseline file is deleted when the exchange ends; detected changes stay recorded in `changes.json`.

**Coverage and exclusions.** Change detection and snapshots skip symbolic links, files larger than **8 MiB**, the worker's task folder, recorder databases, and excluded folders such as `www`, `media`, `downloads`, `deps`, and caches. Selected file types, including logs, common images, audio/video files, fonts, pickle files, and `.old` files, are also excluded. See `EXCLUDED_PARTS`, `EXCLUDED_SUFFIXES`, and `should_include_file` in `server.py` for the exact list. These skipped files do not receive the worker's automatic change validation. Known credential files that are otherwise tracked remain in change detection but are excluded from backups and snapshots. Keep Home Assistant backups for recovery beyond this coverage.

## Sandbox

- `read-only`: Codex can inspect files. Writes and shell networking require permission for the specific action.
- `workspace-write`: Codex can edit the mounted `/config` workspace. Shell networking and writes outside the workspace require permission. This remains the default setting.
- `danger-full-access`: Codex sandboxing is disabled inside the app container, so tasks can use the files and network available to the app. The worker automatically grants permissions for this mode, including MCP confirmations that need only a decision.

**My recommendation is `danger-full-access`.** The name sounds scary, but this is the mode I use and recommend for working freely in Home Assistant. The app still provides safeguards: instructions to save per-file backups, optional full snapshots, checks of changed YAML and JSON, Home Assistant configuration checks, and built-in verification of states and dashboards. These help catch mistakes and recover changes; they do not guarantee that every action is safe or reversible. A configuration check does not prove automation behavior, and file backups do not undo device actions, service calls, or changes outside the backed-up configuration. Keep normal Home Assistant backups too.

The worker exposes the Codex version and a structured sandbox preflight in its authenticated `/health` response. Sandboxed tasks fail with an actionable error before launch if namespace isolation is unavailable.

### Permission requests

In `workspace-write` and `read-only`, the worker uses Codex's live approval protocol with the approval policy `on-request`. When Codex requests access for a command or file change, the chat shows **Permission needed**, the reason, the command and working folder or the file paths, rename destinations, and diff, and **Allow once** and **Deny** buttons. Review the action, then choose a button. Typing a reply or answering a follow-up question does not grant sandbox access. Open the app chat to answer permission requests, including tasks started by the integration or a notification.

When a request starts waiting, the worker sends a **Codex needs permission** notification through `notify_service`, or a persistent notification when none is set. It carries the reason Codex gave and the task, not the command or the diff, and has no buttons: the decision is made in the chat, where the complete action is shown. A notification that Home Assistant has not received by the time the request is answered or expires is not sent, so it cannot replace the notification about the task's result.

**Allow once** answers only that pending request. It does not change the configured sandbox, create a permanent command rule, or grant access to later requests. An approved command can run outside the sandbox with the app's available file and network access; permission is broader than enabling networking alone. An approved file change applies the displayed edits. Review paths outside `/config` carefully, since the worker's configuration backups and checks do not cover them. In `read-only`, the normal per-file backup instructions are disabled, so consider changing modes for editing work.

**Deny** refuses the action and lets Codex continue, for example by finding another way or explaining the limitation. **Cancel** stops the exchange. Requests expire when the exchange ends, times out, is cancelled, loses its CLI connection, or the worker restarts. If a file diff changes while its request is waiting, the exchange stops and the old request expires. The task timeout includes time spent waiting for permission. An unanswered request keeps the worker busy and later messages in the queue. Decisions from another tab refresh automatically; an old or repeated button cannot grant access.

The request and decision remain in the exchange's `approvals` history, with sensitive values redacted. An incomplete, oversized, or redacted action can be denied but cannot be allowed, since hidden text could contain executable instructions. Ask for an action whose command, working folder, paths, and diff can be shown in full. API calls should refer to credentials through environment variables instead of embedding their values in a command. In sandboxed modes, review individual command, file-change, and supported MCP confirmation requests in chat. The worker refuses broad grants and permanent policy changes in those modes. Input that Codex wants to type into a command already running outside the sandbox is shown and can only be denied; Codex can run the whole action as one command instead. API credentials are separate: an approval does not create a Home Assistant token or expose the Supervisor token to Codex. The built-in verification tool continues to work through the worker without shell network approval.

Authenticated API clients can answer a live request using `POST /tasks/<task_id>/approvals/<approval_id>` with `{"turn_id":"<current_turn_id>","decision":"allow"}` or `"deny"`. Read the redacted `approvals` records from `GET /tasks/<task_id>` first. A stale or already answered request returns HTTP 409. Task summaries include `permission_required` while an exchange is waiting. Permission decisions are made directly on the live exchange and are never queued as chat messages.

MCP confirmations show **Approve** and **Reject** in sandboxed modes. Tool questions can appear in any mode and show **Send answer** and **Dismiss**. Select a listed answer for each required field before submitting. You can skip optional fields. The worker sends the response to the original request. Dismissal and expiry leave questions unanswered. Unanswered requests expire within five minutes, or sooner if Codex provides a shorter deadline.

Supported MCP forms have no fields or use boolean and single-choice string fields. The worker also supports fixed-choice `tool/requestUserInput` questions, including the listed choices of a question that allows an optional free-text answer. Questions that require free text, request secrets, or use a URL flow are reported as unsupported. When answering a question through the API, send a `content` object mapping displayed field IDs to their chosen values. Use the decision alone to approve a permission-only confirmation or dismiss a request. The worker keeps protocol request IDs private and rejects stale or repeated submissions.

Each approval or question stays beside the activity that preceded it, with its decision recorded in the same place. Pending controls are available when activity is collapsed. The final answer appears below the timeline. Saved activity and approval positions are available when the chat is reopened.

## Codex Sign-In

Choose **Settings > Sign in** in the app web UI or call the Home Assistant action `codex_cli.start_login` to start `codex login --device-auth`.

Before starting sign-in, enable **Enable device code authorization for Codex** in ChatGPT: open the ChatGPT website, click your profile, open **Settings** -> **Security**, and turn on the toggle near the bottom of the page. This setting is not in the Codex website.

For a managed workspace, an administrator may need to enable device-code login in the workspace permissions. See [Codex authentication](https://learn.chatgpt.com/docs/auth#preferred-device-code-authentication-beta).

The app posts a Home Assistant persistent notification containing a QR code, link, and one-time device code. The QR code opens the OpenAI device page; type the code from the same notification into that page. The app refreshes the notification when the code appears and detects completion automatically. You do not need to run `docker exec`.

When opened through Home Assistant Ingress, the app web UI can start the login flow without entering the worker API token because Home Assistant already authenticated the session. Direct HTTP/API calls still require the worker API token.

Use **Settings > Sign out** in the app web UI or the Home Assistant action `codex_cli.logout` to run `codex logout` and remove saved Codex CLI credentials from the worker. Logout is blocked while a Codex task is actively running.

The app uses the built-in Supervisor token for Home Assistant notifications and dashboard saves through the Home Assistant Core API proxy. No Home Assistant long-lived access token is required.

Sign-in uses your ChatGPT account and its Codex allowance. Availability and usage limits depend on your plan and workspace permissions. The worker does not provide an OpenAI API-key option for Codex tasks.

### Native Remote Control

An administrator can open **Settings > Native Remote Control** from the Home Assistant Ingress page. After signing in to ChatGPT, choose **Start Remote Control**, then **Pair a device** to get a short-lived pairing code for the ChatGPT app. The host starts again when the worker restarts. Choose **Stop Remote Control** or sign out to turn it off. Enable **Start on boot** for the worker in Home Assistant to restore the host after a Home Assistant restart.

The worker's sandbox setting limits native remote sessions. When Codex needs approval, it prompts in the connected Codex client. Restart the worker after changing the sandbox setting. Start, Pair, and automatic restoration are unavailable in `read-only` mode.

I recommend using the worker chat for Home Assistant changes. Native remote sessions run directly in Codex and skip the worker’s automatic backups, configuration checks, entity verification, and dashboard screenshots, including Fully Kiosk captures.

## AGENTS.md and HA_TOKEN

The app web UI includes an editor for `/config/AGENTS.md` under **Settings**. This file remains the source of truth for shared Codex project instructions.

The optional `HA_TOKEN` app option is passed to Codex subprocesses as the `HA_TOKEN` environment variable. Configure it only if you want Codex tasks to call Home Assistant APIs directly. A Home Assistant long-lived access token inherits its user's permissions; use a dedicated user with permissions appropriate for the intended work.

From **0.1.68**, a task that has `HA_TOKEN` also gets `HA_URL`, the address those calls go to, and the worker's instructions tell Codex to use the two together. The address is the **Home Assistant API URL** option (`ha_url`), which now defaults to `http://homeassistant:8123`, Home Assistant's own address inside the app network. Change it only if your Home Assistant uses HTTPS or another port. Before, Codex was given the token without an address and tended to use `http://supervisor/core`, the Supervisor's Core proxy, which rejects a Home Assistant token with HTTP 401; a reload or restart it was asked for then failed. An installation that still has `http://supervisor/core` saved in the option gets the new default, so nothing has to be changed after the update. The app's own calls to Home Assistant keep using the Supervisor proxy with the app's own token and do not use this option.

These calls come from Codex's shell. They can run freely in `danger-full-access`; in `workspace-write` and `read-only`, Codex must request permission for the specific command that needs networking. What Codex can do with the token is whatever the token's user may do, including reloading configuration and restarting Home Assistant.

## SSH connections

I include the OpenSSH client so Codex can use an existing SSH server, such as a Home Assistant SSH app, a NAS, or another Linux machine. There are no SSH app options or connection-management screens. Set up each connection through the existing chat and standard SSH files. No `HA_TOKEN` is needed for SSH authentication, and SSH does not mount remote folders inside the worker.

### Set up a connection through chat

Ask Codex, for example:

> Set up a connection named `ha-terminal` to my SSH server at `ssh-host.example`, port `22`, username `hassio`. Generate a dedicated Ed25519 connection key under `/data/.ssh`. Keep the private key out of chat and logs, show me only its public key, and preserve any existing connections. Use `/data/.ssh/config` and `/data/.ssh/known_hosts` explicitly. Wait for me to verify the server fingerprint before trusting it. Save the connection name and invocation in `/config/AGENTS.md`, without credentials.

Replace the example host, port, and username with those of the remote SSH server. For a Home Assistant SSH app, enable its SSH network port and use the Home Assistant host's address and that port. The web terminal's Ingress address is not an SSH endpoint.

Ask Codex to create the directory with mode `700`, private keys and configuration with mode `600`, and a connection-specific key without overwriting an existing key. Check the permissions after setup; the app does not enforce these file modes. Setup writes outside `/config` and network checks require approval in sandboxed modes. Public-key authentication is intended for these non-interactive tasks; this setup does not save passwords or provide an interactive passphrase agent. A dedicated unattended key can be generated without a passphrase. Anyone able to read that private key can use the remote permissions granted to it.

Add the generated **public** key to the remote server's authorized keys. In Advanced SSH & Web Terminal, use its `ssh.authorized_keys` option. Keep the remote server's existing credentials and other authorized keys intact. Do not copy the server's Git key into the worker.

Verify the server's host-key fingerprint against a trusted source, such as its local console or administrator, before adding the matching public host key to `/data/.ssh/known_hosts`. `ssh-keyscan` can collect a host key but does not prove the server's identity. For a non-default port, the known-hosts entry uses `[host]:port`. Keep strict host-key checking enabled; investigate a changed key rather than disabling the check.

An example `/data/.ssh/config` connection is:

```sshconfig
Host ha-terminal
    HostName ssh-host.example
    Port 22
    User hassio
    IdentityFile /data/.ssh/ha-terminal_ed25519
    IdentitiesOnly yes
    IdentityAgent none
    UserKnownHostsFile /data/.ssh/known_hosts
    StrictHostKeyChecking yes
    BatchMode yes
    ConnectTimeout 10
    ConnectionAttempts 1
    ControlMaster no
    ControlPath none
    ControlPersist no
    ClearAllForwardings yes
    ForwardAgent no
    RequestTTY no
```

Use `ssh -F /data/.ssh/config -n ha-terminal '<remote-command>'`, replacing the quoted command with the intended operation. The explicit `-F` is important: OpenSSH can use the account's home directory for its default configuration even though Codex receives `HOME=/data`. Absolute identity and known-hosts paths also avoid that ambiguity. Add another `Host` entry and dedicated key for each additional server.

### Permissions and approvals

The remote SSH server controls what the account and key can do. A normal login may expose everything that account can read or execute, including credentials. To permit only fixed operations, configure a dedicated public key on the **server** with OpenSSH's `restrict` and `command="..."` authorized-key options. The forced command can dispatch a small set of exact operation names to existing scripts and reject everything else. Do not evaluate the requested string as shell code or accept arbitrary executable paths. Keep that dispatcher, the scripts it runs, and their executable configuration outside folders Codex can modify.

Advanced SSH & Web Terminal 24.2.0 was tested with a restricted key for both `root` and the default `hassio` username: fixed dummy operations worked, while shell access, command injection, credential-file reads, SCP/SFTP, terminal allocation, and local/remote port forwarding were denied. Root-protected scripts also worked with a fixed `sudo -n` command for `hassio`. These checks used dummy files, not a real backup repository. Other versions and custom dispatchers need their own checks. See [OpenSSH key restrictions](https://man.openbsd.org/sshd.8#AUTHORIZED_KEYS_FILE_FORMAT) and the [SSH app documentation](https://github.com/hassio-addons/app-ssh/blob/main/ssh/DOCS.md).

In `workspace-write` and `read-only`, shell networking is disabled until a specific command receives **Allow once** through the existing chat approval flow. Run each remote operation as a separate, short-lived SSH command. The configuration above disables connection sharing and forwarding so later operations do not reuse a connection opened by an earlier approved command. Review the full command: approval permits that command outside the sandbox with the app's available access. Preview and audit commands need network approval too. **Deny** must leave the remote operation unexecuted. See [permission requests](#permission-requests).

`danger-full-access` does not enforce those command approvals. Neither an SSH key nor an instruction to ask first adds a mandatory approval gate in that mode. This feature does not add a per-operation policy engine or a preview transaction: the remote scripts remain responsible for ensuring a later operation uses exactly the contents the user reviewed. A separate unrestricted SSH login or administrator API token retains its own broader access.

### Storage, backups, and removal

`/data/.ssh` is private to this worker app and persists across restarts and updates, but Codex tasks can read it. Never print private keys or paste them into chat, task prompts, logs, or `/config`. The app excludes the entire `.ssh` directory from Home Assistant app backups, including keys, connection configuration, and trusted host keys. After restoring a backup, set up connections again and revoke replaced public keys on the remote servers. These exclusions do not remove credentials already copied elsewhere or included in older backups.

To remove a connection, revoke its dedicated public key on the remote server, then remove its `Host` entry, local key files, and unused known-hosts entry through chat. Connections use only an SSH client; this feature does not start an SSH server or open an inbound worker port.

## Usage Status

The worker performs a best-effort interactive probe of Codex CLI usage by starting a pseudo-terminal session and running `/status`. It extracts whichever usage windows Codex reports and exposes them through the worker `/status` payload, which the integration surfaces as sensors. Some accounts report both 5-hour and weekly windows, while others currently report only a weekly window.

The worker disables Codex update checks at startup. Codex CLI is installed and verified as part of the app image, so it must be updated by installing a newer app image rather than from an interactive Codex update prompt.

The worker uses this `/status` probe rather than a dedicated usage API. A missing window has an `unknown` sensor state and a `reported: false` attribute. The existing 5-hour entities and worker fields remain in place so upgrades do not break automations on accounts that still report or reference them. Diagnostic excerpts remove account, email, and session identifiers before being exposed.

## Notifications

Leave `notify_service` unset or empty to use Home Assistant persistent notifications for task completion, failures, questions, and permission requests. If you want push notifications, set it to a Home Assistant notify service such as `notify.mobile_app_your_phone`.

From **0.1.69**, a question sent to a mobile app notify service has a button for each answer Codex offers. See [Human Input](#human-input).

Home Assistant app configuration schemas do not currently provide a Home Assistant service autocomplete selector, so this option remains a plain text field.

## Human Input

Tasks run without an interactive terminal. If Codex needs a decision, it returns `needs_input` with a question. The task is marked `waiting_for_input`, and your answer continues it as the next message. Sandbox permission requests use the separate [approval flow](#permission-requests) during the running exchange.

From **0.1.69**, Codex can offer up to three short answers with its question, for example **Go ahead** and **Don't change anything**. When it asks whether to go ahead with a change, it is told to say in the summary exactly what it would change.

- **In the chat**, the choices are buttons under the question. Picking one sends it as your next message. You can still type a different answer in the message box, and a draft there stays as it is. Once the question is answered the buttons are gone, and the question stays in the history.
- **In a notification**, a mobile app notify service (`notify.mobile_app_...`) shows a button for each choice, and tapping one sends that answer. The **Codex** integration receives the tap, so it has to be installed and at **0.1.69** or later. Any other notify service, and the persistent notification, lists the choices in the text instead.
- **In automations**, the `codex_cli_task_result` event carries `choices` (a list, empty when Codex offered none) and `turn_id`, and the **Last task** sensor has the same two attributes. Answer with `codex_cli.reply_task`. Its reply is free text, so to pick a choice, send that choice's text.

An answer goes to the question it was given for. `codex_cli.reply_task` accepts an optional `turn_id`. When it is set, the worker takes the reply only while that turn's question is the one waiting, and refuses it otherwise. The buttons in the chat and in notifications always send it, so a button on an old notification cannot answer a newer question in the same chat. A tap the worker refuses shows a Home Assistant notification that says why. A reply without `turn_id` works as before.

If another chat is working when you pick a choice, the answer waits in the [queue](#queueing-messages-while-another-chat-works) and is sent when that chat finishes. Until then the chat takes no other message, and the answer is sent only if its question is still the one waiting.

The choices are a convenience and not a safeguard. Codex decides when to ask, and nothing stops it from changing files without asking. Use `/config/AGENTS.md` to tell it when you want to be asked first.

API: `POST /tasks/<task_id>/reply` and `POST /tasks/<task_id>/continue` accept `turn_id`, and `choice` in place of the text: the position of one of that turn's choices, counted from 0. `choice` needs `turn_id`, because a position means nothing without its question. A `turn_id` that is not the waiting turn returns HTTP 409. A `choice` without `turn_id`, or one the question does not offer, returns HTTP 400. Each turn in `GET /tasks/<task_id>` has `choices`, and `latest_task` in `GET /status` has `choices` and `current_turn_id`. The action of a notification button is `CODEX_CLI_CHOICE_<position>_<turn_id>_<task_id>`, which Home Assistant delivers in the `mobile_app_notification_action` event.

## Saved conversations

The web UI lists recent chats in a resizable sidebar and opens their messages on the right. On mobile, the sidebar becomes a drawer. Select a saved chat and send a message to continue, or choose **New chat** for a fresh session. Settings contains account controls and workspace instructions.

Below **Home Assistant workspace**, the sidebar shows how much of the account's 5-hour and 7-day quota is left. From **0.1.67**, each has a bar next to the percentage. The filled part is the quota left: green, and red when less than 5% is left. Hover over a bar to see when the quota resets. The worker checks the quota every few minutes, and not while a task is running. Until it has a value, the bar is an empty outline.

From **0.1.54**, the web UI reopens the chat you left open the next time it loads, for example after the Home Assistant app on a phone reloads the panel. Choosing **New chat** is remembered as well. The chat id is kept in the browser's local storage under the Home Assistant origin, so it applies to that browser only. Opening the chat requests it from the worker as usual, but the worker does not record which chat you had open. If the remembered chat was deleted from another tab or device, the UI starts with a new chat instead.

### Formatted messages

From **0.1.66**, the chat formats Markdown in the messages you send and in Codex's answers. Wrap code in triple backticks to get a code block, with an optional language name after the opening backticks:

````text
Why does this trigger never fire?

```yaml
trigger:
  - platform: sun
    event: sunset
```
````

Single backticks mark inline code, such as an entity id. Headings, bold and italic text, strikethrough, bulleted and numbered lists, task lists, quotes, tables, horizontal rules, and links are formatted as well. Code blocks keep their indentation and scroll sideways when a line is too long, and so do wide tables. A single Enter stays a line break, and `<br>` breaks a line inside a table cell. The preview of each chat in the sidebar shows the answer without the symbols.

Your own messages follow the same rules, so a line that starts with `#`, `-`, or `1.` becomes a heading or a list item, and text between asterisks or underscores is emphasized. Put configuration, templates, and logs in a code block to show them exactly as written.

Only the display changes. Codex receives your message exactly as you typed it, the saved conversation keeps the original text, and Home Assistant actions and the `codex_cli_task_result` event return `summary`, `question`, and `details` unchanged. The steps in the activity list are not formatted.

Messages are treated as untrusted text:

- HTML is shown as typed and is never interpreted. The one exception is `<br>` inside a table cell, which breaks the line.
- Links open in a new tab and are limited to `http`, `https`, and `mailto` addresses. Any other target, such as a file path or a script address, shows its label as plain text.
- Images are never loaded from a message, because a remote image would tell its server that the message was read. They appear as links. Images that Codex generates or that you attach are shown as before.
- A message longer than 50,000 characters, or one that takes unusually long to format, is shown as plain text.

The Markdown parser, [marked](https://github.com/markedjs/marked) 18.0.14, is bundled with the app under `web/assets/vendor/` with its MIT license, so the chat does not load scripts from another server. Codex decides how it writes its answers; to ask for Markdown, add an instruction to `/config/AGENTS.md` as described under [Task Output](https://github.com/moryoav/home-assistant-codex/blob/main/README.md#task-output).

### Queueing messages while another chat works

From **0.1.69**, you can send the next request without waiting for a working chat to finish. The worker still runs one task at a time, because two runs could edit the same files, reload automations, or restart Home Assistant under each other. While a chat is working, a message sent in a new chat or in another saved chat is placed in a queue instead of being refused. The note above the message box says so before you send, and the send button has a dashed outline.

Queued messages are listed under **In queue** at the top of the sidebar, in the order they will start, with their place in line. Opening one shows the message with a dashed outline and an **In queue · not sent yet** label. Until it starts, choose **Edit** to change its text (Enter saves, Escape cancels) or **Remove** to take it out of the queue. Removing the message of a chat that has not started removes that chat. Attached images wait with the message and are removed with it.

Up to 50 messages can wait at once. Each chat can have one waiting message, and the chat that is working cannot queue a follow-up to itself. The model and reasoning pickers are locked for a chat while its message waits. The queue keeps the chat's selected overrides; inherited app defaults are resolved when the message starts.

When the running task ends, whether it completed, failed, was stopped, or needs your reply, the oldest queued message starts on its own. This also happens when the web UI is closed. The queue is stored in `/data/message_queue.json` and continues after a worker restart. A message leaves the stored queue only after its chat or exchange is saved, so if the worker stops at that moment the message is either still waiting or recorded as an interrupted exchange, never lost. If a queued follow-up can no longer start, for example because its saved session was removed, it is recorded as a failed exchange in its chat and the next message starts. Deleting a chat removes its waiting message.

API: `POST /tasks`, `POST /tasks/<task_id>/continue`, and `POST /tasks/<task_id>/reply` accept `"queue": true`. With it, a request made while another task is active returns HTTP 202 with `status: "in_queue"`, `task_id`, `queue_id`, `position`, and `active_task_id` instead of HTTP 409. A request made while messages are still waiting joins the queue behind them in the same way. When nothing is running and the queue is empty, the task starts as usual. Without it the endpoints behave as before, so automations and the Home Assistant actions are unchanged. `GET /queue` and the `queue` list in `GET /tasks` return the waiting messages in order, each with `queue_id`, `task_id`, `new_chat`, `title`, `message`, `chat_settings`, `prompt_attachments`, `position`, `created_at`, and `updated_at`. `POST /queue/<queue_id>` with `{"message": "..."}` replaces the text, and `DELETE /queue/<queue_id>` removes the message. Both return HTTP 404 once the message has started. `GET /tasks/<task_id>` includes `queued_message` for a chat with a waiting message. For a chat that has not started, it returns a placeholder with `status: "in_queue"` and no turns; that chat joins the `tasks` list under the same `task_id` when its message starts. `GET /status` reports `queued_message_count`. A second message for a chat that has one waiting, whether it asks for the queue or not, a full queue, and a settings change for a chat with a waiting message return HTTP 409.

### Per-conversation model and reasoning

From **0.1.48**, the pill below the message box opens a model menu and a reasoning slider. Selecting a value in a saved chat saves it immediately; selections for a new chat are saved with its first message. Both persist across worker restarts. Changes apply to the next message and preserve the saved session. Controls are disabled while that conversation is running.

A chat without a model of its own follows the app's model setting. The model button shows the model set in the app options or, when that option is `default`, the model Codex picks for the signed-in account. The worker reads the latter from Codex's own status report when it checks the quota, and shows GPT-6.2 Sol, the bundled CLI's catalog default, until the first report. The menu marks that model, and choosing it makes the chat follow the app setting again. The reasoning reset button inherits the app's reasoning setting. These can be reset independently. New and older chats without saved overrides inherit both defaults. When an exchange starts, it records its resolved `execution_settings` so that later changes to the defaults apply to future exchanges. Queued messages resolve inherited defaults when they start.

The chat model picker lists the currently supported models from the add-on model selector. GPT-6.2 Sol, GPT-6.2 Astra, GPT-6 Astra, GPT-6.1 Sol, GPT-6.1 Terra, GPT-6 Sol, GPT-5.6 Sol, and GPT-5.6 Terra offer Low, Medium, High, Extra High, Max, and Ultra. GPT-6 Luna and GPT-5.6 Luna offer Low through Max. Ultra enables automatic task delegation. With the add-on model on `default`, the levels are those of the model Codex picks. A model the worker has no entry for gets the common Low through Extra High choices. If switching models makes a saved reasoning choice incompatible, the UI resets reasoning to the add-on default. An inherited reasoning level that the model does not support falls back to Medium. So does a level saved in a chat that follows the add-on model, when that model changes to one without the level. The saved level applies again once the model has it. A chat that had GPT-5.5 selected continues on GPT-5.6 Sol, the next model up, and keeps its reasoning level. Model availability still depends on the account. The CLI reports unavailable-model errors.

The authenticated worker API exposes `GET /chat-options` for choices and defaults, with `default_model` naming the model a chat without its own selection runs on, and `POST /tasks/<task_id>/settings` with `{"chat_settings": {"model": "gpt-6-astra", "reasoning_effort": "xhigh"}}` to save selections for an idle chat. Each value can be `null` to inherit the add-on default. `POST /tasks`, `/tasks/<task_id>/continue`, and `/tasks/<task_id>/reply` also accept the optional `chat_settings` object. Omitting the object preserves existing selections. Invalid models and reasoning levels, and a level the selected model lacks, return HTTP 400; changes to active chats return HTTP 409. `GET /tasks/<task_id>` includes the saved `chat_settings`. Home Assistant actions continue using their existing parameters and honor settings already saved for the conversation.

### Live activity

The chat shows activity between your message and Codex's answer. It includes reasoning headlines, progress notes, commands, file edits, web searches, and tool calls. Failed commands and errors are highlighted. When a run stops or fails, the list ends with a **Stopped** or **Failed** row. Activity opens by default while the run is in progress. After it finishes, use **Show activity (N steps)** to see the steps. You can also expand the saved activity for earlier exchanges that contain an approval or tool question.

From **0.1.63**, the list starts as soon as a message is accepted. The worker reports its own steps alongside those of Codex: recording the state of the configuration files, saving a full snapshot when that option is on, starting Codex, waiting for its first response, and checking the changes afterwards. The heading shows how long the exchange has been running, and its dot pulses for as long as the run lasts.

Command output is not shown by default because it can contain configuration secrets. Each command offers **Show output**, which reveals up to 2,048 characters after the same redaction as the task log and marks output that was cut. File edits list paths only. Reasoning summaries and other activity text are limited to 4,000 characters per field, and at most 500 steps are kept per exchange. The task's `codex.log` retains the underlying redacted event stream.

The worker keeps the running exchange's steps in memory and saves them to `<task_root>/<task_id>/turns/<turn_id>/activity.json` whenever a new approval request or tool question arrives and when the run ends. The authenticated endpoint `GET /tasks/<task_id>/activity?after=<seq>` returns `turn_id`, `running`, `seq`, `total`, the steps added or changed after that sequence, and `elapsed_ms` during a run. Add `turn_id` to read the activity of an earlier exchange in the same chat. A step update keeps its original `index`. The worker stores each approval card's position separately so it stays in place as steps arrive and decisions are made. The web UI polls the active turn once a second and pauses when the tab is hidden.

### Generated images

From **0.1.49**, images that Codex generates during a conversation appear in the chat under the response that produced them. Click an image to open it at full size, or use **Download** to save it. Images stay with their exchange across reloads, worker restarts, and continued conversations.

Image generation uses Codex's built-in `image_gen` tool with the signed-in ChatGPT account. It needs no separate OpenAI API key. Tool availability and usage limits depend on the account.

After each run, the worker reads the session's rollout file under `/data/codex-home/sessions` and looks for completed `image_gen.generation` items that were not already present before the exchange. This works in all sandbox modes, including for images absent from the live event stream. Codex saves each result under `/data/codex-home/generated_images/<session_id>/`. The worker copies the file into `<task_root>/<task_id>/turns/<turn_id>/attachments/` and records metadata on that exchange. If the saved file is missing, the worker decodes the inline result from the rollout instead. The original stays where Codex saved it so follow-up edits in the same conversation keep working.

The task prompt tells Codex that generated images are attached automatically and that it should leave them at the default save location unless the user asks for a file at a specific path, for example under `/config/www` for use on a dashboard.

Limits and retention: only PNG, JPEG, GIF, and WebP content is accepted, checked by inspecting the file rather than trusting its name. Files larger than 25 MiB and images beyond the first 12 per exchange are skipped and noted in the task log. Attachments are retained with the task history and are removed when the task directory is deleted; there is no automatic expiry for generated images. The worker serves them through its authenticated attachment API and does not publish them under `/config/www`; Codex can copy an image there if you request it.

API: `GET /tasks/<task_id>/attachments/<attachment_id>` returns the image with its recorded content type and `X-Content-Type-Options: nosniff`. Add `?download=1` for a download disposition. The endpoint requires the worker API token or an authenticated Home Assistant Ingress session. Before sending, it re-checks the stored file's size, SHA-256, and image signature against the recorded metadata, and returns HTTP 404 for unknown, missing, oversized, or altered files. `GET /tasks/<task_id>` and `codex_cli.get_task` include an `attachments` list on each turn and on the task-level result for the latest exchange. Each entry has `attachment_id`, `kind` (`image`), `name`, `mime_type`, `size`, `sha256`, `created_at`, `revised_prompt`, `generation_id`, `path` (relative to the task directory), and `url` (relative to the worker). The `codex_cli_task_result` event includes the same `attachments` list; it is empty for cancelled and failed launches.

If an image does not appear, open the task log and look for `Skipped image generation` or `Could not attach image generation` lines, which explain why the worker did not attach the file.

### Attaching images

From **0.1.51**, you can attach images to a message: a screenshot of a dashboard problem, a photo of a device, or a design mockup. Use the paperclip button next to the model pill, paste an image from the clipboard into the message box, or drop image files onto the composer. Pending images appear above the message box with a remove button and go out with the next message, in a new chat or when continuing a saved one. They then appear with your message in the conversation and stay with it across reloads and worker restarts.

Codex receives each image with the message as a `localImage` input in new and continued app-server turns. The task prompt also names the attached files. Images become part of the saved session and can contribute to the context of later turns, so the UI resizes images whose longest edge exceeds 2048 pixels before uploading.

In the Home Assistant Android app, the paperclip picks one image at a time; use it again to add more. The app's file chooser returns nothing when a multi-select picker is used, so the web UI asks Android WebViews for a single selection. Paste and drag-and-drop still accept several images at once.

Limits: PNG, JPEG, GIF, and WebP only, checked by inspecting the bytes rather than the file name; at most 6 images per message and 10 MiB per image after resizing. The worker stores attached images under `<task_root>/<task_id>/turns/<turn_id>/attachments/`, serves them through its authenticated API, and removes them with the chat. It does not publish uploads under `/config/www`.

API: `POST /tasks`, `POST /tasks/<task_id>/continue`, and `POST /tasks/<task_id>/reply` accept an optional `attachments` list of `{"name": "shot.png", "data": "<base64>"}` objects; a `data:` URL prefix is tolerated. Invalid entries return HTTP 400 and no task or turn is created, and requests over roughly 81 MiB return HTTP 413. Each turn in `GET /tasks/<task_id>` and `codex_cli.get_task` lists its uploads under `prompt_attachments` with the same fields as generated images plus `origin: "user"`; generated images carry `origin: "codex"`. `GET /tasks/<task_id>/attachments/<attachment_id>` serves both kinds with the same checks. The `attachments` list on the task result and in the `codex_cli_task_result` event contains only images generated by Codex.

### Managing chats

From **0.1.50**, each chat in the sidebar has an actions menu. On desktop, hover over a chat and choose the **⋯** button, or right-click the row. On phones, long-press the chat to open a bottom sheet. With a keyboard, focus a chat and press Shift+F10; arrow keys move between items and Escape closes the menu.

**Pin chat** keeps the conversation at the top of the list under a **Pinned** heading, ahead of the recently active chats; **Unpin chat** returns it to the recent list. **Rename** opens a dialog for a new title, which appears in the sidebar and the conversation header. Neither action changes the chat's `updated_at` time or its saved messages. **Delete** asks for confirmation, then removes the conversation and its saved history. The delete action is unavailable while that chat is running; stop the task first.

Deleting a chat removes `<task_root>/<task_id>/`, including prompts, output, backups, and attachments, and the entry from the task index. The worker also attempts to remove the Codex session rollout file under `/data/codex-home/sessions` and generated images under `/data/codex-home/generated_images/<session_id>/`. Failures to remove those session files are logged. Deletion cannot be undone in the chat UI and does not erase copies in separate Home Assistant backups.

API: `POST /tasks/<task_id>/pin` with `{"pinned": true}` or `{"pinned": false}` returns the saved state. `POST /tasks/<task_id>/title` with `{"title": "Porch lights"}` trims and collapses whitespace, rejects empty titles and titles longer than 200 characters with HTTP 400, and returns the stored title. Both work on running chats and return HTTP 404 for unknown tasks and HTTP 500 if the metadata could not be written, in which case the previous values are kept. `DELETE /tasks/<task_id>` returns HTTP 409 for queued or running tasks, HTTP 404 for unknown tasks, and HTTP 500 if the task files could not be removed, in which case the chat stays listed. Summary entries from `GET /tasks?summary=true` include a `pinned` flag, and `order=pinned_first` lists pinned chats before the others while keeping the most recently updated first within each group. The `codex_cli.list_tasks` action keeps its existing `created_asc` and `updated_desc` orders.

### Continuing and browsing chats

`codex_cli.continue_task` accepts `task_id` and `message` and resumes completed, waiting, failed, or cancelled tasks. The old `reply_task` action remains restricted to tasks waiting for input. Both use the same resume implementation. Continuation requires a saved session under `/data/codex-home/sessions`; the worker does not fall back to a fresh chat if it is missing.

`GET /tasks` and `codex_cli.list_tasks` accept optional `limit` (1–500), `offset`, `status`, `order` (`created_asc` or `updated_desc`; the worker API also accepts `pinned_first`), and `summary` parameters. `summary: true` returns compact entries for the sidebar. Without filters, all tasks are returned in their original creation order. `GET /tasks/<task_id>` includes `turns`, `history_incomplete`, and `can_continue`. The latter indicates an eligible task with a recorded session ID; availability of its session file is checked when continuing. `POST /tasks/<task_id>/continue` accepts a JSON `message`.

Each new exchange stores its user message, timestamps, status, and response in the task's `turns` list. Prompts, final output, backups, and the list of changed files are stored separately under `<task_root>/<task_id>/turns/<turn_id>/`. The task-level result and existing result events continue to describe the latest exchange. Old tasks are adapted from their available prompt, replies, and last result, with a notice that earlier responses may be missing. History is retained until its files are removed; there is no automatic expiry, except for [backups](#backups).

For local browser checks, run `python codex-cli-worker/tests/web_fixture.py` from the repository root, then `node codex-cli-worker/tests/browser_smoke.cjs` with Playwright available. The fixture uses temporary storage and simulated responses, and never launches Codex or contacts Home Assistant. Set `CODEX_CHAT_BROWSER=msedge` to use installed Edge, and optionally `CODEX_CHAT_QA_DIR` to choose a screenshot directory outside the repository.
