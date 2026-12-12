//! Kalendarz roczny, Wigilia, plotki i zdarzenia losowe.

use crate::dane::{d, tow};
use crate::gra::*;
use crate::narz::*;

impl Gra {
    pub fn kalendarz(&mut self) -> R {
        let dd = self.data();
        let md = (dd.m, dd.d);
        let e = wielkanoc(dd.y);
        if md == (3, 8) {
            if self.plec == "K" {
                self.nastroj += 3.0;
                self.log("Dzień Kobiet: w zakładzie dostajesz goździka i parę rajstop. Kierownik całuje w rękę.", "dobry");
            } else {
                self.log("Dzień Kobiet: z kolegami kupujecie koleżankom goździki i rajstopy.", "info");
            }
        } else if md == (5, 1) && dd.y < 1989 && self.zatrudniony {
            if self.stan_wojenny() && dd.y == 1982 {
                self.log("1 Maja w stanie wojennym – oficjalny pochód skromny, podziemie organizuje kontrmanifestacje.", "info");
                return Ok(());
            }
            let i = self.wybor("Święto Pracy – pochód pierwszomajowy", "Zakład zbiera się pod bramą. Kierownik z listą obecności rozdaje transparenty: „Partia z narodem, naród z partią!”. Na trybunie honorowej sekretarze machają do tłumu.",
                &sv(&["Idę na pochód z zakładem (3 h)", "Zostaję w domu"]))?;
            if i == 0 {
                self.uplyw(3.0);
                self.reputacja += 4.0;
                self.nastroj -= if self.opozycja > 20.0 { 6.0 } else { 1.0 };
                self.log("Maszerujesz z transparentem. Potem kiełbaska z grilla i oranżada od zakładu.", "info");
            } else {
                self.reputacja -= if self.partia { 8.0 } else { 2.0 };
                self.log("Kierownik skrupulatnie odnotował Twoją nieobecność.", "zly");
            }
        } else if md == (7, 22) {
            self.log("22 Lipca – Narodowe Święto Odrodzenia Polski. Wolne, wieczorem fajerwerki i akademia w TV.", "info");
        } else if md == (11, 1) {
            self.nastroj += 1.0;
            self.log("Wszystkich Świętych – zapalasz znicze na grobach bliskich. Na cmentarzach tłumy.", "info");
        } else if md == (12, 4) && self.gornik && self.zatrudniony {
            let pr = self.pensja_teraz() * 0.3;
            self.gotowka_zmien(pr);
            self.nastroj += 5.0;
            let t = format!("Barbórka! Premia {}, a wieczorem karczma piwna w mundurach galowych.", zl(pr));
            self.log(&t, "dobry");
        } else if md == (12, 24) {
            self.wigilia();
        } else if md == (12, 31) {
            let i = self.wybor("Sylwester", "Jak witasz Nowy Rok?", &sv(&["Bal sylwestrowy w zakładowym klubie", "Sylwester przed telewizorem z kabaretem"]))?;
            let mut koniec = false;
            if i == 0 {
                let k = Gra::zaokr(1500.0 * self.idx_cen());
                if self.gotowka >= k {
                    self.gotowka_zmien(-k); self.nastroj += 10.0; self.zdrowie -= 2.0;
                    let t = format!("Bal za {}: orkiestra, sałatka jarzynowa, o północy szampan „Igristoje”.", zl(k));
                    self.log(&t, "dobry");
                    koniec = true;
                } else {
                    self.log("Nie stać Cię na bilety – zostaje telewizor.", "zly");
                }
            }
            if koniec { return Ok(()); }
            self.nastroj += 3.0;
        } else if dd == e.plus(-1) {
            if self.ile("jajka") >= 0.5 && (self.ile("kielbasa") > 0.0 || self.ile("szynka") > 0.0) {
                self.nastroj += 5.0;
                self.log("Wielka Sobota: święconka z jajkami i kiełbasą – jak należy.", "dobry");
            } else {
                self.nastroj += 1.0;
                self.log("Wielka Sobota: w koszyczku do święcenia tylko chleb i sól. Brakuje kiełbasy.", "info");
            }
        }
        if self.partia && dd.d == 15 && self.dzis_praca {
            let i = self.wybor("Zebranie POP", "Dziś zebranie Podstawowej Organizacji Partyjnej. Referat o „umacnianiu przewodniej roli partii”. Obecność obowiązkowa.",
                &sv(&["Idę (2 h)", "Wymiguję się"]))?;
            if i == 0 { self.uplyw(2.0); self.reputacja += 2.0; self.znajomosci += 1.0; } else { self.reputacja -= 4.0; }
        }
        Ok(())
    }

    fn wigilia(&mut self) {
        let mut pkt = 0;
        let mut opis: Vec<&str> = vec![];
        if self.ile("karp") >= 1.0 { self.zabierz("karp", 1.0); pkt += 1; opis.push("karp (wczoraj jeszcze pływał w wannie)"); }
        if self.ile("choinka") >= 1.0 { self.zabierz("choinka", 1.0); pkt += 1; opis.push("choinka"); }
        if self.ile("pomarancze") >= 0.5 { let x = 1f64.min(self.ile("pomarancze")); self.zabierz("pomarancze", x); pkt += 1; opis.push("pomarańcze"); }
        for x in ["p_czekolada", "ptasie", "czekolada"] {
            if self.ile(x) >= 1.0 { self.zabierz(x, 1.0); pkt += 1; opis.push("słodycze"); break; }
        }
        if self.mieszkanie == "rodzice" { pkt += 1; }
        self.nastroj += -8.0 + pkt as f64 * 6.0;
        if pkt >= 3 {
            let t = format!("Wigilia jak z obrazka: {}. Opłatek, kolędy, pasterka.", opis.join(", "));
            self.log(&t, "dobry");
        } else {
            let srodek = if !opis.is_empty() { format!(": {}", opis.join(", ")) } else { s(" – bez karpia i pomarańczy") };
            let t = format!("Skromna Wigilia{}. W tym roku nie udało się „zdobyć” wszystkiego.", srodek);
            self.log(&t, if pkt < 2 { "zly" } else { "info" });
        }
    }

    pub fn plotki(&mut self) {
        if self.los.random() < 0.15 {
            let sid = self.los.wybierz_kopie(&sv(&["spozywczy", "miesny", "monopolowy", "rybny"]));
            self.dostawa.insert(sid.clone(), true);
            let txt = match sid.as_str() {
                "spozywczy" => "w spożywczym ma być dostawa – podobno masło i kawa",
                "miesny" => "w mięsnym dziś „rzucą” mięso – ludzie już stoją",
                "monopolowy" => "do monopolowego przywieźli wódkę",
                _ => "do rybnego przyszła dostawa",
            };
            let t = format!("Sąsiadka z klatki szepcze: {}!", txt);
            self.log(&t, "plotka");
        }
        if self.los.random() < 0.07 {
            self.rzucili_papier = true;
            self.log("„Rzucili papier toaletowy!” – po osiedlu chodzą ludzie z rolkami nawleczonymi na sznurek.", "plotka");
        }
        if self.los.random() < 0.08 {
            let lista: Vec<String> = crate::dane::sklep("dt").towary.keys().filter(|t| self.towar_w_epoce(t)).cloned().collect();
            let tid = self.los.wybierz_kopie(&lista);
            let t = format!("Na mieście mówią, że dziś w Domu Towarowym będzie: {}!", tow(&tid).n);
            self.dt_rzucili = Some(tid);
            self.log(&t, "plotka");
        }
        if self.flaga("zima") && self.dzien <= D(1979, 1, 25) {
            self.nastroj -= 1.0; self.zdrowie -= 0.5;
            if self.los.random() < 0.4 { self.log("Mróz trzaska, kaloryfery ledwo letnie, wieczorem wyłączenie prądu – świeczki na stół.", "zly"); }
        }
    }

    pub fn losowe(&mut self) -> R {
        if self.los.random() > 0.13 { return Ok(()); }
        let dd = self.data();
        let mut kand: Vec<(&str, f64)> = vec![("dowcip", 3.0), ("imieniny", 2.0), ("fucha", 1.5),
            ("grypa", if [1, 2, 3, 11, 12].contains(&dd.m) { 1.2 } else { 0.5 }),
            ("kieszonkowiec", if self.gotowka > 300.0 { 0.7 } else { 0.0 }), ("paczka", 0.6), ("awaria", 1.0),
            ("legitymowanie", 0.6), ("kolega", 1.0)];
        if self.sb >= 35.0 && !self.tw { kand.push(("sb", 3.0)); }
        if self.opozycja >= 8.0 { kand.push(("bibula", 1.2)); }
        if self.samochod.is_some() { kand.push(("awaria_auta", 0.8)); }
        if self.dzieci != 0 && D(1981, 1, 1) <= self.dzien && self.dzien <= D(1989, 8, 1) { kand.push(("mleko_dla_dziecka", 0.6)); }
        if self.partner.is_none() && !self.malzonek { kand.push(("poznanie", 0.5)); }
        if self.zatrudniony && self.reputacja >= 85.0 && self.cd("awans") { kand.push(("awans", 0.8)); }
        if self.zatrudniony && dd.dzien_tyg() == 5 { kand.push(("czyn", 1.0)); }
        if self.ile("bimber") > 0.0 || self.ile("aparatura") > 0.0 { kand.push(("donos", 0.4)); }
        let mut tot = 0.0;
        for (_, w) in &kand { tot += *w; }
        let mut r = self.los.uniform(0.0, tot);
        for (nazwa, w) in kand {
            r -= w;
            if r <= 0.0 { return self.zdarzenie(nazwa); }
        }
        Ok(())
    }

    pub(crate) fn zdarzenie(&mut self, n: &str) -> R {
        match n {
            "dowcip" => {
                self.nastroj += 2.0;
                let dw = self.los.wybierz_kopie(&d().DOWCIPY);
                let t = format!("Kolega opowiada dowcip: {}", dw);
                self.log(&t, "dowcip");
            }
            "imieniny" => {
                let kto = self.los.wybierz_kopie(&sv(&["sąsiada z trzeciego piętra", "kolegi z wydziału", "szwagra", "kierowniczki z mięsnego"]));
                let t = format!("Zaproszenie na imieniny {}. Stół zastawiony: śledzik, sałatka jarzynowa, galareta, a na środku – flaszka.", kto);
                let i = self.wybor("Imieniny", &t, &sv(&["Idę z prezentem (flaszka albo kawa z mojej szafki)", "Idę z kwiatkiem", "Wymawiam się"]))?;
                if i == 2 || !self.ma_czas(2.0) { return Ok(()); }
                let x = 3f64.min(KONIEC_DNIA - self.godzina);
                self.uplyw(x);
                self.nastroj += 5.0; self.zdrowie -= 1.0;
                let dar = if i == 0 { d().PREZENTY.iter().find(|g| self.ile(g) >= 1.0).cloned() } else { None };
                if let Some(dar) = dar {
                    self.zabierz(&dar, 1.0);
                    self.znajomosci += tow(&dar).prezent.unwrap_or(4.0) + 2.0;
                    let t = format!("Wręczasz {}. Gospodarz wzruszony – „jakby co, to dzwoń”.", tow(&dar).n);
                    self.log(&t, "dobry");
                } else {
                    self.znajomosci += 2.0;
                    self.log("Wesoło było – śpiewy do północy.", "info");
                }
            }
            "fucha" => {
                let k = Gra::zaokr(self.los.uniform(200.0, 600.0) * self.idx_plac());
                let t = format!("Znajomy potrzebuje kogoś „złotej rączki” – położyć kafelki / naprawić pralkę. Płaci {} do ręki, bez kwitów.", zl(k));
                let i = self.wybor("Fucha", &t, &sv(&["Biorę (3 h)", "Nie mam czasu"]))?;
                if i == 0 {
                    if !self.ma_czas(3.0) { self.log("Dziś już nie dasz rady.", "zly"); return Ok(()); }
                    self.uplyw(3.0); self.gotowka_zmien(k); self.znajomosci += 2.0; self.zdrowie -= 1.0;
                    let t = format!("Fucha zrobiona – {} w kieszeni.", zl(k));
                    self.log(&t, "dobry");
                }
            }
            "grypa" => {
                self.zdrowie -= 15.0; self.nastroj -= 5.0;
                self.log("Łapie Cię grypa – gorączka, łamanie w kościach. Przydałyby się Polopiryna i lekarz.", "zly");
            }
            "kieszonkowiec" => {
                let strata = py_round_n(self.gotowka * self.los.uniform(0.1, 0.3), 2);
                self.gotowka_zmien(-strata);
                self.nastroj -= 6.0;
                let t = format!("W zatłoczonym autobusie „Jelcz” ktoś wyciąga Ci portfel. Tracisz {}.", zl(strata));
                self.log(&t, "zly");
            }
            "paczka" => {
                let r = self.los.random();
                if r < 0.4 {
                    let x = *self.los.wybierz(&[20.0, 30.0, 50.0, 100.0]);
                    self.dolary += x;
                    let t = format!("List od cioci z Chicago – w środku {} „na zdrowie”!", usd(x));
                    self.log(&t, "dobry");
                } else {
                    self.dodaj("p_kawa", 1.0); self.dodaj("p_czekolada", 2.0);
                    if self.los.random() < 0.5 { self.dodaj("marlboro", 2.0); }
                    self.log("Paczka z RFN: kawa Jacobs, czekolady, a w środku pachnie „Zachodem”.", "dobry");
                }
                self.nastroj += 6.0;
            }
            "awaria" => {
                self.nastroj -= 2.0;
                let t = self.los.wybierz_kopie(&sv(&["Wyłączenie prądu – „stopnie zasilania”. Wieczór przy świeczkach.",
                    "Nie ma ciepłej wody w całym bloku. Kąpiel w misce.", "Winda znowu stoi – na drzwiach kartka „Awaria”.",
                    "Pękła rura w piwnicy, administracja „przyjdzie w przyszłym tygodniu”."]));
                self.log(&t, "zly");
            }
            "legitymowanie" => {
                if self.ile("bibula") >= 1.0 && self.los.random() < 0.5 {
                    let b = self.ile("bibula");
                    self.zabierz("bibula", b);
                    self.sb += 12.0; self.nastroj -= 6.0;
                    let kara = Gra::zaokr(3000.0 * self.idx_cen());
                    let x = self.gotowka.min(kara);
                    self.gotowka_zmien(-x);
                    let t = format!("Patrol MO legitymuje Cię na ulicy, w torbie znajdują bibułę! Konfiskata, notatka do SB i kolegium – grzywna {}.", zl(kara));
                    self.log(&t, "zly");
                } else {
                    self.log("Patrol MO: „Obywatel(ka) dowód osobisty poproszę”. Spisują i puszczają.", "info");
                }
            }
            "kolega" => {
                self.znajomosci += 4.0; self.nastroj += 2.0;
                self.log("Wpadasz na kolegę z wojska – teraz jest zaopatrzeniowcem w PSS. „Jakby co, załatwię!”", "dobry");
            }
            "sb" => {
                let i = self.wybor("Wezwanie na rozmowę", "Dostajesz wezwanie na komendę „w celu złożenia wyjaśnień”. Esbek częstuje papierosem: „Wiemy o wszystkim. Ale możemy się dogadać – będzie paszport, mieszkanie szybciej… wystarczy raz w miesiącu porozmawiać.”",
                    &sv(&["Podpisuję zobowiązanie (zostaję TW)", "Odmawiam i niczego nie podpisuję", "Udaję głupka i nic nie wiem"]))?;
                let x = 2f64.min(KONIEC_DNIA - self.godzina);
                self.uplyw(x);
                if i == 0 {
                    self.tw = true; self.sb = 0.0; self.nastroj -= 20.0;
                    self.przyspiesz_mieszkanie(365);
                    self.log("Podpisujesz. Dostajesz pseudonim. Nikomu o tym nie mówisz…", "zly");
                } else if i == 1 {
                    self.nastroj -= 5.0; self.sb += 5.0; self.opozycja += 2.0;
                    self.log("Wychodzisz z drżącymi rękami, ale z czystym sumieniem.", "info");
                } else {
                    self.sb -= 10.0; self.nastroj -= 3.0;
                    self.log("Po trzech godzinach esbek macha ręką: „Idź pan/pani do domu”.", "info");
                }
            }
            "bibula" => {
                let n = self.los.randint(1, 3);
                self.dodaj("bibula", n as f64);
                let t = format!("Znajomy z pracy dyskretnie wsuwa Ci do torby {} egz. bibuły – „przeczytaj i podaj dalej”.", n);
                self.log(&t, "info");
            }
            "awaria_auta" => {
                let k = Gra::zaokr(1500.0 * self.idx_cen());
                let tyt = format!("{} się zepsuł", self.samochod.clone().unwrap_or_default());
                let o0 = format!("Płacę za naprawę i części ({})", zl(k));
                let i = self.wybor(&tyt, "Auto nie odpala. Mechanik z warsztatu „Pod Lipą” mówi, że części nie ma, „chyba że…”.",
                    &[o0, s("Daję mechanikowi flaszkę"), s("Grzebię sam pod blokiem (3 h)")])?;
                if i == 0 && self.gotowka >= k {
                    self.gotowka_zmien(-k); self.log("Naprawione.", "info");
                } else if i == 1 && ["wodka", "wyborowa", "bimber", "p_whisky"].iter().any(|a| self.ile(a) >= 1.0) {
                    let a = ["bimber", "wodka", "wyborowa", "p_whisky"].into_iter().find(|a| self.ile(a) >= 1.0).unwrap_or("bimber");
                    self.zabierz(a, 1.0); self.log("Flaszka zrobiła swoje – część „się znalazła”.", "dobry");
                } else {
                    let x = 3f64.min(KONIEC_DNIA - self.godzina);
                    self.uplyw(x); self.nastroj -= 4.0;
                    self.log("Godziny z kluczem pod blokiem, sąsiedzi doradzają z balkonów. Jakoś zapaliło.", "info");
                }
            }
            "mleko_dla_dziecka" => {
                self.nastroj -= 4.0;
                self.log("W aptekach nie ma mleka w proszku dla dziecka. Ratuje Cię paczka z darów kościelnych.", "zly");
            }
            "poznanie" => {
                let plec_p = if self.plec == "M" { "K" } else { "M" };
                self.partner = Some(self.los.wybierz_kopie(&d().IMIONA[plec_p]));
                self.relacja = 25.0;
                let gdzie = self.los.wybierz_kopie(&sv(&["w kolejce po mięso", "na przystanku tramwajowym", "w bibliotece osiedlowej", "na imieninach u znajomych"]));
                let t = format!("Poznajesz {} – {}. Rozmowa klei się od pierwszej chwili.", gdzie, self.partner.clone().unwrap_or_default());
                self.log(&t, "dobry");
                self.nastroj += 6.0;
            }
            "awans" => {
                self.ustaw_cd("awans", 400);
                if self.zolnierz() { self.awans_wojsko(); return Ok(()); }
                if self.funkcjonariusz() { self.awans_mo(); return Ok(()); }
                self.pensja_baza *= 1.12;
                self.stanowisko = if !self.stanowisko.contains("brygadzista") { format!("brygadzista – {}", self.stanowisko) } else { s("mistrz zmiany") };
                self.nastroj += 10.0;
                let t = format!("Awans! Zostajesz: {}. Pensja w górę o 12%.", self.stanowisko);
                self.log(&t, "dobry");
            }
            "czyn" => {
                let i = self.wybor("Czyn społeczny", "Zakład organizuje sobotni czyn społeczny: sadzenie drzewek przy nowym osiedlu i sprzątanie terenu. Dobrowolnie-obowiązkowo.", &sv(&["Idę (4 h)", "Nie idę"]))?;
                if i == 0 && self.ma_czas(4.0) {
                    self.uplyw(4.0); self.reputacja += 3.0; self.nastroj -= 2.0;
                    self.log("Kopiesz doły pod drzewka. Potem grochówka z kotła i zdjęcie do gazetki ściennej.", "info");
                } else {
                    self.reputacja -= 1.0;
                }
            }
            "donos" => {
                self.log("Sąsiadka spod szóstki „interesuje się”, co tak pachnie z Twojej piwnicy…", "zly");
                self.sb += 2.0;
            }
            _ => {}
        }
        Ok(())
    }

    pub fn wyjazd_na_wczasy(&mut self) -> R {
        let gdzie = self.los.wybierz_kopie(&d().WCZASY);
        let k = Gra::zaokr(1200.0 * self.idx_cen());
        let t = format!("Zaczyna się Twój turnus wczasów pracowniczych: {}, 14 dni. Dopłata z funduszu socjalnego, Ty płacisz {}. Potrzebne 12 dni urlopu.", gdzie, zl(k));
        let i = self.wybor("Skierowanie na wczasy", &t, &sv(&["Jadę!", "Rezygnuję"]))?;
        if i != 0 { return Ok(()); }
        if self.urlop < 12 || self.gotowka < k { self.log("Brakuje urlopu albo pieniędzy – skierowanie przepada.", "zly"); return Ok(()); }
        self.urlop -= 12;
        self.gotowka_zmien(-k);
        let t = format!("Wyjazd na wczasy: {}. Parawany, gimnastyka poranna, wieczorek zapoznawczy, zupa mleczna na śniadanie.", gdzie);
        self.log(&t, "event");
        self.przewin(14, "wczasy")?;
        self.log("Wracasz z wczasów opalony(a) i wypoczęty(a).", "dobry");
        Ok(())
    }
}
