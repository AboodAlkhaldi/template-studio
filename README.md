# Template Studio — Födern Kütahya

Pick a template, add a photo, fill the text, download a ready post.
Everything is drawn in the browser on a canvas, so the preview is exactly the downloaded PNG and photos never leave the device.

- 9 templates: visit, event invite, event recap, announcement, congratulations, Eid / special day, national day, condolence, team chart
- Two sizes: post 1080×1350 (Instagram feed, also used for WhatsApp) and story 1080×1920
- Two shadow styles: textured green (from the team post) or solid green
- Drag / pinch / scroll to position the photo; zoom slider
- Site in Arabic (default) or Turkish
- One shared login, no database

## Run locally

```bash
npm install
cp .env.example .env.local   # then fill in the three values
npm run dev
```

Open http://localhost:3000.

## Login (one shared account)

Set these three environment variables — locally in `.env.local`, on Vercel in **Project → Settings → Environment Variables**:

| Variable | What it is |
|---|---|
| `APP_USERNAME` | the team username |
| `APP_PASSWORD` | the team password |
| `AUTH_SECRET` | random string, at least 32 characters (`openssl rand -base64 48`) |

Changing `APP_PASSWORD` or `AUTH_SECRET` logs everyone out. A login lasts 30 days.
There is no register page and no password reset, on purpose.

## Deploy on Vercel

1. Push this folder to the GitHub repository.
2. In Vercel: **Add New → Project →** import the repository (framework: Next.js, no other settings needed).
3. Add the three environment variables above, then deploy.

## Changing the brand assets

`public/` holds the generated files the renderer uses (logo, textures, shadow masks).
To rebuild them after replacing `assets-src/logo-emblem.png` or `assets-src/texture-strip.jpg`:

```bash
pip install pillow
python3 scripts/generate_assets.py
```

The shadow shapes in `scripts/generate_assets.py` and the arc paths in `src/lib/templates.ts` belong together — change both if you change a shape.

## Where things are

- `src/lib/templates.ts` — every template: its fields (labels, limits, required or not) and how it is drawn
- `src/lib/render/` — drawing helpers (text, photo, shadow, arcs, header)
- `src/components/Studio.tsx` — the editor screen; `Preview.tsx` — the canvas and photo gestures
- `src/lib/i18n.ts` — Arabic / Turkish interface text
- `src/proxy.ts`, `src/lib/auth.ts`, `src/app/api/login` — the login
