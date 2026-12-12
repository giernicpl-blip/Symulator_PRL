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
    most::nowa_gra("Bot Zadaniowy", if ziarno % 2 == 0 { "M" } else { "K" }, &miasto, false, ziarno, false).unwrap();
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
        if dzis != ostatni_dzien { ostatni_dzien = dzis; akcje_dzis = 0; } else { akcje_dzis += 1; }
        let akcje = st["akcje"].as_array().unwrap();
        let ok: Vec<&Value> = akcje.iter().filter(|a| a["ok"] == true && !["Nie idź", "Saksy", "Wynieś", "Flaszka", "Kolportaż", "Pociąg", "Nocny", "Wyjazd", "Wycieczka", "Piesza", "Sprzedaj", "Cinkciarz"].iter().any(|p| a["nazwa"].as_str().unwrap().starts_with(p))).collect();
        let zad: Vec<&&Value> = ok.iter().filter(|a| a["zak"] == "Zadania").collect();
        let powrot: Vec<&&Value> = ok.iter().filter(|a| a["nazwa"].as_str().unwrap().starts_with("Powrót")).collect();
        let glod = st["jedzenie_dni"].as_f64().unwrap() < 6.0;
        let chory = st["paski"]["zdrowie"].as_f64().unwrap() < 60.0;
        let wybor: Option<&Value> = if stoi >= 3 || akcje_dzis > 10 { None }
            else if !powrot.is_empty() { Some(powrot[0]) }
            else if !zad.is_empty() && x.n() % 2 == 0 { akcje_zad += 1; Some(zad[(x.n() % zad.len() as u64) as usize]) }
            else if glod { let z: Vec<&&Value> = ok.iter().filter(|a| a["zak"] == "Zakupy").collect(); if z.is_empty() { None } else { Some(*z[(x.n() % z.len() as u64) as usize]) } }
            else if chory { ok.iter().find(|a| a["nazwa"].as_str().unwrap().starts_with("Odpoczynek")).copied() }
            else if x.n() % 10 < 2 && !ok.is_empty() { Some(ok[(x.n() % ok.len() as u64) as usize]) }
            else { None };
        match wybor {
            Some(a) => {
                *licznik.entry(a["nazwa"].as_str().unwrap().chars().take(50).collect()).or_default() += 1;
                let w = most::start("akcja", a["i"].as_i64().unwrap(), a["nazwa"].as_str().unwrap());
                obsluz(&mut x, w);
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
    let st: Value = serde_json::from_str(&most::stan()).unwrap();
    let z = st["zadania"].as_array().unwrap();
    let ile = |s: &str| z.iter().filter(|q| q["stan"] == s).count();
    let zrob: Vec<String> = z.iter().filter(|q| q["razy"].as_i64().unwrap() > 0).map(|q| format!("{}×{}", q["id"].as_str().unwrap(), q["razy"])).collect();
    println!("ziarno {} {}: koniec {} | kroki {} | akcje zadań {} | zrobione {} nieudane {} aktywne {} | {}",
        ziarno, miasto, st["data"], kroki, akcje_zad, ile("zrobione"), ile("nieudane"), ile("aktywne"), zrob.join(" "));
}
