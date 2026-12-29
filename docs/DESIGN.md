# Design: look, feel and rules

**Goal:** the first reaction is "ooh, what is this?". Then it must be dead easy: one main action per
screen, plain words, big targets. Every screen is designed in Kurdish (RTL) first.

**Direction: "night glass".** The Uplink brand (near-black, deep purple light, violet accent, the 3×3
logo grid) with Apple's Liquid Glass floating over large house photos.

**Light and dark.** The app follows the phone, with a choice in Settings. Night glass is the dark look; the
light look keeps the same violet, shapes and type on warm off-white. The dashboard has both too and opens in
dark. Every colour below is a token with a light twin, and both sets pass the same contrast tests. The 360°
tour, full-screen photos and the splash are always dark.

Brand sources: website design https://claude.ai/artifact/NhERouqTR2KngSBXJFPPbY and business cards
https://claude.ai/artifact/WsuCKo6rh3J8uKFSJ1nBzB. Do not copy their code; reuse their tokens and motifs.

## 1. Tokens (`packages/design-tokens`)

### Color

| Token         | Dark                  | Light                   | Use                                                                   |
| ------------- | --------------------- | ----------------------- | --------------------------------------------------------------------- |
| `bg`          | `#0B0A10`             | `#F8F6F1`               | App background                                                        |
| `bg-raised`   | `#120F1A`             | `#FFFFFF`               | Behind sheets, tab content                                            |
| `surface`     | `#17151F`             | `#FFFFFF`               | Cards, panels (non-glass)                                             |
| `surface-2`   | `#221F2C`             | `#ECE8F1`               | Chips, rows inside cards, inputs                                      |
| `line`        | `#2A2733`             | `#DFDAE6`               | Borders, dividers                                                     |
| `line-strong` | `#3A3646`             | `#B9B1C6`               | Outlined buttons, focus-less borders                                  |
| `text`        | `#F2F0EA`             | `#15121D`               | Main text                                                             |
| `text-2`      | `#C9CAD1`             | `#3B3747`               | Body text                                                             |
| `text-3`      | `#A9ABB3`             | `#55505F`               | Secondary text                                                        |
| `text-4`      | `#8E8A99`             | `#625D6E`               | Labels, meta (4.8:1 on `surface-2`, the lowest pair; never on photos) |
| `accent`      | `#A78BFA`             | `#6D28D9`               | Primary actions, our price, active states                             |
| `on-accent`   | `#0B0A10`             | `#FFFFFF`               | Text on accent                                                        |
| `accent-deep` | `#5B21B6`             | `#DDD0FA`               | Featured backgrounds, glows                                           |
| `purple`      | `#6D28D9`             | `#6D28D9`               | Logo squares, focus rings, glow core                                  |
| `purple-dark` | `#3B1A8F`             | `#3B1A8F`               | Logo low state                                                        |
| `success`     | `#4ADE80`             | `#116932`               | "New", savings chip, live dots                                        |
| `warning`     | `#FBBF24`             | `#8A4B00`               | "Reserved", alerts                                                    |
| `danger`      | `#F87171`             | `#B42318`               | Errors, destructive actions                                           |
| `scrim`       | `rgba(11,10,16,0.55)` | `rgba(248,246,241,0.7)` | Behind text on photos and glass                                       |

Check every text/background pair for 4.5:1 (3:1 for 24 px+ bold). On glass, assume the worst photo
behind it (white in dark mode, black in light mode): glass carrying text always has a `scrim`-tinted
layer. System clear glass has no tint of its own, so there the scrim is stronger: `rgba(11,10,16,0.7)`
in dark mode, `rgba(248,246,241,0.7)` in light mode. Never put `accent` text on `glass.clear`; it is
not readable there even with the scrim.

### Glass levels

| Level         | iOS 26+                                         | Fallback (Android, older iOS)                                          | Use                             |
| ------------- | ----------------------------------------------- | ---------------------------------------------------------------------- | ------------------------------- |
| `glass.bar`   | `GlassView` regular, tint `rgba(23,21,31,0.35)` | blur 24 + `rgba(23,21,31,0.72)` + 1 px `rgba(242,240,234,0.08)` border | Tab bar, top bars               |
| `glass.pill`  | `GlassView` regular, interactive                | blur 16 + `rgba(23,21,31,0.65)` + border                               | Price pill, buttons over photos |
| `glass.sheet` | system sheet / `GlassView`                      | solid `bg-raised` 96% + top highlight line                             | Filters, contact sheet          |
| `glass.clear` | `GlassView` clear                               | blur 12 + `rgba(11,10,16,0.35)`                                        | Tour controls over panoramas    |

The values above are the dark ones. Light glass uses the same levels and blur with white tints at the same
strength, a `rgba(21,18,29,0.1)` border, and a warm off-white scrim.

Rules: Reduce Transparency → all glass becomes solid `surface` with a `line` border. On Android, blur
only static surfaces; surfaces that move during scroll use the tinted fallback without live blur if Spike A
shows frame drops.

### Type

| Style         | Latin (Space Grotesk)                                | ckb/ar (Vazirmatn)                               | Use                             |
| ------------- | ---------------------------------------------------- | ------------------------------------------------ | ------------------------------- |
| `display`     | 34/38, 700, −0.03em                                  | 32/44, 700                                       | Splash word, empty-state titles |
| `title-1`     | 28/32, 700, −0.02em                                  | 26/38, 700                                       | Screen titles                   |
| `title-2`     | 22/26, 700                                           | 21/32, 700                                       | Section titles, house title     |
| `title-3`     | 18/24, 600                                           | 17/28, 600                                       | Card titles                     |
| `body`        | 16/24, 400                                           | 16/28, 400                                       | Text                            |
| `body-strong` | 16/24, 600                                           | 16/28, 600                                       | Emphasis                        |
| `caption`     | 13/18, 500                                           | 13/22, 500                                       | Meta                            |
| `mono-price`  | JetBrains Mono 20/24, 500                            | same font for digits                             | Prices                          |
| `mono-label`  | JetBrains Mono 11/14, 500, +2 px tracking, uppercase | Vazirmatn 12/18, 600 (no tracking, no uppercase) | Labels, codes                   |

Arabic-script text needs more line height and no letter spacing. Digits are 0–9 everywhere.
Support Dynamic Type up to XXL: layouts wrap, never clip.

### Space, radius, elevation, motion

- Space scale: 4, 8, 12, 16, 20, 24, 32, 40, 56, 72. Screen side padding 20.
- Radius: chip 14, input 16, card 28, sheet 32, pill 999, logo squares 0.
- Elevation: no drop shadows on glass; cards on `bg` use a soft purple glow only when featured
  (dark: `accent-deep` at 25%; light: `purple` at 18%; blur 40).
- Motion durations: `fast` 160 ms, `base` 260 ms, `slow` 420 ms, `hero` 700 ms. Springs for
  gestures (damping 18, stiffness 180). Everything respects Reduce Motion (fade instead of move,
  no parallax, no auto-play).
- Haptics: `selection` on chip toggles, `light` on save and door tap, `success` on form sent.

## 2. Components (mobile `src/ui`, mirrored where useful in the dashboard)

- **ListingCard large:** full-bleed photo 4:5, top start: Badge360 (glass pill, violet glow pulse every
  4 s), top end: save heart (glass circle); bottom: glass panel with title-3, area, facts row
  (beds · baths · m²) and PriceTag.
- **ListingCard compact:** photo 1:1 at start, text at end, PriceTag below.
- **PriceTag:** official price small, `text-3`, struck through; our price `mono-price` in `accent`;
  `SavingsChip` ("You save $12,000") in `success` on `rgba(74,222,128,0.12)`. If no saving, only the
  one price. Installments add a line: "$30,000 down · $800 / month · 60 months". Rent: "$600 / month".
- **Badge360:** 3×3 mini grid icon + "360°", glass pill.
- **Chip:** 44 pt tall, `surface-2`, active = `accent` fill with `on-accent` text.
- **SegmentedControl:** Buy · Installments · Rent; our own control on both platforms, so it uses our fonts
  and accent (`DECISIONS.md`, 2026-12-20).
- **Sheet:** glass sheet with grabber; snap points 50% / 92%.
- **TopBar:** transparent over hero photos, turns into `glass.bar` after 120 px scroll, title fades in.
- **LogoGridLoader:** 9 squares blinking in sequence (website `ulBlink`), used for loading > 400 ms.
- **EmptyState / ErrorState / OfflineBanner:** logo grid illustration, one line, one action.

## 3. Screens

1. **Splash** (≤ 1.2 s): 9 logo squares pop in with stagger 60 ms, center square turns violet, the grid
   expands outward and dissolves into the home screen. Skipped with Reduce Motion.
2. **Language picker** (first launch): three large buttons, each written in its own language
   (کوردی, عربي, English). Picking ckb/ar restarts into RTL.
   **Intro** (first launch, after the language, once): three short screens, each a large picture card
   (photo or glass panel), a title, one line, page dots, "Skip" at the top and "Next" at the bottom ("Get
   started" on the last). Approved by the owner on 2026-12-21:
   1. 360° tours: a house photo with a 360° badge and a pulsing door marker. "Walk through every house" ·
      "Look around every room in 360°, before you visit."
   2. Price through us: a photo with a glass card showing the official price struck through, our price and
      a green savings chip. "A better price through us" · "Every house shows the official price and our
      lower price."
   3. Contact only us: Call, WhatsApp and Call me back buttons with "The owner's number is never shown."
      "One place to ask" · "Call or message us on WhatsApp. We handle the rest."
      Kurdish and Arabic text as drafted in `packages/i18n`, checked by a native speaker before launch.
      With Reduce Motion the door marker does not pulse.
3. **City** (first launch, after the intro): one line on why we ask, "Use my location" and the two
   cities as large buttons. Skipped later; Home shows the city next to the title and tapping it opens a
   sheet with the cities.
4. **Home:** large title with the city, glass search field ("Search area, street or code"), quick chips (Buy,
   Rent, Installments, house, apartment, farm, 360°), then dashboard-driven sections: Featured (horizontal carousel of large
   cards with slight parallax and snap), Hot (compact horizontal row with rank numbers in mono),
   Latest (vertical list). Pull to refresh with the logo loader.
5. **Search & filters:** full-height glass sheet; deal segmented control first; area picker with
   search; price range slider with a small histogram; installment fields appear only for
   Installments; rent period only for Rent; property type icons; rooms/baths steppers as chip rows;
   size range; features as chips; "has 360°" switch; sticky bottom button "Show 128 houses" (live
   count).
6. **Results:** list by default; floating glass toggle List | Map. Sort menu. Active filters as
   removable chips.
7. **Map:** brand style in light and dark; price pins ("$120k") as solid pills in `surface` with accent text (the map draws them, so they cannot blur; the tapped one turns accent); clusters as purple circles with counts;
   tapping a pin raises a compact card; "Search this area" button after panning. Approximate
   locations show a soft circle, no pin.
8. **House page:** hero gallery (pull to stretch, swipe photos, page dots); floating glass back and
   save buttons; big **Walk inside** button over the hero when a tour exists; title, area, code
   (mono, copyable); PriceTag block; installment/rent details; facts grid (icons); description
   (expandable); features; small map (exact pin or approximate circle); similar houses; sticky bottom
   glass bar with **Call** and **WhatsApp** and a "Call me back" link. Sold/rented badge when relevant.
9. **Tour:** opens with a circular reveal from the Walk inside button; full screen; top glass bar with
   close and room name; door markers (pulsing rings with an arrow and the next room name); tapping a
   door zooms toward it and crossfades into the next room; an info button in the top bar (the house, how
   the tour works, ask us); at the bottom a glass "Rooms" button that opens a room list (current marked)
   and a gyroscope toggle with first-time hint "Move your phone to look around"; info points open a small
   glass card. Loading shows the blurred base instantly.
10. **Contact sheet:** Call (dials our number), WhatsApp (opens chat with "Hi, I'm interested in
    UPL-0123 …" in the app language), Call me back (name, phone, best time; success state).
11. **Saved:** grid of saved houses; empty state with a CTA to Home.
12. **List your house:** 4 steps with a progress bar: (1) you (name, phone), (2) the house (city, area,
    type, deal, rooms, size), (3) price and photos (up to 10), (4) notes + consent; success screen with
    reference `SUB-0001` and what happens next.
13. **Settings:** language, city, appearance (system, light, dark), contact us, about Uplink, privacy, terms, version.
14. **Update required:** logo grid, one line, store button.

## 4. Dashboard look

Same tokens, dark by default. Glass only for the top bar and floating panels; tables and forms sit on
solid `surface` for readability. Dense but calm: 14 px table text, 40 px row height, sticky headers,
logical alignment (numbers aligned to the end). Status badges use fixed colors per status. The tour
editor is a full-width viewer with a side panel (rooms, links, hotspots) and a toolbar (Add door,
Add info, Set start view, Preview).

## 5. Do and don't

- Do: show every state. Loading uses skeletons in the shape of the content, errors say what to do and offer
  a retry, and a finished action always gets a clear success message.
- Do: big photos, one accent, generous spacing, motion that explains (where did this come from).
- Do: every icon that points a direction flips in RTL (back arrows, chevrons), but not media controls
  or the map compass.
- Don't: more than one glowing element per screen; gradients as backgrounds; emoji in UI; text
  directly on photos without a scrim; animations that block input.
