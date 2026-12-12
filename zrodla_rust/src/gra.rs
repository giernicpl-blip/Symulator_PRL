//! Rdzeń gry: stan postaci, pomocnicze obliczenia, kartki i sklepy (odpowiednik klasy Gra z Pythona).

use crate::dane::{self, d, tow};
use crate::los::Los;
use crate::narz::*;
use indexmap::IndexMap;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

pub const KONIEC_DNIA: f64 = 22.0;
pub fn start_dzien() -> i64 { D(1976, 1, 5) }
pub fn koniec_gry() -> i64 { D(1989, 12, 31) }

/// Silnik potrzebuje odpowiedzi gracza (okno w przeglądarce) – akcja zostanie powtórzona z odpowiedzią.
#[derive(Debug, Clone)]
pub struct Potrzeba(pub Value);
pub type R<T = ()> = Result<T, Potrzeba>;

#[derive(Clone, Default)]
pub struct Ui {
    pub odp: Vec<Option<i64>>,
    pub i: usize,
    pub bot: bool,
}

#[derive(Clone, Serialize, Deserialize, Debug, PartialEq)]
pub struct Sesja {
    pub sklep: String,
    pub towary: IndexMap<String, i64>,
    pub spod_lady: bool,
}

#[derive(Clone, Serialize, Deserialize, Debug)]
pub struct Przedplata { pub model: String, pub termin: i64 }

#[derive(Clone, Serialize, Deserialize, Debug)]
pub struct Wniosek { pub typ: String, pub termin: i64 }

#[derive(Clone, Serialize, Deserialize)]
pub struct Gra {
    pub imie: String,
    pub plec: String,
    pub miasto: String,
    pub zaklad: String,
    pub stanowisko: String,
    pub pensja_baza: f64,
    pub gornik: bool,
    pub dzien: i64,
    pub godzina: f64,
    pub gotowka: f64,
    pub dolary: f64,
    pub pko: f64,
    pub zdrowie: f64,
    pub nastroj: f64,
    pub reputacja: f64,
    pub znajomosci: f64,
    pub opozycja: f64,
    pub sb: f64,
    pub partia: bool,
    pub solidarnosc: bool,
    pub tw: bool,
    pub palacz: bool,
    pub alkohol: f64,
    pub odwyk: i64,
    pub ekw: IndexMap<String, f64>,
    pub kartki: IndexMap<String, f64>,
    pub trwale: Vec<String>,
    pub mieszkanie: String,
    pub ksiazeczka: bool,
    pub wklad: f64,
    pub wklad_wym: f64,
    pub mieszk_termin: Option<i64>,
    pub samochod: Option<String>,
    pub przedplata: Option<Przedplata>,
    pub talon_do: i64,
    pub telefon: bool,
    pub telefon_termin: Option<i64>,
    pub paszport: Option<String>,
    pub paszport_wniosek: Option<Wniosek>,
    pub urlop: i64,
    pub l4_do: i64,
    pub dzis_praca: bool,
    pub dni_przepr: i64,
    pub dni_l4: i64,
    pub dni_rob: i64,
    pub nieobecnosci: Vec<i64>,
    pub zatrudniony: bool,
    pub bezrobotny_od: Option<i64>,
    pub listy: IndexMap<String, i64>,
    pub apel_dzis: bool,
    pub stacz: bool,
    pub dt_rzucili: Option<String>,
    pub dostawa: IndexMap<String, bool>,
    pub rzucili_papier: bool,
    pub dzialka: bool,
    pub plony: i64,
    pub partner: Option<String>,
    pub relacja: f64,
    pub zareczyny: bool,
    pub malzonek: bool,
    pub dzieci: i64,
    pub cooldown: IndexMap<String, i64>,
    pub flagi: Vec<String>,
    pub kupony: i64,
    pub kredyt: f64,
    pub zjedzone_dzis: f64,
    pub dni_bez_miesa: i64,
    pub glod_dni: i64,
    pub wczasy_termin: Option<i64>,
    pub akcje_dzis: Vec<String>,
    pub strajk_wujek: bool,
    pub nieobecny: bool,
    pub nieobecny_typ: Option<String>,
    pub przerwij: bool,
    pub stat: IndexMap<String, f64>,
    pub koniec: Option<String>,
    pub w_podrozy: Option<String>,
    pub nocleg_rodzina: bool,
    pub mo_poszukiwany: i64,
    pub mo_wypil: i64,
    pub mo_notowany: i64,
    pub mo_donosy: i64,
    #[serde(default)] pub wojsko: bool,
    /// Indeks garnizonu w mieście (sluzba::GARNIZONY), tylko gdy wojsko.
    #[serde(default)] pub garnizon: i64,
    /// Stan kariery wojskowej (polityka, deputat, kursy) – wojsko.rs.
    #[serde(default)] pub woj: crate::wojsko::WojskoStan,
    /// Gracz jest funkcjonariuszem MO (wykluczające się z `wojsko`; patrz sluzba.rs).
    #[serde(default)] pub poz: crate::poligon::PoligonStan,
    #[serde(default)] pub milicja: bool,
    #[serde(default)] pub stopien_mo: i64,
    #[serde(default)] pub mo_kar: crate::milicja_sluzba::MoKar,
    #[serde(default)] pub stopien: i64,
    #[serde(default)] pub zadania: IndexMap<String, crate::zadania::StanZad>,
    #[serde(default)] pub kolega: crate::fuchy::Kolega,
    pub web_sesja: Option<Sesja>,
    #[serde(skip)] pub ui: Ui,
    #[serde(skip, default = "los_domyslny")] pub los: Los,
    #[serde(skip)] pub dziennik_nowe: Vec<(String, String)>,
}

fn los_domyslny() -> Los { Los::nowy(0) }

pub fn s(x: &str) -> String { x.to_string() }
pub fn sv(v: &[&str]) -> Vec<String> { v.iter().map(|x| x.to_string()).collect() }

impl Gra {
    pub fn nowa(imie: &str, plec: &str, miasto: &str, palacz: bool, los: Los, ui: Ui) -> R<Gra> {
        let m = &d().MIASTA[miasto];
        let mut ekw = IndexMap::new();
        for (k, v) in [("chleb", 1.0), ("maslo", 1.0), ("cukier", 2.0), ("herbata", 1.0), ("papier", 2.0), ("mydlo", 1.0),
            ("proszek", 1.0), ("wodka", 1.0), ("kasza", 1.0), ("konserwa", 2.0), ("jajka", 1.0)] { ekw.insert(s(k), v); }
        if palacz { ekw.insert(s("popularne"), 5.0); }
        let mut stat = IndexMap::new();
        for k in ["kolejki_h", "kolejki_n", "flaszki", "kino", "msza", "max_dolary", "nieudane_kolejki", "izba"] { stat.insert(s(k), 0.0); }
        let mut g = Gra {
            imie: s(imie), plec: s(plec), miasto: s(miasto), zaklad: m.zaklad.clone(), stanowisko: m.stanowisko.clone(),
            pensja_baza: m.pensja, gornik: m.gornik, dzien: start_dzien(), godzina: 8.0,
            gotowka: 2500.0, dolary: 0.0, pko: 6000.0, zdrowie: 85.0, nastroj: 55.0, reputacja: 50.0,
            znajomosci: 10.0, opozycja: 0.0, sb: 0.0, partia: false, solidarnosc: false, tw: false,
            palacz, alkohol: 10.0, odwyk: 0, ekw, kartki: IndexMap::new(), trwale: vec![], mieszkanie: s("rodzice"),
            ksiazeczka: false, wklad: 0.0, wklad_wym: 0.0, mieszk_termin: None, samochod: None, przedplata: None,
            talon_do: 0, telefon: false, telefon_termin: None, paszport: None, paszport_wniosek: None,
            urlop: 20, l4_do: 0, dzis_praca: false, dni_przepr: 0, dni_l4: 0, dni_rob: 0, nieobecnosci: vec![],
            zatrudniony: true, bezrobotny_od: None, listy: IndexMap::new(), apel_dzis: false, stacz: false,
            dt_rzucili: None, dostawa: IndexMap::new(), rzucili_papier: false, dzialka: false, plony: 0,
            partner: None, relacja: 0.0, zareczyny: false, malzonek: false, dzieci: 0, cooldown: IndexMap::new(),
            flagi: vec![], kupony: 0, kredyt: 0.0, zjedzone_dzis: 0.0, dni_bez_miesa: 0, glod_dni: 0,
            wczasy_termin: None, akcje_dzis: vec![], strajk_wujek: false, nieobecny: false, nieobecny_typ: None,
            przerwij: false, stat, koniec: None, w_podrozy: None, nocleg_rodzina: false,
            mo_poszukiwany: 0, mo_wypil: 0, mo_notowany: 0, mo_donosy: 0, wojsko: false, garnizon: 0, woj: Default::default(), milicja: false, poz: Default::default(), stopien_mo: 0, mo_kar: Default::default(), stopien: 0, zadania: IndexMap::new(), web_sesja: None,
            kolega: crate::fuchy::Kolega { imie: crate::fuchy::imie_kolegi(imie), ..Default::default() },
            ui, los, dziennik_nowe: vec![],
        };
        g.wydaj_kartki();
        g.rozpocznij_dzien()?;
        let t = format!("{}. Witaj, {}! Zaczynasz pracę w zakładzie: {} ({}). Na razie mieszkasz z rodzicami w M-3 na blokowisku – śpisz na wersalce w dużym pokoju.",
            data_txt(g.dzien), g.imie, g.zaklad, g.stanowisko);
        g.log(&t, "event");
        Ok(g)
    }

    // ------------------------------------------------------------ interfejs (pytania do gracza)
    pub fn daj(&mut self, pyt: Value) -> R<Option<i64>> {
        if self.ui.i < self.ui.odp.len() {
            let v = self.ui.odp[self.ui.i];
            self.ui.i += 1;
            return Ok(v);
        }
        Err(Potrzeba(pyt))
    }
    pub fn wybor(&mut self, tytul: &str, tekst: &str, opcje: &[String]) -> R<i64> {
        if self.ui.bot { return Ok(0); }
        let v = self.daj(json!({"typ": "wybor", "tytul": tytul, "tekst": tekst, "opcje": opcje}))?;
        Ok(v.unwrap_or(0))
    }
    pub fn info(&mut self, tytul: &str, tekst: &str) -> R {
        if self.ui.bot { return Ok(()); }
        self.daj(json!({"typ": "wybor", "tytul": tytul, "tekst": tekst, "opcje": ["OK"]}))?;
        Ok(())
    }
    pub fn liczba(&mut self, tytul: &str, tekst: &str, mn: f64, mx: f64) -> R<Option<i64>> {
        if mx < mn { return Ok(None); }
        if self.ui.bot { return Ok(None); }
        self.daj(json!({"typ": "liczba", "tytul": tytul, "tekst": tekst, "min": mn.trunc() as i64, "max": mx.trunc() as i64}))
    }
    pub fn ui_sklep(&mut self, sesja: Sesja) { self.web_sesja = Some(sesja); }

    // ------------------------------------------------------------ pomocnicze
    pub fn log(&mut self, txt: &str, tag: &str) { self.dziennik_nowe.push((txt.to_string(), tag.to_string())); }
    pub fn data(&self) -> Data { Data::z_ord(self.dzien) }
    pub fn idx_cen(&self) -> f64 { interp(&d().INDEKS_CEN, self.data()) }
    pub fn idx_plac(&self) -> f64 { interp(&d().INDEKS_PLAC, self.data()) }
    pub fn kurs(&self) -> f64 { interp(&d().KURS_CZARNY, self.data()) }
    pub fn kurs_nbp(&self) -> f64 { interp(&d().KURS_NBP, self.data()) }
    pub fn zaopatrzenie(&self) -> f64 { interp(&d().ZAOPATRZENIE, self.data()) }
    pub fn stan_wojenny(&self) -> bool { D(1981, 12, 13) <= self.dzien && self.dzien < D(1983, 7, 22) }
    pub fn epoka(&self) -> (&'static str, &'static str) {
        let o = self.dzien;
        if o < D(1980, 8, 14) { return ("gierek", "Epoka Gierka – „propaganda sukcesu”"); }
        if o < D(1981, 12, 13) { return ("solidarnosc", "Karnawał „Solidarności”"); }
        if o < D(1983, 7, 22) { return ("stan_wojenny", "Stan wojenny"); }
        if o < D(1989, 2, 6) { return ("jaruzelski", "Późny PRL – ekipa gen. Jaruzelskiego"); }
        ("przelom", "Przełom 1989 roku")
    }
    pub fn p<'a>(&self, m: &'a str, k: &'a str) -> &'a str { if self.plec == "M" { m } else { k } }
    pub fn zaokr(c: f64) -> f64 {
        if c < 100.0 { return py_round_n(c, 2); }
        if c < 5000.0 { return py_round(c); }
        py_round(c / 10.0) * 10.0
    }
    /// (czy_dolary, cena)
    pub fn cena(&self, tid: &str, sid: Option<&str>) -> (bool, f64) {
        let t = tow(tid);
        let c0 = t.c.unwrap_or(0.0);
        if sid == Some("pewex") || (c0 == 0.0 && t.usd.is_some()) {
            return (true, t.usd.unwrap_or(0.0));
        }
        let mut c = c0 * self.idx_cen();
        if sid == Some("bazar") { c *= interp(&d().MNOZNIK_BAZAR, self.data()); }
        (false, Gra::zaokr(c))
    }
    pub fn cena_txt(&self, tid: &str, sid: Option<&str>) -> String {
        let (u, c) = self.cena(tid, sid);
        if u { usd(c) } else { zl(c) }
    }
    pub fn pensja_teraz(&self) -> f64 { self.pensja_baza * self.idx_plac() }
    pub fn ma_czas(&self, h: f64) -> bool { self.godzina + h <= KONIEC_DNIA + 1e-6 }
    pub fn uplyw(&mut self, h: f64) { self.godzina += h; }
    pub fn ile(&self, tid: &str) -> f64 { *self.ekw.get(tid).unwrap_or(&0.0) }
    pub fn dodaj(&mut self, tid: &str, n: f64) {
        let v = self.ile(tid) + n;
        if let Some(x) = self.ekw.get_mut(tid) { *x = v; } else { self.ekw.insert(tid.to_string(), v); }
        if v < 0.01 { self.ekw.shift_remove(tid); }
    }
    pub fn zabierz(&mut self, tid: &str, n: f64) { self.dodaj(tid, -n); }
    pub fn gotowka_zmien(&mut self, x: f64) { self.gotowka = py_round_n(self.gotowka + x, 2); }
    pub fn ogranicz(&mut self) {
        self.zdrowie = ogr(self.zdrowie, 0.0, 100.0);
        self.nastroj = ogr(self.nastroj, 0.0, 100.0);
        self.reputacja = ogr(self.reputacja, 0.0, 100.0);
        self.znajomosci = ogr(self.znajomosci, 0.0, 100.0);
        self.opozycja = ogr(self.opozycja, 0.0, 100.0);
        self.sb = ogr(self.sb, 0.0, 100.0);
        self.alkohol = ogr(self.alkohol, 0.0, 100.0);
        self.relacja = ogr(self.relacja, 0.0, 100.0);
        let m = self.stat_v("max_dolary").max(self.dolary);
        self.stat.insert(s("max_dolary"), m);
    }
    pub fn stat_v(&self, k: &str) -> f64 { *self.stat.get(k).unwrap_or(&0.0) }
    pub fn stat_dodaj(&mut self, k: &str, v: f64) {
        let x = self.stat_v(k) + v;
        if let Some(e) = self.stat.get_mut(k) { *e = x; } else { self.stat.insert(k.to_string(), x); }
    }
    pub fn cd(&self, k: &str) -> bool { self.dzien >= *self.cooldown.get(k).unwrap_or(&0) }
    pub fn ustaw_cd(&mut self, k: &str, dni: i64) {
        let v = self.dzien + dni;
        if let Some(e) = self.cooldown.get_mut(k) { *e = v; } else { self.cooldown.insert(k.to_string(), v); }
    }
    pub fn towar_w_epoce(&self, tid: &str) -> bool {
        let t = tow(tid);
        let y = self.data().y;
        t.od.unwrap_or(0) <= y && y <= t.do_.unwrap_or(9999)
    }
    pub fn trwale_ma(&self, tid: &str) -> bool { self.trwale.iter().any(|x| x == tid) }
    pub fn flaga(&self, f: &str) -> bool { self.flagi.iter().any(|x| x == f) }

    // ------------------------------------------------------------ kartki
    pub fn przydzial(&self, k: &str) -> Option<f64> {
        let dd = self.data();
        for (a, b, ile) in &dane::kartka(k).okresy {
            let da = Data { y: a.0, m: a.1, d: a.2 };
            let db = Data { y: b.0, m: b.1, d: b.2 };
            if da <= dd && dd <= db { return Some(*ile); }
        }
        None
    }
    pub fn kartka_aktywna(&self, k: &str) -> bool { self.przydzial(k).is_some() }
    pub fn przydzial_domu(&self, k: &str) -> Option<f64> {
        let p = self.przydzial(k)?;
        let dorosli = 1.0 + if self.malzonek { 1.0 } else { 0.0 };
        if k == "slodycze" { return Some(2.0 * self.dzieci as f64); }
        if k == "wodka" || k == "papierosy" { return Some(p * dorosli); }
        let mut ile = p * (dorosli + 0.5 * self.dzieci as f64);
        if k == "mieso" && self.gornik { ile += p; }
        Some(ile)
    }
    pub fn wydaj_kartki(&mut self) {
        self.kartki = IndexMap::new();
        for k in d().KARTKI.keys() {
            if let Some(v) = self.przydzial_domu(k) { self.kartki.insert(k.clone(), v); }
        }
    }
    pub fn kartki_dzienne(&mut self) {
        let dd = self.data();
        for (k, kd) in &d().KARTKI {
            for (a, _, _) in &kd.okresy {
                if (Data { y: a.0, m: a.1, d: a.2 }) == dd && dd.d != 1 {
                    let v = self.przydzial_domu(k).unwrap_or(0.0);
                    if let Some(e) = self.kartki.get_mut(k) { *e = v; } else { self.kartki.insert(k.clone(), v); }
                }
            }
        }
        let klucze: Vec<String> = self.kartki.keys().cloned().collect();
        for k in klucze { if !self.kartka_aktywna(&k) { self.kartki.shift_remove(&k); } }
    }

    // ------------------------------------------------------------ sklepy
    pub fn sklep_otwarty(&self, sid: &str) -> (bool, String) {
        let sk = dane::sklep(sid);
        let dd = self.data();
        if swieto(dd) { return (false, s("święto – zamknięte")); }
        let (mut o, mut z);
        if dd.dzien_tyg() == 6 {
            match sk.niedz { None => return (false, s("w niedzielę zamknięte")), Some((a, b)) => { o = a; z = b; } }
        } else {
            o = sk.godz.0; z = sk.godz.1;
            if dd.dzien_tyg() == 5 && (sid == "pewex" || sid == "dt") { z = 14; }
        }
        if sid == "monopolowy" && self.dzien >= D(1982, 11, 1) { o = o.max(13); }
        if self.godzina < o as f64 { return (false, format!("otwierają o {}:00", o)); }
        if self.godzina > z as f64 - 0.5 { return (false, format!("zamknięte (czynne do {}:00)", z)); }
        (true, String::new())
    }

    pub fn mn_kolejki(&self) -> f64 {
        let v = 0.5 + (1.0 - self.zaopatrzenie()) * 2.0;
        if self.w_podrozy.as_deref() == Some("Warszawa") { v * 1.25 } else { v }
    }

    fn p_towaru_baza(&self, sid: &str, tid: &str, bazowe: f64) -> f64 {
        let t = tow(tid);
        let dd = self.data();
        let sk = dane::sklep(sid);
        if !self.towar_w_epoce(tid) { return 0.0; }
        let zp = self.zaopatrzenie();
        let mut pp;
        if sk.usd { pp = bazowe; } else if sid == "bazar" { pp = bazowe * (0.6 + 0.4 * zp); } else {
            pp = bazowe * zp / 0.85;
            if let Some(k) = &t.kartka { if self.kartka_aktywna(k) { pp = 0.95f64.min(pp * 1.5); } }
            if self.dzien >= D(1989, 9, 1) { pp = pp.max(0.85); }
        }
        let dec = dd.m == 12;
        if tid == "karp" { pp = if dec && 8 <= dd.d && dd.d <= 24 { 0.75 } else { 0.0 }; }
        else if tid == "choinka" { pp = if dec && 6 <= dd.d && dd.d <= 24 { 0.9 } else { 0.0 }; }
        else if tid == "pomarancze" {
            if dec && dd.d <= 24 { pp = if sid == "spozywczy" { 0.5 } else { 0.7 }; }
            else { pp = if sid == "bazar" { 0.1 } else { 0.0 }; }
        }
        if dd.dzien_tyg() == 0 && t.miesne && sid != "bazar" { pp = 0.0; }
        if *self.dostawa.get(sid).unwrap_or(&false) && pp > 0.0 { pp = 0.97f64.min(pp + 0.35); }
        if tid == "papier" && self.rzucili_papier && sid == "spozywczy" { pp = 0.95; }
        if sid == "dt" && self.dt_rzucili.as_deref() == Some(tid) { pp = 1.0; }
        pp
    }

    pub fn p_towaru(&self, sid: &str, tid: &str, pb: f64) -> f64 {
        let mut pp = self.p_towaru_baza(sid, tid, pb);
        let m = match &self.w_podrozy { Some(m) => m.as_str(), None => return pp };
        if pp <= 0.0 || sid == "bazar" || sid == "pewex" { return pp; }
        let t = tow(tid);
        if m == "Warszawa" { pp = 0.97f64.min(pp * 1.3 + 0.05); }
        else if m == "Gdańsk" && (sid == "rybny" || tid == "sledz" || tid == "mintaj") { pp = 0.97f64.min(pp * 1.6 + 0.1); }
        else if m == "Katowice" && t.miesne { pp = 0.97f64.min(pp * 1.35 + 0.05); }
        pp
    }

    pub fn idz_do_sklepu(&mut self, sid: &str) -> R {
        let (ok, pw) = self.sklep_otwarty(sid);
        let sk = dane::sklep(sid);
        if !ok { let t = format!("{}: {}.", sk.n, pw); self.log(&t, "zly"); return Ok(()); }
        let dd = self.data();
        let (lo, hi) = sk.kol;
        let mut mn = if sid == "pewex" || sid == "bazar" { 1.0 } else { self.mn_kolejki() };
        if dd.m == 12 && 10 <= dd.d && dd.d <= 24 { mn *= 1.5; }
        let mut q = self.los.uniform(lo, hi) * mn;
        if *self.dostawa.get(sid).unwrap_or(&false) || (sid == "dt" && self.dt_rzucili.is_some()) { q *= 1.4; }
        if self.stacz && sk.panstw && q > 0.3 {
            q = 0.2f64.max(q * 0.15);
            self.stacz = false;
            self.log("Wynajęty emeryt trzymał Ci miejsce w kolejce – wchodzisz prawie od razu.", "dobry");
        }
        let mut z = if dd.dzien_tyg() == 6 { sk.niedz.map(|x| x.1).unwrap_or(sk.godz.1) } else { sk.godz.1 };
        if dd.dzien_tyg() == 5 && (sid == "pewex" || sid == "dt") { z = 14; }
        let zk = (z as f64).min(KONIEC_DNIA);
        if self.godzina + q > zk {
            let stracone = 0.3f64.max(zk - self.godzina);
            self.uplyw(stracone);
            self.stat_dodaj("kolejki_h", stracone);
            self.stat_dodaj("nieudane_kolejki", 1.0);
            self.nastroj -= 4.0;
            let t = format!("Stoisz w kolejce {} h… i ekspedientka wywiesza kartkę: „Remanent” / „Zamknięte – dostawa jutro”. Nic nie kupujesz.", h_txt(stracone));
            self.log(&t, "zly");
            return Ok(());
        }
        self.uplyw(q);
        self.stat_dodaj("kolejki_h", q);
        self.stat_dodaj("kolejki_n", 1.0);
        let ludzi = py_int(q * 22.0 + self.los.randint(0, 8) as f64);
        if q >= 0.5 {
            let t = format!("{}: odstałeś {} h w kolejce (przed Tobą ~{} osób).", sk.n, h_txt(q), ludzi)
                .replace("odstałeś", self.p("odstałeś", "odstałaś"));
            self.log(&t, "info");
        }
        if q > 2.5 { self.nastroj -= 2.0; self.zdrowie -= 0.5; }
        let mut sesja = Sesja { sklep: sid.to_string(), towary: IndexMap::new(), spod_lady: false };
        for (tid, (pb, lim)) in &sk.towary {
            if self.los.random() < self.p_towaru(sid, tid, *pb) { sesja.towary.insert(tid.clone(), *lim); }
        }
        if sid == "miesny" && dd.dzien_tyg() == 0 {
            self.log("Poniedziałek – dzień bezmięsny. W mięsnym tylko podroby, salceson i smalec.", "info");
        }
        if sesja.towary.is_empty() { self.log("Półki puste – stoi tylko ocet i musztarda. „Nie ma i nie będzie!”", "zly"); }
        self.ui_sklep(sesja);
        Ok(())
    }

    pub fn kup(&mut self, tid: &str, n: i64) -> (bool, String) {
        let mut sesja = match self.web_sesja.clone() { Some(x) => x, None => return (false, s("Sklep zamknięty.")) };
        let r = self.kup_w(&mut sesja, tid, n);
        self.web_sesja = Some(sesja);
        r
    }

    fn kup_w(&mut self, sesja: &mut Sesja, tid: &str, n: i64) -> (bool, String) {
        if n <= 0 { return (false, s("Podaj ilość.")); }
        let lim = *sesja.towary.get(tid).unwrap_or(&0);
        if n > lim { return (false, format!("Sprzedaż reglamentowana – najwyżej {} na osobę.", lim)); }
        let t = tow(tid);
        let sid = sesja.sklep.clone();
        if t.kat == "trwale" && self.trwale_ma(tid) { return (false, s("Już to masz.")); }
        let (u, c) = self.cena(tid, Some(&sid));
        let koszt = py_round_n(c * n as f64, 2);
        if u && self.dolary + 1e-9 < koszt { return (false, s("Brakuje Ci dolarów.")); }
        if !u && self.gotowka + 1e-9 < koszt { return (false, s("Brakuje Ci pieniędzy.")); }
        if let Some(k) = &t.kartka {
            if dane::sklep(&sid).panstw && self.kartka_aktywna(k) {
                let potrzeba = n as f64 * t.kart_ile.unwrap_or(1.0);
                let zostalo = *self.kartki.get(k).unwrap_or(&0.0);
                if zostalo + 1e-9 < potrzeba {
                    let kk = dane::kartka(k);
                    return (false, format!("Brak kartek „{}” – zostało {} {}.", kk.n, py_g(zostalo), kk.j));
                }
                let v = zostalo - potrzeba;
                if let Some(e) = self.kartki.get_mut(k) { *e = v; } else { self.kartki.insert(k.clone(), v); }
            }
        }
        if u { self.dolary = py_round_n(self.dolary - koszt, 2); } else { self.gotowka_zmien(-koszt); }
        sesja.towary.insert(tid.to_string(), lim - n);
        if t.kat == "trwale" {
            self.trwale.push(tid.to_string());
            self.nastroj += 12.0;
            let m = format!("Kupujesz: {}! Cała rodzina przychodzi oglądać.", t.n);
            self.log(&m, "dobry");
        } else {
            self.dodaj(tid, n as f64);
            if tid == "aparatura" { self.log("Aparatura do bimbru chowasz w piwnicy, pod workami z ziemniakami.", "info"); }
        }
        let kw = if u { usd(koszt) } else { zl(koszt) };
        (true, format!("Kupiono: {} × {} ({}).", t.n, n, kw))
    }

    pub fn spod_lady(&mut self) -> (bool, String) {
        let mut sesja = match self.web_sesja.clone() { Some(x) => x, None => return (false, s("Sklep zamknięty.")) };
        let r = self.spod_lady_w(&mut sesja);
        self.web_sesja = Some(sesja);
        r
    }

    fn spod_lady_w(&mut self, sesja: &mut Sesja) -> (bool, String) {
        if sesja.spod_lady {
            return (false, s("Raz już dziś załatwiałeś spod lady.").replace("załatwiałeś", self.p("załatwiałeś", "załatwiałaś")));
        }
        if !dane::sklep(&sesja.sklep).panstw { return (false, s("Tu nie ma „lady” – tu się płaci.")); }
        if self.znajomosci < 25.0 { return (false, s("Nie masz tu znajomości. Ekspedientka patrzy na Ciebie jak na powietrze.")); }
        let dar = match d().PREZENTY.iter().find(|g| self.ile(g) >= 1.0) { Some(x) => x.clone(), None => return (false, s("Bez „flaszki”, kawy albo czekolady nie ma co zaczynać.")) };
        self.zabierz(&dar, 1.0);
        let sid = sesja.sklep.clone();
        let dd = self.data();
        let brak: Vec<String> = dane::sklep(&sid).towary.iter()
            .filter(|(tid, (pb, _))| !sesja.towary.contains_key(*tid) && self.towar_w_epoce(tid)
                && !((*tid == "karp" || *tid == "choinka" || *tid == "pomarancze") && self.p_towaru(&sid, tid, *pb) == 0.0)
                && !(dd.dzien_tyg() == 0 && tow(tid).miesne))
            .map(|(t, _)| t.clone()).collect();
        sesja.spod_lady = true;
        self.znajomosci += 1.0;
        if brak.is_empty() { return (true, format!("Dajesz {}, ale i tak wszystko już jest na półce.", tow(&dar).n)); }
        let ile = *self.los.wybierz(&[1usize, 2]);
        let wyc = self.los.sample(&brak, brak.len().min(ile));
        for tid in &wyc {
            let lim = dane::sklep(&sid).towary[tid.as_str()].1;
            sesja.towary.insert(tid.clone(), 1.max(lim.div_euclid(2)));
        }
        let nazwy: Vec<String> = wyc.iter().map(|t| tow(t).n.clone()).collect();
        (true, format!("Wręczasz dyskretnie: {}. Pani kierowniczka znika na zapleczu i wraca z paczką zawiniętą w szary papier: {}.", tow(&dar).n, nazwy.join(", ")))
    }

    pub fn zapisz_na_liste(&mut self, tid: &str) -> (bool, String) {
        if self.listy.contains_key(tid) { return (false, s("Już jesteś na tej liście.")); }
        if self.trwale_ma(tid) { return (false, s("Przecież to już masz.")); }
        let v = self.los.randint(8, 35);
        self.listy.insert(tid.to_string(), v);
        let nr = self.los.randint(120, 900);
        (true, format!("Zapisano na listę społeczną: {} – Twój numer {}. Komitet kolejkowy robi apel codziennie o 20:00. Nie przyjdziesz – skreślają!", tow(tid).n, nr))
    }
}

/// format `{:g}` Pythona (6 cyfr znaczących, bez zbędnych zer)
pub fn py_g(x: f64) -> String {
    if x == 0.0 { return if x.is_sign_negative() { s("-0") } else { s("0") }; }
    let e = x.abs().log10().floor() as i32;
    if !(-4..6).contains(&e) {
        let m = format!("{:.5e}", x);
        // 1.50000e7 -> 1.5e+07
        let (man, wyk) = m.split_once('e').unwrap_or((&m, "0"));
        let man = man.trim_end_matches('0').trim_end_matches('.');
        let w: i32 = wyk.parse().unwrap_or(0);
        return format!("{}e{}{:02}", man, if w < 0 { "-" } else { "+" }, w.abs());
    }
    let miejsc = (5 - e).max(0) as usize;
    let t = format!("{:.*}", miejsc, x);
    if t.contains('.') { t.trim_end_matches('0').trim_end_matches('.').to_string() } else { t }
}
