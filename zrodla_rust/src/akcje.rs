//! Lista spraw do załatwienia (akcje gracza) oraz akcje: zakupy, urzędy, praca.

use crate::dane::{self, d, tow};
use crate::gra::*;
use crate::los::Los;
use crate::narz::*;
use std::rc::Rc;

pub type Fnk = Rc<dyn Fn(&mut Gra) -> R>;

#[derive(Clone)]
pub struct Akcja {
    pub zak: String,
    pub nazwa: String,
    pub czas: String,
    pub ok: bool,
    pub powod: String,
    pub f: Fnk,
    /// punkt w świecie 3D (zadania) – "" gdy przypisuje go interfejs
    pub gdzie: String,
}

pub fn pierw(p: &[&str]) -> String { p.iter().find(|x| !x.is_empty()).map(|x| x.to_string()).unwrap_or_default() }
pub fn pierw_s(p: &[String]) -> String { p.iter().find(|x| !x.is_empty()).cloned().unwrap_or_default() }

pub struct Lista { pub l: Vec<Akcja> }
impl Lista {
    pub fn a(&mut self, zak: &str, nazwa: &str, czas: &str, f: Fnk, powod: &str) {
        self.l.push(Akcja { zak: s(zak), nazwa: s(nazwa), czas: s(czas), ok: powod.is_empty(), powod: s(powod), f, gdzie: String::new() });
    }
    pub fn a_gdzie(&mut self, zak: &str, nazwa: &str, czas: &str, f: Fnk, powod: &str, gdzie: &str) {
        self.l.push(Akcja { zak: s(zak), nazwa: s(nazwa), czas: s(czas), ok: powod.is_empty(), powod: s(powod), f, gdzie: s(gdzie) });
    }
}
pub fn f(x: fn(&mut Gra) -> R) -> Fnk { Rc::new(x) }

impl Gra {
    pub fn w_czas(&self, h: f64) -> String { if self.ma_czas(h) { s("") } else { s("za późno na to dziś") } }
    pub fn w_godz(&self, o: i64, z: i64) -> String {
        if self.godzina < o as f64 { return format!("od {}:00", o); }
        if self.godzina > z as f64 - 0.25 { return format!("czynne do {}:00", z); }
        s("")
    }
    pub fn w_urzad(&self, o: i64, z: i64, sobota: bool) -> String {
        let dd = self.data();
        if swieto(dd) || dd.dzien_tyg() == 6 || (dd.dzien_tyg() == 5 && !sobota) { return s("dziś nieczynne"); }
        if self.godzina < o as f64 { return format!("otwierają o {}:00", o); }
        if self.godzina > z as f64 - 0.5 {
            return format!("czynne {}–{}{}", o, z, if self.dzis_praca { " (weź urlop!)" } else { "" });
        }
        s("")
    }

    pub fn akcje(&self) -> Vec<Akcja> {
        let mut l = Lista { l: vec![] };
        let dd = self.data();
        let wd = dd.dzien_tyg();
        let wolne = !dzien_roboczy(dd);
        // ---------------- ZAKUPY
        for sid in ["spozywczy", "miesny", "rybny", "monopolowy", "kiosk", "apteka", "bazar", "pewex", "dt"] {
            let (ok, pw) = self.sklep_otwarty(sid);
            let sk = dane::sklep(sid);
            let (lo, hi) = sk.kol;
            let mn = if sid == "pewex" || sid == "bazar" { 1.0 } else { self.mn_kolejki() };
            let czas = if hi * mn >= 0.5 { format!("kolejka {}–{} h", h_txt(lo * mn), h_txt(hi * mn)) } else { s("bez kolejki") };
            let sid2 = s(sid);
            l.a("Zakupy", &sk.n, &czas, Rc::new(move |g: &mut Gra| g.idz_do_sklepu(&sid2)), if ok { "" } else { &pw });
        }
        l.a("Zakupy", "Obiad w barze mlecznym", "1 h", f(Gra::a_bar),
            &pierw_s(&[s(if wd < 6 && !swieto(dd) { "" } else { "dziś zamknięte" }), self.w_godz(7, 18), self.w_czas(1.0)]));
        l.a("Zakupy", "Restauracja kat. II – schabowy z kapustą", "2 h", f(Gra::a_restauracja), &pierw_s(&[self.w_godz(12, 22), self.w_czas(2.0)]));
        l.a("Zakupy", "Wynajmij emeryta do stania w kolejce", &zl(60.0 * self.idx_cen()), f(Gra::a_stacz), if self.stacz { "już wynajęty" } else { "" });
        l.a("Zakupy", "Apel listy społecznej (komitet kolejkowy)", "0,5 h", f(Gra::a_apel),
            &pierw(&[if !self.listy.is_empty() { "" } else { "nie jesteś na żadnej liście" }, if self.apel_dzis { "już dziś byłeś" } else { "" },
                if 19.0 <= self.godzina && self.godzina <= 21.0 { "" } else { "apel wieczorem 19–21" }]));
        l.a("Zakupy", "Wyprawa na wieś po mięso od gospodarza", "3 h autem / 5 h PKS", f(Gra::a_wies),
            &pierw_s(&[s(if wolne { "" } else { "tylko w dzień wolny" }), s(if self.godzina <= 12.0 { "" } else { "trzeba wyjechać rano" }),
                self.w_czas(if self.samochod.is_some() { 3.0 } else { 5.0 })]));
        // ---------------- URZĘDY
        l.a("Urzędy", "Przychodnia rejonowa – wizyta u lekarza", "1–3 h", f(Gra::a_lekarz),
            &pierw_s(&[if wd != 5 { self.w_urzad(8, 18, true) } else { self.w_urzad(8, 13, true) }, self.w_czas(1.0)]));
        l.a("Urzędy", "PKO – wpłata na książeczkę oszczędnościową", "0,5 h", f(Gra::a_pko_wplata), &self.w_urzad(8, 18, false));
        l.a("Urzędy", "PKO – wypłata z książeczki", "0,5 h", f(Gra::a_pko_wyplata), &self.w_urzad(8, 18, false));
        let n = format!("PKO – książeczka mieszkaniowa{}", if self.ksiazeczka { " (wpłać wkład)" } else { " (załóż)" });
        l.a("Urzędy", &n, "0,5 h", f(Gra::a_ksiazeczka),
            &pierw_s(&[s(if self.mieszkanie == "rodzice" { "" } else { "masz już mieszkanie" }), self.w_urzad(8, 18, false)]));
        l.a("Urzędy", "Spółdzielnia mieszkaniowa – „koperta” dla prezesa", "1 h", f(Gra::a_koperta),
            &pierw_s(&[s(if self.mieszk_termin.unwrap_or(0) != 0 { "" } else { "najpierw musisz być w kolejce" }), self.w_urzad(8, 15, false)]));
        l.a("Urzędy", "Wkład dewizowy na mieszkanie ($ 2 500)", "0,5 h", f(Gra::a_wklad_dewizowy),
            &pierw_s(&[s(if self.ksiazeczka && self.mieszkanie == "rodzice" { "" } else { "potrzebna książeczka mieszkaniowa" }),
                s(if self.dolary >= 2500.0 { "" } else { "brak $ 2 500" }), self.w_urzad(8, 15, false)]));
        l.a("Urzędy", "Biuro Paszportowe KW MO – wniosek o paszport", "1,5 h", f(Gra::a_paszport),
            &pierw_s(&[s(if self.paszport_wniosek.is_some() { "wniosek w toku" } else { "" }), s(if self.paszport.is_some() { "paszport już czeka" } else { "" }),
                self.w_urzad(8, 15, false)]));
        l.a("Urzędy", "Polmozbyt – przedpłata na samochód", "1 h", f(Gra::a_przedplata),
            &pierw_s(&[s(if self.przedplata.is_some() { "masz już przedpłatę" } else { "" }), self.w_urzad(8, 16, false)]));
        l.a("Urzędy", "Polmozbyt – kup samochód na talon", "1 h", f(Gra::a_talon),
            &pierw_s(&[s(if self.talon_do != 0 { "" } else { "nie masz talonu" }), s(if self.samochod.is_some() { "masz już auto" } else { "" }), self.w_urzad(8, 16, false)]));
        l.a("Urzędy", "Pewex – samochód za dolary", "1 h", f(Gra::a_auto_pewex),
            &pierw_s(&[s(if self.samochod.is_some() { "masz już auto" } else { "" }), self.w_urzad(10, 18, true)]));
        l.a("Urzędy", "Giełda samochodowa (używane – drożej niż nowe!)", "3 h", f(Gra::a_gielda),
            &pierw_s(&[s(if self.samochod.is_some() { "masz już auto" } else { "" }), s(if wd == 6 { "" } else { "tylko w niedzielę" }), self.w_godz(8, 14), self.w_czas(3.0)]));
        l.a("Urzędy", "Urząd Telekomunikacji – wniosek o telefon", "1 h", f(Gra::a_telefon),
            &pierw_s(&[s(if self.telefon { "już masz" } else { "" }), s(if self.telefon_termin.unwrap_or(0) != 0 { "wniosek złożony" } else { "" }), self.w_urzad(8, 15, false)]));
        l.a("Urzędy", "Biuro pośrednictwa pracy", "2 h", f(Gra::a_posrednictwo),
            &pierw_s(&[s(if !self.zatrudniony { "" } else { "masz pracę" }), self.w_urzad(8, 15, false)]));
        l.a("Urzędy", "Kolektura Totalizatora – kupon Dużego Lotka", &zl(20.0 * self.idx_cen()), f(Gra::a_lotek),
            &pierw_s(&[s(if wd < 6 { "" } else { "w niedzielę zamknięte" }), self.w_godz(8, 19)]));
        // ---------------- PRACA
        let rano = self.dzis_praca && self.godzina <= 15.0;
        if !self.zatrudniony {
            l.a("Praca", "Jesteś bez pracy – idź do biura pośrednictwa (Urzędy)", "", Rc::new(|_g: &mut Gra| Ok(())), "bezrobotny");
        } else {
            let cz = format!("zostało {} dni", self.urlop);
            l.a("Praca", "Weź dziś dzień urlopu", &cz, f(Gra::a_urlop),
                &pierw(&[if rano { "" } else { "tylko rano w dzień pracy" }, if self.urlop > 0 { "" } else { "brak urlopu" }]));
            let wj = self.zolnierz();
            l.a("Praca", if wj { "Nie stawiaj się dziś w jednostce (samowolka)" } else { "Nie idź dziś do pracy (nieobecność nieusprawiedliwiona)" }, "ryzykowne", f(Gra::a_wagary), if rano { "" } else { "tylko rano w dzień pracy" });
            let dz = |k: &str| self.akcje_dzis.iter().any(|x| x == k);
            l.a("Praca", if wj { "Dodatkowa służba (warta, dyżur w jednostce)" } else { "Nadgodziny po szychcie" }, "3 h", f(Gra::a_nadgodziny),
                &pierw(&[if self.dzis_praca { "" } else { "tylko w dzień pracy" }, if self.godzina <= 15.5 { "" } else { "tylko zaraz po zmianie" }, if dz("nadg") { "już dziś" } else { "" }]));
            l.a("Praca", if wj { "Fucha w warsztacie jednostki (auto oficera)" } else { "Fucha na zakładowej maszynie" }, "3 h", f(Gra::a_fucha_zaklad),
                &pierw(&[if self.dzis_praca { "" } else { "tylko w dzień pracy" }, if self.godzina <= 16.0 { "" } else { "za późno" }, if dz("fucha") { "już dziś" } else { "" }]));
            self.akcje_fuchy(&mut l);
            l.a("Praca", if wj { "Wynieś coś z jednostki (konserwy, paliwo)" } else { "Wynieś coś z zakładu („czyje? – państwowe!”)" }, "ryzyko", f(Gra::a_wynies),
                &pierw(&[if self.dzis_praca { "" } else { "tylko w dzień pracy" }, if dz("wynies") { "już dziś" } else { "" }]));
            if wj {
                let n = format!("Raport do dowódcy o awans (jesteś: {})", self.stopien_txt());
                l.a("Praca", &n, "0,5 h", f(Gra::a_raport_awans),
                    &pierw(&[if self.dzis_praca { "" } else { "tylko w dzień służby" }, if self.cd("podwyzka") { "" } else { "za wcześnie – dowódca pamięta" }]));
            } else {
                l.a("Praca", "Rozmowa z kierownikiem o podwyżce", "0,5 h", f(Gra::a_podwyzka),
                    &pierw(&[if self.dzis_praca { "" } else { "tylko w dzień pracy" }, if self.cd("podwyzka") { "" } else { "za wcześnie – kierownik pamięta" }]));
            }
            l.a("Praca", if wj { "Kwatermistrz jednostki – kwatera, wczasy, talon" } else { "Rada Zakładowa – wnioski socjalne" }, "1 h", f(Gra::a_rada),
                &pierw_s(&[s(if self.dzis_praca { "" } else { "tylko w dzień pracy" }), self.w_czas(1.0)]));
            if self.partia {
                l.a("Praca", "Oddaj legitymację PZPR", "1 h", f(Gra::a_wystap), if self.dzis_praca { "" } else { "tylko w dzień pracy" });
            } else {
                l.a("Praca", "Zapisz się do PZPR", "1 h", f(Gra::a_partia), if self.dzis_praca { "" } else { "tylko w dzień pracy" });
            }
            let okno_s = (D(1980, 9, 17) <= self.dzien && self.dzien < D(1981, 12, 13)) || self.dzien >= D(1989, 4, 17);
            l.a("Praca", "Zapisz się do NSZZ „Solidarność”", "1 h", Rc::new(|g: &mut Gra| { g.zapisz_solidarnosc(); Ok(()) }),
                &pierw(&[if wj { "żołnierzom zawodowym nie wolno" } else { "" }, if self.solidarnosc { "już jesteś" } else { "" }, if okno_s { "" } else { "związek nie działa legalnie" }]));
            let podz = D(1982, 10, 8) <= self.dzien && self.dzien < D(1989, 4, 17);
            l.a("Praca", "Składka na podziemną „Solidarność”", "0,5 h", f(Gra::a_podziemie),
                &pierw(&[if podz { "" } else { "tylko w czasach podziemia" }, if self.opozycja >= 10.0 { "" } else { "nie masz kontaktów" },
                    if !self.cd("podziemie") { "już w tym miesiącu" } else { "" }]));
            if wj {
                l.a("Praca", "Raport o przeniesienie do rezerwy (odejście z wojska)", "1 h", f(Gra::a_do_rezerwy),
                    &pierw_s(&[s(if self.dzis_praca { "" } else { "tylko w dzień służby" }), self.w_czas(1.0)]));
            }
        }
        self.akcje_mo(&mut l);
        self.akcje2(&mut l);
        self.akcje_wojsko(&mut l);
        self.akcje_podroze(&mut l);
        self.akcje_zadan(&mut l);
        l.l
    }

    // ------------------------------------------------ zakupy
    pub fn a_bar(&mut self) -> R {
        let k = Gra::zaokr(14.0 * self.idx_cen());
        if self.gotowka < k { self.log("Nie stać Cię nawet na pierogi.", "zly"); return Ok(()); }
        self.uplyw(1.0); self.gotowka_zmien(-k); self.zjedzone_dzis += 0.6;
        let dan = if self.data().dzien_tyg() == 0 { s("pierogi ruskie i kompot (poniedziałek – dzień bezmięsny)") } else {
            self.los.wybierz_kopie(&sv(&["pomidorowa z ryżem i kotlet mielony", "pyzy z okrasą", "naleśniki z serem", "żurek i ziemniaki z kefirem", "leniwe z bułką tartą"]))
        };
        self.nastroj += 2.0;
        let t = format!("Bar mleczny: {} za {}. Łyżki przykręcone… a nie, tylko przywiązane do stołu.", dan, zl(k));
        self.log(&t, "info");
        Ok(())
    }

    pub fn a_restauracja(&mut self) -> R {
        let k = Gra::zaokr(90.0 * self.idx_cen());
        if self.gotowka < k { self.log("Szatniarz mierzy Cię wzrokiem – nie stać Cię.", "zly"); return Ok(()); }
        self.uplyw(2.0); self.gotowka_zmien(-k); self.zjedzone_dzis += 0.8; self.nastroj += 5.0;
        if self.data().dzien_tyg() == 0 {
            self.log("Kelner: „Schabowego nie ma, poniedziałek. Jest ryba po grecku.” Zjadasz rybę.", "info");
        } else {
            let t = format!("Schabowy z kapustą i ziemniakami, do tego setka i ogórek. Rachunek: {}.", zl(k));
            self.log(&t, "dobry");
        }
        Ok(())
    }

    pub fn a_stacz(&mut self) -> R {
        let k = Gra::zaokr(60.0 * self.idx_cen());
        if self.gotowka < k { self.log("Nie masz czym zapłacić.", "zly"); return Ok(()); }
        self.gotowka_zmien(-k); self.stacz = true;
        self.log("Pan Zdzisio, emeryt z parteru, za drobną opłatą będzie stał za Ciebie w następnej kolejce.", "info");
        Ok(())
    }

    pub fn a_apel(&mut self) -> R {
        self.uplyw(0.5); self.apel_dzis = true;
        self.log("Stawiasz się na apelu. Członek komitetu kolejkowego odhacza Twój numer ołówkiem kopiowym.", "info");
        Ok(())
    }

    pub fn a_wies(&mut self) -> R {
        let h = if self.samochod.is_some() { 3.0 } else { 5.0 };
        self.uplyw(h);
        let mut kg = self.los.randint(3, 7);
        let (_, c) = self.cena("mieso", Some("bazar"));
        let c = Gra::zaokr(c * 0.8);
        if self.dzien >= D(1981, 4, 1) && self.los.random() < 0.12 {
            self.nastroj -= 6.0;
            self.log("Kontrola drogowa MO: „nielegalny ubój”! Mięso skonfiskowane, ledwie unikasz mandatu.", "zly");
            return Ok(());
        }
        if self.gotowka < c * kg as f64 { kg = (self.gotowka / c).floor() as i64; }
        if kg <= 0 { self.log("Gospodarz ma świeżynę, ale nie masz pieniędzy.", "zly"); return Ok(()); }
        self.gotowka_zmien(-c * kg as f64); self.dodaj("mieso", kg as f64); self.nastroj += 4.0;
        let t = format!("U gospodarza na wsi było świniobicie: kupujesz {} kg mięsa po {}/kg, bez kartek. Wracasz {} z torbą na kolanach.",
            kg, zl(c), if self.samochod.is_some() { "autem" } else { "zatłoczonym PKS-em" });
        self.log(&t, "dobry");
        Ok(())
    }

    // ------------------------------------------------ urzędy
    pub fn a_lekarz(&mut self) -> R {
        let q = self.los.uniform(1.0, 3.0);
        if !self.ma_czas(q) { self.log("Rejestratorka: „Numerków na dziś już nie ma”.", "zly"); return Ok(()); }
        self.uplyw(q); self.stat_dodaj("kolejki_h", q);
        if self.zdrowie < 55.0 {
            let dni = self.los.randint(3, 7);
            self.l4_do = self.dzien + dni;
            self.zdrowie += 12.0;
            let t = format!("Po {} h w poczekalni lekarz bada Cię i wypisuje L4 na {} dni oraz receptę. „Leżeć, pić herbatę z malinami”.", h_txt(q), dni);
            self.log(&t, "dobry");
            return Ok(());
        }
        let k = Gra::zaokr(500.0 * self.idx_cen());
        let o1 = format!("Wsuwam kopertę ({}) i proszę o L4 na 3 dni", zl(k));
        let i = self.wybor("Gabinet lekarski", "„Zdrowy jak ryba, obywatelu” – mówi lekarz, nie podnosząc głowy znad kartoteki. Co robisz?",
            &[s("Dziękuję i wychodzę"), o1])?;
        if i == 1 {
            if self.gotowka < k { self.log("Nie masz tyle przy sobie.", "zly"); return Ok(()); }
            self.gotowka_zmien(-k);
            self.l4_do = self.dzien + 3;
            self.log("Koperta znika w szufladzie. „No, coś mi się te migdałki nie podobają…” – L4 na 3 dni.", "info");
        } else {
            self.zdrowie += 2.0;
        }
        Ok(())
    }

    pub fn a_pko_wplata(&mut self) -> R {
        let t = format!("Ile wpłacić na książeczkę? (gotówka: {})", zl(self.gotowka));
        let x = self.liczba("PKO", &t, 1.0, py_int(self.gotowka) as f64)?;
        let x = match x { Some(v) if v != 0 => v as f64, _ => return Ok(()) };
        self.uplyw(0.5); self.gotowka_zmien(-x); self.pko += x;
        let t = format!("Wpłacasz {}. Kasjerka wpisuje kwotę do książeczki i przybija pieczątkę.", zl(x));
        self.log(&t, "info");
        Ok(())
    }

    pub fn a_pko_wyplata(&mut self) -> R {
        let t = format!("Ile wypłacić? (na książeczce: {})", zl(self.pko));
        let x = self.liczba("PKO", &t, 1.0, py_int(self.pko) as f64)?;
        let x = match x { Some(v) if v != 0 => v as f64, _ => return Ok(()) };
        self.uplyw(0.5); self.pko -= x; self.gotowka_zmien(x);
        let t = format!("Wypłacasz {} z książeczki PKO.", zl(x));
        self.log(&t, "info");
        Ok(())
    }

    pub fn a_ksiazeczka(&mut self) -> R {
        self.uplyw(0.5);
        if !self.ksiazeczka {
            self.ksiazeczka = true;
            self.wklad_wym = Gra::zaokr(30000.0 * self.idx_cen());
            let t = format!("Zakładasz książeczkę mieszkaniową PKO. Wymagany wkład: {}. Gdy go zbierzesz, trafisz do kolejki po mieszkanie spółdzielcze.", zl(self.wklad_wym));
            self.log(&t, "info");
            return Ok(());
        }
        let t = format!("Wkład: {} z {}. Ile wpłacasz? (gotówka {})", zl(self.wklad), zl(self.wklad_wym), zl(self.gotowka));
        let x = self.liczba("Książeczka mieszkaniowa", &t, 1.0, py_int(self.gotowka) as f64)?;
        let x = match x { Some(v) if v != 0 => v as f64, _ => return Ok(()) };
        self.gotowka_zmien(-x); self.wklad += x;
        let t = format!("Wpłacasz {} na wkład mieszkaniowy.", zl(x));
        self.log(&t, "info");
        if self.wklad >= self.wklad_wym && self.mieszk_termin.unwrap_or(0) == 0 {
            let lata = self.los.uniform(5.0, 9.0) - (if self.malzonek { 1.5 } else { 0.0 }) - self.dzieci as f64 - (if self.partia { 1.0 } else { 0.0 });
            let mt = self.dzien + py_int(0.8f64.max(lata) * 365.0);
            self.mieszk_termin = Some(mt);
            let t = format!("Wkład zebrany! Jesteś w kolejce spółdzielni. Przewidywany przydział: około {} roku.", Data::z_ord(mt).y);
            self.log(&t, "dobry");
        }
        Ok(())
    }

    pub fn a_koperta(&mut self) -> R {
        let k = Gra::zaokr(20000.0 * self.idx_cen());
        let t = format!("Prezes spółdzielni „jest bardzo zajęty”. Sekretarka sugeruje, że „sprawę można przyspieszyć”. Koperta: {}.", zl(k));
        let i = self.wybor("Spółdzielnia mieszkaniowa", &t, &sv(&["Daję kopertę", "Rezygnuję"]))?;
        if i != 0 { return Ok(()); }
        if self.gotowka < k { self.log("Nie masz tyle gotówki.", "zly"); return Ok(()); }
        self.uplyw(1.0); self.gotowka_zmien(-k);
        let r = self.los.random();
        if r < 0.65 {
            let dni = self.los.randint(300, 700);
            self.przyspiesz_mieszkanie(dni);
            let t = format!("Prezes chowa kopertę: „Zobaczymy, co się da zrobić”. Twój numer przesuwa się do przodu (o ok. {} mies.).", dni / 30);
            self.log(&t, "dobry");
        } else if r < 0.9 {
            self.log("Koperta znika, a w kolejce nic się nie zmienia. Reklamacji nie ma gdzie złożyć.", "zly");
        } else {
            self.sb += 8.0; self.nastroj -= 8.0;
            self.log("Afera łapówkowa w spółdzielni! Prokurator przesłuchuje Cię jako świadka – pieniądze przepadły.", "zly");
        }
        Ok(())
    }

    pub fn a_wklad_dewizowy(&mut self) -> R {
        self.uplyw(0.5); self.dolary -= 2500.0;
        let nowy = self.dzien + self.los.randint(180, 400);
        let mt = match self.mieszk_termin { Some(x) if x != 0 => x.min(nowy), _ => nowy };
        self.mieszk_termin = Some(mt);
        let dm = Data::z_ord(mt);
        let t = format!("Wpłacasz wkład dewizowy. Za dolary kolejka nagle staje się bardzo krótka – mieszkanie do ok. {} {}.", MIESIACE_M[(dm.m - 1) as usize], dm.y);
        self.log(&t, "dobry");
        Ok(())
    }

    pub fn a_paszport(&mut self) -> R {
        if self.stan_wojenny() { self.log("Biuro Paszportowe w stanie wojennym nie przyjmuje wniosków.", "zly"); return Ok(()); }
        let i = self.wybor("Biuro Paszportowe", "Formularz w trzech egzemplarzach, zdjęcia, opinia z zakładu pracy. Dokąd chcesz jechać?",
            &sv(&["Kraje socjalistyczne (Bułgaria, NRD, Węgry) – wkładka paszportowa", "Kraje kapitalistyczne (RFN, Austria, Turcja)", "Rezygnuję"]))?;
        if i == 2 { return Ok(()); }
        if i == 1 && self.data().y < 1988 && self.ile("zaproszenie") < 1.0 {
            self.log("Na Zachód potrzebne zaproszenie od kogoś z zagranicy (można „załatwić” na bazarze).", "zly");
            return Ok(());
        }
        self.uplyw(1.5);
        let typ = if i == 0 { "soc" } else { "kap" };
        let termin = self.dzien + self.los.randint(14, 45);
        self.paszport_wniosek = Some(Wniosek { typ: s(typ), termin });
        self.log("Wniosek złożony. „Decyzję otrzyma obywatel pocztą”.", "info");
        Ok(())
    }

    /// ceny: (model, kwota, czy_usd)
    fn wybierz_model(&mut self, tytul: &str, ceny: &[(String, f64, bool)]) -> R<Option<(String, f64, bool)>> {
        let mut opcje: Vec<String> = ceny.iter().map(|(m, c, u)| format!("{} – {}", m, if *u { usd(*c) } else { zl(*c) })).collect();
        opcje.push(s("Rezygnuję"));
        let i = self.wybor(tytul, "Który model?", &opcje)?;
        if i < 0 || i as usize >= ceny.len() { return Ok(None); }
        Ok(Some(ceny[i as usize].clone()))
    }

    fn modele(&self) -> Vec<String> {
        let y = self.data().y;
        d().SAMOCHODY.iter().filter(|(_, x)| x.od.unwrap_or(0) <= y && y <= x.do_.unwrap_or(9999)).map(|(m, _)| m.clone()).collect()
    }

    pub fn zaplac_zl(&mut self, k: f64) -> bool {
        if self.gotowka + self.pko < k { return false; }
        let z = self.gotowka.min(k);
        self.gotowka_zmien(-z);
        self.pko -= k - z;
        true
    }

    pub fn a_przedplata(&mut self) -> R {
        let ceny: Vec<(String, f64, bool)> = self.modele().into_iter().map(|m| { let c = Gra::zaokr(d().SAMOCHODY[m.as_str()].c * self.idx_cen()); (m, c, false) }).collect();
        let (m, c, _) = match self.wybierz_model("Polmozbyt – przedpłata", &ceny)? { Some(x) => x, None => return Ok(()) };
        if !self.zaplac_zl(c) {
            let t = format!("Przedpłata to cała kwota z góry – {}. Nie masz tyle (gotówka + PKO).", zl(c));
            self.log(&t, "zly");
            return Ok(());
        }
        self.uplyw(1.0);
        let (lo, hi) = d().SAMOCHODY[m.as_str()].czek;
        let termin = self.dzien + py_int(self.los.uniform(lo as f64, hi as f64) * 365.0);
        self.przedplata = Some(Przedplata { model: m.clone(), termin });
        let t = format!("Wpłacasz {} przedpłaty na {}. Odbiór „w miarę możliwości produkcyjnych” – szacunkowo {} r.", zl(c), m, Data::z_ord(termin).y);
        self.log(&t, "info");
        Ok(())
    }

    pub fn a_talon(&mut self) -> R {
        let ceny: Vec<(String, f64, bool)> = self.modele().into_iter().map(|m| { let c = Gra::zaokr(d().SAMOCHODY[m.as_str()].c * self.idx_cen()); (m, c, false) }).collect();
        let (m, c, _) = match self.wybierz_model("Zakup na talon", &ceny)? { Some(x) => x, None => return Ok(()) };
        if !self.zaplac_zl(c) { self.log("Nie masz tyle pieniędzy.", "zly"); return Ok(()); }
        self.uplyw(1.0); self.samochod = Some(m.clone()); self.talon_do = 0; self.nastroj += 25.0;
        let t = format!("Z talonem w ręku odbierasz nowiutki samochód: {}!", m);
        self.log(&t, "dobry");
        Ok(())
    }

    pub fn a_auto_pewex(&mut self) -> R {
        let ceny: Vec<(String, f64, bool)> = self.modele().into_iter().filter(|m| d().SAMOCHODY[m.as_str()].usd != 0.0)
            .map(|m| { let c = d().SAMOCHODY[m.as_str()].usd; (m, c, true) }).collect();
        let (m, c, _) = match self.wybierz_model("Pewex – samochody za dewizy", &ceny)? { Some(x) => x, None => return Ok(()) };
        if self.dolary < c { self.log("Za mało dolarów.", "zly"); return Ok(()); }
        self.uplyw(1.0); self.dolary -= c; self.samochod = Some(m.clone()); self.nastroj += 25.0;
        let t = format!("Płacisz dolarami i od ręki odjeżdżasz: {}. Bez kolejki, bez talonu – tak działa „zielona waluta”.", m);
        self.log(&t, "dobry");
        Ok(())
    }

    pub fn a_gielda(&mut self) -> R {
        self.uplyw(3.0);
        let mn = |m: &str| match m { "Fiat 126p" => 1.7, "Fiat 125p" => 1.3, "Polonez" => 1.5, "Syrena 105" => 0.7, _ => 0.8 };
        let mod_ = self.modele();
        let modele = self.los.sample(&mod_, 2.min(mod_.len()));
        let mut ceny = vec![];
        for m in modele {
            let c = Gra::zaokr(d().SAMOCHODY[m.as_str()].c * self.idx_cen() * mn(&m) * self.los.uniform(0.85, 1.15));
            ceny.push((m, c, false));
        }
        let (m, c, _) = match self.wybierz_model("Giełda samochodowa", &ceny)? {
            Some(x) => x,
            None => { self.log("Chodzisz między autami, kopiesz w opony i wracasz do domu.", "info"); return Ok(()); }
        };
        if !self.zaplac_zl(c) { self.log("Handlarz w skórzanej kurtce śmieje się – „przyjdź, jak uzbierasz”.", "zly"); return Ok(()); }
        self.samochod = Some(m.clone()); self.nastroj += 18.0;
        let t = format!("Kupujesz używany {} za {} – drożej niż nowy w salonie, ale za to dziś!", m, zl(c));
        self.log(&t, "dobry");
        Ok(())
    }

    pub fn a_telefon(&mut self) -> R {
        let k = Gra::zaokr(2000.0 * self.idx_cen());
        if self.gotowka < k { let t = format!("Opłata za wniosek: {}. Nie masz tyle.", zl(k)); self.log(&t, "zly"); return Ok(()); }
        self.uplyw(1.0); self.gotowka_zmien(-k);
        let lata = self.los.uniform(6.0, 14.0) - (if self.partia { 3.0 } else { 0.0 }) - self.znajomosci / 25.0;
        let tt = self.dzien + py_int(1f64.max(lata) * 365.0);
        self.telefon_termin = Some(tt);
        let t = format!("Wniosek o telefon przyjęty. „Linia będzie, jak rozbudujemy centralę” – czyli może około {} r.", Data::z_ord(tt).y);
        self.log(&t, "info");
        Ok(())
    }

    pub fn a_posrednictwo(&mut self) -> R {
        self.uplyw(2.0);
        let wszystkie = vec![("Zakład Usług Komunalnych", "konserwator", 0.85), ("Państwowe Gospodarstwo Rolne", "mechanik maszyn rolniczych", 0.8),
            ("Spółdzielnia Pracy „Metalowiec”", "tokarz", 0.9), ("Miejskie Przedsiębiorstwo Komunikacyjne", "kierowca autobusu", 0.95),
            ("Przedsiębiorstwo Budownictwa Mieszkaniowego", "monter wielkiej płyty", 1.0)];
        let oferty = self.los.sample(&wszystkie, 3);
        let bazowa = if !self.gornik { d().MIASTA[self.miasto.as_str()].pensja } else { 4500.0 };
        let opcje: Vec<String> = oferty.iter().map(|(z, st, w)| format!("{} – {} ({})", z, st, zl(bazowa * w * self.idx_plac()))).collect();
        let i = self.wybor("Biuro pośrednictwa pracy", "W PRL nie ma bezrobocia – urzędniczka od ręki ma kilka ofert:", &opcje)?;
        let (z, st, w) = oferty[(i.max(0) as usize).min(oferty.len() - 1)];
        self.zaklad = s(z); self.stanowisko = s(st); self.pensja_baza = bazowa * w;
        self.gornik = false; self.wyjdz_ze_sluzby();
        self.zatrudniony = true; self.bezrobotny_od = None; self.reputacja = 50.0;
        let t = format!("Od jutra pracujesz: {}, {}.", z, st);
        self.log(&t, "dobry");
        Ok(())
    }

    pub fn a_lotek(&mut self) -> R {
        let k = Gra::zaokr(20.0 * self.idx_cen());
        if self.gotowka < k { self.log("Nie masz drobnych.", "zly"); return Ok(()); }
        self.gotowka_zmien(-k); self.kupony += 1; self.uplyw(0.2);
        let mut liczby: Vec<usize> = self.los.sample_idx(49, 6).into_iter().map(|x| x + 1).collect();
        liczby.sort();
        let t = format!("Skreślasz na kuponie: {}. Losowanie w niedzielę.", liczby.iter().map(|x| x.to_string()).collect::<Vec<_>>().join(", "));
        self.log(&t, "info");
        Ok(())
    }

    // ------------------------------------------------ praca
    pub fn a_urlop(&mut self) -> R {
        self.urlop -= 1;
        self.dzis_praca = false;
        self.godzina = 8.0;
        self.zjedzone_dzis = (self.zjedzone_dzis - 0.4).max(0.0);
        let t = format!("Bierzesz dzień urlopu. Cały dzień przed Tobą – urzędy otwarte! (zostało {} dni)", self.urlop);
        self.log(&t, "info");
        Ok(())
    }

    pub fn a_wagary(&mut self) -> R {
        self.dni_przepr -= 1;
        self.dzis_praca = false;
        self.godzina = 8.0;
        self.reputacja -= 10.0;
        let dz = self.dzien;
        self.nieobecnosci.retain(|o| dz - o < 90);
        self.nieobecnosci.push(dz);
        if self.zolnierz() {
            self.reputacja -= 5.0;
            if self.nieobecnosci.len() >= 2 {
                self.nieobecnosci = vec![];
                self.info("Samowolne oddalenie się", "Drugi raz w kwartale nie stawiasz się w jednostce. Żandarmeria Wojskowa przyjeżdża pod blok, dowódca kieruje sprawę do prokuratora wojskowego.")?;
                self.wydal_z_wojska("Samowolne oddalenie się z jednostki.");
            } else {
                self.log("Nie stawiasz się w jednostce. Dyżurny wpisuje „samowolne oddalenie” – drugi raz i koniec z mundurem.", "zly");
            }
            return Ok(());
        }
        if self.nieobecnosci.len() >= 3 {
            self.zatrudniony = false; self.bezrobotny_od = Some(self.dzien);
            self.nieobecnosci = vec![];
            self.nastroj -= 15.0;
            self.info("Zwolnienie dyscyplinarne", "Kadrowa wręcza Ci wypowiedzenie dyscyplinarne z art. 52 – trzecia nieobecność nieusprawiedliwiona w ciągu kwartału. W świadectwie pracy wpis „rozwiązanie z winy pracownika”.")?;
            self.log("Zwolniono Cię dyscyplinarnie!", "zly");
        } else {
            self.log("Zostajesz w domu. W zakładzie wpiszą „nn” – nieobecność nieusprawiedliwiona.", "zly");
        }
        Ok(())
    }

    pub fn a_nadgodziny(&mut self) -> R {
        self.akcje_dzis.push(s("nadg"));
        let k = self.pensja_teraz() / 168.0 * 3.0 * 1.5;
        self.uplyw(3.0); self.gotowka_zmien(py_round_n(k, 2));
        self.reputacja += 1.0; self.zdrowie -= 1.5; self.nastroj -= 2.0;
        let t = if self.zolnierz() { format!("Trzy godziny dodatkowej służby – warta przy magazynie, potem dyżur w sztabie. Dostajesz {}.", zl(k)) }
            else { format!("Trzy godziny nadliczbowe – plan trzeba wykonać. Dostajesz {}.", zl(k)) };
        self.log(&t, "info");
        Ok(())
    }

    pub fn a_fucha_zaklad(&mut self) -> R {
        self.akcje_dzis.push(s("fucha"));
        self.uplyw(3.0);
        if self.los.random() < 0.06 {
            self.reputacja -= 15.0; self.nastroj -= 5.0;
            self.log("Mistrz przyłapuje Cię, jak toczysz na zakładowej tokarce części do prywatnej Syrenki. Nagana i obcięta premia.", "zly");
            return Ok(());
        }
        let k = Gra::zaokr(self.los.uniform(250.0, 700.0) * self.idx_plac());
        self.gotowka_zmien(k); self.znajomosci += 1.0;
        let t = if self.zolnierz() { format!("Fucha w warsztacie jednostki: wymieniasz sprzęgło w prywatnym Fiacie majora i spawasz bramę sąsiadowi. {} w kieszeni.", zl(k)) }
            else { format!("Fucha po godzinach: dorabiasz klucz, toczysz wałek, spawasz bramę sąsiadowi. {} w kieszeni.", zl(k)) };
        self.log(&t, "dobry");
        Ok(())
    }

    pub fn a_wynies(&mut self) -> R {
        self.akcje_dzis.push(s("wynies"));
        let p = if self.stan_wojenny() { 0.15 } else { 0.08 };
        if self.los.random() < p {
            self.reputacja -= 25.0; self.nastroj -= 10.0;
            if self.zolnierz() {
                if self.los.random() < 0.5 { self.wydal_z_wojska("Wartownik zatrzymuje Cię z kanistrem paliwa. Prokurator wojskowy, sąd – kradzież mienia wojskowego."); }
                else { self.log("Wartownik zatrzymuje Cię z kanistrem paliwa! Raport, nagana dowódcy i koniec z premią.", "zly"); }
                return Ok(());
            }
            if self.los.random() < 0.3 {
                self.zatrudniony = false; self.bezrobotny_od = Some(self.dzien);
                self.log("Portier na bramie każe otworzyć torbę… Kradzież mienia społecznego – zwolnienie dyscyplinarne!", "zly");
                return Ok(());
            }
            self.log("Portier na bramie każe otworzyć torbę! Protokół, nagana, koniec premii.", "zly");
            return Ok(());
        }
        if self.zolnierz() {
            self.dodaj("konserwa", 2.0); self.nastroj += 1.0;
            self.log("Dwie konserwy turystyczne z magazynu mundurowo-żywnościowego lądują w torbie. Kwatermistrz i tak „spisze na straty”.", "info");
            return Ok(());
        }
        self.dodaj("material", 1.0); self.nastroj += 1.0;
        self.log("Puszka farby i paczka śrub lądują w torbie. „Czyje to? Państwowe. Czyli niczyje. Czyli moje”.", "info");
        Ok(())
    }

    pub fn a_podwyzka(&mut self) -> R {
        self.ustaw_cd("podwyzka", 180);
        self.uplyw(0.5);
        let p = (self.reputacja - 45.0) / 60.0 + (if self.partia { 0.15 } else { 0.0 });
        if self.los.random() < p {
            let w = self.los.uniform(1.05, 1.12);
            self.pensja_baza *= w;
            self.nastroj += 6.0;
            let t = format!("Kierownik kiwa głową: „Zasłużyliście, towarzyszu”. Podwyżka o {:.0}%.", (w - 1.0) * 100.0);
            self.log(&t, "dobry");
        } else {
            self.reputacja -= 2.0; self.nastroj -= 3.0;
            self.log("„Fundusz płac jest wyczerpany. Wróćcie za pół roku.”", "zly");
        }
        Ok(())
    }

    pub fn a_rada(&mut self) -> R {
        let dd = self.data();
        let mut opcje: Vec<String> = vec![];
        let mut klucze: Vec<&str> = vec![];
        if 2 <= dd.m && dd.m <= 6 && self.wczasy_termin.unwrap_or(0) == 0 && self.cd("wczasy") { opcje.push(s("Skierowanie na wczasy FWP / zakładowe (lato)")); klucze.push("wczasy"); }
        if self.samochod.is_none() && self.cd("talon") { opcje.push(s("Talon na samochód")); klucze.push("talon"); }
        if self.mieszkanie == "rodzice" && self.cd("mieszk") { opcje.push(s("Przydział mieszkania zakładowego")); klucze.push("mieszk"); }
        if !self.dzialka && self.cd("dzialka") { opcje.push(s("Działka w Rodzinnych Ogrodach Działkowych")); klucze.push("dzialka"); }
        if self.cd("zapomoga") { opcje.push(s("Zapomoga z funduszu socjalnego")); klucze.push("zapomoga"); }
        let wj = self.zolnierz();
        if opcje.is_empty() { self.log(if wj { "Kwatermistrz: „W tym roku już składaliście wszystko, co się da”." } else { "Przewodniczący Rady Zakładowej: „W tym roku już składaliście wszystko, co się da”." }, "info"); return Ok(()); }
        let n = opcje.len();
        opcje.push(s("Wychodzę"));
        let i = if wj { self.wybor("Kwatermistrz jednostki", "Kwatermistrz przegląda segregator. Kadra zawodowa ma pierwszeństwo do kwater. W jakiej sprawie?", &opcje)? }
            else { self.wybor("Rada Zakładowa", "Przewodniczący Rady przegląda segregator. W jakiej sprawie?", &opcje)? };
        if i < 0 || i as usize >= n { return Ok(()); }
        let k = klucze[i as usize];
        self.uplyw(1.0);
        let bon = if self.partia { 0.15 } else { 0.0 };
        match k {
            "wczasy" => {
                self.ustaw_cd("wczasy", 300);
                if self.los.random() < 0.25 + self.reputacja / 150.0 + bon {
                    let m = *self.los.wybierz(&[7i64, 8]);
                    let dz = self.los.randint(1, 15);
                    let wt = D(dd.y, m, dz);
                    self.wczasy_termin = Some(wt);
                    let t = format!("Jest skierowanie! Turnus od {}.", krotka_data(wt));
                    self.log(&t, "dobry");
                    return Ok(());
                }
            }
            "talon" => {
                self.ustaw_cd("talon", 365);
                if self.los.random() < ((self.reputacja - 60.0) / 80.0).max(0.0) + bon + (if self.gornik { 0.1 } else { 0.0 }) {
                    self.talon_do = self.dzien + 90;
                    self.log("Dostajesz TALON na samochód! Ważny 90 dni – biegnij do Polmozbytu.", "dobry");
                    return Ok(());
                }
            }
            "mieszk" => {
                self.ustaw_cd("mieszk", 365);
                let mut p = (self.reputacja - 70.0).max(0.0) / 100.0 + (if self.malzonek { 0.15 } else { 0.0 }) + 0.1 * 1.min(self.dzieci) as f64 + bon;
                if !self.malzonek { p *= 0.2; }
                if wj { p += 0.15; }
                if self.los.random() < p {
                    let nowy = self.dzien + self.los.randint(60, 300);
                    let mt = match self.mieszk_termin { Some(x) if x != 0 => x.min(nowy), _ => nowy };
                    self.mieszk_termin = Some(mt);
                    let t = if wj { format!("Kwatermistrz przydziela Ci kwaterę wojskową! Klucze około {}.", krotka_data(mt)) }
                        else { format!("Rada przyznaje Ci mieszkanie zakładowe! Klucze około {}.", krotka_data(mt)) };
                    self.log(&t, "dobry");
                    return Ok(());
                }
            }
            "dzialka" => {
                self.ustaw_cd("dzialka", 365);
                if self.los.random() < 0.25 + self.reputacja / 300.0 {
                    self.dzialka = true;
                    self.log("Dostajesz działkę w ROD: 300 m², altanka z dykty, beczka na deszczówkę.", "dobry");
                    return Ok(());
                }
            }
            _ => {
                self.ustaw_cd("zapomoga", 180);
                let pr = if self.gotowka < 1000.0 * self.idx_cen() { 0.7 } else { 0.2 };
                if self.los.random() < pr {
                    let z = 1500.0 * self.idx_plac();
                    self.gotowka_zmien(z);
                    let t = format!("Zapomoga przyznana: {}.", zl(z));
                    self.log(&t, "dobry");
                    return Ok(());
                }
            }
        }
        self.log("„Rozpatrzono negatywnie. Są bardziej potrzebujący.”", "zly");
        Ok(())
    }

    pub fn a_partia(&mut self) -> R {
        if self.opozycja > 35.0 || (self.solidarnosc && self.dzien < D(1982, 1, 1)) {
            self.log("Sekretarz POP krzywo patrzy: „Wy, z waszą postawą? Nie sądzę”.", "zly");
            return Ok(());
        }
        self.uplyw(1.0);
        self.partia = true;
        self.reputacja += 8.0; self.znajomosci += 10.0;
        if self.opozycja > 10.0 { self.nastroj -= 6.0; }
        self.przyspiesz_mieszkanie(365);
        if self.zolnierz() { self.reputacja += 5.0; }
        self.log("Zostajesz członkiem PZPR. Czerwona legitymacja otwiera wiele drzwi… a koledzy przy piwie milkną.", "info");
        Ok(())
    }

    pub fn a_wystap(&mut self) -> R {
        self.uplyw(1.0);
        self.partia = false;
        let lagodnie = (D(1980, 9, 1) <= self.dzien && self.dzien < D(1982, 1, 1)) || self.data().y >= 1989;
        self.reputacja -= if lagodnie { 2.0 } else { 12.0 };
        self.nastroj += if self.opozycja > 15.0 { 4.0 } else { 0.0 };
        let t = format!("Kładziesz legitymację partyjną na biurku sekretarza.{}", if lagodnie { " Nie Ty jeden – w tym roku robią to setki tysięcy." } else { " Kierownik zapamięta." });
        self.log(&t, "info");
        Ok(())
    }

    pub fn zapisz_solidarnosc(&mut self) {
        self.solidarnosc = true;
        self.opozycja += 8.0; self.nastroj += 6.0;
        self.log("Wypisujesz deklarację członkowską NSZZ „Solidarność”. Na klapie znaczek z charakterystycznym logo.", "dobry");
    }

    pub fn a_podziemie(&mut self) -> R {
        self.ustaw_cd("podziemie", 30);
        let k = self.pensja_teraz() * 0.02;
        self.uplyw(0.5); self.gotowka_zmien(-k);
        self.opozycja += 3.0; self.sb += 3.0;
        if self.los.random() < 0.03 {
            let b = self.ile("bibula");
            self.zabierz("bibula", b); self.sb += 10.0; self.nastroj -= 5.0;
            self.log("Rewizja SB w mieszkaniu! Przewracają wszystko do góry nogami, zabierają bibułę.", "zly");
            if self.zolnierz() { self.wydal_z_wojska("Wojskowa Służba Wewnętrzna dowiaduje się o kontaktach z podziemiem."); }
            return Ok(());
        }
        let t = format!("Przekazujesz {} składki na podziemie. W zamian dostajesz cegiełkę podziemnego wydawnictwa.", zl(k));
        self.log(&t, "info");
        Ok(())
    }

    pub fn naglowek(&self) -> String {
        let mut l = Los::nowy(self.dzien as u64);
        l.wybierz_kopie(&d().NAGLOWKI[self.epoka().0])
    }
}

pub fn tow_n(t: &str) -> String { tow(t).n.clone() }
