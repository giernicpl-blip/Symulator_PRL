# Symulator PRL 3D (1976–1989)

Gra przeglądarkowa 3D z widokiem z pierwszej osoby. Chodzisz po osiedlu z wielkiej płyty, stoisz w kolejkach, kupujesz na kartki, pracujesz w zakładzie, jeździsz do innych miast i uważasz na milicję. Możesz też grać z kolegami (multiplayer).



## Multiplayer

Otwórz **Menu → Gra z kolegami**:

* **Załóż pokój (hostuj)** daje 5-znakowy kod, np. `K7M2P`.
* Koledzy otwierają ten sam adres gry, wybierają **Dołącz** i wpisują kod.
* Widzicie się nawzajem na ulicach tego samego miasta. Czat pokazuje się w dymkach nad głowami, a pieniądze możecie sobie pożyczać.
* Połączenie idzie bezpośrednio między przeglądarkami (WebRTC przez darmowy serwer pośredniczący PeerJS). Nie potrzeba własnego serwera.
* Gospodarz musi mieć grę otwartą, póki inni grają. Do jednego pokoju wchodzi do 12 osób.
* Za bardzo restrykcyjnymi sieciami (niektóre sieci firmowe, część sieci komórkowych z „podwójnym NAT”) połączenie może się nie udać. Wtedy spróbujcie przez inną sieć albo Wi-Fi.

## Pliki

* `index.html` – strona gry, interfejs i style.
* `konfig.js` – skąd gra wczytuje biblioteki (tu: z folderu `biblioteki`).
* `swiat_*.js` – świat 3D (Three.js): osiedle, budynki, pojazdy, postacie, wnętrza, patrol MO, inni gracze. `swiat_f.js` scala statyczną geometrię i dopasowuje rozdzielczość do wydajności urządzenia.
* `gra.js` – interfejs, sterowanie, milicja, multiplayer.
* `silnik_py.js` – silnik gry w Pythonie (uruchamiany w przeglądarce przez Pyodide). Czytelna wersja jest w `zrodla_python/silnik.py`.
* `tekstury.js` – tekstury fotograficzne z ambientCG.com (licencja CC0), w formacie WebP.
* `biblioteki/` – Three.js r128, Pyodide 0.27.2, PeerJS 1.5.4 i czcionki Oswald / PT Serif. Licencje są w `biblioteki/LICENCJE`.

## Bezpieczeństwo

* Wszystkie skrypty i czcionki są serwowane z tego repozytorium. Gra nie wczytuje kodu z obcych serwerów (CDN) ani czcionek z Google Fonts, więc adresy IP graczy nie trafiają do Google.
* Strona ma politykę **Content-Security-Policy**: skrypty tylko z tej domeny, bez kodu wstrzykiwanego w HTML. Połączenia sieciowe są dozwolone tylko do serwera PeerJS.
* Dane od innych graczy (imię, czat, pozycja, pożyczki) są czyszczone i ograniczane: długość tekstu, zakres liczb, maks. 15 graczy, najwyżej 1 wiadomość na sekundę i 1 pożyczka na 10 s od jednego gracza.
* Wczytywany zapis gry jest sprawdzany (typy pól, rozmiar do 2 MB, próbny dzień gry). Uszkodzony albo spreparowany zapis jest odrzucany, a bieżąca gra zostaje nietknięta.
* Kod pokoju nie jest hasłem. Kto go zna, może dołączyć, więc podawaj go tylko znajomym.

Do grania potrzebny jest internet tylko w multiplayerze (serwer pośredniczący PeerJS). Grę dla jednej osoby wystarczy raz wczytać.
