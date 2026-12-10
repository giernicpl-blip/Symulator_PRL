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
* `konta.rs` – konta graczy: Argon2id (hasło → klucz), AES-256-GCM (zapis gry, znajomi), Ed25519 (podpisy w multiplayerze).
* `wasm.rs` – jedno wejście `prl_wywolaj` (JSON `{"f": nazwa, "a": [argumenty]}`) i bufor wyniku.

## Budowanie

```sh
rustup target add wasm32-unknown-unknown
./zbuduj.sh            # tworzy ../silnik_wasm.js
cargo test --lib       # test kont (szyfrowanie, podpisy, złe hasło)
```

## Zgodność z wersją w Pythonie

Silnik powstał przez przepisanie `silnik.py`. Program `src/bin/diff.rs` gra automatycznie (te same decyzje co skrypt w Pythonie)
i wypisuje dziennik gry. Porównanie 24 pełnych gier 1976–1989 (6 ziaren × 4 miasta) oraz kilkunastu krótszych dało identyczne
dzienniki co do linii. Przy uruchomieniu `diff` włącza się tryb zgodności (`ZGODNOSC`), który odtwarza też błędy oryginału;
w grze są one poprawione (np. Marynarz w Gdańsku, sklep górniczy w Katowicach i Radoskór w Radomiu były w Pythonie zawsze zablokowane).
