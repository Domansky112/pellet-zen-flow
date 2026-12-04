# Filtr dat i podsumowanie okresu dla importu wagonowego

## Co zobaczysz
W sekcji wagonów (Ustawienia → Import i przelewy) nad listą pojawi się pasek filtra:
- szybki wybór miesiąca (np. „Listopad 2026”) albo własny zakres „od – do”,
- data, według której liczymy: **data podstawienia wagonu** (domyślnie, pole „Data przyjazdu”).

Lista wagonów pokaże tylko wagony z tego okresu (otwarte i zamknięte, zachowując obecne zwijanie i „Pokaż zamknięte wagony”).

Nad listą krótka tabela podsumowania okresu:

```text
| Wagon     | Dostawca | Data     | Pellet                  | Wartość pelletu | Cło     | Podstawa VAT | VAT import. 8% |
| 29058641  | Dima     | 25.11.26 | 61,18 t (60 big bagów)  | 30 000 zł       | 1 200 zł| 31 200 zł    | 2 496 zł       |
| ...                                                                                                       |
| RAZEM     |          |          | 122,24 t (120 big bagów)| ...             | ...     | ...          | ...            |
```

Plus trzy kafelki: łączny pellet (tony i big bagi), łączne cło, łączny VAT importowy. Przycisk „Pobierz CSV” z tą tabelą do arkusza.

## Zasady liczenia
- Pellet: suma kursów wagonu (tony + sztuki), zgodnie z zasadą dwóch jednostek.
- Wartość pelletu w zł: przelewy dostawcy przypisane do wagonu wg ich kursu waluty (ta sama wartość, której używa koszt/t wagonu).
- Cło: koszty wagonu typu „Cło”, przeliczone na zł.
- VAT importowy: stawka 8%, liczony od podstawy (wartość pelletu + cło — do potwierdzenia).
- Wagony otwarte też się liczą, oznaczone jako „otwarty – wartości mogą się zmienić”.

## Szczegóły techniczne
- Bez zmian w bazie: filtrowanie i sumy po stronie klienta na danych już ładowanych w `imports-tab.tsx` (wagony, kursy, koszty, przelewy).
- Nowy czysty helper `src/lib/import-period-summary.ts` (filtr po `arrival_date`, sumy, VAT) + test vitest dla reguły VAT i zakresu dat.
- Stan filtra w URL (`?section=imports&from=...&to=...`), domyślnie bieżący miesiąc.
- Stawka VAT jako stała 8% w helperze.

## Optional ideas
- Filtr alternatywny po dacie zamknięcia wagonu lub dacie kursu do Małaszewicz.
- Kolumny z obsługą/przeładunkiem/paliwem i pełnym kosztem/t w podsumowaniu.
- Podsumowanie w raporcie PDF.
