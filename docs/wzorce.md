# Wzorce i antywzorce w React i Next.js

Przykłady dotyczą edytora produktów w aplikacji obsługującej wiele organizacji. To fragmenty do przeglądu kodu. Pomijają importy, typy domenowe oraz implementacje klienta API. Przykłady zapytań dotyczą TanStack Query v5, a uwagi o komponentach serwerowych dotyczą Next.js App Router.

**Zacznij od jednego pytania. Kto jest właścicielem danej wartości?** Zanim dodasz stan, ustal, skąd wartość pochodzi, kto może ją zmienić i kiedy powinna zniknąć.

| Dane lub operacja | Domyślne miejsce | Co sprawdzić w przeglądzie |
|---|---|---|
| Rekord produktu, status zapisu | Zapytanie i mutacja lub mechanizmy używanego frameworka | Co odświeża widok po zapisie? |
| Niezapisane zmiany | Formularz lub stan lokalny edytora | Co się stanie podczas odświeżenia danych? |
| Wyszukiwanie, filtry i strona, które mają działać po skopiowaniu linku | Parametry URL | Czy Wstecz przywraca widok? |
| Stan otwarcia modalu | Najbliższy wspólny rodzic | Czy inny ekran naprawdę potrzebuje tej informacji? |
| Preferencja współdzielona między ekranami | Istniejący magazyn UI z selektorem albo profil użytkownika | Kto ją resetuje przy zmianie użytkownika? |
| Cena po rabacie, uprawnienie do edycji w UI | Czysta funkcja | Czy wartość wynika w całości z innych danych? |
| Reakcja na kliknięcie | Funkcja obsługi zdarzenia | Czy operacja może wykonać się ponownie przy montowaniu? |
| Obserwacja połączenia, DOM, zewnętrznego SDK | Dedykowany adapter w `src/integrations/` | Kto kończy subskrypcję? |

## 1. Stan o jednym źródle

**Antywzorzec.** Komponent przechowuje pełny obiekt i dodatkową flagę. Po odświeżeniu listy obiekt może zawierać starą cenę.

```tsx
const [selected, setSelected] = useState<Product | null>(null)
const [hasSelection, setHasSelection] = useState(false)
const [visible, setVisible] = useState<Product[]>([])

useEffect(() => {
  setVisible(products.filter(p => p.name.includes(search)))
}, [products, search])
```

**Wzorzec.** Przechowuj identyfikator, a bieżący rekord odczytuj z aktualnych danych.

```tsx
const [selectedId, setSelectedId] = useState<string | null>(null)
const selected = products.find(p => p.id === selectedId)
const visible = products.filter(p => p.name.includes(search))
const hasSelection = selected !== undefined
```

Jeśli wybór ma przetrwać zmianę strony w paginacji serwerowej, pobierz szczegóły po ID. Brak produktu na widocznej stronie nie oznacza, że produkt został usunięty. Przy zmianie organizacji resetuj wybór albo przechowuj go w zakresie tej organizacji.

**Próba.** Zmień cenę wybranego produktu w drugim oknie. Po odświeżeniu zapytania panel podglądu powinien pokazać nową cenę. Otwarty szkic użytkownika powinien zachować niezapisane zmiany.

## 2. Stan procesu i stan formularza

Zestaw flag `isEditing`, `isSaving`, `isSaved`, `isConflict` pozwala oznaczyć zapis jako zakończony i trwający jednocześnie. Korzystaj ze statusu istniejącej mutacji, jeśli wystarcza. Dodatkowe, wzajemnie wykluczające się tryby interfejsu modeluj unią.

```ts
type EditorMode =
  | { kind: 'preview' }
  | { kind: 'editing'; draft: ProductDraft }
  | { kind: 'resolvingConflict'; draft: ProductDraft; latest: Product }
```

Wybór zakładki i otwarcie pomocy mogą zmieniać się niezależnie. Trzymaj je oddzielnie. Wydziel reducer, gdy wiele zdarzeń musi zachowywać te same warunki poprawności. Funkcja redukująca nie powinna wykonywać operacji I/O.

**Szkic ma własny cykl życia.** Przy otwarciu formularza utwórz go z bieżącej wersji. Na zmianę wersji na serwerze reaguj komunikatem i możliwością porównania. Nigdy nie zastępuj edytowanego tekstu przy każdym odświeżeniu zapytania. Po sukcesie ustaw nową bazę formularza na podstawie odpowiedzi serwera.

## 3. Tożsamość wierszy i formularzy

Indeks jako klucz psuje stan wiersza przy sortowaniu.

```tsx
variants.map((variant, i) => <VariantRow key={i} variant={variant} />)
```

Stabilna tożsamość pochodzi z rekordu.

```tsx
variants.map(variant => <VariantRow key={variant.rowId} variant={variant} />)
```

Dla nowego wariantu bez ID serwera wygeneruj lokalne `rowId` raz, w chwili dodawania wiersza. Zachowaj je po nadaniu identyfikatora przez serwer, jeśli użytkownik nadal edytuje wiersz. Wywołanie `crypto.randomUUID()` podczas renderu zmienia klucz przy każdej aktualizacji.

Definiuj `VariantRow` na poziomie modułu. Definicja komponentu wewnątrz komponentu nadrzędnego zmienia jego tożsamość podczas renderowania i może powodować utratę fokusu.

```tsx
<ProductForm key={JSON.stringify([tenantId, product.id])} initial={product} />
```

Zmiana klucza usuwa stan całego poddrzewa. Zastosuj ten wariant dopiero po rozstrzygnięciu, co zrobić z niezapisanymi zmianami. Nie dodawaj do klucza czasu ostatniego pobrania ani wersji rekordu, jeśli odświeżenie ma zachować szkic.

**Próba.** Wpisz cenę wariantu M, posortuj wiersze po rozmiarze i usuń sąsiedni wariant. Wpisana cena powinna nadal należeć do M.

## 4. Efekt z konkretnym zadaniem

**Antywzorzec.** Ustawianie flagi `shouldSave` po kliknięciu i obserwowanie jej w efekcie. Zapis należy do obsługi zdarzenia.

```tsx
<button
  type="button"
  disabled={save.isPending}
  onClick={() => save.mutate({ tenantId, productId, draft, revision })}
>
  Zapisz
</button>
```

W formularzu użyj jednego `onSubmit` i przycisku `type="submit"`. Jednoczesne wywołanie tej samej mutacji w `onClick` oraz `onSubmit` może podwoić zapis. Blokada przycisku pomaga w UI. Operację o trwałych konsekwencjach zabezpiecz również po stronie serwera, np. kluczem idempotencji wspólnym dla ponowień tej samej operacji.

**Wzorzec integracji.** Połączenie istnieje, dopóki komponent obserwuje dany produkt. Efekt należy do adaptera, tutaj `src/integrations/useProductChannel.ts`.

```tsx
import { useEffect } from 'react'
import { openProductChannel } from './productChannel'

export function useProductChannel(tenantId: string, productId: string) {
  useEffect(() => {
    const channel = openProductChannel(tenantId, productId)
    return () => { channel.close() }
  }, [tenantId, productId])
}
```

Przy przełączeniu produktu lub odmontowaniu zakończ połączenie, ponowienia i timery. Jeśli SDK udostępnia bieżącą wartość i mechanizm subskrypcji, rozważ `useSyncExternalStore`. Dla SSR ustal spójny początkowy odczyt po stronie serwera i klienta.

**Granica projektu.** Surowe hooki efektów są dozwolone tylko w `src/integrations/`. Przeniesienie synchronizacji dwóch stanów do tego katalogu zachowuje błąd. W przeglądzie wskaż zewnętrzny zasób, zależności i sposób zwolnienia zasobu. Odrzuć obejścia przez `useMemo`, ustawianie stanu w renderze, `queueMicrotask` i subskrypcje magazynu zastępujące zwykłe obliczenia.

**Próba.** W Strict Mode po cyklu montowania i czyszczenia pozostaje jedna aktywna subskrypcja. Po opuszczeniu widoku pozostaje zero.

## 5. Cache rozdzielony według organizacji

Błąd. Różne organizacje i zestawy filtrów współdzielą wpis.

```tsx
useQuery({
  queryKey: ['products'],
  queryFn: () => api.list(tenantId, filters),
})
```

Ustal rodzinę kluczy, aby dało się odświeżyć wszystkie strony listy danej organizacji bez czyszczenia pozostałych danych.

```tsx
const productKeys = {
  lists: (org: string) => ['products', org, 'list'] as const,
  list: (org: string, filters: Filters) =>
    [...productKeys.lists(org), filters] as const,
  detail: (org: string, id: string) =>
    ['products', org, 'detail', id] as const,
}

const products = useQuery({
  queryKey: productKeys.list(tenantId, filters),
  queryFn: ({ signal }) => api.list(tenantId, filters, { signal }),
})
```

- Ujmij w kluczu wszystkie zmienne zmieniające wynik, także paginację, walutę lub rynek, jeżeli wpływają na odpowiedź. Używaj serializowalnych wartości. Nie umieszczaj w nim tokenów.
- Przekaż sygnał anulowania aż do klienta HTTP. Rozdziel klucze również wtedy, gdy klient nie potrafi anulować żądania.
- Podczas przełączenia organizacji wyłącz przenoszenie poprzednich wyników przez `placeholderData` między organizacjami. Zresetuj stan formularzy i magazynów objętych sesją.
- Przy wylogowaniu odłącz stary klient zapytań wraz z jego trwałym cache albo wyczyść dane sesji i zabezpiecz się przed spóźnionymi odpowiedziami. W SSR twórz klienta w zakresie żądania.
- Serwer musi niezależnie sprawdzić dostęp do organizacji oraz rekordu przy każdym odczycie i zapisie.

### Zapis i odświeżanie

W szablonie zapis idzie przez `useSave`, który robi to sam. Przykład dotyczy aplikacji bez wspólnego formularza.

```tsx
const save = useMutation({
  mutationFn: (input: SaveProduct) => api.update(input),
  onSuccess: async (_saved, { tenantId: org, productId: id }) => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: productKeys.detail(org, id) }),
      queryClient.invalidateQueries({ queryKey: productKeys.lists(org) }),
    ])
  },
})
```

Odczytaj organizację i ID ze zmiennych konkretnej operacji. Po rozpoczęciu zapisu użytkownik może otworzyć inny rekord. Jeśli odpowiedź zawiera pełny, aktualny produkt, można podstawić go do cache szczegółów po sprawdzeniu wersji. Przy kilku równoczesnych zapisach zapobiegaj nadpisaniu nowszej odpowiedzi starszą.

Przy zapisie optymistycznym anuluj kolidujące odczyty, zapamiętaj poprzednią wartość, obsłuż wycofanie zmiany i uzgodnij wynik z serwerem. Samo odtworzenie całego starego obiektu po błędzie może usunąć następną udaną zmianę. Dla kosztownych operacji zacznij od oczekiwania na potwierdzenie serwera.

## 6. Wydajność i granice komponentów

| Sygnał w kodzie | Proponowana zmiana | Jak sprawdzić wynik |
|---|---|---|
| `const { title } = useProductStore()` w nagłówku | `const title = useProductStore(s => s.title)` | Zmiana ceny nie powinna wymuszać aktualizacji nagłówka przez tę subskrypcję |
| Każda komórka tabeli pobiera cały formularz | Subskrybuj pola danego wiersza, stan edycji umieść blisko inputu | Zmierz koszt wpisania 10 znaków przy 1000 SKU |
| `useMemo(() => rows.length, [rows])` | `rows.length` | Sprawdź czytelność i koszt renderu |
| `rows.sort(compare)` na danych z propsów | `[...rows].sort(compare)` | Kolejność w drugim widoku pozostaje bez zmian |
| Kolejne `await` dla niezależnych słowników | Uruchom odczyty równolegle, jeśli limity API na to pozwalają | Sprawdź przebieg w karcie Network |
| Setki zapytań o warianty po jednym na wiersz | Dodaj pobieranie zbiorcze lub stronicowanie | Porównaj liczbę i rozmiar odpowiedzi |
| Cały layout z `'use client'` z powodu jednego przycisku | Wydziel interaktywny fragment drzewa importów | Porównaj ilość JS wysyłanego do przeglądarki |

Mierz ten sam scenariusz na tych samych danych. Sam licznik renderów nie mierzy czasu reakcji. Profiluj kosztowne zatwierdzenia w React DevTools i sprawdź opóźnienie interakcji w kompilacji produkcyjnej. Dodaj ręczną memoizację, gdy pomiar pokazuje korzyść lub konsument wykorzystuje stabilną referencję do optymalizacji. Logika musi pozostać poprawna po usunięciu memoizacji.

Jeśli potrzebujesz wyniku pierwszego zapytania do zbudowania drugiego, zachowaj tę kolejność lub zmień kontrakt API. Przy odczytach niezależnych funkcjonalnie rozważ osobne stany błędów, aby awaria historii produktu nie blokowała edycji ceny.

## 7. Podział odpowiedzialności

| Katalog | Przykładowa odpowiedzialność |
|---|---|
| `src/app/` lub `src/pages/` | Routing, złożenie ekranu, granica serwera i klienta stosowna do wybranego routera |
| `src/features/` | Przebieg edycji produktu, formularz, scenariusze użytkownika |
| `src/components/` | Wspólne elementy UI i semantyka HTML |
| `src/hooks/` | Współdzielona logika React o jasno określonym celu |
| `src/queries/` | Klucze, odczyty, mutacje i odświeżanie cache |
| `src/stores/` | Stan UI współdzielony między funkcjami aplikacji |
| `src/domain/` | Czyste reguły cenowe, walidacja i przejścia stanów |
| `src/integrations/` | Integracje z DOM, zewnętrznym SDK, połączeniami lub subskrypcjami |

To mapa odpowiedzialności. Nie twórz pustych katalogów ani osobnego serwisu i interfejsu dla każdej funkcji. Przy rozbijaniu dużego komponentu najpierw wydziel regułę, którą da się przetestować bez renderowania Reacta. Potem wydziel fragmenty UI mające własną odpowiedzialność.

**Przykład.** Funkcja domenowa `canPublish(product)` może zwrócić listę brakujących danych. Formularz wyświetla błędy. Mutacja wysyła żądanie publikacji. Serwer weryfikuje warunki oraz uprawnienia na aktualnej wersji rekordu.

### Typy na granicy API

Błąd. Samo rzutowanie nie sprawdza odpowiedzi.

```ts
const product = (await response.json()) as Product
```

Wzorzec z istniejącym schematem walidującym.

```ts
if (!response.ok) throw new Error(`HTTP ${response.status}`)
const payload: unknown = await response.json()
const product = productSchema.parse(payload)
```

W praktyce przekaż status i bezpieczne szczegóły błędu do obsługi formularza. Korzystaj z istniejącego walidatora projektu lub jawnych funkcji sprawdzających typ. Oczekuj świeżej walidacji przy zmianie kontraktu. Samo `as unknown as Product` ukrywa problem.

## 8. Testy tego, co widzi użytkownik

Zacznij od natywnego elementu, np. `<button type="button">`, i etykiety powiązanej z polem. Klikalny `div` wymaga ręcznego odtworzenia obsługi klawiatury, fokusu i semantyki. W modalu sprawdź wejście fokusu, jego utrzymanie w otwartym oknie i powrót po zamknięciu.

Przykładowy scenariusz Playwright zakłada zalogowanego użytkownika, produkt testowy i kontrolowane dane wariantów. Dopasuj nazwy i trasę do aplikacji.

```ts
test('cena pozostaje przy SKU po sortowaniu', async ({ page }) => {
  await page.goto('/products/demo/variants')
  const firstSku = page.locator('tbody').getByRole('row').first().getByRole('cell').first()
  await expect(firstSku).toHaveText('SKU-M')
  const row = page.getByRole('row').filter({
    has: page.getByRole('cell', { name: 'SKU-M', exact: true }),
  })
  const price = row.getByRole('spinbutton', { name: 'Cena' })
  await price.fill('199')
  await page.getByRole('button', { name: 'Sortuj po cenie' }).click()
  await expect(firstSku).toHaveText('SKU-S')
  await expect(price).toHaveValue('199')
})
```

Dane przykładowe zakładają dwie pozycje w jednej tabeli z kodem SKU w pierwszej kolumnie. Początkowo M jest pierwsze, S kosztuje 149, a kliknięcie sortuje rosnąco po edytowanej cenie. Asercja na pierwszą komórkę sprawdza, czy wiersze faktycznie zmieniły kolejność. Selektor oparty na SKU ponownie wyszuka właściwy wiersz po przerysowaniu tabeli.

### Macierz przed połączeniem zmian

Dobierz scenariusze do modyfikowanej funkcji. Przy regresji najpierw odtwórz błąd testem.

| Scenariusz | Oczekiwany wynik |
|---|---|
| Dwukrotne kliknięcie i Enter podczas zapisu | Jedna skuteczna operacja, widoczny stan oczekiwania |
| Odpowiedź wyszukiwania A przychodzi po B | Po wpisaniu B widać wyniki B |
| Zapis A kończy się podczas edycji B | Formularz B zachowuje dane, status i fokus |
| Dwie organizacje z tym samym ID produktu | Widok B nie pokazuje danych A nawet podczas ładowania |
| Dwie osoby zapisują tę samą wersję | Przy konflikcie 409 lub 412 szkic pozostaje dostępny do porównania |
| Brak uprawnień 403 | UI nie zgłasza sukcesu, użytkownik widzi właściwy komunikat |
| Błąd walidacji 422 | Błąd jest powiązany z właściwym polem, dane pozostają |
| Offline, timeout lub 500 | Użytkownik zachowuje wpisane dane i może bezpiecznie ponowić próbę |
| Pierwszy odczyt, brak rekordów, błąd odczytu | Każdy przypadek ma czytelny, odrębny widok |
| Nawigacja Tab, Enter, Escape | Operacja działa bez myszy, fokus pozostaje widoczny |
| Otwieranie i zamykanie panelu kilka razy | Brak narastających subskrypcji, timerów lub połączeń |

Lint nie ustali, czy dany filtr zmienia wynik API, czy dwie operacje są biznesowo niezależne ani czy przy konflikcie wolno porzucić szkic. W opisie zmiany odnotuj istotne założenia, wykonane próby i ograniczenia testów.

## Dokumentacja źródłowa

- React — [struktura stanu](https://react.dev/learn/choosing-the-state-structure), [zachowanie i resetowanie stanu](https://react.dev/learn/preserving-and-resetting-state), [kiedy usunąć efekt](https://react.dev/learn/you-might-not-need-an-effect).
- React — [useEffect](https://react.dev/reference/react/useEffect), [useSyncExternalStore](https://react.dev/reference/react/useSyncExternalStore), [useMemo](https://react.dev/reference/react/useMemo).
- TanStack Query — [klucze](https://tanstack.com/query/latest/docs/framework/react/guides/query-keys), [invalidacja po mutacjach](https://tanstack.com/query/latest/docs/framework/react/guides/invalidations-from-mutations), [anulowanie](https://tanstack.com/query/latest/docs/framework/react/guides/query-cancellation), [zmiany optymistyczne](https://tanstack.com/query/latest/docs/framework/react/guides/optimistic-updates).
- Next.js — [komponenty serwerowe i klienckie](https://nextjs.org/docs/app/getting-started/server-and-client-components).
- Playwright — [testowanie zachowań użytkownika](https://playwright.dev/docs/best-practices).
