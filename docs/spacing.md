# Spacing and icons

The web app, the extension's side panel and the iOS app use one spacing
scale, so the same screen has the same rhythm everywhere. Don't pick a
number by eye: find the role below and use its step. `bun run lint` rejects
anything else (`scripts/check-spacing.ts`).

## The scale

| Step | CSS (`tokens.css`) | Swift (`Space.swift`) | Tailwind |
| ---- | ------------------ | --------------------- | -------- |
| 2    | `--space-2xs`      | `Space.xxs`           | `0.5`    |
| 4    | `--space-xs`       | `Space.xs`            | `1`      |
| 8    | `--space-sm`       | `Space.sm`            | `2`      |
| 12   | `--space-md`       | `Space.md`            | `3`      |
| 16   | `--space-lg`       | `Space.lg`            | `4`      |
| 24   | `--space-xl`       | `Space.xl`            | `6`      |
| 32   | `--space-2xl`      | `Space.xxl`           | `8`      |
| 48   | `--space-3xl`      | `Space.xxxl`          | `12`     |

## Which step goes where

**Message list**

| Between                                             | Step                   |
| --------------------------------------------------- | ---------------------- |
| The screen's edge and the content                   | 16 (`page`)            |
| One message and the next                            | 32 (`turn`)            |
| A time divider and the message it dates             | 16                     |
| Paragraphs, lists, tools and cards inside one reply | 12 (`block`)           |
| A user bubble and what belongs to it (quote, files) | 4                      |
| The bubble's edge and its text                      | 16 sideways, 8 up/down |

**Text**

| Between                                | Step |
| -------------------------------------- | ---- |
| A title and its subtitle or snippet    | 2    |
| A label and its field; lines of a form | 8    |
| An icon or dot and its text            | 8    |
| Items of a list in a reply             | 4    |

**Buttons and controls**

| Part                                | Step                   |
| ----------------------------------- | ---------------------- |
| Button padding                      | 16 sideways, 8 up/down |
| Small button or chip padding        | 12 sideways, 4 up/down |
| Tag (pill) padding                  | 8 sideways, 2 up/down  |
| Text field, menu item padding       | 12 sideways, 8 up/down |
| Between text buttons                | 12                     |
| Around and between composer buttons | 12 and 8               |

**Cards and rows**

| Part                                           | Step                         |
| ---------------------------------------------- | ---------------------------- |
| Card in the chat (tool, email, link, question) | 12 on every side             |
| Settings card, and between settings cards      | 16                           |
| List row                                       | 12 sideways, 8 or 12 up/down |

A number that really can't come from the scale (centring a text line on a
button) goes on a line with a `spacing-ok: <reason>` comment. In CSS, a
`calc()` may add the size of the thing being lined up with, such as
`calc(6px + var(--space-sm))` for a dot and its gap. Sizes, radii and
offsets aren't spacing and aren't checked.

## Icons

- **iOS uses SF Symbols only.** Beside text, a symbol takes the text's font;
  alone in a button it takes a size from `SymbolFont.swift`.
- **The web uses `packages/chat/src/components/icons.tsx` only**: one grid,
  one stroke, three sizes (12, 16, 18). Apple licenses SF Symbols for apps on
  its own platforms, so the web draws its own in the same shapes; when you
  add one, draw it after the symbol iOS uses for the same thing.
- No emoji or characters such as `←` and `×` as icons in either.
