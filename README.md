# Silica Drive (web)

Live at **https://drive.silica.ke** (formerly navigator.silica.ke).

The browser version of the Silica Drive driver app: sign in with a one-time code, see today's orders and offers, start a job, update its status with proof of delivery (photo, signature or parcel code), chat with dispatch, file issue and fuel reports, and go online or offline.

Vite + React + TypeScript + Tailwind, installable as a PWA. Same Fleetbase driver API (`/v1`) the phone app uses.

## Run it

```bash
cp .env.example .env   # fill in FLEETBASE_KEY and VITE_GOOGLE_MAPS_API_KEY
npm install
npm run dev -- --host 127.0.0.1
```

## How the API is reached (and why the key stays on the server)

The browser only ever calls this site's own `/api/...`. In development the Vite proxy forwards it to `FLEETBASE_HOST`; in production nginx does. The server key (`FLEETBASE_KEY`) is attached **by the proxy, only** to the requests made before a driver has their own token:
`drivers/auth-config`, `drivers/login-with-sms`, `drivers/verify-code`, and, for self sign-up, `drivers/signup/request-code` and `drivers/signup`. Everything after sign-in uses the driver's own token. The key is never in the JS bundle.

This also means no CORS change is needed on the API.

Example nginx block:

```nginx
location ~ ^/api/v1/drivers/(login-with-sms|verify-code|auth-config|signup/request-code|signup)$ {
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

Because those paths carry the key, rate-limit them at the proxy.

### Self sign-up and document photos

The "Create an account" link only shows when the server's `drivers/auth-config` has `selfSignup.enabled` with `method: "button"`, as in the phone app. If the organisation also asks for documents (`requiredDocuments`), the photos go to `files/base64` **before the driver has a token**. Letting that path carry the server key means anyone who finds the site can upload files into the organisation, so the dev proxy only does it when `ALLOW_SIGNUP_UPLOADS=true`, and the nginx example above leaves it out. Turn it on only with tight rate limits and a size cap (`client_max_body_size`), or keep document sign-up in the phone app.

## What matches the phone app

- **Location first:** as in the app, a driver must allow location before using it.
- **Dashboard:** a full-screen map with the current stop, ETA, distance left, progress and speed. The route comes from OSRM and is redrawn after the driver has moved 150 m.
- **Orders:**
  - sections: Active now, Needs your response, Upcoming, Completed today, Recent
  - offers can be accepted or declined (assigned or ad-hoc)
  - updates arrive live over the socket
- **Order detail:**
  - the live route, change stop, call each stop
  - call, email or chat with the customer
  - items with QR code and barcode
  - custom fields, timeline, documents and proof of delivery
  - comments (reply, edit, delete)
  - start the order, update status, proof of delivery
- **Chat:**
  - start a conversation and add or remove people
  - send photos
  - live messages
- **Reports:** issues and fuel reports with photos, location, edit and delete.
- **Account:**
  - profile photo; edit name, email and phone
  - today's active orders, earnings and time left
  - organisation switch, vehicle, theme
  - terms, privacy, clear cache
- **Self sign-up:** when the organisation allows it; see above.

Not carried over:
- the app's Vehicle and Fleet screens, which are unreachable stubs in the app
- language switching (the web is English only)

## Interfaces chosen by the organisation

Each organisation picks the interface its drivers see; the driver doesn't choose.
- The app asks after sign-in, after an organisation switch, and whenever it comes back to the foreground. The question is `GET /api/tinydrop/v1/driver/app-config`, made with the driver's own token.
- If the answer is `{"interface": "tinydrop"}`, the driver goes to the TinyDrop school-bus interface at `/school`.
- Any other answer, a 404 (no TinyDrop on the server) or an error sends them to the standard app.
- The last answer is cached per driver and organisation, so the app opens straight into the right interface.

The organisation sets this in the Fleetbase console under **TinyDrop, Settings, Driver App**. To add another interface:
- add it to `src/experiences/registry.ts`;
- add its routes in `App.tsx`;
- teach `ExperienceContext` how to recognise it.

### TinyDrop school-bus interface

Code lives in `src/experiences/tinydrop/` and is loaded only for drivers who get it. It uses the TinyDrop driver API (`/tinydrop/v1/driver/*`) with the driver's token, so it needs no server key and no extra proxy rule (`/api/` already covers it).

What the driver can do:
- see today's trips;
- do the vehicle check;
- run stops with an arrival prompt and a handover keypad (code, signature or not here);
- message families;
- tell waiting families the bus is late, send an SOS or report an issue;
- confirm the bus is empty at the end.

Maps use OpenStreetMap tiles (Leaflet), so no Google key is needed for this interface.

**Read aloud:** off until the driver turns it on (Today, or the speaker button on the trip screen). It is saved per driver on that phone. When on, the phone's own voice (`speechSynthesis`, an English voice, Kenyan if the phone has one) reads:
- the next stop and the children waiting there;
- "Arriving at …" at the gate;
- each handover or "not here";
- a wrong code;
- a handover saved with no signal.

**Bus cards:** on a morning pickup the handover sheet opens on **Card**.
- **What the driver does:** scans each child's card as the child gets on, using the rear camera, or types the number printed under the QR code.
- **How it reads the QR:** `BarcodeDetector` where the browser has it, otherwise `jsqr`, which loads only when the sheet opens.
- **What the card can do:** it only confirms boarding. Handing a child over at home still takes the parent's code or a signature.
- **With no signal:** the trip carries a short hash of each child's card, never the code itself. A scan is matched on the phone and saved like any other handover, then checked when it is sent.
- The organisation turns this on or off with "Allow boarding by bus card" in the console.

**Messages:**
- Today's trip threads are at the top of Messages. Earlier days, kept for 90 days, are listed under them.
- A thread can be written to only while that child's ride is on. Every other thread opens read-only, with "This ride is over, so messages are closed", which is the same rule as the parent app.

**Children:**
- Each child shows their photo (or initials), the name they go by, and a 🎂 on their birthday.
- Read-aloud adds "It's Amani's birthday today."

**No signal (dead zones):**
- **Saving:** arrivals and handovers are sent straight away when there is signal. With no signal, or no answer within 8 seconds, they are saved on the phone (`td_queue:<driver>` in local storage). The trip screen moves on as if they were sent.
- **Sending:** saved items go to the server in order when signal returns, when the app comes back to the front, and every 20 seconds.
  - Each carries a `client_ref`, so a resend is applied only once, and the time it really happened.
  - A code typed with no signal is checked on arrival. If it doesn't match, the handover is still recorded and the school is flagged to call the family.
- **Signs on screen:**
  - a strip under the header shows "No signal" and how many handovers are waiting;
  - starting another trip and the empty-bus check wait until everything is sent.
- **Keeping:** the last copy of today's trips and each opened trip is kept on the phone, and saved handovers survive signing out.

**Push notifications:** these work in the TinyDrop interface when the server has VAPID keys (`php artisan tinydrop:vapid-keys`).
- The driver turns them on from Today or Alerts.
- On iPhone, push needs the app added to the Home Screen (iOS 16.4 or later).

## Realtime and routing

- **Live updates:** these use SocketCluster (`VITE_SOCKETCLUSTER_*`, default `wss://ws.silica.ke/socketcluster/`), authenticated with a short-lived token from `socket/token`.
  - Channels: `driver.{id}`, `order.{id}`, `chat.{id}` and `user.{id}`.
  - If the socket is unavailable, the app falls back to polling.
- **Routes:** these come from `VITE_OSRM_URL` (default: the public `router.project-osrm.org`, the same as the phone app).
  - That sends stop and driver coordinates to the OSRM server.
  - Point it at your own OSRM instance if that matters for you.

## Limits of a browser

- Location is only sent while the page is open and the driver is online (`drivers/{id}/track`, every 5 s during a trip and every 30 s otherwise). All-day background tracking needs the phone app.
- No push notifications in the standard interface, so new jobs only show while the page is open (live over the socket). The TinyDrop interface has push; see above.
- Barcode proof is typed in, not scanned.
- Report photos are remembered on the device that took them (the API does not list them back), as in the app.

## Versions

Every build is stamped with `vX.Y.Z · commit · build date` (`build-info.cjs`), shown on the Welcome and sign-in screens, in the desktop sidebar and on the Account page. The same details are served at `/version.json` (not cached by the service worker), so you can check a deployment with `curl https://<site>/version.json`.

To release: bump `version` in `package.json`, add an entry to `CHANGELOG.md`, commit, and tag `vX.Y.Z`. In CI without git, set `APP_COMMIT` (or `GITHUB_SHA`) so the commit is still recorded.
