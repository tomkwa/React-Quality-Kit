# Co zatrzymuje zmianę

Reguły dotyczą **jednej aplikacji z kodem w `src/`**, katalogiem `src/integrations/`, plikami `package.json` i `tsconfig.json` w jej katalogu głównym. Wszystkie polecenia w tym przewodniku uruchamiaj z tego katalogu. Zależności aplikacji powinny już być zainstalowane. Do narzędzi użyj Node 24 i npm.

```sh
npm ci --prefix quality --include=dev --ignore-scripts
node quality/test.mjs
node quality/run.mjs check
```

Instalacja w podkatalogu zachowuje przypięte wersje i oddziela ESLint 10 od wersji aplikacji. Jeśli konfiguracja npm ustawia pomijanie opcjonalnych zależności, włącz je przez `--include=optional`. Oxlint i Knip korzystają z pakietów platformowych. Nie instaluj katalogu `quality/` jako pakietu workspace.

## Tryby uruchomienia

| Argument dla `node quality/run.mjs` | Co robi | Kiedy zwraca błąd |
|---|---|---|
| `check` | Kolejno lint, types, a11y, arch, dead oraz contract, gdy jest `contract/openapi.json`. Domyślne CI | Co najmniej jedno narzędzie zgłasza błąd |
| `strict` | Jak check oraz deps. Limit ostrzeżeń ESLint i Oxlint wynosi zero | Również przy ostrzeżeniu lub problemie z zależnością |
| `review` | Tylko lint, a11y i deps | Przy błędzie narzędzia lub zgłoszeniu deps |
| `lint` | ESLint z regułami TS, React, Query oraz warunkowo Next | Przy błędzie, ostrzeżenia pozostają widoczne |
| `types` | `tsc --project quality/tsconfig.json` bez emisji kodu | Przy błędzie typu lub konfiguracji |
| `a11y` | Oxlint z wybranymi regułami jsx-a11y | Przy błędzie dostępności w JSX |
| `arch` | Dependency Cruiser rozwiązuje importy, w tym aliasy TS | Przy cyklu lub naruszeniu kierunku zależności |
| `dead` | Knip szuka plików, eksportów i typów bez konsumentów | Przy zgłoszeniu na stronach, czyli w `src/features/` i `src/routes/`. Nieużywane części wspólne tylko wypisuje, żeby dało się usunąć stronę bez ruszania komponentów |
| `deps` | Knip sprawdza pakiety i ich użycie | Przy zgłoszeniu, również dla brakujących deklaracji zależności |
| `contract` | `quality/contract.mjs` czyta `contract/openapi.json` | Gdy zapis nie wymaga `Idempotency-Key`, zmiana dokumentu nie wymaga `If-Match` albo wyjątek `x-writes-nothing` nie ma powodu |

Runner kończy wszystkie zaplanowane kontrole i podaje nazwy tych, które się nie powiodły. Nie instaluje pakietów i nie poprawia plików automatycznie. Osobne `node quality/test.mjs` uruchamia testy polityki na tymczasowych przykładach. Dotyczą samych reguł, a zachowanie produktu sprawdzają testy aplikacji.

## 1. ESLint i TypeScript

Plik `quality/eslint.config.mjs` zawiera również lokalne reguły. Możesz otworzyć go bez szukania oddzielnej paczki z pluginem. Uruchomienie wymaga zależności z `quality/package-lock.json`. Opcjonalny główny `eslint.config.mjs` jedynie eksportuje tę konfigurację dla edytora. Gdy projekt ma już ESLint, zachowaj dotychczasowe kontrole i uruchamiaj ten zestaw oddzielnie. Nie łącz w ciemno presetów z różnymi wersjami tych samych pluginów.

| Kontrola | Błąd w podstawowym CI | Ostrzeżenie lub przegląd |
|---|---|---|
| Efekty | Rozpoznane importy i użycia trzech hooków poza integracjami, przekazywanie surowych efektów, efekt pod aliasem lub jako wartość w adapterze, hooki Reacta pod zmienioną nazwą, zależności hooków | Sens synchronizacji, ponowne montowanie, poprawność cleanupu |
| React | Hooki w warunkach, wykrywane mutacje i zapisy podczas renderu, zagnieżdżone komponenty, indeksy i brakujące klucze w typowych listach | Koszt renderu, wielkość subskrypcji, stabilność kontekstu |
| Typy | Jawne `any`, wybrane niebezpieczne operacje na `any`, `!`, zawężające rzutowania `as`, w tym `as never` i `as unknown as`, niewłaściwe Promise, niepełny switch po unii | Granice API, walidacja czasu wykonania, zgodność kontraktu |
| TanStack Query | Zależności queryFn pominięte w kluczu, niestabilny klient, rozpakowanie reszty obiektu zapytania i inne reguły zalecane | Tenant pobierany z kontekstu, cache po wylogowaniu, unieważnienie i rollback |
| Higiena | Każdy komentarz w `src/`, w tym dyrektywy ESLint, Oxlint i TypeScript oraz znaczniki JSDoc. Bezpośrednie przypisanie do parametrów i ich właściwości | Obejścia przez aliasy, generatory, abstrakcje i zmiany w samych narzędziach |
| JSX | Użycie `dangerouslySetInnerHTML`, typowe problemy z interakcjami, rolami i tekstami alternatywnymi | Semantyka komponentów bibliotecznych, dostępność klawiaturą i kontrast |
| Next.js | Presety recommended i core-web-vitals aktywne, gdy `next` jest bezpośrednią zależnością aplikacji | `use client` w pliku page lub layout, rozmiar klienta i równoległość zapytań |

W TS działa `recommendedTypeChecked` z `projectService`. Linter używa najbliższego właściwego tsconfig. Kontrola `types` osobno rozszerza główny tsconfig o ścisłe opcje i własne include/exclude. Sprawdź, czy bazowy projekt nie wyłącza jawnie składowych strict, np. `strictNullChecks`, oraz czy widzi deklaracje globalne. Kontrola wymusza `noCheck: false`, więc wyłączenie sprawdzania w konfiguracji aplikacji jej nie osłabia. Gdy w katalogu aplikacji jest `tsconfig.app.json`, jak w szablonie Vite z references, kontrole `types` i `arch` same korzystają z niego przez `quality/tsconfig.vite.json`. Wymuszone opcje są w `quality/tsconfig.strict.json` i mają pierwszeństwo przed konfiguracją aplikacji. Pliki JS mają reguły składniowe React i ESLint. Sprawdzanie typów JS zależy od allowJs/checkJs w aplikacji.

**Próg przeglądu.** Od szóstego `useState`, trzeciego literalnego booleanu w `useState`, dziewiątego atrybutu bezpośrednio na komponencie JSX, ponad 200 linii funkcji lub 400 linii pliku, złożoności ponad 10 albo głębokości bloków ponad 3 pojawia się ostrzeżenie. Licznik linii pomija komentarze i puste wiersze. Spread liczy się jako jeden atrybut. Reguła store szuka formy `useNazwaStore()`. Kod może poprawnie reprezentować kilka niezależnych stanów.

**Jeden klient API.** Gdy w aplikacji jest `src/queries/api.ts`, `project/one-client` zatrzymuje zapytania klienta `api` poza `src/queries/`, przekazywanie tego klienta pod inną nazwą i `sendBeacon`. Dependency Cruiser pozwala importować `openapi-fetch` tylko w `src/queries/api.ts`, więc drugi klient nie powstanie gdzie indziej. `no-restricted-globals` zatrzymuje `localStorage`, `sessionStorage` i `indexedDB` poza `src/integrations/`, `fetch` poza `src/integrations/fetchInTime.ts`, a `XMLHttpRequest` wszędzie. Importu z `mock/` i `e2e/` do `src/` też pilnuje Dependency Cruiser. Reguły nie znają innych bibliotek sieciowych i nie śledzą `window` ani klienta przypisanych po drodze do innej zmiennej. To zostaje do przeglądu.

**Języki.** Gdy w aplikacji jest `src/domain/language.ts`, `project/texts-in-languages` zatrzymuje tekst dla ludzi poza plikami `*.texts.ts`, testami i samą tabelą języków: między znacznikami, w opisach takich jak `aria-label` i `title` oraz zdania i słowa z polskimi znakami gdziekolwiek w kodzie. Formatowanie przez `Intl` i `toLocaleString` jest dozwolone tylko w `src/domain/`. Tak samo liczby i dni robione ręcznie: `toFixed`, zamiana przecinka na kropkę, `Math.round(x * 100) / 100`, `split('-').map(Number)` i `toISOString().slice(0, 10)`. Reguła nie zauważy `Number(tekst)` ani mnożenia ceny przez ilość wprost. Brak tekstu w którymś języku to błąd typów. Reguła nie zna sensu: nie zauważy złego tłumaczenia ani pojedynczego słowa bez polskich znaków trzymanego w zmiennej.

**Jeden wygląd.** Gdy `src/index.css` ma kolor `--color-good`, czyli aplikacja nazywa kolory znaczeniem, `project/look-in-the-kit` zatrzymuje poza `src/components/ui/`, testami i plikami `*.texts.ts` przycisk, pole, listę rozwijaną, etykietę i `<dialog>` pisane ręcznie oraz kolor wpisany wprost: klasę z palety (`text-green-800`), a w `style` i w rysunku SVG także numer i nazwę (`#16a34a`, `red`). Kolor jako dana, np. nazwa koloru towaru albo `color="good"` własnego komponentu, przechodzi. Dependency Cruiser pilnuje wtedy, że bibliotekę okienek i przycisków zna tylko `src/components/ui/`, a listę wirtualną tylko `src/integrations/`. Aplikacja, która tylko dodała te kontrole, zachowuje swój wygląd. Reguła nie zobaczy przycisku udawanego przez `<div role="button">`, koloru przekazanego przez zmienną ani złożonego w trakcie działania. To sprawdza się w przeglądzie.

**Nazwy serwera.** Typy z `src/queries/*.gen.ts` i TanStack Query zna tylko `src/queries/` (Query także `src/main.tsx` i `src/routes/__root.tsx`, gdy aplikacja ma `src/queries/api.ts`). Kontrola nie wie, czy pole oddane ekranowi ma nazwę serwera. Gdy serwer ją zmieni, przetłumacz ją w zapytaniu. Zgodność limitów ekranu i serwera sprawdza test, np. w `mock/handlers/orders.test.ts`.

**Bez komentarzy.** Reguła `project/no-comments` zgłasza każdy komentarz w `src/`. Komentarz przestaje być prawdziwy po zmianie kodu, a agent poprawiający kod rzadko go aktualizuje. Intencję zapisz w nazwach, typach i testach, a uzasadnienie w opisie PR. Jedyny wyjątek to `/// <reference ... />` w pliku `.d.ts`. Przy okazji znikają obejścia oparte na komentarzach, czyli dyrektywy wyłączające lint, `@ts-expect-error` i znacznik `@public` ukrywający eksport przed Knip. Pliki generowane z komentarzami dodaj centralnie do `globalIgnores`.

**Hooki wprost.** Każdy hook Reacta wywołuje się wprost pod własną nazwą, np. `useMemo(...)` albo `React.useMemo(...)`, a surowy efekt tylko w `src/integrations/`. Alias, inna nazwa namespace niż `React`, destrukturyzacja, reeksport i przekazanie hooka jako wartości są błędem, bo reguły hooków rozpoznają hook po nazwie. Z tego samego powodu dynamiczny `import()` i `require` wymagają stałej ścieżki albo szablonu z prefiksem ścieżki, np. `` import(`./locales/${lang}.ts`) ``.

```tsx
import { useEffect } from 'react'

export function useDocumentTitle(title: string) {
  useEffect(() => {
    const previous = document.title
    document.title = title
    return () => { document.title = previous }
  }, [title])
}
```

Przykład z `src/integrations/useDocumentTitle.ts` zakłada jednego właściciela tytułu. W projekcie Next z mechanizmem metadata użyj go do zarządzania tytułem.

**Memoizacja.** Błędem jest `useMemo` lub `useCallback` z pustą listą zależności bez odwołań do zakresu komponentu. Pozostałą ręczną memoizację uzasadnij w opisie PR pomiarem albo kontraktem tożsamości referencji.

**Rzutowania.** `@typescript-eslint/no-unsafe-type-assertion` zgłasza każde `as`, które zawęża typ, także `as never`, rzutowanie wyniku `response.json()` i elementu DOM. Zastąp je walidacją, funkcją sprawdzającą typ albo `instanceof`. `as const` pozostaje dozwolone.

### Diagnostyka

```sh
node quality/node_modules/eslint/bin/eslint.js --config quality/eslint.config.mjs --print-config src/main.tsx
node quality/node_modules/eslint/bin/eslint.js --config quality/eslint.config.mjs src/features/OrderNote.tsx
```

Podstaw rzeczywistą ścieżkę pliku. Zdiagnozuj regułę, popraw kod i dodaj reprodukcję. Jeżeli zasada jest błędna, zmień ją centralnie, dodaj test pozytywny i negatywny w `quality/test.mjs` i uzasadnij zmianę w PR. Szczególnej uwagi wymagają mutowalne szkice Immer, generowane typy, testy negatywne TypeScript i kontrolowana sanitacja HTML. Obecna polityka jest celowo rygorystyczna również w testach umieszczonych w src.

## 2. Granice architektury

| Katalog | Odpowiedzialność | Zakazane importy sprawdzane przez Dependency Cruiser |
|---|---|---|
| `src/app`, `src/pages`, `src/routes` | Kompozycja routingu | Cykle |
| `src/features` | Ekrany i funkcje biznesowe | app, pages, routes |
| `src/components`, `src/hooks` | Wspólne UI i hooki | features, app, pages, routes |
| `src/queries`, `src/stores` | Dostęp do danych | components, hooks, features, app, pages, routes |
| `src/integrations` | Adaptery | queries, stores, components, hooks, features, app, pages, routes |
| `src/domain` | Czyste reguły, modele i wyliczenia | Pozostałe warstwy src, bezpośrednie zależności od wykrytych pakietów React, Next, Zustand i React Query |

Cykle sprawdzane są w całym src, także przy importach typów. Reguły odwołują się do rozwiązanych ścieżek. Włączono także wykrywanie nierozwiązanych lokalnych importów względnych i `@/` z wyjątkami dla wybranych zasobów. Przy innych aliasach uzupełnij `quality/dependency-cruiser.cjs` i tsconfig. Nieznana nazwa katalogu może ominąć regułę kierunku. W domenie nadal trzeba przejrzeć pośrednie zależności, I/O i dostęp do globalnych API.

Aby dostać graf importów do przeglądu, uruchom poniższe polecenie. Do renderowania pliku DOT można użyć lokalnego Graphviz.

```sh
node quality/node_modules/dependency-cruiser/bin/dependency-cruise.mjs --config quality/dependency-cruiser.cjs --output-type dot src > imports.dot
dot -Tsvg imports.dot -o imports.svg
```

**Strony na dole.** Gdy w aplikacji jest `src/routes/__root.tsx`, `project/pages-stay-below` zatrzymuje w części wspólnej adres strony. W `to`, `from`, `href` i `getRouteApi` nie przejdzie żaden adres wpisany na stałe, także `/`, wartość domyślna i zapasowa. Poza tymi miejscami reguła porównuje tekst ze spisem stron z `src/routeTree.gen.ts`, więc `/orders` w zmiennej, w sklejonym adresie albo w porównaniu też zatrzyma, a `/kg`, `/pdf` i ścieżkę do ikony przepuści. W `src/queries/` adresy serwera są dozwolone, nawet gdy brzmią jak strona. `pages-know-no-pages` i `routes-know-no-routes` zatrzymują import jednej strony z drugiej. Strona wpisuje się do menu sama, w `staticData` swojej trasy. Reguła nie zobaczy adresu złożonego dopiero w trakcie działania. `run.mjs` przed kontrolami odświeża spis stron, więc po dodaniu albo usunięciu strony nie trzeba niczego budować.

## 3. Knip i wdrożenie w istniejącej aplikacji

1. Ustal faktyczne punkty wejścia w `quality/knip.json`. Pakiet wskazuje index/main i testy w src. Knip może także rozpoznawać projekt przez własne pluginy. Zweryfikuj routing, pliki generowane, zadania w tle, Storybook i publiczne API bibliotek.
2. Uruchom `node quality/node_modules/knip/bin/knip.js --config quality/knip.json` bez ukrywania podpowiedzi konfiguracyjnych. Ustal, czy wskazany plik ładuje router lub generator. Usuń martwy kod dopiero po potwierdzeniu.
3. Uruchom `check` na niezmienionym kodzie i zapisz wynik. Skrypt nie ma wbudowanej tolerancji dla dawnych błędów. W istniejącym repozytorium najpierw uruchom workflow informacyjnie, dopracuj ścieżki, popraw dług i dopiero potem ustaw wymagany status. Tryb `strict` jest właściwy po usunięciu ostrzeżeń i weryfikacji zależności.
4. Dołącz workflow do istniejących kontroli. W GitHub skonfiguruj wymagane przejście zadania `quality` przed scaleniem. Obejmij przeglądem właścicieli zmiany w `quality/`, głównym ESLint, instrukcjach i workflow. Sam YAML nie zabezpiecza gałęzi przed scaleniem ani edycją reguł.
5. Przy aktualizacji narzędzi zaktualizuj ich osobny lockfile. Uruchom testy reguł, cały zestaw i testy aplikacji. Przykładowy workflow wykonuje skrypt `test:ci` tylko wtedy, gdy jest zdefiniowany. Dodaj obowiązkowy build, testy integracyjne i E2E odpowiednie dla projektu.

## 4. Co wymaga człowieka lub testu zachowania

Analiza składniowa rozpoznaje typowe importy, aliasy, namespace, destrukturyzację i reeksporty. Nie śledzi każdego przepływu symboli między modułami. Nie zatrzyma też adaptera, który przyjmuje dowolną funkcję i wywołuje ją w efekcie. Zmiany w `src/integrations/` i `quality/` obejmij przeglądem właścicieli. Może też pomylić lokalną funkcję o nazwie hooka React z hookiem. Reguły nie ustalą samodzielnie kompletności logiki uprawnień, intencji zapisu, dopuszczalnych stanów biznesowych, optymalnej kolejności requestów ani jakości abstrakcji. Sprawdź listę prób w [AGENTS.md](../AGENTS.md) oraz [testy interakcji](narzedzia.md).

[ESLint](https://eslint.org/docs/latest/use/configure/configuration-files) · [typescript-eslint](https://typescript-eslint.io/getting-started/typed-linting/) · [React Hooks](https://react.dev/reference/eslint-plugin-react-hooks) · [ESLint React](https://www.eslint-react.xyz/) · [TanStack Query](https://tanstack.com/query/latest/docs/eslint/eslint-plugin-query) · [Oxlint](https://oxc.rs/docs/guide/usage/linter/config) · [Knip](https://knip.dev/reference/configuration) · [Dependency Cruiser](https://github.com/sverweij/dependency-cruiser/blob/main/doc/rules-reference.md)
