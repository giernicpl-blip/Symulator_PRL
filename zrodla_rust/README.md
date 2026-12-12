# Silnik gry – Rust

Cała logika gry (kalendarz 1976–1989, ceny, kartki, kolejki, praca, urzędy, podróże, milicja, wydarzenia historyczne)
oraz kryptografia kont. Kompiluje się do WebAssembly (`silnik_wasm.js`, ~300 KB po kompresji) i działa w przeglądarce bez serwera.

## Moduły (`src/`)

* `los.rs` – generator liczb losowych (Mersenne Twister) zgodny co do bitu z modułem `random` Pythona.
* `narz.rs` – daty, święta, formatowanie kwot i zaokrąglanie jak w Pythonie.
* `dane.rs` + `dane/dane.json` – towary, sklepy, kartki, miasta, samochody, odległości, pociągi.
* `gra.rs` – stan gry, sklepy, kolejki, ceny.
* `dzien.rs`, `historia.rs`, `losowe.rs` – upływ czasu, wydarzenia historyczne i losowe.
* `akcje.rs`, `akcje2.rs`, `podroze.rs`, `milicja.rs` – wszystko, co gracz może zrobić.
* `most.rs` – API dla interfejsu (nowa gra, zapis/wczytanie z walidacją, dialogi, stan).
* `zadania.rs` – misje fabularne (8, od pierwszej dniówki do 1989) i zadania poboczne (18 zleceń rodziny, sąsiadów i kolegów): etapy, liczniki, terminy, nagrody, powtarzalne zlecenia.
* `fuchy.rs` – kolega z wydziału: rozmowy, papierosy/flaszka dla niego i fuchy zlecane mu na zakładowej maszynie (podział zarobku, wpadki u mistrza, „sypanie”, kradzież materiału → MO).
* `zadania_gen.rs` + `dane/fabula.txt`, `dane/poboczne_*.txt` – 100 misji Kroniki z wyborem dobro/zło i 300 zleceń z puli, czytane z plików tekstowych (format: `dane/ZADANIA.md`).
* `konta.rs` – konta graczy: Argon2id (hasło → klucz), AES-256-GCM (zapis gry, znajomi), Ed25519 (podpisy w multiplayerze).
* `wasm.rs` – jedno wejście `prl_wywolaj` (JSON `{"f": nazwa, "a": [argumenty]}`) i bufor wyniku.

## Budowanie

```sh
rustup target add wasm32-unknown-unknown
./zbuduj.sh            # tworzy ../silnik_wasm.js
cargo test --lib       # testy kont i zadań
cargo run --release --bin zadania_bot 5 Radom   # automatyczny gracz z zadaniami, cała gra 1976–1989
BOT_LOG=1 cargo run --release --bin zadania_bot 5 Radom   # to samo z dziennikiem gry (BOT_KASA=1 – bilans pieniędzy)
```

## Zgodność z wersją w Pythonie

Silnik powstał przez przepisanie `silnik.py`. Program `src/bin/diff.rs` gra automatycznie (te same decyzje co skrypt w Pythonie)
i wypisuje dziennik gry. Porównanie 24 pełnych gier 1976–1989 (6 ziaren × 4 miasta) oraz kilkunastu krótszych dało identyczne
dzienniki co do linii. Przy uruchomieniu `diff` włącza się tryb zgodności (`ZGODNOSC`), który odtwarza też błędy oryginału;
zadania są wtedy wyłączone. W grze błędy oryginału są poprawione (np. Marynarz w Gdańsku, sklep górniczy w Katowicach i Radoskór w Radomiu były w Pythonie zawsze zablokowane).
