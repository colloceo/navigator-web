# Changelog

Version numbers follow `package.json`; each release shows as `vX.Y.Z · commit · build date` in the app and in `/version.json`.

## 1.1.0 (2026-12-15)

Brings the web app level with the Silica Drive phone app.

- New Dashboard: full-screen map with the current stop, ETA, distance left, progress, speed and the route line.
- Location is required before using the app, as on the phone.
- Orders are grouped as Active now, Needs your response, Upcoming, Completed today and Recent; they update live.
- Order detail:
  - live route and ETA, change stop, call each stop
  - customer call, email or chat
  - items with QR code and barcode, and custom fields
  - timeline, documents and proof, comments
- Chat: start conversations, add or remove people, send photos, live messages.
- Reports: photos, a detail page with location, edit and delete.
- Account:
  - profile photo; edit name, email and phone
  - today's stats
  - terms, privacy and clear cache
- Self sign-up when the organisation allows it.
- Location is shared every 5 s during a trip.

## 1.0.0 (2026-12-15)

First release of Silica Drive for the web.

- Sign in with a one-time code by phone or email (6-digit code, submits by itself).
- Orders: Today, Active, Offers (accept or decline) and Recent.
- Order detail: map of every stop, directions, call customer, items, cash on delivery, notes.
- Start orders and update status; proof of delivery by photo, signature or parcel code.
- Chat with dispatch and customers, with quick replies.
- Issue and fuel reports.
- Account: online/offline, switch organisation, vehicle, light/dark/device theme.
- Splash screen, install banner, installable PWA.
