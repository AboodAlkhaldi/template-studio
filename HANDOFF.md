# Template Studio — handoff for the next agent

Last updated: 2026-12-02. Everything below was verified in the session that wrote it unless marked **Unverified** or **Assumption**.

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
| Early design exploration | A private claude.ai design canvas (artifact `FA5uh9mEP9QvBQuJKLqf4Z`) holds the HTML mock-ups the templates were designed from. The code is now the source of truth; the canvas is history. |

### Deployed commits (newest first)
```
76789f2 2026-12-01 Per-template logo placement, phone-readable text, carousel and more
d7e8497 2026-12-01 Transparent logo: two versions, picked per photo
1fe2c78 2026-12-01 Switch to the new Födern Kütahya logo
8d353d8 2026-11-27 Add dark mode for the site, on by default
81f9ff2 2026-11-27 Template Studio: Födern Kütahya post maker
```
Vercel reported “Deployment has completed” (success) for each of the last four pushes.

---

## 3. Stack (installed versions)

- Next.js **16.4.6** (App Router, Turbopack), React **19.3.1**, TypeScript **7.0.2**, Node **22.22.1**, npm.
- **This Next.js has breaking changes vs older versions** — read `node_modules/next/dist/docs/` before writing Next code (see `AGENTS.md`). Two that already mattered:
  - Route protection lives in `src/proxy.ts` (the old `middleware` file convention is deprecated/renamed to `proxy`).
  - TypeScript 7 has no JS compiler API; `next build` type-checks by running the project’s `tsc` CLI. `npx tsc --noEmit` must pass.
- No UI library, no Tailwind, no database. Plain CSS in `src/app/globals.css`.
- Fonts via `next/font/google` (self-hosted at build): **Amiri** (Arabic display), **IBM Plex Sans Arabic** + **IBM Plex Sans** (UI/body), **Playfair Display** (Latin/Turkish display, incl. italic).
- Python 3 + **Pillow** only for the asset generator (no numpy on this machine).

### Commands
```bash
npm install
npm run dev          # http://localhost:3000 (the previous session used port 3210 via .claude/launch.json, which is git-ignored)
npx tsc --noEmit     # type check
npm run build        # production build
python3 scripts/generate_assets.py   # rebuild textures, masks, logos in public/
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
- `src/lib/templates.ts` → `TEMPLATES` (9 templates: fields + `draw()`), `RECAP_SLIDE` (carousel slides 2..N), `missingFields()`, `defaultValues()`, team-chart layout (`drawTeam`, `rowsFor`).
- `src/lib/render/common.ts` → colours `C`, `frame()` (safe zones), `coverRect()` (photo cover + clamp), `drawPhoto` (incl. greyscale), `boxCrop`/`drawPhotoBox` (team photos), `drawShadow` (texture or solid cut by a mask), `drawArcs`, `drawLogo` (auto version pick), `drawHeader` (logo + category tag), `metaLine` (date | FÖDERN · CITY @handle).
- `src/lib/render/text.ts` → text runs and stacks: per-run font/size/colour, **runs are listed in visual left→right order**, RTL detected per run, lines shrink to fit (down to 55%), `wrap()` for paragraphs.
- `src/lib/render/assets.ts` → loads logos, textures, masks (cached).
- `src/components/Studio.tsx` (editor screen + state), `Preview.tsx` (canvas + drag/pinch/wheel photo positioning), `MemberCrop.tsx` (team member crop box).
- `src/lib/i18n.ts` (all UI strings, AR/TR), `src/lib/theme.ts` + `theme-key.ts` (site dark/light).

### Bidi gotcha (already bit once)
Inside an Arabic (RTL) run, trailing spaces end up on the wrong side. Keep labels, separators and gaps as **separate runs**, e.g. `[sans('Tarih · '), sans('الموعد'), sans('    '), sans(value)]`.

---

## 6. Design decisions (final, agreed with the owner)

### Formats
- **Post** 1080×1350 (4:5) — Instagram feed and WhatsApp. **Story** 1080×1920 (9:16).
- Story safe zones: header starts at y=200, content keeps ~200–230 px clear at the bottom; bottom-anchored shadows move down by `dy = 370` in stories (`frame()`).

### Look: “photo-fade”
- The photo fills the whole post. A soft **shadow** rises from part of the frame and the text sits inside it. Each template has its **own shadow shape** (see table).
- Shadow material is selectable: **textured green** (default — smoky green texture taken from the team’s earlier announcement post) or **solid green** `#0C2118`.
- Two thin tapering **arcs** (salmon + red) follow each shadow edge — echoing the logo’s arcs. Condolence has no arcs and no colour.
- Colours: forest `#0C2118`, salmon `#E79A94` (names/accents), red `#C70204` (tags), white text, meta grey-green `#D4DDD8`, separator `#6E8C7D`. The owner chose this “Forest + salmon” palette over pure black and light options.
- History: an earlier white-frame template set and other palettes were explored and **rejected**; the owner asked for shadows that don’t cover much of the photo (“don’t crop the image a lot”).

### Text must be readable on a phone
Posts are shown ~390 px wide on phones (≈ ⅓ scale). Current sizes (canvas px): meta/brand line and small labels 20–24, Turkish title lines 32–34 (condolence sentence 26, body text 22–24), category tags 26, Arabic titles 46–80. Don’t go smaller.

### Logo
- Source: `assets-src/logo-original.jpg` (the owner’s official logo, white circle on grey). Generated: emblem-only and full-logo, each as **on white**, **transparent for light backgrounds** (original colours) and **transparent for dark backgrounds** (black/grey turned light).
- In posts the logo sits **directly on the photo, no background/circle/glow** (the owner rejected the white circle and a soft “corner glow”). Version choice: **Auto** measures the brightness under the logo (> 150 → light-background version), or the user forces it with the “Logo” switch (Auto / for light / for dark). The dark-bg version has only a tight 6 px edge shadow.
- Placement per template (agreed):

| Template | Shadow shape | Logo position |
|---|---|---|
| Visit | bottom curve rising right | top-left (120 px) |
| Event invite | diagonal corner sweep, text bottom-right | top-left |
| Event recap | thin bottom band | **in the band, bottom-left (96 px)**; category label in the band too — photo top stays clean |
| Announcement | right-side curved column | **top of the column**, beside the tag |
| Congratulations | oval vignette (photo in an oval) | top-left |
| Eid / special day | shallow bowl curve | **centred above the greeting** (greeting-card layout) |
| National day | thin top band + bottom band | **centred in the top band** |
| Condolence | plain bottom shadow, greyscale photo | **small grey logo centred above the verse** |
| Team chart (story/post) | full textured/solid background | centred at top |

### Shadow geometry must stay in sync (important)
Shadow masks are pre-rendered PNGs (`public/masks/<shape>-{post,story}.png`) made by `scripts/generate_assets.py`. The arcs are drawn in code (`ARCS` in `templates.ts`). If you change a shape, change **both**:
- Python: shape curves, `up(…, RAISE)`, announcement `dx = -40`, congrats oval bottom `-90`, new Eid bowl.
- TypeScript: `RAISE = { invite: 90, recap: 90, congrats: 90, national: 40, condolence: 110 }`, `ANNOUNCE_DX = -40`, `ARCS`, story offsets in `frame()`.
Then run the generator and visually check post + story.

### Bilingual text rules
- Arabic first (larger), Turkish second (optional — empty optional fields are simply not drawn).
- Required fields show a `[bracket placeholder]` in the preview and **block download** until filled; required photo likewise.
- Default texts that are real phrases (e.g. “عيدكم مبارك”, “Bayramınız mübarek olsun”, the condolence verse, team role names from the team’s real post) are editable defaults.
- Brand line: `FÖDERN · <CITY>` (city and optional Instagram handle come from Settings, saved per device). Instagram handle is still unknown — left empty on purpose.

---

## 7. Features in the live app

- 9 templates × post/story × textured/solid; logo Auto/Light/Dark.
- Photo: drag, pinch-zoom, mouse-wheel zoom, zoom slider, reset; always covers the frame.
- **Recap carousel:** up to 9 extra photos (10 total); slides 2..N use `RECAP_SLIDE` (same band, logo, “n / N” counter). “Download all” saves them in order (500 ms apart); Share sends all files.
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
Known limit: the texture comes from one small strip, so large shadows repeat it. A larger people-free texture file from the owner’s designer would look better.

---

## 9. Testing done and not done

Done (in the session, on the local dev server, in a browser):
- Login: redirect when logged out, 401 on API, wrong password rejected, right password accepted.
- Every template in post and story, textured and solid, with bright / busy / dark test images; logo Auto picks correctly on bright and dark.
- Carousel: 3 JPEG files produced in order (~120–130 KB each). Draft survives reload. Member crop drag changes the output. Clean page load shows no console errors.
- `npx tsc --noEmit` and `npm run build` pass at `76789f2`.

**Not tested:** real phones (especially iPhone Safari): photo drag/pinch, multiple downloads at once (Safari may only save the first — Share is the fallback), Web Share to WhatsApp, PNG save. The live site itself was not opened by the agent (URL unconfirmed).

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
4. Get a larger, people-free texture image and an original vector logo (SVG/PDF) from the owner’s designer. [Optional]
5. Fill in the Instagram handle in Settings once the account name is known. [Your call]

### Next big request from the owner: **video version of the templates**
Not started; nothing decided. The owner will describe what they want. Points to clarify with them before building (questions, not decisions): which templates, video length, input (photos vs video clips), what animates (shadow, arcs, text), output format (MP4 for Instagram Reels/Stories, WhatsApp), and whether it must also be generated in the browser like the images.
