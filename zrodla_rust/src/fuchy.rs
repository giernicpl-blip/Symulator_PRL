//! Kolega z wydziału i fuchy, które gracz zleca mu na zakładowej maszynie.
//!
//! Gracz namawia (albo zmusza) kolegę, żeby po godzinach wytoczył/zespawał coś dla prywatnego klienta.
//! Gracz traci tylko pół godziny, ale dzieli się zarobkiem; im lepsza relacja z kolegą, tym chętniej się zgodzi
//! i tym mniejsza szansa, że po wpadce u mistrza „sypnie” zleceniodawcę.

use crate::akcje::{pierw_s, Lista};
use crate::gra::*;
use crate::narz::*;
use serde::{Deserialize, Serialize};
use std::rc::Rc;

#[derive(Clone, Serialize, Deserialize, Debug, PartialEq)]
pub struct Kolega {
    pub imie: String,
    /// 0–100: jak bardzo kolega Ci ufa
    pub relacja: f64,
    /// ile fuch zrobił dla Ciebie
    pub fuchy: i64,
    /// ile razy wpadł przy Twoich fuchach
    pub wpadki: i64,
    /// do tego dnia obrażony – nie chce słyszeć o fuchach
    pub obrazony_do: i64,
}

impl Default for Kolega {
    fn default() -> Self { Kolega { imie: s("Zdzichu"), relacja: 40.0, fuchy: 0, wpadki: 0, obrazony_do: 0 } }
}

const IMIONA: [&str; 8] = ["Zdzichu", "Heniek", "Rysiek", "Mietek", "Józek", "Staszek", "Wiesiek", "Bogdan"];

/// Imię kolegi zależne od imienia gracza – bez użycia generatora losowego (zgodność przebiegu gry).
pub fn imie_kolegi(imie_gracza: &str) -> String {
    let h = imie_gracza.bytes().fold(7u32, |a, b| a.wrapping_mul(31).wrapping_add(b as u32));
    s(IMIONA[(h % IMIONA.len() as u32) as usize])
}

/// Rodzaje fuch: (nazwa, opis wykonania, zarobek od–do w zł z 1976, szansa wpadki, kradzież materiału)
pub const ZLECENIA: [(&str, &str, f64, f64, f64, bool); 3] = [
    ("Części do Syrenki szwagra (wałek, tuleje)", "toczy tuleje i wałek do Syrenki", 300.0, 600.0, 0.05, false),
    ("Brama i kraty dla prywaciarza z ogródków", "spawa bramę i kraty", 700.0, 1400.0, 0.10, false),
    ("Seria zawiasów dla rzemieślnika z Polonii – z zakładowej blachy", "tłoczy dwieście zawiasów z zakładowej blachy", 1800.0, 3500.0, 0.18, true),
];

const ALKOHOL: [&str; 4] = ["wodka", "wyborowa", "bimber", "p_whisky"];
const PAPIEROSY: [&str; 3] = ["popularne", "sporty", "marlboro"];

impl Gra {
    fn kol_dzis(&self, k: &str) -> bool { self.akcje_dzis.iter().any(|x| x == k) }

    pub fn akcje_fuchy(&self, l: &mut Lista) {
        if crate::zgodnosc() || !self.zatrudniony || self.zolnierz() { return; }
        let k = &self.kolega;
        let n = format!("Pogadaj z kolegą {} przy maszynie", k.imie);
        l.a("Praca", &n, "0,5 h", Rc::new(|g: &mut Gra| g.a_kolega_pogadaj()),
            &pierw_s(&[s(if self.dzis_praca { "" } else { "tylko w dzień pracy" }), s(if self.kol_dzis("kol_gadka") { "już dziś" } else { "" }),
                self.w_czas(0.5)]));
        let n = format!("Namów kolegę {} na fuchę na zakładowej maszynie", k.imie);
        let cz = format!("0,5 h • relacja {:.0}/100", k.relacja);
        l.a("Praca", &n, &cz, Rc::new(|g: &mut Gra| g.a_fucha_kolega()),
            &pierw_s(&[s(if self.dzis_praca { "" } else { "tylko w dzień pracy" }), s(if self.godzina <= 16.0 { "" } else { "za późno – kolega już poszedł" }),
                s(if self.dzien < k.obrazony_do { "kolega nie chce Cię znać" } else { "" }),
                s(if self.kol_dzis("kol_fucha") || !self.cd("kol_fucha") { "kolega musi odsapnąć" } else { "" })]));
    }

    pub fn kolega_napraw(&mut self) {
        let k = &mut self.kolega;
        if k.imie.is_empty() || k.imie.chars().count() > 20 { k.imie = imie_kolegi(&self.imie); }
        k.relacja = if k.relacja.is_finite() { ogr(k.relacja, 0.0, 100.0) } else { 40.0 };
        k.fuchy = k.fuchy.max(0);
        k.wpadki = k.wpadki.max(0);
    }

    fn kol_relacja(&mut self, x: f64) { self.kolega.relacja = ogr(self.kolega.relacja + x, 0.0, 100.0); }

    pub fn a_kolega_pogadaj(&mut self) -> R {
        let im = self.kolega.imie.clone();
        let fajki = PAPIEROSY.iter().find(|t| self.ile(t) >= 1.0).map(|t| s(t));
        let flaszka = ALKOHOL.iter().find(|t| self.ile(t) >= 1.0).map(|t| s(t));
        let t = format!("{} ociera ręce szmatą i zapala przy tokarce. „No i co tam, jak leci?”", im);
        let opcje = vec![
            s("Pogadać o meczu i o tym, co rzucili w mięsnym"),
            format!("Poczęstować paczką papierosów{}", if fajki.is_some() { "" } else { " (nie masz)" }),
            format!("Wsunąć mu flaszkę do szafki{}", if flaszka.is_some() { "" } else { " (nie masz)" }),
        ];
        let i = self.wybor(&format!("Kolega {}", im), &t, &opcje)?;
        self.akcje_dzis.push(s("kol_gadka"));
        self.uplyw(0.5);
        match (i, fajki, flaszka) {
            (1, Some(f), _) => {
                self.zabierz(&f, 1.0); self.kol_relacja(6.0);
                let t = format!("{} chowa paczkę do kieszeni kufajki: „Równy z Ciebie gość”.", im);
                self.log(&t, "dobry");
            }
            (2, _, Some(a)) => {
                self.zabierz(&a, 1.0); self.kol_relacja(12.0);
                let t = format!("{} zagląda do szafki i szczerzy zęby: „O, to rozumiem! Jakby co – wiesz, gdzie mnie szukać”.", im);
                self.log(&t, "dobry");
            }
            (1, None, _) | (2, _, None) => {
                self.kol_relacja(1.0);
                self.log("Klepiesz się po kieszeniach – nic nie masz. Kończy się na gadaniu.", "info");
            }
            _ => {
                self.kol_relacja(3.0); self.nastroj += 1.0;
                let t = format!("Pół godziny gadania z kolegą {} o Legii, o kolejkach i o kierowniku. Od razu raźniej.", im);
                self.log(&t, "info");
            }
        }
        Ok(())
    }

    pub fn a_fucha_kolega(&mut self) -> R {
        let im = self.kolega.imie.clone();
        let ip = self.idx_plac();
        let mut opcje: Vec<String> = ZLECENIA.iter().map(|z| format!("{} – ok. {}–{}", z.0, zl(Gra::zaokr(z.2 * ip)), zl(Gra::zaokr(z.3 * ip)))).collect();
        opcje.push(s("Jednak nic"));
        let t = format!("Masz klienta na fuchę, ale sam nie masz czasu stać przy maszynie. {} ma drugą zmianę i dostęp do tokarki i spawarki. Co mu zlecasz?", im);
        let z = self.wybor("Fucha przez kolegę", &t, &opcje)?;
        if z < 0 || z as usize >= ZLECENIA.len() { return Ok(()); }
        let (zn, zopis, lo, hi, ryz0, kradziez) = ZLECENIA[z as usize];

        let flaszka = ALKOHOL.iter().find(|t| self.ile(t) >= 1.0).map(|t| s(t));
        let moze_kazac = self.partia || self.reputacja >= 70.0;
        let opcje = vec![
            s("Po koleżeńsku – dzielimy się pół na pół"),
            s("Proponuję mu jedną trzecią"),
            format!("Flaszka na zachętę i 40% dla niego{}", if flaszka.is_some() { "" } else { " (nie masz flaszki)" }),
            format!("Każę mu – „bo kierownik się dowie, kto spóźnia się na zmianę”{}", if moze_kazac { "" } else { " (nie masz pozycji)" }),
            s("Jednak nic"),
        ];
        let rel = self.kolega.relacja;
        let t = format!("{} drapie się po głowie: „{}? A co ja z tego będę miał?” (relacja z kolegą: {:.0}/100)", im, zn, rel);
        let j = self.wybor("Jak go namawiasz?", &t, &opcje)?;
        let (dzial, mut zgoda, zmuszony) = match j {
            0 => (0.5, rel / 100.0 + 0.3, false),
            1 => (1.0 / 3.0, rel / 100.0 - 0.05, false),
            2 if flaszka.is_some() => (0.4, rel / 100.0 + 0.45, false),
            3 if moze_kazac => (0.2, 0.85, true),
            2 | 3 => { self.log("Nie masz czym go przekonać.", "info"); return Ok(()); }
            _ => return Ok(()),
        };
        if j == 2 { if let Some(a) = &flaszka { self.zabierz(a, 1.0); self.kol_relacja(5.0); } }
        if kradziez && !zmuszony { zgoda -= 0.15; }
        self.uplyw(0.5);
        self.akcje_dzis.push(s("kol_fucha"));
        if self.los.random() >= zgoda {
            self.ustaw_cd("kol_fucha", 1);
            self.kol_relacja(-3.0);
            let t = format!("{} kręci głową: „Nie ma mowy, mistrz ostatnio chodzi po hali jak pies gończy. Nie za takie pieniądze”.", im);
            self.log(&t, "zly");
            return Ok(());
        }
        self.ustaw_cd("kol_fucha", 2);
        if zmuszony { self.kol_relacja(-15.0); }
        // ryzyko wpadki: stan wojenny = komisarz wojskowy w zakładzie; dobre znajomości = mistrz przymyka oko
        let mut ryz = ryz0 * if self.stan_wojenny() { 1.8 } else { 1.0 } * (1.0 - self.znajomosci / 250.0);
        if self.kolega.fuchy >= 5 { ryz *= 0.85; } // wprawiony
        let k = Gra::zaokr(self.los.uniform(lo, hi) * ip);
        if self.los.random() < ryz {
            return self.kolega_wpadka(zn, kradziez, zmuszony, k);
        }
        let dla_mnie = Gra::zaokr(k * (1.0 - dzial));
        self.gotowka_zmien(dla_mnie);
        self.kolega.fuchy += 1;
        self.kol_relacja(if zmuszony { 0.0 } else if dzial >= 0.5 { 6.0 } else if dzial >= 0.4 { 4.0 } else { 1.0 });
        self.znajomosci += 1.0;
        self.stat_dodaj("fuchy_kolegi", 1.0);
        let t = format!("{} po zmianie {}. Klient płaci {}, Twoja działka: {}{}.", im, zopis, zl(k), zl(dla_mnie),
            if zmuszony { " – choć kolega patrzy na Ciebie wilkiem" } else { "" });
        self.log(&t, "dobry");
        Ok(())
    }

    fn kolega_wpadka(&mut self, zn: &str, kradziez: bool, zmuszony: bool, k: f64) -> R {
        let im = self.kolega.imie.clone();
        self.kolega.wpadki += 1;
        let p_sypnie = (0.85 - self.kolega.relacja / 100.0 + if zmuszony { 0.35 } else { 0.0 }).clamp(0.05, 0.95);
        let sypnie = self.los.random() < p_sypnie;
        if !sypnie {
            self.kol_relacja(-8.0);
            self.kolega.obrazony_do = self.dzien + 14;
            self.nastroj -= 3.0;
            let t = format!("Mistrz łapie kolegę {} przy maszynie („{}”). Nagana i obcięta premia – ale {} nie pisnął ani słowa, kto to zlecił. Teraz przez dwa tygodnie omija Cię szerokim łukiem.", im, zn, im);
            self.info("Wpadka przy fusze", &t)?;
            self.log(&t, "zly");
            return Ok(());
        }
        self.kol_relacja(-20.0);
        self.kolega.obrazony_do = self.dzien + 30;
        self.reputacja -= 12.0; self.nastroj -= 6.0;
        if kradziez {
            // zakładowa blacha = mienie społeczne: notatka dla MO i kolegium
            self.mo_notowany += 1;
            self.reputacja -= 8.0;
            let kara = Gra::zaokr(k.max(2000.0 * self.idx_cen()));
            let x = self.gotowka.min(kara);
            self.gotowka_zmien(-x);
            let zwolniony = self.los.random() < if self.stan_wojenny() { 0.4 } else { 0.2 };
            let t = format!("Mistrz przyłapuje kolegę {} przy tłoczeniu zawiasów z zakładowej blachy. {} od razu mówi, że to Twoje zlecenie. Kierownik wzywa Straż Przemysłową, sprawa trafia na MO – kradzież mienia społecznego. Kolegium: grzywna {}{}.",
                im, im, zl(kara), if zwolniony { ", a kadrowa wręcza Ci dyscyplinarkę" } else { ", do tego nagana z wpisem do akt" });
            self.info("Wpadka przy fusze", &t)?;
            self.log(&t, "zly");
            if zwolniony {
                self.zatrudniony = false; self.bezrobotny_od = Some(self.dzien);
                self.log("Zwolniono Cię dyscyplinarnie za kradzież mienia społecznego!", "zly");
            }
        } else {
            let t = format!("Mistrz przyłapuje kolegę {} przy „{}”. {} nie zamierza brać tego na siebie: „To jego zlecenie, panie mistrzu!”. Nagana dla was obu i koniec premii.", im, zn, im);
            self.info("Wpadka przy fusze", &t)?;
            self.log(&t, "zly");
        }
        Ok(())
    }
}

#[cfg(test)]
mod testy {
    use super::*;
    use crate::los::Los;

    fn gra(ziarno: u64) -> Gra {
        let mut g = Gra::nowa("Jan Testowy", "M", "Radom", false, Los::nowy(ziarno), Ui { bot: true, ..Default::default() }).unwrap();
        g.dzis_praca = true; g.godzina = 14.0;
        g
    }
    fn odp(g: &mut Gra, o: &[i64]) { g.ui = Ui { odp: o.iter().map(|x| Some(*x)).collect(), i: 0, bot: false }; }
    fn akcja(g: &Gra, frag: &str) -> crate::akcje::Akcja { g.akcje().into_iter().find(|a| a.nazwa.contains(frag)).expect(frag) }

    #[test]
    fn kolega_ma_imie_i_akcje() {
        let g = gra(1);
        assert!(IMIONA.contains(&g.kolega.imie.as_str()));
        assert!(akcja(&g, "Namów kolegę").ok);
        assert!(akcja(&g, "Pogadaj z kolegą").ok);
        let mut g2 = gra(1); g2.dzis_praca = false;
        assert!(!akcja(&g2, "Namów kolegę").ok, "tylko w dzień pracy");
    }

    #[test]
    fn fucha_po_kolezensku_zarabia_albo_odmawia() {
        let mut ok = 0;
        for z in 0..40 {
            let mut g = gra(z);
            g.kolega.relacja = 90.0; g.znajomosci = 100.0;
            let g0 = g.gotowka;
            odp(&mut g, &[0, 0, 0, 0]);
            g.a_fucha_kolega().unwrap();
            assert!((g.godzina - 14.5).abs() < 1e-9, "zlecenie zajmuje pół godziny");
            assert!(!akcja(&g, "Namów kolegę").ok, "raz dziennie");
            if g.gotowka > g0 { ok += 1; assert_eq!(g.kolega.fuchy, 1); }
        }
        assert!(ok >= 30, "przy dobrej relacji większość fuch się udaje ({ok}/40)");
    }

    #[test]
    fn rozkaz_psuje_relacje_i_wpadki_bywaja() {
        let mut wpadki = 0; let mut zwol = 0;
        for z in 0..300 {
            let mut g = gra(z);
            g.partia = true; g.kolega.relacja = 50.0; g.znajomosci = 0.0;
            g.dzien = D(1982, 3, 3); // stan wojenny – większe ryzyko
            odp(&mut g, &[2, 3, 0, 0]);
            g.a_fucha_kolega().unwrap();
            assert!(g.kolega.relacja <= 50.0);
            if g.kolega.wpadki > 0 { wpadki += 1; assert!(g.kolega.obrazony_do > g.dzien); }
            if !g.zatrudniony { zwol += 1; }
        }
        assert!(wpadki > 10, "wpadki zdarzają się ({wpadki})");
        assert!(zwol > 0, "kradzież blachy może skończyć się zwolnieniem");
    }

    #[test]
    fn pogadanka_z_flaszka_podnosi_relacje() {
        let mut g = gra(3);
        g.dodaj("wodka", 1.0);
        let w0 = g.ile("wodka");
        let r0 = g.kolega.relacja;
        odp(&mut g, &[2]);
        g.a_kolega_pogadaj().unwrap();
        assert_eq!(g.kolega.relacja, r0 + 12.0);
        assert_eq!(g.ile("wodka"), w0 - 1.0);
        assert!(!akcja(&g, "Pogadaj z kolegą").ok, "raz dziennie");
    }

    #[test]
    fn zapis_bez_kolegi_wczytuje_sie() {
        let g = gra(5);
        let mut v = serde_json::to_value(&g).unwrap();
        v.as_object_mut().unwrap().remove("kolega");
        let mut g2: Gra = serde_json::from_value(v).unwrap();
        g2.kolega_napraw();
        assert!(!g2.kolega.imie.is_empty());
    }
}
