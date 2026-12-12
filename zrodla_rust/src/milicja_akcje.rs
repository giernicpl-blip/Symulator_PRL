//! Lista spraw funkcjonariusza MO i drogi do mundura (układy, podanie). Logika w milicja_sluzba.rs.

use crate::akcje::*;
use crate::gra::*;
use crate::narz::*;
use std::rc::Rc;

impl Gra {
    pub fn akcje_mo(&self, l: &mut Lista) {
        if crate::zgodnosc() { return; }
        let dd = self.data();
        let dzien_sl = self.dzis_praca && self.godzina <= 18.0;
        let sl = if dzien_sl { "" } else { "tylko w dzień służby" };
        let dz = |k: &str| self.akcje_dzis.iter().any(|x| x == k);
        let flaszka = self.ile("wyborowa") >= 1.0 || self.ile("wodka") >= 1.0;
        let mundur = self.funkcjonariusz();

        // ---- budowanie układów i droga do mundurów: dla wszystkich, którzy jeszcze nie awansowali na szczyt
        if !self.mo_kar.czarna_lista {
            l.a("Układy", "Flaszka dla człowieka z Komendy MO (układy)", "1 h", f(Gra::a_mo_flaszka),
                &pierw_s(&[s(if flaszka { "" } else { "nie masz wódki" }), s(if self.cd("mo_flaszka") { "" } else { "był tu niedawno" }), self.w_czas(1.0)]));
            l.a("Układy", "Przysługa dla szwagra kapitana z Komendy (układy)", "3 h", f(Gra::a_mo_przyslugi),
                &pierw_s(&[s(if self.cd("mo_przyslugi") { "" } else { "był tu niedawno" }), self.w_czas(3.0)]));
            if self.partia {
                l.a("Układy", "List polecający z komitetu PZPR do Komendy (układy)", "1 h", f(Gra::a_mo_polecenie_pop),
                    &pierw_s(&[s(if self.cd("mo_polecenie") { "" } else { "już dostałeś polecenie" }), self.w_czas(1.0)]));
            }
        }
        if !mundur {
            let (p, powod) = self.mo_szansa_naboru();
            let n = if powod.is_empty() { format!("Komenda MO – podanie o przyjęcie do służby (szansa ok. {:.0}%)", p * 100.0) } else { s("Komenda MO – podanie o przyjęcie do służby") };
            l.a_gdzie("Układy", &n, "2 h", f(Gra::a_mo_podanie),
                &pierw_s(&[s(if self.cd("mo_podanie") { "" } else { "kadrowy pamięta – wróć później" }), powod,
                    self.w_urzad(8, 15, false)]), "");
            return;
        }

        // ---- funkcjonariusz w służbie
        let bez_dzis = |k: &str| if dz(k) { "już dziś" } else { "" };
        l.a_gdzie("Służba MO", "Patrol dzielnicy (mandaty, pijani, spekulanci)", "3 h", f(Gra::a_mo_patrol),
            &pierw_s(&[s(sl), s(bez_dzis("mo_patrol")), self.w_czas(3.0)]), "k_dyzurka");
        l.a_gdzie("Służba MO", "Mandat „bez kwitu” (ryzykowne)", "1 h", f(Gra::a_mo_mandat_bez_kwitu),
            &pierw_s(&[s(sl), s(bez_dzis("mo_lapowka")), self.w_czas(1.0)]), "k_dyzurka");
        let rap = self.mo_wymog_awansu();
        let n = format!("Raport o awans do naczelnika (jesteś: {})", self.stopien_mo_txt());
        l.a_gdzie("Służba MO", &n, "0,5 h", f(Gra::a_mo_raport_awans),
            &pierw_s(&[s(sl), if self.cd("mo_awans") { s("") } else { s("naczelnik pamięta poprzedni raport") }, rap]), "k_naczelnik");
        let szk = if self.mo_kar.oficer { "już po szkole" } else if self.stopien_mo < 2 { "najpierw sierżant" } else if !self.partia { "bez legitymacji PZPR nie przyjmą" } else if self.mo_kar.uklady < 35.0 { "potrzebne układy (35)" } else { "" };
        l.a_gdzie("Służba MO", "Szkoła Oficerska MO w Szczytnie (kurs 2 miesiące)", "60 dni", f(Gra::a_mo_szkola_oficerska),
            &pierw_s(&[s(sl), s(szk), if self.cd("mo_szkola") { s("") } else { s("już byłeś") }]), "k_kancelaria");
        l.a_gdzie("Służba MO", "Zebranie POP PZPR w komendzie (polityka)", "2 h", f(Gra::a_mo_zebranie_partyjne),
            &pierw_s(&[s(sl), s(if self.partia { "" } else { "tylko dla członków PZPR" }), s(if self.cd("mo_zebranie") { "" } else { "zebranie było niedawno" }), self.w_czas(2.0)]), "k_pop");
        l.a_gdzie("Służba MO", "Herbatka u oficera SB (donos – polityka)", "1 h", f(Gra::a_mo_donos),
            &pierw_s(&[s(sl), s(if self.cd("mo_donos") { "" } else { "oficer SB ma jeszcze świeże notatki" }), self.w_czas(1.0)]), "k_kancelaria");
        let k = zl(900.0 * self.idx_cen());
        let n = format!("Prezent dla komendanta ({})", k);
        l.a_gdzie("Służba MO", &n, "0,5 h", f(Gra::a_mo_prezent),
            &pierw_s(&[s(sl), s(if self.cd("mo_prezent") { "" } else { "imieniny dopiero były" }), self.w_czas(0.5)]), "k_naczelnik");
        l.a_gdzie("Służba MO", "Raport o zwolnienie ze służby w MO (odejście z mundura)", "1 h", f(Gra::a_mo_rezerwa),
            &pierw_s(&[s(sl), self.w_czas(1.0)]), "k_kancelaria");
        let _ = (dd, Rc::new(()));
    }
}
