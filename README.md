# وذكر

Morning and evening Islamic adhkar (أذكار الصباح والمساء) — Arabic text, English
translation, transliteration, tap-to-count recitation tracking, and optional
sync across devices via a passcode + MongoDB.

## Structure

- `public/index.html` — the whole app: markup, CSS, and JS in one file, with
  the Amiri/Lora/Manrope fonts inlined as base64 so it renders correctly with
  no external requests. **Generated** — don't edit directly.
- `scripts/index.template.html` — the actual source to edit. Has
  `__AMIRI_400__`-style placeholders where the fonts get inlined.
- `scripts/build.js` — inlines `assets/fonts/*.woff2` into the template to
  produce `public/index.html`. Run after editing the template:
  ```
  npm run build-html
  ```
- `scripts/gen-icons.js` — regenerates the PWA icons in `public/icons/`
  (dependency-free PNG encoder — no ImageMagick needed).
- `public/manifest.json`, `public/sw.js` — PWA manifest + offline app-shell
  service worker (registered by index.html).
- `api/progress.js` — Vercel serverless function backing the "Sync across
  devices" panel: `GET /api/progress?code=XXXX` / `POST /api/progress`.
- `lib/mongodb.js` — shared MongoDB connection helper.
- `scripts/init-db.js` — one-time: adds a TTL index so synced progress
  auto-expires 90 days after its last update.

## Quran reader

The Quran tab opens a full-screen mushaf that follows the printed 15-line
Madani mushaf line for line (604 pages). Swipe to turn pages; tap a verse to
highlight it and open a sheet with copy / share / recitation / bookmark /
favourite and a short tafsir (al-Muyassar by default; "اقرأ المزيد" shows
the full text and lets you switch to al-Sa'di, Ibn Kathir or al-Tabari).

- `public/data/mushaf/NNN.json`: one file per page with its lines, built by
  `node scripts/fetch-mushaf-pages.js` from Quran.com word data and
  committed (no need to re-run it).
- `api/quran/tafsir.js`: proxies tafsir text from Quran.com.
- Recitation (Mishary Alafasy, per ayah) streams from EveryAyah.
- `public/quran-reader.html` only forwards old links to `/#quran`.

## Adhkar counter

The whole dhikr is the tap target. A count stops at its target (use the
small reset button to start one again), counts belong to the current day
even if the app stays open past midnight, and syncing keeps the higher
count per dhikr so taps are never overwritten by an older copy.

## Local setup

```
npm install
```

Create `.env.local` (gitignored) with your MongoDB connection string:

```
MONGODB_URI=mongodb+srv://user:pass@cluster.mongodb.net/sabah_masaa
```

Then:

```
npm run dev        # vercel dev — serves public/ + api/ together
npm run init-db    # optional, once: sets up the TTL index
```

## Deploy

```
vercel --prod
```

Make sure `MONGODB_URI` is set as an environment variable on the Vercel
project (Production + Preview) — see `vercel env add MONGODB_URI`.

## How updates reach people

People open the site or add it to their Home screen (Settings > App), so a
deploy is the release: nothing to download. Always run `npm run build-html`
before deploying. It stamps `public/sw.js` with a hash of the page, which is how
open and installed copies notice the new version. They check when the app is
opened or returned to, and reload without interrupting someone who is reading
the mushaf or typing.

## How sync works

There's no login. The first device that taps "Create a new code" gets a
short code (e.g. `7F3-K9Q2`); entering that same code on another device
loads and then keeps saving to the same record. The code itself is the only
secret — anyone with it can read or overwrite that progress, which is an
acceptable tradeoff for a personal recitation counter but worth knowing.
Only today's tap-counters and display settings are stored, keyed by date —
nothing else about you is collected, and a document quietly expires if left
untouched for 90 days.
