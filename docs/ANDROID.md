# LapClicker for Android

The Android app is the same phone app as the page the laptop serves (`web/`), built with
`npm run build:android` and packaged with [Capacitor](https://capacitorjs.com). On top of the
browser version it:

- **finds laptops on the Wi-Fi by itself** (mDNS, through Android's NsdManager);
- **remembers each laptop by its fixed id**, so a new network address never means pairing
  again. It follows the laptop to wherever it announces itself;
- **reconnects without sending its token** (`auth.prove`, see [PROTOCOL.md](PROTOCOL.md));
- **keeps its pairings encrypted** with a key held in the Android Keystore;
- **shows ads** (Google AdMob) on calm screens only.

For all of that the laptop needs LapClicker installed and running, on the same Wi-Fi. Without it,
the app has a **Bluetooth mode** (below).

## Bluetooth mode (nothing to install on the laptop)

The Wi-Fi / Bluetooth switch at the top of every screen ("Use Bluetooth" in the laptop list and on
the connecting screen) makes the phone an ordinary Bluetooth keyboard, mouse and media
remote, through Android's HID device role. It works with Windows, macOS, Linux and anything else
that takes a Bluetooth keyboard.

| Works | Needs the laptop program over Wi-Fi |
|---|---|
| Trackpad with all its gestures, clicks, scrolling | Laptop screen, tap to click |
| Live typing, shortcuts, key combos | Now Playing, artwork, the exact volume |
| Play/pause, next, previous, volume, mute, video keys | Files, clipboard, app shortcuts, scenes, call button layouts, Ask |

Bluetooth mode invites people to Wi-Fi mode: one tip per tab (a hidden tip returns after a week), a
card in the Laptop tab, and a sheet (`WifiUpgrade.tsx`). If LapClicker is already running on a laptop
nearby, the sheet switches in one tap. Otherwise it shows where to download it, and on Windows can
open that page on the laptop: as its keyboard, the phone presses Win+R and types the fixed address in
`src/lib/site.ts`, only when the button is tapped.

Limits, all from Android or Bluetooth itself:

- Android 9 or later. Some phone makers leave the HID device role out; the app then says so.
- Only while the app is in front. Android ends the connection in the background, and the app
  reconnects when it is opened again. The screen stays on while connected.
- Keys are positions on a US keyboard. The laptop's layout decides the character, and
  characters without a US key (accents, emoji, the rupee sign) are skipped with a message.
- Scrolling moves in whole wheel steps, so it is less smooth than over Wi-Fi.
- A laptop that was paired with the phone before (for calls or files) may not notice the new
  keyboard: remove the phone from its Bluetooth list and pair again.

| Where | What |
|---|---|
| `web/src/lib/hid.ts` | Report descriptor and encoders, and `HidTarget`: the same messages as Wi-Fi mode, as Bluetooth reports |
| `web/src/store/bluetooth.ts`, `web/src/features/bluetooth/` | State and screens |
| `LapClickerBluetoothPlugin.java`, `BluetoothHid.java` | Permission, pairing, the keyboard role, sending reports. No third-party code |

In a browser, `window.__lapclickerBluetooth` stands in for it (`src/lib/bluetoothWeb.ts`).

## Build and run

You need Node.js 22+, JDK 21 (for example Temurin) and the Android SDK (platform 36 and
build-tools 36). Android Studio installs Java and the SDK too.

```bash
cd web
npm install
npm run build:android          # the app's copy of the web app, into web/dist-android
npx cap sync android           # copy it and the plugins into web/android
cd android
./gradlew assembleDebug        # app/build/outputs/apk/debug/app-debug.apk
```

Install the debug APK on a phone with USB debugging on (`adb install -r app-debug.apk`), or copy
it to the phone and open it.

For development in a browser: `npm run dev -- --mode android`. The native parts are stood in
for there (`src/lib/nativeWeb.ts`: laptops come from `window.__lapclickerFakeLaptops`, storage is
plain localStorage), and ads are only recorded (`window.__lapclickerAds`). The Playwright project
`android-app` tests that build this way.

## How the code is split

| Where | What |
|---|---|
| `web/src/app/AndroidApp.tsx` | The app's root: laptop list, connecting screen, discovery, start-up ad |
| `web/src/lib/laptopBook.ts` | Saved laptops by id, the address in use, following a laptop to a new address |
| `web/src/store/laptops.ts` | Loads and saves the book through secure storage; discovery events |
| `web/src/features/laptops/ScanQr.tsx`, `web/src/lib/qrCamera.ts`, `pairLink.ts` | "Scan QR code": the camera, reading the code (jsQR, Apache 2.0), and accepting only a LapClicker address on the local network |
| `web/src/lib/native.ts` | The native plugin's interface |
| `web/android/app/src/main/java/.../LapClickerNativePlugin.java` | Discovery (NsdManager) and Keystore-encrypted storage. No third-party code |
| `web/src/ads/rules.ts` | Where ads may appear and how often (unit-tested) |
| `web/src/ads/ads.ts`, `BannerSlot.tsx` | AdMob: consent, banners, full-screen ads |
| `web/src/lib/capacitorStub.ts` | Keeps Capacitor out of the browser build |

`__ANDROID__` is replaced by `true` or `false` at build time (`vite.config.ts`), so the browser
build drops everything Android-only: no AdMob, no Capacitor, no ads. The check
`grep -il admob agent/lapclicker/static/assets/*.js` finds nothing after `npm run build`.

## Ads

- **Banners** only on calm screens: the laptop list, the More menu, Settings and the Laptops
  screen. Only when the phone is upright: sideways a full-width banner would cover the tab rail.
  The page keeps an empty strip where the banner sits, so it never covers anything.
- **Start-up ad**: Google's *app open* format, on the loading screen, at most once every 4 hours and
  never on the very first start. The loading screen waits up to 3 seconds for it; later than that
  the app opens without one. Google bans ordinary full-screen ads at launch, and any ad that
  arrives once the controls are up.
- **Full-screen ad**: one right after pairing a laptop (Wi-Fi), or after the first connection to it
  (Bluetooth).
- Banners also step aside while a sheet is open, because ads are drawn over the page.
- **Never** on Now Playing, Trackpad, Screen, Keys, Launch, Power, Scenes, Timer, Ask,
  Send, Layouts or Devices: those are used to control the laptop, and Google bans ads where
  people tap them by accident.
- **Consent**: Google's consent form (UMP) appears first where the law requires it (EEA, UK).
  No ad is requested until Google says ads may be shown. Settings shows "Ad privacy choices"
  where Google requires a way to change that choice.
- **Video ads someone asks for** (Google's rewarded format): "Watch an ad, play 30 minutes" on the Games
  page and when the time is up. The button says what it asks and gives, as Google requires, and nothing
  else in the app depends on it.
- **Test ads** are used unless all four real ad unit ids are passed to the build. Real ids are never
  committed:

```bash
VITE_ADMOB_BANNER_ID=ca-app-pub-XXXX/YYYY VITE_ADMOB_INTERSTITIAL_ID=ca-app-pub-XXXX/ZZZZ VITE_ADMOB_APP_OPEN_ID=ca-app-pub-XXXX/WWWW VITE_ADMOB_REWARDED_ID=ca-app-pub-XXXX/VVVV npm run build:android
npx cap sync android
cd android && ./gradlew bundleRelease -PadmobAppId=ca-app-pub-XXXX~AAAA
```

## Premium: gamer mode

Premium is a monthly subscription sold through Google Play Billing (Play Billing Library 9.2.1,
`LapClickerBillingPlugin.java`). It unlocks gamer mode without a time limit; ads stay as they are.

- **Without Premium**, a watched video ad gives 30 minutes (`src/store/playTime.ts`). They are used up only
  while the controls are on screen and connected, are kept on the phone, and at most 2 hours can be saved
  up. Like Premium, this is checked on the phone only.

- **Gamer mode:** a movement stick (W A S D or arrows, eight directions), a look pad that moves the
  mouse, Shoot and Scope (mouse buttons, and they also aim when the finger slides; Scope stays on
  from one tap to the next, or only while held), Jump,
  Crouch, and 0 to 8 extra buttons the person names and binds. Presets for tactical and for fast
  shooters use the usual default keys; no layout carries a game's name. Layouts are kept on the phone (`src/features/gamer/`).
- **On its own layer:** `GamerHost` draws gamer mode next to the app, not inside a tab, so its swipes
  never reach the tabs. `gameScreen` (native) turns the phone sideways, hides the system bars, keeps
  the screen on and excludes the edges from Android's Back gesture.
- **Where people find it:** `games.ts` recognises a game in front on the laptop from the app name and
  title the laptop already sends, and the bar at the top offers "Play ...?". Also Trackpad > Games, the
  first card in More, and one introduction (`GamerIntro`) at the second start, never for subscribers.
- **Wi-Fi mode** sends `key.down` / `key.up`, repeating `key.down` every 500 ms while a key is held
  (the laptop lets go after 2 s without). **Bluetooth mode** sends real keyboard reports with up to
  six keys and Shift, Ctrl and Alt at once. Games with anti-cheat (Valorant's Vanguard) generally
  ignore keys and mouse movement made by software, which is what Wi-Fi mode does, so the app
  points people to Bluetooth mode for those. This has not been tried with Valorant yet.
- **Purchases are checked on the phone only:** Play is asked for an active, not suspended
  subscription when the app starts, and the answer is remembered for offline use. There is no
  server, so the check isn't proof against someone who rebuilds the app from the public source.
- **Not in the browser page.** Gamer mode and billing are left out of the page the laptop serves.

Set up in Play Console, once the app is uploaded:

1. Monetize > Products > Subscriptions > Create subscription, product id `premium_monthly`
   (it must match `PRODUCT_ID` in the plugin), name "LapClicker Premium".
2. Add a base plan: auto-renewing, billing period 1 month. Price AED 5.00 for the United Arab
   Emirates, and let Play set the other countries from it. Activate it.
3. Optional: a free trial offer on that base plan. The app shows it by itself.
4. Testing: add your Google account under Setup > License testing; test purchases are then free
   and renew every few minutes. Install the app from the closed test track, not from an APK, for
   Play to offer the product.

To try gamer mode before Premium is on sale, build a copy with it unlocked:
`VITE_PREMIUM_TEST=1 npm run build:android`, then `npx cap sync android` and `gradlew assembleDebug`.
Settings then says "Test copy", and a release build refuses to start (`refusePremiumTestCopy` in
`app/build.gradle`). Run the normal `npm run build:android` afterwards.

## Release to Google Play

1. Create the upload key once and keep it safe (losing it means asking Google for a reset):
   `keytool -genkeypair -v -keystore lapclicker-upload.jks -keyalg RSA -keysize 4096 -validity 10000 -alias upload`
2. Put `web/android/keystore.properties` next to it (git-ignored):
   `storeFile=../lapclicker-upload.jks`, `storePassword=...`, `keyAlias=upload`, `keyPassword=...`
3. Build the bundle with the real AdMob ids (above): `app/build/outputs/bundle/release/app-release.aab`.
4. In Play Console: a closed test with at least 12 testers for 14 days (new personal accounts),
   then production.
5. Data safety form: the app collects nothing itself. (The camera only reads the laptop's QR code, on the phone.) The AdMob SDK collects the advertising ID,
   device and app interaction data for ads. Google Play Billing handles purchases (declare
   purchase history as collected by Google Play). Declare "Contains ads" and "In-app purchases".
6. Privacy policy: required. It must say the remote control stays on the local network and that
   ads are served by Google AdMob, which uses the advertising ID.
7. `app-ads.txt` on the developer website listed in Play Console, with the line AdMob gives you: `site/public/app-ads.txt`.

## Not done yet

- Call buttons and custom button layouts in Bluetooth mode (key combos work).
- Waking a laptop from the app's laptop list. Wake-on-LAN works from a connected laptop's
  Laptops screen, like the browser version; the phone itself does not send wake packets.
- Android's newer "local network" permission is not requested: it is not enforced for apps
  that target API 36. It must be added when the app targets a later API level.
- Sending a file still sends the token in a header (as the browser version does), unlike
  reconnecting, which uses `auth.prove`.
