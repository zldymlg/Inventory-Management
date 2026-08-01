    # Figma Design Brief — DCL Parish Inventory System
Minimalist, black & white, icon-driven UI (no emoji, no color-coded decoration).

---

## Master prompt (paste into Figma AI / First Draft)

```
Design a minimalist black-and-white web app for a Catholic parish inventory
management system. Pure grayscale palette only — no accent colors, no
gradients. Clean sans-serif typography (Inter or similar). Generous white
space, thin 1px borders (#E5E5E5), sharp small-radius corners (4–6px), no
drop shadows except a very subtle 1px elevation on modals/cards. Use
outline-style icons (Lucide/Feather style) for every status, action, and
navigation item — never emoji, never illustrations. Layout: fixed left
sidebar navigation (56px collapsed icons or 220px expanded with labels),
top header bar with page title and a single right-aligned action. Content
area uses a 12-column grid, cards and data tables with clear typographic
hierarchy instead of color to separate sections. Status states (pending,
approved, rejected) are shown with icon + label + a black/white/gray
badge outline, not colored badges. Design for: a login screen, a
role-based dashboard shell, a data entry form, an approval queue with a
detail side panel, an inventory grid with QR codes, and a simple
analytics overview using bar/line charts rendered in grayscale only.
```

---

## 1. Style tokens

**Color** — strict grayscale, no hue:

| Token | Hex | Use |
|---|---|---|
| `bg` | `#FFFFFF` | Page background |
| `surface` | `#FAFAFA` | Sidebar, subtle panel fill |
| `border` | `#E5E5E5` | Dividers, card borders, table lines |
| `border-strong` | `#D4D4D4` | Input borders, hover states |
| `text-primary` | `#111111` | Headings, primary text |
| `text-secondary` | `#6B6B6B` | Labels, metadata, captions |
| `text-muted` | `#A3A3A3` | Placeholder, disabled |
| `ink` | `#000000` | Primary buttons, active nav, selected states |
| `inverse` | `#FFFFFF` | Text on black surfaces |

No red/green/amber for status. Status is communicated by **icon + word**, and badges use an outline (black text on white, or white text on black for the "active/current" state) rather than fill color.

**Typography**
- Display / page titles: Inter, Semibold, 18–22px, tight tracking
- Body / table data: Inter, Regular, 13–14px
- Labels / captions / eyebrow text: Inter, Medium, 11px, uppercase, letter-spacing 0.04em, `text-secondary`
- Numerals in stat cards: Inter, Semibold, 28–32px, tabular figures

**Spacing & shape**
- 4px base unit; card padding 16–24px
- Corner radius: 6px (cards, inputs, buttons), 4px (badges, chips)
- Borders: 1px solid `border`; no shadows on flat cards; modals get a single soft shadow at 8% opacity black

**Iconography**
- One icon family only (Lucide, 16–20px stroke width 1.5–2)
- Every nav item, status, and primary action gets an icon — text labels always accompany icons (icon-only is fine in a collapsed sidebar, never in a button with ambiguous meaning)
- Status icon mapping (used instead of color):
  - Draft → `file` outline
  - Pending → `clock` outline
  - Approved → `check-circle` outline, filled black when it's the current state
  - Rejected → `x-circle` outline
- Never use emoji anywhere — not in empty states, not in confirmations, not in onboarding copy

---

## 2. Screen-by-screen prompts

**Login**
```
A centered white card, 380px wide, on a white page with a single 1px
border, no shadow. Small black square logo mark with a minimal church/
building glyph icon inside, white icon on black. Title in Inter
Semibold. Email and password inputs with black-on-white focus rings
(1.5px black border on focus, no colored ring). Primary button: solid
black, white text, 6px radius. Secondary "Register" as an underlined
text link in black.
```

**Dashboard shell (all roles)**
```
Left sidebar, white background, 1px right border. Nav items are icon +
label rows; the active item has a black left-edge indicator bar (2px)
and black text, inactive items are gray text with gray icons. Bottom of
sidebar: circular initials avatar in black/white with a thin border, name
and role label beneath, sign-out as a ghost icon button. Top header: page
title left, one primary black button or search input right.
```

**Data entry form (User)**
```
Single-column form inside a bordered white card, max width 640px. Every
field has an uppercase label above it. Inputs are white with 1px gray
border, black border on focus. Photo upload is a dashed-border drop
zone with an image-outline icon and gray helper text. Two actions at the
bottom: solid black "Submit for Approval" button and an outline "Save as
Draft" button — same size, clearly secondary via outline-only styling.
```

**Approval queue (Approver/Admin)**
```
Two-column layout: left is a data table (icon status column, item name,
category, code, quantity), right is a sticky detail panel that appears
on row selection. Detail panel: image placeholder frame with a centered
image-outline icon, a definition list of fields (label left in gray,
value right in black), a notes textarea, and two full-width buttons at
the bottom — solid black "Approve" with a check icon, and an outlined
black "Reject" with an x icon, disabled/gray until notes are filled.
```

**Inventory & QR grid (Approver/Admin)**
```
Responsive card grid, 3 columns. Each card: item name, muted item code
and category caption, a status row with an outline check-circle icon,
and a full-width outlined button "View / Print QR" with a QR-code icon.
QR modal: centered white card, black-and-white QR image with a thin
border frame, item code below in monospace, and two buttons — solid
black "Print" with a printer icon, outline "Close".
```

**Overview / analytics (Admin)**
```
Row of 4 stat cards: icon top-left in gray, large black numeral, gray
caption label below, thin border, no fill color. Below, a horizontal bar
list by category — bars rendered as solid black fill on a light gray
track, numeric value right-aligned. No pie charts, no multi-color
legends.
```

**Users & Roles (Admin)**
```
Simple table: name, email, a role dropdown (bordered, black chevron
icon), and a status column using a text-only pill with a 1px black
border ("Active" / "Pending" / "Disabled") plus a small dot icon instead
of a color fill.
```

---

## 3. Do / Don't

**Do**
- Communicate meaning with icon + label + typographic weight
- Use black fills sparingly — reserve solid black for the single primary action per screen
- Keep every icon from one consistent stroke-width family

**Don't**
- No emoji, anywhere, including empty states or success messages
- No color-coded status (red/green/amber) — use icon shape + outline vs. filled instead
- No drop shadows on flat list/table rows — reserve elevation for modals only
- No decorative illustrations — icons only, functional not ornamental