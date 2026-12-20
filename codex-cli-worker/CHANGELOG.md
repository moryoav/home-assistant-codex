# Changelog

## 0.1.89

- Updated the bundled Codex CLI to [0.179.0](https://github.com/openai/codex/releases/tag/rust-v0.179.0).
- Added GPT-6.3 Astra to the app configuration and chat model picker. With the model set to `default`, Codex may choose GPT-6.3 Astra for eligible accounts.
- Removed GPT-5.6 Sol and GPT-5.6 Terra ahead of [their retirement for most Codex users](https://learn.chatgpt.com/docs/models). Choose GPT-6.2 Sol or GPT-6.1 Terra, respectively, if you were using either model. GPT-5.6 Luna is still available.
- Removed the retired GPT-5.5 model, the legacy GPT-5.3-Codex alias, and the unsupported Minimal reasoning option.

This version requires a manual app update. If the app configuration still uses a removed value, open **Configuration** and choose a supported model or reasoning level before updating. If an existing chat uses a retired model, pick a supported model in that chat before sending another message.

## 0.1.88

- Improved dashboard verification for script errors reported as `Object`. The report shows the available error message, code, and source locations. It strips sensitive URL details and redacts recognized credentials.

Update the worker app to **0.1.88** for these diagnostics.

## 0.1.87

- Added optional Native Remote Control in **Settings** with controls to start the host, pair a device, and stop it.
- Restored Remote Control when the worker starts if it was left enabled. Applied the worker's sandbox limit and native user approvals to remote sessions.
- Added a Settings reminder to use the worker chat for automatic backups, configuration checks, entity verification, and dashboard screenshots, including Fully Kiosk captures.

Update the worker app to **0.1.87** to use Native Remote Control.

## 0.1.86

- Fixed the deprecated Supervisor API token warning in Home Assistant 2026.12. The Codex integration uses Home Assistant's managed Supervisor connection for worker discovery and Core diagnostic logs.

Update the Codex integration to **0.1.86** for this fix.

## 0.1.85

- Explained which dashboard requests are held for approval, unavailable in the inspection browser, or rejected by Home Assistant. Showed when there are no requests to approve.
- Showed recognizable actions and their targets in approval prompts. Made approval for the current capture the default and explained what remembering an action allows.
- Added script pathnames, line and column numbers, and available stack locations with URL credentials, query strings, and fragments removed. Trimmed optional script details first when the report reaches its size limit.
- Updated the bundled Codex CLI to 0.172.0.

Update the worker app to **0.1.85** for these changes. The integration is also available at **0.1.85**.

Find this app useful? Help others find it by [starring the repository on GitHub](https://github.com/moryoav/home-assistant-codex).

## 0.1.84

- Added approval for unfamiliar Home Assistant WebSocket requests during dashboard verification, including custom-card module reads.
- Showed exact parameters, required individual selection for WebSocket requests, and explained how approvals apply across screenshots and retries.
- Grouped optional diagnostic requests so they cannot crowd out other approvals.

Update the worker app to **0.1.84** for these changes. The integration is also available at **0.1.84**.

## 0.1.83

- Added GPT-6.2 Sol and GPT-6.2 Astra to the worker app options and the chat model picker, with reasoning levels from Low through Ultra.
- Updated the bundled Codex CLI to 0.171.0. Its catalog now defaults to GPT-6.2 Sol when the account supports it.

Update the worker app to **0.1.83** to use the new models. The integration is also available at **0.1.83**.

## 0.1.82

- Added chat support for MCP confirmations and fixed-choice connector questions, including optional answers, dismissal, and expiry.
- Kept approval cards and selected answers in their original positions in the activity timeline, including after reopening a chat.
- Made Full access grant permissions automatically while still showing connector questions that need an answer.

Update the worker app to **0.1.82** for these changes. The integration is also available at **0.1.82**.

## 0.1.81

- Added the OpenSSH client for optional connections to existing SSH servers, including Home Assistant's SSH apps, NAS devices, and Linux machines.
- Excluded the worker's `.ssh` directory from Home Assistant app backups. Connections must be set up again after restoring a backup.
- Documented setup through chat, verified server identities, remote key restrictions, and use of the existing sandbox command approvals.

Update the **Codex CLI Worker** app to **0.1.81** for SSH client support. The **Codex** integration is also released as **0.1.81** so that both carry the same version; its code is unchanged.

## 0.1.80

- Updated the bundled Codex CLI from 0.160.0 to 0.165.0, including fixes for session resume, compaction, retries, and cancellation.
- Added GPT-6.1 Terra to the app options and chat model menu, with reasoning levels from Low through Ultra. Availability depends on the signed-in account.
- Preserved the existing model defaults, saved model choices, and HAOS sandbox compatibility workaround.

Update the **Codex CLI Worker** app to **0.1.80** to use GPT-6.1 Terra and the updated CLI. The **Codex** integration is also released as **0.1.80** so that both carry the same version; its code is unchanged.

## 0.1.79

- Added fresh screenshots from Fully Kiosk devices displaying the dashboard view being verified, alongside the existing desktop and mobile screenshots.
- Matched devices through their current-page sensors, including renamed entities and kiosk URL flags. Devices displaying other views are skipped silently.
- Kept screenshots in the existing verification results and image storage, without navigating, refreshing, or waking the devices.
- Preserved browser screenshots when an optional kiosk image write fails.
- Removed partial image files after write failures and discarded screenshots if browser permissions are revoked during kiosk collection.

Update the worker app and integration to **0.1.79**, then restart Home Assistant, to include matching Fully Kiosk screenshots in dashboard verification.

## 0.1.78

- Allowed built-in state and numeric-state condition subscriptions, including nested logical conditions, without browser approval.
- Allowed passive Knob Swipe Navigation rotation subscriptions while keeping navigation result writes and Browser Mod connections separate.
- Explained remaining WebSocket blocks, approval availability, and Home Assistant access restrictions in verification evidence.
- Bounded active condition subscriptions across capture connections and released their slots after failures, confirmed unsubscriptions, or connection closure.

Update the worker app and integration to **0.1.78**, then restart Home Assistant.

## 0.1.77

- Fixed one-off approval isolation after restarts, private verification details in status responses, and matching of repeated query parameters.
- Added batch approval of additional dashboard browser requests, with capture-only retries and optional remembered permissions for the Home Assistant installation and dashboard view that survive restarts.
- Added permission inspection and revocation in Settings, stale-request rejection, bounded storage, approval history, and cancellation of captures using revoked permissions. Unsupported saved entries are ignored individually, and an unreadable permissions file can be removed from Settings.
- Added a bounded raster map capability that keeps map tokens outside page scripts. Kept known controls, writes, URL signing and camera signaling blocked; physical WallPanel observation is separate.
- Moved Home Assistant's WebSocket connection into the dashboard browser controller, keeping the real connection and access token outside page scripts and enforcing the read-only checks.

Update the worker app and integration to **0.1.77**, then restart Home Assistant.

## 0.1.76

- Fixed read-only dashboard verification blocking `recorder/statistic_during_period` and `camera/capabilities` reads.
- Added generic support for registered frontend scripts and stylesheets served through custom HTTP views, including exact version queries, while keeping unrelated requests and writes blocked.
- Clarified that policy-blocked requests are inspection limits and do not establish dashboard or tablet faults.

Update the worker app and integration to **0.1.76**, then restart Home Assistant.

## 0.1.75

- Added **Copy response** below chat answers, including saved answers, to copy their original Markdown while preserving code blocks and YAML indentation. A dialog offers selectable text when automatic copying is unavailable.

Update the **Codex CLI Worker** app to **0.1.75** for response copying. The **Codex** integration is also released as **0.1.75** so that both carry the same version; its code is unchanged.

## 0.1.74

- Fixed successful tasks being reported as failed when an integration refreshes its cookie jar under `.storage` during a run. Home Assistant's iCloud cookie jars, and jars that other integrations such as iCloud3 keep in the same LWP format, are now checked as cookie jars instead of as JSON, and malformed-cookie errors keep cookie contents private.

Update the **Codex CLI Worker** app to **0.1.74**. The **Codex** integration is also released as **0.1.74** so that both carry the same version; its code is unchanged.

## 0.1.73

- Added separate read-only MCP tools for Home Assistant state history and recorder statistics, available in sandboxed modes without shell approval or a manually supplied API token.
- Bounded historical queries by IDs, time range, response size and exchange budget, with explicit truncation, missing-statistics results, timezone-aware timestamps and display units.
- Saved historical data in private temporary JSON files with small tool receipts, so sandboxed calculations can use every saved point without CLI output truncation. Removed files on exchange completion and excluded them from app backups.
- Redistributed unused point allowances and integer remainders across requested sensors.

Update the **Codex CLI Worker** app to **0.1.73** for the history and statistics tools. The **Codex** integration is also released as **0.1.73** so that both carry the same version; its code is unchanged.

## 0.1.72

- Added live permission requests in the chat for sandboxed commands and file changes, with the action, reason, and access scope shown before **Allow once** or **Deny**.
- Added a **Codex needs permission** notification when a request starts waiting, through `notify_service` or as a persistent notification, so a task started by the integration or from a notification does not wait unnoticed. It points to the chat and has no buttons.
- Kept approvals limited to one pending action, with authenticated decisions, redacted history, stale-request rejection, and expiration on cancellation, timeout, connection loss, or restart.
- Blocked approval of hidden action details, displayed file rename destinations, and retained change checks and recovery information when a started exchange fails.
- Blocked approval of input to a command already running outside the sandbox, while showing the input and allowing it to be denied, with a note explaining the limit.
- Kept pending and denied file changes from appearing as completed edits in the activity list.
- Documented `danger-full-access` as the recommended mode, the existing backups, checks, and verification, and the limits of those safeguards. Kept `workspace-write` as the default.

## 0.1.71

- **The chat says when the Codex integration is missing.** The app's web UI works without the **Codex** integration, but some features need it, and it was easy to install the app alone without noticing. The web UI now shows a line at the top of the chat when the integration is not installed, when it is installed but not connected to the app, or when it is older than this app needs. The line stays in view above the messages, on desktop and on a phone, and goes away by itself once the integration is installed, up to date, and connected.
- The app finds the integration by its files in the configuration folder and reads its version there. It knows the oldest integration version it fully works with, and the line names that version when the installed one is older. An integration counts as connected while it keeps calling the app, as it does every 30 seconds. See [how it works](https://github.com/moryoav/home-assistant-codex/blob/main/codex-cli-worker/DOCS.md#integration-check).
- `GET /status` reports this under `integration`: the `state` (`ok`, `starting`, `not_installed`, `outdated`, or `not_connected`), the installed `version`, and the `minimum_version`.
- Kept the integration's status polling active when all its entities are disabled, so a working integration does not appear disconnected in the chat. Polling stops on unload and still respects the integration's system option to disable polling.

Update the **Codex CLI Worker** app and the **Codex** integration to **0.1.71**, then restart Home Assistant, for the line and the status polling change.

## 0.1.70

- **Codex searches a local copy of the Home Assistant documentation.** The worker keeps a copy of the official documentation in private app storage, and Codex searches those files directly instead of searching the web for documentation. Local lookups are faster, and web search stays available for custom integrations, custom cards, and anything the documentation does not cover.
- The copy is downloaded from GitHub in the background when the app first starts, and again after each Home Assistant update. Nothing is downloaded while Home Assistant stays on the same version. Tasks and startup never wait for a download, and a failed download keeps the existing copy.
- **New option: Local Home Assistant documentation** (`local_docs`), on by default. Turn it off to stop the downloads; Codex then uses web search as before. The copy uses about 25 MB and is left out of app backups. See [how it works](https://github.com/moryoav/home-assistant-codex/blob/main/codex-cli-worker/DOCS.md#local-home-assistant-documentation).
- `GET /health` reports the copy under `local_docs`: whether it is enabled and available, its commit and download time, the Home Assistant version it was downloaded under, and the last download error.

Update the **Codex CLI Worker** app to **0.1.70** for the local documentation. The **Codex** integration is also released as **0.1.70** so that both carry the same version; its code is unchanged.

## 0.1.69

- **Queue messages while another chat is working.** The worker runs one task at a time, and the web UI used to make you wait for it before sending anything else. You can now send a message in a new chat or in another saved chat right away. It waits in a queue and starts on its own when the running chat finishes, even if the web UI is closed. Several chats can wait in line.
- Waiting messages are listed under **In queue** at the top of the sidebar with their place in line. In the chat they have a dashed outline and an **In queue · not sent yet** label, so they are not mistaken for sent ones. Until a message starts you can **Edit** its text or **Remove** it.
- The worker stores the queue, so it continues after a restart. Attached images wait with their message.
- The worker API accepts `"queue": true` when starting or continuing a task, and has new `/queue` endpoints to list, edit, and remove waiting messages. Requests without it are still refused with HTTP 409 while a task runs, so automations and Home Assistant actions behave as before.
- A chat that was accepted and is about to run is now labelled **Starting** in the web UI instead of **Queued**.
- **Answer Codex's questions with one tap.** When Codex stops to ask for a decision, it can now offer up to three short answers, such as **Go ahead** and **Don't change anything**. In the chat they are buttons under the question. Picking one sends it as your next message, and you can still type a different answer. When Codex asks whether to go ahead with a change, it is told to say exactly what it would change.
- **Buttons on phone notifications.** With `notify_service` set to a mobile app service (`notify.mobile_app_...`), the notification for a question has a button for each answer, and tapping one sends it. This needs the **Codex** integration at 0.1.69. Other notify services and the persistent notification list the answers in the text.
- An answer goes to the question it was given for. The buttons name the turn that asked, and the worker refuses an answer once that question is no longer the one waiting, so a button on an old notification cannot answer a newer question. The `codex_cli.reply_task` action has an optional `turn_id` for the same check, and works as before without it.
- The `codex_cli_task_result` event and the **Last task** sensor carry `choices` and `turn_id`. The worker API accepts `turn_id`, and `choice` together with it in place of the text, on `/tasks/<task_id>/reply` and `/tasks/<task_id>/continue`.
- An answer picked while another chat is working waits in the queue like any other message. Its chat takes no other message until it is sent, and it is sent only if its question is still the one waiting.
- The answers are a convenience and not a safeguard. Codex decides when to ask, as before.

Update the **Codex CLI Worker** app to **0.1.69** to queue messages and to answer questions from the chat. Update the **Codex** integration to **0.1.69** as well, then restart Home Assistant, for the notification buttons, the `turn_id` field, and the sensor attributes.

## 0.1.68

- **Codex reaches Home Assistant with your token.** With the `HA_TOKEN` option set, Codex was given the token but no address, and tended to use `http://supervisor/core`, which rejects a Home Assistant token with HTTP 401. A reload or restart you asked for then failed, and Codex asked you to do it. Codex now also gets `HA_URL`, the address the token works at, and is told to use the two together.
- The **Home Assistant API URL** option (`ha_url`) is that address. Its default is now `http://homeassistant:8123`, Home Assistant's own address inside the app network; change it only if your Home Assistant uses HTTPS or another port. An installation that still has the earlier default `http://supervisor/core` saved gets the new default, so nothing has to be changed after the update. The app's own calls to Home Assistant are unchanged.
- **The weekly quota shows its reset time again.** Since 0.1.65 the 7d bar had no reset time on hover, and the **Weekly reset** sensor was unknown most of the time. With Codex CLI 0.160.0 the status line follows the weekly limit on the same line, and the worker took the limit from there, where it has no reset time.
- **File names in the worker's notes keep their underscores.** The chat formats the details as Markdown, so a path such as `custom_components/foo/__init__.py` in the notes about saved copies and failed validation showed as a bold "init". Paths in those notes are now inline code. This changes the `details` text that actions and the `codex_cli_task_result` event return: each path is wrapped in backticks.

Update the **Codex CLI Worker** app to **0.1.68**. The **Codex** integration is also released as **0.1.68** so that both carry the same version; its code is unchanged.

## 0.1.67

- **The remaining quota is shown as bars.** Below **Home Assistant workspace** in the sidebar, the 5h and 7d quotas each have a bar next to the percentage. The filled part is the quota left: green, and red when less than 5% is left. Hover over a bar to see when the quota resets. A limit the worker has no value for, such as the 5h limit on a plan without one, keeps reading **Unavailable** and its bar is an empty outline.
- **The model button names the model.** A chat without a model of its own used to show **Default**. It now shows the model it runs on: the one set in the app's **Codex model** option or, when that option is `default`, the one Codex picks for your account. The worker reads that from Codex's own status report when it checks the quota, and shows the model the bundled CLI recommends, GPT-6.1 Sol, until the first report.
- The model menu no longer has a separate **Default** entry. The list marks the model the chat runs on, and choosing the model the app is set to makes the chat follow the app setting again.
- With the **Codex model** option on `default`, such a chat can use every reasoning level of the model Codex picks, including Max and Ultra where the model has them, instead of only Low through Extra High.
- When the model such a chat follows changes to one without the chat's saved reasoning level, the chat runs Medium, as it already showed, instead of answering with an error.
- `GET /chat-options` returns that model as `default_model`. Runs start as before: with the option on `default`, the worker names no model and Codex chooses it.
- The task log route, `GET /tasks/<task_id>/log`, answers only for a saved task. It used to return the `codex.log` of any folder name it was given, which included the sign-in log under `auth`.
- **The Last task sensor's `error` attribute says why the latest task failed.** The integration read it from a field the worker status does not have, so it was always empty. It now reads the task's own error, and the worker records one for every failure: Codex reports a failure, exits with an error or times out, the changed files fail validation, or the worker restarts during the task. Before, it recorded one only when Codex could not be started. The attribute is empty when the task did not fail.
- A worker that has no API token says so in its 503 answer, instead of pointing to the add-on options, where the token is no longer set.

Update the **Codex CLI Worker** app to **0.1.67** for the quota bars and the model name. Update the **Codex** integration to **0.1.67** as well, then restart Home Assistant, for the sensor's `error` attribute.

## 0.1.66

- **Show Markdown as formatting in the chat.** The web UI used to show Markdown symbols as typed, in your messages and in Codex's answers. It now formats them: code blocks between triple backticks, inline code between single backticks, headings, bold and italic text, lists, task lists, quotes, tables, and links.
- Code blocks have their own background and a language label, keep their indentation, and scroll sideways when a line is too long. Wide tables scroll the same way, so the chat stays readable on a phone.
- A single Enter is still a line break. Only the display changes: Codex receives your message exactly as you typed it, and Home Assistant actions and events return the same text as before.
- HTML in a message is shown as text and is never interpreted. Links are limited to web and mail addresses and open in a new tab. Images are not loaded from a message; they appear as links instead.
- The preview of each chat in the sidebar shows the answer without Markdown symbols.
- The Markdown parser, [marked](https://github.com/markedjs/marked) 18.0.14 (MIT), is bundled with the app, so the chat does not load scripts from another server.

Update the **Codex CLI Worker** app to **0.1.66** for formatted messages. The **Codex** integration is also released as **0.1.66** so that both carry the same version; its code is unchanged.

## 0.1.65

- **GPT-6.1 Sol can be selected.** It appears in the add-on model option and in the chat's model menu, between GPT-6 Astra and GPT-6 Sol, and supports reasoning from Low through Ultra. OpenAI describes it as close to Astra for complex work at a lower cost. GPT-6 Sol stays available as the previous version. Model availability depends on your account.
- **GPT-5.5 moves to GPT-5.6 Sol automatically.** OpenAI retires GPT-5.5 from Codex with ChatGPT sign-in on October 14, 2026, so it is no longer in the chat's model menu. A chat that had it selected continues on GPT-5.6 Sol, the next model up, from its next message. An app whose **Codex model** option is GPT-5.5 keeps starting and runs GPT-5.6 Sol; the `gpt-5.5` value stays in the option list only for that.
- A **Model reasoning effort** of `minimal` now runs Medium when the model is left on `default`, as it already did with an explicitly selected model. None of the current models supports `minimal`, and Codex passed it on to the model unchanged.
- Update the bundled Codex CLI from 0.157.1 to 0.160.0. The CLI's built-in model list includes GPT-6.1 Sol from 0.159.1; with 0.157.1, Codex ran it on fallback metadata and ran Ultra as Medium. The `codex exec`, `codex exec resume`, `codex sandbox`, `codex login`, and `codex logout` options the worker uses are unchanged.
- The new CLI's built-in model list recommends GPT-6.1 Sol instead of GPT-6 Astra, so chats that leave the model on **Default** may now run on GPT-6.1 Sol. Select a model explicitly to keep using a specific one.

Update the **Codex CLI Worker** app to **0.1.65** to use GPT-6.1 Sol. The **Codex** integration is also released as **0.1.65** so that both carry the same version; its code is unchanged.

## 0.1.64

- Added an automatically packaged `codex_cli.zip` to GitHub releases for HACS installs and updates.
- Aligned the worker and integration versions with the release tag and added a packaging check that rejects version mismatches.
- Kept worker image publishing in the release workflow, including `amd64`, `aarch64`, and `latest` image tags.
- Standardized HACS and Hassfest validation triggers, README badges, and support buttons.
- Worker and integration runtime behavior is unchanged.

Update both the **Codex CLI Worker** app and the **Codex** integration to **0.1.64**, then restart Home Assistant.

## 0.1.63

- **Messages start faster.** The worker used to archive the whole configuration folder before every message, which on a large configuration took longer than Codex needed to start answering. It now only records which files exist, and reads a file again only when its size or timestamps changed since the last scan.
- **Codex saves the previous version of each file it changes.** Before changing, moving, or deleting a file, Codex copies it to the exchange's `backups` folder. When the run ends, the worker checks that each copy matches the file as it was before the run, lists the saved copies under the answer, and names changed files that have none. Credential files are never copied.
- **New option: Full snapshot before every message** (`full_snapshot`), off by default. Turn it on to keep archiving the whole configuration folder before every message. The worker then fills in the previous version of any file Codex did not copy.
- **New option: Keep backups for (days)** (`backup_retention_days`), 7 by default. Per-file copies and full snapshots are deleted this many days after their exchange ended. The cleanup runs when the app starts, after every exchange, and once an hour, and also removes the archives earlier versions left behind once they are older than the setting.
- **The chat shows that work has started.** The waiting dot pulses from the moment a message is sent, a timer next to it counts how long the exchange has been running, and the worker's own steps (recording the state of the configuration, starting Codex, waiting for its first response, checking the changes) appear in the activity list before Codex reports its first step.
- Recovery copies for a failed configuration check are now read from the `backups` folder instead of a separate `recovery` folder. The task details say how long they are kept, and name affected files that have no saved copy.
- Worker API and the `codex_cli_task_result` event carry `backups` (`path`, `status`, and `copy`) on the task result and on each turn. `GET /tasks/<task_id>/activity` reports `elapsed_ms` while an exchange runs.

Update the **Codex CLI Worker** app to **0.1.63**. The **Codex** integration remains at **0.1.62** and does not need an update. If you want the previous behavior, turn on **Full snapshot before every message** in the app's **Configuration** tab.

## 0.1.62

- Fix discovery of individual static files on Home Assistant Core 2026.9.4 so Browser Mod, Custom Icons, and WebRTC scripts can load during dashboard captures.
- Allow Knob Swipe Navigation's configuration read while keeping knob-event subscriptions and navigation-result writes blocked.
- Test resource discovery and real frontend captures against Core 2026.6.1 and 2026.9.4.

Update both the **Codex CLI Worker** app and the **Codex** integration to **0.1.62**, then restart Home Assistant to load the discovery fix. The navigation configuration read also requires the updated worker.

## 0.1.61

- Load dashboard scripts, icons, and styles from Home Assistant's registered static routes, including integrations that serve assets outside `/local` and `/hacsfiles`.
- Support registered public HTTPS resources, related static assets, Google Fonts, jsDelivr, cdnjs, and unpkg. Fetch external assets without browser credentials, validate public DNS addresses on every redirect, and limit resource size and request counts. Keep service calls and configuration writes blocked.
- Group repeated verification findings by cause, with occurrence counts and affected viewports. Show blocked diagnostic logging and notifications separately from rendering errors. Wait briefly for resource and font loading before captures.

### Upgrade notes

Update both the **Codex CLI Worker** app and the **Codex** integration to **0.1.61**, then restart Home Assistant to load the integration's static-resource discovery. With an older integration, custom static routes remain restricted. External asset servers can see the host's public IP address and requested resource URL. See [verification limits](VERIFICATION.md#dashboard-resources).

## 0.1.60

- Fix premature dashboard capture termination by accounting for shared Chromium memory proportionally instead of counting it repeatedly across processes.
- Add **Browser memory limit (MiB)** to the app configuration, with a default of 1536 MiB and a range of 512 to 8192 MiB for different dashboard sizes and available memory. Include proportional swap, retain a conservative RSS fallback, and report the selected limit and measured peak in capture results. Keep the timeout, single-browser limit, and process cleanup.
- Label the existing browser toggle **Enable built-in browser** and explain its RAM use. Turning it off prevents browser launches and screenshots while retaining state and configuration checks.
- Release fetched page response bodies after delivery to reduce retained memory.
- Test the complete worker capture path, including memory enforcement, temporary authentication, screenshot storage, and session cleanup, alongside shared-memory and over-budget regressions.

Update the **Codex CLI Worker** app to **0.1.60**. The **Codex** integration remains at **0.1.58** and does not need another update for this fix. Browser verification can be disabled on systems with limited memory.

## 0.1.59

- Fix dashboard browser setup for Home Assistant's internal HTTP address by limiting Chromium's secure-context exception to the selected Core origin.
- Allow read-only calendar events and weather forecasts needed by dashboard cards, while continuing to block service calls, writes, external resources, and redirects.
- Report separate browser launch, context, and permission setup stages. Test the full browser path on loopback and non-loopback HTTP with packaged Chromium on both architectures.

Update the **Codex CLI Worker** app to **0.1.59**. The **Codex** integration remains at **0.1.58** and does not need another update for this fix.

## 0.1.58

- Add authenticated configuration checks, bounded Core log reads, entity state expectations, and fresh dashboard configuration readback as task tools.
- Bundle Chromium for desktop and mobile dashboard inspection, with screenshots and verification results kept with each conversation turn. Report blocked requests, missing cards, browser errors, and unavailable checks explicitly.
- Create temporary local browser sessions through the Codex integration, without a Home Assistant password or manually created long-lived token. Restrict browser requests and revoke sessions on completion, expiry, and integration unload.
- Remove Supervisor credentials from AI subprocess environments and exclude known credential files from new recovery snapshots while retaining change detection.
- Include default storage dashboards in automatic saves and verification. Add an option to disable browser work on systems with limited resources.

Update both the **Codex CLI Worker** app and the **Codex** integration to **0.1.58**, then restart Home Assistant. See [verification behavior and limits](VERIFICATION.md).

## 0.1.57

- **GPT-6 Sol and GPT-6 Luna can be selected.** Both appear in the add-on model option and in the chat's model menu. Sol is the workhorse for coding and everyday work and supports reasoning from Low through Ultra; Luna is the fast and affordable choice for easier tasks and supports Low through Max. GPT-5.6 Sol, Terra, and Luna stay available as older models. Model availability depends on your account.
- Update the bundled Codex CLI from 0.154.0 to 0.157.1. The new models need CLI 0.155.0 or later; with 0.154.0, Codex ran them on fallback metadata. The `codex exec`, `codex exec resume`, `codex sandbox`, and `codex login` options the worker uses are unchanged.
- Keep the remaining-quota display working with the new CLI. Codex 0.157 renamed its first-run folder prompt to **Trust this folder?**, which the quota check did not recognize, so its `/status` request was swallowed by the prompt. The check now answers either prompt. It also runs the CLI with `--no-daemon`, so it never starts or attaches to Codex's new shared background server.

Update the **Codex CLI Worker** app to **0.1.57** to use GPT-6 Sol and GPT-6 Luna.

## 0.1.56

- **Home Assistant checks the configuration after YAML edits.** When a task adds, changes, or deletes YAML files outside `.storage`, the worker now asks Home Assistant to check its configuration, the same check as Developer Tools, in addition to the existing YAML and JSON syntax pass. A failing check marks the task as failed and shows Home Assistant's error in the chat under the answer; a passing check shows a short confirmation. If the check cannot run, the task still completes and the answer says the change is applied but unverified.
- **Pre-change copies are kept when validation fails.** The previous version of every affected file is copied out of the turn's snapshot into `turns/<turn_id>/recovery/` and the paths are listed in the task details, so a broken edit can be restored with one copy. Files the task created are listed separately.
- Dashboard saves are skipped for storage files that failed validation, and the skip is reported in `lovelace_results` instead of silently doing nothing.
- New add-on option `config_check` (on by default) turns the Home Assistant check off for slow systems. The syntax pass always runs.
- Worker API and the `codex_cli_task_result` event carry `config_check` (`result` of `valid`, `invalid`, `unavailable`, `skipped`, or `disabled`, with `errors` and `warnings`) and `recovery_files` (`path` and `copy`) on the task result and on each turn.

Update the **Codex CLI Worker** app to **0.1.56** to have Home Assistant check YAML changes.

## 0.1.55

- **The remembered chat opens immediately.** In 0.1.54 the welcome screen showed for a moment on each load while the chat list was fetched, then switched to the remembered chat. The web UI now opens that chat before anything else loads, so the switch is gone. A remembered chat that no longer exists still falls back to a new chat without an error.

Update the **Codex CLI Worker** app to **0.1.55** for the smoother return to your chat.

## 0.1.54

- **The chat you left open is reopened when you return.** Switching to another app on a phone often reloads the panel, which used to land on the welcome screen every time. The web UI now remembers the open chat in the browser and reopens it on the next load. Choosing **New chat** is remembered as well, so the next visit starts fresh.
- If the remembered chat was deleted in the meantime, from another tab or device, the UI opens a new chat without showing an error. The choice is kept in the browser only; the worker does not record which chat you had open.

Update the **Codex CLI Worker** app to **0.1.54** to return to the chat you left open.

## 0.1.53

- **See what Codex is doing while it works.** The chat now shows a live activity list under your latest message: reasoning headlines, progress notes, the commands Codex runs, the files it edits, web searches, and tool calls appear as they happen. Failed commands and errors are highlighted, and a stopped or failed run ends with a **Stopped** or **Failed** row.
- The list stays with the latest exchange after it finishes, collapsed behind **Show activity (N steps)**, and is kept across page reloads. Earlier exchanges do not show steps.
- Command output is not shown by default. Each command offers **Show output** for the first 2 KB, redacted like the task log, with a marker when it was cut. File edits show paths only.
- New add-on option `reasoning_summary` (`concise` by default, or `detailed` or `none`). Codex only reports reasoning when summaries are requested, so the default turns them on. `none` keeps commands and progress notes in the list but hides reasoning. The option is passed to `codex exec` as `--config model_reasoning_summary`.
- Worker API: `GET /tasks/<task_id>/activity?after=<seq>` returns the steps of the latest exchange added since a sequence number, with `running`, `turn_id`, `seq`, and `total`. The web UI polls it once a second while a chat is working. Steps are saved to `turns/<turn_id>/activity.json` when the run ends; at most 500 steps are kept per exchange.

Update the **Codex CLI Worker** app to **0.1.53** to watch Codex work in the chat.

## 0.1.52

- Fix attaching images from the Home Assistant Android app. The app's file chooser returns nothing when the system Photo Picker is opened in multi-select mode, so the paperclip now asks Android WebViews for a single image; use it again to add more. Paste and drag-and-drop still accept several images at once.
- Report why an attached image was not added instead of doing nothing. A file the picker hands over empty or unreadable, a pick made while a message is still sending, and any unexpected failure while preparing an image now show a message above the composer.
- Read images whose size the picker reports as zero before giving up, since some mobile pickers only reveal the content when it is read.
- Do not rely on `crypto.randomUUID` being available; it is missing over plain HTTP in some mobile browsers.

Update the **Codex CLI Worker** app to **0.1.52** to see why an image could not be attached on a phone.

## 0.1.51

- **Attach images to a message.** Use the paperclip button next to the model pill, paste a screenshot into the message box, or drop image files onto the composer. Attached images are sent to Codex with the message, shown with your message in the chat, and kept with the conversation. Works for new chats and for continuing saved ones.
- Images reach Codex through the CLI `--image` option and are named in the task prompt. PNG, JPEG, GIF, and WebP only; up to 6 images per message and 10 MB each. The UI shrinks images larger than 2048 pixels on their longest edge before uploading.
- Worker API: `POST /tasks`, `POST /tasks/<task_id>/continue`, and `POST /tasks/<task_id>/reply` accept an optional `attachments` list of base64 images. Each turn reports its uploads under `prompt_attachments`, attachment entries carry an `origin` of `user` or `codex`, and `GET /tasks/<task_id>/attachments/<attachment_id>` serves both kinds.
- Replace the reasoning level's text arrow with an aligned chevron icon.

Update the **Codex CLI Worker** app to **0.1.51** to attach images to chats.

## 0.1.50

- Add a chat actions menu to the sidebar. On desktop, hover over a chat and use its **⋯** button, or right-click the row; on phones, long-press the chat to open a bottom sheet. The menu also opens from the keyboard with Shift+F10.
- **Pin** chats to keep them at the top of the list under a **Pinned** heading, and unpin them again. Pins persist across reloads and worker restarts.
- **Rename** chats from a dialog. The new title appears in the sidebar and the conversation header without moving the chat in the recent list.
- **Delete** chats after a confirmation. This removes the task directory, the Codex session it could resume, its generated images, and the task index entry. A running chat must be stopped first.
- Worker API: `POST /tasks/<task_id>/pin`, `POST /tasks/<task_id>/title`, `DELETE /tasks/<task_id>`, the `pinned_first` order for `GET /tasks`, and a `pinned` flag on summary entries.

Update the **Codex CLI Worker** app to **0.1.50** to pin, rename, and delete chats from the sidebar.

## 0.1.49

- Show images generated by Codex directly in the chat. When a conversation asks for an image, the worker captures the built-in image generation result, stores a copy with that exchange, and shows it under the response with a full-size link and a **Download** button.
- Keep generated images with their conversation across page reloads and worker restarts, including when a saved chat is continued. Each exchange only shows the images it produced.
- Serve images only through the authenticated worker API at `GET /tasks/<task_id>/attachments/<attachment_id>`. The worker verifies the stored file, its image type, and a 25 MB size limit before sending it.
- Include attachment metadata in `GET /tasks/<task_id>`, `codex_cli.get_task`, and the `codex_cli_task_result` event so automations can reference generated images.
- Tell Codex that generated images are attached automatically, so it does not need to copy them into `/config` unless a specific file location is requested.

Update the **Codex CLI Worker** app to **0.1.49** to see generated images in chats.

## 0.1.48

- Add a compact model picker and a blue reasoning slider below the message box, with rounded menus and a checkmark for the selected model.
- Save model and reasoning choices separately for each conversation, including across worker restarts. Changes apply to the next message while preserving the conversation's context.
- Keep new chats on the add-on defaults, with independent controls to reset the model or reasoning selection.
- Show reasoning levels supported by the selected model, including Max and Ultra where available. Reset an incompatible reasoning selection when switching models.
- Support keyboard navigation, small screens, and light and dark themes for both pickers.

Update the worker app to **0.1.48** to use per-conversation model and reasoning selection.

## 0.1.47

- Show remaining **5h** and **7d** account quota percentages below **Home Assistant workspace** in the web UI sidebar.
- Refresh quota automatically and show reset times on hover when available.
- Identify cached quota while a task is running and show unavailable values clearly.

Update the **Codex CLI Worker** app to see the new quota display.

## 0.1.46

### New chat web UI

Introduce a full chat interface for Codex in Home Assistant, inspired by ChatGPT and Codex. Browse earlier conversations, read their messages and responses, and pick up where you left off without starting a new task every time.

- Browse saved chats in a **resizable left sidebar**, with the selected conversation open on the right.
- **Continue a previous conversation with its saved context**, even after the task has completed, or choose **New chat** to start fresh.
- Read user messages and Codex responses together in a conversation view, with history preserved across worker restarts.
- Use a **mobile-friendly layout** with a conversation drawer, plus light and dark themes.
- Keep account sign-in and workspace instructions together in **Settings**.

### Home Assistant actions and history

- Add `codex_cli.continue_task` for follow-up messages from scripts and automations.
- Add task-list filters, pagination, and compact summaries while preserving existing action defaults.
- Preserve each exchange's messages, responses, snapshots, and change manifests.
- Show available history for older tasks and report a clear error if their saved Codex session is missing.

Update both the **Codex CLI Worker** app and the **Codex** HACS integration to **0.1.46**, then restart Home Assistant to register the new action. Existing tasks remain available; earlier responses already overwritten by older versions cannot be recovered.

## 0.1.45

- Fix the sandbox readiness check added in 0.1.44. It called `codex sandbox linux ...`, but the bundled Codex CLI 0.154.0 has no platform subcommand, so the check tried to run a program named `linux`, reported `Failed to execvp linux`, and blocked every task in the `read-only` and `workspace-write` modes. The check now runs `codex sandbox [options] -- /bin/true`.

## 0.1.44

- Work around an upstream Codex CLI bug ([openai/codex#44329](https://github.com/openai/codex/issues/44329)) that made every sandboxed task fail with `bwrap: Can't mount proc on /proc: Operation not permitted` on hosts that deny a fresh `/proc` mount, including Home Assistant OS. Codex now selects its own no-proc fallback again. This is a temporary, narrowly scoped workaround for the `read-only` and `workspace-write` modes; `danger-full-access` is unchanged.
- Verify a real Codex sandbox execution before reporting the sandbox as ready, so a broken sandbox is reported at startup and before each task instead of failing mid-task.
- See `SANDBOX_TESTING.md` for the scope, verification steps, and how to remove the workaround once upstream is fixed.

## 0.1.43

- Add GPT-6 Astra to the Codex model selector.
- Update the bundled Codex CLI to 0.154.0 for Astra support.
- Document Astra availability and supported reasoning choices.

## 0.1.42

- Add GPT-5.6 Sol, Terra, and Luna to the Codex model selector.
- Remove old and deprecated model choices while retaining GPT-5.5 as a previous-generation fallback.
- Preserve upgrade compatibility for existing GPT-5.3-Codex selections by treating them as the CLI default.

## 0.1.41

- Document how to request optional Markdown-friendly task output through `/config/AGENTS.md` without changing the default worker output contract.

## 0.1.40

- Record task session IDs only from Codex `thread.started` events, retain the requested session as a fallback, and prevent stale reply output from being reused.

## 0.1.39

- Let the installed Codex CLI choose its recommended model by default and migrate the legacy GPT-5.3-Codex selection safely.
- Update Codex CLI to 0.146.0 and make `workspace-write` and `read-only` sandboxing work on HAOS with a capability-dropping Bubblewrap wrapper and a nested AppArmor setup profile.
- Add Codex version and sandbox readiness diagnostics, including the supported no-proc fallback for restrictive containers.
- Harden task launch, cancellation, timeout, and child-process cleanup paths.
- Handle account-specific usage windows, keep the existing 5-hour entities compatible when only a weekly window is reported, and redact account/session data from diagnostic excerpts.

## 0.1.38

- Pin and verify the Codex CLI executable during both architecture builds.
- Disable interactive Codex update prompts in the worker-managed configuration.
- Use the fixed Codex executable path and fail tasks cleanly when it cannot be started.

## 0.1.37

- Updated installation documentation for availability in the default HACS catalog.

## 0.1.36

- Replaced the option-backed `AGENTS.md` writer with an add-on web UI editor for the real `/config/AGENTS.md` file.
- Kept `HA_TOKEN` as the optional masked add-on option passed to Codex subprocesses.

## 0.1.35

- Added optional add-on configuration for writing `/config/AGENTS.md` before Codex runs.
- Added a masked optional `HA_TOKEN` add-on option and passed it to Codex subprocesses as an environment variable.

## 0.1.34

- Added HACS and Hassfest validation workflows required for HACS default repository submission.
- Fixed HACS manifest validation by removing an unsupported legacy key.
- Fixed Hassfest manifest ordering and declared the integration as config-entry-only.
- Added GitHub repository topics required by HACS repository checks.

## 0.1.33

- Updated README badges and screenshot links so HACS can render the project images reliably.
- Added dark-theme brand assets for the HACS and Home Assistant integration views.
- Aligned the custom integration manifest version with the release version.

## 0.1.32

- Added separate timestamp sensors for Codex 5-hour and weekly reset times.
- Fired a `codex_cli_task_result` Home Assistant event whenever a Codex task completed, failed, or needed input. The event data included the final Codex response and task metadata.

## 0.1.31

- Expose usage sensor `reset` attributes as ISO datetime strings and keep Codex's original human text in `reset_text` attributes.

## 0.1.30

- Preserve reset times from the rich Codex `/status` panel when a later TUI footer redraw also contains 5-hour and weekly percentages without reset text.

## 0.1.29

- Submit the Codex TUI `/status` command as typed text followed by a delayed Enter keypress.
- Fix usage probing when Codex accepted `/status` into the prompt line but did not execute it, which prevented the rich status panel and reset times from being captured.
- Add `reset_at` ISO timestamp attributes derived from Codex's reported reset times.

## 0.1.28

- Wait for the rich Codex `/status` panel before finishing the usage probe.
- Keep footer status-line quota values as a fallback when the rich panel does not appear.

## 0.1.27

- Make the 5-hour and weekly usage sensors numeric percentage sensors.
- Parse reset text from richer Codex `/status` output when available and expose it as sensor attributes.

## 0.1.26

- Parse concise Codex usage values from TUI redraw output instead of storing an overlong terminal line.
- Keep usage sensor states short enough for Home Assistant state values.

## 0.1.25

- Detect Codex CLI's trust-directory prompt even when TUI control sequences remove spacing.
- Wait briefly after accepting directory trust before sending `/status`.
- Request Codex's five-hour and weekly limit status-line items during the usage probe.

## 0.1.24

- Handle Codex CLI's trust-directory prompt before sending `/status` in the usage probe.
- Parse the full captured TUI output when looking for usage lines.
- Expose the usage probe `raw_excerpt` on the Home Assistant usage sensors for troubleshooting.

## 0.1.23

- Added best-effort interactive usage probing through a pseudo-terminal to collect Codex `/status` usage lines.
- Exposed parsed 5-hour and weekly usage lines in worker `/status` responses.
- Added integration sensors for 5-hour and weekly usage status lines.
- Refreshed usage status on startup (when logged in), after tasks finished, after login completed, and via periodic status polling.
- Hardened the usage probe so it uses a stable terminal size, defers while tasks are running, and preserves captured output if the TUI exits quickly.

## 0.1.22

- Added logout support through the worker web UI and the `codex_cli.logout` Home Assistant action.
- Improved Codex sign-in QR rendering by adding an explicit white QR background for dark Home Assistant themes.
- Added a documented `dev` branch workflow for canary testing before stable releases.
- Updated image publishing so manual branch builds do not move the `latest` image tag.
- Improved worker discovery when stable and dev worker apps are installed side by side.

## 0.1.21

- Ignore binary Home Assistant storage helper files such as `.pickle` and `.pkl` when building task snapshots.
- Do not fail completed Codex tasks when unrelated binary `.storage` files change during validation.

## 0.1.20

- Added the `model_reasoning_effort` app option with a dropdown for `minimal`, `low`, `medium`, `high`, and `xhigh`.
- Passed the selected reasoning effort to every `codex exec` run using the per-run Codex CLI config override.
- Documented the reasoning effort choices and their speed/quota tradeoffs.

## 0.1.19

- Clarified that ChatGPT Free may work, but ChatGPT Plus or higher is recommended for more practical Codex usage limits.
- Added Assist workflow screenshots to the README.

## 0.1.18

- Improved the README installation flow with contextual Home Assistant and HACS buttons.
- Added a direct sign-in link below the QR code so Codex authentication can be completed from one device.
- Simplified task starts so prompts no longer require a separate title.

## 0.1.17

- Always provision a fresh in-memory worker API token from the integration instead of reusing stale legacy app option values.

## 0.1.16

- Provision the internal worker API token through Supervisor-managed app stdin.
- Keep the worker API token out of both the app configuration UI and the integration config entry.

## 0.1.15

- Moved the worker API token from user-visible app options into private app storage.
- Added secure token bootstrap for the Home Assistant Codex integration.
- Removed duplicate image builds on normal pushes; GHCR images now publish on releases or manual workflow runs.

## 0.1.14

- Advertise the worker app through Supervisor discovery for the Codex integration.
- Document automatic worker connection, Codex device-code prerequisites, and subscription requirements.

## 0.1.13

- Broadened the custom AppArmor profile so the Python/Node worker can start while keeping AppArmor enabled.

## 0.1.12

- Removed the default LAN port publication so the web UI is accessed through Home Assistant Ingress.
- Added exact Ingress proxy source validation in the worker server.
- Blocked direct non-Ingress access to the web UI.
- Required worker API authentication for `/health`.
- Added constant-time worker API token comparison.
- Added a custom AppArmor profile.
- Added README and expanded security documentation.

## 0.1.11

- Added generated worker API token support.
- Added Codex device-code sign-in notifications.
- Added task execution and status APIs for the Home Assistant Codex integration.
