# UI rules (from the 2026-12 QA UI/UX review)

These rules come from the QA sheet `docs/MasteryAcademy_QA_Testing UI-UX design.xlsx`. They apply to every page in mastery-front.

## Type
- One typeface: the Arabic stack `--font-arabic`. Today it renders IBM Plex Sans Arabic. Swissra only loads once its licensed files are added.
- Don't use Raleway or the system monospace for Arabic UI text.
  - `font-mono` now maps to the page face with even-width digits.
  - Use `font-code` only for real code.
- Headings use `.t-hero` / `.t-section` / `.t-lead`. Don't add new raw `clamp()` heading sizes in page CSS. As a guide at 1024px: hero about 40px, section title about 32px.

## Colour
- Brand colours (coral, teal, purple, yellow …) are accents: a button, a progress bar, an icon, a thin rule.
- Don't paint a whole section or panel in a brand colour. Full coral reads as an error.
- A colour carries one meaning on a page, such as one colour per field, explained by a legend, or the item is neutral.
- Don't rotate colours by index (`brandColorAt(i)`) on lists the reader compares.

## Forms
- Use `Field` (`@/components/ui/form-field`).
  - Required fields show `*`.
  - Optional fields show «(اختياري)».
  - Every input has a placeholder showing the expected format.
- Validate when a field is left. The error appears under the field in Arabic, and the border turns `--danger`.
- Textareas with a limit show `CharCounter` (minimum stated up front, `n / max`).
- Selects use `.ma-select`, which draws one chevron with room for it. Drop-downs that need hover styling use the custom combobox (`CountrySearchSelect`), not a native `<select>`.
- Read-only fields look locked. Don't make them look editable.

## Layout
- Card grids fill whole rows. Pick the column count from the number of cards, or centre them when there are only one or two.
- Empty lists use `EmptyState` (`@/components/ui/empty-state`): icon, title, explanation and next step.
