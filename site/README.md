# The LapClicker website

React, Tailwind and Vite, like the phone app. Two pages: the home page and `/privacy/`, which shows
`docs/PRIVACY_POLICY.md`.

```bash
cd site && npm install
npm run dev      # http://localhost:5190
npm run build    # site/dist, plain files for any static host
npm test         # every screen size, the demo, light and dark, links, accessibility
```

- **Links** (stores, LinkedIn, portfolio) are all in `src/links.ts`. A store link of `null` shows
  "Coming soon"; put the address there once the app is live.
- **Live at** https://lapclicker.vercel.app (Vercel project `lapclicker`). It isn't connected to GitHub, so
  a push doesn't update it. To update it, run `npm run build`, then in `site/dist` run
  `npx vercel link --project lapclicker` and `npx vercel deploy --prod`. From a script, add `--yes` and
  close the input (`</dev/null`), or a hidden question can keep it waiting.
- **Privacy policy:** when `docs/PRIVACY_POLICY.md` changes, update its date and publish the site again.
- **For ads:** `public/app-ads.txt` holds the line AdMob gives; live since 2026-12-25 at
  https://lapclicker.vercel.app/app-ads.txt.
