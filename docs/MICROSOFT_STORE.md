# LapClicker in the Microsoft Store

The Store is how people get the laptop program without Windows blocking it: Microsoft signs what it
publishes (see [WINDOWS_INSTALLER.md](WINDOWS_INSTALLER.md) for what happens to unsigned programs).
Updates also arrive by themselves.

## What you do once (about the account, so only you can)

1. Sign up as an **individual developer** at https://storedeveloper.microsoft.com ("Get started for
   free") with a personal Microsoft account. Only that page leads to the free registration; going through
   Partner Center shows the old one, which charges a fee.
   Microsoft checks a government ID and a selfie.
2. In Partner Center: **Apps and games > New product > MSIX or PWA app**, and reserve the name
   **LapClicker**. If it is taken, pick another and tell whoever builds the package.
3. Open **Product management > Product identity** and copy three values into
   `agent/packaging/store_identity.json` (they aren't secret):

```json
{
  "name": "Package/Identity/Name",
  "publisher": "CN=... (Package/Identity/Publisher)",
  "publisherDisplayName": "Package/Properties/PublisherDisplayName"
}
```

## Build the package

```bash
uv run --project agent python scripts/build_store_package.py   # agent/dist/LapClicker-<version>-store.msix
```

It needs Microsoft's `makeappx` and `makepri`: unpack `bin/*/x64` of the NuGet package
[Microsoft.Windows.SDK.BuildTools](https://www.nuget.org/packages/Microsoft.Windows.SDK.BuildTools)
into `agent/build/sdk-tools/`. `--check` builds with a made-up identity, only to prove the package is
valid. Every upload needs a higher version in `agent/lapclicker/__init__.py`, `agent/pyproject.toml`
and `web/package.json` (a test keeps them equal).

## Submit it

1. **Test it with the link first.** Under *Pricing and availability*, choose "available but not
   discoverable" and *Direct link only*. Only then can it be installed on a PC with Smart App Control.
   Make it discoverable once it works.
2. **Packages:** upload the `.msix`.
3. **Submission options, restricted capability `runFullTrust`.** At most 500 characters. The answer sent:
   > Desktop (Win32) program packaged as MSIX. The PC's owner uses their own phone as its remote, which a
   > sandboxed app can't do. When a paired phone asks, it moves the mouse, types and holds keys
   > (SendInput), shows the screen, controls media, volume and power, and opens chosen apps. It runs in
   > the background with a tray icon and answers on the local network. Phones pair with a code shown on
   > the PC. Fixed list of actions, no commands from the phone, never runs as administrator, no server
   > of ours.
4. **Properties:** category *Utilities & tools*; personal information *Yes* (it shows the screen and
   handles the clipboard, on the local network only); privacy policy
   https://lapclicker.vercel.app/privacy/.
5. **Notes for certification.** Suggested text:
   > LapClicker has no main window: it opens its dashboard in the browser and adds a tray icon. To test,
   > open the dashboard's QR code on a phone on the same Wi-Fi. No account is needed.
6. Store listing: description, at least one screenshot, the age rating questions.

## Send an update

Only once the version before it has been published: a submission in certification can't be changed
without cancelling it.

1. Raise the version (three files, above) and build the package.
2. In Partner Center, open LapClicker and start an update of the submission.
3. **Packages:** upload the new `.msix` and remove the older one.
4. **Store listing:** fill in "What's new in this version", and replace the pictures and the 300 x 300
   logo if the look changed.
5. Submit. The other sections keep their answers.

After it is public, put the Store link into `web/src/lib/site.ts`, so Bluetooth mode's "Open the page
on my laptop" leads there.

## The pictures

```bash
cd web
npm run store-pictures     # web/store/out/1-....png to 8-....png, 3840 x 2160
```

`web/store/screens.spec.ts` photographs the real app and the laptop's page, with the tests' stand-in
laptop. `pictures.spec.ts` puts those photos into the eight designs. Upload them in the order of their
numbers: the first is the one people see. `captions.txt` has a caption for each. The films, notes, slides
and the game on the screens are drawn in `art.ts` and `arena.ts`, so nothing of someone else's is shown.
Gamer mode is only in the Android app: until that is out, its picture says "coming soon". Microsoft may
cover the bottom third with text, so a check keeps every headline above it.
The website needs its packages installed too (`npm install` in `site/`), for its typeface.

## How the Store version differs

| | Store version | From source or the setup file |
|---|---|---|
| Start at sign-in | Windows' own startup apps, on after the first start | Task Scheduler |
| Firewall | declared in the package: TCP 7777 and UDP 5353 | the setup file's rule, local network only |
| Updates | by the Store | by hand |

The package can only declare ports and network types, not "local network only". Another port set in
`config.json` isn't covered: Windows then asks.

## Tested so far (2026-12-25)

The package builds and Microsoft's `makeappx` accepts it; its manifest and the start at sign-in logic
have tests. Version 1.1.0
passed certification and is in the Store since 2026-12-23, by direct link only:
https://apps.microsoft.com/detail/9N8JXTJ3N3G7. Version 1.1.1, with the new logo and pictures, was
submitted on 2026-12-25 and is live since the same day. The owner installed
it from the Store and controlled the laptop from a phone's browser on 2026-12-25: it worked. Not checked as a
Store app yet: starting at sign-in, updating from 1.1.0, and the Android app connecting to it.
