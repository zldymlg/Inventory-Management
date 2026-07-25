# Parish Inventory Design Guidelines

This document turns the design brief into working notes for building the parish inventory UI.

## Design Goal

Create a minimalist, grayscale, icon-driven inventory system for a Catholic parish. The interface should feel calm, structured, and formal. Use typography, spacing, and iconography to communicate hierarchy instead of color-heavy decoration.

## Core Rules

- Use only black, white, and neutral gray tones.
- Keep every screen clean, spacious, and easy to scan.
- Prefer outline icons for actions, status, and navigation.
- Never use emoji, illustrations, or colorful status badges.
- Use one clear primary action per screen.

## Visual Style Notes

- Backgrounds should stay white or very light gray.
- Borders should be thin and consistent, around 1px.
- Corners should be small and sharp, around 4px to 6px.
- Shadows should be avoided except for modals or floating panels.
- Primary buttons should be black with white text.
- Secondary actions should be outlined or text-only.

## Typography Notes

- Use a clean sans-serif font such as Inter.
- Page titles should be bold and slightly larger than body text.
- Labels should be smaller, uppercase, and muted.
- Tables and forms should stay highly readable at small sizes.
- Use tabular numerals where counts, codes, or totals matter.

## Icon and Status Rules

- Use one icon set only, with consistent stroke weight.
- Every nav item and major action should include an icon.
- Status should be shown with icon plus label, not color alone.
- Approved, pending, rejected, and draft states should be visually distinct through icon shape and border treatment.
- Avoid icon-only buttons unless the meaning is very obvious.

## Layout Notes

- Use a left sidebar for navigation.
- Keep a top header for page title and one key action.
- Use cards, tables, and panels to separate content clearly.
- Forms should be simple and narrow enough to scan quickly.
- Approval workflows should use a detail panel beside the list.
- Inventory items and QR-related content should use a grid or card layout.

## Screen Guidance

### Login

- Center the login card on a plain background.
- Keep the form compact and focused.
- Use a strong black submit button.

### Dashboard

- Show role-based navigation.
- Highlight the active section with a strong black indicator.
- Keep the header minimal.

### Data Entry

- Use a single-column form.
- Group related fields clearly.
- Make draft and submit actions visually different.

### Approval Queue

- Show items in a table or list on the left.
- Show selected item details on the right.
- Place approve and reject actions at the bottom of the panel.

### Inventory and QR

- Display inventory items as cards or a clean responsive grid.
- Keep QR preview and print actions simple.
- Use a modal only when needed.

### Analytics

- Keep charts grayscale only.
- Prefer simple bars and lines over decorative visualizations.
- Avoid pie charts if they reduce clarity.

### Users and Roles

- Use a clean table layout.
- Make role changes obvious and controlled.
- Keep status badges neutral and text-led.

## Do

- Use structure, spacing, and hierarchy to guide the eye.
- Keep actions consistent across screens.
- Reuse the same components and icon language.
- Keep forms and tables simple to reduce mistakes.

## Don’t

- Don’t use emoji.
- Don’t use colorful badges or charts.
- Don’t add decorative illustrations.
- Don’t rely on shadows or gradients for style.
- Don’t overcrowd the page with too many competing actions.

## Implementation Notes

- Treat icons as functional UI, not decoration.
- Keep components reusable so the dashboard, form, queue, and inventory screens feel like one system.
- Use consistent spacing and border patterns across all pages.
- If a state is important, explain it with label, icon, and layout first, not color.

## Technical Notes

- Use one type family only: Inter, or a similar clean sans-serif.
- Page title font size: 20px to 24px, semibold.
- Section heading font size: 16px to 18px, semibold.
- Body text font size: 13px to 14px, regular.
- Label font size: 11px to 12px, medium, uppercase when needed.
- Table text font size: 13px to 14px with tabular numerals for codes and counts.
- Use a grayscale theme only: white background, very light gray surfaces, medium gray borders, near-black text, black primary actions.
- Theme tokens should stay consistent across the app: background, surface, border, text primary, text secondary, text muted, and ink.
- Keep spacing on a 4px scale, with 16px and 24px as the most common card and layout paddings.
- Use a 12-column grid for main content areas and keep sidebar/header dimensions fixed.
- Keep corner radius small: 4px for badges and chips, 6px for cards, inputs, and buttons.
- Use 1px borders for most elements, with a slightly stronger border for active, hover, and focus states.
- Build each screen from reusable components such as buttons, inputs, cards, tables, badges, and side panels.
- Keep loading, empty, and disabled states visually clear with borders, text, and icon changes.
- Use accessible contrast for all text and controls, especially black-on-white and gray-on-white combinations.
- Make focus states visible with a strong black border or outline.
- Use semantic HTML elements for forms, tables, navigation, dialogs, and action areas.
- Keep QR code previews, print actions, and approval actions isolated so they do not compete with primary form tasks.
- Ensure responsive behavior for desktop and smaller screens by collapsing the sidebar and stacking panels when space is limited.

## Theme Tokens

| Token | Value | Use |
|---|---|---|
| `font-family` | `Inter, sans-serif` | Main UI typography |
| `font-size-title` | `24px` | Page titles |
| `font-size-heading` | `18px` | Section headings |
| `font-size-body` | `14px` | Standard text |
| `font-size-label` | `12px` | Form labels and helper text |
| `bg` | `#FFFFFF` | Main background |
| `surface` | `#FAFAFA` | Sidebar, panels, subtle cards |
| `border` | `#E5E5E5` | Default borders and dividers |
| `border-strong` | `#D4D4D4` | Hover, active, and input borders |
| `text-primary` | `#111111` | Headings and main content |
| `text-secondary` | `#6B6B6B` | Labels, metadata, secondary text |
| `text-muted` | `#A3A3A3` | Placeholders and disabled text |
| `ink` | `#000000` | Primary buttons and active states |
| `radius-sm` | `4px` | Badges and chips |
| `radius-md` | `6px` | Cards, inputs, buttons |
| `space-unit` | `4px` | Base spacing scale |

## Component Specs

- Buttons: 36px to 40px height, 6px radius, solid black for primary actions, outlined for secondary actions.
- Inputs: 40px height, white background, 1px gray border, black focus border.
- Cards: white or very light gray surface, 1px border, 16px to 24px padding, no heavy shadow.
- Tables: compact rows, clear dividers, muted headers, strong alignment for numeric values.
- Sidebar: fixed width on desktop, collapsed icon-only mode when space is limited.
- Header: minimal height, page title on the left, one key action on the right.
- Dialogs and panels: white surface, subtle shadow only when floating above content.
- Badges: outline style only, no filled color meaning.

## Technical Checklist

- One icon set only.
- No color-based status meaning.
- One main action per screen.
- Reusable components first.
- Clear focus and disabled states.
- Responsive layout for sidebar, table, and detail panels.
- Grayscale charts only.
