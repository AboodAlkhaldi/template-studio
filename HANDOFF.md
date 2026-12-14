# Template Studio — handoff for the next agent

Last updated: 2026-12-12 (new post style “Layout 4 · diagonal tatreez band”). Everything below was verified in the session that wrote it unless marked **Unverified** or **Assumption**.

Read this whole file before changing anything. Then read `README.md`, `AGENTS.md`, and the files named in “Where things live”.

---

## 1. What this is

**Födern Kütahya** (“Filistin Öğrencileri Derneği – Kütahya”, جمعية طلبة فلسطين – كوتاهيا) is the Kütahya team of a Palestinian students’ association in Türkiye.

**Template Studio** is their internal web tool: pick a post template, add a photo, type the text, download a ready image for Instagram (feed or story) and WhatsApp. The goal: every post the team publishes uses one of these templates, with no design mistakes and no need to ask a designer (or an AI) each time.

- One shared team login (no register, no password reset, no database).
- The site interface is Arabic by default, with a Turkish switch.
- The generated posts are bilingual: Arabic first, Turkish second (Turkish lines are optional).

---

## 2. Where things live

| What | Where |
|---|---|
| Local project | `/home/abood/code/fodern/template-studio` (the owner keeps all Födern projects as sibling folders under `~/code/fodern/`) |
| GitHub | https://github.com/AboodAlkhaldi/template-studio — branch `main`. Visibility was **public** on 2026-12-02 (the owner said they would make it private; not done yet). |
| Hosting | Vercel, auto-deploys every push to `main`. Vercel project page: https://vercel.com/aboodalkhaldis-projects/template-studio |
| Live site URL | **Unconfirmed.** The GitHub repo’s homepage field says `https://template-studio-one.vercel.app`, but that address returned **404** on 2026-12-02. Ask the owner for the real production URL (Vercel → project → Domains). |
| Design canvas | A private claude.ai design canvas (artifact `FA5uh9mEP9QvBQuJKLqf4Z`) holds the HTML mock-ups. Rows from the top: y = -7700 **50/50 mock-ups** (layout 4 with the photo taking half the post and the text half on white: Visit, Invite, Condolence with colour logo — design only, not in the app, 2026-12-14); y = -5800 **whole-post layouts 1–4 + the Layout 4 Event invite** (layout 4 is what the app now draws, chosen 2026-12-12); y = -3900 photo-shape experiments (not used); y = -2000 options A, B, C, B2, B2 invite, B1.5 (B1.5 was live from 2026-12-08 to 2026-12-12); y = 0 the old photo-fade set. The code is the source of truth. |

### Deployed commits (newest first)
```
2bdc193 2026-12-08 New post style B1.5 for all templates
79259f9 2026-12-02 Add HANDOFF.md for the next agent
76789f2 2026-12-01 Per-template logo placement, phone-readable text, carousel and more
d7e8497 2026-12-01 Transparent logo: two versions, picked per photo
1fe2c78 2026-12-01 Switch to the new Födern Kütahya logo
8d353d8 2026-11-27 Add dark mode for the site, on by default
81f9ff2 2026-11-27 Template Studio: Födern Kütahya post maker
```
Vercel reported “Deployment has completed” (success) for every push that was checked, most recently 2bdc193 on 2026-12-08.

---

## 3. Stack (installed versions)

- Next.js **16.4.6** (App Router, Turbopack), React **19.3.1**, TypeScript **7.0.2**, Node **22.22.1**, npm.
- **This Next.js has breaking changes vs older versions** — read `node_modules/next/dist/docs/` before writing Next code (see `AGENTS.md`). Two that already mattered:
  - Route protection lives in `src/proxy.ts` (the old `middleware` file convention is deprecated/renamed to `proxy`).
  - TypeScript 7 has no JS compiler API; `next build` type-checks by running the project’s `tsc` CLI. `npx tsc --noEmit` must pass.
- No UI library, no Tailwind, no database. Plain CSS in `src/app/globals.css`.
- Fonts via `next/font/google` (self-hosted at build): **Amiri** 400/700 (**all Arabic text in the posts**, since 2026-12-14 — see “Arabic font” below), **Cairo** 700/800/900 (Latin display: “FÖDERN”), **IBM Plex Sans Arabic** + **IBM Plex Sans** (UI/body), **Playfair Display** (Latin/Turkish display, incl. italic).
- Python 3 + **Pillow** only for the asset generator (no numpy on this machine).

### Commands
```bash
npm install
npm run dev          # http://localhost:3000 (the previous session used port 3210 via .claude/launch.json, which is git-ignored)
npx tsc --noEmit     # type check
npm run build        # production build
python3 scripts/generate_assets.py   # rebuild logos (and the old, now unused, textures and masks) in public/
```

---

## 4. Login (single shared account)

- Env vars (set in Vercel → Settings → Environment Variables, and locally in `.env.local`, which is git-ignored): `APP_USERNAME`, `APP_PASSWORD`, `AUTH_SECRET` (≥ 32 chars). `.env.example` lists them empty.
- `src/lib/auth.ts`: cookie `ts_session` = `<expiry>.<HMAC-SHA256(AUTH_SECRET, "<expiry>:<APP_PASSWORD>")>`, 30 days, httpOnly. Changing the password or secret logs everyone out. Web Crypto only (works in proxy and route handlers). Constant-time compare via SHA-256 digests.
- `src/proxy.ts` protects every route except `/login` and `/api/login`; static `brand/`, `textures/`, `masks/` are public. Unauthenticated pages → redirect to `/login`; API → 401.
- `POST /api/login` (700 ms delay on failure — there is no rate limiting because there is no DB), `POST /api/logout`.
- A local `.env.local` with **test** credentials exists on the owner’s machine (never commit it). The real password lives only in Vercel; agents never see it.

---

## 5. How rendering works (core architecture)

**Every post is drawn on an HTML `<canvas>` in the browser.** The preview *is* the exported image (same canvas code), photos never leave the device, and Vercel stays static/cheap.

- `src/lib/render/render.ts` → `renderPost(canvas, args)` is the single entry point (used by the preview, the exports, and the picker thumbnails). `canvasToBlob(canvas, 'png' | 'jpeg')` (JPEG quality 0.92).
- `src/lib/templates.ts` → `TEMPLATES` (9 templates: fields, `box(size)` = photo frame, `draw()`), `SPEC` (text-height estimates), `fit()` + `compose()` (measure the text, place the band, draw everything), `headline()` / `para()` / `turkish()` (wrapped text, sizes × k), `twoTone()` (red first word + green rest), `RECAP_SLIDE`, `photoFrame()`, `missingFields()`, `defaultValues()`, team chart (`drawTeam`, `rowsFor`).
- `src/lib/render/common.ts` → colours `K`, tones `COLOUR` / `MOURN` (grey, condolence), `chrome(size)` (story offsets, footer line), `regions()` (where the slanted photo ends for a given text height), `coverRect()`, `boxCrop()`, `drawPhotoArea` (slanted photo, greyscale, solid fill or placeholder), `drawBand` (tatreez cross-stitch band, 40 px tile, cached), `drawLogoTab`, `drawRibbon`, `drawFooter`, `MIN_LEFT` / `maxTextH()` (smallest photo), `infoLine` (flowing icon + value rows) and `infoGrid` (2-column grid, wrapping values) — both can measure without drawing, `drawPhotoBox` (team), `ICONS`.
- `src/lib/render/text.ts` → `wrap()` keeps typed line breaks, `measureStack()` gives a block's height without drawing; text runs and stacks: per-run font/size/colour, **runs are listed in visual left→right order**, RTL detected per run, lines shrink to fit (down to 55%), `wrap()` for paragraphs.
- `src/lib/render/assets.ts` → loads the transparent emblem (light-background version) and makes a grey copy (cached).
- `src/components/Studio.tsx` (editor screen + state), `Preview.tsx` (canvas + drag/pinch/wheel photo positioning; limits come from the template's photo frame, not the whole canvas), `MemberCrop.tsx` (team member crop box).
- `src/lib/i18n.ts` (all UI strings, AR/TR), `src/lib/theme.ts` + `theme-key.ts` (site dark/light).

### Bidi gotcha (already bit once)
Inside an Arabic (RTL) run, trailing spaces end up on the wrong side. Keep labels, separators and gaps as **separate runs**, e.g. `[sans('Tarih · '), sans('الموعد'), sans('    '), sans(value)]`.

---

## 6. Design decisions (final, agreed with the owner)

### Formats
- **Post** 1080×1350 (4:5) — Instagram feed and WhatsApp. **Story** 1080×1920 (9:16).
- Story safe zones: the logo tab and ribbon hang longer from the top so their content starts at y=190; the footer line sits ~300 px above the bottom, clear of Instagram's reply bar (`chrome()`).

### Look: “Layout 4 · diagonal tatreez band” (chosen 2026-12-12)
History: the owner first asked for the fodern.tr family look with a Kütahya touch (options A/B/C → B2 → **B1.5**, live 2026-12-08). On 2026-12-12 they asked for a layout of our own that does **not** follow the fodern.tr structure; four whole-post layouts were drawn and the owner picked **layout 4**. The old “photo-fade” style and B1.5 are retired.
- **Photo** fills the full width at the top. Its bottom edge is slanted: on the left it is 120 px lower than on the right (`SLANT`). The user drags/zooms the photo inside the box `0,0 → width × left`.
- **Tatreez band** (Palestinian cross-stitch) follows the slant: 66 px, red with cream stitches and a gold centre stitch (40 px tile), and an 8 px green edge under it.
- **Logo tab:** cream, hangs from the top-right corner, bottom-left radius 56, soft shadow; logo 100 px, “FÖDERN” (Cairo 900) and the Arabic name.
- **Ribbon:** red, hangs from the top-left with a notched end; an icon per template, the Arabic category (Cairo 900) and the Turkish one (small caps). Icons: visit pin, invite calendar, recap camera, announcement megaphone, congrats star, Eid moon, national flag, team people, condolence none.
- **Text block:** right-aligned under the band on cream. Headline Cairo 900, **first word red, the rest green** (automatic; a `[placeholder]` stays one colour). Turkish line in Playfair italic, tile blue `#1F4E9A`.
- **Info:** visit/recap/national → one line of icon + value; invite → 2-column grid with icon circles and bilingual labels. Empty optional items are left out.
- **Footer:** thin grey rule; left: Instagram + WhatsApp icons and `@handle`, or `FÖDERN · <CITY>` when no handle; right: the slogan (Settings), or the Turkish association name. Flag stripe (red / light grey / green) along the bottom.
- **Arabic font (2026-12-14):** the owner asked for every Arabic text to look like the condolence verse, so all Arabic in the posts is drawn in **Amiri** — headlines, names, body, ribbon, logo tab, info labels. This is done in one place, `fontOf()` in `text.ts`: any run whose text is Arabic (and isn't Playfair) uses Amiri, 700 for weights ≥ 600, otherwise 400, drawn 12 % larger than the size asked for (Amiri looks smaller than Cairo/Plex), with line height at least 1.45 for its marks. Turkish/Latin keeps Cairo, Plex and Playfair. The site's own interface is unchanged.
- **Auto-fit (2026-12-14, owner's request: “write whatever we want and the site adjusts”):** text has no small limits (titles/names 300 characters, bodies 1500, dates/places/links 80, Eid ribbon tag 30). Every text wraps onto as many lines as it needs, and line breaks typed in the boxes are kept. The text block is measured first (`fit()` → `compose()` in `templates.ts`); the band then moves up so the text has room and the photo takes the rest. Short texts keep the band at 890 px on the left (post) so the bottom doesn't look empty. The photo never gets shorter than `MIN_LEFT` (470 px post, 760 px story); if the text still doesn't fit, all text in the block is rebuilt smaller in 5 % steps, down to 45 %. Info values wrap inside their grid column; the info line moves items to a new row when they don't fit. Team titles wrap and push the band down; member roles and names wrap in their column.
- The photo's drag/zoom frame follows the band: each draw records where the band ended (`lastLeft` in `templates.ts`), and `photoFrame()` returns that box.
- **Condolence** uses the grey tone `MOURN`: black band with grey stitches, black ribbon, black-and-white photo (optional). The logo stays **in full colour** (owner's request, 2026-12-14; the grey logo copy was removed). Without a photo the top area is dark grey with the verse in large white Amiri; the name sits under the band.
- **Team chart:** no photo; the top area is deep green `#0E3323` with the title (first word coral, rest white) and Turkish/term line in mint; the chart sits on cream below the band; teal connectors.
- **Carousel slides 2..N:** same frame, bigger photo, the ribbon shows “n / N” and “من فعالياتنا”.

### Text must be readable on a phone
Posts are shown ~390 px wide on phones (≈ ⅓ scale). Current sizes (canvas px): labels 18–22, body 22–24, Turkish lines 30–34, Arabic headlines 46–76. Don’t go smaller. Team-chart text scales down with many members (known limit).

### Bilingual text rules
- Arabic first (larger), Turkish second (optional — empty optional fields are simply not drawn).
- Required fields show a `[bracket placeholder]` in the preview and **block download** until filled; required photo likewise.
- Default texts that are real phrases (e.g. “عيدكم مبارك”, “Bayramınız mübarek olsun”, the condolence verse, team role names from the team’s real post) are editable defaults.
- Settings (saved per device, `ts_settings`): city in Turkish (`FÖDERN · <CITY>`), city in Arabic (`جمعية طلبة فلسطين – <city>`), Instagram handle, team slogan AR/TR. Handle and slogan are still unknown — left empty on purpose; the footer falls back as described above.

---

## 7. Features in the live app

- 9 templates × post/story. (The textured/solid and logo Auto/Light/Dark switches were removed with the new style: there is no shadow and every logo sits on a light background.)
- Photo: drag, pinch-zoom, mouse-wheel zoom, zoom slider, reset; always covers the frame.
- **Recap carousel:** up to 9 extra photos (10 total); slides 2..N use `RECAP_SLIDE` (same frame, bigger photo, “n / N” on the ribbon). “Download all” saves them in order (500 ms apart); Share sends all files.
- **Team chart:** add/remove/reorder members (max 11); row layout `1 → 1 → rows of ≤3` (4 extra → 2+2); each member photo has a crop box (drag + zoom) stored as `{zoom, fx, fy}`.
- **Export:** PNG or JPEG; file names `fodern-<template>-<size>-YYYYMMDD-HHMM[-n].<ext>`; Web Share button where `navigator.canShare({files})` is true.
- **Drafts:** text, choices and team list are saved in `localStorage` (`ts_draft_v1`); photos are not saved. “Reset texts” link per template.
- Picker shows rendered thumbnails of each template.
- Site UI: Arabic default + Turkish switch (`ts_lang`); **dark mode default** + light switch (`ts_theme`), applied before first paint. Dark/light affects the site only, never the generated images.

---

## 8. Assets pipeline

`scripts/generate_assets.py` (run from project root) reads `assets-src/` and writes `public/`:
- `texture-strip.jpg` (people-free strip from the team post) → `textures/green.jpg`, `textures/grey.jpg` (1080×1920, strip tiled with alternating mirror + 90 px crossfade, darkened).
- `logo-original.jpg` → `brand/logo-{emblem,full}-transparent[-dark].png` (white removed incl. holes inside letters; JPEG pink fringe around the red Arabic text cleaned; book pages are light grey ~217–222 so they stay solid). `logo-emblem.png`/`logo-full.png` → `brand/emblem.png`, `brand/logo-full.png` (on white).
- Masks: `masks/<shape>-{post,story}.png` (white + soft alpha, Gaussian blur 26–34).
Since the B1.5 style (and still with layout 4), the app loads only `brand/logo-emblem-transparent.png`. `public/textures/`, `public/masks/`, `brand/logo-emblem-transparent-dark.png` and the texture/mask parts of the generator are **unused**; they were left in place until the owner agrees to delete them.

---

## 9. Testing done and not done

Done (in the session, on the local dev server, in a browser):
- Login: redirect when logged out, 401 on API, wrong password rejected, right password accepted.
- 2026-12-08, B1.5 style: every template in post size with a generated TEST photo (gradient + shapes) and realistic text, condolence with and without photo, team chart, carousel slide 2/2; visit, announcement and team in story size; footer with and without handle/slogan. No console errors.
- `npx tsc --noEmit` and `npm run build` pass with the B1.5 change.
- 2026-12-14, Amiri for Arabic: visit, invite, condolence (no photo) and team chart checked in post size; logo tab, ribbon and info labels zoomed in. No console errors; type-check and build pass.
- 2026-12-14, auto-fit: very long invite (4-line title, 3-line place) and very long announcement (photo at its minimum, text shrunk) in post; the long announcement in story; team chart with a 2-line title; short Visit text still puts the band at 890 px (measured from the canvas pixels). No console errors; `npx tsc --noEmit` and `npm run build` pass.
- 2026-12-12, layout 4: every template in post size with a generated TEST photo and realistic text (condolence with and without photo, team chart, carousel slide 2/2); invite, announcement and team in story size. No console errors. `npx tsc --noEmit` and `npm run build` pass.
- Earlier style (76789f2): carousel produced 3 JPEG files in order; draft survives reload; member crop changes the output.

**Not tested:** downloading/sharing files with the new style (it uses the same `renderPost` as the preview, but no file was saved in this session); every template in story size (only invite, announcement and team were looked at for layout 4); real phones (especially iPhone Safari): photo drag/pinch, multiple downloads at once (Safari may only save the first — Share is the fallback), Web Share to WhatsApp, PNG save. The live site itself was not opened by the agent (URL unconfirmed).

---

## 10. How the owner likes to work (summary — their full rules are in `~/.claude/CLAUDE.md`)

- Verify before claiming; never invent names, URLs, numbers or data. Label assumptions. Show real errors.
- **Ask before pushing** (push = deploy). Commits end with `Co-Authored-By: Claude …`. Commit author for this repo is set locally to the owner’s GitHub noreply address (not their real email).
- Downloads from the internet need the owner’s OK (state file, source, size). Mock/stock images are labelled MOCK; so far they were only used temporarily for local tests and never committed.
- Reports: lead with the outcome; follow-ups grouped under **High / Medium / Low** with a tag at the end of each point ([Recommended] / [Optional] / [Your call] / [Not recommended]).
- The owner prefers to see one example before a change is applied everywhere, and values “done properly” over “done fast”.
- Owner writes in English (sometimes informal); the posts’ audience reads Arabic and Turkish.

---

## 11. Open items

### High
1. Confirm the real production URL (the repo homepage `template-studio-one.vercel.app` returned 404 on 2026-12-02). [Recommended]
2. Test on real phones (iPhone + Android): photo drag/pinch, download, carousel download/share, WhatsApp share. [Recommended]

### Medium
3. Make the GitHub repo private if the owner still wants that (Vercel then needs access to the private repo). [Your call]
4. Get an original vector logo (SVG/PDF) from the owner’s designer. [Optional]
5. Fill in the Instagram handle and the team slogan (Arabic + Turkish) in Settings once known. [Your call]
6. Delete the unused textures, masks, dark logo and generator code from the old style, once the owner agrees. [Your call]

### Next big request from the owner: **video version of the templates**
Not started; nothing decided. The owner will describe what they want. Points to clarify with them before building (questions, not decisions): which templates, video length, input (photos vs video clips), what animates (photo, band, ribbon, text), output format (MP4 for Instagram Reels/Stories, WhatsApp), and whether it must also be generated in the browser like the images.
