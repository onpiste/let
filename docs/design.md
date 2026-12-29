# Design rules

What the web app, the extension's side panel and the iOS app share, so they
look and work alike. Spacing and icons have their own page:
[spacing.md](spacing.md). `bun run lint` checks this page's rules
(`scripts/design/`), Swift included; `bun run lint:design` lists the findings
by rule.

## Colour roles

Pick a colour by what it means, never by its value.

| Role                                    | CSS (`tokens.css`)           | Swift (`Palette.swift`)       |
| --------------------------------------- | ---------------------------- | ----------------------------- |
| Text, quieter text                      | `--text`, `--muted`          | `.primary`, `Color.muted`     |
| Page, card                              | `--bg`, `--surface`          | `Color(.systemBackground)`, … |
| The brand orange, for marks and borders | `--accent`                   | `Color.brand`                 |
| Links, active icons, fills under text   | `--accent-strong`            | `Color.accentColor`           |
| Text on that fill                       | `--accent-text`              | `Color.onAccent`              |
| Done, needs attention, failed           | `--ok`, `--warn`, `--danger` | `.ok`, `.warn`, `.danger`     |
| Text on a danger fill                   | `--danger-text`              | the system's                  |
| The user's bubble                       | `--user-bubble`              | `Color.userBubble`            |

- A role has a light and a dark value, the same on both clients. Change it in
  `tokens.css`, `Palette.swift` (or the AccentColor asset) and the extension's
  `cot-theme.css` together.
- iOS's own `.secondary` and `.tertiary` are too faint to read in light mode,
  section headers and footers included; use `Color.muted`.
- `--accent` is too light to read: no text in it, and none on it.
- Colour is never the only sign: a status dot or a red line comes with words
  or an accessibility label.

## Contrast

Text is at least 4.5:1 against what it is on, in both themes. Large text,
icons and focus rings are at least 3:1.

## Touch targets

A finger gets 44 × 44, whatever the button looks like. The drawing can be
smaller; what can be hit grows around it, without moving anything:

- **Web**: an `::after` in the `(pointer: coarse)` block of `interaction.css`.
- **iOS**: `.touchTarget(from: <drawn size>)`, last on the button's label.

Neighbours need room for it, so small icon buttons get a 24 gap on iOS, and 12
on the web when the pointer is a finger.

## Corners

| Step  | CSS              | Swift          | For                                              |
| ----- | ---------------- | -------------- | ------------------------------------------------ |
| 4     | `--corner-xs`    | `Radius.xs`    | Inline code, favicons, the bubble's tight corner |
| 8     | `--corner-sm`    | `Radius.sm`    | Things inside a card: menu items, wells, images  |
| 12    | `--corner-md`    | `Radius.md`    | Cards in the chat, text fields, rows, menus      |
| 16    | `--corner-lg`    | `Radius.lg`    | Cards on a page, toasts, link previews           |
| 20    | `--corner-xl`    | `Radius.xl`    | Bubbles                                          |
| 28    | `--corner-field` | `Radius.field` | The composer and the voice bar                   |
| round | `--corner-pill`  | `Capsule()`    | Buttons, tags, badges                            |

Something nested takes a smaller step than what holds it.

## Buttons

| Kind        | CSS                       | Swift                | For                                    |
| ----------- | ------------------------- | -------------------- | -------------------------------------- |
| Primary     | `.primary-btn`            | `.pill(.primary)`    | The one thing to do; one per group     |
| Secondary   | `.secondary-btn`          | `.pill(.secondary)`  | A choice beside it: Reject, Retry      |
| Text        | `.link-btn`               | `.quiet`             | A way out: Cancel, Archive             |
| Destructive | `.primary-btn.danger-btn` | `role: .destructive` | Can't be undone; asks first            |
| Icon        | `.icon-btn`               | an SF Symbol         | Always with a label for screen readers |

`.small-btn` and `.small` are for a card in the chat or a row.

## Type

| CSS               | Size | Swift                   | For                      |
| ----------------- | ---- | ----------------------- | ------------------------ |
| `--type-caption`  | 12   | `.caption`, `.caption2` | Times, tags, badges      |
| `--type-footnote` | 13   | `.footnote`             | Hints, small buttons     |
| `--type-callout`  | 14   | `.subheadline`          | Lists, forms, buttons    |
| `--type-body`     | 16   | `.body`, `.headline`    | Messages, card headlines |
| `--type-title`    | 20   | `.title3`               | A card's or panel's name |
| `--type-display`  | 28   | `.title`, `.largeTitle` | One per screen           |

iOS takes its text styles, never a fixed size, so text follows the user's
setting. The web's page titles scale with the window (`clamp()`).

## Motion

| CSS           | Time | Swift     | For                                   |
| ------------- | ---- | --------- | ------------------------------------- |
| `--time-fast` | 150  | `.quick`  | A press, a hover, a fade, a menu      |
| `--time-base` | 200  | `.snappy` | Something leaving, a message arriving |
| `--time-slow` | 300  | `.settle` | A drawer, a toast, springing back     |

Things leave faster than they arrive. Loops and the new-chat entrance (400 and
longer) keep their own time.

## Reduced motion

With the system setting on, things fade or change at once; nothing slides,
scales or springs.

- **Web**: the `prefers-reduced-motion` block of `interaction.css`.
- **iOS**: `Motion.moving(.snappy)` for an animation and
  `Motion.enter(.move(edge: .top))` for a transition.

## Exceptions

A line that needs another value says why in a `design-ok: <reason>` comment on
the same line.
