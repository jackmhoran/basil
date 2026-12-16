# Basil brand

**Feel: warm paper, sharp ink, living green.** Calm, confident, a little warm. Few borders, soft depth, big numbers.
All tokens live in [`src/index.css`](src/index.css). Use them instead of raw Tailwind colors.

## Color

| Token | Value | Use |
|---|---|---|
| `paper` | `#f6f2ea` | App background |
| `surface` | `#fffdf9` | Cards, inputs, sheets |
| `ink` | `#17140f` | Text, primary buttons, selected chips |
| `stone-*` | warm grays | Secondary text (`500`), hairlines (`200`), tiles (`100`) |
| `basil-*` | brand green, `600` = logo | Things that are **alive and yours**: Record, recording state, your data in charts, tags, success |
| `ember-*` | warm orange | **Streaks and fire only** |

Rules: one green action per screen at most (usually Record/Start). Primary buttons are ink, not green. Red only for destructive actions.

## Type

- **Display**: Bricolage Grotesque, for headings, big numbers, the wordmark. Use the `display` class for numbers (tight tracking, tabular figures).
- **UI**: Geist, base size 15px.
- Scale: page title 28 · card title 18–22 · body 15 · meta 13 · `eyebrow` 11 (uppercase, tracked, for stat labels).

## Shape and depth

- Controls are pills (`rounded-full`), 44px tall (`btn`), 36px small (`btn-sm`, `chip`).
- Cards `rounded-card` (22px), inner tiles `rounded-tile` (14px).
- Elevation instead of borders: `shadow-card` (resting), `shadow-float` (dock, menus, selected), `shadow-glow` (green Record button).
- Spacing: 16px page gutter, 16px card padding, 16px between cards.

## Components

`btn-primary` (ink) · `btn-accent` (green) · `btn-secondary` · `btn-ghost` · `btn-sm` · `icon-btn` · `input` · `label` · `chip-on` / `chip-off` · `tag` · `card` · `tile` · `seg` / `seg-item` / `seg-on` · `eyebrow` · `display`

## Signature pieces

- Floating ink dock with a separate round green Record button.
- Strava-style stat rows: `eyebrow` label over a `display` number.
- Logo: circle with a leaf cut out (`npm run icons` regenerates every size).
