# Basil: Strava for creativity (MVP plan)

Log creative sessions (music, writing, drawing, film…), post them, follow friends, keep streaks.
Mobile-first web app. Brand color is **basil green** (`#17913b`).

## Stack (and why)

| Piece | Choice | Cost at 2–10 users |
|---|---|---|
| Frontend | Vite + React + TypeScript + Tailwind, single-page app | — |
| Hosting | Cloudflare Workers static assets (free, commercial use allowed, unmetered static requests) | $0 |
| Backend | Supabase Free: Postgres + Auth + Storage + Row Level Security | $0 |
| Media | Supabase Storage (private bucket, signed URLs) | $0 |

There's no custom server: the browser talks to Supabase directly, and Postgres row level security decides who can read and write each row.

**Limits we design around (Supabase Free):** 500 MB database, 1 GB file storage, 5 GB egress (data served) a month, and the project pauses after 7 days of inactivity. Uploads are capped on the device:
- **Images:** resized to at most 2048 px WebP before upload (usually under 500 KB).
- **Audio:** 10 MB or less.
- **Video:** trimmed (up to 90 s), optionally cropped, then re-encoded on the phone to 720p H.264 at about 2.5 Mbps (a 20 s clip comes out around 6 MB). The upload must still be under 25 MB.
- **Per post:** at most 6 files.

**Upgrade path:**
- When storage nears ~0.7 GB or video egress grows, move media to Cloudflare R2 (10 GB free, no egress fees).
- If the app needs to stay up without anyone using it, or grows to ~500 users, move to Supabase Pro ($25/mo).

## Data model

- `profiles`: username, display name, bio, avatar, timezone (one row per auth user, created by a trigger)
- `follows`: follower → following
- `activity_types`: curated main types (Music, Writing, Drawing, Painting, Film, Photography, Design, Dance, Craft, Other)
- `tags`: shared per type; anyone can add new ones
- `activities`: type, title, description, `started_at`, `duration_seconds`, visibility (`public` / `private`)
- `activity_tags`, `activity_media` (image / video / audio), `snaps` (likes), `comments`

Streaks, the heatmap and the weekly summaries are computed in the browser from the user's activities, using the profile owner's timezone.

## Features → screens

| # | Feature | Where |
|---|---|---|
| 1 | Account CRUD | `/signup`, `/login`, `/settings` (edit profile, change password, delete account) |
| 2 | Follow | Profile follow button; `/people` search |
| 3 | Record (timer) | `/record`: start / pause / resume / finish; survives a reload (kept in localStorage) |
| 4 | Types + shared tags | Picker on the post form; type a new tag to create it |
| 5 | Post | `/new`: title, description, media, editable duration and start time, public/private |
| 6 | Activity CRUD | `/a/:id` (view), `/a/:id/edit`, delete |
| 7 | Daily + weekly streaks | Profile header |
| 8 | Contribution heatmap | Profile → Progress |
| 9 | Profile activity list | Profile → Activities: newest first, type/tag filter, search |
| 10 | Profile views | Progress (heatmap + week-by-week time), Activities, Gallery (one tile per post, multi-file badge, title caption, inline audio play) |
| 11 | Home feed | `/`: own activities plus everyone you follow, newest first |
| 12 | Snaps + comments | Feed cards + activity page |
| 13 | Edit profile | `/settings`: avatar, name, bio |

## Not in the MVP (ideas for later)

In-app audio recording, notifications, follower/following lists, link previews for shared posts, PWA offline mode, R2 media, and goals/challenges.

## Getting it running (your to-dos)

See README.md → "Setup".
