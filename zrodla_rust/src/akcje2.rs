//! Akcje: dom, miasto, lewe interesy, wyjazdy; podsumowanie gry.

use crate::akcje::{f, pierw, pierw_s, Lista};
use crate::dane::{d, tow};
use crate::gra::*;
use crate::narz::*;

impl Gra {
    pub fn akcje2(&self, l: &mut Lista) {
        let dd = self.data();
        let wd = dd.dzien_tyg();
        let alk = d().ALKOHOLE.iter().any(|a| self.ile(a) >= if a == "piwo" { 3.0 } else { 1.0 });
        let tv = self.mieszkanie == "rodzice" || self.trwale_ma("tv_cb") || self.trwale_ma("tv_kol");
        // ---------------- DOM
        l.a("Dom", "Odpoczynek na wersalce", "2 h", f(Gra::a_odpoczynek), &self.w_czas(2.0));
        l.a("Dom", "Oglądaj telewizję", "2 h", f(Gra::a_tv), &pierw_s(&[s(if tv { "" } else { "nie masz telewizora" }), self.w_czas(2.0)]));
        l.a("Dom", "Posłuchaj Radia Wolna Europa (przez zagłuszarki)", "1 h", f(Gra::a_rwe), &self.w_czas(1.0));
        l.a("Dom", "Polskie Radio – Trójka / Jedynka", "1 h", f(Gra::a_radio), &self.w_czas(1.0));
        l.a("Dom", "Poczytaj prasę", "1 h", f(Gra::a_prasa), &self.w_czas(1.0));
        l.a("Dom", "Przeczytaj bibułę", "1 h", f(Gra::a_bibula), &pierw_s(&[s(if self.ile("bibula") >= 1.0 { "" } else { "nie masz bibuły" }), self.w_czas(1.0)]));
        l.a("Dom", "Flaszka z kolegami", "3 h", f(Gra::a_flaszka), &pierw_s(&[s(if alk { "" } else { "nie masz alkoholu" }), self.w_czas(3.0)]));
        l.a("Dom", "Pędź bimber w piwnicy", "4 h", f(Gra::a_bimber),
            &pierw_s(&[s(if self.ile("aparatura") >= 1.0 { "" } else { "brak aparatury (bazar)" }), s(if self.ile("cukier") >= 2.0 { "" } else { "potrzeba 2 kg cukru" }), self.w_czas(4.0)]));
        l.a("Dom", "Praca na działce", "3 h", f(Gra::a_dzialka),
            &pierw_s(&[s(if self.dzialka { "" } else { "nie masz działki (Rada Zakładowa)" }), s(if 4 <= dd.m && dd.m <= 10 { "" } else { "poza sezonem" }),
                self.w_czas(3.0), s(if self.godzina <= 19.0 { "" } else { "robi się ciemno" })]));
        l.a("Dom", "Czas z rodziną", "2 h", f(Gra::a_rodzina),
            &pierw_s(&[s(if self.malzonek || self.dzieci != 0 { "" } else { "nie masz rodziny na swoim" }), self.w_czas(2.0)]));
        l.a("Dom", "Partyjka tysiąca z sąsiadami", "2 h", f(Gra::a_karty), &self.w_czas(2.0));
        if self.palacz { l.a("Dom", "Rzuć palenie", "", f(Gra::a_rzuc), ""); } else { l.a("Dom", "Zapal znowu „sporta”", "", f(Gra::a_zapal), ""); }
        l.a("Dom", "Zażyj Polopirynę / witaminy", "", f(Gra::a_leki), if self.ile("leki") >= 1.0 || self.ile("witaminy") >= 1.0 { "" } else { "apteczka pusta" });
        // ---------------- MIASTO
        l.a("Miasto", "Spacer po osiedlu i parku", "1 h", f(Gra::a_spacer), &self.w_czas(1.0));
        l.a("Miasto", "Kino", "2,5 h", f(Gra::a_kino), &pierw_s(&[self.w_godz(14, 21), self.w_czas(2.5)]));
        l.a("Miasto", "Dancing w Domu Kultury", "4 h", f(Gra::a_dancing),
            &pierw(&[if wd == 4 || wd == 5 { "" } else { "tylko piątek i sobota" }, if 18.0 <= self.godzina && self.godzina <= 19.5 { "" } else { "start 18:00–19:30" }]));
        let rn = format!("Randka{}", match &self.partner { Some(p) => format!(" z: {}", p), None => s("") });
        l.a("Miasto", &rn, "3 h", f(Gra::a_randka),
            &pierw_s(&[s(if self.partner.is_some() && !self.malzonek { "" } else { "nie masz z kim" }), self.w_czas(3.0)]));
        l.a("Miasto", "Oświadczyny", "1 h", f(Gra::a_oswiadczyny),
            &pierw_s(&[s(if self.partner.is_some() && !self.malzonek && !self.zareczyny { "" } else { "nie teraz" }),
                s(if self.relacja >= 70.0 { "" } else { "za wcześnie (relacja < 70)" }), self.w_czas(1.0)]));
        l.a("Miasto", "Wesele w remizie OSP", "cały dzień", f(Gra::a_wesele),
            &pierw(&[if self.zareczyny { "" } else { "najpierw zaręczyny" }, if wd == 5 { "" } else { "wesela tylko w soboty" }, if self.godzina <= 10.0 { "" } else { "trzeba zacząć rano" }]));
        l.a("Miasto", "Msza św. w parafii", "1,5 h", f(Gra::a_msza),
            &pierw_s(&[s(if wd == 6 || swieto(dd) { "" } else { "w niedzielę lub święto" }), self.w_godz(7, 20), self.w_czas(1.5)]));
        l.a("Miasto", "Odwiedź znajomych z prezentem (budowanie „układów”)", "2 h", f(Gra::a_znajomi),
            &pierw_s(&[s(if d().PREZENTY.iter().any(|g| self.ile(g) >= 1.0) { "" } else { "nie masz prezentu" }), self.w_czas(2.0)]));
        // ---------------- LEWE INTERESY
        let n = format!("Cinkciarz pod Peweksem – kup dolary (~{}/$)", zl(self.kurs() * 1.05));
        l.a("Lewe interesy", &n, "0,5 h", f(Gra::a_cinkciarz_kup), &pierw_s(&[self.w_godz(10, 18), s(if wd != 6 { "" } else { "w niedzielę go nie ma" })]));
        let n = format!("Cinkciarz – sprzedaj dolary (~{}/$)", zl(self.kurs() * 0.95));
        l.a("Lewe interesy", &n, "0,5 h", f(Gra::a_cinkciarz_sprzedaj),
            &pierw_s(&[s(if self.dolary >= 1.0 { "" } else { "nie masz dolarów" }), self.w_godz(10, 18), s(if wd != 6 { "" } else { "w niedzielę go nie ma" })]));
        l.a("Lewe interesy", "Sprzedaj towar na bazarze („spekulacja”)", "2 h", f(Gra::a_sprzedaj),
            &pierw_s(&[s(if wd != 6 && !swieto(dd) { "" } else { "bazar nieczynny" }), self.w_godz(7, 15), self.w_czas(2.0)]));
        l.a("Lewe interesy", "Kolportaż bibuły", "2 h", f(Gra::a_kolportaz),
            &pierw_s(&[s(if self.ile("bibula") >= 1.0 { "" } else { "nie masz bibuły" }), s(if self.opozycja >= 12.0 { "" } else { "nie masz kontaktów w podziemiu" }), self.w_czas(2.0)]));
        // ---------------- WYJAZDY
        l.a("Wyjazdy", "Wycieczka Orbisu do Bułgarii – Złote Piaski (10 dni)", &zl(9000.0 * self.idx_cen()), f(Gra::a_bulgaria),
            &pierw(&[if self.paszport.is_some() { "" } else { "potrzebny paszport" }, if 5 <= dd.m && dd.m <= 9 { "" } else { "turnusy maj–wrzesień" },
                if self.urlop >= 8 { "" } else { "za mało urlopu (8 dni)" }]));
        let kap = self.paszport.as_deref() == Some("kap");
        l.a("Wyjazdy", "Saksy w RFN – 8 tygodni na budowie i przy szparagach", "urlop bezpłatny", f(Gra::a_saksy),
            &pierw(&[if kap { "" } else { "potrzebny paszport na Zachód" }, if self.ile("zaproszenie") >= 1.0 || dd.y >= 1988 { "" } else { "potrzebne zaproszenie" }]));
        let cel = if dd.y >= 1988 { "Berlin Zachodni" } else { "Turcja (Stambuł)" };
        let n = format!("Wyjazd handlowy: {} (7 dni)", cel);
        l.a("Wyjazdy", &n, "5 dni urlopu", f(Gra::a_handel),
            &pierw(&[if dd.y >= 1984 { "" } else { "jeszcze nikt tak nie jeździ" }, if kap { "" } else { "potrzebny paszport na Zachód" }, if self.urlop >= 5 { "" } else { "za mało urlopu" }]));
        l.a("Wyjazdy", "Piesza pielgrzymka na Jasną Górę (9 dni)", "6 dni urlopu", f(Gra::a_pielgrzymka),
            &pierw(&[if dd.m == 8 && 4 <= dd.d && dd.d <= 6 { "" } else { "wyrusza 6 sierpnia" }, if self.urlop >= 6 { "" } else { "za mało urlopu" }]));
    }

    // ------------------------------------------------ dom
    pub fn program_tv(&mut self) -> (String, f64) {
        let dd = self.data();
        let h = self.godzina;
        let wd = dd.dzien_tyg();
        let sw = if self.stan_wojenny() && self.dzien < D(1982, 6, 1) { " (spiker w mundurze wojskowym)" } else { "" };
        if self.dzien == D(1981, 12, 13) { return (s("Zamiast programu – przemówienie gen. Jaruzelskiego w kółko i Chopin. Teleranka nie ma."), -4.0); }
        if wd == 6 && h < 12.0 { return (s("„Teleranek” – program dla dzieci, a potem „Zwierzyniec”."), 3.0); }
        if h < 16.0 && wd < 5 { return (s("TTR – Telewizyjne Technikum Rolnicze: „Nowoczesny tucz trzody chlewnej”."), 0.0); }
        if h < 19.0 {
            return (self.los.wybierz_kopie(&sv(&["„Kronika Filmowa” i reportaż o przodownikach pracy", "„Klub Pancernych” – teleturniej dla dzieci",
                "transmisja meczu ligowego (Górnik Zabrze, Widzew, Legia)", "program publicystyczny – „Studio Rana”"])), 1.0);
        }
        if h < 19.5 { let x = self.los.wybierz_kopie(&d().DOBRANOCKI); return (format!("Dobranocka: {}.", x), 2.0); }
        if h < 20.5 { return (format!("Dziennik Telewizyjny{}: „{}”.", sw, self.naglowek()), -1.0); }
        let akt: Vec<String> = d().SERIALE.iter().filter(|(_, a, b)| *a <= dd.y && dd.y <= *b).map(|(x, _, _)| x.clone()).collect();
        let x = self.los.wybierz_kopie(&akt);
        (format!("{}.", x), 5.0)
    }

    pub fn a_odpoczynek(&mut self) -> R {
        self.uplyw(2.0); self.zdrowie += 3.0; self.nastroj += 2.0;
        self.log("Leżysz na wersalce pod makatką z jeleniem na rykowisku. Błogi spokój.", "info");
        Ok(())
    }

    pub fn a_tv(&mut self) -> R {
        let (txt, mut n) = self.program_tv();
        self.uplyw(2.0);
        if self.los.random() < 0.08 {
            self.nastroj -= 1.0;
            self.log("Nagle obraz znika – awaria nadajnika albo wyłączenie prądu. Patrzysz w ciemny ekran.", "zly");
            return Ok(());
        }
        if self.trwale_ma("tv_kol") { n += 1.0; }
        self.nastroj += n;
        let t = format!("W telewizji: {}", txt);
        self.log(&t, "tv");
        Ok(())
    }

    pub fn a_rwe(&mut self) -> R {
        self.uplyw(1.0);
        let tresc = match self.epoka().0 {
            "gierek" => "o represjach po Radomiu i o długach zaciągniętych na Zachodzie",
            "solidarnosc" => "o rozmowach rządu z „Solidarnością” i o napięciu na granicy",
            "stan_wojenny" => "o internowanych, podziemnych strukturach i sankcjach Zachodu",
            "jaruzelski" => "o działalności podziemia i reformach Gorbaczowa w ZSRR",
            _ => "o przemianach w Polsce, na Węgrzech i w NRD",
        };
        self.nastroj += 2.0; self.opozycja += 1.5;
        if self.partia { self.sb += 0.5; }
        let t = format!("Przez pisk zagłuszarek przebija się Rozgłośnia Polska RFE – mówią {}.", tresc);
        self.log(&t, "tv");
        Ok(())
    }

    pub fn a_radio(&mut self) -> R {
        self.uplyw(1.0);
        let dd = self.data();
        let txt;
        if (dd.dzien_tyg() == 4 || dd.dzien_tyg() == 5) && self.dzien >= D(1982, 4, 24) && self.godzina >= 19.0 {
            txt = s("Lista Przebojów Programu Trzeciego – nagrywasz na kasetę z radia, przekleństwo, gdy spiker wchodzi na piosenkę!");
            self.nastroj += 4.0;
        } else if dd.dzien_tyg() == 6 {
            txt = s("w Jedynce słuchowisko „Matysiakowie” – nadawane od 1956 r.");
            self.nastroj += 2.0;
        } else if dd.m == 7 || dd.m == 8 {
            txt = s("„Lato z Radiem” – przeboje i wakacyjne relacje z całej Polski");
            self.nastroj += 3.0;
        } else {
            txt = self.los.wybierz_kopie(&sv(&["„Koncert życzeń”", "audycja „Muzyka młodej generacji”", "kabaret radiowy",
                if dd.m == 5 { "transmisja Wyścigu Pokoju" } else { "muzyka rozrywkowa w Trójce" }]));
            self.nastroj += 2.0;
        }
        let t = format!("Radio: {}.", txt);
        self.log(&t, "tv");
        Ok(())
    }

    pub fn a_prasa(&mut self) -> R {
        let k = Gra::zaokr(3.0 * self.idx_cen());
        self.uplyw(1.0);
        let x = self.gotowka.min(k);
        self.gotowka_zmien(-x);
        let mut lista = d().PRASA.clone();
        lista.push(format!("„{}”", d().MIASTA[self.miasto.as_str()].gazeta));
        let g = self.los.wybierz_kopie(&lista);
        if g.contains("Trybuna") {
            let t = format!("„Trybuna Ludu”, na pierwszej stronie: „{}”. Na ostatniej – nekrologi.", self.naglowek());
            self.log(&t, "tv");
        } else {
            self.nastroj += 2.0;
            let t = format!("Czytasz {}. Krzyżówka prawie rozwiązana.", g);
            self.log(&t, "tv");
        }
        Ok(())
    }

    pub fn a_bibula(&mut self) -> R {
        self.uplyw(1.0); self.zabierz("bibula", 1.0);
        self.nastroj += 3.0; self.opozycja += 3.0; self.sb += 1.0;
        let x = self.los.wybierz_kopie(&sv(&["„Tygodnik Mazowsze”", "kwartalnik „Zapis”", "„Robotnik”", "Orwell, „Rok 1984” z podziemnej oficyny",
            "Miłosz, „Zniewolony umysł”", "Konwicki, „Mała apokalipsa”"]));
        let t = format!("Czytasz pod kołdrą przy latarce: {}. Potem podajesz dalej.", x);
        self.log(&t, "info");
        Ok(())
    }

    pub fn a_flaszka(&mut self) -> R {
        self.mo_wypil = self.dzien;      // milicja: dziś jesteś „po spożyciu”
        let a = match d().ALKOHOLE.iter().find(|a| self.ile(a) >= if *a == "piwo" { 3.0 } else { 1.0 }) { Some(x) => x.clone(), None => return Ok(()) };
        self.zabierz(&a, if a == "piwo" { 3.0 } else { 1.0 });
        self.uplyw(3.0);
        self.nastroj += 8.0; self.zdrowie -= 4.0; self.znajomosci += 3.0; self.alkohol += 8.0;
        self.stat_dodaj("flaszki", 1.0);
        if self.los.random() < 0.05 + self.alkohol / 1000.0 {
            let k = Gra::zaokr(1200.0 * self.idx_cen());
            let x = self.gotowka.min(k);
            self.gotowka_zmien(-x);
            self.reputacja -= 8.0; self.nastroj -= 12.0; self.stat_dodaj("izba", 1.0);
            self.godzina = KONIEC_DNIA;
            let t = format!("Patrol MO zgarnia Cię z ławki – noc w izbie wytrzeźwień! Rachunek za „pobyt”: {}, a pismo pójdzie do zakładu pracy.", zl(k));
            self.log(&t, "zly");
            return Ok(());
        }
        let t = format!("{} na stół, ogórki z beczki, polityka i wspomnienia z wojska. „No to chlup w ten głupi dziób!”", tow(&a).n);
        self.log(&t, "info");
        Ok(())
    }

    pub fn a_bimber(&mut self) -> R {
        self.uplyw(4.0); self.zabierz("cukier", 2.0);
        if self.los.random() < 0.05 {
            let k = Gra::zaokr(3000.0 * self.idx_cen());
            self.zabierz("aparatura", 1.0);
            let b = self.ile("bimber");
            self.zabierz("bimber", b);
            let x = self.gotowka.min(k);
            self.gotowka_zmien(-x); self.nastroj -= 8.0; self.sb += 2.0;
            let t = format!("Nalot dzielnicowego! Aparatura i bimber skonfiskowane, kolegium – {} grzywny.", zl(k));
            self.log(&t, "zly");
            return Ok(());
        }
        self.dodaj("bimber", 3.0);
        self.log("Z rurki kapie „księżycówka”. Z 2 kg cukru – 3 butelki bimbru. Uniwersalna waluta!", "dobry");
        Ok(())
    }

    pub fn a_dzialka(&mut self) -> R {
        self.uplyw(3.0);
        let m = self.data().m;
        self.zdrowie += 2.0; self.nastroj += 3.0;
        if m <= 7 {
            self.plony = 15.min(self.plony + 1);
            self.log("Kopanie, plewienie, podlewanie z beczki. Ogórki i pomidory rosną.", "info");
        } else if self.plony > 0 {
            let n = self.plony.min(4);
            self.plony -= n;
            self.dodaj("przetwory", n as f64 * 1.5);
            let t = format!("Zbiory! Robisz przetwory: {} słoików ogórków kiszonych, dżemów i kompotów na zimę.", py_g(n as f64 * 1.5));
            self.log(&t, "dobry");
        } else {
            self.log("Grabisz liście w altance i pijesz herbatę z termosu.", "info");
        }
        Ok(())
    }

    pub fn a_rodzina(&mut self) -> R {
        self.uplyw(2.0); self.nastroj += 5.0;
        let t = self.los.wybierz_kopie(&sv(&["Niedzielny spacer z wózkiem do parku.", "Wspólne oglądanie albumu ze zdjęciami ze ślubu.",
            "Budujecie z dziećmi zamek z klocków.", "Rodzinny obiad: rosół i kurczak."]));
        self.log(&t, "dobry");
        Ok(())
    }

    pub fn a_karty(&mut self) -> R {
        self.uplyw(2.0); self.nastroj += 3.0; self.znajomosci += 1.0;
        let w = Gra::zaokr(self.los.uniform(-50.0, 60.0) * self.idx_cen());
        let x = (-self.gotowka).max(w);
        self.gotowka_zmien(x);
        let t = format!("Tysiąc z sąsiadami przy stole w kuchni. {} {}.", if w >= 0.0 { "Wygrywasz" } else { "Przegrywasz" }, zl(w.abs()));
        self.log(&t, "info");
        Ok(())
    }

    pub fn a_rzuc(&mut self) -> R { self.palacz = false; self.odwyk = 10; self.log("Rzucasz palenie! Najbliższe dni będą ciężkie.", "info"); Ok(()) }
    pub fn a_zapal(&mut self) -> R { self.palacz = true; self.log("Wracasz do nałogu. „Jeden papierosek nie zaszkodzi”.", "info"); Ok(()) }

    pub fn a_leki(&mut self) -> R {
        let t = if self.ile("leki") >= 1.0 { "leki" } else { "witaminy" };
        self.zabierz(t, 1.0); self.zdrowie += tow(t).zdrowie.unwrap_or(0.0);
        let m = format!("Zażywasz: {}.", tow(t).n);
        self.log(&m, "info");
        Ok(())
    }

    // ------------------------------------------------ miasto
    pub fn a_spacer(&mut self) -> R {
        self.uplyw(1.0); self.nastroj += 2.0; self.zdrowie += 1.0;
        let m = self.data().m;
        let pora = if [12, 1, 2].contains(&m) { "po ośnieżonym osiedlu, dzieci zjeżdżają na sankach z górki" }
            else if m == 4 || m == 5 { "wśród kwitnących kasztanów" }
            else if [6, 7, 8].contains(&m) { "po parku, z lodami Bambino w ręku" } else { "w szarym, jesiennym deszczu" };
        let t = format!("Spacer {}. Na trzepaku dzieciaki grają w kapsle.", pora);
        self.log(&t, "info");
        Ok(())
    }

    pub fn a_kino(&mut self) -> R {
        let k = Gra::zaokr(15.0 * self.idx_cen());
        if self.gotowka < k { self.log("Nie masz na bilet.", "zly"); return Ok(()); }
        let y = self.data().y;
        let mut filmy: Vec<String> = d().FILMY.iter().filter(|(_, r)| *r <= y && y <= r + 3).map(|(x, _)| x.clone()).collect();
        if filmy.is_empty() { filmy.push(d().FILMY[0].0.clone()); }
        let fl = self.los.wybierz_kopie(&filmy);
        self.uplyw(2.5); self.gotowka_zmien(-k); self.nastroj += 5.0; self.stat_dodaj("kino", 1.0);
        let kino = self.los.wybierz_kopie(&sv(&["Moskwa", "Wisła", "Relax", "Bałtyk", "Kosmos"]));
        let t = format!("Kino „{}”: najpierw Polska Kronika Filmowa, potem {}. Bilet {}.", kino, fl, zl(k));
        self.log(&t, "dobry");
        Ok(())
    }

    pub fn a_dancing(&mut self) -> R {
        let k = Gra::zaokr(200.0 * self.idx_cen());
        if self.gotowka < k { self.log("Bramkarz: „Bez krawata i bez pieniędzy nie wchodzimy”.", "zly"); return Ok(()); }
        self.uplyw(4.0); self.gotowka_zmien(-k); self.nastroj += 7.0; self.zdrowie -= 2.0;
        if self.partner.is_none() && !self.malzonek && self.los.random() < 0.35 {
            self.zdarzenie("poznanie")?;
        } else {
            self.log("Orkiestra gra „na życzenie” przeboje Krawczyka i Rodowicz. Tańczysz do upadłego.", "dobry");
        }
        Ok(())
    }

    pub fn a_randka(&mut self) -> R {
        let k = Gra::zaokr(150.0 * self.idx_cen());
        self.uplyw(3.0);
        let gdzie;
        if self.gotowka >= k {
            self.gotowka_zmien(-k);
            self.relacja += self.los.uniform(8.0, 15.0);
            gdzie = self.los.wybierz_kopie(&sv(&["kawiarnia z lodami i oranżadą", "kino i spacer pod rękę", "wycieczka nad zalew", "koncert w amfiteatrze"]));
        } else {
            self.relacja += self.los.uniform(3.0, 7.0);
            gdzie = s("spacer po parku (na kawiarnię Cię nie stać)");
        }
        self.nastroj += 5.0;
        let t = format!("Randka z: {} – {}. (relacja: {:.0}/100)", self.partner.clone().unwrap_or_else(|| s("None")), gdzie, self.relacja);
        self.log(&t, "dobry");
        Ok(())
    }

    pub fn a_oswiadczyny(&mut self) -> R {
        self.uplyw(1.0);
        let p = self.partner.clone().unwrap_or_else(|| s("None"));
        if self.los.random() < 0.85 {
            self.zareczyny = true; self.nastroj += 15.0; self.relacja += 10.0;
            let t = format!("{} mówi „TAK”! Zaręczyny. Teraz trzeba wyprawić wesele w sobotę.", p);
            self.log(&t, "dobry");
        } else {
            self.relacja -= 15.0; self.nastroj -= 10.0;
            let t = format!("{} prosi o czas do namysłu… „Jeszcze nie teraz”.", p);
            self.log(&t, "zly");
        }
        Ok(())
    }

    pub fn a_wesele(&mut self) -> R {
        let koszt = Gra::zaokr(20000.0 * self.idx_cen());
        let mut butelki = 0.0;
        for a in ["wodka", "wyborowa", "bimber"] { butelki += self.ile(a); }
        let brak = 0.max(15 - py_int(butelki));
        let (_, cb) = self.cena("wodka", Some("bazar"));
        let dokup = brak as f64 * cb;
        let mut txt = format!("Wesele w remizie OSP dla 80 gości: orkiestra, mięso, ciasta. Koszt: {}. Wódki masz {} butelek z 15 potrzebnych.", zl(koszt), py_int(butelki));
        if brak != 0 { txt += &format!(" Brakujące {} trzeba kupić na lewo po {} (razem {}).", brak, zl(cb), zl(dokup)); }
        if self.kartka_aktywna("mieso") { txt += " Na podstawie zaświadczenia z USC dostajecie przydział dodatkowych kartek na mięso i alkohol."; }
        if self.wybor("Wesele", &txt, &sv(&["Robimy wesele!", "Jeszcze nie teraz"]))? != 0 { return Ok(()); }
        if !self.zaplac_zl(koszt + dokup) { self.log("Nie macie tyle pieniędzy – trzeba jeszcze odłożyć.", "zly"); return Ok(()); }
        let mut uzyj = 15 - brak;
        for a in ["bimber", "wodka", "wyborowa"] {
            let n = py_int(self.ile(a)).min(uzyj);
            self.zabierz(a, n as f64); uzyj -= n;
        }
        self.godzina = KONIEC_DNIA;
        let koperty = Gra::zaokr((koszt + dokup) * self.los.uniform(0.6, 1.3));
        self.gotowka_zmien(koperty);
        self.malzonek = true; self.zareczyny = false;
        self.nastroj += 30.0; self.zdrowie -= 5.0;
        self.przyspiesz_mieszkanie(547);
        let t = format!("Ślub w USC i w kościele, potem wesele do białego rana. „Gorzko, gorzko!”, oczepiny, poprawiny w niedzielę. W kopertach od gości: {}.", zl(koperty));
        self.info("Wesele!", &t)?;
        let t = format!("Bierzesz ślub z: {}! Teraz jesteście rodziną – kartki i kolejka po mieszkanie liczą się podwójnie.", self.partner.clone().unwrap_or_else(|| s("None")));
        self.log(&t, "dobry");
        Ok(())
    }

    pub fn a_msza(&mut self) -> R {
        self.uplyw(1.5); self.nastroj += 4.0; self.stat_dodaj("msza", 1.0);
        let mut extra = s("");
        if self.miasto == "Warszawa" && D(1982, 2, 1) <= self.dzien && self.dzien <= D(1984, 10, 19) && self.data().d >= 25 {
            extra = s(" To Msza za Ojczyznę u św. Stanisława Kostki – ks. Popiełuszko mówi o prawdzie i godności.");
            self.opozycja += 2.0;
        } else if self.dzien >= D(1980, 9, 1) {
            self.opozycja += 0.5;
        }
        if self.partia && self.los.random() < 0.15 {
            self.reputacja -= 3.0;
            extra += " Ktoś z POP Cię widział – „towarzysz w kościele?”";
        }
        let t = format!("Msza w zatłoczonym kościele, ludzie stoją aż na schodach.{}", extra);
        self.log(&t, "info");
        Ok(())
    }

    pub fn a_znajomi(&mut self) -> R {
        let dary: Vec<String> = d().PREZENTY.iter().filter(|g| self.ile(g) >= 1.0).cloned().collect();
        let mut opcje: Vec<String> = dary.iter().map(|g| tow(g).n.clone()).collect();
        opcje.push(s("Rezygnuję"));
        let i = self.wybor("Prezent", "Co zanosisz? (im cenniejszy, tym lepsze „układy”)", &opcje)?;
        if i < 0 || i as usize >= dary.len() { return Ok(()); }
        let g = dary[i as usize].clone();
        self.zabierz(&g, 1.0); self.uplyw(2.0);
        self.znajomosci += tow(&g).prezent.unwrap_or(3.0);
        self.nastroj += 2.0;
        let kto = self.los.wybierz_kopie(&sv(&["kierowniczki sklepu mięsnego", "zaopatrzeniowca z PSS", "pani z kadr", "mechanika z Polmozbytu", "sąsiada, który „zna kogoś w spółdzielni”"]));
        let t = format!("Odwiedzasz {} z prezentem: {}. „Pan(i) to wie, jak się żyje!”", kto, tow(&g).n);
        self.log(&t, "dobry");
        Ok(())
    }

    // ------------------------------------------------ lewe interesy
    pub fn a_cinkciarz_kup(&mut self) -> R {
        let kurs = self.kurs() * 1.05;
        let mx = (self.gotowka / kurs).floor() as i64;
        if mx < 1 { let t = format!("Cinkciarz: „Za dolara {}, szefie”. Nie stać Cię nawet na jednego.", zl(kurs)); self.log(&t, "zly"); return Ok(()); }
        let t = format!("„Change money?” – kurs {} za dolara. Ile dolarów kupujesz? (max {})", zl(kurs), mx);
        let x = match self.liczba("Cinkciarz", &t, 1.0, mx as f64)? { Some(v) if v != 0 => v, _ => return Ok(()) };
        self.uplyw(0.5);
        self.gotowka_zmien(-py_round_n(x as f64 * kurs, 2));
        if x >= 10 && self.los.random() < 0.05 {
            self.nastroj -= 15.0;
            self.log("W bramie liczysz zwitek… w środku pocięta gazeta, tylko na wierzchu prawdziwy dolar. Oszukali Cię „na lalkę”!", "zly");
            return Ok(());
        }
        if self.los.random() < 0.02 {
            self.nastroj -= 10.0;
            self.log("Wpada milicja w cywilu! Dolary skonfiskowane jako „nielegalny obrót dewizami”.", "zly");
            return Ok(());
        }
        self.dolary += x as f64;
        let t = format!("Kupujesz {} po {}. Zielone chowasz w skarpetce.", usd(x as f64), zl(kurs));
        self.log(&t, "dobry");
        Ok(())
    }

    pub fn a_cinkciarz_sprzedaj(&mut self) -> R {
        let kurs = self.kurs() * 0.95;
        let t = format!("Kurs skupu: {} za dolara. Ile sprzedajesz? (masz {})", zl(kurs), usd(self.dolary));
        let x = match self.liczba("Cinkciarz", &t, 1.0, py_int(self.dolary) as f64)? { Some(v) if v != 0 => v as f64, _ => return Ok(()) };
        self.uplyw(0.5); self.dolary -= x; self.gotowka_zmien(py_round_n(x * kurs, 2));
        let t = format!("Sprzedajesz {} – dostajesz gruby plik banknotów: {}.", usd(x), zl(x * kurs));
        self.log(&t, "dobry");
        Ok(())
    }

    fn wartosc_sprzedazy(&self, tid: &str) -> f64 {
        let t = tow(tid);
        if tid == "material" { return Gra::zaokr(d().WARTOSC_ZACHOD["material"] * self.idx_cen()); }
        if tid == "towar_zach" { return Gra::zaokr(d().WARTOSC_ZACHOD["towar_zach"] * self.kurs()); }
        if t.usd.is_some() && t.c.unwrap_or(0.0) == 0.0 { return Gra::zaokr(t.usd.unwrap_or(0.0) * self.kurs() * 1.2); }
        if tid == "bimber" { return Gra::zaokr(tow("wodka").c.unwrap_or(0.0) * self.idx_cen() * 1.5); }
        Gra::zaokr(self.cena(tid, Some("bazar")).1 * 0.85)
    }

    pub fn a_sprzedaj(&mut self) -> R {
        let towary: Vec<String> = d().SPRZEDAWALNE.iter().filter(|t| self.ile(t) >= 1.0 || (*t == "p_jeansy" && self.trwale_ma(t))).cloned().collect();
        if towary.is_empty() { self.log("Nie masz nic, co dałoby się sprzedać.", "zly"); return Ok(()); }
        let mut opcje: Vec<String> = towary.iter().map(|t| format!("{} – {}/szt.", tow(t).n, zl(self.wartosc_sprzedazy(t)))).collect();
        opcje.push(s("Nic"));
        let i = self.wybor("Bazar", "Co wystawiasz na łóżku polowym?", &opcje)?;
        if i < 0 || i as usize >= towary.len() { return Ok(()); }
        let tid = towary[i as usize].clone();
        let jeansy = tid == "p_jeansy" && self.ile(&tid) < 1.0;
        let mx = if jeansy { 1 } else { py_int(self.ile(&tid)) };
        let t = format!("Ile sztuk? (max {})", mx);
        let n = match self.liczba("Bazar", &t, 1.0, mx as f64)? { Some(v) if v != 0 => v, _ => return Ok(()) };
        self.uplyw(2.0);
        let pr = if self.stan_wojenny() { 0.09 } else { 0.05 };
        if self.los.random() < pr {
            if tid == "p_jeansy" && self.ile(&tid) < 1.0 { if let Some(p) = self.trwale.iter().position(|x| *x == tid) { self.trwale.remove(p); } }
            else { self.zabierz(&tid, n as f64); }
            let k = Gra::zaokr(2000.0 * self.idx_cen());
            let x = self.gotowka.min(k);
            self.gotowka_zmien(-x); self.nastroj -= 10.0;
            let t = format!("Obława na spekulantów! Towar skonfiskowany, kolegium – {} grzywny.", zl(k));
            self.log(&t, "zly");
            return Ok(());
        }
        let kw = self.wartosc_sprzedazy(&tid) * n as f64;
        if tid == "p_jeansy" && self.ile(&tid) < 1.0 { if let Some(p) = self.trwale.iter().position(|x| *x == tid) { self.trwale.remove(p); } }
        else { self.zabierz(&tid, n as f64); }
        self.gotowka_zmien(kw);
        let t = format!("Sprzedajesz {} × {} – zarabiasz {}.", tow(&tid).n, n, zl(kw));
        self.log(&t, "dobry");
        Ok(())
    }

    pub fn a_kolportaz(&mut self) -> R {
        self.uplyw(2.0);
        self.opozycja += 5.0; self.sb += 6.0; self.nastroj += 4.0;
        let pr = if self.stan_wojenny() { 0.12 } else { 0.05 };
        if self.los.random() < pr {
            let b = self.ile("bibula");
            self.zabierz("bibula", b);
            self.log("Wpadka! Zatrzymanie na 48 godzin, przesłuchanie, rewizja w domu.", "zly");
            return self.przewin(2, "wiezienie");
        }
        self.zabierz("bibula", 1.0);
        self.log("Roznosisz bibułę po skrzynkach pocztowych i zostawiasz w tramwaju. Serce wali jak młot.", "info");
        Ok(())
    }

    // ------------------------------------------------ wyjazdy
    pub fn a_bulgaria(&mut self) -> R {
        let k = Gra::zaokr(9000.0 * self.idx_cen());
        if !self.zaplac_zl(k) { self.log("Nie stać Cię na wycieczkę.", "zly"); return Ok(()); }
        self.urlop -= 8;
        self.log("Autokarem Orbisu przez Rumunię do Złotych Piasków: morze, słońce, wino „Sophia” i kożuchy na handel.", "event");
        self.przewin(10, "wycieczka")?;
        self.paszport = None;
        self.log("Wracasz opalony(a). Paszport oddajesz do depozytu w Biurze Paszportowym.", "dobry");
        Ok(())
    }

    pub fn a_saksy(&mut self) -> R {
        if self.zatrudniony {
            if self.reputacja >= 45.0 && self.los.random() < 0.8 {
                self.log("Kierownik podpisuje urlop bezpłatny – „tylko wróćcie, a nie jak Kowalski”.", "info");
            } else {
                let i = self.wybor("Urlop bezpłatny", "Kierownik odmawia urlopu bezpłatnego. Co robisz?", &sv(&["Zwalniam się i jadę", "Zostaję"]))?;
                if i != 0 { return Ok(()); }
                self.zatrudniony = false; self.bezrobotny_od = Some(self.dzien);
            }
        }
        let k = Gra::zaokr(4000.0 * self.idx_cen());
        let x = self.gotowka.min(k);
        self.gotowka_zmien(-x);
        if self.ile("zaproszenie") >= 1.0 { self.zabierz("zaproszenie", 1.0); }
        self.log("Pociąg do Berlina, potem dalej na zachód. Na saksach: budowa, zbiór szparagów, spanie w kontenerze.", "event");
        self.przewin(56, "saksy")?;
        if self.koniec.is_some() { return Ok(()); }
        let zarobek = py_round_n(self.los.uniform(900.0, 1600.0) * (if self.data().y < 1982 { 1.0 } else { 1.25 }), 2);
        self.dolary += zarobek;
        let t = format!("Zarobiono {} – w Polsce to fortuna. Wielu znajomych zostaje na Zachodzie, prosi o azyl. A Ty?", usd(zarobek));
        let i = self.wybor("Koniec saksów", &t, &sv(&["Wracam do Polski", "Zostaję na Zachodzie – emigruję"]))?;
        if i == 1 { self.koniec = Some(s("emigracja")); return Ok(()); }
        self.paszport = None;
        self.nastroj += 10.0;
        let t = format!("Wracasz z {} i torbą pełną kawy, czekolad i kolorowych gazet. Paszport do depozytu.", usd(zarobek));
        self.log(&t, "dobry");
        Ok(())
    }

    pub fn a_handel(&mut self) -> R {
        let cel = if self.data().y >= 1988 { "Berlina Zachodniego" } else { "Stambułu" };
        let k = Gra::zaokr(5000.0 * self.idx_cen());
        if !self.zaplac_zl(k) { self.log("Nie stać Cię na bilet.", "zly"); return Ok(()); }
        self.urlop -= 5;
        let w = 10.min(py_int(self.ile("wodka") + self.ile("wyborowa")));
        let p = 40.min(py_int(self.ile("popularne") + self.ile("carmen") + self.ile("sporty")));
        for a in ["wodka", "wyborowa"] { let z = py_int(self.ile(a)).min(w); self.zabierz(a, z as f64); }
        let mut pp = p;
        for a in ["popularne", "carmen", "sporty"] { let z = py_int(self.ile(a)).min(pp); self.zabierz(a, z as f64); pp -= z; }
        let t = format!("Autokarem do {} z torbami w kratę: {} butelek wódki, {} paczek papierosów.", cel, w, p);
        self.log(&t, "event");
        self.przewin(7, "wycieczka")?;
        if self.koniec.is_some() { return Ok(()); }
        let mut zysk = w as f64 * 4.0 + p as f64 * 1.2;
        if self.los.random() < 0.12 {
            zysk /= 2.0;
            self.log("Na granicy celnik „przegląda” bagaże – połowa towaru zostaje w budce celnej.", "zly");
        }
        self.dolary += py_round_n(zysk, 2);
        let n = self.los.randint(2, 5);
        self.dodaj("towar_zach", n as f64);
        self.paszport = None;
        let t = format!("Wracasz z {} i {} paczkami towaru na bazar (swetry, kurtki, elektronika).", usd(zysk), n);
        self.log(&t, "dobry");
        Ok(())
    }

    pub fn a_pielgrzymka(&mut self) -> R {
        self.urlop -= 6;
        self.log("Wyruszasz z pielgrzymką: 9 dni marszu, śpiewy, noclegi w stodołach, gościnność wsi.", "event");
        self.przewin(9, "pielgrzymka")?;
        self.opozycja += if self.data().y >= 1980 { 3.0 } else { 0.0 };
        self.log("Docierasz na Jasną Górę. Zmęczony(a), ale szczęśliwy(a).", "dobry");
        Ok(())
    }

    // ======================================================== PODSUMOWANIE
    pub fn majatek_usd(&self) -> f64 {
        let k = self.kurs();
        let mut z = self.gotowka + self.pko + self.wklad - self.kredyt;
        for t in &self.trwale {
            let (u, c) = self.cena(t, Some("dt"));
            z += if !u { c * 0.6 } else { tow(t).usd.unwrap_or(0.0) * k * 0.6 };
        }
        if let Some(sam) = &self.samochod { z += d().SAMOCHODY[sam.as_str()].c * self.idx_cen() * 1.2; }
        if self.mieszkanie == "wlasne" { z += 250000.0 * self.idx_cen(); }
        z / k + self.dolary
    }

    pub fn podsumowanie(&self) -> (String, String) {
        let lata = (self.dzien - start_dzien()) as f64 / 365.25;
        let (tytul, wstep) = match self.koniec.as_deref() {
            Some("smierc") => (s("Koniec drogi"), format!("{} nie wytrzymuje trudów życia w PRL – zdrowie odmówiło posłuszeństwa ({}). Pogrzeb skromny, ale przyszli wszyscy z zakładu.", self.imie, data_txt(self.dzien))),
            Some("emigracja") => (s("Emigracja"), format!("{} zostaje na Zachodzie ({}). Zmywak, budowa, obóz dla uchodźców – ale też wolność. Do Polski wróci dopiero po 1989 roku, w odwiedziny.", self.imie, data_txt(self.dzien))),
            _ => (s("Koniec PRL!"), s("Jest 31 grudnia 1989 r. Polska Rzeczpospolita Ludowa przechodzi do historii. Od jutra plan Balcerowicza i kapitalizm. Oto bilans Twojego życia w PRL:")),
        };
        let majatek = self.majatek_usd();
        let mut rangi: Vec<&str> = vec![];
        if self.opozycja >= 60.0 && !self.tw { rangi.push("Bohater(ka) podziemia"); }
        if self.partia && self.reputacja >= 75.0 { rangi.push("Aparatczyk z perspektywami"); }
        if self.funkcjonariusz() {
            let mut r = format!("Funkcjonariusz MO – stopień: {}", self.stopien_mo_txt());
            if self.stopien_mo >= 12 { r += " (z szeregowego na generała!)"; }
            if self.mo_kar.stan_wojenny == Some(true) { r += ", pamiętany z 13 grudnia 1981"; }
            rangi.push(Box::leak(r.into_boxed_str()));
        } else if self.mo_kar.stan_wojenny == Some(false) { rangi.push("Funkcjonariusz, który odmówił rozkazu w stanie wojennym"); }
        if self.tw { rangi.push("Tajny współpracownik (Twoja teczka czeka w archiwum…)"); }
        if majatek > 8000.0 { rangi.push("Cwaniak PRL – „prywaciarz” z dolarami"); }
        if self.stat_v("kolejki_h") > 500.0 { rangi.push("Mistrz kolejki"); }
        if self.samochod.is_some() && self.mieszkanie == "wlasne" && self.telefon { rangi.push("Spełniony sen o dobrobycie: M-3, auto i telefon!"); }
        if rangi.is_empty() { rangi.push("Szary obywatel – przetrwał(a) i to się liczy"); }
        let sprzety: Vec<String> = self.trwale.iter().map(|t| tow(t).n.clone()).collect();
        let si = |k: &str| self.stat_v(k) as i64;
        let linie = vec![wstep, s(""),
            format!("Czas gry: {} lat", h_txt(lata)),
            format!("Majątek (wg kursu czarnorynkowego): ok. {}", usd(majatek)),
            format!("Mieszkanie: {}", if self.mieszkanie == "wlasne" { "własne M-3" } else { "nadal u rodziców" }),
            format!("Samochód: {}   |   Telefon: {}", self.samochod.clone().unwrap_or_else(|| s("brak")), if self.telefon { "jest" } else { "brak" }),
            format!("Rodzina: {}, dzieci: {}", if self.malzonek { "w związku małżeńskim" } else { "stan wolny" }, self.dzieci),
            format!("Sprzęty: {}", if sprzety.is_empty() { s("brak") } else { sprzety.join(", ") }),
            format!("W kolejkach: {:.0} godzin ({} doby), {} udanych i {} na darmo", self.stat_v("kolejki_h"), h_txt(self.stat_v("kolejki_h") / 24.0), si("kolejki_n"), si("nieudane_kolejki")),
            format!("Wypite flaszki z kolegami: {}, noce w izbie wytrzeźwień: {}", si("flaszki"), si("izba")),
            format!("Seanse kinowe: {}, msze: {}", si("kino"), si("msza")),
            format!("Najwięcej dolarów w skarpecie: {}", usd(self.stat_v("max_dolary"))),
            s(""), format!("Tytuł: {}", rangi.join(" • "))];
        (tytul, linie.join("\n"))
    }
}
