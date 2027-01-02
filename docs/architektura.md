# Jak ma działać aplikacja

Ma działać jak program na komputerze: klik od razu coś pokazuje, powrót jest natychmiastowy, a czekanie na serwer dzieje się w tle. Wszystko opiera się na TanStack: Router prowadzi po ekranach, Query trzyma dane, Virtual rysuje długie listy. Krótkie zasady dla agentów są w [AGENTS.md](../AGENTS.md), a działający przykład to lista zamówień i jej szczegóły. Ścieżki w tym opisie prowadzą do plików szablonu. W aplikacji, która dodała tylko reguły, są wzorem, a nie gotowymi plikami.

## Strony i części wspólne

Strona składa się z części wspólnych, a część wspólna nie zna żadnej strony. Usuwasz stronę, czyli jej trasę, ekran i teksty, a menu, komponenty i zapytania zostają bez zmian. Menu samo zbiera strony z ich tras. Gdy inna strona linkowała do usuniętej, kontrola typów wskaże to miejsce. Kroki są w `AGENTS.md`, rozdział „Pages and shared parts”.

## 1. Droga jednego kliknięcia

| Chwila | Co się dzieje | Gdzie |
|---|---|---|
| Kursor stoi na wierszu 50 ms, wiersz dostaje fokus z klawiatury albo palec dotyka ekranu | Router pobiera kod ekranu i uruchamia `loader` trasy | `defaultPreload: 'intent'` w `src/main.tsx` |
| `loader` | Zaczyna te same zapytania, które potem czyta ekran. Nie czeka na nie | `prepareOrder` w `src/queries/orders.ts` |
| Klik | Ekran zmienia się od razu. Dane z pamięci są gotowe, a jeśli jeszcze jadą, widać to, co wie lista | `useListedOrder` |
| Odpowiedź | Ekran uzupełnia się na miejscu, menu się nie rusza. Gdy wczytanie się nie uda, zostaje to, co wie lista | `src/components/Shell.tsx`, `Facts` w `src/features/OrderCard/index.tsx` |
| Powrót | Ta sama lista, filtr, miejsce i zaznaczony wiersz, bez czekania na serwer | `BackToList`, `Table` |

Loader, który zwraca obietnicę, zatrzymuje klik do odpowiedzi serwera. Dlatego `prepare…` niczego nie zwraca.

Na iPadzie nie ma najechania, więc zapytanie startuje w chwili dotknięcia. Ceną jest jedno zbędne zapytanie, gdy ktoś zaczyna w tym miejscu przewijać listę. Ekran nowego zamówienia nie pyta przy najechaniu (`preload` w jego loaderze), bo pod nowym numerem niczego jeszcze nie ma.

## 2. Pamięć danych

Dwie liczby robią różne rzeczy. `gcTime` mówi, jak długo dane zostają w pamięci, i to ono daje szybkość. `staleTime` mówi, jak długo nie pytamy ponownie, i oszczędza tylko zapytania. Starsze dane i tak widać od razu, a nowe podmieniają je po cichu.

| Dane | Świeże przez | Dlaczego |
|---|---|---|
| Domyślnie, w tym listy | 30 s | Powrót i chodzenie po menu nie pytają za każdym razem |
| Dokument, który ktoś może zmieniać | 5 s | Wystarcza od najechania do kliknięcia, a późniejsze otwarcie sprawdza, czy ktoś go nie zmienił |
| Cena, limit, stan magazynu, czyli liczba, na podstawie której człowiek decyduje | 0 | Zawsze pytamy, zanim przycisk się włączy |

- Nieużywane dane zostają 30 minut.
- Powrót do okna przeglądarki zawsze sprawdza otwarty dokument (`refetchOnWindowFocus: 'always'` w jego zapytaniu). Listę sprawdza dopiero po 30 s, bo odświeżenie pobiera od nowa wszystkie jej wczytane strony.
- Lista i szczegóły to dwa odczyty. Gdy ktoś inny zmieni dokument, przez chwilę mogą się różnić. Zapis pilnuje wtedy wersji i odmówi.
- **Po zapisie** jedna funkcja (`show`) przerywa odczyty w drodze, wpisuje wynik do dokumentu i do każdej listy, a potem unieważnia listy bez czekania. Człowiek widzi swoją zmianę na liście, zanim serwer ją odświeży.

## 3. Lista

- Filtr jest w adresie. `validateSearch` zwraca **każdy** klucz, także jako `undefined`. Klucz, którego nie zwróci, zostaje w adresie w surowej postaci i wraca do ekranu.
- Pole szukania ma własny tekst, żeby pisanie nie czekało na adres. Link, który prowadzi na tę samą listę, musi więc zachować filtr, jak „Zamówienia” w menu. Robi to tylko na swojej liście: filtr jednej listy nie może trafić do drugiej.
- Zmiana filtra nie czyści ekranu: poprzednie wiersze bledną, a obok tytułu jest „Szukam…”. Lista się przy tym nie przesuwa.
- Strony listy idą po znaczniku ostatniego wiersza, nie po numerze. Nowy rekord na górze niczego wtedy nie przesuwa ani nie powtarza.
- `Table` jest wspólną tabelą dla dziesięciu i dziesięciu tysięcy wierszy: ekran opisuje raz każdą kolumnę, a wygląd wszystkich tabel jest w `src/components/ui/table.tsx`. Rysuje tylko widoczne wiersze, pamięta miejsce, a gdy dostanie zapytanie jako `more`, prosi o następną stronę na 25 wierszy przed końcem. Wiersze mają stałą wysokość. Na wąskim ekranie kolumna z `whenNarrow: 'underName'` schodzi pod nazwę, więc nic nie ginie. Tabelę rysuj od pierwszej chwili, także zanim przyjdą dane, bo wtedy zapamiętuje, skąd człowiek wrócił. Dopiero gdy wiadomo, że wierszy nie ma, zamiast niej jest `EmptyState`.
- Zakładki są linkami, więc najechanie wczytuje dane tak samo jak przy wierszu listy. Raz otwarta zakładka zostaje w pamięci ekranu i nie gubi wpisanego tekstu.
- Wiersz zostawia w historii ślad `listBefore`. Dzięki niemu „Wróć do listy” cofa o jeden krok tylko wtedy, gdy ten krok naprawdę prowadzi na listę. Bez śladu jest zwykłym linkiem.
- Strzałki chodzą po wierszach, także zaraz po kliknięciu listy w menu. Kliknięcie w menu zaczyna listę od góry, także gdy ktoś już na niej jest, a powrót od ostatniego wiersza. Safari samo nie zaznacza klikniętego linku, więc robi to `Shell`. Enter otwiera, Esc wraca. Esc w otwartym oknie zamyka tylko okno.
- Szukanie w przeglądarce (Ctrl+F) nie widzi wierszy, których nie narysowano, więc długa lista potrzebuje własnego szukania.

## 4. Języki

Aplikacja mówi po polsku i po angielsku. Przy pierwszym wejściu bierze język przeglądarki, potem pamięta wybór z menu, także w innych kartach. Gdy przeglądarka blokuje pamięć strony, wybór działa do odświeżenia i tylko w tej karcie. Język nie jest w adresie, więc link otwiera się każdemu w jego języku.

- Teksty leżą obok ekranu, w pliku `*.texts.ts`, we wszystkich językach naraz. Przeglądarka pobiera je razem z ekranem, więc zmiana języka niczego nie wczytuje i nie może się nie udać.
- Nie ma osobnej biblioteki. Brak tłumaczenia pokazuje TypeScript, a odmianę („1 znak, 2 znaki, 5 znaków”) i zapis kwot zna przeglądarka (`Intl`).
- Gdy języków będzie więcej niż cztery albo teksty ma poprawiać ktoś spoza kodu, rozważ bibliotekę z plikami dla tłumaczy i wczytywaniem jednego języka. Ekrany nadal pytają wtedy tylko `useTexts`.
- Zasady pisania są w `AGENTS.md`, rozdział „Languages”. Pilnuje ich reguła `project/texts-in-languages`.

## 5. Kod w kawałkach

Każdy ekran jest osobnym plikiem (`autoCodeSplitting`). `loader` piszesz w pliku trasy, a zapytania w `src/queries/`. Build sam dołącza je do pliku, który przeglądarka pobiera na starcie, więc dane i kod ekranu jadą równocześnie. Główne miejsca w menu mają `isLoadedEarly: true`: ich kod i dane wczytują się zaraz po starcie. Zostaw to dla jednego do trzech najczęstszych miejsc, bo każde to dodatkowe zapytanie na starcie.

Po wdrożeniu nowej wersji otwarta karta może prosić o kawałek, którego już nie ma. Router odświeża wtedy stronę sam, raz. Gdy to nie pomoże, ekran mówi, że nie udało się go otworzyć. Odświeżenie zapomina niedokończone zapisy, dlatego serwer powinien trzymać pliki poprzedniej wersji co najmniej przez dzień.

## 6. Czego nie robimy

| Pomysł | Dlaczego nie |
|---|---|
| „Zapisano” przed odpowiedzią serwera | Czasem byłoby kłamstwem. Przycisk reaguje od razu, ale mówi „Zapisuję…” |
| Dane na dysku komputera | Na wspólnym komputerze ktoś zobaczyłby cudze. Decyzja razem z logowaniem. Wylogowanie musi wtedy czyścić też pamięć (`client.clear()`) |
| Kręcioł zamiast całego ekranu | Zabiera to, co już wiadomo |
| Wczytywanie wszystkich widocznych wierszy na zapas | Jedno przewinięcie to dziesiątki zapytań |

Na później: instalacja jako osobne okno, zmiany innych osób na żywo, blokada dokumentu w czasie edycji.

## 7. Jak to sprawdzić

Nie mierz milisekund w testach, bo zależą od komputera. Zatrzymaj odpowiedzi serwera (`holdReads` w `e2e/network.ts`) i sprawdź, co widać oraz ile zapytań wyszło (`countReads`). Scenariusze `FAST-…` i `LIST-…` w `e2e/orders.spec.ts` są wzorem.
