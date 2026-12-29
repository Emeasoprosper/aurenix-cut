# Aurenix Cut

Video editor for Android (APK), iPhone and computers (installable web app). `/` is the install page, `/app` is the editor (opens only as an installed app), `/admin` is the owner section.

## Put it online on Vercel

1. Push this folder to a new GitHub repository, then import it in Vercel. Keep the settings it detects.
2. In the project, open Storage, create a **Blob** store with **private** access, and connect it to the project.
3. In Settings, Environment Variables, add `ADMIN_SETUP_CODE` with a long secret of your own.
4. Redeploy. Open `/admin`, enter the setup code once, and create your owner password.

## Google sign-in

1. In Google Cloud Console, create an OAuth client ID of type **Web application**.
2. Add your site address under Authorised JavaScript origins.
3. In Vercel add `GOOGLE_CLIENT_ID` with that ID, then redeploy. No client secret is needed.

Sign-in opens in the normal browser, because Google blocks it inside apps. The server checks Google's signature, then hands the app a one-time code that only that app can use.

## Android app

Every push to `main` builds `AurenixCut.apk`, tests it on an emulator, and publishes it under Releases. Add a repository secret called `SIGN_PASS` (16 characters or more) once, and never change or lose it: phones only accept updates signed with the same key. Raise `version` in `package.json` for each new release. After the website is live, put its address in `site.json` so the app can use online search and usage counts.

Sample photos in `static/media/s1-s8.jpg` come from mdn/shared-assets (free licences).

## Models

The accurate cutout downloads [MODNet](https://huggingface.co/Xenova/modnet) for people and [ORMBG](https://huggingface.co/onnx-community/ormbg-ONNX) for objects the first time it is used. Both are Apache 2.0 and run on the device.

The quality enhancer uses [WebSR](https://github.com/sb2702/websr) networks (MIT, bundled in `static/ai`) and [Real-ESRGAN](https://github.com/xinntao/Real-ESRGAN) `realesr-general-x4v3` (BSD-3-Clause, downloaded on first use).

## Online library

Songs, sound effects and pictures come from Openverse, new releases from netlabels on the Internet Archive. Only licences that allow changes and business use are shown. For higher limits, register an Openverse app and add `OPENVERSE_ID` and `OPENVERSE_SECRET` in Vercel.

## Folders

- `clips/` real filmed clips and their credits, listed in `src/real.js`
- `src/enhance.js` quality enhancer. `src/recipes.js` one-tap edits. `src/fx3.js` reveals, whole-clip moves and edit effects
- `src/matte.js` accurate cutout. `src/phonk.js` phonk and funk music

- `android/` the Android shell, its build script and its phone test

- `src/fx.js` effects, transitions and mixes. `src/templates.js` ready-made videos. `src/tiles.js` moving previews
- `src/` editor, engine, effects, sound, AI tools, install page and admin code
- `static/` pages, styles, icon, app manifest, service worker
- `api/[name].js` usage counts, admin sign-in, online library search
- `build.mjs` builds everything into `public/`

Free Vercel storage allows about 2,000 device reports a month. Each active device sends at most one a day.

The accurate cutout and captions run on [transformers.js](https://github.com/huggingface/transformers.js) 4.3.2 (Apache 2.0, added by `build.mjs` from npm).

## Made by

Aurenix Cut is made by Emeaso Prosper, Aurenix.
