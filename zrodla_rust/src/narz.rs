//! Narzędzia: daty (porządkowe jak `date.toordinal()`), formatowanie kwot i godzin jak w Pythonie.

pub const MIESIACE: [&str; 12] = ["stycznia", "lutego", "marca", "kwietnia", "maja", "czerwca", "lipca",
    "sierpnia", "września", "października", "listopada", "grudnia"];
pub const MIESIACE_M: [&str; 12] = ["styczeń", "luty", "marzec", "kwiecień", "maj", "czerwiec", "lipiec",
    "sierpień", "wrzesień", "październik", "listopad", "grudzień"];
pub const DNI_TYG: [&str; 7] = ["Poniedziałek", "Wtorek", "Środa", "Czwartek", "Piątek", "Sobota", "Niedziela"];

/// Data kalendarzowa.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub struct Data { pub y: i64, pub m: i64, pub d: i64 }

fn dni_od_epoki(y: i64, m: i64, d: i64) -> i64 {
    // algorytm H. Hinnanta: dni od 1970-01-01
    let y = if m <= 2 { y - 1 } else { y };
    let era = if y >= 0 { y } else { y - 399 } / 400;
    let yoe = y - era * 400;
    let mp = (m + 9) % 12;
    let doy = (153 * mp + 2) / 5 + d - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    era * 146097 + doe - 719468
}

fn z_dni_od_epoki(z: i64) -> (i64, i64, i64) {
    let z = z + 719468;
    let era = if z >= 0 { z } else { z - 146096 } / 146097;
    let doe = z - era * 146097;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
    let y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    (if m <= 2 { y + 1 } else { y }, m, d)
}

const ORD_1970: i64 = 719163; // date(1970,1,1).toordinal()

impl Data {
    pub fn z_ord(o: i64) -> Data { let (y, m, d) = z_dni_od_epoki(o - ORD_1970); Data { y, m, d } }
    pub fn ord(&self) -> i64 { dni_od_epoki(self.y, self.m, self.d) + ORD_1970 }
    /// poniedziałek = 0
    pub fn dzien_tyg(&self) -> i64 { (self.ord() + 6).rem_euclid(7) }
    pub fn plus(&self, dni: i64) -> Data { Data::z_ord(self.ord() + dni) }
    /// numer tygodnia ISO (`isocalendar()[1]`)
    pub fn tydzien_iso(&self) -> i64 {
        let o = self.ord();
        let wd = self.dzien_tyg();
        // czwartek tego tygodnia wyznacza rok ISO
        let czw = Data::z_ord(o - wd + 3);
        let pierwszy = Data { y: czw.y, m: 1, d: 1 }.ord();
        (czw.ord() - pierwszy) / 7 + 1
    }
}

#[allow(non_snake_case)]
pub fn D(y: i64, m: i64, d: i64) -> i64 { Data { y, m, d }.ord() }

pub fn data_txt(o: i64) -> String {
    let d = Data::z_ord(o);
    format!("{}, {} {} {}", DNI_TYG[d.dzien_tyg() as usize], d.d, MIESIACE[(d.m - 1) as usize], d.y)
}

pub fn krotka_data(o: i64) -> String {
    let d = Data::z_ord(o);
    format!("{:02}.{:02}.{}", d.d, d.m, d.y)
}

/// `round(x)` Pythona dla liczby zmiennoprzecinkowej -> zaokrąglenie połówek do parzystej
pub fn py_round(x: f64) -> f64 {
    let r = x.round();
    if (x - x.trunc()).abs() == 0.5 {
        // połówka: do parzystej
        let t = x.trunc();
        if (t / 2.0).fract() == 0.0 { t } else { r }
    } else {
        r
    }
}

/// `round(x, n)` Pythona (poprawnie zaokrąglone, jak format z n miejscami)
pub fn py_round_n(x: f64, n: usize) -> f64 {
    if !x.is_finite() { return x; }
    let s = format!("{:.*}", n, x);
    s.parse::<f64>().unwrap_or(x)
}

pub fn godz_txt(h: f64) -> String {
    let mut hh = h.trunc() as i64;
    let mut mm = py_round((h - hh as f64) * 60.0) as i64;
    if mm == 60 { hh += 1; mm = 0; }
    format!("{:02}:{:02}", hh, mm)
}

/// Grupowanie tysięcy jak `format(x, ',.Nf')`
pub fn grupuj(x: f64, miejsc: usize) -> String {
    let s = format!("{:.*}", miejsc, x);
    let (znak, reszta) = if let Some(r) = s.strip_prefix('-') { ("-", r) } else { ("", s.as_str()) };
    let (calk, ulamek) = match reszta.find('.') { Some(i) => (&reszta[..i], &reszta[i..]), None => (reszta, "") };
    let mut out = String::new();
    let b = calk.as_bytes();
    for (i, c) in b.iter().enumerate() {
        if i > 0 && (b.len() - i) % 3 == 0 { out.push(','); }
        out.push(*c as char);
    }
    format!("{}{}{}", znak, out, ulamek)
}

pub fn zl(x: f64) -> String {
    if x.abs() < 1000.0 {
        return format!("{:.2}", x).replace('.', ",") + " zł";
    }
    grupuj(x, 0).replace(',', " ") + " zł"
}

pub fn h_txt(x: f64) -> String { format!("{:.1}", x).replace('.', ",") }

pub fn usd(x: f64) -> String { format!("$ {}", grupuj(x, 2)).replace(',', " ").replace('.', ",") }

pub fn ogr(x: f64, a: f64, b: f64) -> f64 { a.max(b.min(x)) }

pub fn wielkanoc(y: i64) -> Data {
    let a = y % 19; let b = y / 100; let c = y % 100; let d = b / 4; let e = b % 4;
    let f = (b + 8) / 25; let g = (b - f + 1) / 3; let h = (19 * a + b - d - g + 15).rem_euclid(30);
    let i = c / 4; let k = c % 4; let l = (32 + 2 * e + 2 * i - h - k).rem_euclid(7);
    let m = (a + 11 * h + 22 * l) / 451;
    let mies = (h + l - 7 * m + 114) / 31;
    let dz = (h + l - 7 * m + 114) % 31 + 1;
    Data { y, m: mies, d: dz }
}

pub fn swieto(d: Data) -> bool {
    if [(1, 1), (5, 1), (7, 22), (11, 1), (12, 25), (12, 26)].contains(&(d.m, d.d)) { return true; }
    if d.y == 1989 && (d.m, d.d) == (11, 11) { return true; }
    let e = wielkanoc(d.y);
    d == e.plus(1) || d == e.plus(60)
}

pub fn dzien_roboczy(d: Data) -> bool {
    if swieto(d) { return false; }
    let wd = d.dzien_tyg();
    if wd == 6 { return false; }
    if wd == 5 {
        if d < (Data { y: 1981, m: 2, d: 1 }) { return d.tydzien_iso() % 2 == 0; }
        return false;
    }
    true
}

fn t_(d: Data) -> f64 { (d.y * 12 + d.m - 1) as f64 + (d.d - 1) as f64 / 31.0 }

/// interpolacja liniowa po punktach ((rok, miesiąc), wartość)
pub fn interp(pkt: &[((i64, i64), f64)], d: Data) -> f64 {
    let t = t_(d);
    let xs: Vec<f64> = pkt.iter().map(|((y, m), _)| (y * 12 + m - 1) as f64).collect();
    if t <= xs[0] { return pkt[0].1; }
    for i in 1..pkt.len() {
        if t <= xs[i] {
            let (x0, x1) = (xs[i - 1], xs[i]);
            let (v0, v1) = (pkt[i - 1].1, pkt[i].1);
            return v0 + (v1 - v0) * (t - x0) / (x1 - x0);
        }
    }
    pkt[pkt.len() - 1].1
}

/// `int(x)` Pythona (obcięcie w stronę zera)
pub fn py_int(x: f64) -> i64 { x.trunc() as i64 }
