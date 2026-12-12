//! Milicja Obywatelska – patrole, legitymowanie, rozmowy, kolegium, dołek.

use crate::dane::d;
use crate::gra::*;
use crate::narz::*;
use serde_json::json;

/// (klucz, opis, waga)
type Kontr = Vec<(String, String, i64)>;

impl Gra {
    pub fn mo_godz_milicyjna(&self) -> bool {
        D(1981, 12, 13) <= self.dzien && self.dzien < D(1982, 5, 1) && (self.godzina >= 22.0 || self.godzina < 6.0)
    }
    pub fn mo_pijany(&self) -> bool { self.mo_wypil == self.dzien }

    fn mo_kontrabanda(&self) -> Kontr {
        let mut l: Kontr = vec![];
        if self.ile("bibula") >= 1.0 { l.push((s("bibula"), format!("{} egz. bibuły (wydawnictwa drugiego obiegu)", py_int(self.ile("bibula"))), 5)); }
        if self.ile("material") >= 1.0 { l.push((s("material"), s("materiał „wyniesiony” z zakładu – mienie społeczne"), 4)); }
        if self.dolary >= 20.0 { l.push((s("dolary"), format!("{} w zielonych – „nielegalny obrót dewizami”", usd(self.dolary)), 3)); }
        if self.ile("bimber") >= 1.0 { l.push((s("bimber"), format!("{} but. bimbru", py_int(self.ile("bimber"))), 2)); }
        if self.ile("towar_zach") >= 2.0 { l.push((s("przemyt"), s("towar z zagranicy w ilości „handlowej”"), 2)); }
        let mut suma = 0.0;
        for t in &d().KONTRA { suma += self.ile(t); }
        if suma >= 8.0 { l.push((s("spekulacja"), s("towar deficytowy w ilości wskazującej na spekulację"), 2)); }
        l.sort_by(|a, b| b.2.cmp(&a.2));
        l
    }

    pub fn mo_ryzyko(&self) -> i64 {
        let mut r = 12.0 + (if self.stan_wojenny() { 18.0 } else { 0.0 }) + self.sb / 4.0 + self.opozycja / 8.0;
        if self.mo_pijany() { r += 25.0; }
        if self.godzina >= 20.0 || self.godzina < 6.0 { r += 10.0; }
        if self.mo_poszukiwany >= self.dzien { r += 40.0; }
        if self.mo_godz_milicyjna() { r = 100.0; }
        if self.partia { r -= 8.0; }
        py_int(3f64.max(100f64.min(r)))
    }

    fn mo_grzywna(&mut self, kwota: f64, za: &str) -> R {
        self.mo_notowany += 1;
        let kw = Gra::zaokr(kwota);
        let z_kieszeni = self.gotowka.min(kw);
        self.gotowka_zmien(-z_kieszeni);
        let mut reszta = kw - z_kieszeni;
        if reszta > 0.0 && self.pko >= reszta { self.pko = py_round_n(self.pko - reszta, 2); reszta = 0.0; }
        if reszta > 0.0 {
            let dni = 14.min(2.max(py_int(reszta / (60.0 * self.idx_cen()))));
            let t = format!("Kolegium ds. wykroczeń ({}): grzywna {}. Nie masz z czego zapłacić – zamiana na {} dni aresztu.", za, zl(kw), dni);
            self.log(&t, "zly");
            self.mo_dolek(dni, true)?;
        } else {
            let t = format!("Kolegium ds. wykroczeń ({}): grzywna {}. Pismo idzie do zakładu pracy.", za, zl(kw));
            self.log(&t, "zly");
        }
        self.reputacja -= 4.0;
        Ok(())
    }

    fn mo_mandat(&mut self, kwota: f64, za: &str) {
        let kw = Gra::zaokr(kwota);
        let x = self.gotowka.min(kw);
        self.gotowka_zmien(-x);
        let t = format!("Mandat karny: {} ({}).", zl(kw), za);
        self.log(&t, "zly");
    }

    fn mo_konfiskata(&mut self, klucze: &[String]) {
        for k in klucze {
            match k.as_str() {
                "dolary" => self.dolary = 0.0,
                "spekulacja" => {
                    for t in d().KONTRA.clone() { if self.ile(&t) > 2.0 { let v = self.ile(&t) - 2.0; self.zabierz(&t, v); } }
                }
                "przemyt" => { let v = self.ile("towar_zach"); self.zabierz("towar_zach", v); }
                _ => { if self.ile(k) != 0.0 { let v = self.ile(k); self.zabierz(k, v); } }
            }
        }
    }

    fn mo_dolek(&mut self, dni: i64, cicho: bool) -> R {
        self.mo_notowany += 1;
        self.nastroj -= 10.0;
        self.zdrowie -= 3.0;
        if !cicho {
            let t = format!("Komenda MO: {} godzin w izbie zatrzymań („dołek”). Prycza, smród, kubek zimnej kawy zbożowej i przesłuchanie o trzeciej w nocy.", 48 * dni / 2);
            self.log(&t, "zly");
        }
        self.przewin(dni, "areszt")
    }

    fn mo_izba(&mut self) {
        let k = Gra::zaokr(1200.0 * self.idx_cen());
        let x = self.gotowka.min(k);
        self.gotowka_zmien(-x);
        self.reputacja -= 8.0;
        self.nastroj -= 12.0;
        self.stat_dodaj("izba", 1.0);
        self.godzina = KONIEC_DNIA;
        let t = format!("Suka zabiera Cię do izby wytrzeźwień. Zimny prysznic, prześcieradło i rachunek za „pobyt”: {}. Pismo pójdzie do zakładu pracy.", zl(k));
        self.log(&t, "zly");
    }

    fn mo_ucieczka(&mut self, wsp: f64) -> R<bool> {
        let p = (0.22 + self.zdrowie.max(0.0) / 260.0 - (if self.mo_pijany() { 0.18 } else { 0.0 })) * wsp;
        if self.los.random() < p {
            self.mo_poszukiwany = self.dzien + 10;
            self.nastroj += 4.0;
            self.zdrowie -= 2.0;
            self.uplyw(0.5);
            self.log("Rzucasz się do ucieczki – przez podwórko, między garażami, przez dziurę w płocie. Gwizdki milkną. Udało się! Ale przez kilka dni lepiej nie rzucać się w oczy.", "dobry");
            return Ok(true);
        }
        // poza trybem zgodności z wersją w Pythonie: złapany możesz się jeszcze bić
        if !crate::zgodnosc() {
            let i = self.wybor("Złapany!", "Milicjant dopada Cię przy bramie i łapie za kołnierz. „Stój, bandyto!”. Drugi biegnie od strony Nysy, dmuchając w gwizdek.",
                &sv(&["Poddaję się", "Wyrywam się i staję do walki!"]))?;
            if i == 1 { return self.mo_bojka(); }
        }
        self.zdrowie -= 12.0;
        self.nastroj -= 8.0;
        self.sb += 3.0;
        self.log("Nie zdążasz dobiec do bramy – milicjant podcina Cię pałką. Lądujesz w suce z rękami na plecach.", "zly");
        Ok(false)
    }

    /// Bijatyka z milicjantem – minigra w przeglądarce (pytanie typu „walka”).
    /// Odpowiedź: 0 – przegrana, 1..100 – wygrana (ile procent zdrowia zostało). Zwraca true przy wygranej.
    fn mo_bojka(&mut self) -> R<bool> {
        let zomo = self.stan_wojenny();
        let pij = self.mo_pijany();
        let sila = 1.0 + (if zomo { 0.2 } else { 0.0 }) + (self.mo_notowany.min(5) as f64) * 0.03 + (if self.godzina >= 22.0 || self.godzina < 6.0 { 0.05 } else { 0.0 });
        let zycie = py_int(50f64.max(100f64.min(50.0 + self.zdrowie.max(0.0) * 0.5)));
        let (wrog, opis) = if zomo {
            (s("Zomowiec"), s("Z suki wyskakuje zomowiec w kasku z przyłbicą, z długą pałką. Wokół zbiera się tłumek gapiów."))
        } else {
            (s("Sierżant Kowalczyk"), s("Sierżant zdejmuje czapkę, podaje ją kapralowi i sięga po pałkę. „No to chodź, chojraku”. Z okien wychylają się sąsiadki."))
        };
        let wynik = if self.ui.bot { 0 } else {
            let v = self.daj(json!({"typ": "walka", "tytul": "Bijatyka z MO", "tekst": opis,
                "gracz": {"imie": self.imie.clone(), "plec": self.plec.clone(), "zycie": zycie, "pijany": pij},
                "wrog": {"imie": wrog, "typ": if zomo { "zomo" } else { "mo" }, "sila": (sila * 100.0).round() / 100.0},
                "godzina": self.godzina}))?;
            v.unwrap_or(0).clamp(0, 100)
        };
        if wynik > 0 {
            let strata = ((100 - wynik) as f64 * 0.2).round();
            self.zdrowie -= strata;
            self.nastroj += 6.0;
            self.sb += 6.0;
            self.reputacja += 2.0;
            self.mo_poszukiwany = self.dzien + 21;
            self.stat_dodaj("bojki_mo_wygrane", 1.0);
            self.uplyw(0.5);
            let t = if zomo {
                "Zomowiec leży na asfalcie, kask potoczył się pod trzepak. Gapie biją brawo, a Ty znikasz w bramie. Teraz szuka Cię pół komendy – przez trzy tygodnie lepiej nie pokazywać się patrolom."
            } else {
                "Sierżant siedzi na krawężniku i szuka czapki, kapral pomaga mu wstać. Ty jesteś już dwie bramy dalej. Sąsiadki z okien będą o tym mówić tygodniami – ale milicja też nie zapomni."
            };
            self.log(t, "dobry");
            return Ok(true);
        }
        self.zdrowie -= 16.0;
        self.nastroj -= 10.0;
        self.sb += 8.0;
        self.stat_dodaj("bojki_mo_przegrane", 1.0);
        self.log("Dostajesz pałką po plecach i lądujesz twarzą w kałuży. Kajdanki, suka, a na komendzie „ścieżka zdrowia” – za „czynną napaść na funkcjonariusza”.", "zly");
        Ok(false)
    }

    /// Some(true) – puścili, Some(false) – odmowa, None – zrezygnowałeś
    fn mo_lapowka(&mut self, powaga: f64, opis: &str) -> R<Option<bool>> {
        if self.gotowka < 50.0 && self.dolary < 5.0 {
            self.info("Kieszenie puste", "Sięgasz do kieszeni… pusto. Milicjant patrzy z politowaniem.")?;
            return Ok(None);
        }
        let kw = [Gra::zaokr(100.0 * self.idx_cen()), Gra::zaokr(300.0 * self.idx_cen()), Gra::zaokr(800.0 * self.idx_cen())];
        let mut opcje = vec![];
        let mut wart: Vec<(bool, f64)> = vec![];
        for k in kw { if self.gotowka >= k { opcje.push(format!("Wsuwam {} do dowodu", zl(k))); wart.push((false, k)); } }
        if self.dolary >= 10.0 { opcje.push(s("Wsuwam 10 $ do dowodu")); wart.push((true, 10.0)); }
        opcje.push(s("Jednak nie"));
        let t = format!("Sierżant rozgląda się na boki. Kapral udaje, że ogląda wystawę. Sprawa: {}.", opis);
        let i = self.wybor("„Może się jakoś dogadamy, panie władzo?”", &t, &opcje)?;
        if i < 0 || i as usize >= wart.len() { return Ok(None); }
        let (u, k) = wart[i as usize];
        let sila = (if !u { k / (60.0 * self.idx_cen()) } else { 10.0 * 1.2 }) / (powaga + 1.0);
        let p = 0.9f64.min(0.15 + sila * 0.18) * (if powaga >= 5.0 { 0.25 } else { 1.0 }) * (if self.stan_wojenny() { 0.6 } else { 1.0 });
        if !u { self.gotowka_zmien(-k); } else { self.dolary -= 10.0; }
        if self.los.random() < p {
            let t = format!("Banknot znika w kieszeni munduru. „No dobrze, obywatelu, tym razem pouczenie. Ale ja was zapamiętam”. Łapówka: {}.", if !u { zl(k) } else { s("10 $") });
            self.log(&t, "info");
            return Ok(Some(true));
        }
        self.log("„Przekupstwo funkcjonariusza?!” – sierżant chowa pieniądze jako „dowód rzeczowy”. Robi się bardzo źle.", "zly");
        Ok(Some(false))
    }

    fn mo_wyrok(&mut self, kontr: &Kontr, przyznal: bool) -> R {
        let klucze: Vec<String> = kontr.iter().map(|x| x.0.clone()).collect();
        let najg = kontr[0].0.clone();
        self.mo_konfiskata(&klucze);
        let ic = self.idx_cen();
        match najg.as_str() {
            "bibula" => {
                self.sb += 15.0;
                self.opozycja += 2.0;
                self.log("Bibuła trafia do worka z dowodami, a Twoje nazwisko – do notatki dla SB.", "zly");
                if self.stan_wojenny() && self.los.random() < 0.5 { self.mo_dolek(2, false)?; }
                let ic = self.idx_cen();
                self.mo_grzywna(3000.0 * ic * (if przyznal { 0.7 } else { 1.0 }), "rozpowszechnianie nielegalnych wydawnictw")
            }
            "material" => { self.reputacja -= 8.0; self.mo_grzywna(1800.0 * ic * (if przyznal { 0.7 } else { 1.0 }), "kradzież mienia społecznego") }
            "dolary" => self.mo_grzywna(2000.0 * ic * (if przyznal { 0.7 } else { 1.0 }), "nielegalny obrót dewizami"),
            "bimber" => self.mo_grzywna(1500.0 * ic * (if przyznal { 0.6 } else { 1.0 }), "nielegalny wyrób spirytusu"),
            _ => self.mo_grzywna(2000.0 * ic * (if przyznal { 0.6 } else { 1.0 }), "spekulacja"),
        }
    }

    fn mo_rewizja(&mut self, zlosc: f64) -> R {
        let kontr = self.mo_kontrabanda();
        let mut znalezione: Kontr = vec![];
        for x in kontr { if self.los.random() < 0.75 { znalezione.push(x); } }
        if znalezione.is_empty() {
            self.info("Rewizja", "Milicjant przetrząsa torbę: chleb, gazeta, siatka z cebulą. Nic. „Dobra, idźcie, obywatelu. I nie stójcie tak po ulicach”.")?;
            self.log("Rewizja na ulicy – nic nie znaleźli.", "info");
            return Ok(());
        }
        let lista: Vec<String> = znalezione.iter().map(|(_, o, _)| format!("• {}", o)).collect();
        let t = format!("Milicjant wyjmuje z torby:\n{}\n\n„No proszę, proszę. Co to jest, obywatelu?”", lista.join("\n"));
        let i = self.wybor("Rewizja", &t, &sv(&["Przyznaję się – to dla rodziny, na imieniny", "„Może się jakoś dogadamy?” (łapówka)", "„To nie moje! Ktoś mi podrzucił!”", "Wyrywam torbę i uciekam"]))?;
        if i == 0 {
            self.log("Przyznajesz się. Sierżant pisze protokół, kapral liczy butelki.", "info");
            self.mo_wyrok(&znalezione, true)?;
        } else if i == 1 {
            let r = self.mo_lapowka(znalezione[0].2 as f64 + zlosc, &znalezione[0].1.clone())?;
            if r == Some(true) {
                if ["dolary", "spekulacja", "bimber"].contains(&znalezione[0].0.as_str()) {
                    self.log("Część „dowodów” i tak znika – sierżant zabiera dwie flaszki „do analizy”.", "info");
                    for t in ["bimber", "wodka", "wyborowa"] { if self.ile(t) >= 1.0 { self.zabierz(t, 1.0); } }
                }
                return Ok(());
            }
            if r == Some(false) { self.mo_dolek(2, false)?; }
            self.mo_wyrok(&znalezione, false)?;
        } else if i == 2 {
            if self.los.random() < 0.12 + self.znajomosci / 400.0 {
                self.log("Sierżant długo patrzy Ci w oczy… „Dobra, zabieramy to, a wy znikajcie”. Konfiskata bez protokołu.", "info");
                let k: Vec<String> = znalezione.iter().map(|x| x.0.clone()).collect();
                self.mo_konfiskata(&k);
            } else {
                self.log("„Podrzucił?! A dowód też wam podrzucił?”. Kłamstwo tylko pogarsza sprawę.", "zly");
                self.mo_dolek(2, false)?;
                self.mo_wyrok(&znalezione, false)?;
            }
        } else if !self.mo_ucieczka(0.8)? {
            self.mo_dolek(2, false)?;
            self.mo_wyrok(&znalezione, false)?;
        } else {
            let k: Vec<String> = znalezione.iter().filter(|x| x.0 != "dolary").map(|x| x.0.clone()).collect();
            self.mo_konfiskata(&k);
            self.log("Torbę z towarem musisz porzucić w krzakach.", "zly");
        }
        Ok(())
    }

    pub fn mo_legitymowanie(&mut self, skad: &str) -> R {
        if self.nieobecny || self.funkcjonariusz() { return Ok(()); }
        let pij = self.mo_pijany();
        let godz = self.mo_godz_milicyjna();
        let obyw = self.p("Obywatelu", "Obywatelko");
        let mut wstep = if godz {
            format!("Z bramy wyłania się patrol: milicjant i żołnierz z kałasznikowem. „{}, godzina milicyjna! Przepustka jest?”. Latarka świeci Ci prosto w oczy.", obyw)
        } else if skad == "nysa" {
            format!("Przy krawężniku z piskiem hamuje niebiesko-biała Nysa. Wysiada dwóch milicjantów w czapkach z orzełkiem: „{}, kontrola. Dowód osobisty proszę”.", obyw)
        } else {
            format!("Dwóch milicjantów w szarych płaszczach zagradza Ci chodnik. Sierżant salutuje niedbale: „Sierżant Kowalczyk, MO. {}, dowód osobisty poproszę”.", obyw)
        };
        if pij { wstep += "\n\nKapral pociąga nosem: „Czuć coś, prawda, sierżancie?”."; }
        if self.mo_poszukiwany >= self.dzien { wstep += "\n\nMłodszy milicjant przygląda Ci się uważnie, jakby skądś Cię znał…"; }
        let mut opcje = sv(&["Grzecznie podaję dowód osobisty", "„A o co chodzi, panie władzo?” (pyskuję)", "Rzucam się do ucieczki"]);
        if self.partia { opcje.insert(1, s("Pokazuję legitymację partyjną PZPR")); }
        if !crate::zgodnosc() { opcje.push(s("Stawiam opór – na pięści!")); }
        let i = self.wybor("Legitymowanie – patrol MO", &wstep, &opcje)?;
        let akcja = opcje[(i.max(0) as usize).min(opcje.len() - 1)].clone();
        let mut zlosc = 0.0;
        if akcja.starts_with("Pokazuję legitymację") {
            if !godz && self.los.random() < 0.75 {
                self.log("Sierżant prostuje się: „Przepraszam, towarzyszu. Rutynowa kontrola. Miłego dnia”.", "dobry");
                return Ok(());
            }
            self.log("„Partia partią, a przepisy przepisami, towarzyszu”. Sierżant i tak bierze dowód.", "info");
        } else if akcja.starts_with("„A o co") {
            zlosc = 2.0;
            if self.los.random() < 0.45 { let ic = self.idx_cen(); self.mo_mandat(300.0 * ic, "niestosowne zachowanie wobec funkcjonariusza"); }
            self.log("„Mądrala się znalazł!” – sierżant czerwienieje. Teraz już na pewno sprawdzą wszystko.", "zly");
        } else if akcja.starts_with("Stawiam opór") {
            if self.mo_bojka()? { return Ok(()); }
            self.mo_dolek(3, false)?;
            let ic = self.idx_cen();
            self.mo_grzywna(2500.0 * ic, "czynna napaść na funkcjonariusza MO")?;
            let k: Vec<String> = self.mo_kontrabanda().into_iter().map(|x| x.0).collect();
            self.mo_konfiskata(&k);
            return Ok(());
        } else if akcja.starts_with("Rzucam") {
            if self.mo_ucieczka(1.0)? { return Ok(()); }
            self.mo_dolek(2, false)?;
            let ic = self.idx_cen();
            self.mo_grzywna(1500.0 * ic, "ucieczka przed kontrolą, czynna napaść… „i co tam jeszcze wpiszemy”")?;
            let k: Vec<String> = self.mo_kontrabanda().into_iter().map(|x| x.0).collect();
            self.mo_konfiskata(&k);
            return Ok(());
        }
        // --- dowód w ręku milicjanta
        if self.mo_poszukiwany >= self.dzien && self.los.random() < 0.6 {
            self.info("„A, to wy!”", "Sierżant porównuje dowód z kartką w notesie. „To wy nam niedawno zwialiście. No to teraz pojedziemy na komendę”.")?;
            self.mo_poszukiwany = 0;
            self.mo_dolek(2, false)?;
            let ic = self.idx_cen();
            return self.mo_grzywna(1200.0 * ic, "ucieczka przed kontrolą");
        }
        if godz {
            let i = self.wybor("Godzina milicyjna", "Przepustki nie masz. „No to co, obywatelu, jedziemy na komendę?”",
                &sv(&["Tłumaczę, że wracam z drugiej zmiany", "„Może się jakoś dogadamy?” (łapówka)", "Uciekam przez podwórka"]))?;
            if i == 0 && self.los.random() < 0.35 + (if self.dzis_praca { 0.25 } else { 0.0 }) {
                self.log("Żołnierz kiwa głową: „Prosto do domu. Jak was jeszcze raz zobaczę – dołek”.", "info");
                return Ok(());
            }
            if i == 1 {
                if self.mo_lapowka(3.0, "naruszenie godziny milicyjnej")? == Some(true) { return Ok(()); }
            } else if i == 2 && self.mo_ucieczka(0.7)? {
                return Ok(());
            }
            self.mo_dolek(2, false)?;
            let ic = self.idx_cen();
            return self.mo_grzywna(2500.0 * ic, "naruszenie godziny milicyjnej");
        }
        if pij {
            let i = self.wybor("„Obywatel pił?”", "Sierżant każe Ci chuchnąć i przejść po krawężniku.",
                &sv(&["Idę po krawężniku najprościej, jak umiem", "„Ja? Jedno piwko, panie władzo…”", "„Może się jakoś dogadamy?” (łapówka)"]))?;
            if i == 0 && self.los.random() < 0.4 {
                self.log("Jakimś cudem przechodzisz po krawężniku. „Do domu, obywatelu, i to już!”.", "info");
                return Ok(());
            }
            if i == 2 {
                if self.mo_lapowka(1.0, "nietrzeźwość w miejscu publicznym")? == Some(true) { return Ok(()); }
            } else if i == 1 && self.los.random() < 0.15 {
                let ic = self.idx_cen();
                self.mo_mandat(200.0 * ic, "zakłócanie porządku");
                return Ok(());
            }
            self.mo_izba();
            return Ok(());
        }
        let p_rew = 0.25 + zlosc * 0.2 + self.sb / 200.0 + (if self.stan_wojenny() { 0.2 } else { 0.0 });
        if self.los.random() < p_rew { return self.mo_rewizja(zlosc); }
        self.uplyw(0.25);
        self.log("Sierżant spisuje dane do notesu, oddaje dowód: „Można iść”. Serce wali jak młot.", "info");
        Ok(())
    }

    pub fn mo_rozmowa(&mut self) -> R {
        if self.funkcjonariusz() { return Ok(()); }
        if self.mo_pijany() || self.mo_godz_milicyjna() { return self.mo_legitymowanie("patrol"); }
        let i = self.wybor("Rozmowa z milicjantem", "Dwóch milicjantów stoi przy krawężniku. Sierżant wsadził kciuki za pas, kapral żuje zapałkę. „Słucham, obywatelu?”",
            &sv(&["Pytam o drogę", "Pytam, co słychać na mieście", "Opowiadam dowcip o milicjantach", "Zgłaszam, że sąsiad pędzi bimber (donos)", "Pytam, czy przyjmują do milicji", "Nic, tylko mówię „dzień dobry”"]))?;
        self.uplyw(0.25);
        match i {
            0 => {
                let x = self.los.wybierz_kopie(&d().DROGA);
                let t = format!("Milicjant o drogę: {}", x);
                self.log(&t, "info");
                if self.los.random() < 0.15 { return self.mo_legitymowanie("patrol"); }
            }
            1 => {
                let x = self.los.wybierz_kopie(&d().PLOTKI_MO);
                let t = format!("Sierżant ścisza głos: {}", x);
                self.log(&t, "info");
                self.znajomosci += 1.0;
            }
            2 => {
                let dw = self.los.wybierz_kopie(&d().DOWCIPY_MO);
                let r = self.los.random();
                if r < 0.3 {
                    self.nastroj += 5.0; self.znajomosci += 2.0;
                    let t = format!("Opowiadasz: „{}”. Kapral parska śmiechem, sierżant udaje, że nie słyszał. Uff.", dw);
                    self.log(&t, "dobry");
                } else if r < 0.75 {
                    let t = format!("Opowiadasz: „{}”. Cisza. Sierżant wyciąga bloczek mandatowy.", dw);
                    self.log(&t, "zly");
                    let ic = self.idx_cen();
                    self.mo_mandat(400.0 * ic, "znieważenie funkcjonariusza na służbie");
                } else {
                    let t = format!("Opowiadasz: „{}”. „Ach tak? To poproszę dowód, dowcipnisiu”.", dw);
                    self.log(&t, "zly");
                    return self.mo_legitymowanie("patrol");
                }
            }
            3 => {
                let j = self.wybor("Donos", "Sierżant wyjmuje notes: „Nazwisko sąsiada? Numer mieszkania?”. Kapral patrzy na Ciebie z ukosa.",
                    &sv(&["Podaję nazwisko i numer mieszkania", "Rozmyślam się – „może mi się wydawało”"]))?;
                if j == 0 {
                    self.mo_donosy += 1;
                    self.sb -= 3.0; self.reputacja -= 4.0; self.nastroj -= 6.0;
                    self.log("Sierżant notuje. Za tydzień u sąsiada będzie nalot – a na klatce szybko wszyscy zgadną, kto doniósł.", "zly");
                } else {
                    self.log("„No to po co zawracacie głowę?” – milicjant chowa notes.", "info");
                }
            }
            4 => self.log("„Do milicji zawsze przyjmiemy! Mieszkanie służbowe, przydział na mięso, mundur za darmo. Ale bez polecenia z Komendy czy partii papierów nie przyjmą. Zadbajcie o układy, obywatelu – flaszka dla dyżurnego, list z POP, przysługa dla kogoś z kadr” – zachęca sierżant. (Podanie złożysz w Urzędach.)", "info"),
            _ => self.log("„Dzień dobry, panie władzo”. Milicjant dotyka daszka czapki. Idziesz dalej.", "info"),
        }
        Ok(())
    }
}

#[cfg(test)]
mod testy {
    use super::*;
    use crate::los::Los;

    fn gra(odp: &[i64], ziarno: u64) -> Gra {
        let mut g = Gra::nowa("Jan Testowy", "M", "Radom", false, Los::nowy(ziarno), Ui { bot: true, ..Default::default() }).unwrap();
        g.ui = Ui { odp: odp.iter().map(|&x| Some(x)).collect(), i: 0, bot: false };
        g
    }

    #[test]
    fn bojka_pytanie() {
        let mut g = gra(&[3], 7);
        match g.mo_legitymowanie("patrol") {
            Err(Potrzeba(p)) => {
                assert_eq!(p["typ"], "walka");
                assert_eq!(p["wrog"]["typ"], "mo");
                let z = p["gracz"]["zycie"].as_i64().unwrap();
                assert!((50..=100).contains(&z), "życie gracza {}", z);
                assert!(p["wrog"]["sila"].as_f64().unwrap() >= 1.0);
            }
            Ok(()) => panic!("powinno paść pytanie o walkę"),
        }
    }

    #[test]
    fn bojka_wygrana() {
        let mut g = gra(&[3, 80], 7);
        let d0 = g.dzien;
        g.mo_legitymowanie("patrol").unwrap();
        assert_eq!(g.dzien, d0, "bez dołka");
        assert_eq!(g.mo_poszukiwany, d0 + 21);
        assert_eq!(g.stat_v("bojki_mo_wygrane"), 1.0);
    }

    #[test]
    fn bojka_przegrana() {
        let mut g = gra(&[3, 0], 7);
        g.gotowka_zmien(100000.0);
        let d0 = g.dzien; let z0 = g.zdrowie;
        g.mo_legitymowanie("patrol").unwrap();
        assert!(g.dzien >= d0 + 3, "dołek: {} -> {}", d0, g.dzien);
        assert!(g.zdrowie < z0);
        assert_eq!(g.stat_v("bojki_mo_przegrane"), 1.0);
    }

    #[test]
    fn zlapany_po_ucieczce_moze_sie_bic() {
        // szukamy ziarna, przy którym ucieczka się nie udaje – wtedy pada pytanie „Złapany!”
        let mut widziane = false;
        for z in 1..60 {
            let mut g = gra(&[2], z);
            if let Err(Potrzeba(p)) = g.mo_legitymowanie("patrol") {
                if p["tytul"] == "Złapany!" { widziane = true; assert_eq!(p["opcje"][1], "Wyrywam się i staję do walki!"); break; }
            }
        }
        assert!(widziane);
    }
}
