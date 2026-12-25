# Putting LapClicker on Google Play, with ads

Every step from an empty account to an app that earns. "You" is the owner of the accounts: anything
with an identity document, a card, a password or terms to accept is done by you alone. Facts were read
on Google's help pages on 2026-12-25; the links are at the end.

## 1. The Play Console account

1. Open https://play.google.com/console/signup, signed in to the Google account that should own the
   app for good. You must be 18 or older.
2. Account type: **Yourself**. An organisation account needs a registered company and a D-U-N-S number.
3. Developer name: what people see under the app's name.
4. Payments profile: your legal name and address, exactly as on your identity document.
   "Cannot create another individual profile for the same country" most likely means this Google account
   already has one, for example from an earlier purchase: close the form and choose the existing profile.
   Check its name and address first, because the documents must match them.
5. Contact email and phone number: both are verified with a code. The developer email is public, so use
   one you don't mind showing.
6. Pay the one-time US$25 with Visa, Mastercard or American Express. Prepaid cards are refused, and the
   fee isn't returned if the details turn out to be wrong.
7. Verify your identity: a clear colour photo of a valid government document, not a photocopy.
8. Verify that you have an Android phone, with the Play Console app on it. The phone number is verified
   after this.

**Your address:** Google Play shows your legal name, country and developer email. If you sell something
in the app, as Premium does, it shows your full address too.

## 2. The AdMob account (ads)

1. Open https://admob.google.com with the same Google account. Pick the country with care: it can't be
   changed later.
2. Accept the terms, verify the phone number and add the payment details. Approval usually takes up to
   24 hours, rarely up to two weeks.
3. Apps > Add app > Android > "No" to being listed on a store > name it LapClicker.
4. In the app, Ad units > Add ad unit, four times: **Banner**, **Interstitial**, **App open**,
   **Rewarded**.
5. Copy the app id (it has a `~`) and the four ad unit ids (they have a `/`). They aren't secret, but
   they are passed to the build and never committed: keep them in `web/android/admob.properties`,
   which git ignores.

Never tap your own ads: Google closes accounts for it. Every build uses Google's test ads until the
real ids are passed in.

## 3. The signed app

Google takes an app bundle (`.aab`) signed with an upload key. [ANDROID.md](ANDROID.md#release-to-google-play)
has the commands. The key's password is chosen and kept by you; the key file must be backed up.

## 4. The app in Play Console

1. Create app: LapClicker, English, **App** (not Game), **Free**. Free can't become paid later, and
   Premium isn't affected by it.
2. Finish the dashboard's list:
   - Privacy policy: https://lapclicker.vercel.app/privacy/
   - Ads: **yes, it contains ads**.
   - App access: it needs a laptop running LapClicker, so explain how a reviewer gets one, or how to use
     Bluetooth mode, which needs nothing on the laptop.
   - Content rating, target audience and data safety. [ANDROID.md](ANDROID.md#release-to-google-play)
     says what to declare.
3. Store listing: name, descriptions, icon, the wide banner picture and phone screenshots.
4. Store settings: the website is https://lapclicker.vercel.app. AdMob reads `app-ads.txt` from it.
5. Premium: create the subscription `premium_monthly` at AED 5.00 a month, as in
   [ANDROID.md](ANDROID.md#premium-gamer-mode).

## 5. The test Google asks for

A new personal account must run a **closed test with at least 12 people opted in for 14 days in a
row** before it can publish. Ask about 15, in case some leave. Each needs an Android phone and a Google
account, and joins through a link from Play Console. Keep their comments: Google asks what they said
and what changed. Then press "Apply for production"; the review usually takes seven days or less.

## 6. When the app is public

1. In AdMob, link the app to its Google Play page. Google then reviews it, usually in two or three days,
   and only after that do ads run in full.
2. Check in AdMob > Apps > app-ads.txt that it found the file. It is live at
   https://lapclicker.vercel.app/app-ads.txt. The page in AdMob stays empty until the app is on Google Play
   and asks for ads; finding the file can then take a week.
3. Take out "coming soon": the links in `site/src/links.ts`, the Microsoft Store text, and picture 7 (its
   words are in `web/store/pictures.spec.ts`; `npm run store-pictures` draws it again).

## Game names

Riot Games doesn't allow its names or art in a commercial app without a licence, so gamer mode's layouts
are called "Tactical shooter" and "Fast shooter", and the store pictures and texts name no game. A game's
name appears in one place: the "Play ...?" offer, when that game is open on the person's own laptop
(`games.ts`).

## Sources

- Play Console: [getting started](https://support.google.com/googleplay/android-developer/answer/6112435),
  [account types](https://support.google.com/googleplay/android-developer/answer/13628312),
  [verification](https://support.google.com/googleplay/android-developer/answer/10841920),
  [testing for new personal accounts](https://support.google.com/googleplay/android-developer/answer/14151465),
  [creating an app](https://support.google.com/googleplay/android-developer/answer/9859152)
- AdMob: [signing up](https://support.google.com/admob/answer/7356219),
  [app readiness](https://support.google.com/admob/answer/10564477),
  [app-ads.txt](https://support.google.com/admob/answer/9363762),
  [adding an app](https://support.google.com/admob/answer/9989980)
- Riot Games: [legal policy](https://www.riotgames.com/en/legal)
