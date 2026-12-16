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

### 3. Deploy (free) on Cloudflare Pages
1. Push this folder to a GitHub repository.
2. In Cloudflare, go to **Workers & Pages → Create → Pages → Connect to Git** and pick the repository.
3. Set the build command to `npm run build` and the output directory to `dist`.
4. Add the environment variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
5. Copy the `*.pages.dev` URL back into Supabase's **Site URL**.

`public/_redirects` already sends every route to the single-page app.

On a phone, open the site and choose **Share → Add to Home Screen**. It opens full-screen like an app.

## Free-tier notes
- Supabase Free pauses a project after **7 days without activity**. Restore it from the dashboard (it stays restorable for 90 days).
- Storage is capped at **1 GB** and egress (data served) at **5 GB a month**. The app enforces these limits before upload:
  - **Images:** converted to WebP at no more than 2048 px.
  - **Audio:** 10 MB or less.
  - **Video:** 25 MB or less.
  - **Per post:** at most 6 files.
- When media grows, move it to Cloudflare R2 (10 GB free, no egress fees). Supabase Pro costs $25/mo.

## Layout
```
supabase/migrations/   schema, RLS policies, storage buckets, seed data
src/lib/               supabase client, data access (api.ts), auth, timer, media uploads, date/streak math
src/components/        feed card, heatmap, weekly chart, gallery, media players, filters
src/pages/             Feed, Record, ActivityForm (new/edit), ActivityDetail, Profile, People, Settings, Auth
```
