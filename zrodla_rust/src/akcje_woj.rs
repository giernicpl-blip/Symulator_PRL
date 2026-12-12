//! Akcje kariery wojskowej: polityka (zampolit, POP), kursy (oficerski, Akademia), zaciąg przez WKU.

use crate::akcje::*;
use crate::gra::*;
use crate::narz::*;
use crate::wojsko::*;

impl Gra {
    pub fn akcje_wojsko(&self, l: &mut Lista) {
        if self.zolnierz() {
            let sluz = if self.dzis_praca { "" } else { "tylko w dzień służby" };
            l.a("Praca", "Szkolenie polityczne u zastępcy dowódcy ds. politycznych", "1 h", f(Gra::a_szkolenie_pol),
                &pierw_s(&[s(sluz), s(if self.cd("szkpol") { "" } else { "niedawno byłeś na szkoleniu" }), self.w_czas(1.0)]));
            l.a("Praca", "Zebranie POP w jednostce – zabierz głos", "1 h", f(Gra::a_zebranie_pop),
                &pierw_s(&[s(sluz), s(if self.cd("zebpop") { "" } else { "zebranie było niedawno" }), self.w_czas(1.0)]));
            l.a("Praca", "Meldunek do zampolita o nastrojach w kompanii", "0,5 h", f(Gra::a_meldunek_zampolit),
                &pierw_s(&[s(sluz), s(if self.cd("meldunek") { "" } else { "niedawno składałeś meldunek" }), self.w_czas(0.5)]));
            if (2..STOPIEN_OFICER).contains(&self.stopien) {
                l.a("Praca", "Podanie na kurs oficerski (4 miesiące w szkole)", "4 mies.", f(Gra::a_kurs_oficerski),
                    &pierw_s(&[s(sluz), s(if self.partia { "" } else { "na kurs bierze się tylko członków PZPR" }), s(if self.cd("kurs_of") { "" } else { "komisja już Cię rozpatrzyła" })]));
            }
            if self.stopien >= 10 && !self.woj.akademia {
                l.a("Praca", "Skierowanie do Akademii Sztabu Generalnego (6 miesięcy)", "6 mies.", f(Gra::a_akademia),
                    &pierw_s(&[s(sluz), s(if self.woj.pol >= 40.0 { "" } else { "wymagana rekomendacja polityczna" }), s(if self.cd("akademia") { "" } else { "komisja już Cię rozpatrzyła" })]));
            }
        } else if !self.zatrudniony && !self.zolnierz() {
            l.a("Urzędy", "Wojskowa Komenda Uzupełnień – kontrakt zawodowy", "2 h", f(Gra::a_wku),
                &pierw_s(&[s(if self.woj.wydalony { "wydalonych ze służby WKU nie przyjmuje" } else { "" }), s(if self.cd("wku") { "" } else { "komisja już Cię oglądała" }), self.w_urzad(8, 15, false)]));
        }
    }

    pub fn a_szkolenie_pol(&mut self) -> R {
        self.ustaw_cd("szkpol", 14);
        self.uplyw(1.0);
        self.woj.pol = (self.woj.pol + 6.0 * self.nacisk_pol()).min(100.0);
        self.reputacja += 1.0; self.nastroj -= 1.0;
        let t = if self.partia { "Szkolenie polityczne: referat o roli partii w Siłach Zbrojnych i wnioski z ostatniego plenum KC. Zampolit notuje, kto kiwał głową." }
            else { "Szkolenie polityczne: referat o roli partii w Siłach Zbrojnych. Zampolit na koniec: „A legitymacji wciąż nie macie, towarzyszu? Warto przemyśleć”." };
        self.log(t, "info");
        Ok(())
    }

    pub fn a_zebranie_pop(&mut self) -> R {
        let i = self.wybor("Zebranie POP w jednostce", "Sekretarz otwiera dyskusję nad uchwałą o „wzmożeniu czujności ideologicznej”. Cisza. Wszyscy patrzą na Ciebie.",
            &sv(&["Popieram uchwałę i zgłaszam własny wniosek", "Siedzę cicho", "Pytam o warunki bytowe żołnierzy i braki w zaopatrzeniu"]))?;
        self.ustaw_cd("zebpop", 30);
        self.uplyw(1.0);
        match i {
            0 => {
                self.woj.pol = (self.woj.pol + 5.0 * self.nacisk_pol()).min(100.0);
                self.reputacja += 2.0; self.opozycja = (self.opozycja - 1.0).max(0.0); self.nastroj -= 1.0;
                self.log("Zbierasz oklaski. Sekretarz POP zapisuje Cię jako aktyw. Koledzy przy piwie mówią, że przesadziłeś.", "info");
            }
            1 => { self.log("Zebranie przechodzi przez głosowanie jednogłośnie. Jak zawsze.", "info"); }
            _ => {
                self.woj.pol = (self.woj.pol - 8.0).max(0.0);
                self.sb += 6.0; self.opozycja = (self.opozycja + 3.0).min(100.0); self.reputacja += 2.0;
                self.log("Zapada cisza. Sekretarz notuje: „postawa krytyczna”. Koledzy z kompanii dziękują Ci po cichu.", "zly");
            }
        }
        Ok(())
    }

    pub fn a_meldunek_zampolit(&mut self) -> R {
        let i = self.wybor("Meldunek do zampolita", "Zastępca dowódcy ds. politycznych oczekuje „sygnałów z dołu” o nastrojach w kompanii. Wiesz, kto słucha Wolnej Europy i kto żartuje z towarzysza pierwszego sekretarza.",
            &sv(&["Piszę meldunek", "Mówię, że w kompanii wszystko w porządku"]))?;
        self.ustaw_cd("meldunek", 60);
        self.uplyw(0.5);
        if i == 0 {
            self.woj.pol = (self.woj.pol + 8.0 * self.nacisk_pol()).min(100.0);
            self.znajomosci = (self.znajomosci - 3.0).max(0.0); self.nastroj -= 4.0;
            self.log("Zampolit chowa kartkę do teczki: „Dobra postawa, towarzyszu”. Za tydzień ktoś z kompanii będzie miał kłopoty. Nie patrzysz mu w oczy.", "zly");
        } else {
            self.reputacja += 1.0; self.nastroj += 1.0;
            self.log("Zampolit krzywi się: „Zawsze tak spokojnie? Dziwne”. Ale odpuszcza.", "info");
        }
        Ok(())
    }

    pub fn a_kurs_oficerski(&mut self) -> R {
        self.ustaw_cd("kurs_of", 180);
        if !self.partia || self.reputacja < 50.0 || self.woj.pol < 10.0 {
            self.uplyw(1.0);
            self.reputacja -= 1.0; self.nastroj -= 3.0;
            self.log("Komisja kwalifikacyjna odrzuca podanie: „Za mało aktywności politycznej i opinii w jednostce”. Spróbuj za pół roku.", "zly");
            return Ok(());
        }
        let i = self.wybor("Kurs oficerski", "Dowódca poparł Twoje podanie. Cztery miesiące w szkole oficerskiej: musztra, taktyka, marksizm-leninizm i egzaminy. Po nich pagony podporucznika.",
            &sv(&["Jadę na kurs", "Rezygnuję"]))?;
        if i != 0 { return Ok(()); }
        self.przewin(120, "szkola")?;
        if !self.zolnierz() { return Ok(()); }
        self.stopien = STOPIEN_OFICER;
        self.pensja_baza = py_round_n(self.pensja_baza * 1.15, 2);
        self.ustaw_stanowisko_wojsko();
        self.nastroj += 10.0; self.reputacja += 5.0;
        self.log("Promocja oficerska: szabla, przysięga i pagony podporucznika. Zostajesz oficerem zawodowym – kadra patrzy na Ciebie inaczej.", "dobry");
        Ok(())
    }

    pub fn a_akademia(&mut self) -> R {
        self.ustaw_cd("akademia", 180);
        if self.woj.pol < 40.0 {
            self.uplyw(1.0);
            self.log("Szef kadr odmawia: „Rekomendacja polityczna słaba. Poprawcie się, to wrócimy do sprawy”.", "zly");
            return Ok(());
        }
        let i = self.wybor("Akademia Sztabu Generalnego", "Sześć miesięcy w Warszawie: strategia, operacje, język rosyjski, wykłady o doktrynie Układu Warszawskiego. Bez tego pułkownikiem się nie zostaje.",
            &sv(&["Jadę do Akademii", "Rezygnuję"]))?;
        if i != 0 { return Ok(()); }
        self.przewin(180, "szkola")?;
        if !self.zolnierz() { return Ok(()); }
        self.woj.akademia = true;
        self.woj.pol = (self.woj.pol + 5.0).min(100.0);
        self.znajomosci += 8.0; self.nastroj += 6.0;
        self.log("Absolwent Akademii Sztabu Generalnego: dyplom, nowe znajomości w sztabach i droga do wyższych stopni otwarta.", "dobry");
        Ok(())
    }

    /// Zwolniony pracownik zgłasza się do WKU po kontrakt zawodowy.
    pub fn a_wku(&mut self) -> R {
        self.ustaw_cd("wku", 30);
        self.uplyw(2.0);
        let l = crate::sluzba::garnizony(&self.miasto);
        let opcje: Vec<String> = l.iter().map(|(r, o, m)| format!("{} – {} (uposażenie ×{:.2})", r, o, m)).collect();
        if self.zdrowie < 50.0 || self.sb >= 35.0 || self.opozycja >= 30.0 {
            self.nastroj -= 4.0;
            let t = if self.zdrowie < 50.0 { "Komisja lekarska: „Niezdolny do służby”. Zdrowie nie to." }
                else { "Oficer z WKU wertuje teczkę i milknie. Po pięciu minutach: „Jest opinia z WSW. Nie nadajecie się do służby zawodowej”." };
            self.log(t, "zly");
            return Ok(());
        }
        let p = 0.55 + self.znajomosci / 250.0 + (if self.partia { 0.15 } else { 0.0 }) + (self.reputacja - 50.0) / 400.0;
        if self.los.random() >= p {
            self.nastroj -= 3.0;
            self.log("Komisja uzupełnień: „Etatów brak. Zgłoście się za miesiąc”. Mundur ucieka Ci sprzed nosa.", "zly");
            return Ok(());
        }
        let i = self.wybor("Wojskowa Komenda Uzupełnień", "Oficer z WKU: „Jest miejsce w kontrakcie zawodowym. Do jakiej jednostki w mieście chcecie trafić?”", &opcje)?;
        self.wstap_do_wojska_z_cywila(i.max(0));
        Ok(())
    }
}
