//! Przebieg dnia: jedzenie, chemia, listy społeczne, nastrój, wypłata, sprawy w toku, przewijanie dni.

use crate::dane::{d, tow};
use crate::gra::*;
use crate::narz::*;

impl Gra {
    pub fn nastepny_dzien(&mut self) -> R {
        // nakładka z podróży: nocleg poza domem
        if let Some(m) = self.w_podrozy.clone() {
            let _ = m;
            if !self.nieobecny {
                if self.nocleg_rodzina {
                    self.log("Noc na polówce u rodziny. Śniadanie: chleb ze smalcem i herbata z cytryną.", "info");
                } else {
                    let k = Gra::zaokr(45.0 * self.idx_cen());
                    if self.gotowka >= k {
                        self.gotowka_zmien(-k);
                        let t = format!("Nocleg w hotelu robotniczym – pokój czteroosobowy, ręcznik jak papier ścierny ({}).", zl(k));
                        self.log(&t, "info");
                    } else {
                        self.zdrowie -= 3.0;
                        self.nastroj -= 5.0;
                        self.log("Nie stać Cię na hotel – noc na ławce w poczekalni dworca. SOK budzi co dwie godziny.", "zly");
                    }
                }
                self.nocleg_rodzina = false;
            }
        }
        if self.koniec.is_some() { return Ok(()); }
        self.koniec_dnia()?;
        if self.dzien >= koniec_gry() { self.koniec = Some(s("czas")); return Ok(()); }
        self.dzien += 1;
        self.nowy_dzien()
    }

    pub fn nowy_dzien(&mut self) -> R {
        let dd = self.data();
        if dd.d == 1 { self.nowy_miesiac(); } else { self.kartki_dzienne(); }
        if dd.m == 1 && dd.d == 1 { self.nowy_rok(); }
        if dd.d == 10 { self.wyplata(); }
        self.rozpocznij_dzien()?;
        self.sluzba_dzien()?;
        if dd.dzien_tyg() == 6 && self.kupony != 0 { self.losowanie_lotka(); }
        self.sprawy_w_toku()?;
        self.historyczne()?;
        if !self.nieobecny && self.koniec.is_none() && !self.zamkniety() {
            self.plotki();
            self.kalendarz()?;
            self.losowe()?;
        }
        if self.nieobecny_typ.as_deref() == Some("internowanie") && self.dzien >= D(1982, 12, 23) { self.przerwij = true; }
        self.ogranicz();
        self.sprawdz_koniec()
    }

    fn rozpocznij_dzien_baza(&mut self) {
        let dd = self.data();
        self.zjedzone_dzis = 0.0;
        self.apel_dzis = false;
        self.dostawa = Default::default();
        self.rzucili_papier = false;
        self.dt_rzucili = None;
        self.akcje_dzis = vec![];
        self.dzis_praca = false;
        let rob = dzien_roboczy(dd);
        if rob { self.dni_rob += 1; }
        if self.nieobecny {
            if rob && self.zatrudniony {
                match self.nieobecny_typ.as_deref() {
                    Some("wczasy") | Some("wycieczka") | Some("strajk") | Some("pielgrzymka") | Some("sluzba") => self.dni_przepr += 1,
                    Some("szpital") => self.dni_l4 += 1,
                    _ => {}
                }
            }
            self.godzina = KONIEC_DNIA;
            return;
        }
        if rob && self.zatrudniony {
            if self.dzien <= self.l4_do {
                self.dni_l4 += 1;
                self.godzina = 8.0;
                self.log("Jesteś na zwolnieniu lekarskim (L4) – dostaniesz 80% pensji.", "info");
            } else {
                self.dzis_praca = true;
                self.dni_przepr += 1;
                self.godzina = 15.0;
                self.reputacja += 0.15;
                self.zdrowie -= if self.gornik { 0.25 } else { 0.1 };
                self.nastroj -= 0.3;
                let koszt = Gra::zaokr(9.0 * self.idx_cen());
                if self.gotowka >= koszt { self.gotowka_zmien(-koszt); self.zjedzone_dzis += 0.4; }
            }
        } else {
            self.godzina = 8.0;
        }
    }

    pub fn rozpocznij_dzien(&mut self) -> R {
        self.rozpocznij_dzien_baza();
        if let Some(m) = self.w_podrozy.clone() {
            if self.dzis_praca {
                self.reputacja -= 0.15;
                self.zjedzone_dzis = (self.zjedzone_dzis - 0.4).max(0.0);
                let mw = d().MIEJSC_W[m.as_str()].clone();
                if self.urlop > 0 {
                    self.urlop -= 1;
                    self.dni_przepr -= 1;
                    self.dzis_praca = false;
                    self.godzina = 8.0;
                    let t = format!("Jesteś {}. Z budki na dworcu dzwonisz do kadr: urlop na żądanie (zostało {} dni).", mw, self.urlop);
                    self.log(&t, "info");
                } else {
                    let t = format!("Jesteś {}, a urlopu już nie masz. W zakładzie wpisują „nn”.", mw);
                    self.log(&t, "zly");
                    self.a_wagary()?;
                }
            }
        }
        Ok(())
    }

    pub fn nowy_miesiac(&mut self) {
        self.wydaj_kartki();
        self.pko = py_round_n(self.pko * 1.004, 2);
        if !self.kartki.is_empty() {
            let opis: Vec<String> = self.kartki.iter().filter(|(_, v)| **v != 0.0)
                .map(|(k, v)| { let kk = crate::dane::kartka(k); format!("{} {} {}", kk.n.to_lowercase(), py_g(*v), kk.j) }).collect();
            let t = format!("Nowe kartki na {}: {}.", MIESIACE_M[(self.data().m - 1) as usize], opis.join(", "));
            self.log(&t, "info");
        }
    }

    pub fn nowy_rok(&mut self) {
        let zostalo = self.urlop;
        self.urlop = 20 + zostalo.min(6);
        let t = format!("Szczęśliwego Nowego Roku {}! Nowy wymiar urlopu: {} dni.", self.data().y, self.urlop);
        self.log(&t, "event");
    }

    pub fn koniec_dnia(&mut self) -> R {
        if !self.zatrudniony && (self.wojsko || self.milicja) { self.wyjdz_ze_sluzby(); }   // stara flaga po zwolnieniu (bez wydalenia ze służby)
        if self.nieobecny {
            let zm = match self.nieobecny_typ.as_deref() {
                Some("internowanie") => (-0.6, -0.25), Some("wiezienie") => (-0.8, -0.3), Some("wczasy") => (2.0, 1.0),
                Some("saksy") => (0.2, -0.15), Some("szpital") => (0.0, 3.0), Some("wycieczka") => (2.5, 0.8),
                Some("strajk") => (1.0, -0.2), Some("pielgrzymka") => (2.0, -0.4), _ => (0.0, 0.0),
            };
            self.nastroj += zm.0;
            self.zdrowie += zm.1;
            self.ogranicz();
            return Ok(());
        }
        self.sluzba_koniec_dnia()?;
        self.jedzenie();
        self.chemia_uzywki();
        self.listy_spoleczne()?;
        self.dryf();
        self.ogranicz();
        Ok(())
    }

    pub fn potrzeba_jedzenia(&self) -> f64 {
        1.0 + (if self.malzonek { 0.9 } else { 0.0 }) + 0.6 * self.dzieci as f64
    }

    fn jedzenie(&mut self) {
        let dd = self.data();
        self.deputat_wojsko();
        let lodowka = self.trwale_ma("lodowka") || self.mieszkanie == "rodzice";
        let mut zepsute = 0.0;
        let klucze: Vec<String> = self.ekw.keys().cloned().collect();
        for tid in klucze {
            if !tow(&tid).psuje { continue; }
            if tid == "chleb" {
                if let Some(v) = self.ekw.get_mut(&tid) { *v *= 0.92; }
            } else if !lodowka && 5 <= dd.m && dd.m <= 9 {
                let v = self.ekw[&tid];
                let strata = v * 0.25;
                zepsute += strata;
                if let Some(e) = self.ekw.get_mut(&tid) { *e -= strata; }
            }
        }
        if zepsute > 0.3 { self.log("Bez lodówki w upale część jedzenia się psuje (mięso za oknem latem to zły pomysł).", "zly"); }
        let mut pokrycie = self.zjedzone_dzis + (if self.mieszkanie == "rodzice" { 0.45 } else { 0.0 }) + (if self.malzonek { 0.35 } else { 0.0 }) + self.wikt_jednostki();
        if self.malzonek && self.los.random() < 0.5 {
            let ile = self.los.uniform(0.5, 1.3);
            let koszt = Gra::zaokr(45.0 * ile * self.idx_cen());
            if self.gotowka >= koszt {
                self.gotowka_zmien(-koszt);
                pokrycie += ile;
                if self.los.random() < 0.15 {
                    let t = format!("{} wraca z zakupami po trzech kolejkach ({} z domowej kasy).", self.partner.clone().unwrap_or_default(), zl(koszt));
                    self.log(&t, "info");
                }
            }
        }
        if self.mieszkanie == "wlasne" && self.glod_dni >= 2 && self.los.random() < 0.5 {
            pokrycie += 0.7;
            self.log("Mama przyjeżdża z siatką słoików: bigos, gołąbki, kompot. „Dziecko, Ty nic nie jesz!”", "info");
        }
        let mut need = (self.potrzeba_jedzenia() - pokrycie).max(0.0);
        let mut miesne = false;
        let mut bonus = 0.0;
        for tid in &d().JEDZ_KOLEJNOSC {
            if need <= 0.001 { break; }
            if tid == "karp" && !(dd.m == 12 && dd.d >= 24) { continue; }
            let have = self.ile(tid);
            let t = tow(tid);
            let v = t.jedz.unwrap_or(0.0);
            if have <= 0.0 || v <= 0.0 { continue; }
            let units = have.min(need / v);
            self.zabierz(tid, units);
            need -= units * v;
            bonus += t.nastr.unwrap_or(0.0) * units * 0.4;
            if t.miesne || tid == "salceson" { miesne = true; }
        }
        if need > 0.05 {
            let frac = need / self.potrzeba_jedzenia();
            self.zdrowie -= 6.0 * frac;
            self.nastroj -= 8.0 * frac;
            self.glod_dni += 1;
            self.log(if frac < 0.5 { "W domu pusto – kolacja z suchego chleba i herbaty bez cukru. Burczy w brzuchu." } else { "Głodujesz! Spiżarnia pusta – trzeba stanąć w kolejce." }, "zly");
        } else {
            self.glod_dni = 0;
        }
        if miesne || (self.mieszkanie == "rodzice" && self.los.random() < 0.3) { self.dni_bez_miesa = 0; } else { self.dni_bez_miesa += 1; }
        if self.dni_bez_miesa > 10 {
            self.nastroj -= 1.0;
            if self.dni_bez_miesa % 7 == 0 {
                let t = format!("Od {} dni nie było schabowego. Śni Ci się mielony.", self.dni_bez_miesa);
                self.log(&t, "zly");
            }
        }
        self.nastroj += 4f64.min(bonus);
    }

    /// zużywa towary z grupy; zwraca (zaspokojona część, użyte id)
    fn zuzyj(&mut self, ids: &[String], osoby: f64, na_dzien: Option<f64>) -> (f64, Vec<String>) {
        let mut f = 1.0;
        let mut uzyte = vec![];
        for tid in ids {
            let have = self.ile(tid);
            if have <= 0.0 { continue; }
            let rate = match na_dzien { Some(x) if x != 0.0 => x, _ => osoby / tow(tid).zuz.unwrap_or(1.0) };
            let take = have.min(rate * f);
            self.zabierz(tid, take);
            uzyte.push(tid.clone());
            f -= take / rate;
            if f <= 0.001 { break; }
        }
        (1.0 - f.max(0.0), uzyte)
    }

    fn chemia_uzywki(&mut self) {
        let mut osoby = 1.0 + (if self.malzonek { 1.0 } else { 0.0 }) + 0.5 * self.dzieci as f64;
        let u_rodz = self.mieszkanie == "rodzice";
        if u_rodz { osoby *= 0.5; }
        for (g, ids) in &d().GRUPY_CHEM {
            let kara = match g.as_str() { "papier" => 2.0, _ => 1.0 };
            let (ok, _) = self.zuzyj(ids, osoby, None);
            let brak = 1.0 - ok;
            if brak > 0.3 {
                self.nastroj -= kara * brak * (if u_rodz { 0.5 } else { 1.0 });
                if g == "papier" && self.los.random() < 0.15 { self.log("Brak papieru toaletowego – w ruch idzie pocięta „Trybuna Ludu”.", "zly"); }
            }
        }
        let (ok, uz) = self.zuzyj(&sv(&["p_kawa", "kawa", "inka"]), 1.0, None);
        if uz.iter().any(|x| x == "p_kawa") { self.nastroj += 1.5; }
        else if uz.iter().any(|x| x == "kawa") { self.nastroj += 1.0; }
        else if ok > 0.0 { self.nastroj += 0.3; }
        let (ok, _) = self.zuzyj(&sv(&["herbata"]), 1.0, None);
        self.nastroj += 0.4 * ok;
        if self.palacz {
            let (ok, uz) = self.zuzyj(&d().TYTON.clone(), 1.0, Some(1.0));
            self.zdrowie -= 0.25 * ok;
            if uz.iter().any(|x| x == "marlboro") { self.nastroj += 1.0; }
            if ok < 0.7 {
                self.nastroj -= 5.0 * (1.0 - ok);
                if self.los.random() < 0.3 { self.log("Głód nikotynowy – „pożyczasz sztukę” od sąsiada z klatki.", "zly"); }
            }
        }
        if self.odwyk > 0 { self.odwyk -= 1; self.nastroj -= 2.0; }
        self.alkohol = (self.alkohol - 0.4).max(0.0);
        if self.alkohol > 60.0 { self.nastroj -= 1.0; self.zdrowie -= 0.3; }
    }

    fn listy_spoleczne(&mut self) -> R {
        if self.listy.is_empty() { return Ok(()); }
        if self.los.random() < 0.3 && !self.apel_dzis {
            let nazwy: Vec<String> = self.listy.keys().map(|t| tow(t).n.clone()).collect();
            self.listy = Default::default();
            self.nastroj -= 6.0;
            let t = format!("Wieczorem był apel komitetu kolejkowego, a Ciebie nie było – skreślono Cię z list: {}.", nazwy.join(", "));
            self.log(&t, "zly");
            return Ok(());
        }
        let klucze: Vec<String> = self.listy.keys().cloned().collect();
        for tid in klucze {
            let v = self.listy[&tid] - 1;
            self.listy.insert(tid.clone(), v);
            if v <= 0 {
                self.listy.shift_remove(&tid);
                self.oferta_z_listy(&tid)?;
            }
        }
        Ok(())
    }

    fn oferta_z_listy(&mut self, tid: &str) -> R {
        let (_, c) = self.cena(tid, Some("dt"));
        let t = tow(tid);
        let tekst = format!("Twoja kolej na liście! W Domu Towarowym czeka na Ciebie: {}.\nCena: {}. Masz przy sobie {} (na książeczce PKO {}).", t.n, zl(c), zl(self.gotowka), zl(self.pko));
        let i = self.wybor("Lista społeczna", &tekst, &sv(&["Biorę! (płacę gotówką, resztę z PKO)", "Rezygnuję – miejsce przechodzi na następnego"]))?;
        if i == 0 {
            if self.gotowka + self.pko < c { self.log("Nie masz tyle pieniędzy. Towar bierze następny z listy.", "zly"); return Ok(()); }
            let z_got = self.gotowka.min(c);
            self.gotowka_zmien(-z_got);
            self.pko -= c - z_got;
            if !self.trwale_ma(tid) { self.trwale.push(tid.to_string()); }
            self.nastroj += 15.0;
            let m = format!("Wynosisz z DT: {}! Sąsiedzi patrzą z zazdrością.", t.n);
            self.log(&m, "dobry");
        }
        Ok(())
    }

    fn dryf(&mut self) {
        let mut n = (50.0 - self.nastroj) * 0.03;
        if self.mieszkanie == "rodzice" { n -= if self.malzonek { 1.0 } else { 0.4 }; } else { n += 0.4; }
        let mut suma = 0.0;
        for t in &self.trwale { suma += tow(t).dz.unwrap_or(0.0); }
        n += suma * 0.15;
        if let Some(sam) = &self.samochod { n += d().SAMOCHODY[sam.as_str()].dz * 0.3; }
        n += (if self.malzonek { 0.3 } else { 0.0 }) + 0.2 * self.dzieci as f64 + (if self.telefon { 0.1 } else { 0.0 });
        if self.stan_wojenny() { n -= 0.5; } else if D(1981, 1, 1) <= self.dzien && self.dzien < D(1981, 12, 13) { n -= 0.2; }
        self.nastroj += n;
        if self.glod_dni == 0 { self.zdrowie += (80.0 - self.zdrowie) * 0.02; }
        self.sb -= 0.05;
        self.opozycja -= 0.02;
        self.znajomosci -= 0.03;
        if self.partner.is_some() && !self.malzonek {
            self.relacja -= 0.3;
            if self.relacja <= 0.0 {
                let t = format!("{} ma dość czekania na randkę. To koniec waszej znajomości.", self.partner.clone().unwrap_or_default());
                self.log(&t, "zly");
                self.partner = None;
                self.zareczyny = false;
                self.nastroj -= 10.0;
            }
        }
    }

    fn wyplata(&mut self) {
        let rob = 1.max(self.dni_rob) as f64;
        let wsp = 1f64.min((self.dni_przepr as f64 + 0.8 * self.dni_l4 as f64) / rob);
        let baza = self.pensja_teraz();
        let pensja = baza * wsp;
        let premia = baza * (self.reputacja - 50.0).max(0.0) / 200.0 * wsp;
        let mut linie: Vec<String> = vec![];
        let mut netto = pensja + premia;
        if pensja > 0.0 { linie.push(format!("{} {}", if self.sluzba() { "uposażenie" } else { "pensja" }, zl(pensja))); }
        if premia > 1.0 { linie.push(format!("premia {}", zl(premia))); }
        if self.data().m == 2 && pensja > 0.0 { let t13 = baza * 0.9; netto += t13; linie.push(format!("„trzynastka” {}", zl(t13))); }
        if self.gornik && self.data().m == 1 && pensja > 0.0 { linie.push(s("deputat węglowy (na zimę)")); }
        if self.partia && pensja > 0.0 { let x = netto * 0.015; netto -= x; linie.push(format!("składka partyjna −{}", zl(x))); }
        if self.solidarnosc && pensja > 0.0 { let x = netto * 0.01; netto -= x; linie.push(format!("składka „Solidarności” −{}", zl(x))); }
        if self.malzonek {
            let pm = 3600.0 * self.idx_plac() * self.los.uniform(0.95, 1.05);
            netto += pm;
            linie.push(format!("pensja współmałżonka {}", zl(pm)));
        }
        if self.dzieci != 0 { let zr = 300.0 * self.idx_plac() * self.dzieci as f64; netto += zr; linie.push(format!("zasiłek rodzinny {}", zl(zr))); }
        if self.mieszkanie == "rodzice" {
            let nd = ((pensja + premia) * 0.25).max(0.0);
            netto -= nd;
            if nd != 0.0 { linie.push(format!("oddajesz mamie „na dom” −{}", zl(nd))); }
        } else {
            let cz = 380.0 * self.idx_cen();
            netto -= cz;
            linie.push(format!("czynsz i opłaty −{}", zl(cz)));
        }
        if self.samochod.is_some() { let ks = 400.0 * self.idx_cen(); netto -= ks; linie.push(format!("benzyna i części −{}", zl(ks))); }
        if self.kredyt > 0.0 {
            let rata = self.kredyt.min((500.0 * self.idx_cen()).max(self.kredyt * 0.04));
            self.kredyt -= rata;
            netto -= rata;
            linie.push(format!("rata kredytu PKO −{}", zl(rata)));
        }
        self.gotowka_zmien(py_round_n(netto, 2));
        self.dni_przepr = 0; self.dni_l4 = 0; self.dni_rob = 0;
        if linie.is_empty() { self.log("Dziesiąty – dzień wypłaty, ale Ty nic nie dostajesz.", "zly"); return; }
        let t = format!("Dziesiąty – wypłata w okienku kasy! {}. Na rękę: {}.", linie.join("; "), zl(netto));
        self.log(&t, if netto > 0.0 { "dobry" } else { "zly" });
    }

    fn sprawy_w_toku(&mut self) -> R {
        let o = self.dzien;
        if let Some(mt) = self.mieszk_termin { if mt != 0 && o >= mt && self.mieszkanie == "rodzice" { self.przydzial_mieszkania()?; } }
        if let Some(pp) = self.przedplata.clone() {
            if o >= pp.termin {
                let model = pp.model;
                self.przedplata = None;
                if self.samochod.is_some() {
                    let t = format!("Przyszło awizo z Polmozbytu: {} do odbioru. Masz już auto – odsprzedajesz przydział z zyskiem.", model);
                    self.log(&t, "dobry");
                    let v = d().SAMOCHODY[model.as_str()].c * self.idx_cen() * 0.6;
                    self.gotowka_zmien(v);
                } else {
                    self.samochod = Some(model.clone());
                    self.nastroj += 30.0;
                    let t = format!("Po latach czekania przyszło awizo: Twój {} czeka na odbiór!\nPrzedpłata wpłacona dawno temu – dziś to prawdziwy skarb. Cała ulica przychodzi popatrzeć.", model);
                    self.info("Polmozbyt", &t)?;
                    let t = format!("Odbierasz z Polmozbytu wymarzony samochód: {}!", model);
                    self.log(&t, "dobry");
                }
            }
        }
        if let Some(tt) = self.telefon_termin {
            if tt != 0 && o >= tt {
                self.telefon = true; self.telefon_termin = None;
                self.nastroj += 8.0;
                self.log("Monter z Telekomunikacji podłącza Ci telefon! Pierwsza rozmowa: „Halo? Słychać?”", "dobry");
            }
        }
        if let Some(w) = &self.paszport_wniosek { if o >= w.termin { self.decyzja_paszportowa()?; } }
        if self.talon_do != 0 && o > self.talon_do { self.talon_do = 0; self.log("Talon na samochód stracił ważność.", "zly"); }
        if let Some(wt) = self.wczasy_termin {
            if wt != 0 && o >= wt && !self.nieobecny { self.wczasy_termin = None; self.wyjazd_na_wczasy()?; }
        }
        if self.malzonek && self.data().d == 1 && self.dzieci < 3 && self.los.random() < 0.04 {
            self.dzieci += 1;
            self.nastroj += 20.0;
            self.przyspiesz_mieszkanie(365);
            let pl = if self.los.idx(2) == 0 { "M" } else { "K" };
            let imie = self.los.wybierz_kopie(&d().IMIONA[pl]);
            let t = format!("Na świat przychodzi dziecko – {}! Becik, wózek „Polo” i pieluchy tetrowe do prania we Frani.", imie);
            self.log(&t, "event");
        }
        if !self.zatrudniony {
            if let Some(b) = self.bezrobotny_od {
                if b != 0 && self.data().y >= 1983 && o - b == 90 {
                    self.nastroj -= 5.0;
                    self.log("Wezwanie do urzędu: jako osoba „uchylająca się od pracy” trafiasz do rejestru. Idź do biura pośrednictwa pracy!", "zly");
                }
            }
        }
        Ok(())
    }

    pub fn przyspiesz_mieszkanie(&mut self, dni: i64) {
        if let Some(mt) = self.mieszk_termin {
            if mt != 0 && self.mieszkanie == "rodzice" { self.mieszk_termin = Some((self.dzien + 30).max(mt - dni)); }
        }
    }

    fn przydzial_mieszkania(&mut self) -> R {
        self.mieszk_termin = None;
        let doplata = Gra::zaokr(25000.0 * self.idx_cen());
        let txt = format!("Przydział ze spółdzielni! M-3 w bloku z wielkiej płyty: 4. piętro bez windy, ślepa kuchnia, łazienka z „koci łeb” glazurą. Dopłata do wkładu: {}.", zl(doplata));
        self.info("Klucze do własnego mieszkania!", &txt)?;
        let z_got = self.gotowka.min(doplata);
        self.gotowka_zmien(-z_got);
        let mut reszta = doplata - z_got;
        let z_pko = self.pko.min(reszta);
        self.pko -= z_pko;
        reszta -= z_pko;
        if reszta > 0.0 {
            self.kredyt += reszta;
            let t = format!("Brakującą kwotę ({}) pokrywa kredyt PKO dla młodych małżeństw.", zl(reszta));
            self.log(&t, "info");
        }
        self.mieszkanie = s("wlasne");
        self.nastroj += 25.0;
        self.log("Przeprowadzka! Własne cztery kąty – nareszcie bez rodziców za ścianą.", "dobry");
        Ok(())
    }

    fn decyzja_paszportowa(&mut self) -> R {
        let typ = self.paszport_wniosek.as_ref().map(|w| w.typ.clone()).unwrap_or_default();
        self.paszport_wniosek = None;
        if self.stan_wojenny() { self.log("Biuro Paszportowe: odmowa. W stanie wojennym wyjazdy są wstrzymane.", "zly"); return Ok(()); }
        let mut p;
        if typ == "soc" {
            p = 0.92 - self.sb / 200.0 - self.opozycja / 300.0;
        } else {
            p = 0.5 + (if self.partia { 0.2 } else { 0.0 }) - self.sb / 100.0 - self.opozycja / 150.0
                + (if self.data().y >= 1987 { 0.25 } else { 0.0 }) + (if self.tw { 0.3 } else { 0.0 });
            if !self.tw && self.los.random() < 0.35 {
                let i = self.wybor("Rozmowa w Biurze Paszportowym",
                    "Przy odbiorze decyzji uprzejmy pan w cywilu zaprasza Cię do pokoju obok.\n„Chcemy pomóc. Wyjedzie pan/pani, a po powrocie opowie nam, z kim się widywał(a)… Tylko podpis tutaj.”",
                    &sv(&["Podpisuję zobowiązanie do współpracy", "Odmawiam – nie będę donosić"]))?;
                if i == 0 {
                    self.tw = true;
                    self.nastroj -= 15.0;
                    p = 1.0;
                    self.log("Podpisujesz. Paszport dostajesz od ręki, ale coś w środku pęka.", "zly");
                } else {
                    p *= 0.5;
                    self.sb += 5.0;
                }
            }
        }
        if self.los.random() < p {
            self.paszport = Some(typ.clone());
            let kraje = if typ == "soc" { "do krajów demokracji ludowej" } else { "do krajów kapitalistycznych" };
            let t = format!("Decyzja pozytywna! Paszport {} do odebrania – po powrocie oddasz go do depozytu.", kraje);
            self.log(&t, "dobry");
        } else {
            self.nastroj -= 6.0;
            self.log("Biuro Paszportowe: „Odmowa wydania paszportu – ze względu na ważny interes społeczny”. Bez uzasadnienia.", "zly");
        }
        Ok(())
    }

    fn losowanie_lotka(&mut self) {
        let n = self.kupony;
        self.kupony = 0;
        let mut wyg = 0.0;
        let mut best = 0;
        for _ in 0..n {
            let r = self.los.random();
            if r < 1.0 / 13983816.0 { wyg += 5_000_000.0 * self.idx_cen(); best = best.max(6); }
            else if r < 1.0 / 54201.0 { wyg += 60000.0 * self.idx_cen(); best = best.max(5); }
            else if r < 1.0 / 1032.0 { wyg += 2500.0 * self.idx_cen(); best = best.max(4); }
            else if r < 1.0 / 57.0 { wyg += 80.0 * self.idx_cen(); best = best.max(3); }
        }
        if wyg != 0.0 {
            self.gotowka_zmien(py_round_n(wyg, 2));
            self.nastroj += 3.0 + best as f64 * 3.0;
            let t = format!("Losowanie Dużego Lotka: trafiasz „{}”! Wygrana: {}.", best, zl(wyg));
            self.log(&t, "dobry");
        } else {
            let t = format!("Losowanie Dużego Lotka – na {} kuponach ani jednej trójki.", n);
            self.log(&t, "info");
        }
    }

    pub fn sprawdz_koniec(&mut self) -> R {
        if self.koniec.is_some() { return Ok(()); }
        if self.zdrowie < 12.0 && !self.nieobecny && self.cd("szpital") {
            self.ustaw_cd("szpital", 365);
            self.info("Szpital", "Zasłabnięcie na ulicy – karetka zabiera Cię do szpitala wojewódzkiego. Sala na dwanaście łóżek, łóżko na korytarzu, kroplówka i kaszka manna. Lekarz kręci głową: „Skrajne wyczerpanie. Jeszcze raz i może się to źle skończyć”.")?;
            self.log("Trafiasz do szpitala na 10 dni (L4).", "zly");
            self.przewin(10, "szpital")?;
            return Ok(());
        }
        if self.zdrowie <= 0.0 { self.koniec = Some(s("smierc")); self.przerwij = true; }
        Ok(())
    }

    /// Pomija dni (wyjazd, internowanie, areszt). Po powrocie jest wieczór.
    pub fn przewin(&mut self, dni: i64, typ: &str) -> R {
        self.nieobecny = true; self.nieobecny_typ = Some(typ.to_string()); self.przerwij = false;
        for _ in 0..dni {
            if self.koniec.is_some() || self.przerwij { break; }
            self.koniec_dnia()?;
            if self.dzien >= koniec_gry() { self.koniec = Some(s("czas")); break; }
            self.dzien += 1;
            self.nowy_dzien()?;
        }
        self.nieobecny = false; self.nieobecny_typ = None; self.przerwij = false;
        self.dzis_praca = false;
        self.godzina = 18.0;
        Ok(())
    }
}
