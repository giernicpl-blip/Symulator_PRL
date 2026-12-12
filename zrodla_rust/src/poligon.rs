//! Poligony, przepustki, areszt i jednostka karna w Orzyszu (żołnierz zawodowy) oraz ćwiczenia ZOMO (funkcjonariusz MO).
//!
//! * Co kwartał (luty, maj, listopad) żołnierz jedzie na poligon na 2 tygodnie; w sierpniu jest duży poligon letni (4 tygodnie).
//!   Funkcjonariusz MO ma ćwiczenia ZOMO (styczeń, kwiecień, lipiec, październik, 7 dni).
//! * Na poligonie nie ma wyjścia do miasta bez przepustki. Przepustkę daje dowódca (opinia + stopień, flaszka albo ważne sprawy rodzinne).
//! * Poza poligonem służba jest wolna: zamknięcie tylko w sytuacji krytycznej (gotowość bojowa w sierpniu 1980) albo za karę (areszt).
//! * Przewinienia (samowolka, kradzież z jednostki…) rosną po drabince: nagana, areszt, jednostka karna w Orzyszu, wydalenie.
//!
//! KONTRAKT ze światem 3D (stan JSON): `lokacja_sluzby` ("" | "poligon" | "poligon_zomo" | "karna"), `poligon_rodzaj`,
//! `przepustka`, `zamkniecie` ("" | "areszt" | "gotowosc"), `lokacja_nazwa`, `lokacja_do`.

use crate::akcje::*;
use crate::gra::*;
use crate::narz::*;
use serde::{Deserialize, Serialize};
use std::rc::Rc;

pub const LOK_POLIGON: &str = "poligon";
pub const LOK_ZOMO: &str = "poligon_zomo";
pub const LOK_KARNA: &str = "karna";
pub const LOK_ARESZT: &str = "areszt";
pub const LOK_GOTOWOSC: &str = "gotowosc";

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct PoligonStan {
    /// "" – wolny; poligon | poligon_zomo | karna | areszt | gotowosc
    pub lok: String,
    /// kwartalny | letni (tylko poligon)
    pub rodzaj: String,
    pub nazwa: String,
    pub od: i64,
    /// ostatni dzień zamknięcia (włącznie)
    pub do_dnia: i64,
    /// dzień, w którym obowiązuje przepustka (albo samowolne oddalenie)
    pub przepustka: i64,
    pub samowolka: i64,
    /// ostatni miesiąc (rok*12+m), w którym gracz wyjechał na poligon
    pub okres: i64,
    pub suma: f64,
    pub n: i64,
    pub kontuzja_do: i64,
    /// ostatnia ocena końcowa 2–5 (0 – brak) i dzień jej wystawienia
    pub ocena: f64,
    pub ocena_dzien: i64,
    pub przewin: i64,
    pub przewin_dzien: i64,
    pub orzysz: i64,
    pub karna_dzien: i64,
    pub dobre: i64,
    pub dzis: Vec<String>,
}

fn nazwa_poligonu(miasto: &str) -> &'static str {
    match miasto {
        "Radom" => "Poligon w Nowej Dębie",
        "Warszawa" => "Poligon w Wędrzynie",
        "Gdańsk" => "Poligon w Drawsku Pomorskim",
        "Katowice" => "Poligon w Świętoszowie",
        _ => "Poligon wojskowy",
    }
}

impl Gra {
    // ------------------------------------------------ stan
    /// Gdzie fizycznie jest gracz: "" | poligon | poligon_zomo | karna.
    pub fn lokacja_sluzby(&self) -> &str {
        match self.poz.lok.as_str() { LOK_POLIGON | LOK_ZOMO | LOK_KARNA => &self.poz.lok, _ => "" }
    }
    /// "" | areszt | gotowosc
    pub fn zamkniecie(&self) -> &str {
        match self.poz.lok.as_str() { LOK_ARESZT | LOK_GOTOWOSC => &self.poz.lok, _ => "" }
    }
    pub fn na_przepustce(&self) -> bool { !self.poz.lok.is_empty() && self.poz.przepustka == self.dzien }
    /// Czy brama jest zamknięta (jest zamknięcie i nie ma przepustki).
    pub fn zamkniety(&self) -> bool { !self.poz.lok.is_empty() && !self.na_przepustce() }
    pub fn poligon_opis(&self) -> String {
        if self.poz.lok.is_empty() { return String::new(); }
        let dzien = (self.dzien - self.poz.od + 1).max(1);
        let ile = (self.poz.do_dnia - self.poz.od + 1).max(1);
        format!("{} – dzień {} z {}", self.poz.nazwa, dzien, ile)
    }

    fn ocena_slowna(o: f64) -> &'static str {
        if o >= 4.5 { "wyróżniająco" } else if o >= 3.5 { "dobrze" } else if o >= 2.5 { "dostatecznie" } else { "niedostatecznie" }
    }

    /// Wpływ ostatniej oceny z poligonu na awans: Some(true) – słaba ocena blokuje, Some(false) – premia.
    pub fn poligon_wplyw_awans(&self) -> Option<bool> {
        if self.poz.ocena <= 0.0 { return None; }
        let wiek = self.dzien - self.poz.ocena_dzien;
        if self.poz.ocena < 3.0 && wiek <= 270 { Some(true) }
        else if self.poz.ocena >= 4.5 && wiek <= 365 { Some(false) }
        else { None }
    }
    /// Orzysz zamyka awanse na 2 lata.
    pub fn po_orzyszu(&self) -> bool { self.poz.karna_dzien > 0 && self.dzien - self.poz.karna_dzien < 730 }

    // ------------------------------------------------ cykl dnia
    /// Wołane na początku nowego dnia (po `rozpocznij_dzien`).
    pub fn sluzba_dzien(&mut self) -> R {
        if !self.sluzba() {
            if !self.poz.lok.is_empty() { self.poz.lok.clear(); self.poz.przepustka = 0; }
            return Ok(());
        }
        // przewinienia się starzeją: co 120 dni bez incydentu mniej o jeden
        if self.poz.przewin > 0 && self.dzien - self.poz.przewin_dzien >= 120 {
            self.poz.przewin -= 1; self.poz.przewin_dzien = self.dzien;
        }
        if self.poz.lok.is_empty() {
            return self.sprawdz_termin_poligonu();
        }
        if self.dzien > self.poz.do_dnia { return self.koniec_zamkniecia(); }
        // dzień w zamknięciu: pełna służba od rana
        self.dzis_praca = true;
        self.godzina = 6.0;
        self.poz.dzis.clear();
        if self.poz.przepustka != self.dzien && self.poz.samowolka != self.dzien {
            let t = format!("{} (dzień {} z {}).", self.poz.nazwa, self.dzien - self.poz.od + 1, self.poz.do_dnia - self.poz.od + 1);
            self.log(&t, "info");
        }
        Ok(())
    }

    fn sprawdz_termin_poligonu(&mut self) -> R {
        if self.nieobecny || self.w_podrozy.is_some() || self.koniec.is_some() { return Ok(()); }
        let dd = self.data();
        if dd.d < 8 || dd.dzien_tyg() >= 5 { return Ok(()); }
        let okres = dd.y * 12 + dd.m;
        if self.poz.okres == okres { return Ok(()); }
        if dd.y == 1980 && dd.m == 8 && dd.d >= 18 && self.poz.okres != okres { /* gotowość – niżej */ }
        let (rodzaj, dni, lok) = if self.zolnierz() {
            match dd.m { 2 | 5 | 11 => ("kwartalny", 14, LOK_POLIGON), 8 => ("letni", 28, LOK_POLIGON), _ => return self.sprawdz_gotowosc() }
        } else {
            match dd.m { 1 | 4 | 7 | 10 => ("kwartalny", 7, LOK_ZOMO), _ => return self.sprawdz_gotowosc() }
        };
        self.poz.okres = okres;
        self.poz.lok = lok.to_string();
        self.poz.rodzaj = rodzaj.to_string();
        self.poz.od = self.dzien;
        self.poz.do_dnia = self.dzien + dni - 1;
        self.poz.przepustka = 0; self.poz.samowolka = 0;
        self.poz.suma = 0.0; self.poz.n = 0; self.poz.kontuzja_do = 0; self.poz.dzis.clear();
        self.poz.nazwa = if lok == LOK_ZOMO { s("Ośrodek ćwiczeń ZOMO w Legionowie") } else { nazwa_poligonu(&self.miasto).to_string() };
        self.dzis_praca = true; self.godzina = 6.0;
        let (tytul, tekst) = if lok == LOK_ZOMO {
            ("Ćwiczenia ZOMO", format!("Rozkaz komendanta: cały pluton jedzie na {}-dniowe ćwiczenia do ośrodka ZOMO. Hełmy, tarcze, pałki, przepychanki w szyku i „rozpędzanie” zgromadzeń. Wyjście do miasta wyłącznie za przepustką.", dni))
        } else if rodzaj == "letni" {
            (  "Duży poligon letni", format!("Rozkaz dowódcy: cała jednostka wyjeżdża na {} tygodnie na poligon letni ({}). Strzelania, marsze, ćwiczenia taktyczne z oceną i ogromny obóz namiotowy. Wyjście do miasta wyłącznie za przepustką.", dni / 7, self.poz.nazwa))
        } else {
            ("Poligon kwartalny", format!("Rozkaz dowódcy: jednostka wyjeżdża na {} dni na poligon ({}). Strzelania, marsze i ćwiczenia z oceną – oceny wpłyną na awans, a dodatek do żołdu dostanie ten, kto zaliczy. Wyjście do miasta wyłącznie za przepustką.", dni, self.poz.nazwa))
        };
        self.info(tytul, &tekst)
    }

    /// Sierpień 1980: strajki na Wybrzeżu – gotowość bojowa w jednostkach i komendach.
    fn sprawdz_gotowosc(&mut self) -> R {
        let dd = self.data();
        if dd.y == 1980 && dd.m == 8 && dd.d >= 18 && self.poz.lok.is_empty() {
            self.poz.okres = dd.y * 12 + dd.m;
            self.zamknij(LOK_GOTOWOSC, 10, "Gotowość bojowa w jednostce");
            self.info("Gotowość bojowa", "Strajki na Wybrzeżu, w kraju wrze. Rozkaz: podwyższona gotowość bojowa na 10 dni. Przepustki wstrzymane, wyjście z koszar tylko na rozkaz.")?;
        }
        Ok(())
    }

    fn zamknij(&mut self, lok: &str, dni: i64, nazwa: &str) {
        self.poz.lok = lok.to_string();
        self.poz.rodzaj.clear();
        self.poz.nazwa = nazwa.to_string();
        self.poz.od = self.dzien;
        self.poz.do_dnia = self.dzien + dni;
        self.poz.przepustka = 0; self.poz.samowolka = 0;
        self.poz.suma = 0.0; self.poz.n = 0; self.poz.dzis.clear();
    }

    /// Wołane z `koniec_dnia`: powrót z przepustki, ocena lenistwa.
    pub fn sluzba_koniec_dnia(&mut self) -> R {
        if self.poz.lok.is_empty() { return Ok(()); }
        if self.poz.samowolka == self.dzien {
            let p = if self.stan_wojenny() { 0.75 } else { 0.5 };
            if self.w_podrozy.is_some() || self.los.random() < p {
                self.log("Wracasz nad ranem i trafiasz prosto na oficera dyżurnego. Zapisuje godzinę powrotu.", "zly");
                return self.przewinienie("Samowolne opuszczenie poligonu.");
            }
            self.log("Wślizgujesz się do namiotu przed apelem. Nikt nie zauważył, że Cię nie było.", "info");
            self.poz.samowolka = 0;
        } else if self.poz.przepustka == self.dzien {
            self.log("Przepustka się kończy: wracasz do bramy przed capstrzykiem i meldujesz się u dyżurnego.", "info");
            if self.w_podrozy.is_some() { return self.przewinienie("Spóźniony powrót z przepustki."); }
        } else if (self.poz.lok == LOK_POLIGON || self.poz.lok == LOK_ZOMO) && self.poz.dzis.is_empty() && self.poz.kontuzja_do < self.dzien {
            self.reputacja -= 1.5;
            self.log("Cały dzień nic nie robisz. Sierżant wpisuje do notatnika „unika ćwiczeń”.", "zly");
        }
        Ok(())
    }

    fn koniec_zamkniecia(&mut self) -> R {
        let lok = self.poz.lok.clone();
        let dni = (self.poz.do_dnia - self.poz.od + 1).max(1) as f64;
        let zomo = lok == LOK_ZOMO;
        match lok.as_str() {
            LOK_POLIGON | LOK_ZOMO => {
                let ocena = if self.poz.n > 0 { (self.poz.suma / self.poz.n as f64 * 2.0).round() / 2.0 }
                    else if self.poz.kontuzja_do > self.poz.od { 3.0 } else { 2.0 };
                self.poz.ocena = ocena; self.poz.ocena_dzien = self.dzien;
                let wsp = if ocena >= 3.0 { ocena / 4.0 } else { 0.3 };
                let dod = Gra::zaokr(self.pensja_teraz() * 0.25 * dni / 14.0 * wsp);
                self.gotowka_zmien(dod);
                let sl = Gra::ocena_slowna(ocena);
                let mut t = format!("Koniec: {}. Ocena końcowa: {:.1} ({}). Dodatek poligonowy do żołdu: {}.",
                    if zomo { "ćwiczenia ZOMO" } else { "poligon" }, ocena, sl, zl(dod));
                if ocena >= 4.5 {
                    self.reputacja += 6.0; self.znajomosci += 2.0; self.nastroj += 4.0;
                    if zomo { self.mo_polityka_plus(4.0); self.mo_uklady_plus(3.0); } else { self.woj.pol = (self.woj.pol + 4.0 * self.nacisk_pol()).min(100.0); }
                    t.push_str(" Dowódca wyczytuje Cię przed frontem i pisze pochwałę do akt – to się liczy przy awansie.");
                } else if ocena < 3.0 {
                    self.reputacja -= 6.0; self.nastroj -= 5.0;
                    if zomo { self.mo_polityka_plus(-3.0); } else { self.woj.pol = (self.woj.pol - 3.0).max(0.0); }
                    t.push_str(" Dowódca kręci głową: słaba ocena zamknie Ci drogę do awansu na pół roku.");
                } else {
                    self.nastroj += 1.0;
                }
                self.log(&t, if ocena >= 3.0 { "dobry" } else { "zly" });
            }
            LOK_ARESZT => {
                self.nastroj -= 2.0;
                self.log("Wychodzisz z aresztu. Dyżurny oddaje pasek i sznurowadła: „Ostatni raz, żeby to się nie powtórzyło”.", "info");
            }
            LOK_GOTOWOSC => {
                self.log("Odwołanie gotowości bojowej. Koszary się rozluźniają, przepustki znowu są w obiegu.", "info");
            }
            LOK_KARNA => {
                self.poz.przewin = 1; self.poz.przewin_dzien = self.dzien;
                self.poz.karna_dzien = self.dzien;
                self.reputacja = (self.reputacja - 12.0).max(0.0);
                self.nastroj -= 8.0;
                let potracenie = Gra::zaokr(self.pensja_teraz() * dni / 30.0 * 0.7).min(self.gotowka.max(0.0));
                self.gotowka_zmien(-potracenie);
                let mut t = format!("Wychodzisz z bramy jednostki karnej w Orzyszu po {} dniach. Potrącenie z żołdu za czas kary: {}.", dni as i64, zl(potracenie));
                if self.zolnierz() {
                    self.woj.pol = (self.woj.pol - 15.0).max(0.0);
                    if self.stopien >= 2 {
                        self.stopien -= 1;
                        self.pensja_baza = py_round_n(self.pensja_baza / 1.1, 2);
                        self.ustaw_stanowisko_wojsko();
                        t.push_str(&format!(" Rozkaz o degradacji: wracasz jako {}.", self.stopien_txt()));
                    }
                }
                self.log(&t, "zly");
            }
            _ => {}
        }
        self.poz.lok.clear(); self.poz.przepustka = 0; self.poz.samowolka = 0; self.poz.dzis.clear();
        Ok(())
    }

    // ------------------------------------------------ przewinienia
    /// Drabinka kar: nagana, areszt, jednostka karna w Orzyszu (żołnierz) albo wydalenie (MO), wydalenie.
    pub fn przewinienie(&mut self, co: &str) -> R {
        self.poz.przewin += 1;
        self.poz.przewin_dzien = self.dzien;
        let n = self.poz.przewin;
        self.reputacja = (self.reputacja - 5.0).max(0.0);
        self.nastroj -= 3.0;
        let zol = self.zolnierz();
        let kara_pieniezna = Gra::zaokr(self.pensja_teraz() * 0.08).min(self.gotowka.max(0.0));
        if n == 1 {
            self.gotowka_zmien(-kara_pieniezna);
            self.woj.pol = (self.woj.pol - 3.0).max(0.0);
            let t = format!("{} Nagana na piśmie do akt i kara pieniężna {}. „Pierwsze ostrzeżenie”, mówi dowódca.", co, zl(kara_pieniezna));
            self.log(&t, "zly");
            return Ok(());
        }
        if n == 2 {
            if self.los.random() < 0.10 {
                self.info("Wydalenie ze służby", &format!("{} To już drugie przewinienie. Dowódca nie czeka na kolejne i kieruje sprawę do sądu dyscyplinarnego.", co))?;
                if zol { self.wydal_z_wojska("Sąd dyscyplinarny jednostki."); } else { self.wydal_z_mo("Komisja dyscyplinarna."); }
                self.poz.lok.clear();
                return Ok(());
            }
            let dni = 5 + (self.los.random() * 3.0) as i64;
            self.zamknij(LOK_ARESZT, dni, if zol { "Areszt garnizonowy" } else { "Areszt dyscyplinarny" });
            self.info("Areszt", &format!("{} Dowódca wymierza {} dni aresztu dyscyplinarnego. Do końca kary nie wolno Ci opuszczać jednostki.", co, dni))?;
            return Ok(());
        }
        if zol && self.poz.orzysz < 2 {
            let dni = 28 + (self.los.random() * 10.0) as i64;
            self.poz.orzysz += 1;
            self.poz.karna_dzien = self.dzien;
            self.zamknij(LOK_KARNA, dni, "Jednostka karna w Orzyszu");
            self.info("Jednostka karna w Orzyszu", &format!("{} Trzecie przewinienie. Dowódca nie ma już cierpliwości: żandarmeria odwozi Cię do jednostki karnej w Orzyszu na {} dni. Kamieniołom, musztra karna, cela i apel o świcie.", co, dni))?;
            return Ok(());
        }
        let powod = format!("{} Przewinienia, areszt i kara – cierpliwość dowództwa się skończyła.", co);
        if zol { self.wydal_z_wojska(&powod); } else { self.wydal_z_mo(&powod); }
        self.poz.lok.clear(); self.poz.przepustka = 0;
        Ok(())
    }

    // ------------------------------------------------ filtr akcji
    /// Na poligonie, w areszcie i w Orzyszu zostają tylko sprawy tamtego miejsca; z przepustką – wszystko poza wyjazdami.
    pub fn filtr_zamkniecia(&self, l: &mut Vec<Akcja>) {
        if self.poz.lok.is_empty() { return; }
        if self.na_przepustce() {
            l.retain(|a| a.zak != "Wyjazdy");
            for a in l.iter_mut().filter(|a| a.zak == "Zadania") { if !a.ok { continue; } }
            return;
        }
        let zak = self.zak_zamkniecia();
        l.retain(|a| a.zak == zak);
    }

    pub fn zak_zamkniecia(&self) -> &'static str {
        match self.poz.lok.as_str() {
            LOK_POLIGON => "Poligon", LOK_ZOMO => "Ćwiczenia ZOMO", LOK_KARNA => "Orzysz", LOK_ARESZT => "Areszt", LOK_GOTOWOSC => "Gotowość", _ => "",
        }
    }

    pub fn akcje_poligon(&self, l: &mut Lista) {
        let zak = self.zak_zamkniecia();
        if zak.is_empty() || self.na_przepustce() { return; }
        let dz = |k: &str| self.poz.dzis.iter().any(|x| x == k);
        let kont = if self.poz.kontuzja_do >= self.dzien { "kontuzja – lekarz polowy zwolnił Cię z ćwiczeń" } else { "" };
        match self.poz.lok.as_str() {
            LOK_POLIGON | LOK_ZOMO => {
                let zomo = self.poz.lok == LOK_ZOMO;
                let (p_str, p_ter, p_nam, p_dow, p_bra) = if zomo { ("zc_plac", "zc_plac", "zc_koszary", "zc_koszary", "zc_brama") }
                    else { ("p_strzelnica", "p_teren", "p_namioty", "p_dowodztwo", "p_brama") };
                l.a_gdzie(zak, if zomo { "Strzelanie – pistolet i pistolet maszynowy (ocena)" } else { "Strzelanie na strzelnicy (ocena)" }, "3 h", Rc::new(|g: &mut Gra| g.a_cwiczenie("strzelanie")),
                    &pierw_s(&[s(kont), s(if dz("strzelanie") { "już dziś strzelałeś" } else { "" }), self.w_czas(3.0)]), p_str);
                l.a_gdzie(zak, if zomo { "Szyk z tarczą i pałką – bieg i pchnięcia (ocena)" } else { "Marsz z pełnym oporządzeniem, 25 km (ocena)" }, "5 h", Rc::new(|g: &mut Gra| g.a_cwiczenie("marsz")),
                    &pierw_s(&[s(kont), s(if dz("marsz") { "już dziś maszerowałeś" } else { "" }), self.w_czas(5.0)]), p_ter);
                l.a_gdzie(zak, if zomo { "Ćwiczebne rozpędzanie demonstracji (ocena)" } else { "Ćwiczenia taktyczne na terenie (ocena)" }, "6 h", Rc::new(|g: &mut Gra| g.a_cwiczenie("taktyka")),
                    &pierw_s(&[s(kont), s(if dz("taktyka") { "już dziś ćwiczyłeś" } else { "" }), self.w_czas(6.0)]), p_ter);
                l.a_gdzie(zak, "Odpoczynek w namiocie", "2 h", f(Gra::a_odpoczynek_namiot), &self.w_czas(2.0), p_nam);
                l.a_gdzie(zak, "Poproś dowódcę o przepustkę", "0,5 h",  f(Gra::a_przepustka),
                    &pierw_s(&[s(if self.cd("przepustka") { "" } else { "dowódca już Ci odmówił – spróbuj za kilka dni" }), self.w_czas(0.5)]), p_dow);
                l.a_gdzie(zak, "Wymknij się z poligonu bez przepustki (samowolka)", "do wieczora", f(Gra::a_samowolka_poligon),
                    &pierw_s(&[s(if self.godzina <= 18.0 { "" } else { "za późno – brama zamknięta" })]), p_bra);
            }
            LOK_KARNA => {
                let kd = self.poz.dobre;
                l.a_gdzie(zak, "Praca w kamieniołomie (kara)", "6 h", Rc::new(|g: &mut Gra| g.a_orzysz("kamien")),
                    &pierw_s(&[s(if dz("kamien") { "już dziś pracowałeś" } else { "" }), self.w_czas(6.0)]), "o_kamieniolom");
                l.a_gdzie(zak, "Musztra karna na apelu", "3 h", Rc::new(|g: &mut Gra| g.a_orzysz("apel")),
                    &pierw_s(&[s(if dz("apel") { "już dziś" } else { "" }), self.w_czas(3.0)]), "o_apel");
                l.a_gdzie(zak, "Raport o skrócenie kary za dobre sprawowanie", "0,5 h", Rc::new(|g: &mut Gra| g.a_orzysz("raport")),
                    &pierw_s(&[s(if kd >= 3 { "" } else { "najpierw przepracuj kilka dni bez uwag" }), s(if self.cd("orz_raport") { "" } else { "komendant już Cię rozpatrzył" }), self.w_czas(0.5)]), "o_dowodztwo");
                l.a_gdzie(zak, "Postaw się klawiszowi (bunt)", "1 h", Rc::new(|g: &mut Gra| g.a_orzysz("bunt")), &self.w_czas(1.0), "o_apel");
                l.a_gdzie(zak, "Odpoczynek w celi", "2 h", Rc::new(|g: &mut Gra| g.a_orzysz("cela")), &self.w_czas(2.0), "o_cela");
                l.a_gdzie(zak, "Ucieczka z Orzysza", "ryzyko", Rc::new(|g: &mut Gra| g.a_orzysz("ucieczka")), &self.w_czas(1.0), "o_brama");
            }
            LOK_ARESZT => {
                l.a(zak, "Raport o skrócenie aresztu", "0,5 h", f(Gra::a_areszt_raport),
                    &pierw_s(&[s(if self.cd("areszt_raport") { "" } else { "dowódca już odmówił" }), self.w_czas(0.5)]));
                l.a(zak, "Siedź na pryczy i myśl o swoich błędach", "2 h", f(Gra::a_odpoczynek_namiot), &self.w_czas(2.0));
            }
            LOK_GOTOWOSC => {
                l.a(zak, "Dyżur bojowy przy broni", "4 h", f(Gra::a_dyzur_gotowosc),
                    &pierw_s(&[s(if dz("dyzur") { "już dziś" } else { "" }), self.w_czas(4.0)]));
                l.a(zak, "Odpoczynek w koszarach", "2 h", f(Gra::a_odpoczynek_namiot), &self.w_czas(2.0));
            }
            _ => {}
        }
    }

    // ------------------------------------------------ akcje poligonowe
    fn oznacz_dzis(&mut self, k: &str) { if !self.poz.dzis.iter().any(|x| x == k) { self.poz.dzis.push(k.to_string()); } }

    fn zapisz_ocene(&mut self, o: f64) { self.poz.suma += o; self.poz.n += 1; }

    pub fn a_cwiczenie(&mut self, rodzaj: &str) -> R {
        let zomo = self.poz.lok == LOK_ZOMO;
        let godz = match rodzaj { "strzelanie" => 3.0, "marsz" => 5.0, _ => 6.0 };
        self.uplyw(godz);
        self.oznacz_dzis(rodzaj);
        let kondycja = (self.zdrowie - 55.0) / 40.0;
        let ps = if self.mo_pijany() { -1.2 } else { 0.0 };
        let (baza, rozrzut) = match rodzaj { "strzelanie" => (3.4, 1.3), "marsz" => (3.2, 1.2), _ => (3.0, 1.5) };
        let o = (baza + kondycja + ps + self.los.uniform(-rozrzut, rozrzut) + if self.stopien >= 2 && !zomo { 0.2 } else { 0.0 }).round().clamp(2.0, 5.0);
        self.zapisz_ocene(o);
        let (kosz_zdr, kosz_nast) = match rodzaj { "strzelanie" => (0.3, 0.0), "marsz" => (2.5, -2.0), _ => (2.0, -1.5) };
        self.zdrowie -= kosz_zdr; self.nastroj += kosz_nast;
        let sl = Gra::ocena_slowna(o);
        let t = match (rodzaj, zomo) {
            ("strzelanie", false) => format!("Strzelnica: dziesięć naboi do tarczy, sierżant liczy dziury. Ocena: {} ({}).", o as i64, sl),
            ("strzelanie", true) => format!("Strzelnica ośrodka: seria z pistoletu i krótka z pepeszy do sylwetek. Ocena: {} ({}).", o as i64, sl),
            ("marsz", false) => format!("Marsz 25 kilometrów z plecakiem, hełmem i karabinem. Przed metą kolega osuwa się w rów. Ocena: {} ({}).", o as i64, sl),
            ("marsz", true) => format!("Szyk z tarczą i pałką: przepychanie się, odpieranie „tłumu”, bieg w ciężkim ekwipunku. Ocena: {} ({}).", o as i64, sl),
            (_, false) => format!("Ćwiczenia taktyczne: natarcie na wzgórze, czołganie w błocie i „atak chemiczny” w maskach. Ocena: {} ({}).", o as i64, sl),
            (_, true) => format!("Ćwiczebne rozpędzanie demonstracji: „tłum” z drugiej kompanii rzuca drewnianymi kamieniami. Ocena: {} ({}).", o as i64, sl),
        };
        self.log(&t, if o >= 3.0 { "info" } else { "zly" });
        // kontuzje
        let ryzyko = match rodzaj { "strzelanie" => 0.01, "marsz" => 0.07, _ => 0.06 } + if self.zdrowie < 40.0 { 0.05 } else { 0.0 };
        if self.los.random() < ryzyko {
            let ciezka = self.los.random() < 0.12;
            let dni = if ciezka { 10 } else { 3 + (self.los.random() * 4.0) as i64 };
            self.poz.kontuzja_do = self.dzien + dni;
            self.zdrowie -= if ciezka { 22.0 } else { 8.0 };
            self.nastroj -= 6.0;
            let t = if ciezka { format!("Poważna kontuzja: skręcone kolano i pęknięta kość. Lekarz polowy zwalnia Cię z ćwiczeń na {} dni, ale zostajesz na poligonie.", dni) }
                else { format!("Kontuzja: skręcona kostka. Lekarz polowy zwalnia Cię z ćwiczeń na {} dni.", dni) };
            self.log(&t, "zly");
        }
        Ok(())
    }

    pub fn a_odpoczynek_namiot(&mut self) -> R {
        self.uplyw(2.0);
        self.nastroj += 2.0; self.zdrowie += 1.0;
        let t = match self.poz.lok.as_str() {
            LOK_ARESZT => "Prycza, cztery ściany i kubek herbaty. Czas płynie wolno.",
            LOK_GOTOWOSC => "Leżysz na pryczy w pełnym oporządzeniu, z butami przy łóżku.",
            _ => "Odpoczywasz w namiocie: kolega gra na gitarze, ktoś zagrzewa konserwę na maszynce.",
        };
        self.log(t, "info");
        Ok(())
    }

    pub fn a_dyzur_gotowosc(&mut self) -> R {
        self.uplyw(4.0);
        self.oznacz_dzis("dyzur");
        self.reputacja += 1.0; self.nastroj -= 1.0;
        self.log("Cztery godziny dyżuru przy broni na wałach koszar. W radiu mówią o Gdańsku, a oficer polityczny ostrzega przed „prowokacją”.", "info");
        Ok(())
    }

    pub fn a_areszt_raport(&mut self) -> R {
        self.ustaw_cd("areszt_raport", 4);
        self.uplyw(0.5);
        let p = 0.15 + (self.reputacja - 40.0) / 250.0;
        if self.los.random() < p && self.poz.do_dnia > self.dzien {
            self.poz.do_dnia -= 1;
            self.log("Dowódca czyta raport i krzywi się, ale odejmuje jeden dzień aresztu.", "dobry");
        } else {
            self.reputacja -= 1.0;
            self.log("Dowódca nawet nie podnosi wzroku: „Siedzieć”.", "zly");
        }
        Ok(())
    }

    // ------------------------------------------------ przepustki
    pub fn a_przepustka(&mut self) -> R {
        let ma_flaszke = self.flaszka_tid().is_some();
        let rodzina = self.malzonek || self.dzieci > 0;
        let opcje = vec![
            s("Ważne sprawy rodzinne"),
            s("Za dobrą opinię i służbę"),
            if ma_flaszke { s("Flaszka dla dowódcy kompanii") } else { s("Flaszka dla dowódcy kompanii (nie masz alkoholu)") },
            s("Jednak nie proszę"),
        ];
        let i = self.wybor("Przepustka z poligonu", "Dowódca kompanii siedzi nad papierami przy rozkładanym stole. Na co się powołasz, żeby wyjść do miasta na dzień?", &opcje)?;
        if i == 3 || i < 0 { return Ok(()); }
        self.uplyw(0.5);
        let ocena_sr = if self.poz.n > 0 { self.poz.suma / self.poz.n as f64 } else { 3.0 };
        let stopien = if self.zolnierz() { self.stopien as f64 } else { self.stopien_mo as f64 };
        let (p, ok_txt, zly_txt) = match i {
            0 => {
                let mut p = 0.3 + (self.reputacja - 50.0) / 200.0 + stopien * 0.02;
                p += if rodzina { 0.3 } else { 0.0 };
                let mut zly = s("Dowódca: „Rodzinne? A kto ma rodzinę na poligonie? Tu wszyscy mają”. Odmowa.");
                if !rodzina { zly = s("Dowódca przegląda teczkę: „Żony nie macie, dzieci też nie. Jakie ważne sprawy?”. Odmowa."); }
                (p, s("Dowódca czyta Twoją „depeszę z domu”, kiwa głową i podpisuje przepustkę do wieczora."), zly)
            }
            1 => {
                let mut p = 0.05 + (self.reputacja - 45.0) / 110.0 + stopien * 0.04 + (ocena_sr - 3.0) * 0.12;
                if self.partia { p += 0.05; }
                if self.poz.n == 0 { p -= 0.15; }
                (p, s("Dowódca: „Dobrze się spisujecie. Należy się wam odpoczynek”. Podpis na przepustce."), s("Dowódca: „Są lepsi od was. Gdy się wykażecie – wrócimy do rozmowy”. Odmowa."))
            }
            _ => {
                if !ma_flaszke { self.log("Nie masz żadnej flaszki, a z pustymi rękami do dowódcy nie wchodzi się po przepustkę.", "info"); return Ok(()); }
                (0.8, s("Butelka znika w teczce. Dowódca: „Do wieczora, ale żeby nikt nie widział”. Przepustka podpisana."), s("Dowódca przymyka oko na butelkę, ale przepustek już nie rozdaje: „Kompania ma być w komplecie”."))
            }
        };
        if i == 2 {
            if let Some(tid) = self.flaszka_tid() { self.dodaj(&tid, -1.0); }
            if self.los.random() < 0.06 {
                self.log("Dowódca zrywa się zza stołu: „Łapówka?! Do raportu!”. Na biurku wciąż stoi Twoja butelka.", "zly");
                return self.przewinienie("Próba wręczenia łapówki dowódcy.");
            }
        }
        self.ustaw_cd("przepustka", 3);
        if self.los.random() < p.clamp(0.05, 0.95) {
            self.poz.przepustka = self.dzien;
            self.log(&ok_txt, "dobry");
            self.log("Masz przepustkę do końca dnia: możesz wyjść do miasta, ale wieczorem musisz wrócić.", "info");
        } else {
            self.reputacja -= 1.0; self.nastroj -= 2.0;
            self.log(&zly_txt, "zly");
        }
        Ok(())
    }

    fn flaszka_tid(&self) -> Option<String> {
        self.ekw.iter().find(|(k, v)| **v >= 1.0 && crate::dane::tow(k.as_str()).flaszka).map(|(k, _)| k.clone())
    }

    pub fn a_samowolka_poligon(&mut self) -> R {
        let i = self.wybor("Samowolne oddalenie", "Brama jest zamknięta, ale w płocie za kuchnią polową jest dziura. Do miasta niedaleko. Jeśli Cię złapią – nagana, areszt, a przy kolejnym razie jednostka karna.",
            &sv(&["Wymykam się do miasta", "Zostaję na poligonie"]))?;
        if i != 0 { return Ok(()); }
        self.poz.samowolka = self.dzien;
        self.poz.przepustka = self.dzien;
        self.log("Przechodzisz przez dziurę w płocie za kuchnią polową. Do wieczora jesteś w mieście – bez przepustki.", "info");
        Ok(())
    }

    // ------------------------------------------------ jednostka karna
    pub fn a_orzysz(&mut self, rodzaj: &str) -> R {
        match rodzaj {
            "kamien" => {
                self.uplyw(6.0); self.oznacz_dzis("kamien");
                self.zdrowie -= 3.0; self.nastroj -= 3.0; self.poz.dobre += 1;
                self.log("Dziewięć godzin łamiesz kamień młotem i ładujesz taczki. Dłonie w pęcherzach, a klawisz liczy normę.", "zly");
            }
            "apel" => {
                self.uplyw(3.0); self.oznacz_dzis("apel");
                self.nastroj -= 2.0; self.poz.dobre += 1; self.zdrowie -= 0.5;
                self.log("Musztra karna na placu apelowym: czołganie po żwirze, padnij-powstań i „śpiewajcie, bo nie słychać”.", "zly");
            }
            "raport" => {
                self.ustaw_cd("orz_raport", 5);
                self.uplyw(0.5);
                if self.poz.dobre >= 3 && self.los.random() < 0.55 && self.poz.do_dnia > self.dzien + 2 {
                    self.poz.do_dnia -= 4; self.poz.dobre = 0;
                    self.log("Komendant czyta raport: „Poprawa widoczna”. Skraca karę o cztery dni.", "dobry");
                } else {
                    self.log("Komendant nie podnosi głowy znad papierów: „Siedzieć dalej”.", "zly");
                }
            }
            "bunt" => {
                self.uplyw(1.0);
                self.zdrowie -= 8.0; self.nastroj -= 4.0; self.poz.dobre = 0;
                self.poz.do_dnia += 7;
                self.log("Rzucasz klawiszowi w twarz, co o nim myślisz. Trzech chłopa, karcer i siedem dni dodatkowej kary.", "zly");
            }
            "cela" => {
                self.uplyw(2.0); self.nastroj += 1.0; self.zdrowie += 1.0;
                self.log("Pryczą w celi, chwila względnego spokoju. Za ścianą ktoś liczy dni do końca kary.", "info");
            }
            _ => {
                self.uplyw(1.0);
                if self.los.random() < 0.15 {
                    self.info("Dezercja", "Przeskakujesz mur w nocy i dajesz nogę. Po paru dniach prokurator wojskowy wszczyna sprawę o dezercję, a Ty tracisz mundur i dobre imię.")?;
                    self.wydal_z_wojska("Dezercja z jednostki karnej.");
                    self.sb += 10.0;
                    self.poz.lok.clear();
                } else {
                    self.zdrowie -= 14.0; self.nastroj -= 6.0; self.poz.do_dnia += 14; self.poz.dobre = 0;
                    self.log("Wartownicy łapią Cię na murze. Pobicie, karcer i czternaście dni dodatkowej kary.", "zly");
                }
            }
        }
        Ok(())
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

    fn do_dnia(g: &mut Gra, y: i64, m: i64, d: i64) { g.dzien = D(y, m, d); }

    #[test]
    fn kwartalny_poligon_zamyka_brame() {
        let mut g = gra();
        do_dnia(&mut g, 1976, 2, 9); // poniedziałek
        g.rozpocznij_dzien().unwrap();
        g.sluzba_dzien().unwrap();
        assert_eq!(g.lokacja_sluzby(), "poligon");
        assert!(g.zamkniety());
        assert_eq!(g.poz.rodzaj, "kwartalny");
        assert_eq!(g.poz.do_dnia - g.poz.od + 1, 14);
        let a = g.akcje();
        assert!(!a.is_empty() && a.iter().all(|x| x.zak == "Poligon"), "tylko sprawy poligonu");
        assert!(a.iter().any(|x| x.nazwa.contains("przepustkę")));
    }

    #[test]
    fn letni_poligon_jest_dluzszy() {
        let mut g = gra();
        do_dnia(&mut g, 1977, 8, 8);
        g.rozpocznij_dzien().unwrap();
        g.sluzba_dzien().unwrap();
        assert_eq!(g.poz.rodzaj, "letni");
        assert_eq!(g.poz.do_dnia - g.poz.od + 1, 28);
    }

    #[test]
    fn cwiczenia_ocena_dodatek_i_koniec() {
        let mut g = gra();
        do_dnia(&mut g, 1976, 5, 10);
        g.rozpocznij_dzien().unwrap(); g.sluzba_dzien().unwrap();
        g.zdrowie = 100.0;
        let got = g.gotowka;
        for _ in 0..3 { g.a_cwiczenie("strzelanie").unwrap(); g.poz.kontuzja_do = 0; }
        assert_eq!(g.poz.n, 3);
        g.dzien = g.poz.do_dnia + 1;
        g.sluzba_dzien().unwrap();
        assert_eq!(g.lokacja_sluzby(), "");
        assert!(g.poz.ocena >= 2.0);
        assert!(g.gotowka > got, "dodatek poligonowy");
        assert!(g.akcje().iter().any(|x| x.zak == "Zakupy"), "po poligonie miasto znowu dostępne");
    }

    #[test]
    fn przepustka_odblokowuje_miasto_na_dzien() {
        let mut g = gra();
        do_dnia(&mut g, 1976, 2, 9);
        g.rozpocznij_dzien().unwrap(); g.sluzba_dzien().unwrap();
        g.poz.przepustka = g.dzien;
        assert!(g.na_przepustce() && !g.zamkniety());
        let a = g.akcje();
        assert!(a.iter().any(|x| x.zak == "Zakupy"));
        assert!(!a.iter().any(|x| x.zak == "Wyjazdy"));
        g.sluzba_koniec_dnia().unwrap();
        g.dzien += 1;
        g.rozpocznij_dzien().unwrap(); g.sluzba_dzien().unwrap();
        assert!(g.zamkniety());
    }

    #[test]
    fn drabinka_kar_konczy_sie_w_orzyszu() {
        let mut g = gra();
        g.przewinienie("Test.").unwrap();
        assert_eq!(g.poz.lok, "");
        // drugie: areszt albo (10%) wydalenie
        for s in 1..60 {
            let mut g2 = gra(); g2.los = Los::nowy(s);
            g2.przewinienie("Test.").unwrap();
            g2.przewinienie("Test.").unwrap();
            if g2.zolnierz() { assert_eq!(g2.poz.lok, "areszt"); assert_eq!(g2.zamkniecie(), "areszt"); break; }
        }
        g.przewinienie("Test.").unwrap();
        g.poz.lok.clear();
        g.przewinienie("Test.").unwrap();
        if g.zolnierz() { assert_eq!(g.lokacja_sluzby(), "karna"); }
        let a = g.akcje();
        assert!(a.iter().all(|x| x.zak == "Orzysz" || !g.zolnierz()));
    }

    #[test]
    fn orzysz_degraduje_i_konczy_sie() {
        let mut g = gra();
        g.stopien = 4; g.partia = true; g.ustaw_stanowisko_wojsko();
        g.poz.lok = "karna".into(); g.poz.od = g.dzien; g.poz.do_dnia = g.dzien + 30; g.poz.nazwa = s("Orzysz");
        g.dzien = g.poz.do_dnia + 1;
        g.sluzba_dzien().unwrap();
        assert_eq!(g.stopien, 3, "degradacja");
        assert!(g.po_orzyszu());
        assert_eq!(g.awans_przeszkoda(), "po pobycie w jednostce karnej awansu nie będzie");
    }

    #[test]
    fn zomo_cwiczy_funkcjonariusz() {
        let mut g = gra();
        g.wstap_do_mo(0);
        do_dnia(&mut g, 1976, 4, 12);
        g.rozpocznij_dzien().unwrap(); g.sluzba_dzien().unwrap();
        assert_eq!(g.lokacja_sluzby(), "poligon_zomo");
        assert_eq!(g.poz.do_dnia - g.poz.od + 1, 7);
        assert!(g.akcje().iter().all(|x| x.zak == "Ćwiczenia ZOMO"));
    }

    #[test]
    fn cywil_nie_jedzie_na_poligon() {
        let mut g = Gra::nowa("Jan", "M", "Radom", false, Los::nowy(3), Ui { bot: true, ..Default::default() }).unwrap();
        do_dnia(&mut g, 1976, 2, 9);
        g.rozpocznij_dzien().unwrap(); g.sluzba_dzien().unwrap();
        assert_eq!(g.lokacja_sluzby(), "");
    }

    #[test]
    fn zapis_i_stary_zapis() {
        let mut g = gra();
        g.poz.lok = "poligon".into();
        let j = serde_json::to_string(&g).unwrap();
        let g2: Gra = serde_json::from_str(&j).unwrap();
        assert_eq!(g2.poz.lok, "poligon");
        let mut v: serde_json::Value = serde_json::from_str(&j).unwrap();
        v.as_object_mut().unwrap().remove("poz");
        let g3: Gra = serde_json::from_value(v).unwrap();
        assert_eq!(g3.poz.lok, "");
    }
}
