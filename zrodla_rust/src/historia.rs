//! Wydarzenia historyczne 1976–1989.

use crate::gra::*;
use crate::narz::*;

impl Gra {
    pub fn news(&mut self, tytul: &str, tekst: &str, nastr: f64, okno: bool) -> R {
        self.nastroj += nastr;
        let t = format!("★ {}: {}", tytul, tekst);
        self.log(&t, "event");
        if okno && !self.nieobecny { self.info(tytul, tekst)?; }
        Ok(())
    }

    /// pytanie historyczne – jeśli gracza nie ma (wyjazd), zwraca None
    pub fn pytaj(&mut self, tytul: &str, tekst: &str, opcje: &[&str]) -> R<Option<i64>> {
        if self.nieobecny {
            let t = format!("★ {}: {}", tytul, tekst);
            self.log(&t, "event");
            return Ok(None);
        }
        Ok(Some(self.wybor(tytul, tekst, &sv(opcje))?))
    }

    pub fn historyczne(&mut self) -> R {
        let dd = self.data();
        match (dd.y, dd.m, dd.d) {
            (1976, 2, 10) => self.news("Nowelizacja konstytucji", "Sejm wpisuje do konstytucji kierowniczą rolę PZPR i przyjaźń ze Związkiem Radzieckim. Intelektualiści protestowali listami – bez skutku.", -1.0, false),
            (1976, 6, 24) => self.h_zapowiedz76(),
            (1976, 6, 25) => self.h_czerwiec76(),
            (1976, 7, 30) => self.news("Złoto w Montrealu!", "Polscy siatkarze mistrzami olimpijskimi! Dzień wcześniej Irena Szewińska wygrała bieg na 400 m z rekordem świata.", 6.0, false),
            (1976, 8, 12) => self.news("Kartki na cukier", "Wprowadzono „bony towarowe” na cukier – 2 kg na osobę miesięcznie. Pierwszy raz od lat 50. wracają kartki.", -3.0, true),
            (1976, 9, 23) => {
                self.news("Powstaje KOR", "Intelektualiści zakładają Komitet Obrony Robotników, by pomagać represjonowanym z Radomia i Ursusa.", 0.0, false)?;
                if self.opozycja > 5.0 { self.dodaj("bibula", 1.0); }
                Ok(())
            }
            (1978, 10, 16) => self.news("Habemus papam!", "Kardynał Karol Wojtyła z Krakowa został wybrany na papieża – przyjął imię Jan Paweł II. Ludzie płaczą ze wzruszenia na ulicach, biją dzwony.", 12.0, true),
            (1978, 12, 30) => {
                self.flagi.push(s("zima"));
                self.news("Zima stulecia", "Śnieżyce i mróz do −30°C. Pociągi stoją, węgiel zamarza na hałdach, elektrownie wyłączają prąd całym dzielnicom. Na kilka tygodni kraj staje.", -5.0, true)
            }
            (1979, 6, 2) => self.h_pielgrzymka79(),
            (1980, 7, 1) => self.news("Podwyżki cen mięsa", "Po cichu podniesiono ceny mięsa w sklepach komercyjnych i bufetach zakładowych. W Lublinie i innych miastach zaczynają się strajki.", -3.0, false),
            (1980, 7, 30) => self.news("Igrzyska w Moskwie", "Władysław Kozakiewicz wygrywa skok o tyczce z rekordem świata i pokazuje gwiżdżącej publiczności słynny gest. Cała Polska się śmieje.", 6.0, false),
            (1980, 8, 14) => self.h_stocznia(),
            (1980, 8, 26) => self.h_strajk_solidarnosciowy(),
            (1980, 8, 31) => self.news("Porozumienia Sierpniowe!", "Rząd podpisuje porozumienie ze strajkującymi: wolne związki zawodowe, prawo do strajku, transmisje mszy w radiu. Wałęsa podpisuje wielkim długopisem.", 14.0, true),
            (1980, 9, 17) => self.h_solidarnosc(),
            (1981, 3, 27) => {
                if self.solidarnosc {
                    self.nastroj += 3.0;
                    self.log("Czterogodzinny strajk ostrzegawczy w całym kraju po pobiciu działaczy w Bydgoszczy. Stoisz z biało-czerwoną opaską przy maszynie.", "event");
                    Ok(())
                } else {
                    self.news("Strajk ostrzegawczy", "Cała Polska staje na 4 godziny po wydarzeniach bydgoskich.", 0.0, false)
                }
            }
            (1981, 4, 1) => self.news("Kartki na mięso", "Od dziś mięso i wędliny tylko na kartki. Przydział: ok. 2,5 kg na osobę miesięcznie (górnicy więcej – kartka „G”).", -4.0, true),
            (1981, 7, 30) => self.news("Marsze głodowe", "W Łodzi tysiące kobiet z dziećmi przechodzą ulicami w marszu głodowym. Półki puste, kolejki całodobowe.", -3.0, false),
            (1981, 12, 13) => self.h_stan_wojenny(),
            (1981, 12, 14) => self.h_strajk_wujek(),
            (1981, 12, 16) => self.h_wujek(),
            (1982, 2, 1) => self.news("Wielka podwyżka cen", "Ceny żywności rosną średnio o ponad 200%, opału i energii o 170%. Pensje dostają „rekompensatę”, ale nie nadążają.", -8.0, true),
            (1982, 5, 3) | (1982, 8, 31) => self.h_demonstracja(),
            (1982, 7, 10) => self.news("Brąz na Mundialu!", "Polska pokonuje Francję 3:2 i zdobywa trzecie miejsce na mistrzostwach świata w Hiszpanii. Boniek, Lato, Smolarek – bohaterowie narodu!", 10.0, true),
            (1982, 10, 8) => {
                self.solidarnosc = false;
                self.news("Delegalizacja „Solidarności”", "Sejm uchwala nową ustawę o związkach zawodowych – „Solidarność” przestaje legalnie istnieć. Działa dalej w podziemiu.", -5.0, true)
            }
            (1982, 12, 31) => self.news("Zawieszenie stanu wojennego", "Od jutra stan wojenny zostaje zawieszony. Większość internowanych wypuszczono przed świętami.", 3.0, false),
            (1983, 6, 16) => self.news("Druga pielgrzymka Jana Pawła II", "Papież znów w Polsce – na mszach tłumy z transparentami „Solidarności”. Spotyka się też z Lechem Wałęsą.", 8.0, false),
            (1983, 7, 22) => self.news("Zniesienie stanu wojennego", "Stan wojenny zostaje formalnie zniesiony, ogłoszono amnestię. Paszporty znów można składać.", 3.0, true),
            (1983, 10, 5) => self.news("Pokojowy Nobel dla Wałęsy", "Lech Wałęsa otrzymuje Pokojową Nagrodę Nobla. Do Oslo pojedzie po nią żona Danuta.", 6.0, false),
            (1984, 10, 19) => self.news("Porwanie księdza Popiełuszki", "Funkcjonariusze SB uprowadzili ks. Jerzego Popiełuszkę, kapelana robotników, który odprawiał Msze za Ojczyznę. Cała Polska modli się o jego powrót.", -4.0, true),
            (1984, 10, 30) => {
                self.opozycja += 3.0;
                self.news("Śmierć księdza Jerzego", "Ciało ks. Popiełuszki wyłowiono z zalewu na Wiśle pod Włocławkiem. Na pogrzeb przyjdą setki tysięcy ludzi.", -10.0, true)
            }
            (1986, 4, 29) => self.h_czarnobyl(),
            (1986, 9, 11) => self.news("Amnestia", "Na mocy amnestii wychodzą na wolność wszyscy więźniowie polityczni.", 4.0, false),
            (1987, 6, 8) => self.news("Trzecia pielgrzymka", "Jan Paweł II w Gdańsku mówi do robotników o „Solidarności”. Władza zgrzyta zębami.", 7.0, false),
            (1987, 11, 29) => self.h_referendum(),
            (1988, 2, 1) => self.news("Podwyżki 1988", "Ceny rosną średnio o 40%, żywność jeszcze bardziej. Inflacja rozpędza się.", -6.0, false),
            (1988, 8, 22) => self.h_strajki88(),
            (1988, 11, 30) => self.news("Debata w telewizji", "Lech Wałęsa w telewizyjnej debacie z szefem OPZZ Alfredem Miodowiczem. Wałęsa wypada świetnie – miliony przed telewizorami.", 5.0, false),
            (1989, 2, 6) => self.news("Okrągły Stół", "W Pałacu Namiestnikowskim zasiadają do rozmów władza i opozycja.", 4.0, true),
            (1989, 4, 5) => self.news("Porozumienia Okrągłego Stołu", "Legalizacja „Solidarności”, częściowo wolne wybory do Sejmu i całkowicie wolne do nowego Senatu.", 5.0, false),
            (1989, 5, 8) => self.news("„Gazeta Wyborcza”", "Wychodzi pierwszy numer „Gazety Wyborczej” – pierwszego legalnego dziennika opozycji.", 2.0, false),
            (1989, 6, 4) => self.h_wybory(),
            (1989, 8, 1) => self.news("Urynkowienie cen żywności", "Wczoraj zniesiono ostatnie kartki na mięso, dziś ceny żywności zostają uwolnione. Mięso drożeje kilkakrotnie, ale półki zaczynają się zapełniać.", -5.0, true),
            (1989, 8, 24) => self.news("Pierwszy niekomunistyczny premier", "Sejm wybiera Tadeusza Mazowieckiego na premiera – pierwszego niekomunistycznego szefa rządu w bloku wschodnim.", 8.0, true),
            (1989, 12, 29) => self.news("Rzeczpospolita Polska", "Sejm zmienia konstytucję: znika „kierownicza rola partii”, a państwo znów nazywa się Rzeczpospolita Polska. Przygotuj się na plan Balcerowicza…", 6.0, true),
            _ => Ok(()),
        }
    }

    fn h_zapowiedz76(&mut self) -> R {
        let i = self.pytaj("Zapowiedź podwyżek!", "Premier ogłasza w Sejmie podwyżki od poniedziałku: mięso o 69%, cukier o 100%, masło o 33%. W sklepach natychmiast tłumy – ludzie wykupują cukier i mąkę.",
            &["Lecę robić zapasy po starych cenach (3 h w kolejkach)", "Nie panikuję"])?;
        self.nastroj -= 5.0;
        if i == Some(0) && self.ma_czas(3.0) {
            self.uplyw(3.0);
            self.dodaj("cukier", 4.0); self.dodaj("maka", 3.0);
            self.gotowka_zmien(-(4.0 * 10.5 + 27.0));
            self.log("Wracasz z 4 kg cukru i 3 kg mąki. Szafki pękają w szwach.", "dobry");
        }
        Ok(())
    }

    fn h_czerwiec76(&mut self) -> R {
        if self.miasto == "Radom" && !self.nieobecny && !self.sluzba() {
            let i = self.wybor("Radom, 25 czerwca 1976", "Rano w „Łuczniku” staje produkcja. Załoga wychodzi z hal i maszeruje pod gmach Komitetu Wojewódzkiego PZPR. Ludzie krzyczą, że nie stać ich na nowe ceny. Koledzy wołają Cię ze sobą.",
                &sv(&["Idę z załogą pod Komitet", "Zostaję w zakładzie / wracam do domu"]))?;
            if i == 0 {
                self.opozycja += 15.0; self.nastroj += 5.0;
                if self.los.random() < 0.45 {
                    self.zdrowie -= 30.0; self.sb += 40.0; self.nastroj -= 20.0;
                    self.zatrudniony = false; self.bezrobotny_od = Some(self.dzien);
                    self.info("Zatrzymanie", "Wieczorem zatrzymuje Cię milicja. Na komendzie przechodzisz „ścieżkę zdrowia” – szpaler funkcjonariuszy z pałkami. Po kilku dniach wypuszczają, ale w zakładzie czeka już dyscyplinarne zwolnienie.")?;
                    self.log("Zwolnienie dyscyplinarne za udział w „wydarzeniach radomskich”.", "zly");
                    return self.przewin(3, "wiezienie");
                }
                self.log("Udaje Ci się wrócić do domu przed łapankami. Pod Komitetem płonęło…", "info");
            }
            self.log("Wieczorem premier odwołuje podwyżki w telewizji. Ale represje dopiero się zaczynają.", "event");
            Ok(())
        } else {
            let extra = if self.miasto == "Warszawa" { " W Ursusie robotnicy zatrzymali pociągi na torach." } else { "" };
            let t = format!("Fala protestów przeciw podwyżkom. Wieczorem rząd odwołuje podwyżki, a uczestników czekają represje.{}", extra);
            self.news("Strajki w Radomiu, Ursusie i Płocku", &t, -2.0, true)
        }
    }

    fn h_pielgrzymka79(&mut self) -> R {
        let i = self.pytaj("Papież w Polsce!", "Jan Paweł II przyjeżdża do Ojczyzny. Na placu Zwycięstwa w Warszawie mówi o Duchu, który „odnowi oblicze ziemi – tej ziemi”. Jedziesz na mszę?",
            &["Jadę na mszę z papieżem (cały dzień)", "Oglądam fragmenty w telewizji"])?;
        if i == Some(0) {
            if self.dzis_praca && self.urlop > 0 { self.urlop -= 1; }
            self.godzina = KONIEC_DNIA;
            self.nastroj += 18.0; self.opozycja += 3.0;
            self.log("Milion ludzi i ani jednego milicjanta w tłumie – porządku pilnują sami wierni. Czujesz, że coś się zmienia.", "dobry");
        } else {
            self.nastroj += 6.0;
        }
        Ok(())
    }

    fn h_stocznia(&mut self) -> R {
        if self.miasto == "Gdańsk" && !self.nieobecny && !self.sluzba() {
            let i = self.wybor("Strajk w Stoczni!", "Rano na wydziałach staje praca – chodzi o zwolnioną suwnicową Annę Walentynowicz. Elektryk Lech Wałęsa przeskakuje przez płot i staje na czele strajku. Brama nr 2 zamknięta, na niej kwiaty i obraz Matki Boskiej.",
                &sv(&["Zostaję w stoczni – strajk okupacyjny", "Wracam do domu"]))?;
            if i == 0 {
                self.opozycja += 20.0; self.nastroj += 10.0; self.sb += 10.0;
                self.log("Spisz na styropianie. Ludzie z miasta podają jedzenie przez płot.", "event");
                return self.przewin(16, "strajk");
            }
        }
        self.news("Strajk w Stoczni Gdańskiej", "Stocznia im. Lenina staje. Strajkujący spisują 21 postulatów – z wolnymi związkami zawodowymi na czele. Strajki rozlewają się po całym Wybrzeżu.", 2.0, true)
    }

    fn h_strajk_solidarnosciowy(&mut self) -> R {
        if self.miasto == "Gdańsk" || !self.zatrudniony || self.sluzba() { return Ok(()); }
        let t = format!("W Twoim zakładzie ({}) koledzy zakładają komitet strajkowy na wzór Wybrzeża. Zbierają podpisy pod poparciem dla stoczniowców.", self.zaklad);
        let i = self.pytaj("Strajk solidarnościowy", &t, &["Podpisuję i strajkuję", "Nie mieszam się"])?;
        if i == Some(0) { self.opozycja += 8.0; self.nastroj += 6.0; self.reputacja -= 3.0; self.sb += 3.0; }
        else if i == Some(1) { self.nastroj -= 2.0; }
        Ok(())
    }

    fn h_solidarnosc(&mut self) -> R {
        self.news("NSZZ „Solidarność”", "Powstaje Niezależny Samorządny Związek Zawodowy „Solidarność”. W ciągu kilku miesięcy zapisze się do niego prawie 10 milionów ludzi.", 3.0, false)?;
        if self.zatrudniony && !self.solidarnosc && !self.sluzba() {
            let i = self.pytaj("„Solidarność” w zakładzie", "W zakładzie powstaje komisja „Solidarności”. Zapisujesz się?", &["Zapisuję się!", "Jeszcze się zastanowię"])?;
            if i == Some(0) { self.zapisz_solidarnosc(); }
        }
        Ok(())
    }

    fn h_stan_wojenny(&mut self) -> R {
        self.nastroj -= 15.0;
        let tekst = "O 6 rano zamiast „Teleranka” na ekranie gen. Wojciech Jaruzelski ogłasza wprowadzenie stanu wojennego. Na ulicach czołgi i koksowniki, telefony głuche, granice zamknięte, godzina policyjna od 22:00. W nocy internowano tysiące działaczy „Solidarności”.";
        let t = format!("★ Stan wojenny: {}", tekst);
        self.log(&t, "event");
        if self.nieobecny { return Ok(()); }
        if self.zolnierz() { return self.stan_wojenny_zolnierz(tekst); }
        if self.funkcjonariusz() { return self.stan_wojenny_mo(tekst); }
        self.info("13 grudnia 1981 – STAN WOJENNY", tekst)?;
        let mut p = 0.0;
        if self.solidarnosc { p = 0.85f64.min(((self.opozycja - 15.0) / 50.0).max(0.0)); }
        else if self.opozycja > 25.0 { p = 0.6f64.min((self.opozycja - 25.0) / 60.0); }
        if self.los.random() < p {
            let a = D(1982, 12, 23) - self.dzien;
            let dni = a.min(self.los.randint(90, 330));
            self.info("Internowanie", "O świcie łomot do drzwi: „Milicja, otwierać!”. Dostajesz decyzję o internowaniu. Trafiasz do ośrodka odosobnienia – barak, drut kolczasty, cenzurowane listy.")?;
            self.sb += 20.0;
            self.przewin(dni, "internowanie")?;
            if self.los.random() < 0.4 {
                self.zatrudniony = false; self.bezrobotny_od = Some(self.dzien);
                self.log("Po zwolnieniu z internowania okazuje się, że w zakładzie już na Ciebie nie czekają.", "zly");
            }
            self.log("Wracasz z internowania. Rodzina płacze na Twój widok.", "event");
        }
        Ok(())
    }

    fn h_strajk_wujek(&mut self) -> R {
        if self.miasto != "Katowice" || !self.zatrudniony || self.sluzba() { return Ok(()); }
        let i = self.pytaj("Strajk w kopalni", "Po aresztowaniu przewodniczącego komisji zakładowej górnicy z „Wujka” ogłaszają strajk. Zostajesz w kopalni?", &["Zostaję z chłopakami", "Wracam do domu"])?;
        self.strajk_wujek = i == Some(0);
        if i == Some(0) { self.opozycja += 10.0; }
        Ok(())
    }

    fn h_wujek(&mut self) -> R {
        if self.funkcjonariusz() { return self.wujek_mo(); }
        if self.miasto == "Katowice" && self.strajk_wujek {
            self.strajk_wujek = false;
            let mut txt = s("Do kopalni wkraczają czołgi i ZOMO, pluton specjalny otwiera ogień. Ginie dziewięciu górników.");
            if self.los.random() < 0.35 {
                self.zdrowie -= 35.0;
                txt += " Ty zostajesz ranny – kilka tygodni spędzasz w szpitalu.";
                self.info("Pacyfikacja kopalni „Wujek”", &txt)?;
                self.przewin(21, "szpital")?;
            } else {
                let t = format!("{} Ty cudem wychodzisz bez szwanku.", txt);
                self.info("Pacyfikacja kopalni „Wujek”", &t)?;
            }
            self.nastroj -= 25.0; self.sb += 25.0; self.opozycja += 15.0;
            if self.los.random() < 0.5 {
                self.zatrudniony = false; self.bezrobotny_od = Some(self.dzien);
                self.log("Dyrekcja zwalnia „prowodyrów” – jesteś na liście.", "zly");
            }
            return Ok(());
        }
        self.news("Pacyfikacja kopalni „Wujek”", "Podczas pacyfikacji strajku w kopalni „Wujek” w Katowicach od kul ginie dziewięciu górników.", -8.0, true)
    }

    fn h_demonstracja(&mut self) -> R {
        let nazwa = if self.data().m == 5 { "3 Maja" } else { "rocznicy Porozumień Sierpniowych" };
        if self.opozycja < 10.0 {
            let t = format!("W wielu miastach demonstracje w dniu {}. ZOMO używa armatek wodnych i gazu łzawiącego.", nazwa);
            return self.news("Demonstracje", &t, -1.0, false);
        }
        let t = format!("Podziemie wzywa do demonstracji w dniu {}. Ludzie zbierają się po mszy, ktoś rozwija transparent „Solidarność walczy”.", nazwa);
        let i = self.pytaj("Demonstracja", &t, &["Idę na demonstrację", "Zostaję w domu"])?;
        if i != Some(0) { return Ok(()); }
        self.opozycja += 10.0; self.nastroj += 4.0; self.sb += 15.0;
        self.godzina = KONIEC_DNIA.min(self.godzina + 4.0);
        let r = self.los.random();
        if r < 0.3 {
            self.zdrowie -= 15.0;
            self.log("ZOMO szarżuje – dostajesz pałką, gaz łzawiący pali oczy. Uciekasz bramami.", "zly");
        } else if r < 0.5 {
            let kara = Gra::zaokr(5000.0 * self.idx_cen());
            let x = self.gotowka.min(kara);
            self.gotowka_zmien(-x);
            let t = format!("Zatrzymanie! 48 godzin w areszcie, potem kolegium ds. wykroczeń: grzywna {}.", zl(kara));
            self.log(&t, "zly");
            self.przewin(2, "wiezienie")?;
        } else {
            self.log("Skandujecie „Solidarność!” zanim nadjadą suki ZOMO. Udaje się uciec.", "dobry");
        }
        Ok(())
    }

    fn h_czarnobyl(&mut self) -> R {
        let i = self.pytaj("Chmura z Czarnobyla", "Wczoraj radio przyznało, że w elektrowni atomowej w Czarnobylu była awaria. Nad Polską przechodzi radioaktywna chmura. W przychodniach i szkołach rozdają płyn Lugola – głównie dzieciom.",
            &["Idę do przychodni wypić Lugola (1 h)", "Nie wierzę w te bajki – zostaję w domu"])?;
        self.nastroj -= 4.0;
        if i == Some(0) && self.ma_czas(1.0) {
            self.uplyw(1.0);
            self.zdrowie += 2.0;
            self.log("Paskudny w smaku, ale spokojniej się śpi.", "info");
        }
        Ok(())
    }

    fn h_referendum(&mut self) -> R {
        let i = self.pytaj("Referendum", "Władza pyta w referendum o poparcie dla „radykalnego uzdrowienia gospodarki” (czytaj: podwyżek) i „demokratyzacji”. Podziemie wzywa do bojkotu.",
            &["Głosuję „tak”", "Głosuję „nie”", "Bojkotuję"])?;
        if i == Some(2) {
            self.opozycja += 2.0;
            if self.partia { self.reputacja -= 3.0; }
        }
        self.log("Wyniki: za mało głosów „tak” wśród uprawnionych – rząd przegrywa referendum.", "event");
        Ok(())
    }

    fn h_strajki88(&mut self) -> R {
        if (self.miasto == "Gdańsk" || self.miasto == "Katowice") && self.zatrudniony {
            let i = self.pytaj("Strajki 1988", "Młodzi robotnicy strajkują – żądają legalizacji „Solidarności”. W Twoim zakładzie też stoją.", &["Dołączam", "Pracuję dalej"])?;
            if i == Some(0) { self.opozycja += 8.0; self.reputacja -= 5.0; self.nastroj += 4.0; }
            Ok(())
        } else {
            self.news("Fala strajków", "Strajki w kopalniach i stoczniach – władza zaczyna rozmawiać z Wałęsą.", 1.0, false)
        }
    }

    fn h_wybory(&mut self) -> R {
        let i = self.pytaj("Wybory 4 czerwca 1989", "Pierwsze częściowo wolne wybory. Na plakatach kandydaci „Solidarności” zdjęci z Lechem Wałęsą, na mieście plakat z szeryfem „W samo południe”. Idziesz głosować?",
            &["Głosuję na kandydatów Komitetu Obywatelskiego", "Głosuję na kandydatów koalicji rządowej", "Nie idę głosować"])?;
        if i == Some(0) { self.nastroj += 4.0; }
        if !crate::zgodnosc() && (i == Some(0) || i == Some(1)) && !self.flaga("glosowal_89") { self.flagi.push(s("glosowal_89")); }
        self.log("Wynik: Komitet Obywatelski „Solidarność” zdobywa (po drugiej turze) wszystkie 161 mandatów, o które mógł walczyć w Sejmie, i 99 na 100 miejsc w Senacie.", "event");
        self.nastroj += 6.0;
        Ok(())
    }
}
