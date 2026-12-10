//! Dane gry (towary, sklepy, kartki, teksty) – wygenerowane z wersji w Pythonie do dane/dane.json.

use indexmap::IndexMap;
use serde::Deserialize;
use std::sync::OnceLock;

#[derive(Deserialize, Clone, Debug, Default)]
pub struct Towar {
    pub n: String,
    pub j: String,
    pub c: Option<f64>,
    pub usd: Option<f64>,
    pub kat: String,
    pub jedz: Option<f64>,
    pub nastr: Option<f64>,
    pub kartka: Option<String>,
    #[serde(default)] pub psuje: bool,
    #[serde(default)] pub miesne: bool,
    pub kart_ile: Option<f64>,
    #[serde(default)] pub niekupne: bool,
    pub zuz: Option<f64>,
    pub grupa: Option<String>,
    pub prezent: Option<f64>,
    #[serde(default)] pub flaszka: bool,
    pub zdrowie: Option<f64>,
    pub dz: Option<f64>,
    pub od: Option<i64>,
    #[serde(rename = "do")] pub do_: Option<i64>,
}

#[derive(Deserialize, Clone, Debug)]
pub struct Sklep {
    pub n: String,
    pub godz: (i64, i64),
    pub niedz: Option<(i64, i64)>,
    pub kol: (f64, f64),
    #[serde(default)] pub panstw: bool,
    #[serde(default)] pub usd: bool,
    pub towary: IndexMap<String, (f64, i64)>,
}

#[derive(Deserialize, Clone, Debug)]
pub struct Kartka {
    pub n: String,
    pub j: String,
    pub okresy: Vec<((i64, i64, i64), (i64, i64, i64), f64)>,
}

#[derive(Deserialize, Clone, Debug)]
pub struct Miasto {
    pub zaklad: String,
    pub stanowisko: String,
    pub pensja: f64,
    pub gazeta: String,
    pub opis: String,
    #[serde(default)] pub gornik: bool,
}

#[derive(Deserialize, Clone, Debug)]
pub struct Samochod {
    pub c: f64,
    pub usd: f64,
    pub czek: (i64, i64),
    pub dz: f64,
    pub od: Option<i64>,
    #[serde(rename = "do")] pub do_: Option<i64>,
}

pub type Pkt = Vec<((i64, i64), f64)>;

#[derive(Deserialize)]
#[allow(non_snake_case)]
pub struct Dane {
    pub INDEKS_CEN: Pkt,
    pub INDEKS_PLAC: Pkt,
    pub KURS_CZARNY: Pkt,
    pub KURS_NBP: Pkt,
    pub ZAOPATRZENIE: Pkt,
    pub MNOZNIK_BAZAR: Pkt,
    pub MIASTA: IndexMap<String, Miasto>,
    pub TOWARY: IndexMap<String, Towar>,
    pub SPRZEDAWALNE: Vec<String>,
    pub WARTOSC_ZACHOD: IndexMap<String, f64>,
    pub SKLEPY: IndexMap<String, Sklep>,
    pub KARTKI: IndexMap<String, Kartka>,
    pub SERIALE: Vec<(String, i64, i64)>,
    pub DOBRANOCKI: Vec<String>,
    pub FILMY: Vec<(String, i64)>,
    pub PRASA: Vec<String>,
    pub DOWCIPY: Vec<String>,
    pub HASLA: Vec<String>,
    pub NAGLOWKI: IndexMap<String, Vec<String>>,
    pub IMIONA: IndexMap<String, Vec<String>>,
    pub SAMOCHODY: IndexMap<String, Samochod>,
    pub WCZASY: Vec<String>,
    pub PREZENTY: Vec<String>,
    pub ALKOHOLE: Vec<String>,
    pub TYTON: Vec<String>,
    pub JEDZ_KOLEJNOSC: Vec<String>,
    pub GRUPY_CHEM: IndexMap<String, Vec<String>>,
    pub POMOC_TXT: String,
    pub MIEJSC: IndexMap<String, String>,
    pub MIEJSC_W: IndexMap<String, String>,
    pub KONTRA: Vec<String>,
    pub DOWCIPY_MO: Vec<String>,
    pub DROGA: Vec<String>,
    pub PLOTKI_MO: Vec<String>,
    pub POJAZDY: IndexMap<String, (String, String)>,
    pub KM: Vec<(Vec<String>, f64)>,
    pub POCIAGI: Vec<(Vec<String>, String)>,
}

static DANE: OnceLock<Dane> = OnceLock::new();

pub fn d() -> &'static Dane {
    DANE.get_or_init(|| serde_json::from_str(include_str!("../dane/dane.json")).expect("dane.json"))
}

pub fn tow(tid: &str) -> &'static Towar {
    static PUSTY: OnceLock<Towar> = OnceLock::new();
    d().TOWARY.get(tid).unwrap_or_else(|| PUSTY.get_or_init(|| Towar { n: "?".into(), j: "szt.".into(), kat: "?".into(), ..Default::default() }))
}

pub fn sklep(sid: &str) -> &'static Sklep { &d().SKLEPY[sid] }
pub fn kartka(k: &str) -> &'static Kartka { &d().KARTKI[k] }
