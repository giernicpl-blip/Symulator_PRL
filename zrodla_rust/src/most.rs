//! Most dla przeglądarki: stan gry jako JSON, akcje z pytaniami (odtwarzanie od zapisanego stanu), zapis/odczyt.

use crate::dane::{self, d, tow};
use crate::gra::*;
use crate::los::Los;
use crate::narz::*;
use serde_json::{json, Value};
use std::cell::RefCell;

pub struct Silnik {
    pub g: Option<Gra>,
    snap: Option<Gra>,
    cel: (String, i64, String),
    odp: Vec<Option<i64>>,
    pub dziennik: Vec<Value>,
}

thread_local! {
    pub static S: RefCell<Silnik> = RefCell::new(Silnik { g: None, snap: None, cel: (String::new(), -1, String::new()), odp: vec![], dziennik: vec![] });
}

fn zbierz_log(sl: &mut Silnik) {
    if let Some(g) = sl.g.as_mut() {
        let h = godz_txt(g.godzina.min(23.99));
        for (txt, tag) in g.dziennik_nowe.drain(..) { sl.dziennik.push(json!([h, txt, tag])); }
    }
}

pub fn nowa_gra(imie: &str, plec: &str, miasto: &str, palacz: bool, ziarno: u64, wojsko: bool, garnizon: i64) -> Result<String, String> {
    if !d().MIASTA.contains_key(miasto) { return Err(s("nieznane miasto")); }
    let plec = if plec == "K" { "K" } else { "M" };
    let imie: String = imie.chars().filter(|c| !c.is_control()).take(40).collect();
    let imie = if imie.trim().is_empty() { s("Jan Kowalski") } else { imie };
    S.with(|s| {
        let mut sl = s.borrow_mut();
        let ui = Ui::default();
        let g = Gra::nowa(&imie, plec, miasto, palacz, Los::nowy(ziarno), ui).map_err(|_| s_("pytanie przy starcie"))?;
        let mut g = g;
        g.web_sesja = None;
        if wojsko { g.garnizon = garnizon.clamp(0, crate::sluzba::garnizony(miasto).len() as i64 - 1); g.wstap_do_wojska(); }
        g.zadania_sprawdz();
        sl.g = Some(g);
        sl.dziennik.clear();
        Ok(if wojsko { format!("{} Służysz w garnizonie jako żołnierz zawodowy.", crate::wojsko::opis_miasta_wojsko(miasto)) } else { d().MIASTA[miasto].opis.clone() })
    })
}
fn s_(x: &str) -> String { x.to_string() }

pub const MAX_ZAPIS: usize = 2_000_000;

fn czysty(v: &Value, gl: usize) -> bool {
    if gl > 8 { return false; }
    match v {
        Value::Null | Value::Bool(_) => true,
        Value::Number(n) => n.as_f64().map(|x| x.is_finite() && x.abs() < 1e15).unwrap_or(false),
        Value::String(x) => x.len() <= 4000,
        Value::Array(a) => a.len() <= 20000 && a.iter().all(|x| czysty(x, gl + 1)),
        Value::Object(o) => o.len() <= 20000 && o.iter().all(|(k, x)| k.len() <= 200 && czysty(x, gl + 1)),
    }
}

/// Dopasowuje typy liczb w zapisie (np. 3.0 -> 3) do wzoru świeżej gry, żeby wczytać też zapisy z wersji w Pythonie.
fn dopasuj(v: &mut Value, wzor: &Value) {
    match (v, wzor) {
        (Value::Number(n), Value::Number(w)) if w.is_i64() || w.is_u64() => {
            if let Some(f) = n.as_f64() { if f.is_finite() { *n = serde_json::Number::from(f.trunc() as i64); } }
        }
        (Value::Object(o), Value::Object(w)) => { for (k, x) in o.iter_mut() { if let Some(wx) = w.get(k) { dopasuj(x, wx); } } }
        (Value::Array(a), Value::Array(w)) if !w.is_empty() => { for x in a.iter_mut() { dopasuj(x, &w[0]); } }
        _ => {}
    }
}

pub fn wczytaj(txt: &str) -> Result<(), String> {
    if txt.len() > MAX_ZAPIS { return Err(s("zapis jest za duży")); }
    let mut st: Value = serde_json::from_str(txt).map_err(|_| s("to nie jest poprawny zapis gry"))?;
    let o = st.as_object_mut().ok_or_else(|| s("to nie jest zapis gry"))?;
    for (k, x) in o.iter() { if !czysty(x, 0) { return Err(format!("nieprawidłowe pole „{}”", k.chars().take(30).collect::<String>())); } }
    // pola nieznane i wewnętrzne pomijamy
    let wzor_g = Gra::nowa("Jan Kowalski", "M", "Radom", true, Los::nowy(0), Ui { bot: true, ..Default::default() }).map_err(|_| s("błąd"))?;
    let wzor = serde_json::to_value(&wzor_g).map_err(|_| s("błąd"))?;
    let wz = wzor.as_object().cloned().unwrap_or_default();
    o.retain(|k, _| wz.contains_key(k) && k != "web_sesja");
    // brakujące pola – z nowej gry; „mo_*” w starych zapisach mogło nie być
    for (k, x) in wz.iter() { if !o.contains_key(k) { o.insert(k.clone(), x.clone()); } }
    // stare zapisy: nieobecnosci/plony itp. mogą mieć inny typ liczb
    dopasuj(&mut st, &wzor);
    let mut g: Gra = serde_json::from_value(st).map_err(|e| format!("zapis jest uszkodzony ({})", e.to_string().chars().take(60).collect::<String>()))?;
    if !d().MIASTA.contains_key(&g.miasto) || !(g.plec == "M" || g.plec == "K") { return Err(s("nieznane miasto lub płeć")); }
    if let Some(w) = &g.w_podrozy { if !d().MIASTA.contains_key(w) { return Err(s("nieznane miasto")); } }
    if g.imie.is_empty() || g.imie.chars().count() > 40 { return Err(s("nieprawidłowe imię")); }
    for t in g.ekw.keys().chain(g.trwale.iter()).chain(g.listy.keys()) { if !d().TOWARY.contains_key(t) { return Err(s("nieznany towar w zapisie")); } }
    for k in g.kartki.keys() { if !d().KARTKI.contains_key(k) { return Err(s("nieznana kartka w zapisie")); } }
    if let Some(sm) = &g.samochod { if !d().SAMOCHODY.contains_key(sm) { return Err(s("nieznany samochód")); } }
    if let Some(p) = &g.przedplata { if !d().SAMOCHODY.contains_key(&p.model) { return Err(s("nieznany samochód")); } }
    if g.dzien < start_dzien() || g.dzien > koniec_gry() + 400 { return Err(s("nieprawidłowa data")); }
    if !(g.gotowka.is_finite() && g.dolary.is_finite() && g.pko.is_finite()) { return Err(s("liczby poza zakresem")); }
    // spójność służby (kontrakt sluzba.rs): żołnierz i funkcjonariusz wykluczają się, indeksy w zakresie tabel
    if g.wojsko && g.milicja { g.milicja = false; }
    let ng = crate::sluzba::garnizony(&g.miasto).len() as i64;
    if g.garnizon < 0 || g.garnizon >= ng { g.garnizon = 0; }
    g.stopien = g.stopien.clamp(0, crate::wojsko::STOPNIE.len() as i64 - 1);
    g.stopien_mo = g.stopien_mo.max(0);
    if g.zadania.len() > 1000 { return Err(s("za dużo zadań w zapisie")); }
    g.zadania_napraw();
    g.kolega_napraw();
    // los: nowe ziarno z poprzedniego stanu (zapis nie przechowuje generatora)
    S.with(|s| {
        let mut sl = s.borrow_mut();
        let ziarno = match &mut sl.g { Some(x) => x.los.u32() as u64 ^ ((x.los.u32() as u64) << 32), None => g.dzien as u64 };
        g.los = Los::nowy(ziarno);
        // próba generalna na kopii: lista spraw i jeden dzień
        let mut proba = g.clone();
        proba.ui = Ui { bot: true, ..Default::default() };
        let _ = proba.akcje();
        let _ = proba.nastepny_dzien();
        if !(proba.gotowka.is_finite() && proba.dolary.is_finite() && proba.pko.is_finite()) { return Err(s_("zapis jest uszkodzony")); }
        g.ui = Ui::default();
        g.web_sesja = None;
        g.dziennik_nowe = vec![];
        let t = format!("Wczytano zapis gry: {}.", data_txt(g.dzien));
        g.log(&t, "event");
        sl.g = Some(g);
        sl.dziennik.clear();
        Ok(())
    })
}

pub fn zapisz() -> String {
    S.with(|s| s.borrow().g.as_ref().map(|g| serde_json::to_string_pretty(g).unwrap_or_default()).unwrap_or_default())
}

pub fn kwota(t: &str) -> f64 {
    let v: f64 = t.chars().take(20).collect::<String>().trim().parse().unwrap_or(0.0);
    if !v.is_finite() || v <= 0.0 { return 0.0; }
    py_round_n(v.min(50000.0), 2)
}

fn uruchom(sl: &mut Silnik) -> String {
    let mut g = match &sl.snap { Some(x) => x.clone(), None => return json!({"gotowe": true}).to_string() };
    g.ui = Ui { odp: sl.odp.clone(), i: 0, bot: false };
    let (typ, idx, nazwa) = sl.cel.clone();
    let mut znacznik: Option<String> = None;
    let wynik: R = (|| {
        match typ.as_str() {
            "akcja" => {
                let lista = g.akcje();
                let mut a = if idx >= 0 && (idx as usize) < lista.len() { Some(lista[idx as usize].clone()) } else { None };
                if a.as_ref().map(|x| x.nazwa != nazwa).unwrap_or(true) { a = lista.iter().find(|x| x.nazwa == nazwa).cloned(); }
                match a {
                    None => g.log("Tej sprawy nie da się już teraz załatwić.", "zly"),
                    Some(a) if !a.ok => { let t = format!("{}: {}.", a.nazwa, a.powod); g.log(&t, "zly"); }
                    Some(a) => { (a.f)(&mut g)?; g.zadania_akcja(&a.nazwa); }
                }
            }
            "potracenie" => { g.web_sesja = None; potracenie(&mut g, &nazwa)?; }
            "milicja" => {
                g.web_sesja = None;
                if nazwa == "rozmowa" { g.mo_rozmowa()?; } else { g.mo_legitymowanie(if nazwa.is_empty() { "patrol" } else { &nazwa })?; }
            }
            "mp_daj" => {
                g.web_sesja = None;
                let (kw, komu) = nazwa.split_once('|').unwrap_or((&nazwa, ""));
                let kw = kwota(kw);
                if kw <= 0.0 { g.log("Nieprawidłowa kwota pożyczki.", "zly"); }
                else if g.gotowka + 1e-9 < kw { g.log("Nie masz tyle w portfelu.", "zly"); }
                else {
                    g.gotowka_zmien(-kw);
                    let k: String = komu.chars().take(30).collect();
                    let t = format!("Pożyczasz {} – {}. „Oddam w pierwszy po wypłacie!”", zl(kw), if k.is_empty() { s("koledze") } else { k });
                    g.log(&t, "info");
                }
            }
            "mp_dostan" => {
                g.web_sesja = None;
                let (kw, od) = nazwa.split_once('|').unwrap_or((&nazwa, ""));
                let kw = kwota(kw);
                if kw > 0.0 {
                    g.gotowka_zmien(kw);
                    let o: String = od.chars().take(30).collect();
                    let t = format!("{} pożycza Ci {}. Prawdziwy przyjaciel w biedzie!", if o.is_empty() { s("Kolega") } else { o }, zl(kw));
                    g.log(&t, "dobry");
                }
            }
            "dzien" => {
                g.web_sesja = None;
                g.zadania_dniowka();
                g.nastepny_dzien()?;
                znacznik = Some(format!("— {} —", data_txt(g.dzien)));
            }
            _ => {}
        }
        g.zadania_sprawdz();
        Ok(())
    })();
    if let Err(Potrzeba(p)) = wynik { return json!({"pyt": p}).to_string(); }
    g.ogranicz();
    if let Err(Potrzeba(p)) = g.sprawdz_koniec() { return json!({"pyt": p}).to_string(); }
    sl.g = Some(g);
    if let Some(z) = znacznik { sl.dziennik.push(json!(["", z, "data"])); }
    zbierz_log(sl);
    json!({"gotowe": true}).to_string()
}

pub fn start(typ: &str, idx: i64, nazwa: &str) -> String {
    S.with(|s| {
        let mut sl = s.borrow_mut();
        zbierz_log(&mut sl);
        if sl.g.is_none() { return json!({"gotowe": true}).to_string(); }
        sl.snap = sl.g.clone();
        sl.cel = (typ.to_string(), idx, nazwa.chars().take(200).collect());
        sl.odp = vec![];
        uruchom(&mut sl)
    })
}

pub fn odpowiedz(v: Option<i64>) -> String {
    S.with(|s| {
        let mut sl = s.borrow_mut();
        if sl.odp.len() > 500 { return json!({"gotowe": true}).to_string(); }
        sl.odp.push(v);
        uruchom(&mut sl)
    })
}

fn potracenie(g: &mut Gra, typ: &str) -> R {
    let (typ, ulica) = typ.split_once('|').unwrap_or((typ, ""));
    let ulica = if ulica.is_empty() { "ul. Świerczewskiego" } else { ulica };
    let ulica: String = ulica.chars().take(60).collect();
    let (naz, opis) = d().POJAZDY.get(typ).unwrap_or(&d().POJAZDY["maluch"]).clone();
    let ciezki = ["ikarus", "star", "nysa"].contains(&typ);
    let mut dni = if ciezki { g.los.randint(14, 26) } else { g.los.randint(5, 11) };
    let rany = if ciezki { g.los.uniform(28.0, 42.0) } else { g.los.uniform(14.0, 26.0) };
    g.zdrowie -= rany;
    g.nastroj -= 12.0;
    let wpadles = g.p("Wpadłeś", "Wpadłaś");
    let txt = format!("{} pod {} na jezdni – {}. {}\n\nMilicjant z drogówki spisuje protokół, a karetka – biała Nysa z czerwonym krzyżem – wiezie Cię do szpitala wojewódzkiego. Diagnoza: {}",
        wpadles, naz, ulica, opis, if ciezki { "złamana noga, wstrząśnienie mózgu, żebra do wymiany. Ordynator kręci głową." } else { "stłuczenia, rozcięta głowa i podejrzenie pęknięcia kości. Gips i obserwacja." });
    if g.zdrowie <= 0.0 {
        let t = format!("{}\n\nNiestety, tym razem lekarze są bezradni.", txt);
        g.info("Wypadek na jezdni", &t)?;
        g.koniec = Some(s("smierc"));
        g.przerwij = true;
        return Ok(());
    }
    g.info("Wypadek na jezdni", &txt)?;
    let koperta = py_round(400.0 * g.idx_cen() / 10.0) * 10.0;
    let mut opcje = vec![s("Leżę jak wszyscy – łóżko na korytarzu")];
    if g.gotowka >= koperta { opcje.insert(0, format!("Wsuwam ordynatorowi kopertę ({})", zl(koperta))); }
    let t = format!("Sala na dwanaście łóżek, kaszka manna i jeden termometr na całe piętro. Lekarz mówi, że poleżysz ok. {} dni.\n\nRodzina szepcze, że „wszyscy coś dają”.", dni);
    let i = g.wybor("Szpital wojewódzki", &t, &opcje)?;
    if opcje.len() == 2 && i == 0 {
        g.gotowka_zmien(-koperta);
        dni = 3.max(py_int(dni as f64 * 0.6));
        g.zdrowie += 8.0;
        let t = format!("Koperta działa: osobna sala, lepsze leki i wypis po {} dniach.", dni);
        g.log(&t, "info");
    } else {
        g.log("Leżysz na korytarzu przy oknie, które się nie domyka. Mama przynosi rosół w słoiku.", "zly");
    }
    let t = format!("Szpital po wypadku: {} dni na L4.", dni);
    g.log(&t, "zly");
    g.przewin(dni, "szpital")?;
    if g.koniec.is_none() {
        g.zdrowie = g.zdrowie.min(if ciezki { 68.0 } else { 84.0 });
        g.log("Wychodzisz ze szpitala o kulach – jeszcze długo będzie bolało.", "info");
    }
    Ok(())
}

// ------------------------------------------------------------------ sklep
fn sklep_wynik(sl: &mut Silnik, ok: bool, msg: String, tag: &str) -> String {
    if ok { if let Some(g) = sl.g.as_mut() { g.log(&msg, tag); } }
    zbierz_log(sl);
    json!({"ok": ok, "msg": msg}).to_string()
}

pub fn sklep_kup(tid: &str, n: i64) -> String {
    S.with(|s| {
        let mut sl = s.borrow_mut();
        let g = match sl.g.as_mut() { Some(g) if g.web_sesja.is_some() => g, _ => return json!({"ok": false, "msg": "Sklep zamknięty."}).to_string() };
        let (ok, msg) = g.kup(tid, n);
        sklep_wynik(&mut sl, ok, msg, "info")
    })
}

pub fn sklep_spod_lady() -> String {
    S.with(|s| {
        let mut sl = s.borrow_mut();
        let g = match sl.g.as_mut() { Some(g) if g.web_sesja.is_some() => g, _ => return json!({"ok": false, "msg": "Sklep zamknięty."}).to_string() };
        let (ok, msg) = g.spod_lady();
        sklep_wynik(&mut sl, ok, msg, "dobry")
    })
}

pub fn sklep_lista(tid: &str) -> String {
    S.with(|s| {
        let mut sl = s.borrow_mut();
        let g = match sl.g.as_mut() { Some(g) => g, None => return json!({"ok": false, "msg": ""}).to_string() };
        if !d().TOWARY.contains_key(tid) { return json!({"ok": false, "msg": "Nie ma takiego towaru."}).to_string(); }
        let (ok, msg) = g.zapisz_na_liste(tid);
        sklep_wynik(&mut sl, ok, msg, "info")
    })
}

/// Rezygnacja z zadania pobocznego
pub fn zadanie_porzuc(id: &str) -> String {
    S.with(|s| {
        let mut sl = s.borrow_mut();
        let ok = match sl.g.as_mut() { Some(g) if g.web_sesja.is_none() => g.zad_porzuc(id), _ => false };
        zbierz_log(&mut sl);
        json!({"ok": ok}).to_string()
    })
}

pub fn sklep_wyjdz() { S.with(|s| { if let Some(g) = s.borrow_mut().g.as_mut() { g.web_sesja = None; } }); }

fn sklep_stan(g: &Gra) -> Value {
    let sesja = match &g.web_sesja { Some(x) => x, None => return Value::Null };
    let sid = sesja.sklep.as_str();
    let sk = dane::sklep(sid);
    let mut rz = vec![];
    for (tid, lim) in &sesja.towary {
        let t = tow(tid);
        let kart = t.kartka.as_ref().map(|k| sk.panstw && g.kartka_aktywna(k)).unwrap_or(false);
        rz.push(json!({"tid": tid, "n": t.n, "j": t.j, "cena": g.cena_txt(tid, Some(sid)), "lim": lim, "kartki": kart}));
    }
    let mut lista = vec![];
    if sid == "dt" {
        for tid in dane::sklep("dt").towary.keys() {
            if !sesja.towary.contains_key(tid) && g.towar_w_epoce(tid) && !g.trwale_ma(tid) {
                lista.push(json!({"tid": tid, "n": tow(tid).n, "cena": g.cena_txt(tid, Some("dt")), "na": g.listy.contains_key(tid)}));
            }
        }
    }
    let kart: Vec<String> = g.kartki.iter().map(|(k, v)| {
        let n = &dane::kartka(k).n;
        format!("{}: {}", n.split(" (").next().unwrap_or(n).to_lowercase(), py_g(*v))
    }).collect();
    json!({"sid": sid, "nazwa": sk.n, "panstw": sk.panstw, "towary": rz, "lista": lista, "spod": sesja.spod_lady,
        "kartki": if sk.panstw { kart.join(", ") } else { s("") }})
}

fn kolejka_srednia(g: &Gra, sid: &str) -> f64 {
    let (lo, hi) = dane::sklep(sid).kol;
    let mn = if sid == "pewex" || sid == "bazar" { 1.0 } else { g.mn_kolejki() };
    let mut q = (lo + hi) / 2.0 * mn;
    if *g.dostawa.get(sid).unwrap_or(&false) || (sid == "dt" && g.dt_rzucili.is_some()) { q *= 1.4; }
    if g.sklep_otwarty(sid).0 { py_round_n(q, 2) } else { 0.0 }
}

pub fn stan() -> String {
    S.with(|s| {
        let mut sl = s.borrow_mut();
        zbierz_log(&mut sl);
        let dz: Vec<Value> = std::mem::take(&mut sl.dziennik);
        let g = match sl.g.as_ref() { Some(g) => g, None => return json!({}).to_string() };
        stan_g(g, dz).to_string()
    })
}

pub fn stan_g(g: &Gra, dz: Vec<Value>) -> Value {
    let dd = g.data();
    let st = if g.dzis_praca { s("Dziś byłeś w pracy (6:00–14:00).").replace("byłeś", g.p("byłeś", "byłaś")) }
        else if dzien_roboczy(dd) && g.zatrudniony && g.dzien <= g.l4_do { s("Zwolnienie lekarskie (L4).") }
        else if dzien_roboczy(dd) && g.zatrudniony { s("Dzień urlopu / wolne od pracy.") }
        else { s("Dzień wolny od pracy.") };
    let mut jedz = 0.0;
    for t in g.ekw.keys() { let tw = tow(t); if tw.jedz.unwrap_or(0.0) != 0.0 && t != "karp" { jedz += g.ile(t) * tw.jedz.unwrap_or(0.0); } }
    let pokr = (if g.mieszkanie == "rodzice" { 0.45 } else { 0.0 }) + (if g.malzonek { 0.35 } else { 0.0 }) + 0.3;
    let dni = jedz / 0.2f64.max(g.potrzeba_jedzenia() - pokr);
    let akcje: Vec<Value> = g.akcje().iter().enumerate()
        .map(|(i, a)| json!({"i": i, "zak": a.zak, "nazwa": a.nazwa, "czas": a.czas, "ok": a.ok, "powod": a.powod, "gdzie": a.gdzie})).collect();
    let mut klucze: Vec<&String> = g.ekw.keys().collect();
    klucze.sort_by(|a, b| tow(a).n.cmp(&tow(b).n));
    let mut ekw = vec![];
    for tid in klucze {
        let v = g.ekw[tid];
        if v < 0.05 { continue; }
        let j = &tow(tid).j;
        let il = if (v - py_round(v)).abs() > 0.05 { h_txt(v) } else { format!("{}", py_round(v) as i64) };
        let il = if j.chars().next().map(|c| c.is_ascii_digit()).unwrap_or(false) { format!("{} × {}", il, j) } else { format!("{} {}", il, j.split_whitespace().next().unwrap_or("")) };
        ekw.push(json!([tow(tid).n, il]));
    }
    let kartki: Vec<Value> = g.kartki.iter().map(|(k, v)| { let kk = dane::kartka(k); json!([kk.n, format!("{} {}", py_g(*v), kk.j)]) }).collect();
    let mut linie: Vec<String> = vec![];
    if let Some(w) = &g.w_podrozy { linie.push(format!("W PODRÓŻY: {} (nocleg: {})", w, if g.nocleg_rodzina { "u rodziny" } else { "hotel robotniczy" })); linie.push(s("")); }
    linie.push(format!("MIESZKANIE: {}", if g.mieszkanie == "wlasne" { "własne M-3 w bloku" } else { "u rodziców (wersalka w dużym pokoju)" }));
    if g.mieszkanie == "rodzice" {
        if g.ksiazeczka { linie.push(format!("  Książeczka mieszkaniowa: {} / {}", zl(g.wklad), zl(g.wklad_wym))); }
        if let Some(mt) = g.mieszk_termin { if mt != 0 { linie.push(format!("  Przydział przewidywany: {}", krotka_data(mt))); } }
    }
    linie.push(format!("SAMOCHÓD: {}", g.samochod.clone().unwrap_or_else(|| s("brak"))));
    if let Some(p) = &g.przedplata { linie.push(format!("  Przedpłata: {}, odbiór ok. {} r.", p.model, Data::z_ord(p.termin).y)); }
    if g.talon_do != 0 { linie.push(format!("  TALON ważny do {}!", krotka_data(g.talon_do))); }
    linie.push(format!("TELEFON: {}{}", if g.telefon { "jest" } else { "brak" },
        match g.telefon_termin { Some(t) if t != 0 => format!(" (wniosek – ok. {} r.)", Data::z_ord(t).y), _ => s("") }));
    let pas = match g.paszport.as_deref() { Some("soc") => "do krajów socjalistycznych", Some("kap") => "na Zachód", _ => "w depozycie / brak" };
    linie.push(format!("PASZPORT: {}{}", pas, match &g.paszport_wniosek { Some(w) => format!(" (wniosek – decyzja ok. {})", krotka_data(w.termin)), None => s("") }));
    if let Some(wt) = g.wczasy_termin { if wt != 0 { linie.push(format!("WCZASY: skierowanie od {}", krotka_data(wt))); } }
    if g.dzialka { linie.push(s("DZIAŁKA w ROD: jest")); }
    if g.kredyt > 0.0 { linie.push(format!("KREDYT PKO: {}", zl(g.kredyt))); }
    linie.push(format!("RODZINA: {}{}", if g.malzonek { "małżeństwo" } else if g.zareczyny { "zaręczyny" } else { "stan wolny" },
        if g.dzieci != 0 { format!(", dzieci: {}", g.dzieci) } else { s("") }));
    if let Some(p) = &g.partner { if !g.malzonek { linie.push(format!("  {} – relacja {:.0}/100", p, g.relacja)); } }
    if g.cywil_w_pracy() {
        let k = &g.kolega;
        linie.push(format!("KOLEGA Z WYDZIAŁU: {} – relacja {:.0}/100, fuchy dla Ciebie: {}{}", k.imie, k.relacja, k.fuchy,
            if g.dzien < k.obrazony_do { " (obrażony)" } else { "" }));
    }
    linie.push(s(""));
    linie.push(s("SPRZĘTY:"));
    if g.trwale.is_empty() { linie.push(s("  (nic poza tym, co mają rodzice)")); } else { for x in &g.trwale { linie.push(format!("  • {}", tow(x).n)); } }
    if !g.listy.is_empty() {
        linie.push(s(""));
        linie.push(s("LISTY SPOŁECZNE (apel o 20:00!):"));
        for (x, dd) in &g.listy { linie.push(format!("  • {} – jeszcze ok. {} dni", tow(x).n, dd)); }
    }
    if g.kupony != 0 { linie.push(s("")); linie.push(format!("Kupony Lotka na niedzielę: {}", g.kupony)); }
    let mut cennik: Vec<Value> = ["chleb", "mleko", "maslo", "cukier", "mieso", "kielbasa", "jajka", "kawa", "wodka", "popularne", "papier", "tv_kol", "lodowka", "pralka"]
        .iter().map(|t| json!([tow(t).n.chars().take(34).collect::<String>(), g.cena_txt(t, None)])).collect();
    cennik.push(json!(["Fiat 126p (Polmozbyt)", zl(d().SAMOCHODY["Fiat 126p"].c * g.idx_cen())]));
    cennik.push(json!(["Mięso na bazarze (kg)", g.cena_txt("mieso", Some("bazar"))]));
    cennik.push(json!(["Dolar u cinkciarza", zl(g.kurs())]));
    let mut kol = serde_json::Map::new();
    for sid in d().SKLEPY.keys() { kol.insert(sid.clone(), json!(kolejka_srednia(g, sid))); }
    let mut haslo_los = Los::nowy((g.dzien * 7) as u64);
    let haslo = haslo_los.wybierz_kopie(&d().HASLA);
    let opis = format!("{}{}{}", if g.zatrudniony { format!("{} • {}", g.stanowisko, g.zaklad) } else { s("BEZ PRACY") },
        if g.partia { " • PZPR" } else { "" }, if g.solidarnosc { " • „Solidarność”" } else { "" });
    let (ek, ed) = g.epoka();
    let sumienie = { let (a, b) = crate::zadania_gen::sumienie(g); json!([a, b]) };
    json!({
        "data": data_txt(g.dzien), "rok": dd.y, "mies": dd.m, "dzien_m": dd.d, "dow": dd.dzien_tyg(),
        "godz": godz_txt(g.godzina.min(23.99)), "godzina": g.godzina, "epoka": ed, "epoka_k": ek,
        "gazeta": g.naglowek(), "haslo": haslo, "praca": st,
        "imie": g.imie, "plec": g.plec, "miasto": g.miasto, "opis": opis,
        "zaklad": g.zaklad, "zatrudniony": g.zatrudniony,
        "gotowka": zl(g.gotowka), "gotowka_n": py_round_n(g.gotowka, 2), "dolary": usd(g.dolary), "pko": zl(g.pko),
        "paski": {"zdrowie": g.zdrowie, "nastroj": g.nastroj, "reputacja": g.reputacja, "znajomosci": g.znajomosci, "opozycja": g.opozycja, "sb": g.sb},
        "jedzenie_dni": py_round_n(dni, 1), "urlop": g.urlop, "kurs": zl(g.kurs()), "kurs_nbp": zl(g.kurs_nbp()),
        "srednia": zl(4300.0 * g.idx_plac()), "palacz": g.palacz, "partner": g.partner.clone().unwrap_or_default(),
        "akcje": akcje, "ekw": ekw, "kartki": kartki, "majatek": linie.join("\n"), "cennik": cennik,
        "sklep": sklep_stan(g), "koniec": g.koniec.is_some(), "kolejki": kol,
        "stan_wojenny": g.stan_wojenny(), "solidarnosc_legalna": D(1980, 9, 17) <= g.dzien && g.dzien <= D(1981, 12, 12),
        "samochod": g.samochod.clone().unwrap_or_default(), "mieszkanie": g.mieszkanie, "w_podrozy": g.w_podrozy.clone().unwrap_or_default(),
        "ryzyko_mo": g.mo_ryzyko(), "godz_milicyjna": g.mo_godz_milicyjna(), "pijany": g.mo_pijany(),
        "poszukiwany": g.mo_poszukiwany >= g.dzien,
        "trwale": g.trwale, "gornik": g.gornik, "partia": g.partia, "solidarnosc": g.solidarnosc,
        "karp": g.ile("karp") > 0.0, "telefon": g.telefon, "bimber_ap": g.ile("aparatura") > 0.0, "choinka": g.ile("choinka") > 0.0,
        "stanowisko": g.stanowisko, "wojsko": g.zolnierz(), "stopien": if g.zolnierz() { g.stopien_txt() } else { "" },
        "sluzba": g.sluzba_txt(), "mo_stopien": if g.funkcjonariusz() { g.stopien_mo_txt() } else { "" }, "mo_uklady": g.mo_kar.uklady.round(), "mo_polityka": g.mo_kar.polityka.round(), "milicja": g.funkcjonariusz(), "garnizon": g.garnizon_nazwa(), "garnizon_id": g.garnizon, "wikt": g.zolnierz(), "pol": g.woj.pol, "stopien_nr": g.stopien, "deputat": g.zolnierz() && (g.malzonek || g.dzieci > 0), "malzonek": g.malzonek, "dzieci": g.dzieci,
        "lokacja_sluzby": g.lokacja_sluzby(), "poligon_rodzaj": if g.lokacja_sluzby() == "poligon" { g.poz.rodzaj.clone() } else { String::new() }, "przepustka": g.na_przepustce(), "zamkniecie": g.zamkniecie(), "lokacja_nazwa": g.poz.nazwa.clone(), "lokacja_opis": g.poligon_opis(), "lokacja_do": if g.poz.lok.is_empty() { String::new() } else { data_txt(g.poz.do_dnia) }, "poligon_ocena": g.poz.ocena, "przewinienia": g.poz.przewin,
        "wejscie_zaklad": crate::zadania_gen::rozkaz_zaklad_aktywny(g),
        "zadania": g.zadania_json(),
        "sumienie": sumienie,
        "dziennik": dz,
    })
}

pub fn podsumowanie() -> String {
    S.with(|s| match s.borrow().g.as_ref() { Some(g) => { let (t, x) = g.podsumowanie(); json!([t, x]).to_string() } None => s_("[\"\",\"\"]") })
}

pub fn pomoc() -> String { d().POMOC_TXT.clone() }

pub fn miasta() -> String {
    let mut m = serde_json::Map::new();
    for (k, v) in &d().MIASTA { m.insert(k.clone(), json!({"opis_wojsko": crate::wojsko::opis_miasta_wojsko(k), "garnizony": crate::sluzba::garnizony_json(k), "zaklad": v.zaklad, "stanowisko": v.stanowisko, "pensja": zl(v.pensja), "opis": v.opis})); }
    Value::Object(m).to_string()
}

/// Krótki bilans do rankingu (majątek w $, data, lata gry)
pub fn majatek() -> String {
    S.with(|s| match s.borrow().g.as_ref() {
        Some(g) => json!({"usd": (g.majatek_usd() * 100.0).round() / 100.0, "data": krotka_data(g.dzien), "dni": g.dzien - start_dzien(),
            "miasto": g.miasto, "imie": g.imie, "koniec": g.koniec.clone().unwrap_or_default(), "misje": g.zadania_ile()}).to_string(),
        None => s_("null"),
    })
}

#[cfg(test)]
mod testy_zapisu {
    use super::*;

    #[test]
    fn wczytanie_naprawia_sprzeczna_sluzbe() {
        nowa_gra("Jan Testowy", "M", "Radom", false, 5, true, 0).unwrap();
        let mut v: Value = serde_json::from_str(&zapisz()).unwrap();
        v["milicja"] = json!(true);
        v["garnizon"] = json!(99);
        v["stopien"] = json!(500);
        wczytaj(&v.to_string()).unwrap();
        let w: Value = serde_json::from_str(&zapisz()).unwrap();
        assert_eq!(w["milicja"], json!(false));
        assert_eq!(w["garnizon"], json!(0));
        assert!(w["stopien"].as_i64().unwrap() < 15);
    }
}
