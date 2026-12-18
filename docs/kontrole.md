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
| `check` | Kolejno lint, types, a11y, arch, dead. Domyślne CI | Co najmniej jedno narzędzie zgłasza błąd |
| `strict` | Jak check oraz deps. Limit ostrzeżeń ESLint i Oxlint wynosi zero | Również przy ostrzeżeniu lub problemie z zależnością |
| `review` | Tylko lint, a11y i deps | Przy błędzie narzędzia lub zgłoszeniu deps |
| `lint` | ESLint z regułami TS, React, Query oraz warunkowo Next | Przy błędzie, ostrzeżenia pozostają widoczne |
| `types` | `tsc --project quality/tsconfig.json` bez emisji kodu | Przy błędzie typu lub konfiguracji |
| `a11y` | Oxlint z wybranymi regułami jsx-a11y | Przy błędzie dostępności w JSX |
| `arch` | Dependency Cruiser rozwiązuje importy, w tym aliasy TS | Przy cyklu lub naruszeniu kierunku zależności |
| `dead` | Knip szuka plików, eksportów i typów bez konsumentów | Przy zgłoszeniu w tych trzech kategoriach |
| `deps` | Knip sprawdza pakiety i ich użycie | Przy zgłoszeniu, również dla brakujących deklaracji zależności |

Runner kończy wszystkie zaplanowane kontrole i podaje nazwy tych, które się nie powiodły. Nie instaluje pakietów i nie poprawia plików automatycznie. Osobne `node quality/test.mjs` uruchamia testy polityki na tymczasowych przykładach. Dotyczą samych reguł, a zachowanie produktu sprawdzają testy aplikacji.

## 1. ESLint i TypeScript

Plik `quality/eslint.config.mjs` zawiera również lokalne reguły. Możesz otworzyć go bez szukania oddzielnej paczki z pluginem. Uruchomienie wymaga zależności z `quality/package-lock.json`. Opcjonalny główny `eslint.config.mjs` jedynie eksportuje tę konfigurację dla edytora. Gdy projekt ma już ESLint, zachowaj dotychczasowe kontrole i uruchamiaj ten zestaw oddzielnie. Nie łącz w ciemno presetów z różnymi wersjami tych samych pluginów.

| Kontrola | Błąd w podstawowym CI | Ostrzeżenie lub przegląd |
|---|---|---|
| Efekty | Rozpoznane importy i użycia trzech hooków poza integracjami, przekazywanie surowych efektów, brak `@sync` w adapterze, zależności hooków | Sens synchronizacji, ponowne montowanie, poprawność cleanupu |
| React | Hooki w warunkach, wykrywane mutacje i zapisy podczas renderu, zagnieżdżone komponenty, indeksy i brakujące klucze w typowych listach | Koszt renderu, wielkość subskrypcji, stabilność kontekstu |
| Typy | Jawne `any`, wybrane niebezpieczne operacje na `any`, `!`, `as unknown as`, niewłaściwe Promise, niepełny switch po unii | Granice API, walidacja czasu wykonania, zgodność kontraktu |
| TanStack Query | Zależności queryFn pominięte w kluczu, niestabilny klient, rozpakowanie reszty obiektu zapytania i inne reguły zalecane | Tenant pobierany z kontekstu, cache po wylogowaniu, unieważnienie i rollback |
| Higiena | Wyłączanie ESLint/Oxlint i typowe dyrektywy TS tłumiące błędy. Bezpośrednie przypisanie do parametrów i ich właściwości | Obejścia przez aliasy, generatory, abstrakcje i zmiany w samych narzędziach |
| JSX | Użycie `dangerouslySetInnerHTML`, typowe problemy z interakcjami, rolami i tekstami alternatywnymi | Semantyka komponentów bibliotecznych, dostępność klawiaturą i kontrast |
| Next.js | Presety recommended i core-web-vitals aktywne, gdy `next` jest bezpośrednią zależnością aplikacji | `use client` w pliku page lub layout, rozmiar klienta i równoległość zapytań |

W TS działa `recommendedTypeChecked` z `projectService`. Linter używa najbliższego właściwego tsconfig. Kontrola `types` osobno rozszerza główny tsconfig o ścisłe opcje i własne include/exclude. Sprawdź, czy bazowy projekt nie wyłącza jawnie składowych strict, np. `strictNullChecks`, oraz czy widzi deklaracje globalne. W aplikacji Vite z samymi references wskaż w `quality/tsconfig.json` plik aplikacji, zwykle `../tsconfig.app.json`. Pliki JS mają reguły składniowe React i ESLint. Sprawdzanie typów JS zależy od allowJs/checkJs w aplikacji.

**Próg przeglądu.** Od szóstego `useState`, trzeciego literalnego booleanu w `useState`, dziewiątego atrybutu bezpośrednio na komponencie JSX, ponad 200 linii funkcji lub 400 linii pliku, złożoności ponad 10 albo głębokości bloków ponad 3 pojawia się ostrzeżenie. Licznik linii pomija komentarze i puste wiersze. Spread liczy się jako jeden atrybut. Reguła store szuka formy `useNazwaStore()`. Kod może poprawnie reprezentować kilka niezależnych stanów.

**Konwencja komentarzy.** Umieść komentarz bezpośrednio nad linią wywołania. Podaj co najmniej 12 znaków treści po znaczniku. Komentarz musi przetrwać formatowanie. `@sync` jest wymagany, a brak `@perf` generuje ostrzeżenie. Inne reguły dalej działają.

```tsx
// src/integrations/useDocumentTitle.ts
import { useEffect } from 'react'

export function useDocumentTitle(title: string) {
  // @sync Tytuł karty. Przywróć poprzedni tytuł po odmontowaniu.
  useEffect(() => {
    const previous = document.title
    document.title = title
    return () => { document.title = previous }
  }, [title])
}
```

```tsx
// @perf Biblioteka tabeli resetuje zaznaczenie po zmianie referencji kolumn.
const columns = useMemo(() => buildColumns(locale), [locale])
```

Przykład tytułu zakłada jednego właściciela. W projekcie Next z mechanizmem metadata użyj go do zarządzania tytułem. Przykład memoizacji ma sens tylko przy rzeczywistym kontrakcie biblioteki.

### Diagnostyka

```sh
node quality/node_modules/eslint/bin/eslint.js --config quality/eslint.config.mjs --print-config src/main.tsx
node quality/node_modules/eslint/bin/eslint.js --config quality/eslint.config.mjs src/features/Catalog.tsx
```

Podstaw rzeczywistą ścieżkę pliku. Zdiagnozuj regułę, popraw kod i dodaj reprodukcję. Jeżeli zasada jest błędna, zmień ją centralnie, dodaj test pozytywny i negatywny w `quality/test.mjs` i uzasadnij zmianę w PR. Szczególnej uwagi wymagają mutowalne szkice Immer, generowane typy, testy negatywne TypeScript i kontrolowana sanitacja HTML. Obecna polityka jest celowo rygorystyczna również w testach umieszczonych w src.

## 2. Granice architektury

| Katalog | Odpowiedzialność | Zakazane importy sprawdzane przez Dependency Cruiser |
|---|---|---|
| `src/app`, `src/pages` | Kompozycja routingu | Cykle |
| `src/features` | Ekrany i funkcje biznesowe | app, pages |
| `src/components`, `src/hooks` | Wspólne UI i hooki | features, app, pages |
| `src/queries`, `src/stores`, `src/integrations` | Dostęp do danych i adaptery | components, hooks, features, app, pages |
| `src/domain` | Czyste reguły, modele i wyliczenia | Pozostałe warstwy src, bezpośrednie zależności od wykrytych pakietów React, Next, Zustand i React Query |

Cykle sprawdzane są w całym src, także przy importach typów. Reguły odwołują się do rozwiązanych ścieżek. Włączono także wykrywanie nierozwiązanych lokalnych importów względnych i `@/` z wyjątkami dla wybranych zasobów. Przy innych aliasach uzupełnij `quality/dependency-cruiser.cjs` i tsconfig. Nieznana nazwa katalogu może ominąć regułę kierunku. W domenie nadal trzeba przejrzeć pośrednie zależności, I/O i dostęp do globalnych API.

Aby dostać graf importów do przeglądu, uruchom poniższe polecenie. Do renderowania pliku DOT można użyć lokalnego Graphviz.

```sh
node quality/node_modules/dependency-cruiser/bin/dependency-cruise.mjs --config quality/dependency-cruiser.cjs --output-type dot src > imports.dot
dot -Tsvg imports.dot -o imports.svg
```

## 3. Knip i wdrożenie w istniejącej aplikacji

1. Ustal faktyczne punkty wejścia w `quality/knip.json`. Pakiet wskazuje index/main i testy w src. Knip może także rozpoznawać projekt przez własne pluginy. Zweryfikuj routing, pliki generowane, zadania w tle, Storybook i publiczne API bibliotek.
2. Uruchom `node quality/node_modules/knip/bin/knip.js --config quality/knip.json` bez ukrywania podpowiedzi konfiguracyjnych. Ustal, czy wskazany plik ładuje router lub generator. Usuń martwy kod dopiero po potwierdzeniu.
3. Uruchom `check` na niezmienionym kodzie i zapisz wynik. Skrypt nie ma wbudowanej tolerancji dla dawnych błędów. W istniejącym repozytorium najpierw uruchom workflow informacyjnie, dopracuj ścieżki, popraw dług i dopiero potem ustaw wymagany status. Tryb `strict` jest właściwy po usunięciu ostrzeżeń i weryfikacji zależności.
4. Dołącz workflow do istniejących kontroli. W GitHub skonfiguruj wymagane przejście zadania `quality` przed scaleniem. Obejmij przeglądem właścicieli zmiany w `quality/`, głównym ESLint, instrukcjach i workflow. Sam YAML nie zabezpiecza gałęzi przed scaleniem ani edycją reguł.
5. Przy aktualizacji narzędzi zaktualizuj ich osobny lockfile. Uruchom testy reguł, cały zestaw i testy aplikacji. Przykładowy workflow wykonuje skrypt `test:ci` tylko wtedy, gdy jest zdefiniowany. Dodaj obowiązkowy build, testy integracyjne i E2E odpowiednie dla projektu.

## 4. Co wymaga człowieka lub testu zachowania

Analiza składniowa rozpoznaje typowe importy, aliasy, namespace, destrukturyzację i reeksporty. Nie śledzi każdego przepływu symboli między modułami. Może też pomylić lokalną funkcję o nazwie hooka React z hookiem. Komentarz przy efekcie nie dowodzi poprawności sprzątania. Reguły nie ustalą samodzielnie kompletności logiki uprawnień, intencji zapisu, dopuszczalnych stanów biznesowych, optymalnej kolejności requestów ani jakości abstrakcji. Sprawdź [scenariusze](wzorce.md) i [testy interakcji](narzedzia.md).

[ESLint](https://eslint.org/docs/latest/use/configure/configuration-files) · [typescript-eslint](https://typescript-eslint.io/getting-started/typed-linting/) · [React Hooks](https://react.dev/reference/eslint-plugin-react-hooks) · [ESLint React](https://www.eslint-react.xyz/) · [TanStack Query](https://tanstack.com/query/latest/docs/eslint/eslint-plugin-query) · [Oxlint](https://oxc.rs/docs/guide/usage/linter/config) · [Knip](https://knip.dev/reference/configuration) · [Dependency Cruiser](https://github.com/sverweij/dependency-cruiser/blob/main/doc/rules-reference.md)
