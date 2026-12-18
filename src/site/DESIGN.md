# Site widget design system

All site widgets render inside `<WidgetRoot>` (class `.lms-widget`), which loads `theme.css` and sets
`--lms-accent`, `--lms-accent-text`, `--lms-radius` from the widget settings. Use tokens, never raw values.
Reference implementation: the LMS Catalog widget (`extensions/site/widgets/lms-catalog`).

## Tokens (`theme.css`)

| Group | Tokens |
| --- | --- |
| Accent | `--lms-accent`, `--lms-accent-text` (text on accent), `--lms-accent-soft` (12% tint), `--lms-accent-ink` (accent text, AA on white), `--lms-focus` (focus ring shadow) |
| Site-relative text/lines (currentColor) | `--lms-muted` = `--lms-text-muted`, `--lms-border`, `--lms-hairline`, `--lms-soft` (5% tint bg) |
| Surfaces | `--lms-surface` (#fff), `--lms-on-surface` (text on surfaces), `--lms-skeleton` |
| Status | `--lms-success`(+`-soft`), `--lms-danger`(+`-soft`) |
| Radius | `--lms-radius` (setting, default 16), `--lms-radius-control` (≤10px: inputs, buttons), `--lms-radius-sm` (≤8px), `--lms-radius-pill` |
| Shadow | `--lms-shadow-sm` (controls), `--lms-shadow-md` (cards at rest), `--lms-shadow-lg` (card hover) |
| Type | `--lms-text-xs/sm/base/lg/xl/2xl` = 12/14/15/18/22/28px. Font always inherits the site |
| Space | `--lms-space-1/2/3/4/5/6/8/10` = 4/8/12/16/20/24/32/40px; `--lms-gap` 20px |
| Motion | `--lms-ease`, `--lms-duration` (0.2s). Reduced motion is handled globally; also drop transforms |

Rule: on the site background use the currentColor tokens (they follow the site's text colour). Anything
with `background: var(--lms-surface)` must also set `color: var(--lms-on-surface)`; the currentColor tokens
then follow the surface text automatically.

## Shared components (`ui/`)

- `CourseCard` / `CourseCardSkeleton` (`CourseCard.tsx`): props unchanged; `badge` now sits on the image.
- `parts.tsx`: `Button` (`primary` | `secondary` | `link`, `block`), `Spinner`, `StateMessage` (new optional
  `icon`; default inbox / alert icon), `ErrorState`, `ProgressBar`, `RichHtml`.
- `icons.tsx`: `BookIcon`, `LessonsIcon`, `QuizIcon`, `ClockIcon`, `LevelIcon`, `SearchIcon`, `SortIcon`,
  `ChevronDownIcon`, `ArrowRightIcon`, `InboxIcon`, `AlertIcon` (`size`, `className`; aria-hidden, currentColor).
- `ui.module.css` classes usable from any widget: `button secondary link block`, `cardGrid` (+`data-cols`),
  `card`, `tag` (accent pill), `tagMuted` (neutral pill), `skeleton`, `state`.

## Patterns

**Course card**: white surface, 7% hairline, `--lms-shadow-md`, radius `--lms-radius`, 16:9 cover image.
Hover lifts 3px, `--lms-shadow-lg`, image scales 1.04, arrow nudges. Whole card is the title link
(`::after` overlay); focus ring on the card via `:has(:focus-visible)`. Body: category accent pill + level
(muted 12px with icon, right) → title 18/600 clamp 2 → summary 14 muted clamp 2 → meta row (icons, 14
muted) → footer with hairline: price 18/700 (`Free` in `--lms-success`) left, "View course →" in
`--lms-accent-ink` right. Controls inside a card need `position: relative; z-index: 1`.

**Card grid**: `<ul className={ui.cardGrid} data-cols={n}>`: `n` is the max column count; columns drop
automatically below ~260px per card; 24px gap; equal-height cards.

**Toolbar** (filters/search): panel with `--lms-soft` bg, hairline border, radius `--lms-radius`, 12px
padding. Controls 44px high, `--lms-surface`, 14% border, `--lms-radius-control`, `--lms-shadow-sm`; focus
= accent border + `--lms-focus`. Icons absolutely placed (left 14px, input `padding-left: 40px`); selects use
`appearance: none` + `ChevronDownIcon` on the right. Labels stay in the DOM as `lms-sr-only`. Under 560px
container width search takes a full row; under 340px every control does (root needs `container-type: inline-size`).

**Result count**: 14px `--lms-muted`, above the grid, in an `aria-live="polite"` row.

**Loading**: skeleton cards in the same grid inside `role="status"` with an sr-only "Loading…". Use `Spinner`
only for small inline waits. **Empty/error**: `StateMessage` (surface panel, icon in a soft circle,
18/600 title, 14 muted hint, optional action); errors get the danger tint and `role="alert"`.

Accessibility: no h1 in widgets, visible `:focus-visible` rings, 44px targets, text AA (`--lms-accent-ink`
for accent text on white; status never by colour alone).
