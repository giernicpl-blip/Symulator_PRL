//! Automatyczny gracz z włączonymi zadaniami: cała gra 1976–1989, zapis/wczytanie co jakiś czas.
//! Sprawdza, że zadania nie psują gry (brak paniki, brak zawieszeń) i ile z nich bot wykona.
use serde_json::Value;
use silnik_rs::most;

struct Lcg(u64);
impl Lcg { fn n(&mut self) -> u64 { self.0 = self.0.wrapping_mul(6364136223846793005).wrapping_add(1442695040888963407); self.0 >> 33 } }

fn main() {
    let a: Vec<String> = std::env::args().collect();
    let ziarno: u64 = a[1].parse().unwrap();
    let miasto = a.get(2).cloned().unwrap_or_else(|| "Radom".into());
    let mut x = Lcg(ziarno * 31 + 7);
    // BOT_WOJSKO=1 – gra żołnierzem zawodowym (garnizon 0) zamiast cywilem
    let wojsko = std::env::var("BOT_WOJSKO").is_ok();
    most::nowa_gra("Bot Zadaniowy", if ziarno % 2 == 0 { "M" } else { "K" }, &miasto, false, ziarno, wojsko, 0).unwrap();
    let obsluz = |x: &mut Lcg, r: String| {
        let mut r: Value = serde_json::from_str(&r).unwrap();
        let mut n = 0;
        while r.get("pyt").is_some() && n < 60 {
            n += 1;
            let p = &r["pyt"];
            let v = if p["typ"] == "wybor" {
                let k = p["opcje"].as_array().unwrap().len() as u64;
                if p["tytul"].as_str().unwrap_or("").contains('„') || x.n() % 3 > 0 { Some(0) } else { Some((x.n() % k) as i64) }
            } else { let (mn, mx) = (p["min"].as_i64().unwrap(), p["max"].as_i64().unwrap()); Some(mn + (x.n() % ((mx - mn + 1) as u64)) as i64) };
            r = serde_json::from_str(&most::odpowiedz(v)).unwrap();
        }
    };
    // BOT_LOG=1 – wypisuje dziennik gry (do szukania przyczyn końca gry)
    let gadaj = std::env::var("BOT_LOG").is_ok();
    // BOT_KASA=1 – bilans pieniędzy według akcji
    let kasa = std::env::var("BOT_KASA").is_ok();
    let mut wydatki: std::collections::HashMap<String, f64> = Default::default();
    fn s_(x: &str) -> String { x.to_string() }
    let mut ostatni_rok = 0;
    let mut ostatni_czas = String::new();
    let mut stoi = 0;
    let mut ostatni_dzien = String::new();
    let mut akcje_dzis = 0;
    let mut kroki = 0;
    let mut akcje_zad = 0;
    let mut licznik: std::collections::HashMap<String, usize> = Default::default();
    loop {
        kroki += 1;
        if kroki > 60000 { let mut v: Vec<_> = licznik.iter().collect(); v.sort_by(|a, b| b.1.cmp(a.1)); println!("ZA DŁUGO {:?}", &v[..v.len().min(6)]); break; }
        let st: Value = serde_json::from_str(&most::stan()).unwrap();
        if st["koniec"] == true { break; }
        let rok = st["rok"].as_i64().unwrap();
        if rok != ostatni_rok {
            ostatni_rok = rok;
            let z = most::zapisz();
            most::wczytaj(&z).expect("zapis z zadaniami musi się wczytać");
        }
        let czas = format!("{} {}", st["data"], st["godz"]);
        if czas == ostatni_czas { stoi += 1; } else { stoi = 0; ostatni_czas = czas; }
        let dzis = st["data"].as_str().unwrap().to_string();
        if gadaj {
            if dzis != ostatni_dzien { println!("== {} zdrowie {:.0} nastrój {:.0} opozycja {:.0} sb {:.0} jedzenie {} gotówka {} praca {}", dzis, st["paski"]["zdrowie"].as_f64().unwrap_or(0.0), st["paski"]["nastroj"].as_f64().unwrap_or(0.0), st["paski"]["opozycja"].as_f64().unwrap_or(0.0), st["paski"]["sb"].as_f64().unwrap_or(0.0), st["jedzenie_dni"], st["gotowka"], st["zatrudniony"]); }
            for w in st["dziennik"].as_array().into_iter().flatten() { println!("   {}", w); }
        }
        if dzis != ostatni_dzien { ostatni_dzien = dzis; akcje_dzis = 0; } else { akcje_dzis += 1; }
        let akcje = st["akcje"].as_array().unwrap();
        let ok: Vec<&Value> = akcje.iter().filter(|a| a["ok"] == true && !["Nie idź", "Saksy", "Wynieś", "Flaszka", "Kolportaż", "Pociąg", "Nocny", "Wyjazd", "Wycieczka", "Piesza", "Sprzedaj", "Cinkciarz", "Raport o przeniesienie", "Nie stawiaj się", "Wymknij się", "Ucieczka z", "Postaw się"].iter().any(|p| a["nazwa"].as_str().unwrap().starts_with(p))).collect();
        let zad: Vec<&&Value> = ok.iter().filter(|a| a["zak"] == "Zadania").collect();
        let powrot: Vec<&&Value> = ok.iter().filter(|a| a["nazwa"].as_str().unwrap().starts_with("Powrót")).collect();
        let glod = st["jedzenie_dni"].as_f64().unwrap() < 6.0;
        let chory = st["paski"]["zdrowie"].as_f64().unwrap() < 60.0;
        let wybor: Option<&Value> = if stoi >= 3 || akcje_dzis > 10 { None }
            else if !powrot.is_empty() { Some(powrot[0]) }
            // najpierw jedzenie i zdrowie – przy 400 zadaniach bot inaczej zapomina o sobie
            else if glod && ok.iter().any(|a| a["zak"] == "Zakupy") { let z: Vec<&&Value> = ok.iter().filter(|a| a["zak"] == "Zakupy").collect(); Some(*z[(x.n() % z.len() as u64) as usize]) }
            else if chory && ok.iter().any(|a| a["nazwa"].as_str().unwrap().starts_with("Odpoczynek")) { ok.iter().find(|a| a["nazwa"].as_str().unwrap().starts_with("Odpoczynek")).copied() }
            else if !zad.is_empty() && x.n() % 2 == 0 { akcje_zad += 1; Some(zad[(x.n() % zad.len() as u64) as usize]) }
            else if x.n() % 10 < 2 && !ok.is_empty() { Some(ok[(x.n() % ok.len() as u64) as usize]) }
            else { None };
        match wybor {
            Some(a) => {
                *licznik.entry(a["nazwa"].as_str().unwrap().chars().take(50).collect()).or_default() += 1;
                let przed = st["gotowka_n"].as_f64().unwrap_or(0.0);
                let w = most::start("akcja", a["i"].as_i64().unwrap(), a["nazwa"].as_str().unwrap());
                obsluz(&mut x, w);
                if kasa {
                    let po: Value = serde_json::from_str(&most::stan()).unwrap();
                    let k: String = a["nazwa"].as_str().unwrap().chars().take(28).collect();
                    *wydatki.entry(if a["zak"] == "Zadania" { s_("Zadania") } else { k }).or_default() += po["gotowka_n"].as_f64().unwrap_or(0.0) - przed;
                }
                let s2: Value = serde_json::from_str(&most::stan()).unwrap();
                if !s2["sklep"].is_null() {
                    for t in s2["sklep"]["towary"].as_array().unwrap() {
                        if t["lim"].as_i64().unwrap() > 0 && x.n() % 10 < 7 { most::sklep_kup(t["tid"].as_str().unwrap(), 1 + (x.n() % 3) as i64); }
                    }
                    most::sklep_wyjdz();
                }
            }
            None => { let w = most::start("dzien", -1, ""); obsluz(&mut x, w); }
        }
    }
    if kasa { let mut v: Vec<_> = wydatki.iter().collect(); v.sort_by(|a, b| a.1.partial_cmp(b.1).unwrap()); for (k, w) in v.iter().take(12).chain(v.iter().rev().take(6)) { println!("{:>12.0}  {}", w, k); } }
    let st: Value = serde_json::from_str(&most::stan()).unwrap();
    let z = st["zadania"].as_array().unwrap();
    let ile = |s: &str| z.iter().filter(|q| q["stan"] == s).count();
    let zrob: Vec<String> = z.iter().filter(|q| q["razy"].as_i64().unwrap() > 0).map(|q| format!("{}×{}", q["id"].as_str().unwrap(), q["razy"])).collect();
    println!("ziarno {} {}: koniec {} | kroki {} | akcje zadań {} | zrobione {} nieudane {} aktywne {} | {}",
        ziarno, miasto, st["data"], kroki, akcje_zad, ile("zrobione"), ile("nieudane"), ile("aktywne"), zrob.join(" "));
}
