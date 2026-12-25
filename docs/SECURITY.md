# LapClicker security

LapClicker lets a phone drive a laptop's mouse, keyboard and media, so the agent treats every
message as untrusted. This document has the threat model, every mitigation, the list of programs
the agent can start, and the risks that remain.

## Threat model

**What we protect:** control of the laptop (input, keys, apps, power), what's on the screen
(preview), what's playing, the device tokens, and the person's typed text and AI requests.

**Trust boundaries:** the Wi-Fi network, the phone's browser, other websites open on the phone
or the laptop, the laptop's own browser, the AI model's output, and files under `~/.lapclicker`.

| Threat | Who | Mitigation | Residual risk |
|---|---|---|---|
| Someone on the same Wi-Fi takes control | Another device on the network | Pairing needs the 6-digit code shown only on the laptop (5 min, single use, 5 tries/min/IP). Every message after that needs a device token. | Low. Someone who can see the laptop screen can pair while a code is shown; the owner sees new devices in the dashboard and can remove them. |
| Guessing or brute-forcing the code | Network attacker | 1,000,000 codes, 5 attempts/min/IP, single use, 5 minute life | Very low |
| Stolen token | Someone with the phone, or sniffing plain http | Tokens are 32 random bytes, stored only as SHA-256 on the laptop, revocable from the phone or the dashboard | On plain http a Wi-Fi sniffer can read the token. Use HTTPS on untrusted networks. |
| A website drives the agent (CSRF / cross-site WebSocket) | Any page open on the phone or laptop | Origin check on `/ws`; dashboard writes need a custom header plus a localhost Origin; no CORS is allowed | Low |
| DNS rebinding to the dashboard | A website on the laptop | Dashboard requires a loopback client and a localhost `Host` header | Low |
| Remote code execution | Phone, AI model | No message carries a command. Actions come from fixed allowlists. App shortcuts are validated paths with no arguments. URLs must be http(s). No shell anywhere. | Low |
| AI prompt injection or a misbehaving model | Track titles, shortcut names, the model itself | Model output is data only, checked against `AI_ACTION_TYPES` and the protocol models. Ids must exist. Risky steps ask the person first. | A model can still pick the wrong allowed action (for example pause instead of play). |
| Guest overreach | A guest phone | Role table in the router; clicks, scrolling, keys, preview, power, AI and device management are owner-only | Guests can move the pointer and control media and volume, by design |
| Accidental power actions | Owner | Hold-to-confirm plus a 10 s single-use, action-bound token; AI power steps need a confirm sheet | Low |
| Flooding or huge messages | Any connected socket | 300 msg/s, 10 key.text/s, 256 KB frames, 5 s auth deadline, validation never crashes the socket | A flood from a paired phone can make that phone's own input laggy |
| Leaking secrets in logs | Anyone reading logs | Tokens, codes, typed text and AI text are never logged; only lengths and types | Window titles appear in context messages to paired phones, not in logs |
| Screen exposure | A paired guest, a sniffer | Preview is owner-only; frames are never stored; on plain http frames can be sniffed | Use HTTPS for privacy on shared networks |
| Tampered data files | Malware already on the laptop | Files are written atomically; a broken `devices.json` is moved aside and the agent fails closed (no devices); a broken `config.json` stops the agent with a clear message | Malware with the person's account can do anything LapClicker can, by definition |
| Supply chain | Dependencies | Locked with `uv.lock` and `package-lock.json`; no runtime downloads | Normal open-source dependency risk |

## Implemented (Phase 1)

| Area | Mitigation |
|---|---|
| Who can connect | Only paired devices. Pairing needs a one-time 6-digit code shown on the laptop. The code is valid for 5 minutes, works once and rotates after use or expiry. |
| Guessing the code | Pairing attempts are limited to 5 per minute per IP. A wrong or reused code gets the same `invalid_code` answer. |
| Device tokens | 32 random bytes from `secrets`, given to the phone exactly once. `devices.json` stores only the SHA-256 hash. Tokens are compared with `hmac.compare_digest`. |
| Roles | The first device is the owner and later ones are guests. Owner-only messages (clicks, keys, power, preview, AI, device management) are refused for guests. The last owner can't be demoted or removed. |
| Revocation | Revoking a device deletes its token hash and closes its open sockets with code 4003. |
| Unauthenticated sockets | Every message except `auth.pair` / `auth.resume` is refused before authentication. Sockets that don't authenticate within 5 seconds are closed (4001). |
| Cross-site WebSockets | The `Origin` header must match the agent's own host and port, otherwise the handshake is refused (HTTP 403). This blocks other websites open on the phone or laptop from reaching the agent. |
| Message flooding | 300 messages/s per connection, `key.text` 10/s, frames over 256 KB rejected (`ws_max_size`). |
| Bad input | Every payload is validated with pydantic (`extra="forbid"`, bounded numbers, allowlisted key names and enums). Bad input gets `ack ok:false` and never crashes the connection. |
| No arbitrary execution | No message carries a command line or arbitrary path. Every action comes from the fixed allowlist in `protocol.py`. AI actions are limited to `AI_ACTION_TYPES`. Shortcut URLs must be http(s). |
| Logs | Commands are logged as JSON lines with type, device, result and timing only. Tokens, pairing codes and typed text are never logged (`key.text` logs only its length). Uvicorn access logs are off because they would record `?pair=` codes. |
| Unauthenticated HTTP | `GET /api/health` returns only `{ok, version, uptime}`. API docs (`/docs`, `/openapi.json`) are disabled. |
| Calibration page | `GET /calibration` is an unauthenticated static test page. It contains no data and only measures clicks made on it. |
| Screen preview | Owner-only (`preview.*`, `input.absclick`), at most 2 frames in flight per phone, and the stream stops the moment the phone disconnects. Frames are never written to disk or logged. |
| Static files | Served by Starlette `StaticFiles` from the package folder only. Path traversal is tested. |

## Subprocess calls

Audited in Phase 10 by searching the agent for every `subprocess`, `create_subprocess_exec`,
`os.startfile`, `os.system`, `shell=True`, `eval`, `exec` and `webbrowser.open`. Every hit is in
this table, none uses a shell, and there is no `eval` or `exec`.

The agent starts external programs only with fixed executables found by `shutil.which` and fixed
arguments. No argument ever contains text from the phone:

| File | Program | Arguments |
|---|---|---|
| `media/macos.py` | `media-control` | `stream`, a fixed command name, or `seek <number formatted by the agent>` |
| `media/linux.py` | `playerctl` | fixed flags, a player name that must be a currently listed MPRIS player, `position <number>` |
| `system/volume.py` | `osascript` / `pactl` | fixed scripts or sink names with integers and booleans formatted by the agent |
| `system/context.py` | `xdotool` (Linux X11) | `getactivewindow getwindowname` / `getwindowpid` only |
| `shortcuts.py` | the preferred browser (found at a fixed install path or by `which`), `/usr/bin/open`, `gio`, or a stored app | one argument: an http(s) URL that has already been validated, or a stored app path or bundle id validated when it was saved (must exist and be an app type). No shell and no extra arguments. On Windows apps start with `os.startfile`. |
| `tray.py` | `/usr/bin/open` (macOS), `xdg-open` (Linux); `os.startfile` on Windows | one argument: LapClicker's own logs folder |
| `tray.py`, `__main__.py` | the default browser via `webbrowser.open` | the fixed local dashboard URL `http://127.0.0.1:<port>/desktop` |
| `packaging/installer.iss` (setup file, not the agent) | `netsh.exe`, `taskkill.exe` | one inbound rule for `LapClicker.exe` with `remoteip=localsubnet`, and its removal; closing LapClicker before uninstalling |
| `autostart.py` | `schtasks.exe` (Windows) | `/create` with an XML file LapClicker writes (fixed program and arguments, the current user), `/query` and `/delete` for the task named LapClicker |
| `system/power.py` | `shutdown` (Windows), `pmset` / `osascript` (macOS), `loginctl` / `systemctl` (Linux) | fixed arguments chosen from the action name |

Power actions also need a single-use, action-bound confirm token that lives for 10 seconds
(`power.prepare` then `power.action`), so a captured or replayed message can't shut the laptop
down.

Windows uses in-process APIs (WinRT, Core Audio, pywin32) and runs no subprocess.

## AI assistant (Phase 8)

- The model's answer is data only. Every action type must be in `AI_ACTION_TYPES` and every
  payload must pass the protocol model for that type (`AI_PAYLOADS`). Shortcut, scene and player
  ids must exist. Anything else is dropped before the phone even sees the plan.
- Execution goes through the same services as the phone's buttons, so the same checks apply
  (http(s)-only URLs, stored app targets, key name allowlist).
- `power.action`, `key.text` over 200 characters and `launch.open` of an app shortcut need
  `ai.confirm` from the same device within 60 seconds.
- `ai.command` and `ai.confirm` are owner-only. Request text and model replies are never logged.
- Keys for Groq and Gemini come only from environment variables. The Gemini key is sent in a
  header, never in the URL. The prompt never includes window titles.
- Prompt injection: text the model sees from the laptop (track titles, shortcut names) could try
  to steer it, but it still can only pick allowlisted, validated actions, and risky ones still
  ask the person first.

## HTTPS (Phase 8)

`--https` (or `https.enabled` in config) serves HTTP and the WebSocket over TLS with the
configured cert and key, and refuses to start if either file is missing. See `docs/HTTPS.md`.

## Desktop dashboard, tray and start at login (Phase 9)

- `/desktop` and `/desktop/api/*` answer only requests from a loopback address whose `Host`
  header is `127.0.0.1`, `localhost` or `[::1]`. Anything else gets 404, so other machines on
  the Wi-Fi can't see it and DNS rebinding can't reach it.
- Every change (`POST`) also needs the `X-LapClicker-Desktop: 1` header and, when the browser
  sends one, a localhost `Origin`. A web page open in the laptop's browser can't add that header
  without a CORS preflight, which the agent never allows, so it can't pair, revoke, pause or
  change settings.
- The page has a nonce-based Content-Security-Policy (`default-src 'none'`), can't be framed
  (`frame-ancestors 'none'`, `X-Frame-Options: DENY`) and isn't cached. Device names from phones
  are only set with `textContent`. The QR code SVG is generated by the agent.
- Settings saved from the dashboard are validated with the config model before they are written.
- "Pause remote control" refuses every control message (input, keys, media, volume, power,
  launch, scenes, timer, preview, AI) with "Remote control is paused on the laptop." Phones stay
  connected and can still pair, ping, list devices and fetch artwork. The flag is saved in
  `config.json`.
- Start at login writes one fixed command, built from the running interpreter or the packaged
  executable: a Task Scheduler task on Windows (sign-in trigger for this user only, run as
  that user with least privilege, never elevated; no admin needed to create it), a LaunchAgent
  plist on macOS, an XDG autostart entry on Linux. Nothing from a phone goes into it.

## Additions after v1.0.0

- **Upload** (`POST /api/upload`): owner token in headers (never the URL), the same Origin check
  as the socket, one upload at a time per phone, a 100 MB cap enforced while streaming, a free
  disk check, cleaned names (no folders, no reserved Windows names, no control characters), no
  overwriting, saved only in `Downloads\LapClicker`, never opened, and marked as downloaded from
  the internet (`Zone.Identifier`) so SmartScreen checks it if someone opens it. Names are not
  logged.
- **Clipboard and links**: owner-only; clipboard text is never logged (only its length); links
  must be http(s) and open in the browser like shortcuts.
- **Site icons**: the laptop fetches the icon of a website shortcut the owner saved. Every host,
  including every redirect, must resolve only to public internet addresses (no LAN, loopback or
  link-local), pages and images are capped at 512 KB, requests time out, and the image is
  decoded and re-encoded as a new 96 px PNG. Nothing from the site is stored or served as-is. A
  phone can't set a shortcut's image.
- **App ids**: an app shortcut may name an installed app's id only if the laptop's Start menu
  lists it; it opens through `shell:AppsFolder`, with no arguments.
- **Layouts**: buttons name only allowlisted actions, and the phone runs them with the existing
  messages, so the same checks apply.
- **Other laptops and Wake-on-LAN**: each agent announces a random id and its network card's MAC
  address on the local network (mDNS), so devices on the same Wi-Fi can see it. Only private or
  link-local addresses are accepted as laptops. A wake packet can only be sent to a laptop this
  agent has seen. Health checks to other laptops send nothing and read only `/api/health`.
- **Lock screen**: plays a silent sound generated on the phone; nothing is downloaded.
- **Wi-Fi address changes**: the laptop remembers its last LAN address in
  `~/.lapclicker/network.json` and checks it every 10 seconds (a local lookup, no packets
  sent). A change only opens the local dashboard; it never changes a device's role. A phone that
  pairs again at the new address is a guest until the person at the laptop makes it the owner.

## Android app (approved 2026-11-30)

- **Reconnecting without the token.** Every socket starts with a fresh 32-byte nonce
  (`auth.challenge`). The app answers with `HMAC-SHA256(SHA-256(token), nonce)`
  (`auth.prove`); the agent checks it against the `SHA-256(token)` it already stores. One try per
  socket, so a wrong or replayed proof needs a new socket and a new nonce. Someone recording the
  Wi-Fi sees only proofs for nonces that will never be issued again. This matters because the
  app connects by laptop id to whatever address announces that id. A device faking the id
  gets a useless proof, never the token. Pairing itself still sends the token once (in
  `auth.ok`), and the file upload endpoint still takes the token in a header.
- **The app's origin.** The socket and `POST /api/upload` also accept `Origin: http://localhost`
  (exactly that, no port), which is where the Android app serves its bundled page. Any page
  with that origin still needs a pairing code, a token or a proof. CORS headers are sent for that
  origin only, and only on the upload endpoint (no cookies are involved anywhere).
- **Only the local network.** The app accepts laptop addresses only in private IPv4 ranges,
  link-local or `.local` names (`isLaptopHost`), both from discovery and when typed. The
  native plugin also drops non-private addresses and malformed ids. Cleartext http/ws is allowed
  in the app's network security config because Android can't limit it to address ranges; the
  app's own checks keep it on the LAN.
- **Scanning a QR code.** Any text can be on a QR code, so the app accepts only
  `http(s)://<local address>:<port>/?pair=<6 digits>`, exactly as the laptop draws it (`pairLink.ts`,
  unit-tested with 15 kinds of wrong codes). Nothing is opened in a browser. The camera permission is asked
  for on "Scan QR code"; pictures are read in memory and dropped, and the camera is off as soon as the
  scanner closes or the app goes to the background.
- **Storage.** Saved laptops (ids, addresses, device ids, tokens) are encrypted with AES-GCM
  using a key that never leaves the Android Keystore. App backups are off, so the tokens never
  leave the phone.
- **Bluetooth mode.** The phone acts as a plain Bluetooth keyboard and mouse. Pairing and
  encryption are Bluetooth's own: the person confirms the pairing on both devices. LapClicker
  sends nothing else and reads nothing from the laptop. The phone is visible to others only for
  the 2 minutes Android asks about each time. Key and button releases are retried until they go
  out, and everything is released when the app leaves the screen, so nothing stays pressed. Typed
  text is never logged. It asks for the "nearby devices" permission only when the mode is picked.
- **Opening the download page** from Bluetooth mode: the phone, as the laptop's keyboard, presses
  Win+R and types one fixed https address built into the app (`src/lib/site.ts`), only when the
  person taps the button. Nothing else can use it.
- **Ads.** The AdMob SDK is closed source (an exception to the "free and open source only"
  rule, chosen to fund the project). It is only in the Android build; the browser build has
  no ad code. Ads run in Google's own views, not in the page, and never on screens that control
  the laptop.

## Gamer mode: keys held down (approved 2026-12-21)

- `key.down` / `key.up` hold only keys from a fixed list: the `key.press` keys without media and
  volume keys, plus Shift, Ctrl and Alt on their own. Never the Windows or Command key, so a game
  button can't open the Start menu.
- A key can't stay stuck: the agent lets go of a key not asked for again within 2 seconds, of every
  key a phone holds when it disconnects or is revoked, and `key.up` works while remote control is
  paused. At most 6 keys per phone.
- Both are owner-only, never queued while offline, and count against the usual message rate limit.

## Windows setup file

- **Firewall.** One inbound rule, for `LapClicker.exe` only and from the local network only, on every
  network type, because Windows calls most home Wi-Fi public. On a shared network (a cafe), others
  there can reach the pairing page, but nothing works without a code from the laptop's screen.
- **Rights.** Setup asks for administrator rights; LapClicker and its sign-in task run as the
  signed-in person. In Program Files, other programs running as that person can't replace it.
- **Microsoft Store version.** Signed by Microsoft. Its package opens TCP 7777 and UDP 5353 for
  LapClicker on every network type; a package can't say "local network only", so pairing is the
  protection there. It declares full trust because it moves the mouse and reads the screen.
- **Not signed yet**, so it can't be told from a tampered copy. `build_installer.py` prints the
  SHA-256 to publish next to it until it is signed (docs/WINDOWS_INSTALLER.md).

## Residual risks and known limits

- Traffic is plain HTTP/WS on the local network unless HTTPS is turned on. Someone who can
  sniff the Wi-Fi could read messages and the device token. Use a trusted network, or HTTPS
  with mkcert or Tailscale (`docs/HTTPS.md`).
- Windows asks whether to allow the agent through the firewall the first time it listens on the
  network. Choose **Private networks** only.
- The packaged app is not code-signed (signing costs money), so Windows SmartScreen may warn
  on first run.
- Pausing remote control doesn't stop a sleep timer or an AI plan that has already started.
- The air mouse and voice input need HTTPS. The mkcert and Tailscale setups are documented but
  not tested here.
