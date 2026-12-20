# The Windows setup file

`agent/dist/LapClicker-Setup-<version>.exe` (about 25 MB) installs LapClicker without Python, Node or
any developer tools.

```bash
winget install JRSoftware.InnoSetup                       # once (free)
uv run --project agent python scripts/build_installer.py  # builds the app, then the setup file
```

## What it does

- Installs to Program Files, adds a Start menu entry, and shows up in Windows' installed apps.
- Offers "Start LapClicker when I sign in" (on by default), using the same Task Scheduler task as the
  tray menu.
- Adds one firewall rule: this program only, from the local network only, on every network type.
  Windows calls new Wi-Fi networks "public" by default, so a rule for private networks would leave
  most phones unable to connect.
- Needs administrator rights for those two things. LapClicker itself always runs as the signed-in
  person, never elevated.
- Updating closes the running copy and replaces it. Opening LapClicker while it is already running
  shows the dashboard.
- Uninstalling removes the program, the firewall rule and start at login, and asks whether to also
  remove paired phones and settings (kept unless you say yes). It never touches the start at login
  of another copy, such as one run from source.

`/CURRENTUSER` installs for one person without administrator rights or the firewall rule.

## Status: blocked by Smart App Control until it is signed

On 2026-12-20 the first real install was tried on a Windows 11 laptop with Smart App Control on.
**Windows blocked the setup file, and the program in `agent/dist/LapClicker/` too**: "An Application
Control policy has blocked this file". There is no "run anyway" for this. Windows without Smart App
Control shows the SmartScreen warning instead (More info, Run anyway).

So the setup file compiles and its script is checked by tests, but **installing, updating and
uninstalling have not been run for real yet**. Turning Smart App Control off to test would prove
nothing for the people who have it on.

Ways to a signed program, as looked up on 2026-12-20 (check the current terms before applying):

| Way | Cost | Notes |
|---|---|---|
| **Microsoft Store** (chosen, package ready: [MICROSOFT_STORE.md](MICROSOFT_STORE.md)) | Free registration for individuals | Microsoft signs the package. Needs an ID check of the developer |
| SignPath Foundation | Free for open-source projects | Keeps the setup file. Only open-source components, builds made by CI, and the publisher shown is SignPath Foundation |
| Azure Artifact Signing | Monthly fee | Individuals reportedly only in the USA and Canada |
