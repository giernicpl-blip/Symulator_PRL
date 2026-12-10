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
* `swiat_*.js` – świat 3D (Three.js): osiedle, budynki, pojazdy, postacie, wnętrza, patrol MO, inni gracze.
* `gra.js` – interfejs, sterowanie, milicja, multiplayer.
* `silnik_py.js` – silnik gry w Pythonie (uruchamiany w przeglądarce przez Pyodide). Czytelna wersja jest w `zrodla_python/silnik.py`.
* `tekstury.js` – tekstury fotograficzne z ambientCG.com (licencja CC0).

Gra pobiera Three.js (cdnjs), Pyodide (jsDelivr) i PeerJS (jsDelivr) z sieci, więc do grania potrzebny jest internet.
