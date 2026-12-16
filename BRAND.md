# Basil brand: "Bento"

**Feel:** warm paper, white tiles, one green hero, sharp ink. A modern UI first, with a few quiet nods to Swiss and Bauhaus design: a strict type scale, big numbers, and simple geometric shapes.

All tokens live in [`src/index.css`](src/index.css). Use them instead of raw Tailwind colors.

## Color

| Token | Value | Use |
|---|---|---|
| `paper` | `#f4f2ee` | App background |
| `surface` | `#ffffff` | Tiles, cards, inputs |
| `ink` | `#121110` | Text, primary buttons, selected chips |
| `stone-*` | warm grays | Secondary text (`500`), tracks (`200`) |
| `basil-*` | green; `600` = logo | The hero tile, Record, audio players, your data in charts |
| `ember-*` | warm orange | Streaks (flame, streak dots) |
| `ochre`, `cobalt` | type-mark colors | Only for activity-type shapes |

Rules:
- One green hero tile per screen at most: the period total on Profile, the timer on Record.
- Primary buttons are ink, not green.
- Red only for destructive actions.

## Activity types

Each type has a Bauhaus shape instead of an emoji (`TypeMark` in [`src/components/brand.tsx`](src/components/brand.tsx)):

| Type | Shape |
|---|---|
| Music | green circle |
| Writing | ochre square |
| Drawing | ember triangle |
| Painting | cobalt half circle |
| Film | ink ring |
| Photography | cobalt diamond |
| Design | ochre quarter circle |
| Dance | green pill |
| Craft | ember cross |
| Other | stone star |

## Type

- **Geist** for UI and headings, base size 15px. Headings are semibold with tight tracking.
- **Bricolage Grotesque** (`display` class) only for big numbers and the wordmark.
- **Geist Mono** (`eyebrow` class), 10px caps, for micro-labels over numbers: TIME, DECEMBER, LAST 12 MONTHS.

## Shape and depth

- Tiles `rounded-card` (24px), media and inner tiles `rounded-tile` (16px), hero `rounded-hero` (28px).
- Controls are pills: buttons 44px tall (`btn`), chips 36px (`chip`).
- White tiles sit on paper with almost no shadow. `shadow-float` is only for things that float (nav, menus, timer pill). `shadow-glow` is only for the Record button.
- Layout: 12px screen gutter, 8px gaps between tiles, 16px padding inside tiles.

## Post cards

A post's layout adapts to what was posted (`ActivityCard`):

- **No media:** the time is the headline number.
- **One photo or video:** stats, then the image inset.
- **One audio clip:** stats, then a waveform player.
- **Several items:** stats, then a scrollable media strip.

## Components

- **Buttons:** `btn-primary`, `btn-accent`, `btn-secondary`, `btn-ghost`, `btn-sm`, `icon-btn`
- **Forms:** `input`, `label`
- **Chips and tags:** `chip-on`, `chip-off`, `tag`
- **Surfaces:** `card`, `tile`, `hero` (via `HeroTile`)
- **Text:** `eyebrow`, `display`
- **Activity types:** `TypeMark`, `TypeLabel`
