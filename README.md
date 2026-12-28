# Aurenix Cut

Installable video editor (PWA). `/` is the install page, `/app` is the editor (opens only as an installed app), `/admin` is the owner section.

## Put it online on Vercel

1. Push this folder to a new GitHub repository, then import it in Vercel. Keep the settings it detects.
2. In the project, open Storage, create a **Blob** store with **private** access, and connect it to the project.
3. In Settings, Environment Variables, add `ADMIN_SETUP_CODE` with a long secret of your own.
4. Redeploy. Open `/admin`, enter the setup code once, and create your owner password.

## Folders

- `src/` editor, engine, effects, sound, AI tools, install page and admin code
- `static/` pages, styles, icon, app manifest, service worker
- `api/[name].js` usage counts, admin sign-in, online library search
- `build.mjs` builds everything into `public/`

Free Vercel storage allows about 2,000 device reports a month. Each active device sends at most one a day.
