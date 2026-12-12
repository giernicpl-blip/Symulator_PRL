//! Ścieżka żołnierza zawodowego: zamiast zakładu pracy – jednostka wojskowa (garnizon, stopnie do generała,
//! polityka PZPR/zampolit, wikt jednostki, deputat dla rodziny, stan wojenny).

use crate::dane::d;
use crate::gra::*;
use crate::narz::*;
use serde::{Deserialize, Serialize};

/// Kolejne stopnie: podoficerowie i chorążowie (0–6), oficerowie młodsi i starsi (7–12), generałowie (13–14).
pub const STOPNIE: [&str; 15] = ["kapral", "plutonowy", "sierżant", "starszy sierżant", "chorąży", "starszy chorąży", "chorąży sztabowy",
    "podporucznik", "porucznik", "kapitan", "major", "podpułkownik", "pułkownik", "generał brygady", "generał dywizji"];
/// Bez legitymacji PZPR wyżej się nie awansuje.
pub const STOPIEN_BEZ_PARTII: i64 = 2;
/// Pierwszy stopień oficerski (wchodzi się nań tylko przez kurs oficerski).
pub const STOPIEN_OFICER: i64 = 7;
pub const STOPIEN_PULKOWNIK: i64 = 12;
pub const STOPIEN_GENERAL: i64 = 13;

/// Stan kariery: zaufanie polityczne (zampolit / POP), deputat, kursy.
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct WojskoStan {
    /// Zaufanie polityczne 0–100: wymagane do wyższych stopni oficerskich.
    #[serde(default)] pub pol: f64,
    /// Miesiąc (rok*12+m) ostatniej paczki deputatowej.
    #[serde(default)] pub deputat_m: i64,
    /// Wydalony ze służby – WKU nie przyjmie drugi raz.
    #[serde(default)] pub wydalony: bool,
    /// Ukończona Akademia Sztabu Generalnego (warunek stopnia pułkownika i generała).
    #[serde(default)] pub akademia: bool,
}

pub fn nr_jednostki(miasto: &str) -> u32 {
    1000 + miasto.bytes().fold(7u32, |a, b| a.wrapping_mul(31).wrapping_add(b as u32)) % 4000
}

/// Patron jednostki (jak w prawdziwych jednostkach – imię zamiast numeru), osobny dla każdego z 3 garnizonów w mieście.
pub fn patron_garnizonu(miasto: &str, idx: i64) -> &'static str {
    let p: [&str; 3] = match miasto {
        "Radom" => ["Tadeusza Kościuszki", "Jarosława Dąbrowskiego", "Romualda Traugutta"],
        "Warszawa" => ["Józefa Bema", "Karola Świerczewskiego", "Henryka Dąbrowskiego"],
        "Gdańsk" => ["Jana Kilińskiego", "Marcina Borelowskiego", "Józefa Wybickiego"],
        "Katowice" => ["Wojciecha Korfantego", "Józefa Sowińskiego", "Ludwika Waryńskiego"],
        _ => ["Tadeusza Kościuszki", "Jarosława Dąbrowskiego", "Romualda Traugutta"],
    };
    p[(idx.max(0) as usize).min(2)]
}

/// Wpływ rodzaju wojsk na karierę: (nacisk polityczny, premia do awansu).
fn profil(rodzaj: &str) -> (f64, f64) {
    if rodzaj.contains("sztabowa") { (1.4, 0.08) }
    else if rodzaj.contains("łączności") { (1.2, 0.04) }
    else if rodzaj.contains("Marynarki") || rodzaj.contains("lotnicza") { (0.9, 0.02) }
    else if rodzaj.contains("szkoła") { (1.1, 0.05) }
    else { (1.0, 0.0) }
}

/// Opis miasta z punktu widzenia żołnierza (garnizon, historia wojska) – bez fabryk i cywilnych płac.
pub fn opis_miasta_wojsko(miasto: &str) -> &'static str {
    match miasto {
        "Radom" => "Garnizon w mieście „Łucznika”. W czerwcu 1976 r. na ulice wyjdą robotnicy – wojsko patrzy z koszar, a milicja bije.",
        "Warszawa" => "Stołeczny garnizon: sztaby, defilady, ochrona obiektów rządowych. Najbliżej władzy – i najbliżej polityki.",
        "Gdańsk" => "Wybrzeże: Marynarka Wojenna i obrona wybrzeża. W 1970 r. wojsko strzelało tu do robotników, w 1980 r. wszystko zacznie się znowu.",
        "Katowice" => "Śląsk: poligony, saperzy i wojska chemiczne wśród kopalń. W grudniu 1981 r. wojsko wejdzie do strajkujących kopalń.",
        _ => "Garnizon wojsk lądowych.",
    }
}

impl Gra {
    /// Gracz jest teraz żołnierzem zawodowym (a nie np. zwolnionym ze służby).
    pub fn zolnierz(&self) -> bool { self.wojsko && self.zatrudniony }

    pub fn stopien_txt(&self) -> &'static str { STOPNIE[(self.stopien.max(0) as usize).min(STOPNIE.len() - 1)] }
    pub fn oficer(&self) -> bool { self.zolnierz() && self.stopien >= STOPIEN_OFICER }
    pub fn general(&self) -> bool { self.zolnierz() && self.stopien >= STOPIEN_GENERAL }

    fn garnizon_rodzaj(&self) -> &'static str {
        let l = crate::sluzba::garnizony(&self.miasto);
        l[(self.garnizon.max(0) as usize).min(l.len() - 1)].0
    }
    fn garnizon_mn(&self) -> f64 {
        let l = crate::sluzba::garnizony(&self.miasto);
        l[(self.garnizon.max(0) as usize).min(l.len() - 1)].2
    }
    /// Jak mocno w tej jednostce liczy się polityka.
    pub fn nacisk_pol(&self) -> f64 { profil(self.garnizon_rodzaj()).0 }

    pub(crate) fn ustaw_stanowisko_wojsko(&mut self) {
        self.stanowisko = if self.stopien >= STOPIEN_GENERAL { format!("{} – dowódca związku taktycznego", self.stopien_txt()) }
            else if self.stopien >= STOPIEN_OFICER { format!("{} – oficer zawodowy", self.stopien_txt()) }
            else { format!("{} – żołnierz zawodowy", self.stopien_txt()) };
    }

    fn zaloz_jednostke(&mut self) {
        let m = &d().MIASTA[self.miasto.as_str()];
        self.wyjdz_ze_sluzby();
        self.wojsko = true;
        self.stopien = 0;
        self.gornik = false;
        self.zaklad = format!("Jednostka Wojskowa im. {} ({}, garnizon {})", patron_garnizonu(&self.miasto, self.garnizon), self.garnizon_rodzaj(), self.miasto);
        self.pensja_baza = py_round_n(m.pensja * 1.15 * self.garnizon_mn(), 2);
        self.ustaw_stanowisko_wojsko();
        self.reputacja = 55.0;
        self.znajomosci += 5.0;
        self.woj.pol = if self.partia { 15.0 } else { 5.0 };
    }

    /// Wybór na starcie gry: po zasadniczej służbie zostajesz w wojsku jako podoficer zawodowy.
    /// Garnizon (indeks w mieście) ustawia się przed wywołaniem. Nie zużywa generatora losowego.
    pub fn wstap_do_wojska(&mut self) {
        self.zaloz_jednostke();
        self.dziennik_nowe.retain(|(t, _)| !t.contains("Zaczynasz pracę"));
        let t = format!("{}. Witaj, {}! Po zasadniczej służbie podpisujesz kontrakt i zostajesz w wojsku: {}, {}. Mundur, wikt w stołówce jednostki i szansa na kwaterę – ale rozkaz to rozkaz. Na razie mieszkasz z rodzicami w M-3 na blokowisku.",
            data_txt(self.dzien), self.imie, self.zaklad, self.stanowisko);
        self.log(&t, "event");
    }

    /// Zwolniony pracownik (albo ktoś po rezerwie) zaciąga się do wojska przez WKU.
    pub fn wstap_do_wojska_z_cywila(&mut self, garnizon: i64) {
        self.garnizon = garnizon.clamp(0, crate::sluzba::garnizony(&self.miasto).len() as i64 - 1);
        self.zaloz_jednostke();
        self.zatrudniony = true; self.bezrobotny_od = None;
        let t = format!("Komisja uzupełnień przyjmuje Cię do zawodowej służby wojskowej: {}, {}. Szkolenie rekruckie, mundur i wikt w stołówce – bezrobocie się skończyło.", self.zaklad, self.stanowisko);
        self.log(&t, "dobry");
    }

    /// Najbliższy wymagany poziom zaufania politycznego na dany stopień (0 – bez wymagań).
    pub fn pol_wymagane(stopien: i64) -> f64 {
        match stopien { 8 => 20.0, 9 => 30.0, 10 => 40.0, 11 => 50.0, 12 => 60.0, 13 => 75.0, 14 => 85.0, _ => 0.0 }
    }

    /// Dlaczego nie ma awansu (pusty tekst = można).
    pub fn awans_przeszkoda(&self) -> &'static str {
        let n = self.stopien + 1;
        if n as usize >= STOPNIE.len() { return "to szczyt – wyżej nie ma stopni"; }
        if !self.partia && self.stopien >= STOPIEN_BEZ_PARTII { return "bez legitymacji PZPR dalej nie awansujesz"; }
        if self.po_orzyszu() { return "po pobycie w jednostce karnej awansu nie będzie"; }
        if self.poligon_wplyw_awans() == Some(true) { return "słaba ocena z poligonu – dowódca nie podpisze awansu"; }
        if n == STOPIEN_OFICER { return "na oficera tylko przez kurs oficerski"; }
        if n >= STOPIEN_OFICER && self.woj.pol < Gra::pol_wymagane(n) { return "brak rekomendacji politycznej (zampolit)"; }
        if n >= STOPIEN_PULKOWNIK && !self.woj.akademia { return "potrzebna Akademia Sztabu Generalnego"; }
        if n >= STOPIEN_GENERAL && self.znajomosci < 45.0 { return "nominację generalską dostają ludzie z układami"; }
        ""
    }

    /// Awans o jeden stopień (raport do dowódcy albo zdarzenie losowe). Zwraca false, gdy dalej się nie da.
    pub fn awans_wojsko(&mut self) -> bool {
        if !self.awans_przeszkoda().is_empty() { return false; }
        self.stopien += 1;
        self.pensja_baza = py_round_n(self.pensja_baza * if self.stopien >= STOPIEN_OFICER { 1.12 } else { 1.1 }, 2);
        self.ustaw_stanowisko_wojsko();
        self.nastroj += 8.0; self.reputacja += 3.0;
        let t = if self.stopien >= STOPIEN_GENERAL {
            format!("Rada Państwa nadaje Ci stopień generalski – {}! Uroczystość w Belwederze, lampasy, służbowy samochód i miejsce w pierwszym rzędzie na defiladzie.", self.stopien_txt())
        } else {
            format!("Rozkaz dzienny dowódcy jednostki: awans na stopień – {}! Nowe belki na pagony, uposażenie w górę.", self.stopien_txt())
        };
        self.log(&t, "dobry");
        true
    }

    /// Ile dni trzeba czekać między raportami o awans.
    fn awans_odstep(&self) -> i64 { if self.stopien <= 6 { 200 } else if self.stopien <= 10 { 300 } else { 365 } }

    pub fn a_raport_awans(&mut self) -> R {
        let odstep = self.awans_odstep();
        self.ustaw_cd("podwyzka", odstep);
        self.uplyw(0.5);
        let przeszkoda = self.awans_przeszkoda();
        if !przeszkoda.is_empty() {
            self.reputacja -= 1.0; self.nastroj -= 3.0;
            let t = match przeszkoda {
                "bez legitymacji PZPR dalej nie awansujesz" => s("Zastępca dowódcy ds. politycznych kręci głową: „Bez legitymacji partyjnej, towarzyszu, dalej nie pójdziecie. Przemyślcie to”."),
                "na oficera tylko przez kurs oficerski" => s("Dowódca: „Chorążowie i podoficerowie na oficerów idą przez szkołę oficerską. Złóżcie podanie na kurs”."),
                "brak rekomendacji politycznej (zampolit)" => s("Zampolit odkłada Twoje papiery: „Brak aktywności w pracy politycznej. Zgłoście się na szkolenie, towarzyszu”."),
                "potrzebna Akademia Sztabu Generalnego" => s("Szef kadr: „Stopień pułkownika i wyżej – tylko po Akademii Sztabu Generalnego. Złóżcie raport o skierowanie”."),
                "po pobycie w jednostce karnej awansu nie będzie" => s("Dowódca: „Po Orzyszu awansów nie ma. Za dwa lata, jak wszyscy zapomną”."),
                "słaba ocena z poligonu – dowódca nie podpisze awansu" => s("Dowódca: „Z poligonu wróciliście ze słabą oceną. Najpierw poprawcie się na następnych ćwiczeniach”."),
                "nominację generalską dostają ludzie z układami" => s("Szef kadr rozkłada ręce: „Nominacje podpisuje się na górze. Wy macie zasługi, ale brak Wam protektorów”."),
                _ => s("Dowódca odkłada raport: „Dalej już się nie da”."),
            };
            self.log(&t, "zly");
            return Ok(());
        }
        let (_, bonus) = profil(self.garnizon_rodzaj());
        let mut p = (self.reputacja - 45.0) / 60.0 + (if self.partia { 0.2 } else { -0.05 }) + bonus;
        if self.poligon_wplyw_awans() == Some(false) { p += 0.15; }
        if self.stopien + 1 >= STOPIEN_OFICER { p += (self.woj.pol - 40.0) / 250.0; }
        if self.stopien + 1 >= STOPIEN_GENERAL { p = p.min(0.3); }
        if self.los.random() < p && self.awans_wojsko() { return Ok(()); }
        self.reputacja -= 2.0; self.nastroj -= 3.0;
        self.log("Dowódca odkłada raport: „Etatów brak. Wykażcie się na poligonie, to wrócimy do tematu”.", "zly");
        Ok(())
    }

    // ------------------------------------------------ wikt i deputat
    /// Ile jednostek jedzenia dziennie pokrywa jednostka (stołówka, w podróży suchy prowiant).
    pub fn wikt_jednostki(&self) -> f64 {
        if !self.zolnierz() { return 0.0; }
        if self.w_podrozy.is_some() { 0.5 } else if self.dzis_praca { 1.0 } else { 0.6 }
    }

    /// Miesięczna paczka żywnościowa (deputat) – dopiero gdy żołnierz ma własną rodzinę.
    pub fn deputat_wojsko(&mut self) {
        if !self.zolnierz() || !(self.malzonek || self.dzieci > 0) { return; }
        let dd = self.data();
        let m = dd.y * 12 + dd.m;
        if self.woj.deputat_m == m { return; }
        self.woj.deputat_m = m;
        let dz = self.dzieci as f64;
        let ofi = if self.oficer() { 1.0 } else { 0.0 };
        for (t, n) in [("konserwa", 2.0 + dz), ("kasza", 1.5), ("cukier", 1.0), ("maka", 1.0), ("maslo", 0.5 + 0.5 * ofi), ("mieso", 1.0 + 0.5 * dz + ofi), ("herbata", 0.5)] {
            self.dodaj(t, n);
        }
        self.log("Z magazynu jednostki: miesięczny deputat żywnościowy dla rodziny wojskowego – konserwy, kasza, cukier, mąka, kawał mięsa. Żona szepcze: „W sklepie takich rzeczy nie ma”.", "dobry");
    }

    pub fn a_do_rezerwy(&mut self) -> R {
        let i = self.wybor("Raport o przeniesienie do rezerwy",
            "Chcesz zdjąć mundur? Kadrowiec jednostki ostrzega: stracisz uposażenie, a kwaterę trzeba będzie oddać. Pracy szukasz potem w biurze pośrednictwa.",
            &sv(&["Składam raport – wracam do cywila", "Jednak zostaję"]))?;
        if i != 0 { return Ok(()); }
        self.uplyw(1.0);
        self.wyjdz_ze_sluzby();
        self.zatrudniony = false; self.bezrobotny_od = Some(self.dzien);
        self.nastroj += 3.0;
        self.log("Przechodzisz do rezerwy. Mundur do szafy – od jutra szukasz pracy w cywilu (biuro pośrednictwa w Urzędach).", "info");
        Ok(())
    }

    /// Wydalenie ze służby (sąd wojskowy, kradzież, samowolka).
    pub fn wydal_z_wojska(&mut self, powod: &str) {
        self.wyjdz_ze_sluzby();
        self.woj.wydalony = true;
        self.zatrudniony = false; self.bezrobotny_od = Some(self.dzien);
        self.nastroj -= 15.0; self.reputacja -= 10.0;
        let t = format!("{} Zostajesz wydalony(a) z zawodowej służby wojskowej.", powod);
        self.log(&t, "zly");
    }

    /// 13 grudnia 1981 – żołnierz zawodowy dostaje rozkaz.
    pub fn stan_wojenny_zolnierz(&mut self, tekst: &str) -> R {
        let miejsce = match self.miasto.as_str() {
            "Katowice" => "posterunek przy kopalni (w Katowicach strajkują górnicy)",
            "Gdańsk" => "blokada stoczni i patrol w Trójmieście",
            "Warszawa" => "obstawa Rady Państwa, radia i telewizji",
            _ => "posterunek przy zakładach, poczcie i dworcu",
        };
        let mut opcje = sv(&["Wykonuję rozkazy – akcja z użyciem siły", "Wykonuję rozkazy, ale unikam użycia siły", "Odmawiam udziału w akcji"]);
        let oficer = self.oficer();
        if oficer { opcje.push(s("Zgłaszam się do grupy operacyjnej (komisarz wojskowy w zakładzie)")); }
        let i = self.wybor("13 grudnia 1981 – ALARM W JEDNOSTCE", &format!("{}\n\nO 2 w nocy alarm bojowy w jednostce. Dostajesz broń i rozkaz: patrol na ulicach miasta, {}.", tekst, miejsce), &opcje)?;
        let nacisk = self.nacisk_pol();
        let dod = Gra::zaokr(2000.0 * self.idx_plac());
        match i {
            0 => {
                self.reputacja += 10.0; self.woj.pol = (self.woj.pol + 12.0 * nacisk).min(100.0);
                self.nastroj -= if self.opozycja > 15.0 { 15.0 } else { 5.0 };
                self.opozycja = (self.opozycja - 5.0).max(0.0);
                self.gotowka_zmien(dod);
                let t = format!("Dwa tygodnie skoszarowania: {}. Ludzie mijają Cię w milczeniu albo przynoszą herbatę, a zampolit spisuje, kto stał twardo. Dodatek za „wykonywanie zadań specjalnych”: {}.", miejsce, zl(dod));
                self.log(&t, "info");
                self.przewin(14, "sluzba")
            }
            1 => {
                self.reputacja += 3.0; self.woj.pol = (self.woj.pol + 3.0 * nacisk).min(100.0);
                self.nastroj -= 3.0;
                self.opozycja = (self.opozycja + 1.0).min(100.0);
                self.gotowka_zmien(dod * 0.5);
                self.log("Dwa tygodnie skoszarowania. Pilnujesz, żeby nikt nie sięgnął po pałkę ani po broń. Zampolit zapisuje w notatniku: „zbyt miękki”, ale ludzie z ulicy patrzą na Ciebie mniej wrogo.", "info");
                self.przewin(14, "sluzba")
            }
            2 => {
                self.sb += 25.0; self.opozycja += 20.0;
                self.info("Sąd wojskowy", "Odmowa wykonania rozkazu w stanie wojennym. Areszt w jednostce, potem sąd wojskowy w trybie doraźnym: wyrok w zawieszeniu i wydalenie ze służby.")?;
                self.przewin(45, "wiezienie")?;
                self.wydal_z_wojska("Wracasz z aresztu wojskowego.");
                Ok(())
            }
            _ => {
                self.reputacja += 15.0; self.woj.pol = (self.woj.pol + 20.0 * nacisk).min(100.0);
                self.nastroj -= 12.0;
                self.opozycja = (self.opozycja - 8.0).max(0.0);
                self.gotowka_zmien(dod * 1.5);
                self.log("Jako komisarz wojskowy siedzisz w gabinecie dyrektora zakładu i podpisujesz „wnioski” o zwolnienia. Wojskowa Rada Ocalenia Narodowego pamięta swoich ludzi.", "info");
                self.przewin(14, "sluzba")?;
                if self.zolnierz() { self.awans_wojsko(); }
                Ok(())
            }
        }
    }
}

#[cfg(test)]
mod testy {
    use super::*;
    use crate::los::Los;

    fn gra() -> Gra {
        let mut g = Gra::nowa("Jan Testowy", "M", "Radom", false, Los::nowy(3), Ui { bot: true, ..Default::default() }).unwrap();
        g.wstap_do_wojska();
        g
    }

    #[test]
    fn start_w_wojsku() {
        let g = gra();
        assert!(g.zolnierz());
        assert!(g.zaklad.starts_with("Jednostka Wojskowa"));
        assert!(g.stanowisko.starts_with("kapral"));
        assert!(g.pensja_baza > d().MIASTA["Radom"].pensja);
        assert!(g.dziennik_nowe.iter().any(|(t, _)| t.contains("zostajesz w wojsku")));
        assert!(!g.dziennik_nowe.iter().any(|(t, _)| t.contains("Zaczynasz pracę")));
        let nazwy: Vec<String> = g.akcje().iter().map(|a| a.nazwa.clone()).collect();
        assert!(nazwy.iter().any(|n| n.contains("Raport do dowódcy")));
        assert!(!nazwy.iter().any(|n| n.contains("kierownikiem")));
    }

    #[test]
    fn awans_wymaga_partii() {
        let mut g = gra();
        assert!(g.awans_wojsko());
        assert!(g.awans_wojsko());
        assert_eq!(g.stopien_txt(), "sierżant");
        assert!(!g.awans_wojsko());
        g.partia = true;
        assert!(g.awans_wojsko());
        assert!(g.stanowisko.starts_with("starszy sierżant"));
    }

    #[test]
    fn stan_wojenny_w_jednostce() {
        let mut g = gra();
        g.dzien = D(1981, 12, 13);
        let rep = g.reputacja;
        g.historyczne().unwrap();
        assert!(g.zolnierz(), "bot wykonuje rozkazy i zostaje w wojsku");
        assert!(g.reputacja > rep);
        assert!(g.dzien >= D(1981, 12, 27), "dwa tygodnie skoszarowania");
        g.przewin(D(1989, 12, 30) - g.dzien, "test").unwrap();
    }

    #[test]
    fn zapis_i_odczyt() {
        let g = gra();
        let j = serde_json::to_string(&g).unwrap();
        let g2: Gra = serde_json::from_str(&j).unwrap();
        assert!(g2.wojsko);
        // stare zapisy bez pól wojska
        let mut v: serde_json::Value = serde_json::from_str(&j).unwrap();
        v.as_object_mut().unwrap().remove("wojsko");
        v.as_object_mut().unwrap().remove("stopien");
        let g3: Gra = serde_json::from_value(v).unwrap();
        assert!(!g3.wojsko);
    }

    #[test]
    fn jednostka_karmi_zolnierza() {
        let mut g = gra();
        g.ekw.clear(); g.mieszkanie = s("wlasne"); g.dzis_praca = true;
        g.koniec_dnia().unwrap();
        assert_eq!(g.glod_dni, 0, "wikt jednostki pokrywa żołnierza");
        // cywil z pustą lodówką głoduje
        let mut c = Gra::nowa("Jan", "M", "Radom", false, Los::nowy(3), Ui { bot: true, ..Default::default() }).unwrap();
        c.ekw.clear(); c.mieszkanie = s("wlasne");
        c.koniec_dnia().unwrap();
        assert_eq!(c.glod_dni, 1);
    }

    #[test]
    fn deputat_dopiero_z_rodzina() {
        let mut g = gra();
        g.deputat_wojsko();
        assert_eq!(g.woj.deputat_m, 0, "kawaler nie dostaje deputatu");
        g.malzonek = true;
        let k = g.ile("konserwa");
        g.deputat_wojsko();
        assert!(g.ile("konserwa") > k);
        let k2 = g.ile("konserwa");
        g.deputat_wojsko();
        assert_eq!(g.ile("konserwa"), k2, "raz w miesiącu");
    }

    #[test]
    fn droga_na_generala() {
        let mut g = gra();
        g.partia = true; g.znajomosci = 60.0; g.woj.pol = 100.0;
        for _ in 0..2 { assert!(g.awans_wojsko()); }
        assert_eq!(g.stopien_txt(), "sierżant");
        assert!(g.awans_wojsko() && g.awans_wojsko() && g.awans_wojsko() && g.awans_wojsko());
        assert_eq!(g.stopien_txt(), "chorąży sztabowy");
        assert!(!g.awans_wojsko(), "oficerem zostaje się tylko przez kurs");
        g.dzis_praca = true;
        g.a_kurs_oficerski().unwrap();
        assert_eq!(g.stopien_txt(), "podporucznik");
        assert!(g.stanowisko.contains("oficer"));
        for _ in 0..4 { assert!(g.awans_wojsko()); }
        assert_eq!(g.stopien_txt(), "podpułkownik");
        assert!(!g.awans_wojsko(), "pułkownik wymaga Akademii");
        g.woj.akademia = true;
        assert!(g.awans_wojsko(), "pułkownik");
        assert!(g.awans_wojsko(), "generał brygady");
        assert!(g.general());
        assert!(g.stanowisko.starts_with("generał brygady"));
        assert!(g.awans_wojsko(), "generał dywizji");
        assert!(!g.awans_wojsko(), "szczyt drabinki");
    }

    #[test]
    fn polityka_blokuje_oficera() {
        let mut g = gra();
        g.partia = true; g.stopien = 7; g.woj.pol = 5.0;
        assert!(!g.awans_wojsko());
        g.woj.pol = 30.0;
        assert!(g.awans_wojsko());
        g.stopien = 2; g.partia = false; g.woj.pol = 50.0; g.dzis_praca = true;
        g.reputacja = 90.0;
        g.a_kurs_oficerski().unwrap();
        assert_eq!(g.stopien, 2, "bez PZPR nie ma kursu");
    }

    #[test]
    fn zwolniony_idzie_do_wojska() {
        let mut g = Gra::nowa("Jan", "M", "Gdańsk", false, Los::nowy(3), Ui { bot: true, ..Default::default() }).unwrap();
        g.zatrudniony = false; g.bezrobotny_od = Some(g.dzien); g.partia = true; g.znajomosci = 80.0; g.reputacja = 80.0;
        let nazwy: Vec<String> = g.akcje().iter().map(|a| a.nazwa.clone()).collect();
        assert!(nazwy.iter().any(|n| n.contains("Komenda Uzupełnień")));
        for _ in 0..50 { if g.zolnierz() { break; } g.ustaw_cd("wku", 0); g.a_wku().unwrap(); }
        assert!(g.zolnierz() && g.stopien == 0 && g.zatrudniony);
        // wydalony nie wraca
        g.wydal_z_wojska("Test.");
        let a = g.akcje().into_iter().find(|a| a.nazwa.contains("Komenda Uzupełnień")).unwrap();
        assert!(!a.ok);
    }

    #[test]
    fn garnizony_maja_rozne_numery_i_pensje() {
        let mut g = gra();
        g.garnizon = 1; g.wstap_do_wojska();
        let z1 = g.zaklad.clone();
        g.garnizon = 0; g.wstap_do_wojska();
        assert_ne!(z1, g.zaklad);
    }

    #[test]
    fn stan_wojenny_oficer_ma_czwarta_opcje() {
        let mut g = gra();
        g.stopien = 8; g.partia = true; g.woj.pol = 90.0;
        g.dzien = D(1981, 12, 13);
        g.historyczne().unwrap();
        assert!(g.zolnierz());
    }

    #[test]
    fn czerwiec_76_nie_zwalnia_zolnierza() {
        let mut g = gra();
        g.dzien = D(1976, 6, 25);
        g.historyczne().unwrap();
        assert!(g.zolnierz(), "żołnierz w Radomiu nie jest zwalniany dyscyplinarnie");
        // stara flaga wojska po zwolnieniu zostaje wyczyszczona
        g.zatrudniony = false;
        g.koniec_dnia().unwrap();
        assert!(!g.wojsko);
    }
}
