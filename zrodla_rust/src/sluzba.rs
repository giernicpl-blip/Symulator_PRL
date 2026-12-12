//! Wspólny model służby mundurowej: cywil / żołnierz zawodowy / funkcjonariusz MO oraz garnizony.
//!
//! KONTRAKT (wątek 0) – pozostałe wątki tego nie zmieniają, tylko z tego korzystają:
//! * stan wzajemnie wykluczający: `wojsko` (żołnierz) albo `milicja` (MO), nigdy oba; służba trwa tylko przy `zatrudniony`.
//! * `zolnierz()`, `funkcjonariusz()`, `sluzba()`, `cywil_w_pracy()` – jedyne poprawne pytania o zawód.
//! * `wyjdz_ze_sluzby()` zeruje obie flagi (używają go rezerwa, wydalenie, przejście między ścieżkami).
//! * miejsca zadań: `z_*` zakład (tylko cywil albo misja z `?: rozkaz_zaklad`), `g_*` garnizon (tylko żołnierz),
//!   `k_*` komenda MO (tylko funkcjonariusz). Pełna lista w `zadania::miejsce`.
//! * garnizony: `GARNIZONY` – po 3 na miasto, `Gra::garnizon` to indeks. Nazwy własne do doprecyzowania przez wątek A.

use crate::gra::*;
use serde_json::{json, Value};

/// (rodzaj wojsk, krótki opis, mnożnik uposażenia bazowego)
pub type Garnizon = (&'static str, &'static str, f64);

pub fn garnizony(miasto: &str) -> &'static [Garnizon] {
    match miasto {
        "Radom" => &[
            ("jednostka lotnicza", "Wojska lotnicze – lotnisko, hangary, obsługa naziemna.", 1.05),
            ("jednostka ogólnowojskowa", "Wojska lądowe – koszary, ćwiczenia, park maszyn.", 1.0),
            ("szkoła podoficerska", "Szkolenie podoficerów – kadra, poligon, dyscyplina.", 0.95),
        ],
        "Warszawa" => &[
            ("jednostka ogólnowojskowa", "Wojska lądowe w stolicy – warty, defilady, reprezentacja.", 1.05),
            ("jednostka łączności", "Wojska łączności – węzły, aparatura, tajność.", 1.1),
            ("jednostka sztabowa", "Obsługa sztabu – kancelarie, kierowcy, ochrona obiektów.", 1.15),
        ],
        "Gdańsk" => &[
            ("jednostka Marynarki Wojennej", "Marynarka Wojenna – port, okręty, wachty.", 1.1),
            ("jednostka ogólnowojskowa", "Wojska lądowe – koszary i ćwiczenia na Wybrzeżu.", 1.0),
            ("jednostka obrony wybrzeża", "Obrona wybrzeża – baterie, radiolokacja, patrole.", 1.05),
        ],
        "Katowice" => &[
            ("jednostka ogólnowojskowa", "Wojska lądowe na Górnym Śląsku – koszary, poligon.", 1.0),
            ("jednostka inżynieryjna", "Wojska inżynieryjne – saperzy, mosty, sprzęt ciężki.", 1.1),
            ("jednostka chemiczna", "Wojska chemiczne – obrona przed skażeniami, laboratoria.", 1.05),
        ],
        _ => &[("jednostka ogólnowojskowa", "Wojska lądowe – koszary.", 1.0)],
    }
}

pub fn garnizony_json(miasto: &str) -> Value {
    Value::Array(garnizony(miasto).iter().enumerate()
        .map(|(i, (rodzaj, opis, m))| json!({"id": i, "rodzaj": rodzaj, "opis": opis, "uposazenie": m})).collect())
}

impl Gra {
    /// Funkcjonariusz MO w służbie (`milicja` + `zatrudniony`); odpowiednik `zolnierz()` z wojsko.rs.
    pub fn funkcjonariusz(&self) -> bool { self.milicja && self.zatrudniony }
    /// Żołnierz albo funkcjonariusz MO.
    pub fn sluzba(&self) -> bool { self.zolnierz() || self.funkcjonariusz() }
    /// Zwykły pracownik zakładu (nie służba mundurowa).
    pub fn cywil_w_pracy(&self) -> bool { self.zatrudniony && !self.sluzba() }
    /// Zdjęcie munduru – bez ruszania `zatrudniony` (to robi wywołujący).
    pub fn wyjdz_ze_sluzby(&mut self) { self.wojsko = false; self.milicja = false; self.poz.lok.clear(); self.poz.przepustka = 0; }

    pub fn sluzba_txt(&self) -> &'static str {
        if self.zolnierz() { "wojsko" } else if self.funkcjonariusz() { "mo" } else { "cywil" }
    }
    pub fn garnizon_nazwa(&self) -> String {
        if !self.zolnierz() { return String::new(); }
        let l = garnizony(&self.miasto);
        l[(self.garnizon.max(0) as usize).min(l.len() - 1)].0.to_string()
    }
}

#[cfg(test)]
mod testy {
    use super::*;
    use crate::los::Los;

    fn gra() -> Gra { Gra::nowa("Jan Testowy", "M", "Radom", false, Los::nowy(3), Ui { bot: true, ..Default::default() }).unwrap() }

    #[test]
    fn rodzaje_sluzby_sie_wykluczaja() {
        let mut g = gra();
        assert!(g.cywil_w_pracy() && !g.sluzba() && g.sluzba_txt() == "cywil");
        g.wstap_do_wojska();
        assert!(g.zolnierz() && g.sluzba() && !g.cywil_w_pracy() && !g.funkcjonariusz());
        g.wyjdz_ze_sluzby();
        g.milicja = true;
        assert!(g.funkcjonariusz() && g.sluzba_txt() == "mo" && !g.zolnierz());
        g.zatrudniony = false;
        assert!(!g.sluzba());
    }

    #[test]
    fn kazde_miasto_ma_garnizony() {
        for m in ["Radom", "Warszawa", "Gdańsk", "Katowice"] { assert_eq!(garnizony(m).len(), 3, "{}", m); }
    }

    #[test]
    fn stary_zapis_wczytuje_sie() {
        let g = gra();
        let mut v = serde_json::to_value(&g).unwrap();
        for k in ["garnizon", "milicja", "stopien_mo"] { v.as_object_mut().unwrap().remove(k); }
        let g2: Gra = serde_json::from_value(v).unwrap();
        assert!(!g2.milicja && g2.garnizon == 0);
    }
}
