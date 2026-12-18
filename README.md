# React Quality Kit

Zestaw reguł dla agentów piszących React w TypeScripcie. Gotowy do wypróbowania na przykładowym katalogu produktów. W projekcie docelowym narzędzia mają osobny katalog, własne zależności i osobny lockfile. Instalator nie podmienia zależności aplikacji.

**Założenia** — jedna aplikacja, kod pod `src/`, React, TypeScript, Node 24, npm. Reguły dla Next.js uruchamiają się przy wykryciu zależności `next`. Korzystanie z TanStack Query, Zustand, Next lub Graphify jest opcjonalne. Wariant domyślny nie obejmuje rootowych `app/`, `pages/` ani pakietów leżących poza `src/`.

## 1. Sprawdź pakiet po rozpakowaniu

W katalogu z tym plikiem uruchom poniższe polecenia.

```sh
npm ci --include=dev
npm ci --prefix quality --include=dev --ignore-scripts
node quality/test.mjs
node quality/run.mjs strict
```

Oczekiwany wynik to 81 zaliczonych prób i `OK lint, types, a11y, arch, dead, deps`. Katalogi `src/` i `public/` są przykładowym wejściem dla kontroli statycznych. Pakiet nie wymaga serwera deweloperskiego. Testy reguł tworzą i usuwają własny katalog tymczasowy.

## 2. Dodaj do swojej aplikacji

Załóżmy, że obok rozpakowanego pakietu jest repozytorium `../moja-aplikacja`. Wskaż rzeczywistą ścieżkę. Uruchom pierwsze polecenie, żeby zobaczyć listę plików. Drugie dodaje je do aplikacji.

```sh
node setup.mjs ../moja-aplikacja --ci
node setup.mjs ../moja-aplikacja --ci --apply
```

- Bez `--apply` instalator tylko pokazuje plan. Nie wywołuje npm i nie wysyła plików.
- Przenosi `quality/`, przewodniki i instrukcje. Pomija demonstracyjne `src/`, `public/`, główny manifest, lockfile i tsconfig.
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
| Błąd w `check` | Surowe efekty poza adapterami, efekt pod zmienioną nazwą lub przekazany jako wartość, każdy komentarz w `src/`, zawężające rzutowania `as`, złamanie reguł hooków, wybrane błędy typów i Promise, niestabilne klucze, błędy zapytań, naruszenie warstw, cykle, nieużywane pliki lub eksporty |
| Ostrzeżenie w `check`, błąd w `strict` | Szeroka subskrypcja magazynu, nadmiar stanu, rozmiar i złożoność komponentu. Dodatkowo strict kontroluje pakiety przez Knip |
| Weryfikacja w PR lub w testach | Poprawność synchronizacji, tożsamość organizacji i rekordu, obsługa konfliktów i anulowania, wydajność, dostępność z klawiatury, poprawność biznesowa |

Przykładowy workflow wykonuje `check`. Po opanowaniu ostrzeżeń można zastąpić ten argument przez `strict`. Skonfiguruj w repozytorium wymagany status przed scaleniem. Agent nie powinien móc samodzielnie obniżyć rygoru kontroli w tym samym PR co zmiana funkcjonalności.

## 4. Gdzie zajrzeć

| Plik | Przeznaczenie |
|---|---|
| [AGENTS.md](AGENTS.md) | Zwięzłe instrukcje dla agentów po angielsku |
| [quality/eslint.config.mjs](quality/eslint.config.mjs) | Faktyczna konfiguracja z lokalnymi regułami |
| [docs/kontrole.md](docs/kontrole.md) | Komendy, diagnostyka, kierunki importów, ograniczenia i wdrożenie |
| [docs/wzorce.md](docs/wzorce.md) | Wzorce i antywzorce na przykładach PIM, pamięć podręczna, edycja i testy |
| [docs/narzedzia.md](docs/narzedzia.md) | React Doctor, React Scan, Vitest, Testing Library, Playwright, axe i Vercel |
| [docs/graphify.md](docs/graphify.md) | Lokalny graf kodu, klastry i wyszukiwanie konsumentów |
| [quality/test.mjs](quality/test.mjs) | Testy pozytywne i negatywne polityki |
| [.github/workflows/react-quality.yml](.github/workflows/react-quality.yml) | Gotowy przykład automatyzacji dla GitHub Actions |

Narzędzia opcjonalne z przewodników nie są instalowane przez pakiet. Testy UI są przykładami do dopasowania do aplikacji. Uruchomienie lokalnego zestawu nie ustawia ochrony gałęzi na GitHubie.
