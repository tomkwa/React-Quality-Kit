# Kontrola zmian w działającej aplikacji

Wybierz narzędzie według ryzyka zmiany. Wszystkie poniższe integracje są opcjonalne. Polecenia zakładają npm i uruchomienie w katalogu aplikacji. Jeśli repozytorium korzysta z pnpm lub Yarn, użyj jego menedżera pakietów i zachowaj jeden lockfile. Instaluj tylko brakujące zależności.

| Pytanie | Narzędzie | Co zostawić w PR |
|---|---|---|
| Czy zmiana wprowadziła nowy problem w kodzie React? | React Doctor | Nazwa reguły, miejsce i sposób naprawy |
| Czy użytkownik może obsłużyć komponent? | Testing Library + Vitest | Test niezależny od wewnętrznego stanu |
| Czy cały przepływ działa w przeglądarce? | Playwright | Test konkretnego scenariusza |
| Czy otwarty modal ma poprawną strukturę i obsługę klawiatury? | axe-core + Playwright | Wynik skanu oraz osobne asercje dotyczące fokusu |
| Czy zmiana pola ceny spowalnia tabelę? | React Scan + profiler | Pomiar tej samej interakcji przed zmianą i po niej |
| Jakie rozwiązania warto rozważyć przed napisaniem kodu? | Vercel React Best Practices | Uzasadnienie wybranej techniki |

## 1. React Doctor — zgłaszaj nowe problemy

Polecenia dotyczą wersji 0.9.23. Najpierw wykonaj pełny przegląd w trybie informacyjnym.

```sh
npm install --save-dev --save-exact react-doctor@0.9.23
npx react-doctor --scope full --verbose --blocking none --no-telemetry --no-supply-chain
```

Dla zmian w gałęzi porównaj wynik z rzeczywistą gałęzią docelową. Poniżej jest to `origin/main`. Upewnij się, że CI pobrało odpowiednią historię Gita i że ta referencja istnieje.

```sh
git rev-parse --verify origin/main
npx react-doctor --scope changed --base origin/main --include-untracked \
  --blocking error --no-telemetry --no-supply-chain
```

- `changed` zgłasza nowe problemy względem bazy. `files` zwróci również wcześniejsze problemy w zmodyfikowanych plikach. Bez historii Git skorzystaj z `full`.
- `--blocking error` kończy kontrolę niepowodzeniem przy błędach. Dopiero po przeglądzie ostrzeżeń rozważ `--blocking warning`. Zachowaj kod wyjścia procesu w CI.
- `--no-telemetry` wyłącza telemetrię, zdalną ocenę i link do udostępnienia. `--no-supply-chain` pomija sprawdzanie zależności w Socket.dev. Osobno utrzymuj projektową kontrolę zależności. Instalacja pakietów nadal wymaga dostępu do rejestru lub pamięci podręcznej.
- Przed poprawką sprawdź, czy zgłoszenie przekłada się na zachowanie aplikacji. Jeśli narzędzie sugeruje memoizację, zmierz interakcję. Nie uzależniaj przyjęcia PR wyłącznie od wyniku punktowego.

[Opcje CLI](https://www.react.doctor/docs/reference/cli-reference) · [Przetwarzanie danych](https://www.react.doctor/docs/legal/data-use)

## 2. Testing Library — sprawdź zachowanie komponentu

Przykład zakłada React, automatyczną transformację JSX i Vitest. W projekcie z Jest zachowaj obecny runner. Dla Vitest ogranicz wyszukiwanie testów do katalogów z testami komponentów lub wyklucz katalog `e2e/`, żeby uniknąć uruchamiania scenariuszy Playwright przez Vitest.

```sh
npm install --save-dev --save-exact vitest jsdom @testing-library/react @testing-library/dom @testing-library/user-event
```

Przykład `src/components/PriceEditor.test.tsx` wymaga dostosowania importu i właściwości do aplikacji. Zakładamy, że edytor ma pole z etykietą „Cena”, przycisk „Zapisz”, komunikat o błędzie z rolą `alert` i metodę `onSave`. To test reguły biznesowej, że cena nie może być ujemna. Środowisko jsdom ustaw w konfiguracji Vitest przez `test.environment`, bo komentarz `@vitest-environment` w pliku narusza zakaz komentarzy w `src/`.

```tsx
import { afterEach, expect, test, vi } from "vitest"
import { cleanup, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { PriceEditor } from "./PriceEditor"

afterEach(cleanup)

test("odrzuca ujemną cenę przed wysłaniem żądania", async () => {
  const user = userEvent.setup()
  const save = vi.fn<(price: number) => Promise<void>>().mockResolvedValue(undefined)
  render(<PriceEditor initialPrice={199} onSave={save} />)

  const field = screen.getByLabelText("Cena")
  await user.clear(field)
  await user.type(field, "-1")
  await user.click(screen.getByRole("button", { name: "Zapisz" }))

  const error = await screen.findByRole("alert")
  expect(error.textContent).toMatch(/cena nie może być ujemna/i)
  expect(save).not.toHaveBeenCalled()
})
```

```sh
npx vitest run src/components/PriceEditor.test.tsx
```

Dodaj drugi scenariusz, który poprawia cenę na wartość dodatnią i sprawdza dokładnie jedno wywołanie zapisu z oczekiwaną kwotą. Taka para testów wykryje też formularz, który nigdy nie zapisuje danych.

[Testing Library](https://testing-library.com/docs/react-testing-library/intro/) · [user-event](https://testing-library.com/docs/user-event/intro/) · [Środowiska Vitest](https://vitest.dev/guide/environment)

## 3. Playwright i axe-core — testuj otwarty dialog

```sh
npm install --save-dev --save-exact @playwright/test @axe-core/playwright
npx playwright install chromium
```

Na czystym obrazie Linux w CI można użyć `npx playwright install --with-deps chromium`, jeśli środowisko pozwala instalować biblioteki systemowe. Uruchom aplikację testową lokalnie albo użyj opcji `webServer` w konfiguracji Playwright. Dopasuj adres, dane testowe i nazwy do swojego interfejsu. Jeżeli ekran wymaga logowania, użyj oddzielnego konta testowego.

Przykład `e2e/product-dialog.spec.ts` zakłada widoczną kartę produktu testowego. Test sprawdza otwarcie dialogu z klawiatury, fokus w jego wnętrzu, wynik axe dla otwartego dialogu, zamknięcie i powrót fokusu.

```ts
import { expect, test } from "@playwright/test"
import AxeBuilder from "@axe-core/playwright"

test("edycja ceny jest dostępna z klawiatury", async ({ page }) => {
  await page.goto("http://localhost:3000/products/test-sku")
  const trigger = page.getByRole("button", { name: "Edytuj cenę" })
  await trigger.focus()
  await page.keyboard.press("Enter")

  const dialog = page.getByRole("dialog", { name: "Edycja ceny" })
  await expect(dialog).toBeVisible()
  await expect(dialog.getByLabel("Cena")).toBeFocused()

  const { violations } = await new AxeBuilder({ page }).analyze()
  await page.keyboard.press("Escape")
  await expect(dialog).toBeHidden()
  await expect(trigger).toBeFocused()
  expect(violations).toEqual([])
})
```

```sh
npx playwright test e2e/product-dialog.spec.ts
```

Skan obejmuje bieżący stan całej strony. Dla każdego naruszenia sprawdź `id`, `nodes[].target` i `helpUrl`. Oddzielnie przeskanuj stan początkowy i błędy walidacji. Ręcznie sprawdź kolejność przejścia klawiszem Tab, widoczność fokusu, jego pozostawanie w modalu oraz komunikaty czytnika ekranu. Wynik bez naruszeń potwierdza tylko zakres automatycznych kontroli w danym stanie.

Ogranicz dostęp do raportów, zrzutów i śladów wykonania. Mogą zawierać treści formularzy i dane sesji. Wyklucz z Gita `playwright/.auth/`, `playwright-report/` i `test-results/`. Nie publikuj plików uwierzytelnienia w artefaktach CI.

[Instalacja Playwright](https://playwright.dev/docs/intro) · [Integracja axe-core](https://playwright.dev/docs/accessibility-testing) · [Uwierzytelnienie](https://playwright.dev/docs/auth)

## 4. React Scan — znajdź kosztowną interakcję

Użyj lokalnej gałęzi diagnostycznej. Polecenie `init` modyfikuje źródła aplikacji. W wydaniu 0.5.7 możesz wcześniej zainstalować przypiętą wersję i pominąć instalację przez generator.

```sh
npm install --save-dev --save-exact react-scan@0.5.7
npx react-scan init --skip-install
git status --short
git diff
```

Przejrzyj wygenerowaną integrację przed uruchomieniem. Włącz ją wyłącznie lokalnie. Sprawdź, czy generator nie dodał do układu strony zewnętrznego skryptu ładowanego u wszystkich użytkowników. Pracuj na danych testowych. Usuń tymczasową instrumentację przed wydaniem i sprawdź kompilację produkcyjną.

1. Otwórz tę samą tabelę z 1000 testowych SKU. Zmień cenę jednego wariantu.
2. Odczytaj z nakładki, które komponenty się renderują. Sprawdź w profilerze koszt aktualizacji i subskrypcje danych wiersza.
3. Jeżeli każdy wiersz pobiera cały store, zawęź selektor. Powtórz interakcję z tym samym zestawem danych.
4. Porównaj czas interakcji z kilku powtórzeń przed i po zmianie w tym samym środowisku. Ostateczny pomiar zrób w kompilacji produkcyjnej bez nakładki. Sam licznik renderów może rosnąć również przy poprawnym działaniu, zwłaszcza w trybie deweloperskim.

[Instalacja i opcje React Scan](https://github.com/aidenybai/react-scan) · [React Profiler](https://react.dev/reference/react/Profiler)

## 5. Vercel React Best Practices — wskazówki dla agenta

Najpierw przeczytaj [źródłowe reguły Vercel](https://github.com/vercel-labs/agent-skills/tree/main/skills/react-best-practices). Możesz korzystać z nich bez instalowania narzędzia. Poniższe polecenia pokazują wariant projektowy dla Codexa. Drugie polecenie instaluje wybrany zestaw instrukcji.

```sh
npx skills add vercel-labs/agent-skills --list
npx skills add vercel-labs/agent-skills --skill vercel-react-best-practices --agent codex
git status --short
```

Przejrzyj dodane pliki, dowiązania oraz ewentualny `skills-lock.json`. Zweryfikuj, czy instrukcje pasują do wersji Reacta, używanego routera i zasad projektu. Przy konflikcie z `AGENTS.md` zachowaj lokalne wymagania. Weryfikuj aktualizacje jak każdą inną zmianę zależności. Instalacja ściąga materiały z sieci. Według [dokumentacji CLI](https://github.com/vercel-labs/skills#telemetry) ustawienie `DISABLE_TELEMETRY=1` wyłącza telemetrię i zapytania do usługi kontroli bezpieczeństwa.

### Polecenie dla agenta do przeglądu zmian

> Przejrzyj diff ekranu produktów. Wskaż sekwencyjne zapytania, które mogą działać równolegle, zbyt szerokie granice „use client” oraz subskrypcje całego store’a. Dla każdej uwagi podaj plik, scenariusz użytkownika, proponowaną zmianę i test lub pomiar. Rozdziel potwierdzone błędy od hipotez. Nie zmieniaj kodu podczas przeglądu.
