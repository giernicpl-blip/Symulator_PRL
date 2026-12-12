# Zadania w plikach tekstowych

`fabula.txt` – 100 misji „Kroniki 1976–1989” (każda kończy się wyborem: dobra albo zła strona),
`poboczne_1.txt` … `poboczne_3.txt` – 300 zadań pobocznych,
`wojsko_fabula.txt`, `wojsko_poboczne.txt` – misje i zlecenia żołnierza zawodowego (`?: zolnierz`),
`mo_fabula.txt`, `mo_poboczne.txt` – misje i zlecenia funkcjonariusza MO (`?: mo`). Pliki są wkompilowane w silnik (`src/zadania_gen.rs`),
więc po zmianie trzeba przebudować WASM (`./zbuduj.sh`). `cargo test --lib` sprawdza poprawność plików
(miejsca, towary, efekty, daty, odmianę), a `cargo run --release --bin zadania_bot 5 Radom` – czy da się w to grać.

Linie zaczynające się od `//` to komentarze. Każde zadanie zaczyna się nagłówkiem `# …`, potem linie `klucz: wartość`.

## Misja Kroniki

```
# f001 | 1976-01-12 | Majster Kowalczyk | z_stanowisko | Norma na papierze
W: wstęp (co się dzieje)
P: dniowki 2                      (opcjonalnie: etap przygotowawczy)
D: wodka 1                        (opcjonalnie: co trzeba oddać na miejscu)
A: Wypełnij kartę pracy           (nazwa akcji na miejscu – bez odmiany)
Q: pytanie przy wyborze
+: odpowiedź dobra | co się dzieje | efekty
-: odpowiedź zła | co się dzieje | efekty
N: efekty wspólne                 (opcjonalnie)
?: praca                          (opcjonalnie: warunki)
```

Data to początek misji. Misja startuje sama, gdy poprzednia jest zakończona,
i trwa najdłużej do startu misji o dwie dalej (co najmniej 60 dni). Kto nie zdąży – misja przepada, Kronika idzie dalej.

**Ścieżki.** Każda ścieżka gracza (cywil, żołnierz, funkcjonariusz MO) ma własny łańcuch Kroniki: „poprzednia” i „o dwie dalej” liczy się
tylko wśród misji, które ta ścieżka może dostać, więc misje zakładowe nie blokują wojska ani MO. Pliki z misjami łączą się po datach
(przy tej samej dacie – po identyfikatorze); w obrębie jednej ścieżki daty muszą rosnąć. Identyfikatory: `f001–f100` wspólne i cywilne,
`f101–f199` wojsko, `f201–f299` MO. To, na których ścieżkach pojawia się misja, wynika z warunków i miejsca (loader wylicza maskę):

| co | kto dostaje |
|---|---|
| brak warunków ścieżki, miejsce zwykłe (miasto, mieszkanie) | wszyscy |
| `?: cywil`, `?: praca`, miejsce `z_…` bez `rozkaz_zaklad` | tylko cywil (miejsca `z_…` wymagają jawnego `?: cywil` albo `?: praca`) |
| `?: zolnierz` albo miejsce `g_…` | tylko żołnierz |
| `?: mo` albo miejsce `k_…` | tylko funkcjonariusz MO |
| `?: sluzba` | żołnierz albo MO |
| `?: nie_mo` | cywil i żołnierz (tam, gdzie milicjant stałby po drugiej stronie biurka) |
| miejsce `z_…` z `?: rozkaz_zaklad` (+ `zolnierz`, `mo` albo `sluzba`) | misja „z rozkazu”: służbowy wypad do fabryki |

**Misje „z rozkazu do fabryki”.** Zwykły żołnierz i milicjant do zakładu nie wchodzą. Wyjątek to misja z miejscem `z_…` i warunkiem `rozkaz_zaklad`
(np. odbiór partii w magazynie, strajkująca brama, komisarz wojskowy). Gdy taka misja jest przyjęta, `zadania_gen::rozkaz_zaklad_aktywny(g)`
daje prawdę, a `rozkazy_zaklad(g)` – listę miejsc (np. `z_brama`); po wykonaniu misji znowu jest fałsz. Świat 3D ma wtedy wpuścić gracza
do fabryki (portier/wartownik), a poza misją trzymać bramę zamkniętą.

## Zadanie poboczne

```
# p001 | Pani Weronika z czwartego | blok | Mleko dla wnuczki | 1976-1989 | 1-12 | 7 | 150
W: wstęp
P: …        (opcjonalnie)
D: towar mleko 2
A: Zanieś mleko pani Weronice
K: co się dzieje po wykonaniu
N: k+20 z+2 n+2
?: rodzice  (opcjonalnie)
```

Kolejno: id, zleceniodawca, miejsce, tytuł, lata (np. `1982-1983` albo `1986`), miesiące (`12`, `5-9`, a `10-3` to od października do marca),
termin w dniach od przyjęcia, co ile dni wraca (0 – jednorazowe; powtarzalne wracają najwcześniej po 300 dniach).
Naraz czekają najwyżej 3 zlecenia, nowe pojawia się najwcześniej co 3 dni, a nieprzyjęte znika po 21 dniach.

## Słowniki

* **Miejsca:** (patrz też niżej) `blok blok2 lawka garaze park dzialki kosciol poczta pko spoldzielnia polmozbyt spozywczy miesny rybny monopolowy apteka kiosk bazar pewex dt bar restauracja kino domkultury urzad mo przychodnia pks gielda m_kuchnia m_lazienka m_drzwi m_tv m_meblosc m_wersalka z_kierownik z_pop z_swietlica z_stanowisko z_kadry z_magazyn z_rada z_brama` (miejsca `z_…` – tylko dla cywila w pracy, żołnierz i milicjant wchodzą tam wyłącznie w misji z warunkiem `rozkaz_zaklad`). Miejsca garnizonu `g_kancelaria g_dowodca g_kwatermistrz g_pop g_swietlica g_stolowka g_koszary g_stanowisko g_plac g_brama` – tylko dla żołnierza; miejsca komendy MO `k_dyzurka k_naczelnik k_izba k_bron k_kancelaria k_pop k_stolowka k_brama` – tylko dla funkcjonariusza. Warunek `praca` oznacza teraz cywila w pracy.
* **P:** `dniowki N`, `kolejka H` (godziny w kolejkach), `dni N`, `znajomosci X`, `reputacja X`, `ma TOWAR N`, `akcja FRAGMENT N | opis` (fragment nazwy akcji z gry, np. `Kino`, `Msza`, `Wolna Europa`). Po `|` można podać własny opis celu.
* **D:** `towar TOWAR N`, `wodka N` (Czysta albo Wyborowa), `czas H`, `placi KWOTA` (zł z 1976 r.), `nic`.
* **Efekty:** `n` nastrój, `zd` zdrowie, `r` reputacja, `z` znajomości, `o` opozycja, `sb` uwaga SB, `k` pieniądze (zł z 1976 r. – rosną z inflacją), `$` dolary, `t:TOWAR+N`. Np. `k+250 r+2 n-2 t:mieso+1`.
* **Warunki (?):** `cywil zolnierz mo nie_mo sluzba rozkaz_zaklad praca rodzice wlasne auto partia niepartia solidarnosc opozycja stan nietw malzonek dzialka telefon`.
* **Odmiana:** `{zrobił/zrobiła}` – forma dla mężczyzny/kobiety, `{imie}` – imię gracza. Działa w W:, K:, Q: i odpowiedziach.
* **Wariant wg ścieżki:** `{@w zakładzie/w jednostce/w komendzie}` – trzy formy: cywil / żołnierz / milicjant (zawsze dokładnie trzy). Dzięki temu wspólna misja
  o „kierowniku” albo „premii” brzmi sensownie także w mundurze. Działa tam, gdzie odmiana płci.
* **Efekty a balans:** Kronika daje opozycję najwyżej ±2, zlecenia wcale (opozycja ≥ 8 uruchamia losowe podrzucanie bibuły i internowanie).
