# Jak ma działać aplikacja

Ma działać jak program na komputerze: klik od razu coś pokazuje, powrót jest natychmiastowy, a czekanie na serwer dzieje się w tle. Wszystko opiera się na TanStack: Router prowadzi po ekranach, Query trzyma dane, Virtual rysuje długie listy. Krótkie zasady dla agentów są w [AGENTS.md](../AGENTS.md), a działający przykład to lista zamówień i jej szczegóły.

## 1. Droga jednego kliknięcia

| Chwila | Co się dzieje | Gdzie |
|---|---|---|
| Kursor stoi na wierszu 50 ms, wiersz dostaje fokus z klawiatury albo palec dotyka ekranu | Router pobiera kod ekranu i uruchamia `loader` trasy | `defaultPreload: 'intent'` w `src/main.tsx` |
| `loader` | Zaczyna te same zapytania, które potem czyta ekran. Nie czeka na nie | `prepareOrder` w `src/queries/orders.ts` |
| Klik | Ekran zmienia się od razu. Dane z pamięci są gotowe, a jeśli jeszcze jadą, widać to, co wie lista | `useListedOrder` |
| Odpowiedź | Ekran uzupełnia się na miejscu, menu się nie rusza | `src/components/Shell.tsx` |
| Powrót | Ta sama lista, filtr, miejsce i zaznaczony wiersz, bez pytania serwera o zgodę | `BackToList`, `useRows` |

Loader, który zwraca obietnicę, zatrzymuje klik do odpowiedzi serwera. Dlatego `prepare…` niczego nie zwraca.

## 2. Pamięć danych

Dwie liczby robią różne rzeczy. `gcTime` mówi, jak długo dane zostają w pamięci, i to ono daje szybkość. `staleTime` mówi, jak długo nie pytamy ponownie, i oszczędza tylko zapytania. Starsze dane i tak widać od razu, a nowe podmieniają je po cichu.

| Dane | Świeże przez | Dlaczego |
|---|---|---|
| Domyślnie, w tym listy | 30 s | Powrót i chodzenie po menu nie pytają za każdym razem |
| Dokument, który ktoś może zmieniać | 5 s | Wystarcza od najechania do kliknięcia, a późniejsze otwarcie sprawdza, czy ktoś go nie zmienił |
| Cena, limit, stan magazynu, czyli liczba, na podstawie której człowiek decyduje | 0 | Zawsze pytamy, zanim przycisk się włączy |

- Nieużywane dane zostają 30 minut.
- Powrót do okna przeglądarki zawsze sprawdza otwarty dokument. Listę sprawdza dopiero po 30 s, bo odświeżenie pobiera od nowa wszystkie jej wczytane strony.
- Lista i szczegóły to dwa odczyty. Gdy ktoś inny zmieni dokument, przez chwilę mogą się różnić. Zapis pilnuje wtedy wersji i odmówi.
- **Po zapisie** jedna funkcja (`show`) przerywa odczyty w drodze, wpisuje wynik do dokumentu i do każdej listy, a potem unieważnia listy bez czekania. Człowiek widzi swoją zmianę na liście, zanim serwer ją odświeży.

## 3. Lista

- Filtr jest w adresie. `validateSearch` zwraca **każdy** klucz, także jako `undefined`. Klucz, którego nie zwróci, zostaje w adresie w surowej postaci i wraca do ekranu.
- Zmiana filtra nie czyści ekranu: poprzednie wiersze bledną, a obok jest „Szukam…”.
- Strony listy idą po znaczniku ostatniego wiersza, nie po numerze. Nowy rekord na górze niczego wtedy nie przesuwa ani nie powtarza.
- `useRows` rysuje tylko widoczne wiersze, prosi o następną stronę na 25 wierszy przed końcem i pamięta miejsce. Wiersze mają stałą wysokość.
- Strzałki chodzą po wierszach, Enter otwiera, Esc wraca. Esc w otwartym oknie zamyka tylko okno.
- Szukanie w przeglądarce (Ctrl+F) nie widzi wierszy, których nie narysowano, więc długa lista potrzebuje własnego szukania.

## 4. Kod w kawałkach

Każdy ekran jest osobnym plikiem (`autoCodeSplitting`). `loader` i zapytania są w pliku startowym, więc dane i kod ekranu jadą równocześnie. Główne miejsca w menu mają `preload="render"`: ich kod i dane wczytują się zaraz po starcie. Zostaw to dla jednego do trzech najczęstszych miejsc, bo każde to dodatkowe zapytanie na starcie.

Po wdrożeniu nowej wersji otwarta karta może prosić o kawałek, którego już nie ma. Router odświeża wtedy stronę sam, raz. Gdy to nie pomoże, ekran mówi, że nie udało się go otworzyć. Odświeżenie zapomina niedokończone zapisy, dlatego serwer powinien trzymać pliki poprzedniej wersji co najmniej przez dzień.

## 5. Czego nie robimy

| Pomysł | Dlaczego nie |
|---|---|
| „Zapisano” przed odpowiedzią serwera | Czasem byłoby kłamstwem. Przycisk reaguje od razu, ale mówi „Zapisuję…” |
| Dane na dysku komputera | Na wspólnym komputerze ktoś zobaczyłby cudze. Decyzja razem z logowaniem. Wylogowanie musi wtedy czyścić też pamięć (`client.clear()`) |
| Kręcioł zamiast całego ekranu | Zabiera to, co już wiadomo |
| Wczytywanie wszystkich widocznych wierszy na zapas | Jedno przewinięcie to dziesiątki zapytań |

Na później: instalacja jako osobne okno, zmiany innych osób na żywo, blokada dokumentu w czasie edycji.

## 6. Jak to sprawdzić

Nie mierz milisekund w testach, bo zależą od komputera. Zatrzymaj odpowiedzi serwera (`gate` w `e2e/network.ts`) i sprawdź, co widać oraz ile zapytań wyszło. Scenariusze `FAST-…` i `LIST-…` w `e2e/orders.spec.ts` są wzorem.
