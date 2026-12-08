// Fixed category list from the API contract (Section 9.6). Use these exact values.
// `short` is a shorter label used on small filter chips.

export const CATEGORIES = [
  { value: 'phone', label: 'Phone', short: 'Phone' },
  { value: 'wallet', label: 'Wallet / Purse', short: 'Wallet' },
  { value: 'keys', label: 'Keys', short: 'Keys' },
  { value: 'bag', label: 'Bag', short: 'Bag' },
  { value: 'id_card', label: 'ID / Cards', short: 'ID / Cards' },
  { value: 'electronics', label: 'Electronics (laptop, earbuds, charger)', short: 'Electronics' },
  { value: 'bottle', label: 'Bottle / Tumbler', short: 'Bottle' },
  { value: 'clothing', label: 'Clothing', short: 'Clothing' },
  { value: 'jewelry', label: 'Jewellery / Watch', short: 'Jewellery' },
  { value: 'documents', label: 'Documents / Books', short: 'Documents' },
  { value: 'other', label: 'Other', short: 'Other' },
] as const

export type CategoryValue = (typeof CATEGORIES)[number]['value']

export const CATEGORY_VALUES = CATEGORIES.map((c) => c.value) as [CategoryValue, ...CategoryValue[]]

export function categoryLabel(value: string, short = false): string {
  const found = CATEGORIES.find((c) => c.value === value)
  if (!found) return value
  return short ? found.short : found.label
}
