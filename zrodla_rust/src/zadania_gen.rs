//! Zadania zapisane w plikach tekstowych (`dane/fabula.txt`, `dane/poboczne_*.txt`):
//! * 100 misji fabularnych „Kroniki” 1976–1989 – każda kończy się wyborem: dobra albo zła strona,
//! * 300 zadań pobocznych – zlecenia rodziny, sąsiadów, kolegów i przypadkowych ludzi.
//!
//! Format plików jest opisany w `dane/ZADANIA.md`. Pliki są wkompilowane w silnik (`include_str!`)
//! i czytane raz, przy pierwszym użyciu listy zadań.

use crate::dane::tow;
use crate::gra::*;
use crate::narz::*;
use crate::zadania::*;
use std::sync::OnceLock;

const FABULA: &str = include_str!("../dane/fabula.txt");
const POBOCZNE: [&str; 3] = [
    include_str!("../dane/poboczne_1.txt"),
    include_str!("../dane/poboczne_2.txt"),
    include_str!("../dane/poboczne_3.txt"),
];

/// Ile zleceń z puli może jednocześnie czekać „do wzięcia” (żeby nie zasypać gracza ogłoszeniami).
pub const MAX_ZLECEN: usize = 3;
/// Co ile dni najwcześniej pojawia się nowe zlecenie z puli.
pub const ODSTEP_ZLECEN: i64 = 3;
/// Po ilu dniach nieprzyjęte zlecenie znika (i wraca najwcześniej po `POWROT_ZLECENIA` dniach).
pub const WAZNOSC_ZLECENIA: i64 = 21;
pub const POWROT_ZLECENIA: i64 = 60;
/// Najkrótsza przerwa, po której powtarzalne zlecenie z puli wraca.
pub const MIN_POWROT: i64 = 300;

// ------------------------------------------------------------------ efekty
#[derive(Clone, Debug, Default)]
pub struct Efekt {
    pub n: f64,
    pub r: f64,
    pub z: f64,
    pub o: f64,
    pub sb: f64,
    pub zd: f64,
    /// pieniądze w złotych z 1976 r. (przeliczane wskaźnikiem cen)
    pub k: f64,
    pub usd: f64,
    pub towary: Vec<(&'static str, f64)>,
}

fn liczba(t: &str) -> Result<f64, String> { t.trim_start_matches('+').parse::<f64>().map_err(|_| format!("zła liczba „{}”", t)) }

impl Efekt {
    pub fn parse(t: &'static str) -> Result<Efekt, String> {
        let mut e = Efekt::default();
        for tok in t.split_whitespace() {
            if let Some(r) = tok.strip_prefix("t:") {
                let p = r.rfind(|c| c == '+' || c == '-').ok_or_else(|| format!("zły towar „{}”", tok))?;
                let (tid, n) = (&r[..p], liczba(&r[p..])?);
                if !crate::dane::d().TOWARY.contains_key(tid) { return Err(format!("nieznany towar „{}”", tid)); }
                e.towary.push((tid, n));
                continue;
            }
            let p = tok.find(|c| c == '+' || c == '-').ok_or_else(|| format!("zły efekt „{}”", tok))?;
            let (k, v) = (&tok[..p], liczba(&tok[p..])?);
            match k {
                "n" => e.n += v, "r" => e.r += v, "z" => e.z += v, "o" => e.o += v, "sb" => e.sb += v,
                "zd" => e.zd += v, "k" => e.k += v, "$" => e.usd += v,
                _ => return Err(format!("nieznany efekt „{}”", tok)),
            }
        }
        Ok(e)
    }

    pub fn pusty(&self) -> bool {
        self.n == 0.0 && self.r == 0.0 && self.z == 0.0 && self.o == 0.0 && self.sb == 0.0 && self.zd == 0.0 && self.k == 0.0 && self.usd == 0.0 && self.towary.is_empty()
    }

    pub fn txt(&self, g: &Gra) -> String {
        let mut v: Vec<String> = vec![];
        let zn = |x: f64| if x > 0.0 { format!("+{}", py_g(x)) } else { format!("−{}", py_g(-x)) };
        if self.k > 0.0 { v.push(zl(kw(g, self.k))); }
        if self.k < 0.0 { v.push(format!("wydatek {}", zl(kw(g, -self.k)))); }
        if self.usd > 0.0 { v.push(usd(self.usd)); }
        if self.usd < 0.0 { v.push(format!("wydatek {}", usd(-self.usd))); }
        for (t, n) in &self.towary {
            let nazwa = tow(t).n.clone();
            if *n > 0.0 { v.push(format!("{} × {}", py_g(*n), nazwa)); } else { v.push(format!("tracisz {} × {}", py_g(-*n), nazwa)); }
        }
        for (x, co) in [(self.n, "nastroju"), (self.zd, "zdrowia"), (self.r, "reputacji"), (self.z, "znajomości"), (self.o, "opozycji"), (self.sb, "uwagi SB")] {
            if x != 0.0 { v.push(format!("{} {}", zn(x), co)); }
        }
        if v.is_empty() { s("czyste sumienie") } else { v.join(", ") }
    }

    pub fn zastosuj(&self, g: &mut Gra) {
        g.nastroj += self.n; g.reputacja += self.r; g.znajomosci += self.z; g.opozycja += self.o; g.sb += self.sb; g.zdrowie += self.zd;
        if self.k != 0.0 {
            let mut k = kw(g, self.k);
            if k < 0.0 { k = -(-k).min(g.gotowka.max(0.0)); }
            g.gotowka_zmien(k);
        }
        if self.usd != 0.0 {
            let u = if self.usd < 0.0 { -(-self.usd).min(g.dolary.max(0.0)) } else { self.usd };
            g.dolary = py_round_n(g.dolary + u, 2);
        }
        for (t, n) in &self.towary {
            if *n > 0.0 { g.dodaj(t, *n); } else { let a = g.ile(t).min(-*n); g.zabierz(t, a); }
        }
    }
}

// ------------------------------------------------------------------ wymagania
/// Etap przygotowawczy, który zalicza się sam.
#[derive(Clone, Debug)]
pub enum Wym {
    Dniowki(i64),
    /// fragment nazwy akcji, ile razy
    Akcja(&'static str, i64),
    Kolejka(f64),
    Dni(i64),
    Znajomosci(f64),
    Reputacja(f64),
    Ma(&'static str, f64),
}

/// Co trzeba oddać / zrobić na miejscu.
#[derive(Clone, Debug)]
pub enum Daj {
    Nic,
    Towar(&'static str, f64),
    Wodka(f64),
    Czas(f64),
    Placi(f64),
}

#[derive(Clone, Debug)]
pub struct Opcja {
    pub etykieta: &'static str,
    pub wynik: &'static str,
    pub ef: Efekt,
}

#[derive(Clone, Debug)]
pub struct Opis {
    pub id: &'static str,
    pub glowna: bool,
    pub nr: usize,
    pub kto: &'static str,
    pub gdzie: &'static str,
    pub tytul: &'static str,
    pub wstep: &'static str,
    /// misje: od kiedy i do kiedy (okno historyczne)
    pub od: i64,
    pub do_: i64,
    pub poprz: Option<(&'static str, i64)>,
    /// zadania poboczne: lata, miesiące, termin (dni), co ile wraca
    pub lata: (i64, i64),
    pub mies: (i64, i64),
    pub termin: i64,
    pub powtorz: i64,
    pub war: Vec<&'static str>,
    pub wym: Option<(Wym, Option<&'static str>)>,
    pub daj: Daj,
    pub akcja: &'static str,
    pub koniec: &'static str,
    pub nagroda: Efekt,
    pub pytanie: &'static str,
    pub dobro: Option<Opcja>,
    pub zlo: Option<Opcja>,
}

pub const WARUNKI: [&str; 18] = ["cywil", "zolnierz", "mo", "sluzba", "rozkaz_zaklad", "praca", "rodzice", "wlasne", "auto", "partia", "niepartia", "solidarnosc", "opozycja", "stan", "nietw", "malzonek", "dzialka", "telefon"];

fn warunek(g: &Gra, w: &str) -> bool {
    match w {
        "praca" => g.cywil_w_pracy(),
        "cywil" => !g.sluzba(),
        "zolnierz" => g.zolnierz(),
        "mo" => g.funkcjonariusz(),
        "sluzba" | "rozkaz_zaklad" => g.sluzba(),
        "rodzice" => g.mieszkanie == "rodzice",
        "wlasne" => g.mieszkanie != "rodzice",
        "auto" => g.samochod.is_some(),
        "partia" => g.partia,
        "niepartia" => !g.partia,
        "solidarnosc" => g.solidarnosc || g.opozycja >= 10.0,
        "opozycja" => g.opozycja >= 5.0 || g.solidarnosc,
        "stan" => g.stan_wojenny(),
        "nietw" => !g.tw,
        "malzonek" => g.malzonek,
        "dzialka" => g.dzialka,
        "telefon" => g.telefon,
        _ => true,
    }
}

/// Tekst z odmianą: {imie}, {on/ona} – forma dla mężczyzny|kobiety.
pub fn tekst(g: &Gra, t: &str) -> String {
    let mut w = String::with_capacity(t.len() + 16);
    let mut r = t;
    while let Some(a) = r.find('{') {
        w.push_str(&r[..a]);
        let reszta = &r[a + 1..];
        match reszta.find('}') {
            Some(b) => {
                let x = &reszta[..b];
                if x == "imie" { w.push_str(g.imie.split_whitespace().next().unwrap_or(&g.imie)); }
                else if let Some((m, k)) = x.split_once('/') { w.push_str(g.p(m, k)); }
                else { w.push_str(x); }
                r = &reszta[b + 1..];
            }
            None => { w.push_str(&r[a..]); r = ""; }
        }
    }
    w.push_str(r);
    w
}

// ------------------------------------------------------------------ czytanie plików
fn data_txt(t: &str) -> Result<i64, String> {
    let v: Vec<i64> = t.trim().split('-').map(|x| x.parse::<i64>().map_err(|_| format!("zła data „{}”", t))).collect::<Result<_, _>>()?;
    if v.len() != 3 { return Err(format!("zła data „{}”", t)); }
    Ok(D(v[0], v[1], v[2]))
}
fn zakres(t: &str) -> Result<(i64, i64), String> {
    let t = t.trim();
    match t.split_once('-') {
        Some((a, b)) => Ok((a.trim().parse().map_err(|_| format!("zły zakres „{}”", t))?, b.trim().parse().map_err(|_| format!("zły zakres „{}”", t))?)),
        None => { let x = t.parse().map_err(|_| format!("zły zakres „{}”", t))?; Ok((x, x)) }
    }
}
fn towar_ok(tid: &str) -> Result<(), String> {
    if crate::dane::d().TOWARY.contains_key(tid) { Ok(()) } else { Err(format!("nieznany towar „{}”", tid)) }
}

fn wym_parse(t: &'static str) -> Result<(Wym, Option<&'static str>), String> {
    let (t, opis) = match t.split_once('|') { Some((a, b)) => (a.trim(), Some(b.trim())), None => (t.trim(), None) };
    let c: Vec<&'static str> = t.split_whitespace().collect();
    let n = |i: usize| -> Result<f64, String> { c.get(i).ok_or_else(|| format!("brak liczby w „{}”", t)).and_then(|x| liczba(x)) };
    let w = match c.first().copied() {
        Some("dniowki") => Wym::Dniowki(n(1)? as i64),
        Some("akcja") => {
            // akcja <fragment nazwy akcji (może mieć spacje)> <ile>
            if c.len() < 3 { return Err(format!("zła akcja „{}”", t)); }
            let ile = n(c.len() - 1)? as i64;
            let a = t.find(c[1]).unwrap();
            let b = t.rfind(c[c.len() - 1]).unwrap();
            Wym::Akcja(t[a..b].trim(), ile)
        }
        Some("kolejka") => Wym::Kolejka(n(1)?),
        Some("dni") => Wym::Dni(n(1)? as i64),
        Some("znajomosci") => Wym::Znajomosci(n(1)?),
        Some("reputacja") => Wym::Reputacja(n(1)?),
        Some("ma") => { let tid = *c.get(1).ok_or("brak towaru")?; towar_ok(tid)?; Wym::Ma(tid, n(2)?) }
        _ => return Err(format!("nieznane wymaganie „{}”", t)),
    };
    if let Wym::Akcja(_, _) = w { if opis.is_none() { return Err(format!("akcja bez opisu „{}”", t)); } }
    Ok((w, opis))
}

fn daj_parse(t: &'static str) -> Result<Daj, String> {
    let c: Vec<&'static str> = t.split_whitespace().collect();
    let n = |i: usize| -> Result<f64, String> { c.get(i).ok_or_else(|| format!("brak liczby w „{}”", t)).and_then(|x| liczba(x)) };
    Ok(match c.first().copied() {
        None | Some("nic") => Daj::Nic,
        Some("towar") => { let tid = *c.get(1).ok_or("brak towaru")?; towar_ok(tid)?; Daj::Towar(tid, n(2)?) }
        Some("wodka") => Daj::Wodka(n(1)?),
        Some("czas") => Daj::Czas(n(1)?),
        Some("placi") => Daj::Placi(n(1)?),
        _ => return Err(format!("nieznane „D:” „{}”", t)),
    })
}

fn opcja_parse(t: &'static str) -> Result<Opcja, String> {
    let c: Vec<&'static str> = t.split('|').map(|x| x.trim()).collect();
    if c.len() != 3 { return Err(format!("opcja musi mieć 3 części: „{}”", t)); }
    Ok(Opcja { etykieta: c[0], wynik: c[1], ef: Efekt::parse(c[2])? })
}

fn pusty_opis(glowna: bool) -> Opis {
    Opis { id: "", glowna, nr: 0, kto: "", gdzie: "", tytul: "", wstep: "", od: 0, do_: 0, poprz: None, lata: (1976, 1989), mies: (1, 12),
        termin: 0, powtorz: 0, war: vec![], wym: None, daj: Daj::Nic, akcja: "", koniec: "", nagroda: Efekt::default(), pytanie: "", dobro: None, zlo: None }
}

fn czytaj(tekst: &'static str, glowna: bool, plik: &str) -> Result<Vec<Opis>, String> {
    let mut v: Vec<Opis> = vec![];
    for (nr_l, linia) in tekst.lines().enumerate() {
        let l = linia.trim();
        if l.is_empty() || l.starts_with("//") { continue; }
        let blad = |e: String| format!("{}:{}: {}", plik, nr_l + 1, e);
        if let Some(h) = l.strip_prefix("# ") {
            let c: Vec<&'static str> = h.split('|').map(|x| x.trim()).collect();
            let mut o = pusty_opis(glowna);
            if glowna {
                if c.len() != 5 { return Err(blad(s("nagłówek misji: # id | data | kto | gdzie | tytuł"))); }
                o.id = c[0]; o.od = data_txt(c[1]).map_err(blad)?; o.kto = c[2]; o.gdzie = c[3]; o.tytul = c[4];
            } else {
                if c.len() != 8 { return Err(blad(s("nagłówek zadania: # id | kto | gdzie | tytuł | lata | miesiące | termin | co ile"))); }
                o.id = c[0]; o.kto = c[1]; o.gdzie = c[2]; o.tytul = c[3];
                o.lata = zakres(c[4]).map_err(blad)?; o.mies = zakres(c[5]).map_err(blad)?;
                o.termin = c[6].parse().map_err(|_| blad(s("zły termin")))?;
                // powtarzalne zlecenia wracają najwyżej raz w roku – żeby pula się nie zapętlała
                let p: i64 = c[7].parse().map_err(|_| blad(s("złe „co ile”")))?;
                o.powtorz = if p > 0 { p.max(MIN_POWROT) } else { 0 };
            }
            if miejsce(o.gdzie).is_empty() { return Err(blad(format!("nieznane miejsce „{}”", o.gdzie))); }
            v.push(o);
            continue;
        }
        let o = v.last_mut().ok_or_else(|| blad(s("linia przed pierwszym nagłówkiem")))?;
        let (k, t) = l.split_once(':').ok_or_else(|| blad(format!("brak „klucz:” w „{}”", l)))?;
        let t: &'static str = t.trim();
        match k.trim() {
            "W" => o.wstep = t,
            "P" => o.wym = Some(wym_parse(t).map_err(blad)?),
            "D" => o.daj = daj_parse(t).map_err(blad)?,
            "A" => o.akcja = t,
            "K" => o.koniec = t,
            "N" => o.nagroda = Efekt::parse(t).map_err(blad)?,
            "Q" => o.pytanie = t,
            "+" => o.dobro = Some(opcja_parse(t).map_err(blad)?),
            "-" => o.zlo = Some(opcja_parse(t).map_err(blad)?),
            "?" => {
                for w in t.split_whitespace() {
                    if !WARUNKI.contains(&w) { return Err(blad(format!("nieznany warunek „{}”", w))); }
                    o.war.push(w);
                }
            }
            x => return Err(blad(format!("nieznany klucz „{}”", x))),
        }
    }
    for o in &v {
        let b = |e: &str| format!("{}: {}: {}", plik, o.id, e);
        if o.wstep.is_empty() || o.akcja.is_empty() || o.tytul.is_empty() || o.kto.is_empty() { return Err(b("brak W:, A:, tytułu albo zleceniodawcy")); }
        if glowna && (o.pytanie.is_empty() || o.dobro.is_none() || o.zlo.is_none()) { return Err(b("misja potrzebuje Q:, + i -")); }
        if !glowna && (o.koniec.is_empty() || o.nagroda.pusty()) { return Err(b("zadanie poboczne potrzebuje K: i N:")); }
        if o.akcja.chars().count() > 60 { return Err(b("za długa nazwa akcji")); }
        if o.akcja.contains('{') || o.tytul.contains('{') || o.kto.contains('{') { return Err(b("odmiana {…/…} tylko w W:, K:, Q: i odpowiedziach")); }
        if o.id.len() != 4 || !(o.id.starts_with(if glowna { 'f' } else { 'p' })) { return Err(b("identyfikator: f001… dla misji, p001… dla zadań")); }
    }
    Ok(v)
}

pub fn opisy() -> &'static [Opis] {
    static O: OnceLock<Vec<Opis>> = OnceLock::new();
    O.get_or_init(|| wczytaj().unwrap_or_else(|e| panic!("zadania: {}", e)))
}

pub fn wczytaj() -> Result<Vec<Opis>, String> {
    let mut fab = czytaj(FABULA, true, "fabula.txt")?;
    // okna historyczne: misja trwa najdłużej do początku misji o dwie dalej (min. 60 dni)
    let n = fab.len();
    for i in 0..n {
        if i > 0 && fab[i].od <= fab[i - 1].od { return Err(format!("fabula.txt: {}: daty misji muszą rosnąć", fab[i].id)); }
        let koniec = if i + 2 < n { fab[i + 2].od - 1 } else { D(1989, 12, 30) };
        fab[i].do_ = koniec.max(fab[i].od + 60).min(D(1989, 12, 30));
        fab[i].nr = i + 1;
    }
    for i in 1..n { fab[i].poprz = Some((fab[i - 1].id, fab[i - 1].do_)); }
    let mut v = fab;
    for (i, t) in POBOCZNE.iter().enumerate() {
        let mut p = czytaj(t, false, &format!("poboczne_{}.txt", i + 1))?;
        v.append(&mut p);
    }
    let mut ids: Vec<&str> = v.iter().map(|o| o.id).collect();
    ids.sort();
    for w in ids.windows(2) { if w[0] == w[1] { return Err(format!("powtórzony identyfikator {}", w[0])); } }
    Ok(v)
}

// ------------------------------------------------------------------ zachowanie w grze
/// Czy to zlecenie z puli (podlega limitowi ogłoszeń).
pub fn z_puli(id: &str) -> bool { id.len() == 4 && id.starts_with('p') }
/// Czy to misja fabularna z wyborem.
pub fn kronika(id: &str) -> bool { id.len() == 4 && id.starts_with('f') }

fn opis(id: &str) -> Option<&'static Opis> {
    static M: OnceLock<std::collections::HashMap<&'static str, usize>> = OnceLock::new();
    let m = M.get_or_init(|| opisy().iter().enumerate().map(|(i, o)| (o.id, i)).collect());
    m.get(id).map(|&i| &opisy()[i])
}

/// Godziny otwarcia miejsca.
fn czynne(g: &Gra, gdzie: &str) -> String {
    match gdzie {
        x if x.starts_with("z_") => w_pracy(g),
        x if x.starts_with("g_") || x.starts_with("k_") => w_sluzbie(g),
        "pko" | "poczta" | "spoldzielnia" | "polmozbyt" | "urzad" | "mo" | "przychodnia" | "gielda" => g.w_godz(8, 18),
        "apteka" | "pewex" | "dt" | "spozywczy" | "miesny" | "rybny" | "monopolowy" | "kiosk" | "bazar" => g.w_godz(7, 19),
        "kino" | "domkultury" | "restauracja" | "bar" => g.w_godz(10, 22),
        "kosciol" => g.w_godz(7, 20),
        "pks" => g.w_godz(5, 22),
        "dzialki" | "park" => if g.godzina > 20.0 { s("robi się ciemno") } else { s("") },
        _ => s(""),
    }
}

fn daj_txt(d: &Daj, g: &Gra) -> String {
    match d {
        Daj::Nic => s(""),
        Daj::Towar(t, n) => format!("{} × {}", py_g(*n), tow(t).n),
        Daj::Wodka(n) => format!("{} × wódka", py_g(*n)),
        Daj::Czas(h) => format!("{} h czasu", py_g(*h)),
        Daj::Placi(k) => zl(kw(g, *k)),
    }
}

fn daj_brak(d: &Daj, g: &Gra) -> String {
    match d {
        Daj::Nic => s(""),
        Daj::Towar(t, n) => if g.ile(t) + 1e-9 >= *n { s("") } else { format!("potrzeba: {} × {} (masz {})", py_g(*n), tow(t).n, py_g(py_round_n(g.ile(t), 1))) },
        Daj::Wodka(n) => if wodki(g) + 1e-9 >= *n { s("") } else { format!("potrzeba {} × wódka (masz {})", py_g(*n), py_g(wodki(g))) },
        Daj::Czas(h) => if g.ma_czas(*h) { s("") } else { format!("za mało czasu ({} h)", py_g(*h)) },
        Daj::Placi(k) => if g.gotowka + 1e-9 >= kw(g, *k) { s("") } else { format!("potrzeba {}", zl(kw(g, *k))) },
    }
}

fn daj_postep(d: &Daj, g: &Gra) -> Option<(f64, f64)> {
    match d {
        Daj::Towar(t, n) => Some((g.ile(t).min(*n), *n)),
        Daj::Wodka(n) => Some((wodki(g).min(*n), *n)),
        _ => None,
    }
}

fn daj_wykonaj(d: &Daj, g: &mut Gra) {
    match d {
        Daj::Nic => {}
        Daj::Towar(t, n) => g.zabierz(t, *n),
        Daj::Wodka(n) => zabierz_wodki(g, *n),
        Daj::Czas(h) => { g.uplyw(*h); g.zdrowie += 0.5; }
        Daj::Placi(k) => { let x = kw(g, *k); g.gotowka_zmien(-x); }
    }
}

fn wym_cel(w: &Wym, opis: Option<&str>) -> String {
    if let Some(o) = opis { return s(o); }
    match w {
        Wym::Dniowki(n) => format!("Przepracuj {} {} w zakładzie", n, if *n == 1 { "dniówkę" } else if (2..=4).contains(n) { "dniówki" } else { "dniówek" }),
        Wym::Akcja(a, n) => format!("{} ({} ×)", a, n),
        Wym::Kolejka(h) => format!("Postój w kolejkach łącznie {} godzin", py_g(*h)),
        Wym::Dni(n) => format!("Odczekaj {} dni", n),
        Wym::Znajomosci(x) => format!("Zbuduj znajomości do poziomu {}", py_g(*x)),
        Wym::Reputacja(x) => format!("Dojdź do reputacji {}", py_g(*x)),
        Wym::Ma(t, n) => format!("Zdobądź {} × {}", py_g(*n), tow(t).n),
    }
}

fn wym_etap(o: &'static Opis, w: &'static Wym, opis: Option<&'static str>) -> Etap {
    let cel = move |_: &Gra, _: &StanZad| wym_cel(w, opis);
    match w {
        Wym::Dniowki(n) => auto(cel, "z_stanowisko", move |_, z| z.licz >= *n).l("dniowka").p(move |_, z| Some((z.licz as f64, *n as f64))),
        Wym::Akcja(a, n) => auto(cel, "", move |_, z| z.licz >= *n).l(a).p(move |_, z| Some((z.licz as f64, *n as f64))),
        Wym::Kolejka(h) => auto(cel, "spozywczy", move |g, z| g.stat_v("kolejki_h") - z.baza >= *h)
            .b(|g| g.stat_v("kolejki_h")).p(move |g, z| Some((g.stat_v("kolejki_h") - z.baza, *h))),
        Wym::Dni(n) => auto(cel, o.gdzie, move |g, z| g.dzien - z.od >= *n).p(move |g, z| Some(((g.dzien - z.od) as f64, *n as f64))),
        Wym::Znajomosci(x) => auto(cel, "", move |g, _| g.znajomosci >= *x).p(move |g, _| Some((g.znajomosci, *x))),
        Wym::Reputacja(x) => auto(cel, "", move |g, _| g.reputacja >= *x).p(move |g, _| Some((g.reputacja, *x))),
        Wym::Ma(t, n) => auto(cel, "", move |g, _| g.ile(t) + 1e-9 >= *n).p(move |g, _| Some((g.ile(t).min(*n), *n))),
    }
}

fn cel_oddaj(o: &Opis, g: &Gra) -> String {
    let d = daj_txt(&o.daj, g);
    let a = tekst(g, o.akcja);
    let m = miejsce(o.gdzie);
    if d.is_empty() || matches!(o.daj, Daj::Czas(_)) {
        if d.is_empty() { format!("{} ({})", a, m) } else { format!("{} – {} ({})", a, d, m) }
    } else { format!("{} – potrzeba: {} ({})", a, d, m) }
}

fn rok_ok(g: &Gra, o: &Opis) -> bool {
    let d = g.data();
    let m_ok = if o.mies.0 <= o.mies.1 { o.mies.0 <= d.m && d.m <= o.mies.1 } else { d.m >= o.mies.0 || d.m <= o.mies.1 };
    o.lata.0 <= d.y && d.y <= o.lata.1 && m_ok
}

fn dostepne(g: &Gra, o: &Opis) -> bool {
    if !o.war.iter().all(|w| warunek(g, w)) { return false; }
    if o.gdzie.starts_with("z_") && !(g.cywil_w_pracy() || (g.sluzba() && o.war.contains(&"rozkaz_zaklad"))) { return false; }
    if o.gdzie.starts_with("g_") && !g.zolnierz() { return false; }
    if o.gdzie.starts_with("k_") && !g.funkcjonariusz() { return false; }
    if o.glowna {
        if g.dzien < o.od || g.dzien > o.do_ - 10 { return false; }
        match o.poprz {
            None => true,
            Some((p, p_do)) => match g.zadania.get(p) {
                Some(st) if st.stan == "zrobione" || st.stan == "nieudane" => true,
                Some(st) if st.stan == "aktywne" => false,
                _ => g.dzien > p_do,
            },
        }
    } else {
        if !rok_ok(g, o) || g.dzien < start_dzien() + 3 { return false; }
        if !g.cooldown.contains_key(&format!("zl_{}", o.id)) { return true_if_towar(g, o); }
        true_if_towar(g, o) && g.cd(&format!("zl_{}", o.id))
    }
}

fn true_if_towar(g: &Gra, o: &Opis) -> bool {
    if let Daj::Towar(t, _) = o.daj { g.towar_w_epoce(t) } else { true }
}

fn wybor_opcji(o: &Opis, w: i64) -> Option<&Opcja> { match w { 1 => o.dobro.as_ref(), 2 => o.zlo.as_ref(), _ => None } }

fn nagroda_txt(g: &Gra, o: &Opis, st: &StanZad) -> String {
    if !o.glowna { return o.nagroda.txt(g); }
    let wsp = if o.nagroda.pusty() { s("") } else { format!("{}; ", o.nagroda.txt(g)) };
    match wybor_opcji(o, st.wybor) {
        Some(op) => format!("{}{}", wsp, op.ef.txt(g)),
        None => format!("{}zależy od wyboru – dobro: {}; zło: {}", wsp, o.dobro.as_ref().unwrap().ef.txt(g), o.zlo.as_ref().unwrap().ef.txt(g)),
    }
}

fn wykonaj(g: &mut Gra, o: &'static Opis, st: &mut StanZad) -> R {
    if o.glowna {
        let (a, b) = (o.dobro.as_ref().unwrap(), o.zlo.as_ref().unwrap());
        // kolejność odpowiedzi zmienia się z misji na misję – dobra nie zawsze jest pierwsza
        let zamiana = o.nr % 2 == 0;
        let opcje = if zamiana { vec![tekst(g, b.etykieta), tekst(g, a.etykieta)] } else { vec![tekst(g, a.etykieta), tekst(g, b.etykieta)] };
        let tyt = format!("Wybór – {}", o.tytul.replace(['„', '”'], ""));
        let t = format!("{}\n\nDobro: {}\nZło: {}", tekst(g, o.pytanie), a.ef.txt(g), b.ef.txt(g));
        let i = g.wybor(&tyt, &t, &opcje)?;
        let dobro = (i == 0) != zamiana;
        daj_wykonaj(&o.daj, g);
        g.uplyw(0.5);
        st.wybor = if dobro { 1 } else { 2 };
        let op = if dobro { a } else { b };
        let w = tekst(g, op.wynik);
        g.log(&w, if dobro { "dobry" } else { "info" });
    } else {
        daj_wykonaj(&o.daj, g);
        let k = tekst(g, o.koniec);
        g.log(&k, "info");
    }
    Ok(())
}

fn nagroda(g: &mut Gra, o: &'static Opis, st: &StanZad) {
    o.nagroda.zastosuj(g);
    if let Some(op) = wybor_opcji(o, st.wybor) { op.ef.zastosuj(g); }
    if o.glowna && o.nr == opisy().iter().filter(|x| x.glowna).count() {
        let (d, z) = sumienie(g);
        let t = if d > z * 2 { "Kiedyś wnuki zapytają, jak to było. Będziesz mógł patrzeć im w oczy." }
            else if z > d * 2 { "Dorobek jest – ale w lustrze patrzy na Ciebie ktoś, kogo nie bardzo lubisz." }
            else { "Raz tak, raz inaczej – jak większość. Nikt nie był bohaterem, nikt nie był świętym." };
        let txt = format!("Bilans sumienia z lat 1976–1989: {} dobrych wyborów, {} złych. {}", d, z, t);
        g.log(&txt, "event");
    }
}

/// (dobre, złe) wybory w misjach Kroniki.
pub fn sumienie(g: &Gra) -> (i64, i64) {
    let mut d = 0;
    let mut z = 0;
    for (k, v) in &g.zadania {
        if !kronika(k) || v.stan != "zrobione" { continue; }
        match v.wybor { 1 => d += 1, 2 => z += 1, _ => {} }
    }
    (d, z)
}

/// Etykieta wybranej odpowiedzi (do historii zadań).
pub fn wybor_txt(id: &str, w: i64) -> Option<(&'static str, &'static str)> {
    let o = opis(id)?;
    wybor_opcji(o, w).map(|op| (op.etykieta, if w == 1 { "dobro" } else { "zlo" }))
}

pub fn definicje() -> Vec<Zad> {
    opisy().iter().map(|o: &'static Opis| {
        let mut etapy = vec![];
        if let Some((w, opis)) = &o.wym { etapy.push(wym_etap(o, w, *opis)); }
        let d: &'static Daj = &o.daj;
        etapy.push(oddaj(move |g, _| cel_oddaj(o, g), o.gdzie, o.akcja,
            move |g, _| { let c = czynne(g, o.gdzie); if !c.is_empty() { c } else { daj_brak(d, g) } },
            move |g, st| wykonaj(g, o, st)).p(move |g, _| daj_postep(d, g)));
        Zad {
            id: o.id, glowna: o.glowna, tytul: o.tytul, kto: o.kto, gdzie: o.gdzie,
            wstep: fw(move |g| tekst(g, o.wstep)), po: "",
            dostepne: fd(move |g| dostepne(g, o)),
            termin: ft(move |_, z| if o.glowna { o.do_ } else if o.termin > 0 { z.przyjete + o.termin } else { 0 }),
            co_ile: o.powtorz, etapy,
            nagroda_txt: fs(move |g, z| nagroda_txt(g, o, z)),
            nagroda: fnag(move |g, z| nagroda(g, o, z)),
        }
    }).collect()
}

#[cfg(test)]
mod testy {
    use super::*;

    #[test]
    fn pliki_zadan() {
        let v = wczytaj().unwrap_or_else(|e| panic!("{}", e));
        let fab = v.iter().filter(|o| o.glowna).count();
        let pob = v.len() - fab;
        println!("misje: {}, zadania poboczne: {}", fab, pob);
        // fragmenty nazw akcji, które naprawdę istnieją w grze
        let akcje = ["Kino", "Msza", "Odwiedź znajomych", "Oglądaj telewizję", "Poczytaj prasę", "Wolna Europa", "Czas z rodziną",
            "Spacer po osiedlu", "Nadgodziny", "Partyjka tysiąca", "Obiad w barze mlecznym", "Dancing", "Polskie Radio", "Przychodnia",
            "Rada Zakładowa", "Odpoczynek", "Restauracja", "Praca na działce", "Fucha"];
        for o in &v {
            if let Some((Wym::Akcja(a, _), _)) = &o.wym { assert!(akcje.contains(a), "{}: nieznana akcja „{}”", o.id, a); }
            for t in [o.wstep, o.koniec, o.pytanie] { assert_eq!(t.matches('{').count(), t.matches('}').count(), "{}: nawiasy {{}}", o.id); }
            if !o.glowna { assert!(o.lata.0 >= 1976 && o.lata.1 <= 1989 && o.lata.0 <= o.lata.1, "{}: lata", o.id); }
            if o.glowna { assert!(o.do_ - o.od >= 14, "{}: okno misji", o.id); }
        }
    }
}
