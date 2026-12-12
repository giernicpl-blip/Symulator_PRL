# Symulator PRL 3D (1976–1989)

Gra przeglądarkowa 3D z widokiem z pierwszej osoby. Chodzisz po osiedlu z wielkiej płyty, stoisz w kolejkach, kupujesz na kartki, pracujesz w zakładzie, jeździsz do innych miast i uważasz na milicję. Możesz też grać z kolegami (multiplayer).

Silnik gry jest napisany w **Ruście** i skompilowany do WebAssembly – działa w przeglądarce, bez serwera i bez instalowania czegokolwiek.

## Sterowanie
* **Komputer:** W A S D / strzałki – ruch, mysz – rozglądanie, **Spacja – skok**, **Shift – sprint**, E – wejdź, M – mapa, Esc – zamknij.
* **Telefon:** lewy kciuk – ruch (do końca – bieg), prawy – rozglądanie, przyciski **Skok** i **Sprint** (przytrzymaj).
* Sprint zużywa kondycję (pasek na dole ekranu); po wyczerpaniu jest zadyszka i tylko marsz, aż kondycja wróci. Skok kosztuje odrobinę kondycji; w mieszkaniach nie przebijesz sufitu. Inni gracze w multiplayerze widzą Twoje skoki.

## Bijatyka z MO
Przy legitymowaniu możesz wybrać „Stawiam opór – na pięści!”, a gdy milicjant dopadnie Cię po nieudanej ucieczce – „Wyrywam się i staję do walki!”. Zaczyna się bijatyka 2D na podwórku z trzepakiem i Nysą MO (plik `walka.js`, rysowana na canvasie, bez obrazków):
* walka do dwóch wygranych rund po 45 s, paski życia, komiksowe „ŁUP!”, „BACH!”, „TRACH!”;
* cios, kopniak, kucnięcie (unik przed pałą), podcięcie, kopniak z wyskoku, blok (wysoki/niski), rzut przez biodro z bliska i specjał – „siatka z kartoflami” rzucana w milicjanta;
* przeciwnik: sierżant MO z pałą albo – w stanie wojennym – zomowiec z tarczą; im częściej byłeś notowany, tym jest groźniejszy, a po flaszce trochę Cię znosi, ale bijesz mocniej;
* wygrana = ucieczka (ale milicja szuka Cię przez 3 tygodnie), przegrana = dołek, grzywna za „czynną napaść na funkcjonariusza” i konfiskata.

Na komputerze: A/D – ruch, W – skok, S – kucnięcie, J – cios, K – kopniak, L/Shift – blok, U – specjał. Na telefonie są przyciski.

## Grafika

* Niebo liczone na bieżąco: błękit, chmury przesuwające się z wiatrem, słońce zależne od godziny i pory roku (w grudniu nisko, w czerwcu wysoko), zachody słońca, gwiazdy w nocy. Pogoda zmienia się z dnia na dzień – latem pogodnie, zimą szaro.
* Miękkie cienie od słońca, mgła w oddali, odbicia nieba w lakierze aut, poprawne kolory (sRGB) i tonowanie ACES.
* Drzewa z listowiem (lipy, dęby, brzozy, topole, świerki) kołyszące się na wietrze, kępy trawy, jesienne kolory i bezlistne gałęzie zimą.
* Za miastem: pola (pszenica, żyto, rzepak, zaorane ziemie – zmieniają się w ciągu roku), drogi z aleją topolową, słupy z drutami, znaki i las na horyzoncie.
* Auta: Maluch, Polonez, Fiat 125p, Syrena i Trabant z zaokrąglonymi bryłami, chromem, lampami świecącymi nocą i czarnymi tablicami z PRL.
* **Menu → Grafika**: wysoka / średnia / niska. Na telefonie gra zaczyna od średniej (albo niskiej na słabszych) i sama obniża jakość, gdy urządzenie nie nadąża.

### Oprawa filmowa i budynki 3D (`swiat_j.js`, `swiat_k.js`)
* Obraz renderowany do bufora HDR z wygładzaniem MSAA, potem: bloom (poświata lamp, okien, neonów i słońca), promienie słoneczne pod światło, tone mapping ACES, korekcja kolorów (ciepłe światła, turkusowe cienie, krzywa S, nasycenie), winieta, delikatna aberracja i ziarno filmu, mgiełka w oddali.
* Materiały PBR: szyby w blokach odbijają niebo, asfalt i chodnik mokre po deszczu i wieczorem – z kałużami i **prawdziwymi odbiciami** budynków, latarni i neonów (lustro płaszczyzny ulicy), lakier aut z warstwą bezbarwną.
* Budynki nie są już gładkimi pudełkami: balkony z balustradami z blachy falistej, parapety, opaski okien, gzymsy, cokoły, daszki nad witrynami, rynny, a na dachach anteny telewizyjne, kominy wentylacyjne i maszynownie wind.
* Neony: na dachach bloków („SPOŁEM”, „PIJ MLEKO!”, „TOTOLOTEK”…) i nad sklepami – nocą świecą z poświatą.
* Jakość wysoka: wszystko; średnia: lżejszy postprocessing bez PBR i odbić; niska: bez postprocessingu.

## Zadania

Przycisk **Zadania** (gwiazdka) otwiera listę misji i zleceń.

* **Kronika 1976–1989 (100 misji z wyborem):** od normy „na papierze” w 1976 r., przez Czerwiec ’76, KOR, pielgrzymki Papieża, Sierpień ’80, stan wojenny, Czarnobyl i Okrągły Stół, po zmianę nazwy państwa w grudniu 1989. Każda misja kończy się wyborem – **dobra albo zła strona**: donieść czy milczeć, wziąć kopertę czy odmówić, podpisać czy odłożyć długopis. Zło zwykle się opłaca (pieniądze, reputacja u władzy), dobro kosztuje (nastrój rośnie, ale bywa, że SB zaczyna się interesować). W zakładce Zadania widać licznik sumienia, w historii – każdy wybór, a na koniec gry czeka bilans.
* **Zlecenia z puli (300):** sąsiedzi, rodzina, koledzy z wydziału, listonosz, kioskarka, kelner, harcerze, ksiądz i dzielnicowy. Zlecenia pasują do roku i pory roku (Wigilia, wykopki, Mundial ’86, płyn Lugola, „Alternatywy 4”, plakaty „W samo południe”…). Naraz czekają najwyżej trzy, a nieprzyjęte po trzech tygodniach przepadają. Treść jest w plikach tekstowych `zrodla_rust/dane/` (format w `ZADANIA.md`).
* **Misje fabularne (8):** pierwsza dniówka w zakładzie, książeczka mieszkaniowa, własne M, samochód, „układy”, a do tego rozdziały historyczne: Sierpień ’80 (podpisujesz postulaty, stajesz po stronie partii albo trzymasz się z boku), stan wojenny i rok 1989.
* **Zadania poboczne (18):** papier dla sąsiadki, pomarańcze na Wigilię, flaszka dla hydraulika, kawa dla kierownika, lekarstwa dla babci, piwo na Mundial w garażu, bibuła od wikarego, dżinsy dla kuzyna, gumy Donald, list do cioci w Chicago, czyn społeczny, walkman dla syna dyrektora i inne. Mają terminy i nagrody: pieniądze, przetwory, znajomości, reputację, a nawet podwyżkę. Niektóre wracają co jakiś czas.
* Nad drzwiami i w pomieszczeniach wiszą znaczniki: czerwona gwiazdka to cel misji, zielony „?” to cel zadania, a żółty „!” oznacza, że ktoś ma do Ciebie sprawę. Te same znaki są na mapie, a pasek pod gazetą pokazuje śledzone zadanie.

## Garnizon i komenda MO w świecie 3D (`swiat_garnizon.js`, `swiat_komenda.js`)

* **Fabryka stoi zawsze.** Obok niej, na wschód (za Dworcem PKS, od strony bramy zakładu), stoi ogrodzony **garnizon**: brama z wartownią i szlabanem, sztab, koszary, plac apelowy z masztem i oddział w dwuszeregu oraz charakterystyczny „zestaw” zależny od rodzaju jednostki (9 rodzajów, po 3 na miasto: lotnicza – samoloty, hangar i wieża; ogólnowojskowa – wiaty z ciężarówkami i SKOT-ami; szkoła podoficerska – tor przeszkód i strzelnica; łączności – maszty i anteny; sztabowa – samochody służbowe i pomnik; Marynarki Wojennej – nabrzeże i okręt; obrony wybrzeża – działa i radar; inżynieryjna – park pontonowy i sprzęt; chemiczna – cysterny i odkażalnia). Rodzaj bierze się ze stanu gry (`garnizon`); cywil i milicjant widzą jednostkę domyślną w mieście.
* **Wnętrze garnizonu** (`g_*`): kancelaria, gabinet dowódcy, kwatermistrz, zastępca ds. politycznych, świetlica, hala stanowiska (inna dla każdego rodzaju jednostki), koszary, stołówka (jednostka karmi żołnierza), plac apelowy i wartownia.
* **Komenda MO** (przy Biurze Paszportowym, punkt `mo`): niebieski pas, kogut, Nysa MO i wnętrze (`k_*`): dyżurka, komendant, izba zatrzymań, zbrojownia, kancelaria, komitet PZPR, stołówka i wyjście. Cywil nadal załatwia tu paszport przy okienku (menu).
* **Zasady wejścia** (`Swiat.wejscieHook`, wywoływane z `wejdz()` w `gra.js`): żołnierz wchodzi do garnizonu, a do zakładu tylko gdy ma rozkaz (aktywne albo oferowane zadanie z miejscem `z_*`, albo flaga `wejscie_zaklad` w stanie); milicjant wchodzi do komendy, a do zakładu i garnizonu nie; cywil – do zakładu, a do garnizonu go nie wpuszczą.

## Poligon, plac ćwiczeń ZOMO i jednostka karna w Orzyszu (`swiat_poligon.js`)

Osobne, otwarte miejsca 3D, do których świat przenosi gracza, gdy silnik ustawi `lokacja_sluzby` ("poligon", "poligon_zomo", "karna"; powrót – przed bramę garnizonu albo komendy):
* **Poligon** (`p_*`): strzelnica z sylwetkami i wałem, obóz namiotowy (letni – większy), kuchnia polowa, namiot dowództwa, teren z okopami i lasem, brama z szlabanem.
* **Plac ćwiczeń ZOMO** (`zc_*`): szereg z tarczami, barykada, armatka wodna, manekiny, koszary odwodów.
* **Jednostka karna** (`o_*`): mur z wieżyczkami, blok cel, apel, kamieniołom, dowództwo.
* **Bez przepustki** (`st.przepustka`) brama poligonu i placu ZOMO nie puszcza; areszt i gotowość (`st.zamkniecie`) blokują wyjście z garnizonu.

## Konta graczy

Przy pierwszym uruchomieniu gra proponuje założenie konta (login + hasło). Można też grać jako gość.

* Konto zostaje w przeglądarce. Zapis gry i lista znajomych są zaszyfrowane hasłem (Argon2id + AES-256-GCM). Bez hasła nikt ich nie odczyta. **Hasła nie da się odzyskać.**
* Konto ma swój klucz Ed25519 i **kod znajomego** (np. `2ASJ-UEJZ-8MEG-SZUE`).
* **Znajomi**: Menu → Konto → Znajomi. Dodajcie się nawzajem kodami (albo z listy graczy w pokoju). Widać, kto ma teraz otwartą grę, a jednym przyciskiem zapraszasz znajomego do swojego pokoju.
* **Ranking**: majątek i liczba wykonanych zadań graczy z tego urządzenia, znajomych i ludzi z pokoju. Nie ma serwera, więc wyniki zgłaszają sami gracze – da się je podrasować.
* **Na inne urządzenie**: Menu → Konto → „Przenieś na inne urządzenie” (jednorazowy kod, ważny 3 minuty) albo „Pobierz kopię konta” (plik .json). Na drugim urządzeniu: ekran konta → „Przenieś konto”, potem logowanie tym samym hasłem.
* Gość może w każdej chwili założyć konto – bieżąca gra przechodzi na nie.



## Poligony, przepustki i jednostka karna (`zrodla_rust/src/poligon.rs`)

* **Żołnierz zawodowy:** co kwartał (luty, maj, listopad) poligon na 2 tygodnie, w sierpniu duży poligon letni na 4 tygodnie. **Funkcjonariusz MO:** ćwiczenia ZOMO (styczeń, kwiecień, lipiec, październik, 7 dni).
* Na poligonie są strzelania, marsze i ćwiczenia taktyczne z oceną. Za wynik jest dodatek do żołdu, ryzyko kontuzji i wpływ na awans: ocena ≥ 4,5 daje premię, ocena < 3 blokuje awans na ok. 9 miesięcy.
* **Przepustka** (dowódca): za ważne sprawy rodzinne, za dobrą opinię i stopień albo za flaszkę. Ważna do końca dnia. Bez niej brama jest zamknięta, a samowolka kończy się karą.
* **Drabinka kar** (`przewinienie`): nagana, areszt, jednostka karna w Orzyszu (28–37 dni, degradacja, 2 lata bez awansu), a przy dalszych przewinieniach wydalenie. MO dostaje areszt dyscyplinarny, a potem wydalenie.
* Poza poligonem służba jest wolna. Zamknięcie jest tylko w sytuacji krytycznej (gotowość bojowa w sierpniu 1980) albo za karę.
* **Kontrakt stanu dla świata 3D** (JSON z `stan()`): `lokacja_sluzby` (`""` | `poligon` | `poligon_zomo` | `karna`), `poligon_rodzaj` (`kwartalny` | `letni`), `przepustka` (bool), `zamkniecie` (`""` | `areszt` | `gotowosc`), `lokacja_nazwa`, `lokacja_opis`, `lokacja_do`. Akcje poligonu mają punkty `p_*`, `zc_*`, `o_*` w polu `gdzie`.

## Multiplayer

Otwórz **Menu → Gra z kolegami**:

* **Załóż pokój (hostuj)** daje 5-znakowy kod, np. `K7M2P`.
* Koledzy otwierają ten sam adres gry, wybierają **Dołącz** i wpisują kod.
* Widzicie się nawzajem na ulicach tego samego miasta. Czat pokazuje się w dymkach nad głowami.
* Gracze z kontem mają przy imieniu znaczek ✓ – imię, wiadomości i pożyczki są podpisane kluczem konta, więc nikt się pod nich nie podszyje. Gość ma dopisek „(gość)”.
* Pieniądze mogą sobie pożyczać tylko gracze z kontem.
* Połączenie idzie bezpośrednio między przeglądarkami (WebRTC przez darmowy serwer pośredniczący PeerJS). Nie potrzeba własnego serwera.
* Gospodarz musi mieć grę otwartą, póki inni grają. Do jednego pokoju wchodzi do 12 osób.
* Za bardzo restrykcyjnymi sieciami (niektóre sieci firmowe, część sieci komórkowych z „podwójnym NAT”) połączenie może się nie udać. Wtedy spróbujcie przez inną sieć albo Wi-Fi.

## Pliki

* `index.html` – strona gry, interfejs i style.
* `konfig.js` – skąd gra wczytuje biblioteki (tu: z folderu `biblioteki`).
* `grafika.js` – poprawne kolory (sRGB) dla całego świata.
* `swiat_*.js` – świat 3D (Three.js): osiedle, budynki, pojazdy, postacie, wnętrza, patrol MO, inni gracze. `swiat_f.js` scala statyczną geometrię i dopasowuje rozdzielczość do wydajności urządzenia. `swiat_g.js` – niebo, słońce, cienie, jakość grafiki; `swiat_h.js` – drzewa, trawa, pola, drogi za miastem; `swiat_i.js` – samochody i sylwetki przechodniów.
* `swiat_garnizon.js`, `swiat_komenda.js` – garnizon (na zewnątrz i w środku), komenda MO i zasady wejścia dla żołnierza, milicjanta i cywila.
* `gra.js` – interfejs, sterowanie, zadania, milicja, konta, znajomi, ranking, multiplayer.
* `silnik_wasm.js` – silnik gry (Rust → WebAssembly). Źródła i instrukcja budowania są w `zrodla_rust/`.
* `tekstury.js` – tekstury fotograficzne z ambientCG.com (licencja CC0), w formacie WebP.
* `biblioteki/` – Three.js r128, PeerJS 1.5.4 i czcionki Oswald / PT Serif. Licencje są w `biblioteki/LICENCJE`.

## Bezpieczeństwo

* Wszystkie skrypty i czcionki są serwowane z tego repozytorium. Gra nie wczytuje kodu z obcych serwerów (CDN) ani czcionek z Google Fonts, więc adresy IP graczy nie trafiają do Google.
* Strona ma politykę **Content-Security-Policy**: skrypty tylko z tej domeny, bez kodu wstrzykiwanego w HTML. Połączenia sieciowe są dozwolone tylko do serwera PeerJS.
* Dane od innych graczy (imię, czat, pozycja, pożyczki) są czyszczone i ograniczane: długość tekstu, zakres liczb, maks. 15 graczy, najwyżej 1 wiadomość na sekundę i 1 pożyczka na 10 s od jednego gracza.
* Wczytywany zapis gry jest sprawdzany (typy pól, rozmiar do 2 MB, próbny dzień gry). Uszkodzony albo spreparowany zapis jest odrzucany, a bieżąca gra zostaje nietknięta.
* Konta: hasło przechodzi przez Argon2id (ok. 20–40 ms na próbę, co spowalnia zgadywanie). Hasło nigdzie nie jest zapisywane. Szyfrogramy są związane z loginem i rodzajem danych, więc nie da się ich podmienić między kontami ani użyć zapisu gry jako listy znajomych.
* Multiplayer: tożsamość gracza jest podpisana razem z kodem pokoju i identyfikatorem połączenia. Podpisu nie da się przenieść do innego pokoju ani innego gracza. Pożyczka wymaga podpisu nadawcy, więc gospodarz pokoju nie podrobi przelewu.
* Znajomi: skrzynka odpowiada tylko osobom z listy znajomych, a zaproszenie musi być podpisane kluczem znajomego.
* Kod pokoju nie jest hasłem. Kto go zna, może dołączyć, więc podawaj go tylko znajomym.

Do grania potrzebny jest internet tylko w multiplayerze (serwer pośredniczący PeerJS). Grę dla jednej osoby wystarczy raz wczytać.
