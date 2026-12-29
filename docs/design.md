# Design rules

What the web app, the extension's side panel and the iOS app share, so they
look and work alike. Spacing and icons have their own page:
[spacing.md](spacing.md). `bun run lint` enforces everything on this page
(`scripts/design/`), Swift included; `bun run lint:design` also lists what
isn't settled yet (radius, type, buttons, motion timing).

## Colour roles

Pick a colour by what it means, never by its value.

| Role                                    | CSS (`tokens.css`)           | Swift (`Palette.swift`)       |
| --------------------------------------- | ---------------------------- | ----------------------------- |
| Text, quieter text                      | `--text`, `--muted`          | `.primary`, `.secondary`      |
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
- `--accent` is too light to read: no text in it, and none on it.
- On iOS the label of a `.borderedProminent` button takes `.onAccent()`.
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

Neighbours need room for it, so give small icon buttons a 24 gap on iOS.
Where there is none (the web's top bar) the targets meet halfway.

## Reduced motion

With the system setting on, things fade or change at once; nothing slides,
scales or springs.

- **Web**: the `prefers-reduced-motion` block of `interaction.css`.
- **iOS**: `Motion.moving(.snappy)` for an animation and
  `Motion.enter(.move(edge: .top))` for a transition.

## Exceptions

A line that needs another value says why in a `design-ok: <reason>` comment on
the same line.
