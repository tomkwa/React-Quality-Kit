# React Agent Harness

Szablon aplikacji React dla agentów piszących kod: Vite, TanStack Router i Query, TypeScript, typy z opisu API, atrapa API i scenariusze w przeglądarce na desktopie i iPadzie. Reguły jakości w `quality/` mają własne zależności i można je też dodać do istniejącej aplikacji (punkt 2).

**Założenia** — jedna aplikacja, kod pod `src/`, Node 24, npm. Reguły dla Next.js uruchamiają się przy wykryciu zależności `next`, ale szablon go nie używa.

## 1. Uruchom szablon

<!-- setallup -->
Najprościej: otwórz kopię szablonu w Claude Code, Codex albo Antigravity i napisz `/setallup Nazwa aplikacji` (w Codex `$setallup Nazwa aplikacji`). Skill instaluje wszystkie pakiety i przeglądarki, nadaje aplikacji nazwę, blokuje wypychanie z tej kopii do szablonu (repozytorium, w którym kopia tylko leży, zostawia bez zmian), uruchamia kontrole, testy logiki i krótki test w przeglądarce, a na końcu usuwa sam siebie. Polecenia niżej tylko instalują i uruchamiają szablon. Bez skilla nazwę zmień w `package.json`, `package-lock.json`, `index.html` i nagłówku tego pliku, ustaw `origin` na własne repozytorium, a potem uruchom kontrole z tabeli.

<!-- /setallup -->
```sh
npm ci
npm ci --prefix quality --include=dev --ignore-scripts
npx playwright install chromium webkit
npm run dev
```

Na Linuksie dodaj do instalacji przeglądarek `--with-deps`, bo potrzebują też bibliotek systemowych.

Ekran wyceny i zakupu działa pod `http://localhost:5173` na atrapie API. Po zakupie prowadzi do zamówienia z notatką, czyli przykładu zmiany dokumentu. W menu jest też lista tysiąca zamówień, czyli przykład ekranu, który wczytuje dane na zapas, i wybór języka: polski albo angielski. Z prawdziwym API uruchom `API_URL=http://127.0.0.1:3000 npm run dev`. Przykład pasuje do zamówień z szablonu [fastify-agent-harness](https://github.com/tomkwa/fastify-agent-harness), poza listą, historią i anulowaniem zamówienia, które zna na razie tylko atrapa. Na fizycznym iPadzie otwórz aplikację przez HTTPS, bo zwykłe `http://` z adresem w sieci lokalnej blokuje `crypto.randomUUID()`.

| Polecenie | Co sprawdza lub robi |
|---|---|
| `npm run check` | Zgodność typów z `contract/openapi.json`, lint, typy, dostępność, warstwy, martwy kod, nagłówki zapisów w opisie API |
| `npm test` | Czysta logika i zgodność atrapy z opisem API |
| `npm run test:browser` | Scenariusze i próby zepsucia na desktopie (Chromium) i iPadzie (WebKit), z nagraniem w `reports/browser/` |
| `npm run accept` | Odbiór: buduje bieżący commit i przechodzi po gotowej aplikacji scenariusze z `tmp/accept/`, z podpisanym nagraniem w `reports/accept/` |
| `npm run policy:test` | Czy same reguły łapią to, co obiecują |
| `npm run api:types` | Typy na nowo po zmianie opisu API |
| `npm run test:ci` | Zgodność typów API, `npm test` i `test:browser` na zbudowanej aplikacji, razem z instalacją przeglądarek. Nie zastępuje `check` ani `policy:test` |

### Nowa funkcja

Agent dostaje w [AGENTS.md](AGENTS.md) krótkie zasady i listę prób zepsucia własnego ekranu: zgubiona odpowiedź, podwójne kliknięcie, cudza zmiana, wolna sieć, bzdury w adresie i podobne. Najpierw buduje ekran, potem próbuje go zepsuć w przeglądarce i poprawia przyczyny. Trzy przykłady pokazują styl, a nie obowiązkowy formularz: `src/features/OrderCard/` to karta dokumentu z zakładkami, notatką do zmiany i anulowaniem, `src/features/Checkout.tsx` tworzy nowy, a `src/features/Orders.tsx` to długa lista z filtrem. Aplikacja ma działać szybko jak program na komputerze, a jak to osiągnąć, opisuje [docs/architektura.md](docs/architektura.md). Ich scenariusze są w `e2e/`.

Makieta to brudnopis ze zmyślonymi danymi w `tmp/`. Do niczego nie jest podłączona i znika po odbiorze funkcji.

### Odbiór

Autor nie odbiera własnej pracy. Gotowy commit dostaje inny agent, najlepiej innego modelu, razem z opisem funkcji i makietą, ale bez raportu autora. Przechodzi po zbudowanej aplikacji jak użytkownik: główną drogę, najgroźniejsze awarie i sąsiednie ekrany. Do PR trafia tabela „co zrobiłem, co zobaczyłem, czego nie sprawdziłem”, werdykt „przyjęte” albo „do poprawy” i krótkie nagranie. Zmiana kodu po odbiorze oznacza nowy odbiór. O scaleniu decyduje właściciel. Kroki są w [docs/odbior.md](docs/odbior.md). Nagranie pokazuje treść ekranu, więc używaj tylko zmyślonych danych.

## 2. Dodaj do swojej aplikacji

Załóżmy, że obok rozpakowanego pakietu jest repozytorium `../moja-aplikacja`. Wskaż rzeczywistą ścieżkę. Uruchom pierwsze polecenie, żeby zobaczyć listę plików. Drugie dodaje je do aplikacji.

```sh
node setup.mjs ../moja-aplikacja --ci
node setup.mjs ../moja-aplikacja --ci --apply
```

- Bez `--apply` instalator tylko pokazuje plan. Nie wywołuje npm i nie wysyła plików.
- Przenosi `quality/`, przewodniki i instrukcje. Pomija przykładową aplikację, główny manifest, lockfile i tsconfig.
- Jeżeli istnieją już inne instrukcje, zapisze obok `AGENTS.react.md`. Scal ich treść z dotychczasowym `AGENTS.md`. Nazwa pomocnicza sama nie aktywuje reguł. W przypadku innej kolizji instalator przerwie kopiowanie przed zapisem.
- `--ci` dodaje workflow GitHub Actions dla projektu npm z głównym `package-lock.json`. Pomiń tę opcję dla pnpm, Yarn, innego CI lub gdy najpierw chcesz ocenić istniejący dług. Wtedy zaadaptuj etap instalacji aplikacji z workflow. Pozostaw npm dla wydzielonych narzędzi.
- `--editor` dodaje główny plik eksportujący konfigurację, jeśli nie ma już płaskiej konfiguracji ESLint. Stosuj w nowym projekcie z edytorem korzystającym z ESLint 10. W istniejącym projekcie można zachować własny ESLint i uruchamiać kontrole niezależnie.
- W projekcie z wieloma aplikacjami wskaż katalog jednej aplikacji. Dla workflow w monorepo ustaw working-directory, ścieżki cache i sposób instalacji zgodnie z repozytorium. Dopasuj nazwy katalogów warstw, aliasy, punkty wejścia Knip i właściwy tsconfig przed oznaczeniem kontroli jako obowiązkowej.

W aplikacji z zainstalowanymi zależnościami wykonaj te trzy kroki.

```sh
cd ../moja-aplikacja
npm ci --prefix quality --include=dev --ignore-scripts
node quality/test.mjs
node quality/run.mjs check
```

Dodaj `graphify-out/` do głównego `.gitignore` przed użyciem Graphify. Upewnij się też, że Git pomija `node_modules/`. Dołącz do repozytorium pliki konfiguracyjne, skrypty i oba pliki npm z `quality/`. Po instalacji można dodać do istniejącego pola scripts wygodne skróty.

```json
{
  "quality": "node quality/run.mjs check",
  "quality:strict": "node quality/run.mjs strict",
  "quality:test": "node quality/test.mjs"
}
```

## 3. Wybierz poziom egzekwowania

| Poziom | Przykłady |
|---|---|
| Błąd w `check` | Surowe efekty poza adapterami, efekt pod zmienioną nazwą lub przekazany jako wartość, każdy komentarz w `src/`, zawężające rzutowania `as`, złamanie reguł hooków, wybrane błędy typów i Promise, niestabilne klucze, błędy zapytań, naruszenie warstw, cykle, nieużywane pliki lub eksporty. W szablonie także zapytania do API poza `src/queries/`, `fetch` poza `src/integrations/fetchInTime.ts`, pamięć przeglądarki poza `src/integrations/`, `XMLHttpRequest` i `sendBeacon` gdziekolwiek oraz zapis w opisie API bez wymaganych nagłówków |
| Ostrzeżenie w `check`, błąd w `strict` | Szeroka subskrypcja magazynu, nadmiar stanu, rozmiar i złożoność komponentu. Dodatkowo strict kontroluje pakiety przez Knip |
| Weryfikacja w PR lub w testach | Poprawność synchronizacji, tożsamość organizacji i rekordu, obsługa konfliktów i anulowania, wydajność, dostępność z klawiatury, poprawność biznesowa |

Przykładowy workflow wykonuje `check`. Po opanowaniu ostrzeżeń można zastąpić ten argument przez `strict`. Skonfiguruj w repozytorium wymagany status przed scaleniem. Agent nie powinien móc samodzielnie obniżyć rygoru kontroli w tym samym PR co zmiana funkcjonalności.

## 4. Gdzie zajrzeć

| Plik | Przeznaczenie |
|---|---|
| [AGENTS.md](AGENTS.md) | Instrukcje dla agentów po angielsku i lista prób zepsucia własnego ekranu |
| [quality/eslint.config.mjs](quality/eslint.config.mjs) | Faktyczna konfiguracja z lokalnymi regułami |
| [docs/architektura.md](docs/architektura.md) | Jak ma działać aplikacja: wczytywanie na zapas, pamięć danych, listy, kod w kawałkach |
| [docs/kontrole.md](docs/kontrole.md) | Komendy, diagnostyka, kierunki importów, ograniczenia i wdrożenie |
| [docs/narzedzia.md](docs/narzedzia.md) | React Doctor, React Scan, Vitest, Testing Library, Playwright, axe i Vercel |
| [docs/graphify.md](docs/graphify.md) | Lokalny graf kodu, klastry i wyszukiwanie konsumentów |
| [quality/test.mjs](quality/test.mjs) | Testy pozytywne i negatywne polityki |
| [.github/workflows/react-quality.yml](.github/workflows/react-quality.yml) | Gotowy przykład automatyzacji dla GitHub Actions |

Narzędzia opcjonalne z przewodników nie są instalowane przez pakiet. Testy UI są przykładami do dopasowania do aplikacji. Uruchomienie lokalnego zestawu nie ustawia ochrony gałęzi na GitHubie.
