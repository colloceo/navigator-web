# Changelog

Version numbers follow `package.json`; each release shows as `vX.Y.Z · commit · build date` in the app and in `/version.json`.

## 1.4.2 (2026-12-17)

- **Dashboard drawer drags from anywhere:** on phones the job drawer opens and closes by dragging any part of it, not only the small handle at the top. A swipe that starts inside a list that scrolls on its own (stops, today) scrolls the list instead, and taps on buttons work as before.

## 1.4.1 (2026-12-17)

Fixes from the first real orders on 1.4.0.

- **Active now card:** the job in hand no longer lists every stop. It shows "Stop 4 of 10", stops done, a progress bar, the stop the driver is heading to (Now), "+N more stops" and the last stop; the full list is on the order page.
- **Next stop figures:** "Arrive in" and "Next stop" both measure to the next stop, with "Stops left" beside them; the whole route shows on its own line ("Whole route: 13 km left"). Progress bars count stops, so they no longer read 0% when the driver is far from the route.
- **Organisation steps:** a step that uses an organisation's own status reads "Mark as: Trip in progress" on the button, so it is clearly something to tap.
- **Readable place names:** names and addresses typed in capitals show in normal case ("James Gichuru Heights, Lavington, Nairobi"); mixed case names stay as typed.

## 1.4.0 (2026-12-17)

The standard interface names the next step, says plainly when there is no signal, keeps working offline, and is easier to read and tap in the vehicle.

- **Next step on the button:** on an order under way, when there is one next step the button names it ("Arrived at pickup", "Picked up", "Delivered, add proof") and does it in one tap; the list opens only when there is a real choice. Finishing an order and declining an offer ask first.
- **Plain status wording** on badges, the dashboard, the order page, the status list and the timeline, from one place (`src/utils/statusLabels.ts`).
- **Confirmations:** accept, decline, each status change, proof, start and change stop show a short banner and buzz naming what comes next. Banners sit above the bottom bar on phones.
- **Job done:** when an update finishes an order, a sheet shows the order, what it paid (the rise in today's earnings, when there is one), jobs and earnings today, and the next offer or job.
- **Your progress on Account** (standard interface only): jobs and route distance for today and this week, and earned today.
- **In the vehicle:** buttons at least 48 px with bigger text on phones, larger ETA, distance and earnings figures, order cards lead with the time or destination. Stats read "Arrive in", "Distance left" and "Route done". The first tab is "Home".
- **Arrival prompt:** within 100 m of the current stop the dashboard drawer opens with "You've arrived at <place>" and a Next step button, once per stop.
- **No signal:**
  - when orders can't load, the dashboard, Orders tab and Your progress say "No signal. Showing your orders from HH:MM." with Try again, instead of "No work" or zeros; a no-signal bar shows on tab screens;
  - status changes, accept, decline, start and its first step are saved on the phone and sent in order when signal returns, once each; ones the server refuses show its reason; Accept and Decline wait while a saved change is pending;
  - signing out with unsent updates asks first.
- **At the door:** cash to collect and the order's notes show with the stops on phones. Order details drop the internal ID and use plain words for type, proof method and custom fields; item details tuck system IDs under "For dispatch".
- **Readable and accessible:**
  - light theme tokens meet WCAG AA (muted 4.65:1, white on the teal button 5.77:1); dark muted text and the unread badge are readable too;
  - 12 px text floor, sentence case status pills and headings, 44 px touch targets on phones, a visible focus ring, reduced motion respected;
  - sheets keep focus inside and return it, and ask before discarding a photo, signature, code or typed report;
  - screen readers hear completed stops, online status, unread counts, offer deadlines and descriptive photo text.
- **Reports and forms:** issue types, problems, priorities and statuses in everyday words (stored values unchanged), the most common driver problems first, per-field errors that move to the field, odometer in km, currency from the driver, "Report sent" confirmations, and a dismissible warning when some photos don't upload. Sign-up keeps the code when only a photo failed and has a 30 s resend wait.
- **Chat:** a message that fails to send stays with "Not sent. Tap to retry"; a new conversation no longer needs a name.
- Back returns to where you came from; the offline dashboard has a Go online button; expired offers collapse; the Account page no longer polls orders in the standard interface.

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
- **Messages history:** earlier days' chats, kept 90 days, sit under today's. Past and finished rides are read-only, the same as in the parent app.
- **Children:** photo or initials avatar, preferred name and a birthday 🎂, plus a birthday line in read-aloud.
- **Bus cards:**
  - the driver scans a child's card (camera or typed number) to confirm the child got on at home in the morning, and siblings are scanned in turn;
  - a card for another gate is refused by name;
  - a scan with no signal is matched on the phone and checked when it is sent.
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
