import { useState } from 'react'
import { filterProducts } from '../domain/product'
import type { Product } from '../domain/product'
import { useDocumentTitle } from '../integrations/useDocumentTitle'

export function Catalog({ rows }: { rows: readonly Product[] }) {
  const [search, setSearch] = useState('')
  const visible = filterProducts(rows, search)
  useDocumentTitle(`Produkty (${visible.length})`)
  return (
    <section>
      <label>
        Szukaj produktu
        <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} />
      </label>
      <ul>
        {visible.map((row) => (
          <li key={row.id}>{row.name}</li>
        ))}
      </ul>
    </section>
  )
}
