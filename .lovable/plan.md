# Panel partnera afiliacyjnego

## Czy da się to zrobić
Tak. System ma już wszystko, czego panel potrzebuje: partnerów ze stawkami, prowizje, rozliczenia (wypłaty) z gotowym zestawieniem PDF, fermy przypisane do partnerów, kalendarz dostaw, WZ oraz zdjęcia wyciągów wagowych dołączane do prowizji. Brakuje tylko konta do logowania dla partnera i osobnego, bezpiecznego widoku „tylko do odczytu”.

Stan dzisiaj (sprawdzone w danych): 4 partnerów, 13 prowizji (5 z załączonymi wyciągami wagowymi), 4 rozliczenia, 5 ferm z przypisanym partnerem. Żaden partner nie ma wpisanego adresu e-mail, a dostęp do afiliacji ma wyłącznie administrator.

## Co zobaczy partner po zalogowaniu
Osobna strona „Panel partnera”, bez menu firmowego (CRM, magazyn, płatności, ustawienia pozostają niedostępne).

1. **Mój profil** – imię i nazwisko, telefon, e-mail, NIP, numer konta, stawka zł/t. Tylko podgląd.
2. **Podsumowanie** – prowizje do wypłaty, wypłacone łącznie, tonaż z jego ferm.
3. **Prowizje** – lista: data, ferma/opis, tony, stawka, kwota, status (do wypłaty / wypłacona), filtr dat.
4. **Dostawy z moich ferm** – planowane i wykonane: data, ferma, miejscowość, tony (Big Bagi także w sztukach), status dostawy.
5. **Dokumenty** – przy każdej dostawie: WZ (PDF) oraz wyciągi wagowe dołączone do prowizji.
6. **Historia wypłat** – lista rozliczeń (data, kwota, sposób) i pobranie „Zestawienia transportów afiliacyjnych” w PDF dla każdej wypłaty oraz zbiorczo za wybrany okres.

Czego partner nie zobaczy: cen sprzedaży i zakupu, marży, danych innych partnerów i ferm, telefonów klientów, notatek wewnętrznych.

## Co dostanie administrator
W Ustawienia → Afiliacje, przy każdym partnerze, sekcja „Dostęp do panelu”:
- utworzenie loginu (e-mail partnera) i hasła, które przekazujesz osobiście,
- zmiana hasła,
- wyłączenie dostępu,
- podgląd panelu oczami partnera (istniejący mechanizm „zaloguj jako”).

## Do potwierdzenia przy akceptacji
- **Login**: przyjmuję adres e-mail partnera + hasło od Ciebie. Jeśli partnerzy nie mają e-maili, mogę zrobić logowanie samą nazwą użytkownika – wtedy nie będzie działać samodzielne przypominanie hasła (hasło zmienia tylko administrator).
- **Zakres dostaw**: pokazuję nazwę fermy, miejscowość, datę i tonaż, bez kwot sprzedaży.
- **Dostawy bez prowizji**: partner widzi wszystkie dostawy ze swoich ferm, także te, dla których prowizja nie została jeszcze naliczona.

## Kolejność prac
1. Nowa rola „partner” i powiązanie konta z partnerem afiliacyjnym.
2. Zarządzanie dostępem w Ustawienia → Afiliacje (utwórz / zmień hasło / wyłącz).
3. Strona panelu z sekcjami 1–6.
4. Pobieranie WZ, wyciągów wagowych i zestawień wypłat.
5. Testy uprawnień: partner A nie widzi niczego partnera B ani danych firmowych; kontrola w działającej aplikacji na koncie testowym, usuniętym po sprawdzeniu.

## Szczegóły techniczne
- Migracja: wartość `partner` w enum `app_role`; kolumna `affiliate_partners.user_id` (unikalna, FK do `auth.users`, `on delete set null`). Istniejące polityki RLS wymieniają role wprost, więc pierwszym krokiem jest przegląd wszystkich polityk i funkcji `security definer` pod kątem dostępu dla samego `authenticated`.
- Bez nowych polityk RLS dla partnera na `leads`/`transports` (wiersze zawierają ceny). Dane panelu podają wyłącznie nowe funkcje serwerowe w `src/lib/partner-portal.functions.ts`: sprawdzają rolę, ustalają `partner_id` z `user_id` zalogowanego (nigdy z parametru), czytają przez klienta serwerowego i zwracają jawnie wybrane kolumny.
- Fermy partnera: `poultry_farm_settings.affiliate_partner_id` → `farm_key`; leady fermy dobierane tą samą regułą grupowania (NIP / firma / adres) co w `kurniki.functions.ts`, wydzieloną do wspólnego helpera. Uwaga: obecnie żaden lead nie ma ustawionego `leads.affiliate_partner_id`, więc powiązanie musi iść przez fermę oraz `affiliate_commissions.lead_id`.
- Dostawy: `transport_items` + `transports` + `lead_batches` dla leadów ferm partnera.
- Pliki: wyciągi z `affiliate_commissions.file_paths` (prywatny bucket `import-docs`, prefiks `afiliacje/`) jako krótkie podpisane linki po sprawdzeniu własności prowizji. WZ przez istniejący generator (`wz.functions.ts` / `wz-pdf.ts`) z kontrolą, że transport dotyczy fermy partnera; przegląd, czy WZ nie zawiera kwot.
- PDF wypłat: `affiliate-pdf.ts` zasilany danymi z funkcji partnera.
- Konta: rozszerzenie `createCrmUser` / `resetUserPassword` w `admin.functions.ts` (admin-only) o tworzenie konta partnera z rolą `partner` i zapisem `user_id`; wpis do `audit_log`.
- Routing: `/partner` w `ROUTE_ROLES` tylko dla `partner`, `DEFAULT_ROUTE.partner = "/partner"`, osobny układ bez `AppSidebar` i wyszukiwarki; strażnik w `_authenticated/route.tsx` już przekierowuje według ról.
- Testy: jednostkowe dla reguły „partner widzi tylko swoje” (dobór ferm i prowizji) obok istniejących testów w `src/lib`.

## Pomysły opcjonalne
- Powiadomienie partnera (e-mail/SMS) o nowej prowizji lub wypłacie.
- Zgłoszenie zamówienia dla fermy bezpośrednio z panelu.
- Eksport prowizji do arkusza.
