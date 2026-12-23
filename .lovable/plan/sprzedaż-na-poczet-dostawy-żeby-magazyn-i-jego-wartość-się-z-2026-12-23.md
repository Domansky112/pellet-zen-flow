# Sprzedaż „na poczet dostawy” — żeby magazyn i jego wartość się zgadzały

## Co sprawdziłem (stan na dziś)

Big Bagi:

- przyjęte na magazyn łącznie: 1011,62 t, wydane (sprzedane): 1072,72 t
- **stan faktyczny: −61,1 t (−71 big bagów)** — czyli dokładnie to, o czym piszesz: ok. 60 t sprzedane, zanim zostało zaksięgowane
- zarezerwowane pod zamówienia: 90 t
- w imporcie czeka 7 otwartych wagonów (zadeklarowane 362 t); tylko jeden ma wpisane kursy: 44,12 t (43 big bagi), jeszcze niezaksięgowane

Skąd bierze się błędne „15 834,00 zł / 22,6 t” w Płatnościach:

- dzisiaj przyjęto dostawę 22,62 t (22 big bagi) po 700 zł/t
- system potraktował ją jako towar leżący na magazynie, choć ten pellet był już sprzedany wcześniej
- powód: gdy sprzedajesz bez pokrycia w magazynie, wydanie zapisuje się „na minus”, ale późniejsze przyjęcie nigdy nie jest z tym minusem rozliczane — nowa dostawa zawsze wygląda jak pełny, wolny zapas

Drugi skutek: sprzedaże bez pokrycia (łącznie 309,72 t w 14 wydaniach od lipca) mają koszt liczony stawką zastępczą z Ustawień (600 zł/t), a nie prawdziwą ceną dostawy, która przyszła później.

## Proponowane rozwiązanie

### 1. Nowa dostawa najpierw spłaca „dług” magazynu

Gdy księgujesz przyjęcie (ręcznie albo przez zamknięcie wagonu), a magazyn jest na minusie, system automatycznie przypisze tę dostawę do wcześniejszych sprzedaży bez pokrycia. Jako zapas zostanie tylko to, co faktycznie zostało.

Przykład: stan −83,72 t, przyjęcie 22,62 t → cała dostawa idzie na pokrycie sprzedanych ton, zapas 0 t, stan −61,1 t.

### 2. Jednorazowe uporządkowanie obecnych danych

Dzisiejsza dostawa 22,62 t zostanie rozliczona z wcześniejszymi sprzedażami. Po tym:

- „Wartość towaru w magazynie” = 0,00 zł (zamiast 15 834,00 zł)
- „Całkowity bilans majątkowy” spadnie o tę samą kwotę
- żadne zamówienie, przyjęcie ani wydanie nie zostanie usunięte

### 3. Czytelny obraz w Magazynie i Płatnościach

Zamiast samego minusa zobaczysz trzy liczby (zawsze tony i sztuki):

- **Sprzedane na poczet dostaw:** 61,1 t (71 big bagów)
- **Odebrane, czeka na zaksięgowanie:** 44,12 t (43 big bagi) — kursy z otwartych wagonów
- **Po zaksięgowaniu zostanie do pokrycia:** 16,98 t

Kafelek „Wartość towaru w magazynie” dostanie dopisek „sprzedane na poczet dostaw: X t”, gdy stan jest ujemny, żeby było jasne, dlaczego wartość wynosi 0.

### 4. Prawdziwy koszt sprzedaży po zaksięgowaniu

Dopóki dostawa nie jest zaksięgowana, sprzedaż na poczet ma koszt szacunkowy (stawka z Ustawień, 600 zł/t) i będzie tak oznaczona. Po zaksięgowaniu dostawy koszt podmieni się na rzeczywisty — w Płatnościach i w raporcie PDF jednakowo.

Uwaga: zysk za wcześniejsze okresy może się przez to zmienić (stanie się dokładniejszy).

## Czego nie zmieniam

- Nadal możesz sprzedawać i realizować zamówienia przy ujemnym stanie — nic nie będzie blokowane.
- Sposób zamykania wagonu i liczenia jego kosztu za tonę zostaje bez zmian.
- Rezerwacje działają jak dotąd.

## Opcjonalne pomysły

- „Wstępne przyjęcie” kursu z wagonu od razu po odbiorze, z kosztem szacunkowym, a po zamknięciu wagonu automatyczna korekta wagi i ceny — magazyn byłby aktualny bez czekania na komplet kosztów.
- Ostrzeżenie przy realizacji zamówienia: „sprzedajesz X t na poczet dostawy”.

## Szczegóły techniczne

- Nowy trigger po wstawieniu do `stock_lots`: wylicza stan fizyczny produktu sprzed tego przyjęcia; jeśli ujemny, przypisuje `min(tonaż partii, wielkość minusa)` do wydań bez pełnego pokrycia w `stock_lot_consumptions` (od najnowszych, bo najstarsze 211 t pokrywają historyczne przyjęcia bez partii), zmniejsza `remaining_quantity` i tworzy wpisy `stock_lot_consumptions` z ceną partii. Sztuki (`remaining_units`) zmniejszane analogicznie o ujemny `physical_units`.
- Działa dla ręcznego PZ (`stock.functions.ts`) i `close_import_wagon`; `apply_import_wagon_cost` nadal aktualizuje ceny partii i powiązane zużycia.
- Jednorazowa migracja danych: to samo rozliczenie dla partii 22,62 t z 23.12.2026.
- Do sprawdzenia przy budowie: różnica 15 t między sumą partii (800,62 − 763 zużyte = 37,62 t) a pozostałym stanem partii (22,62 t) — ustalić źródło przed migracją; oraz zachowanie przy usunięciu przyjęcia, które ma już wsteczne przypisania (`restore_lot_on_consumption_delete`).
- `getWarehouseValue` (`payments.functions.ts`) i `report.server.ts`: dodać pola „na poczet dostaw” i „odebrane niezaksięgowane” (suma `import_hauls` bez `stock_event_id`); oba kalkulatory kosztu (FIFO + stawka zastępcza) zmieniane razem, z oznaczeniem ton wycenionych szacunkowo.
- Widoki: `magazyn.tsx`, kafelek w `platnosci.tsx`, komenda Telegram `/stan`.
- Testy: przyjęcie przy stanie ujemnym (częściowe i pełne pokrycie), przyjęcie przy stanie dodatnim (bez zmian), koszt zamówienia przed i po zaksięgowaniu dostawy.
