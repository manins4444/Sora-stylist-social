# Salon Sora stylist social

Mobile web app and Expo phone app for Salon Sora (Boca Raton, America/New_York, Meevo tenant 102884). A stylist signs in, sees today's appointments, takes a before shot and an after shot with a ghost overlay, collects a signed client consent, picks a caption, and shares a picture or short video. Tap the shutter for a photo, or hold it to record a short video.

Posts go to the stylist's own Instagram and TikTok. Direct posting uses each stylist's official account connection when the salon has approved developer apps. Until then, the phone share sheet is the fallback: Instagram first, then TikTok with the same file and caption. There is no salon-account posting and no approval queue. The 15-minute reminder is a Web Push on the installed app, with an in-app Up next list when push is off. Weekly reports can send an in-app notice plus email or text when a provider is configured. Development and tests do not send real email or texts.

Other salons (Avant Garde, for example) can be added later. Every tenant-owned table has `tenantId`.

## Stack

Next.js, Prisma, Postgres. Photos and short videos go through a storage interface. The MVP implementation stores media bytes in Postgres (`bytea`). That is fine for a pilot and a poor fit for a large archive: Neon’s free database is about 512 MB. Clips are capped at 12 seconds in the camera and 15 seconds on the server, then transcoded to H.264 MP4 with `ffmpeg-static` so Instagram sharing works on iPhone and Android. Swap `PhotoStorage` in `src/lib/media/storage.ts` for object storage when that limit gets close.

## Local setup

Requirements: Node 22 and Postgres.

```bash
cp .env.example .env
# Set DATABASE_URL, SESSION_SECRET, and PII_ENCRYPTION_KEY.

npm install
npx prisma migrate deploy
npm run db:seed
npm run dev
```

Open http://localhost:3000.

Demo staff (fictional clients, not a real book of business). Change these PINs before a salon uses the app. Re-running the seed does not reset a PIN that was already saved.

| Who | Code | PIN | Role |
| --- | --- | --- | --- |
| Alicia Vega | alicia | 2580 | Stylist |
| Jordan Hale | jordan | 3691 | Stylist |
| Priya Shah | priya | 1470 | Stylist |
| Test Stylist | test | 2468 | Stylist |
| Mani Suri | mani | 8024 | Manager |

Test Stylist is seeded with no appointments so you can walk the capture flow from a blank book.

`DEMO_TOOLS=true` shows “Reset demo appointments to today” in manager settings. Leave it false in production.

## Scripts

```bash
npm test          # consent, captions, T-15, CSV import, edit log, rate limit
npm run typecheck
npm run build
npm run db:seed
npm run vapid     # print a Web Push key pair
```

## Web Push keys

```bash
npm run vapid
```

Put the public key in `VAPID_PUBLIC_KEY`, the private key in `VAPID_PRIVATE_KEY`, and a mailto URL in `VAPID_SUBJECT` (for example `mailto:owner@salonsora.example`). The public key is read at runtime from `/api/push/vapid-public-key`, so it does not have to be baked in at build time.

iPhone delivers web push only to a Home Screen app on iOS 16.4 or later. Android Chrome can prompt from the browser. If permission is denied, Up next still lists who needs a before photo.

Push while the app is closed needs something to call the cron route about once a minute:

```bash
curl -X POST -H "Authorization: Bearer $CRON_SECRET" https://YOUR_APP/api/cron/prompts
```

Opening Today also sends any reminder that is already due for that stylist.

The weekly report uses the same secret:

```bash
curl -X POST -H "Authorization: Bearer $CRON_SECRET" https://YOUR_APP/api/cron/weekly
```

Near the end of the salon day, the same secret runs the posting reminder. It sends once per stylist per day, stays in dry-run unless `NOTIFY_DRY_RUN=false` in production, and only recommends a capture the client has signed for:

```bash
curl -X POST -H "Authorization: Bearer $CRON_SECRET" https://YOUR_APP/api/cron/end-of-day
```

## Render

`render.yaml` is a free web service. Create a Neon database and set the env vars below in the Render dashboard. Do not commit real values.

The build runs `prisma migrate deploy`. It does not seed. After the first deploy, from a machine that has the Neon URL:

```bash
DATABASE_URL="postgresql://…" npx prisma db seed
```

Then set each stylist’s PIN in Manager → Stylists. Turn `DEMO_TOOLS` off.

### Env vars Render needs

| Name | Required | Notes |
| --- | --- | --- |
| `DATABASE_URL` | yes | Neon Postgres connection string (`sslmode=require`) |
| `SESSION_SECRET` | yes | Long random string. `generateValue` in render.yaml is fine |
| `PII_ENCRYPTION_KEY` | yes | Long random string. Hashed to the key that encrypts first names. Changing it makes old names unreadable |
| `CRON_SECRET` | yes | Bearer token for `POST /api/cron/prompts` |
| `APP_URL` | yes | Public https URL, no trailing slash. Cookies are `Secure` only when this starts with `https://` |
| `CAPTION_PROVIDER` | yes | `template` (no API key) or `openai` |
| `OPENAI_API_KEY` | no | Used only when `CAPTION_PROVIDER=openai` |
| `OPENAI_MODEL` | no | Default `gpt-4o-mini` |
| `VAPID_PUBLIC_KEY` | no | From `npm run vapid`. Push stays off if empty |
| `VAPID_PRIVATE_KEY` | no | From `npm run vapid` |
| `VAPID_SUBJECT` | no | `mailto:` contact |
| `DEMO_TOOLS` | no | `false` on a real salon |
| `DEMO_HINTS` | no | `false` in production so the login screen does not show demo PINs |
| `INSTAGRAM_APP_ID` / `INSTAGRAM_APP_SECRET` | no | Meta app for Instagram Login and Content Publishing. Empty keeps the share-sheet fallback |
| `TIKTOK_CLIENT_KEY` / `TIKTOK_CLIENT_SECRET` | no | TikTok developer app for Login Kit and Content Posting. Empty keeps the share-sheet fallback |
| `FACEBOOK_APP_ID` / `FACEBOOK_APP_SECRET` | no | Meta app for Facebook Login and Page posting. Empty keeps the share-sheet fallback |
| `MEEVO_APP_ID` / `MEEVO_APP_SECRET` / `MEEVO_TENANT_ID` / `MEEVO_LOCATION_ID` | no | Official Meevo Public API credentials from Millennium Systems. Empty keeps CSV/XLSX import |
| `NOTIFY_DRY_RUN` | no | Keep `true` until production email or SMS is ready. Tests never send |
| `RESEND_API_KEY` / `EMAIL_FROM` | no | Weekly email through Resend |
| `TWILIO_ACCOUNT_SID` / `TWILIO_AUTH_TOKEN` / `TWILIO_FROM` | no | Weekly text through Twilio |

## Meevo import

Manager → Import. CSV or XLSX. A title row above the headers is fine. Expected columns (names can vary): appointment date, start time, employee, service, client, status, appointment id, client id.

Only the first name is stored, encrypted. A full name in the client column is cut to the first word. Unknown stylists are skipped. Unknown services are created. Sample file: `samples/meevo-appointments.sample.csv` (fictional).

Meevo's official Public API uses an App ID and App Secret from Millennium Systems, not a stylist password. There is no stylist OAuth. When those server credentials are set, the app reads today's appointments and remembers that salon connection. Until then, use the report import. The app never stores a Meevo password.

Times without a zone are read as America/New_York.

## Test flow (no appointment)

1. Seed demo data if needed: `npm run db:seed`.
2. Sign in as `test` / `2468`. Today should say there are no appointments.
3. Leave client name and service blank, then tap **Start Before & After**.
4. Take a before photo, or hold the shutter to record a short before video.
5. Check the release, pick face or back of head, sign, and save consent.
6. Take the after shot with the faded before overlay. If the before was a video, the overlay is a still from that clip.
7. Pick one of the three captions.
8. Share or download. If both shots are videos, the share screen previews a vertical transformation reel. Confirm the share shows on Manager → Overview.

A manager can run the same capture from Manager → Overview. Walk-in visits also appear on Manager → Appointments and in the consent ledger.

## What the visit does

1. Sign in with a staff code and PIN. Five failures in 15 minutes locks that code. A shared salon IP can absorb more mistakes before it locks.
2. Today shows the book. At 15 minutes before the start, push says `Take a before photo of <first name>`. Up next shows the same window even without push.
   A stylist or manager can also tap **Start Before & After** for a walk-in, an unbooked visit, or a test. Client first name and service are optional. Blank fields become Client and Walk-in. That tap creates a walk-in visit and opens the same capture flow. Walk-ins do not send a 15-minute reminder.
3. Before photo, then consent (checkbox, face or back of head, finger signature). Decline deletes the photo bytes and keeps the ledger row.
4. After photo. The faded before shot sits at 40% opacity so the angle can match. The server applies one crop and one lighting fix (`honest-v1`) to both files and appends an edit log. There is no beauty filter and no saturation change.
5. Three captions (warm, short, from the chair). The generator is an interface. With no OpenAI key, a template writer is used. The model never receives the client name. Output is rejected if it names the client, drops the booking link or disclosure, uses more than five hashtags, or makes a results claim.
6. Share opens the system share sheet with the side-by-side and the two singles, and copies the caption. Instagram does not accept a caption from another app, so the stylist pastes it. If the share sheet cannot take files, the app downloads the side-by-side instead. Either way the share is logged.
7. Manager desk: stylists, appointments, posts per stylist this week, consent ledger, import, settings.

## Privacy notes

Client first names are encrypted and cleared 24 hours after the appointment start. The push and the screen use the first name only until then. Unshared photos are deleted after 90 days. A withdrawal deletes stored photos and blocks another share. A post already handed to Instagram has to be deleted in Instagram. The release text is a draft for a lawyer, not legal advice.

Row Level Security policies are in the database migration. Neon’s owner role bypasses them. To enforce them, connect the app as a role that does not own the tables and does not have `BYPASSRLS`. The app also sets `app.tenant_id` for the transaction and puts `tenantId` on every query.

## iOS app

The native iPhone app lives in `mobile/`. It is an Expo (React Native) client for the same Render API and the same staff code + PIN accounts. The Next.js app and `render.yaml` stay unchanged.

The iOS app talks to `https://sora-stylist-social.onrender.com` by default. Override with `EXPO_PUBLIC_API_URL` for local work.

Sign-in on the phone uses a bearer token. Browser sign-in still uses the `sora_session` cookie. `POST /api/auth/login` still sets that cookie. The response includes `token` only when the body sets `issueToken: true`. `GET /api/today` and `GET /api/session` are JSON for the phone. Existing web pages keep working.

```bash
cd mobile
npm install
npx expo start
```

Do not submit this app to the App Store from this repository. A TestFlight build still needs an Apple Developer team, a confirmed bundle id, and EAS credentials. See `mobile/README.md`.

## Left for later

- Meevo webhooks and Daily Data Stream, after Millennium Systems entitles the salon. Read-only appointment sync is ready when the official credentials exist.
- A second tenant for Avant Garde. The schema already has `tenantId`.
- Object storage instead of `bytea`, if the pilot outgrows the database.
- Attorney-approved release and disclosure wording.
- A restricted database role so RLS applies on Neon.
- Spanish captions and booking-click attribution.
- Salon-account posting and an approval queue are out of scope on purpose.
- Direct Instagram and TikTok posting stays behind official app review. The share-sheet path works without those approvals.
