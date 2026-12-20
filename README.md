# Basil 🌿

Strava for creativity. Time your practice, post it, follow friends and keep the streak alive.
See [PLAN.md](PLAN.md) for the product scope and architecture.

**Stack:** Vite + React + TypeScript + Tailwind on the frontend, Supabase (Postgres, Auth, Storage) as the backend. There's no custom server.

## Setup

### 1. Supabase (free)
The Supabase project is connected to this GitHub repository through Supabase's GitHub integration. With "Deploy to production" switched on, every push to `main` applies the new files in `supabase/migrations/` to the database, so nobody pastes SQL by hand. Schema changes go in as new migration files:

```bash
npx supabase migration new <name>   # creates supabase/migrations/<timestamp>_<name>.sql
```

`supabase/config.jsonc` holds the auth settings. Email confirmation is off, because Supabase's built-in email sender only allows a few emails an hour. Once the app is deployed, set the production **Site URL** under **Authentication → URL Configuration** in the dashboard.

### 2. Run it locally
```bash
cp .env.example .env.local   # then paste your Project URL + anon/publishable key
npm install
npm run dev                  # http://localhost:5173
```
The URL and key are under **Project Settings → API**. Use the anon or publishable key, never the `service_role` or secret key. The anon key is safe in the browser because row level security protects every table.

### 3. Deploy (free) on Cloudflare
Live at **https://basil.basil-create.workers.dev**.

The site runs as a Cloudflare Worker that serves only static files (Cloudflare's successor to Pages; static file requests are free and unlimited). The config is [`wrangler.jsonc`](wrangler.jsonc). Unknown paths fall back to `index.html` so links like `/u/alice` work.

```bash
npm run deploy   # builds with the values in .env.local, then uploads dist/ to Cloudflare
```

Every push to `main` also deploys automatically through [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml). It reads the repo variables `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` and `CLOUDFLARE_ACCOUNT_ID`, plus the secret `CLOUDFLARE_API_TOKEN`. A manual `npm run deploy` needs a one-time `npx wrangler login` on that machine.

On a phone, open the site and choose **Share → Add to Home Screen**. It opens full-screen like an app.

### 4. iPhone app
See [IOS.md](IOS.md).

## Free-tier notes
- Supabase Free pauses a project after **7 days without activity**. Restore it from the dashboard (it stays restorable for 90 days).
- Storage is capped at **1 GB** and egress (data served) at **5 GB a month**. The app enforces these limits before upload:
  - **Images:** converted to WebP at no more than 2048 px.
  - **Audio:** 10 MB or less.
  - **Video:** trimmed (up to 90 s), optionally cropped, then re-encoded on the phone to 720p H.264 at about 2.5 Mbps (a 20 s clip comes out around 6 MB). The upload must still be under 25 MB.
  - **Per post:** at most 6 files.
- When media grows, move it to Cloudflare R2 (10 GB free, no egress fees). Supabase Pro costs $25/mo.

## Layout
```
supabase/migrations/   schema, RLS policies, storage buckets, seed data
src/lib/               supabase client, data access (api.ts), auth, timer, media uploads, date/streak math
src/components/        feed card, heatmap, weekly chart, gallery, media players, filters
src/pages/             Feed, Record, ActivityForm (new/edit), ActivityDetail, Profile, People, Settings, Auth
```

## Design

Colors, type, shapes and components are documented in [BRAND.md](BRAND.md); the tokens live in `src/index.css`.

## Testing

Three permanent test accounts (`test_sam`, `test_riley`, `test_alex`, emails `basil-test-a/b/c@example.com`) live in the hosted project. Their logins are in the git-ignored `.test-accounts.local`. Any account whose email matches `basil-test-%@example.com` is flagged `profiles.is_test` at sign-up. Real people and test accounts can't see, search or follow each other, so testing never touches real users. Reuse these accounts rather than creating and deleting new ones.
