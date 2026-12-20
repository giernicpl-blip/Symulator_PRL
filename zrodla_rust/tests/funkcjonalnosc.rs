//! Testy funkcjonalne gry: przechodzą przez ten sam most (`most::*`), którego używa przeglądarka.
//! Każdy test działa w osobnym wątku, a stan gry jest per wątek – testy się nie przeszkadzają.
use serde_json::Value;
use silnik_rs::most;

const MIASTA: [&str; 4] = ["Radom", "Gdańsk", "Katowice", "Warszawa"];

fn j(s: String) -> Value { serde_json::from_str(&s).expect("poprawny JSON") }
fn stan() -> Value { j(most::stan()) }
fn liczba(st: &Value, k: &str) -> f64 { st["paski"][k].as_f64().unwrap() }
fn gotowka(st: &Value) -> f64 { st["gotowka_n"].as_f64().unwrap() }

/// Odpowiada na pytania gry (wybór → pierwsza opcja, liczba → minimum), aż akcja się skończy.
fn dokoncz(mut r: Value) -> Value {
    let mut n = 0;
    while r.get("pyt").is_some() {
        n += 1;
        assert!(n < 200, "pytania bez końca");
        let p = &r["pyt"];
        let v = if p["typ"] == "wybor" { Some(0) } else { p["min"].as_i64() };
        r = j(most::odpowiedz(v));
    }
    r
}
fn akcja_idx(st: &Value, prefiks: &str) -> Option<(i64, bool)> {
    st["akcje"].as_array().unwrap().iter()
        .find(|a| a["nazwa"].as_str().unwrap().starts_with(prefiks))
        .map(|a| (a["i"].as_i64().unwrap(), a["ok"].as_bool().unwrap()))
}
fn wykonaj(prefiks: &str) -> Value {
    let st = stan();
    let (i, ok) = akcja_idx(&st, prefiks).unwrap_or_else(|| panic!("brak akcji „{}”", prefiks));
    assert!(ok, "akcja „{}” niedostępna", prefiks);
    let nazwa = st["akcje"][i as usize]["nazwa"].as_str().unwrap().to_string();
    dokoncz(j(most::start("akcja", i, &nazwa)))
}
fn dzien() -> Value { dokoncz(j(most::start("dzien", 0, ""))) }
fn nowa(miasto: &str, ziarno: u64) { most::nowa_gra("Tester", "M", miasto, false, ziarno, false, 0).unwrap(); }

/// Prosty bot: w trakcie dnia je, odpoczywa gdy chory, i przechodzi do następnego dnia.
fn przezyj_dni(n: usize) {
    for _ in 0..n {
        let st = stan();
        if st["koniec"] == true { return; }
        if st["jedzenie_dni"].as_f64().unwrap() < 3.0 {
            let ok = st["akcje"].as_array().unwrap().iter()
                .find(|a| a["ok"] == true && a["nazwa"].as_str().unwrap().starts_with("Obiad w barze")).cloned();
            if let Some(a) = ok { dokoncz(j(most::start("akcja", a["i"].as_i64().unwrap(), a["nazwa"].as_str().unwrap()))); }
        }
        dzien();
    }
}

// ------------------------------------------------------------------ nowa gra
#[test]
fn nowa_gra_w_kazdym_miescie_ma_sensowny_start() {
    for m in MIASTA {
        let opis = most::nowa_gra("Anna", "K", m, true, 7, false, 0).unwrap();
        assert!(!opis.is_empty(), "{m}: pusty opis");
        let st = stan();
        assert_eq!(st["miasto"], m);
        assert_eq!(st["rok"], 1976);
        assert_eq!(st["mies"], 1);
        assert_eq!(st["zatrudniony"], true);
        assert_eq!(st["koniec"], false);
        assert_eq!(st["wojsko"], false);
        assert_eq!(st["milicja"], false);
        assert_eq!(st["palacz"], true);
        assert!(gotowka(&st) > 1000.0 && gotowka(&st) < 3000.0, "{m}: gotówka {}", gotowka(&st));
        assert!(!st["akcje"].as_array().unwrap().is_empty());
        assert!(!st["dziennik"].as_array().unwrap().is_empty(), "{m}: brak powitania w dzienniku");
        for k in ["zdrowie", "nastroj", "reputacja"] { let v = liczba(&st, k); assert!((0.0..=100.0).contains(&v), "{m}: {k}={v}"); }
    }
}

#[test]
fn nowa_gra_odrzuca_nieznane_miasto_i_czysci_imie() {
    assert!(most::nowa_gra("X", "M", "Atlantyda", false, 1, false, 0).is_err());
    most::nowa_gra("   ", "M", "Radom", false, 1, false, 0).unwrap();
    assert_eq!(stan()["imie"], "Jan Kowalski", "puste imię → domyślne");
    most::nowa_gra(&"ą".repeat(100), "M", "Radom", false, 1, false, 0).unwrap();
    assert_eq!(stan()["imie"].as_str().unwrap().chars().count(), 40, "imię ucięte do 40 znaków");
    most::nowa_gra("Ewa", "Q", "Radom", false, 1, false, 0).unwrap();
    assert_eq!(stan()["plec"], "M", "nieznana płeć → M");
}

#[test]
fn lista_miast_zawiera_garnizony() {
    let m = j(most::miasta());
    for k in MIASTA {
        assert!(m[k]["garnizony"].as_array().map(|a| !a.is_empty()).unwrap_or(false), "{k}: brak garnizonów");
        assert!(m[k]["pensja"].is_string());
    }
}

// ------------------------------------------------------------------ upływ czasu
#[test]
fn dzien_przesuwa_date_o_jeden() {
    nowa("Radom", 3);
    let d0 = stan()["data"].as_str().unwrap().to_string();
    dzien();
    let st = stan();
    assert_ne!(st["data"].as_str().unwrap(), d0);
    assert_eq!(st["dzien_m"], 6, "5 → 6 stycznia");
    assert_eq!(st["godz"].as_str().unwrap().len() >= 4, true);
}

#[test]
fn rok_1976_mija_a_wskazniki_zostaja_w_granicach() {
    nowa("Gdańsk", 11);
    for _ in 0..360 {
        let st = stan();
        if st["koniec"] == true { break; }
        przezyj_dni(1);
        let st = stan();
        for k in ["zdrowie", "nastroj", "reputacja", "znajomosci"] {
            let v = liczba(&st, k);
            assert!((0.0..=100.0).contains(&v), "{} {k}={v}", st["data"]);
        }
        assert!(gotowka(&st).is_finite());
    }
}

#[test]
fn kalendarz_stan_wojenny_i_legalna_solidarnosc() {
    nowa("Warszawa", 5);
    let mut zapis = j(most::zapisz());
    // 1 grudnia 1981 – przed stanem wojennym, „Solidarność” legalna
    zapis["dzien"] = Value::from(ord_dnia(&zapis, 1981, 12, 1));
    most::wczytaj(&zapis.to_string()).expect("zapis z 1981 do wczytania");
    let st = stan();
    assert_eq!(st["rok"], 1981);
    assert_eq!(st["stan_wojenny"], false);
    assert_eq!(st["solidarnosc_legalna"], true);
    for _ in 0..13 { if stan()["koniec"] == true { break; } dzien(); }
    let st = stan();
    if st["koniec"] == false && st["dzien_m"].as_i64() == Some(14) {
        assert_eq!(st["stan_wojenny"], true, "po 13 XII 1981");
        assert_eq!(st["solidarnosc_legalna"], false);
    }
}

/// Numer dnia dla daty – wyznaczany przez wczytanie zapisu z przesunięciem o znaną liczbę dni.
fn ord_dnia(zapis: &Value, y: i64, m: i64, d: i64) -> i64 {
    // 5.01.1976 to dzien zapisu początkowego; liczymy odległość metodą dni cywilnych
    fn dni(y: i64, m: i64, d: i64) -> i64 {
        let (y, m) = if m <= 2 { (y - 1, m + 12) } else { (y, m) };
        365 * y + y / 4 - y / 100 + y / 400 + (153 * (m - 3) + 2) / 5 + d
    }
    zapis["dzien"].as_i64().unwrap() + dni(y, m, d) - dni(1976, 1, 5)
}

// ------------------------------------------------------------------ determinizm
#[test]
fn to_samo_ziarno_daje_te_sama_gre() {
    let przebieg = |z| { nowa("Katowice", z); przezyj_dni(40); (most::zapisz(), stan()["gotowka_n"].clone()) };
    let (a, ga) = przebieg(42);
    let (b, gb) = przebieg(42);
    assert_eq!(ga, gb);
    assert_eq!(a, b, "ten sam zapis po 40 dniach");
    let (c, _) = przebieg(43);
    assert_ne!(a, c, "inne ziarno → inna gra");
}

// ------------------------------------------------------------------ zapis i wczytanie
#[test]
fn zapis_i_wczytanie_zachowuja_stan() {
    nowa("Radom", 9);
    przezyj_dni(20);
    let przed = stan();
    let zapis = most::zapisz();
    nowa("Gdańsk", 1); // inna gra w międzyczasie
    most::wczytaj(&zapis).expect("wczytanie własnego zapisu");
    let po = stan();
    for k in ["miasto", "data", "gotowka_n", "pko", "urlop", "stanowisko", "imie"] { assert_eq!(przed[k], po[k], "pole {k}"); }
    // wczytana gra gra się dalej
    przezyj_dni(5);
    assert_ne!(stan()["data"], po["data"]);
}

#[test]
fn wczytanie_odrzuca_smieci() {
    nowa("Radom", 2);
    let dobry = most::zapisz();
    assert!(most::wczytaj("to nie json").is_err());
    assert!(most::wczytaj("[]").is_err());
    assert!(most::wczytaj("{}").is_err() || stan()["miasto"] == "Radom");
    assert!(most::wczytaj(&"x".repeat(most::MAX_ZAPIS + 1)).is_err());
    let mut z = j(dobry.clone());
    z["miasto"] = Value::from("Atlantyda");
    assert!(most::wczytaj(&z.to_string()).is_err(), "nieznane miasto");
    let mut z = j(dobry.clone());
    z["dzien"] = Value::from(1);
    assert!(most::wczytaj(&z.to_string()).is_err(), "data sprzed początku gry");
    let mut z = j(dobry.clone());
    z["ekw"]["nieistniejacy_towar"] = Value::from(3);
    assert!(most::wczytaj(&z.to_string()).is_err(), "nieznany towar");
    let mut z = j(dobry.clone());
    z["imie"] = Value::from("");
    assert!(most::wczytaj(&z.to_string()).is_err(), "puste imię");
    // po odrzuceniach aktualna gra dalej działa
    assert_eq!(stan()["miasto"], "Radom");
    most::wczytaj(&dobry).expect("poprawny zapis nadal się wczytuje");
}

#[test]
fn wczytanie_naprawia_sprzeczna_sluzbe() {
    nowa("Radom", 4);
    let mut z = j(most::zapisz());
    z["wojsko"] = Value::from(true);
    z["milicja"] = Value::from(true);
    z["garnizon"] = Value::from(999);
    most::wczytaj(&z.to_string()).expect("zapis naprawialny");
    let st = stan();
    assert!(!(st["wojsko"] == true && st["milicja"] == true), "żołnierz i milicjant naraz");
    assert!(st["garnizon_id"].as_i64().unwrap() < 20);
}

// ------------------------------------------------------------------ sklepy i towary
#[test]
fn zakup_w_sklepie_zmniejsza_gotowke_i_zwieksza_zapas() {
    nowa("Radom", 8);
    // sklep spożywczy: sesja otwiera się po wyborze akcji
    let r = wykonaj("Sklep spożywczy");
    assert!(r.get("gotowe").is_some());
    let st = stan();
    assert!(st["sklep"].is_object(), "sesja sklepu otwarta");
    assert!(st["sklep"]["sid"].is_string());
    let towary = st["sklep"]["towary"].as_array().unwrap();
    assert!(!towary.is_empty());
    let g0 = gotowka(&st);
    let t = towary.iter().find(|t| t["tid"] == "cukier").or(towary.first()).unwrap();
    let tid = t["tid"].as_str().unwrap().to_string();
    let r = j(most::sklep_kup(&tid, 1));
    most::sklep_wyjdz();
    let st2 = stan();
    if r["ok"] == true {
        assert!(gotowka(&st2) < g0, "zakup powinien kosztować");
    }
    assert!(st2["sklep"].is_null(), "sklep zamknięty po wyjściu");
    // poza sesją zakup jest niemożliwy
    assert_eq!(j(most::sklep_kup(&tid, 1))["ok"], false);
    assert_eq!(j(most::sklep_kup("nie_ma_takiego", 1))["ok"], false);
}

#[test]
fn bez_pieniedzy_nic_sie_nie_kupi() {
    nowa("Radom", 6);
    let mut z = j(most::zapisz());
    z["gotowka"] = Value::from(0.0);
    most::wczytaj(&z.to_string()).unwrap();
    wykonaj("Sklep spożywczy");
    let st = stan();
    let towary = st["sklep"]["towary"].as_array().unwrap().clone();
    for t in towary.iter().take(3) {
        let r = j(most::sklep_kup(t["tid"].as_str().unwrap(), 1));
        assert_eq!(r["ok"], false, "kupno bez pieniędzy: {}", t["tid"]);
    }
    most::sklep_wyjdz();
    assert!(gotowka(&stan()) >= 0.0);
}

// ------------------------------------------------------------------ akcje
#[test]
fn niedostepna_akcja_nie_zmienia_stanu_tylko_wyjasnia() {
    nowa("Radom", 12);
    let st = stan();
    let a = st["akcje"].as_array().unwrap().iter().find(|a| a["ok"] == false).expect("jakaś niedostępna akcja");
    assert!(!a["powod"].as_str().unwrap().is_empty(), "niedostępna akcja musi mieć powód");
    let (g0, h0) = (gotowka(&st), st["godz"].clone());
    dokoncz(j(most::start("akcja", a["i"].as_i64().unwrap(), a["nazwa"].as_str().unwrap())));
    let st2 = stan();
    assert_eq!(gotowka(&st2), g0);
    assert_eq!(st2["godz"], h0);
    // nieistniejąca akcja – bez paniki
    dokoncz(j(most::start("akcja", 9999, "Takiej sprawy nie ma")));
    dokoncz(j(most::start("nieznany_typ", 0, "")));
}

#[test]
fn odpoczynek_zuzywa_czas_i_poprawia_samopoczucie() {
    nowa("Radom", 14);
    let mut z = j(most::zapisz());
    z["zdrowie"] = Value::from(40.0);
    z["godzina"] = Value::from(15.0);
    most::wczytaj(&z.to_string()).unwrap();
    let przed = stan();
    wykonaj("Odpoczynek");
    let po = stan();
    assert!(liczba(&po, "zdrowie") >= liczba(&przed, "zdrowie"), "odpoczynek nie szkodzi");
    assert!(po["godzina"].as_f64().unwrap() > przed["godzina"].as_f64().unwrap(), "czas płynie");
}

#[test]
fn urlop_zmniejsza_pule_urlopowa() {
    nowa("Radom", 15);
    let u0 = stan()["urlop"].as_i64().unwrap();
    wykonaj("Weź dziś dzień urlopu");
    dzien();
    assert!(stan()["urlop"].as_i64().unwrap() <= u0);
}

// ------------------------------------------------------------------ pożyczki multiplayer
#[test]
fn pozyczki_zmieniaja_gotowke_i_odrzucaja_bzdury() {
    nowa("Radom", 16);
    let g0 = gotowka(&stan());
    dokoncz(j(most::start("mp_daj", 0, "100|Kolega")));
    let g1 = gotowka(&stan());
    assert_eq!(g1, g0 - 100.0);
    dokoncz(j(most::start("mp_dostan", 0, "250|Kolega")));
    assert_eq!(gotowka(&stan()), g1 + 250.0);
    // za duża pożyczka, ujemna, zero, NaN, nieliczba – gotówka bez zmian
    let g2 = gotowka(&stan());
    for k in ["1000000000", "-50", "0", "NaN", "abc", "inf", ""] {
        dokoncz(j(most::start("mp_daj", 0, &format!("{k}|X"))));
        dokoncz(j(most::start("mp_dostan", 0, &format!("{k}|X"))));
        let g = gotowka(&stan());
        assert!(g.is_finite(), "{k}");
        assert!(g <= g2 + 50000.0 && g >= g2 - 1e-9, "kwota „{k}” zmieniła gotówkę: {g2} → {g}");
    }
    assert_eq!(most::kwota("NaN"), 0.0);
    assert_eq!(most::kwota("-5"), 0.0);
    assert!(most::kwota("99999999") <= 50000.0, "limit pojedynczej pożyczki");
}

// ------------------------------------------------------------------ wojsko
#[test]
fn zolnierz_zawodowy_startuje_w_kazdym_garnizonie() {
    for m in MIASTA {
        let ng = j(most::miasta())[m]["garnizony"].as_array().unwrap().len() as i64;
        for gar in 0..ng {
            most::nowa_gra("Szeregowy", "M", m, false, 3, true, gar).unwrap();
            let st = stan();
            assert_eq!(st["wojsko"], true, "{m}/{gar}");
            assert_eq!(st["garnizon_id"], gar);
            assert!(!st["stopien"].as_str().unwrap().is_empty());
            przezyj_dni(10);
        }
    }
    // numer garnizonu spoza zakresu jest przycinany
    most::nowa_gra("X", "M", "Radom", false, 3, true, 999).unwrap();
    assert!(stan()["garnizon_id"].as_i64().unwrap() < 20);
    most::nowa_gra("X", "M", "Radom", false, 3, true, -5).unwrap();
    assert_eq!(stan()["garnizon_id"], 0);
}

// ------------------------------------------------------------------ zadania i podsumowanie
#[test]
fn zadania_poboczne_mozna_porzucic() {
    nowa("Radom", 17);
    przezyj_dni(30);
    let st = stan();
    for z in st["zadania"].as_array().unwrap() {
        let id = z["id"].as_str().unwrap();
        let porzucalne = z["stan"] == "aktywne" && z["glowna"] == false;
        assert_eq!(j(most::zadanie_porzuc(id))["ok"], porzucalne, "zadanie {id} ({})", z["stan"]);
        if porzucalne {
            let po = stan();
            let z2 = po["zadania"].as_array().unwrap().iter().find(|x| x["id"] == z["id"]).unwrap();
            assert_eq!(z2["stan"], "porzucone");
            assert_eq!(j(most::zadanie_porzuc(id))["ok"], false, "drugi raz nie wolno");
        }
    }
    assert_eq!(j(most::zadanie_porzuc("nie_ma_takiego"))["ok"], false);
}

#[test]
fn podsumowanie_i_pomoc_nie_sa_puste() {
    nowa("Radom", 18);
    przezyj_dni(3);
    let p = j(most::podsumowanie());
    assert!(p.as_array().unwrap().len() == 2);
    assert!(!most::pomoc().is_empty());
    let m = j(most::majatek());
    assert_eq!(m["miasto"], "Radom");
    assert!(m["usd"].as_f64().unwrap().is_finite());
    assert!(m["dni"].as_i64().unwrap() >= 3);
}

// ------------------------------------------------------------------ cała gra
#[test]
fn bot_dochodzi_do_konca_gry_na_kilku_ziarnach() {
    // Pełna kariera 1976–1989 dla kilku ziaren; gra musi się skończyć bez zawieszenia i paniki.
    for (m, z) in [("Radom", 1u64), ("Gdańsk", 2), ("Katowice", 3), ("Warszawa", 4)] {
        nowa(m, z);
        let mut kroki = 0;
        loop {
            kroki += 1;
            assert!(kroki < 6000, "{m}/{z}: gra się nie kończy");
            let st = stan();
            if st["koniec"] == true { break; }
            przezyj_dni(1);
        }
        let p = j(most::podsumowanie());
        assert!(!p[0].as_str().unwrap_or("").is_empty() || !p[1].as_str().unwrap_or("").is_empty(), "{m}/{z}: brak podsumowania");
    }
}
