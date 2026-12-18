# Graphify w pracy nad Reactem

Przy zmianie współdzielonego hooka, komponentu lub funkcji domenowej sprawdź, kto z niej korzysta. Graphify pomaga znaleźć powiązane pliki, możliwe ścieżki wywołań i obszary wymagające testów. Dla małej, lokalnej zmiany wystarczy przegląd kodu. Graphify jest opcjonalny. Jego brak nie blokuje pracy ani CI.

| Pytanie | Narzędzie |
| --- | --- |
| Gdzie używana jest funkcja i z czym może być połączona? | Graphify, „Find all references” w IDE, wyszukiwanie tekstowe |
| Czy moduł domenowy może importować UI? Czy powstał cykl? | Reguły projektu w dependency-cruiser |
| Czy komponent przestrzega reguł hooków? | ESLint |
| Czy po zmianie ceny i sortowaniu właściwy wiersz zachowuje wartość? | Test zachowania komponentu lub przeglądarki |

## Wariant lokalny bez modelu językowego

Poniższe polecenia sprawdzono na przykładowym projekcie TS/TSX z Graphify 0.9.130 i Pythonem 3.12. Nazwa pakietu PyPI ma podwójne `y`. Wymagany jest Python od 3.11.5 do 3.14 oraz [uv](https://docs.astral.sh/uv/). Instalacja pobiera pakiety. Do analizy wystarczy CLI, bez instalowania rozszerzeń agenta i hooków Git.

```bash
uv tool install --python 3.12 'graphifyy==0.9.130'
```

### Skrót dołączony do pakietu

Uruchom w katalogu aplikacji po instalacji CLI. Skrypt ustawia trzy zmienne podane niżej i ogranicza analizę do `src/`. Sprawdź najpierw, czy źródła nie zawierają sekretów ani wygenerowanych danych klientów. Dodaj `graphify-out/` do głównego `.gitignore`.

```bash
node quality/graph.mjs build
node quality/graph.mjs callers filterProducts
node quality/graph.mjs importers Catalog.tsx
node quality/graph.mjs query "Catalog filterProducts" --budget 800 --depth 2
```

W załączonym katalogu demonstracyjnym wywołanie `callers` wskazuje komponent `Catalog`, a `importers` prowadzi do `src/main.tsx`. Raport znajdziesz pod `src/graphify-out/GRAPH_REPORT.md`. Planowanie zmiany zacznij od konsumentów, potem sprawdź źródła i dobierz testy.

### Równoważne polecenia CLI

Wybierz katalog źródeł. Przykład zakłada `src/`. Aby uwzględnić także testy z `tests/` lub pakiety z monorepo, uruchom polecenia w ich wspólnym katalogu po sprawdzeniu wykluczeń. Ustaw zmienne w każdej nowej sesji powłoki.

```bash
cd src
export GRAPHIFY_BACKEND=none
export GRAPHIFY_QUERY_LOG_DISABLE=1
export GRAPHIFY_NO_AUTO_REFRESH=1

graphify extract . --code-only
graphify cluster-only .
```

- Pierwsze polecenie CLI buduje `graphify-out/graph.json` z kodu. Kolejne uruchomienia wykrywają pliki zmienione i usunięte. Odśwież graf po zmianie gałęzi, pobraniu zmian lub większej edycji.
- Drugie polecenie grupuje węzły i generuje `graphify-out/GRAPH_REPORT.md` oraz `graphify-out/graph.html`. Przy wyłączonym modelu nazwy grup mogą być ogólne. Raport może pomijać małe grupy. Grupowanie pomaga w nawigacji, granice modułów wyznacza projekt.
- Wariant `--code-only` pomija analizę semantyczną dokumentów i multimediów. `GRAPHIFY_BACKEND=none` wyłącza również model używany do nazywania grup. Zapytania do lokalnego grafu nie wymagają klucza API. Przekazanie wyników zewnętrznemu agentowi nadal zużywa kontekst i podlega zasadom udostępniania kodu.

## Przed zmianą

Uruchamiaj zapytania z tego samego katalogu. Zastąp przykładowe symbole i nazwę pliku rzeczywistymi.

```bash
graphify def calculatePrice
graphify callers calculatePrice
graphify importers Row.tsx
graphify explain "calculatePrice"
graphify path "ProductRow" "calculatePrice"
graphify query "ProductRow calculatePrice" --budget 800 --depth 2
```

1. Zacznij od definicji, wywołań i importerów. Jeśli nazwa pliku i funkcji jest taka sama, CLI może zwrócić kilka trafień. Wybierz właściwe na podstawie pliku i wiersza, a następnie użyj pełnego identyfikatora węzła.
2. Przy trudniejszych zmianach sprawdź powiązania przez `explain`, `path` lub ograniczone `query`. Ścieżka w grafie może obejmować importy i inne relacje. Kolejność wykonywania kodu sprawdź w źródłach.
3. Potwierdź w edytorze pliki i miejsca wywołań. `EXTRACTED` wskazuje relację odczytaną ze źródła, `INFERRED` oznacza wnioskowanie. Dynamiczne importy, rejestry komponentów, aliasy, generowany kod i callbacki mogą ograniczać kompletność grafu. Brak krawędzi nie wystarcza do usunięcia eksportu.
4. Dobierz testy do zidentyfikowanych konsumentów. Po edycji uruchom wymagane kontrole projektu. W opisie zmiany podaj potwierdzone miejsca użycia i przetestowane scenariusze.

**Przykładowe polecenie dla agenta**

> Zmieniamy zasady zaokrąglania cen SKU. Znajdź konsumentów funkcji calculatePrice. Jeśli lokalny graf jest dostępny, odśwież go w trybie code-only z wyłączonym backendem i sprawdź ścieżki do tabeli, edytora i eksportu. Zweryfikuj każdą ścieżkę w kodzie. Dodaj testy dla rzeczywistych konsumentów, w tym ceny z końcówką 0,005. Jeżeli grafu nie ma, skorzystaj z wyszukiwania referencji bez instalowania dodatkowych narzędzi.

## Ochrona danych

- Dodaj `graphify-out/` do `.gitignore` w repozytorium i wyklucz wynik z publikacji artefaktów. Graf, pamięć podręczna i raport ujawniają nazwy, ścieżki i strukturę projektu. Używaj katalogu roboczego poza publicznymi zasobami WWW.
- Sprawdź `.gitignore` i `.graphifyignore` w katalogu skanowania. Pomiń pliki środowiskowe, klucze, zrzuty danych, kopie produkcji i poufne dane testowe. Tryb analizy samego kodu nie usuwa sekretów wpisanych w źródła.
- Przy poufnym projekcie korzystaj z Markdown i JSON. W sprawdzonej wersji HTML ładuje zewnętrzny skrypt wizualizacyjny z CDN.
- Zmienna `GRAPHIFY_QUERY_LOG_DISABLE=1` wyłącza lokalny dziennik zapytań Graphify. Nie zmienia ustawień historii powłoki ani historii agenta. W zapytaniach używaj nazw symboli, pomijaj dane użytkowników i sekrety.

## Dokumentacja

[Graphify na GitHubie](https://github.com/Graphify-Labs/graphify) · [Wydanie 0.9.130](https://pypi.org/project/graphifyy/0.9.130/) · [Dokumentacja CLI](https://docs.graphify.com/) · [dependency-cruiser](https://github.com/sverweij/dependency-cruiser)
