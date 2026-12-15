# Silica Drive (web)

The browser version of the Silica Drive driver app: sign in with a one-time code, see today's orders and offers, start a job, update its status with proof of delivery (photo, signature or parcel code), chat with dispatch, file issue and fuel reports, and go online or offline.

Vite + React + TypeScript + Tailwind, installable as a PWA. Same Fleetbase driver API (`/v1`) the phone app uses.

## Run it

```bash
cp .env.example .env   # fill in FLEETBASE_KEY and VITE_GOOGLE_MAPS_API_KEY
npm install
npm run dev -- --host 127.0.0.1
```

## How the API is reached (and why the key stays on the server)

The browser only ever calls this site's own `/api/...`. In development the Vite proxy forwards it to `FLEETBASE_HOST`; in production nginx does. The server key (`FLEETBASE_KEY`) is attached **by the proxy, only** to the three requests made before a driver has their own token:
`drivers/auth-config`, `drivers/login-with-sms` and `drivers/verify-code`. Everything after sign-in uses the driver's own token. The key is never in the JS bundle.

This also means no CORS change is needed on the API.

Example nginx block:

```nginx
location ~ ^/api/v1/drivers/(login-with-sms|verify-code|auth-config)$ {
    proxy_pass https://api.silica.ke/v1/drivers/$1$is_args$args;
    proxy_set_header Host api.silica.ke;
    proxy_set_header Authorization "Bearer <FLEETBASE_KEY>";
    proxy_ssl_server_name on;
}
location /api/ {
    proxy_pass https://api.silica.ke/;
    proxy_set_header Host api.silica.ke;
    proxy_ssl_server_name on;
}
location / {
    try_files $uri /index.html;
}
```

Because those three paths carry the key, rate-limit them at the proxy.

## Limits of a browser

- Location is only sent while the page is open and the driver is online (`drivers/{id}/track`, at most every 30 s). All-day background tracking and job alerts need the phone app.
- Barcode proof is typed in, not scanned.
- No push notifications; lists refresh by polling.

## Versions

Every build is stamped with `vX.Y.Z · commit · build date` (`build-info.cjs`), shown on the Welcome and sign-in screens, in the desktop sidebar and on the Account page. The same details are served at `/version.json` (not cached by the service worker), so you can check a deployment with `curl https://<site>/version.json`.

To release: bump `version` in `package.json`, add an entry to `CHANGELOG.md`, commit, and tag `vX.Y.Z`. In CI without git, set `APP_COMMIT` (or `GITHUB_SHA`) so the commit is still recorded.
