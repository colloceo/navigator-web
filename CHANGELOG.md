# Changelog

Version numbers follow `package.json`; each release shows as `vX.Y.Z · commit · build date` in the app and in `/version.json`.

## 1.3.0 (2026-12-16)

The standard interface shows drivers on phones what needs them, the same way desktop does.

- **Dashboard on phones:**
  - with no job under way, the drawer shows Today (active, completed, earned), Needs your response and Up next, which were desktop only;
  - with a job under way, a fourth drawer tab, Today, holds the same sections and shows how many offers are waiting;
  - the note when there is no job says who acts next: offers to answer, orders waiting for dispatch, a next job ready, online and waiting, or offline.
- **Counts on the tab bar and the sidebar:** Orders shows how many orders need a response, Chat shows unread messages.
- **Offer deadlines:** when the server sends an offer's `adhoc_offer.expires_at`, the dashboard, the Orders tab and the order page count down to it, and Accept turns off once it has passed.
- The tab counts, the dashboard and the Orders tab now share one copy of the driver's orders (one poll instead of one per screen), so their numbers always agree.

## Unreleased

The organisation now chooses which interface its drivers get, and the first new one is TinyDrop's school-bus interface.

- **Interface chosen by the organisation:**
  - after sign-in and after switching organisation, the app asks the server which interface the organisation chose (`GET /tinydrop/v1/driver/app-config`) and opens it;
  - organisations without TinyDrop, or with "Standard", get the existing app unchanged;
  - new interfaces are added in `src/experiences/registry.ts`.
- **TinyDrop school-bus interface** (`/school`), in the yellow-and-black bus livery:
  - Today: the morning and afternoon trips, a vehicle check before each trip, and Start;
  - the trip: a map with numbered stops, the current gate as a large card with its children (medical notes flagged), call and message buttons for each family, and directions;
  - arriving within 60 m of a gate brings up a prompt; the handover takes the family's code on a large keypad, a signature, or "not here" with a reason, and siblings go together;
  - a running roll call, a "Running late" message to every family still waiting, SOS (hold for 2 seconds), and issue reports tagged with the trip;
  - a check that the bus is empty before the trip closes;
  - messages with families, one thread per child, with quick replies;
  - an alerts inbox, and browser push notifications for: trip ready, child not riding, a parent's message, trip cancelled, gate moved.
- The service worker now also loads `public/tinydrop-push.js` (push and notification taps).
- **Read aloud:** the phone reads the next stop, the arrival at each gate and every handover. It is off until the driver turns it on, from Today or the speaker button on the trip screen.
- **Handovers with no signal:**
  - arrivals and handovers made in a dead zone are saved on the phone, shown as done, and sent in order when signal returns, keeping the time they really happened;
  - each is applied once even if sent twice;
  - a strip shows "No signal" and how many handovers are waiting;
  - a code that turns out not to match is still recorded, and the school is told.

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
