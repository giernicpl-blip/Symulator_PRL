//! Scenariusz testu porównawczego – wersja w Rust (ten sam algorytm co testy/diff_py.py).
use serde_json::{json, Value};
use silnik_rs::most;
use std::io::Write;

struct Lcg(u64);
impl Lcg { fn n(&mut self) -> u64 { self.0 = self.0.wrapping_mul(6364136223846793005).wrapping_add(1442695040888963407); self.0 >> 33 } }

fn sortuj(v: &Value) -> Value {
    match v {
        Value::Object(o) => { let mut k: Vec<&String> = o.keys().collect(); k.sort(); let mut m = serde_json::Map::new(); for x in k { m.insert(x.clone(), sortuj(&o[x])); } Value::Object(m) }
        Value::Array(a) => Value::Array(a.iter().map(sortuj).collect()),
        x => x.clone(),
    }
}

fn main() {
    silnik_rs::ZGODNOSC.store(true, std::sync::atomic::Ordering::Relaxed);
    let a: Vec<String> = std::env::args().collect();
    let ziarno: u64 = a[1].parse().unwrap();
    let kroki: usize = a[2].parse().unwrap();
    let (miasto, plec) = (a[3].clone(), a[4].clone());
    let dlugi = a.len() > 5;
    let (prog_a, prog_j, prog_z) = if dlugi { (1u64, 6.0, 65.0) } else { (4u64, 3.0, 45.0) };
    let mut x = Lcg(ziarno.wrapping_mul(7919).wrapping_add(1));
    most::nowa_gra("Jan Testowy", &plec, &miasto, ziarno % 2 == 0, ziarno, false, 0).unwrap();
    let so = std::io::stdout();
    let mut out = std::io::BufWriter::new(so.lock());
    // pola, których nie ma w wersji w Pythonie (zadania), pomijamy w porównaniu
    let emit = |out: &mut dyn Write, s: &str| {
        let mut v: Value = serde_json::from_str(s).unwrap();
        if let Some(o) = v.as_object_mut() {
            o.remove("zadania");
            if let Some(Value::Array(a)) = o.get_mut("akcje") { for x in a.iter_mut() { if let Some(m) = x.as_object_mut() { m.remove("gdzie"); } } }
        }
        writeln!(out, "{}", sortuj(&v)).unwrap();
    };
    let mut obsluz = |x: &mut Lcg, r: String| {
        let mut r: Value = serde_json::from_str(&r).unwrap();
        let mut n = 0;
        while r.get("pyt").is_some() && n < 60 {
            n += 1;
            let p = &r["pyt"];
            let v = if p["typ"] == "wybor" { Some((x.n() % p["opcje"].as_array().unwrap().len() as u64) as i64) } else {
                let (mn, mx) = (p["min"].as_i64().unwrap(), p["max"].as_i64().unwrap());
                if x.n() % 10 == 0 { None } else { Some(mn + (x.n() % ((mx - mn + 1) as u64)) as i64) }
            };
            r = serde_json::from_str(&most::odpowiedz(v)).unwrap();
        }
    };
    for k in 0..kroki {
        let s = most::stan(); emit(&mut out, &s);
        let st: Value = serde_json::from_str(&s).unwrap();
        if st["koniec"] == true { break; }
        let ok0: Vec<&Value> = st["akcje"].as_array().unwrap().iter().filter(|a| a["ok"] == true && !(dlugi && ["Nie idź", "Saksy", "Wynieś", "Flaszka", "Kolportaż", "Pociąg", "Nocny", "Wyjazd", "Wycieczka", "Piesza", "Sprzedaj", "Cinkciarz"].iter().any(|p| a["nazwa"].as_str().unwrap().starts_with(p)))).collect();
        let pref: Vec<&Value> = if dlugi && st["w_podrozy"].as_str().unwrap() != "" { st["akcje"].as_array().unwrap().iter().filter(|a| a["ok"] == true && a["nazwa"].as_str().unwrap().starts_with("Powrót")).collect() }
            else if dlugi && st["zatrudniony"] == false { ok0.iter().filter(|a| a["nazwa"].as_str().unwrap().starts_with("Biuro pośrednictwa")).cloned().collect() }
            else { vec![] };
        let pref: Vec<&Value> = if !pref.is_empty() { pref } else if st["jedzenie_dni"].as_f64().unwrap() < prog_j { ok0.iter().filter(|a| a["zak"] == "Zakupy").cloned().collect() }
            else if st["paski"]["zdrowie"].as_f64().unwrap() < prog_z { ok0.iter().filter(|a| { let n = a["nazwa"].as_str().unwrap(); n.starts_with("Odpoczynek") || n.starts_with("Przychodnia") }).cloned().collect() }
            else { vec![] };
        let r = x.n();
        if !pref.is_empty() && r % 4 != 0 {
            let a = pref[(x.n() % pref.len() as u64) as usize];
            let w = most::start("akcja", a["i"].as_i64().unwrap(), a["nazwa"].as_str().unwrap());
            obsluz(&mut x, w);
            let s2: Value = serde_json::from_str(&most::stan()).unwrap();
            writeln!(out, "{}", sortuj(&json!({"po_akcji": s2["dziennik"], "sklep": s2["sklep"]}))).unwrap();
            if !s2["sklep"].is_null() {
                for t in s2["sklep"]["towary"].as_array().unwrap() {
                    if t["lim"].as_i64().unwrap() > 0 { let w = most::sklep_kup(t["tid"].as_str().unwrap(), 1 + (x.n() % 2) as i64); writeln!(out, "{}", w).unwrap(); }
                }
                most::sklep_wyjdz();
            }
        } else if r % 10 < prog_a {
            let ok = ok0.clone();
            if !ok.is_empty() {
                let a = ok[(x.n() % ok.len() as u64) as usize];
                let w = most::start("akcja", a["i"].as_i64().unwrap(), a["nazwa"].as_str().unwrap());
                obsluz(&mut x, w);
                let s2: Value = serde_json::from_str(&most::stan()).unwrap();
                writeln!(out, "{}", sortuj(&json!({"po_akcji": s2["dziennik"], "sklep": s2["sklep"]}))).unwrap();
                if !s2["sklep"].is_null() {
                    for t in s2["sklep"]["towary"].as_array().unwrap() {
                        if t["lim"].as_i64().unwrap() > 0 && x.n() % 10 < 6 { let w = most::sklep_kup(t["tid"].as_str().unwrap(), 1 + (x.n() % 2) as i64); writeln!(out, "{}", w).unwrap(); }
                    }
                    if x.n() % 5 == 0 { writeln!(out, "{}", most::sklep_spod_lady()).unwrap(); }
                    let lista = s2["sklep"]["lista"].as_array().unwrap();
                    if !lista.is_empty() && x.n() % 3 == 0 { writeln!(out, "{}", most::sklep_lista(lista[0]["tid"].as_str().unwrap())).unwrap(); }
                    most::sklep_wyjdz();
                }
            }
        } else if r % 10 == 4 && k % 7 == 0 {
            let t = ["patrol", "rozmowa", "nysa"][(x.n() % 3) as usize];
            let w = most::start("milicja", -1, t); obsluz(&mut x, w);
        } else if r % 50 == 5 {
            let w = most::start("potracenie", -1, "maluch|ul. Testowa"); obsluz(&mut x, w);
        } else if r % 40 == 6 {
            let w = most::start("mp_dostan", -1, "250|Zenek"); obsluz(&mut x, w);
        } else {
            let w = most::start("dzien", -1, ""); obsluz(&mut x, w);
        }
    }
}
