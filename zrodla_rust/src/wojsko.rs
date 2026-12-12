//! Ścieżka żołnierza zawodowego: zamiast zakładu pracy – jednostka wojskowa (stopnie, awanse, stan wojenny).

use crate::dane::d;
use crate::gra::*;
use crate::narz::*;

/// Stopnie podoficerskie i chorążych – kolejne awanse.
pub const STOPNIE: [&str; 7] = ["kapral", "plutonowy", "sierżant", "starszy sierżant", "chorąży", "starszy chorąży", "chorąży sztabowy"];
/// Bez legitymacji PZPR wyżej się nie awansuje.
pub const STOPIEN_BEZ_PARTII: i64 = 2;

pub fn nr_jednostki(miasto: &str) -> u32 {
    1000 + miasto.bytes().fold(7u32, |a, b| a.wrapping_mul(31).wrapping_add(b as u32)) % 4000
}

impl Gra {
    /// Gracz jest teraz żołnierzem zawodowym (a nie np. zwolnionym ze służby).
    pub fn zolnierz(&self) -> bool { self.wojsko && self.zatrudniony }

    pub fn stopien_txt(&self) -> &'static str { STOPNIE[(self.stopien.max(0) as usize).min(STOPNIE.len() - 1)] }

    fn ustaw_stanowisko_wojsko(&mut self) {
        self.stanowisko = format!("{} – żołnierz zawodowy", self.stopien_txt());
    }

    /// Wybór na starcie gry: po zasadniczej służbie zostajesz w wojsku jako podoficer zawodowy.
    /// Nie zużywa generatora losowego (start gry ma być identyczny jak przy ścieżce cywilnej).
    pub fn wstap_do_wojska(&mut self) {
        let m = &d().MIASTA[self.miasto.as_str()];
        self.wojsko = true;
        self.stopien = 0;
        self.gornik = false;
        self.zaklad = format!("Jednostka Wojskowa {} (garnizon {})", nr_jednostki(&self.miasto), self.miasto);
        self.pensja_baza = py_round_n(m.pensja * 1.15, 2);
        self.ustaw_stanowisko_wojsko();
        self.reputacja = 55.0;
        self.znajomosci += 5.0;
        self.dziennik_nowe.retain(|(t, _)| !t.contains("Zaczynasz pracę"));
        let t = format!("{}. Witaj, {}! Po zasadniczej służbie podpisujesz kontrakt i zostajesz w wojsku: {}, {}. Mundur, wikt w kasynie i szansa na kwaterę – ale rozkaz to rozkaz. Na razie mieszkasz z rodzicami w M-3 na blokowisku.",
            data_txt(self.dzien), self.imie, self.zaklad, self.stanowisko);
        self.log(&t, "event");
    }

    /// Awans o jeden stopień (raport do dowódcy albo zdarzenie losowe). Zwraca false, gdy dalej się nie da.
    pub fn awans_wojsko(&mut self) -> bool {
        if self.stopien as usize + 1 >= STOPNIE.len() || (!self.partia && self.stopien >= STOPIEN_BEZ_PARTII) { return false; }
        self.stopien += 1;
        self.pensja_baza = py_round_n(self.pensja_baza * 1.1, 2);
        self.ustaw_stanowisko_wojsko();
        self.nastroj += 8.0; self.reputacja += 3.0;
        let t = format!("Rozkaz dzienny dowódcy jednostki: awans na stopień – {}! Nowe belki na pagony, uposażenie w górę o 10%.", self.stopien_txt());
        self.log(&t, "dobry");
        true
    }

    pub fn a_raport_awans(&mut self) -> R {
        self.ustaw_cd("podwyzka", 365);
        self.uplyw(0.5);
        if !self.partia && self.stopien >= STOPIEN_BEZ_PARTII {
            self.reputacja -= 1.0; self.nastroj -= 3.0;
            self.log("Zastępca dowódcy ds. politycznych kręci głową: „Bez legitymacji partyjnej, towarzyszu, dalej nie pójdziecie. Przemyślcie to”.", "zly");
            return Ok(());
        }
        let p = (self.reputacja - 45.0) / 60.0 + (if self.partia { 0.2 } else { -0.05 });
        if self.los.random() < p && self.awans_wojsko() { return Ok(()); }
        self.reputacja -= 2.0; self.nastroj -= 3.0;
        self.log("Dowódca odkłada raport: „Etatów brak. Wykażcie się na poligonie, to wrócimy do tematu”.", "zly");
        Ok(())
    }

    pub fn a_do_rezerwy(&mut self) -> R {
        let i = self.wybor("Raport o przeniesienie do rezerwy",
            "Chcesz zdjąć mundur? Kadrowiec jednostki ostrzega: stracisz uposażenie, a kwaterę trzeba będzie oddać. Pracy szukasz potem w biurze pośrednictwa.",
            &sv(&["Składam raport – wracam do cywila", "Jednak zostaję"]))?;
        if i != 0 { return Ok(()); }
        self.uplyw(1.0);
        self.wojsko = false;
        self.zatrudniony = false; self.bezrobotny_od = Some(self.dzien);
        self.nastroj += 3.0;
        self.log("Przechodzisz do rezerwy. Mundur do szafy – od jutra szukasz pracy w cywilu (biuro pośrednictwa w Urzędach).", "info");
        Ok(())
    }

    /// Wydalenie ze służby (sąd wojskowy, kradzież, samowolka).
    pub fn wydal_z_wojska(&mut self, powod: &str) {
        self.wojsko = false;
        self.zatrudniony = false; self.bezrobotny_od = Some(self.dzien);
        self.nastroj -= 15.0; self.reputacja -= 10.0;
        let t = format!("{} Zostajesz wydalony(a) z zawodowej służby wojskowej.", powod);
        self.log(&t, "zly");
    }

    /// 13 grudnia 1981 – żołnierz zawodowy dostaje rozkaz.
    pub fn stan_wojenny_zolnierz(&mut self, tekst: &str) -> R {
        let i = self.wybor("13 grudnia 1981 – ALARM W JEDNOSTCE", &format!("{}\n\nO 2 w nocy alarm bojowy w jednostce. Dostajesz broń i rozkaz: patrol na ulicach miasta, posterunek przy koksowniku, ochrona obiektów.", tekst),
            &sv(&["Wykonuję rozkazy", "Odmawiam udziału w akcji"]))?;
        if i == 0 {
            self.reputacja += 10.0;
            self.nastroj -= if self.opozycja > 15.0 { 15.0 } else { 5.0 };
            self.opozycja = (self.opozycja - 5.0).max(0.0);
            let dod = Gra::zaokr(2000.0 * self.idx_plac());
            self.gotowka_zmien(dod);
            let t = format!("Dwa tygodnie skoszarowania. Stoisz na mrozie przy koksowniku, ludzie mijają Cię w milczeniu albo przynoszą herbatę. Dodatek za „wykonywanie zadań specjalnych”: {}.", zl(dod));
            self.log(&t, "info");
            return self.przewin(14, "sluzba");
        }
        self.sb += 25.0; self.opozycja += 20.0;
        self.info("Sąd wojskowy", "Odmowa wykonania rozkazu w stanie wojennym. Areszt w jednostce, potem sąd wojskowy w trybie doraźnym: wyrok w zawieszeniu i wydalenie ze służby.")?;
        self.przewin(45, "wiezienie")?;
        self.wydal_z_wojska("Wracasz z aresztu wojskowego.");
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
}
