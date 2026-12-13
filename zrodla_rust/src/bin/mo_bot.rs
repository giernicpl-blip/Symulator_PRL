//! Bot grający karierę w MO: układy → podanie → służba → awanse (polityka, partia, szkoła oficerska).
//! Użycie: mo_bot <ziarno> [miasto] [partia 0/1]. Wypisuje stopień na koniec i przebieg kariery.
use serde_json::Value;
use silnik_rs::most;

fn main() {
    let a: Vec<String> = std::env::args().collect();
    let ziarno: u64 = a[1].parse().unwrap();
    let miasto = a.get(2).cloned().unwrap_or_else(|| "Radom".into());
    let partia = a.get(3).map(|x| x == "1").unwrap_or(true);
    // BOT_WOJSKO=1 – start jako żołnierz zawodowy (garnizon 0); po służbie składa podanie do MO
    let wojsko = std::env::var("BOT_WOJSKO").is_ok();
    most::nowa_gra("Bot MO", "M", &miasto, false, ziarno, wojsko, 0).unwrap();
    let obsluz = |r: String| {
        let mut r: Value = serde_json::from_str(&r).unwrap();
        let mut n = 0;
        while r.get("pyt").is_some() && n < 40 {
            n += 1;
            let p = &r["pyt"];
            let v = if p["typ"] == "wybor" {
                let t = p["tytul"].as_str().unwrap_or("");
                // dalej niż ZOMO: wszystko pierwsza opcja; zakupy też
                let _ = t; Some(0)
            } else { Some(p["min"].as_i64().unwrap()) };
            r = serde_json::from_str(&most::odpowiedz(v)).unwrap();
        }
    };
    let (mut kroki, mut stoi, mut ostatni) = (0, 0, String::new());
    let (mut dzien_wst, mut max_st) = (String::new(), String::new());
    let mut akcje_dzis = 0; let mut dzis_s = String::new();
    let mut ostatnie_dzienniki: Vec<String> = vec![];
    let mut partia_ok = !partia;
    loop {
        kroki += 1;
        if kroki > 80000 { println!("ZA DŁUGO"); break; }
        let st: Value = serde_json::from_str(&most::stan()).unwrap();
        if st["koniec"] == true { break; }
        let czas = format!("{} {}", st["data"], st["godz"]);
        if czas == ostatni { stoi += 1; } else { stoi = 0; ostatni = czas; }
        let dzis = st["data"].as_str().unwrap().to_string();
        if dzis != dzis_s { dzis_s = dzis.clone(); akcje_dzis = 0; } else { akcje_dzis += 1; }
        if st["milicja"] == true {
            if dzien_wst.is_empty() { dzien_wst = dzis.clone(); }
            max_st = st["mo_stopien"].as_str().unwrap().to_string();
        }
        for w in st["dziennik"].as_array().into_iter().flatten() { let w = w.to_string(); if w.contains("awans") || w.contains("Wydzia") || w.contains("wydalony") || w.contains("Przyj") || w.contains("generał") { ostatnie_dzienniki.push(format!("{}: {}", dzis, w.chars().take(110).collect::<String>())); } }
        let akcje = st["akcje"].as_array().unwrap();
        let ok: Vec<&Value> = akcje.iter().filter(|x| x["ok"] == true).collect();
        let nazwa = |x: &&Value| x["nazwa"].as_str().unwrap().to_string();
        let znajdz = |p: &str| ok.iter().find(|x| nazwa(x).starts_with(p)).copied();
        if std::env::var("DBG").is_ok() && akcje_dzis == 0 && !st["milicja"].as_bool().unwrap_or(false) {
            for x in akcje.iter().filter(|x| x["zak"] == "Układy") { println!("{} {} ok={} {}", dzis, x["nazwa"], x["ok"], x["powod"]); }
        }
        let mo = st["milicja"] == true;
        let glod = st["jedzenie_dni"].as_f64().unwrap() < 6.0;
        let chory = st["paski"]["zdrowie"].as_f64().unwrap() < 60.0;
        let wybor: Option<&Value> = if stoi >= 3 || akcje_dzis > 12 { None }
            else if glod && ok.iter().any(|x| x["zak"] == "Zakupy") { let z: Vec<&&Value> = ok.iter().filter(|x| x["zak"] == "Zakupy").collect(); Some(*z[(kroki as usize * 7) % z.len()]) }
            else if chory { znajdz("Odpoczynek") }
            else if !partia_ok && znajdz("Zapisz się do PZPR").is_some() { partia_ok = true; znajdz("Zapisz się do PZPR") }
            else if !mo {
                znajdz("Komenda MO – podanie").or(if st["mo_uklady"].as_f64().unwrap_or(0.0) >= 40.0 && akcje.iter().any(|x| x["nazwa"].as_str().unwrap().starts_with("Komenda MO") && x["powod"].as_str().unwrap().starts_with("czynne")) { znajdz("Weź dziś dzień urlopu") } else { None }).or(znajdz("Flaszka dla człowieka")).or(znajdz("Przysługa")).or(znajdz("List polecający"))
                    .or(if st["znajomosci"].as_f64().unwrap_or(0.0) < 0.0 { None } else { znajdz("Kupno") })
            } else {
                znajdz("Szkoła Oficerska").or(znajdz("Raport o awans")).or(znajdz("Zebranie POP")).or(znajdz("Herbatka"))
                    .or(znajdz("Prezent dla komendanta")).or(znajdz("Flaszka dla człowieka")).or(znajdz("Patrol"))
            };
        match wybor {
            Some(x) => { obsluz(most::start("akcja", x["i"].as_i64().unwrap(), x["nazwa"].as_str().unwrap())); let s2: Value = serde_json::from_str(&most::stan()).unwrap(); if !s2["sklep"].is_null() { most::sklep_wyjdz(); } }
            None => obsluz(most::start("dzien", -1, "")),
        }
    }
    let st: Value = serde_json::from_str(&most::stan()).unwrap();
    println!("ziarno {} {} partia={}: koniec {} | w MO od {} | w MO na koniec: {} | stopień: {} (max {}) | układy {} polityka {} | {}",
        ziarno, miasto, partia, st["data"], dzien_wst, st["milicja"], st["mo_stopien"], max_st, st["mo_uklady"], st["mo_polityka"], st["koniec"]);
    for l in ostatnie_dzienniki.iter().take(4).chain(ostatnie_dzienniki.iter().rev().take(2)) { println!("   {}", l); }
}
