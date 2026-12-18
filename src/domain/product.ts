export type Product = { readonly id: string; readonly name: string }

export function filterProducts(rows: readonly Product[], search: string) {
  const term = search.trim().toLowerCase()
  return rows.filter((row) => row.name.toLowerCase().includes(term))
}
