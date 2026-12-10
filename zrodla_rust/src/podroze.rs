//! Podróże do innych miast (dodatek do wersji 3D).

use crate::akcje::{pierw_s, Lista};
use crate::dane::{d, tow};
use crate::gra::*;
use crate::narz::*;
use std::rc::Rc;

fn km(a: &str, b: &str) -> f64 {
    for (para, v) in &d().KM { if (para[0] == a && para[1] == b) || (para[0] == b && para[1] == a) { return *v; } }
    300.0
}
fn pociag(a: &str, b: &str) -> String {
    for (para, v) in &d().POCIAGI { if (para[0] == a && para[1] == b) || (para[0] == b && para[1] == a) { return v.clone(); } }
    s("pospieszny")
}
fn czas_jazdy(a: &str, b: &str) -> f64 { py_round_n(km(a, b) / 68.0 + 0.3, 1) }
fn miejsc(m: &str) -> String { d().MIEJSC[m].clone() }
fn miejsc_w(m: &str) -> String { d().MIEJSC_W[m].clone() }

impl Gra {
    pub fn gdzie(&self) -> String { self.w_podrozy.clone().unwrap_or_else(|| self.miasto.clone()) }
    fn bilet(&self, a: &str, b: &str) -> f64 { Gra::zaokr((12.0 + km(a, b) * 0.2) * self.idx_cen()) }
    fn blokada_podrozy(&self) -> String {
        if self.stan_wojenny() && self.dzien < D(1982, 2, 1) { return s("stan wojenny – na wyjazd poza województwo potrzebna przepustka"); }
        if self.nieobecny { return s("jesteś w drodze"); }
        s("")
    }

    pub fn akcje_podroze(&self, l: &mut Lista) {
        let m = self.w_podrozy.clone();
        if let Some(m) = &m {
            for a in l.l.iter_mut() {
                if !a.ok { continue; }
                let n = a.nazwa.as_str();
                let st = |p: &[&str]| p.iter().any(|x| n.starts_with(x));
                let zaw = |p: &[&str]| p.iter().any(|x| n.contains(x));
                if (a.zak == "Dom" && !st(&["Rzuć", "Zapal", "Zażyj"])) || a.zak == "Praca" || a.zak == "Wyjazdy"
                    || (a.zak == "Urzędy" && !zaw(&["PKO", "Lotk", "Pewex", "Giełda", "Przychodnia"]))
                    || (a.zak == "Zakupy" && st(&["Apel", "Wyprawa"]))
                    || (a.zak == "Miasto" && st(&["Randka", "Oświadczyny", "Wesele", "Odwiedź"])) {
                    a.ok = false;
                    a.powod = format!("jesteś {}", miejsc_w(m));
                }
            }
        }
        let skad = self.gdzie();
        let blok = self.blokada_podrozy();
        let cele: Vec<String> = if m.is_some() { vec![self.miasto.clone()] } else { d().MIASTA.keys().filter(|c| **c != self.miasto).cloned().collect() };
        for cel in cele {
            let cz = czas_jazdy(&skad, &cel);
            let cena = self.bilet(&skad, &cel);
            let nazwa = if m.is_some() { format!("Powrót pociągiem do {}", miejsc(&cel)) } else { format!("Pociąg do {}", miejsc(&cel)) };
            let c2 = cel.clone();
            l.a("Wyjazdy", &nazwa, &format!("{} h • {}", h_txt(cz), zl(cena)), Rc::new(move |g: &mut Gra| g.a_podroz(&c2, false)),
                &pierw_s(&[blok.clone(), s(if self.godzina + cz <= KONIEC_DNIA + 1.0 { "" } else { "ostatni pociąg już odjechał" }),
                    s(if self.gotowka >= cena { "" } else { "brakuje na bilet" })]));
            let cn = cena + Gra::zaokr(55.0 * self.idx_cen());
            let c2 = cel.clone();
            let nn = format!("Nocny z kuszetką {}", if m.is_some() { s("do domu") } else { format!("do {}", miejsc(&cel)) });
            l.a("Wyjazdy", &nn, &format!("noc w pociągu • {}", zl(cn)), Rc::new(move |g: &mut Gra| g.a_podroz(&c2, true)),
                &pierw_s(&[blok.clone(), s(if self.godzina >= 18.0 { "" } else { "nocne odjeżdżają wieczorem" }), s(if self.gotowka >= cn { "" } else { "brakuje na bilet" })]));
        }
        if let Some(m) = &m {
            for c in d().MIASTA.keys() {
                if c != m && *c != self.miasto {
                    let (cz, cena) = (czas_jazdy(m, c), self.bilet(m, c));
                    let c2 = c.clone();
                    l.a("Wyjazdy", &format!("Pociąg dalej – do {}", miejsc(c)), &format!("{} h • {}", h_txt(cz), zl(cena)), Rc::new(move |g: &mut Gra| g.a_podroz(&c2, false)),
                        &pierw_s(&[blok.clone(), s(if self.godzina + cz <= KONIEC_DNIA + 1.0 { "" } else { "ostatni pociąg już odjechał" }),
                            s(if self.gotowka >= cena { "" } else { "brakuje na bilet" })]));
                }
            }
        }
        self.lokalne(l);
    }

    fn w_pociagu(&mut self, mut czas: f64) -> f64 {
        let r = self.los.random();
        if r < 0.22 {
            let op = py_round_n(self.los.uniform(0.5, 1.6), 1);
            let t = format!("Pociąg ma {} h opóźnienia – „z przyczyn technicznych”. Stoicie w polu.", h_txt(op));
            self.log(&t, "zly");
            czas += op;
            self.nastroj -= 3.0;
        } else if r < 0.42 {
            self.log("Tłok jak w puszce – całą drogę stoisz na korytarzu przy ubikacji, z czyjąś walizką na nodze.", "zly");
            self.nastroj -= 3.0;
            self.zdrowie -= 1.0;
        } else if r < 0.58 {
            self.log("W „Warsie” kawa po turecku w szklance z koszyczkiem i kanapka z jajkiem. Przedział jak salon.", "dobry");
            self.nastroj += 3.0;
        } else if r < 0.72 {
            self.log("Współpasażer wyciąga flaszkę i jajka na twardo, opowiada dowcipy o Breżniewie. Czas leci.", "info");
            self.nastroj += 2.0;
            self.znajomosci += 1.0;
        } else if r < 0.82 {
            self.log("Kontrola SOK i milicji: „Dokumenty proszę”. Przeglądają Ci torbę, ale puszczają.", "info");
            self.sb += 0.5;
        } else {
            self.log("Za oknem pola, PGR-y i kominy. Przysypiasz z głową na szybie.", "info");
        }
        czas
    }

    pub fn a_podroz(&mut self, cel: &str, nocny: bool) -> R {
        let skad = self.gdzie();
        let cena = self.bilet(&skad, cel) + if nocny { Gra::zaokr(55.0 * self.idx_cen()) } else { 0.0 };
        self.gotowka_zmien(-cena);
        let poc = pociag(&skad, cel);
        let dom = cel == self.miasto;
        self.stat_dodaj("podroze", 1.0);
        if nocny {
            let t = format!("Nocny pociąg {}, kuszetka za {}. Konduktor zbiera bilety i dowody, sąsiad z dolnej kuszetki chrapie do Kutna.", poc, zl(cena));
            self.log(&t, "info");
            self.w_podrozy = if dom { None } else { Some(cel.to_string()) };
            self.nocleg_rodzina = true;
            self.nastepny_dzien()?;
            self.godzina = self.godzina.max(7.0);
            self.zdrowie -= 1.0;
            let t = format!("Rano wysiadasz na dworcu {}. Kawa z automatu, zimna bułka – dzień przed Tobą.", miejsc(cel));
            self.log(&t, "event");
        } else {
            let cz = czas_jazdy(&skad, cel);
            let czas = self.w_pociagu(cz);
            self.uplyw(czas);
            self.w_podrozy = if dom { None } else { Some(cel.to_string()) };
            let t = format!("Jedziesz pociągiem {} ({}). Po {} h wysiadasz {}.", poc, zl(cena), h_txt(czas), miejsc_w(cel));
            self.log(&t, "event");
        }
        if dom {
            self.log("Wracasz do domu. Mama: „No, nareszcie! Obiad stygnie”.", "dobry");
            self.nastroj += 3.0;
        } else {
            let t = format!("Osiedle {} wygląda dokładnie jak Twoje – te same bloki, ten sam pawilon. Tylko zaopatrzenie inne.", miejsc_w(cel));
            self.log(&t, "info");
        }
        Ok(())
    }

    fn lokalne(&self, l: &mut Lista) {
        let m = match &self.w_podrozy { Some(m) => m.clone(), None => return };
        // UWAGA: w wersji z Pythona „_pierw('marynarz')” itd. zawsze blokowało te sprawy (błąd) – poprawione:
        // blokada działa tylko, gdy nie minął czas odnowienia.
        let cd = |k: &str| if crate::zgodnosc() { s(k) } else if self.cd(k) { s("") } else { s("już tu dziś byłeś") };
        l.a("Miasto", "Nocleg u kuzyna (za flaszkę zamiast hotelu)", "1 h", Rc::new(|g: &mut Gra| g.a_kuzyn()),
            &pierw_s(&[s(if !self.nocleg_rodzina { "" } else { "już załatwione" }), self.w_godz(16, 22), self.w_czas(1.0)]));
        if m == "Warszawa" {
            l.a("Miasto", "Pałac Kultury i Nauki – taras na 30. piętrze", "2 h", Rc::new(|g: &mut Gra| g.a_zwiedzanie(
                "Wjeżdżasz windą na taras widokowy PKiN. Cała Warszawa jak na dłoni – mówią, że to najlepszy widok, bo jedyny, z którego nie widać Pałacu.", 2.0, 12.0, 9.0)),
                &pierw_s(&[self.w_godz(9, 20), self.w_czas(2.0)]));
            let zamek = self.dzien >= D(1984, 8, 31);
            l.a("Miasto", if zamek { "Stare Miasto i Zamek Królewski" } else { "Stare Miasto i odbudowa Zamku (cegiełka)" }, "2 h",
                Rc::new(move |g: &mut Gra| g.a_zwiedzanie(if zamek { "Zamek Królewski – odbudowany ze składek całego narodu – w końcu otwarty dla zwiedzających. Kapcie na buty!" }
                    else { "Zamek Królewski wciąż w odbudowie. Kupujesz cegiełkę na odbudowę i kartkę z Kolumną Zygmunta." }, 2.0, 8.0, 7.0)),
                &pierw_s(&[self.w_godz(9, 19), self.w_czas(2.0)]));
        } else if m == "Gdańsk" {
            l.a("Miasto", "Długi Targ, Neptun i spacer na Westerplatte", "3 h", Rc::new(|g: &mut Gra| g.a_zwiedzanie(
                "Długi Targ, fontanna Neptuna, a potem statkiem białej floty na Westerplatte. Wiatr od morza, mewy, gofry.", 3.0, 15.0, 10.0)),
                &pierw_s(&[self.w_godz(9, 19), self.w_czas(3.0)]));
            if self.dzien >= D(1980, 12, 16) {
                l.a("Miasto", "Pomnik Poległych Stoczniowców 1970", "1 h", Rc::new(|g: &mut Gra| g.a_pomnik()), &self.w_czas(1.0));
            }
            l.a("Lewe interesy", "Port – towar od marynarza (za dolary)", "1,5 h", Rc::new(|g: &mut Gra| g.a_marynarz()),
                &pierw_s(&[s(if self.dolary >= 5.0 { "" } else { "potrzebujesz dolarów" }), self.w_godz(10, 21), self.w_czas(1.5), cd("marynarz")]));
        } else if m == "Katowice" {
            l.a("Miasto", "Spodek – mecz albo koncert", "3 h", Rc::new(|g: &mut Gra| g.a_zwiedzanie(
                "Spodek pełen ludzi, bilety od konika pod halą. Trybuny ryczą, ktoś obok ma termos z czymś mocniejszym.", 3.0, 25.0, 12.0)),
                &pierw_s(&[self.w_godz(16, 22), self.w_czas(3.0)]));
            l.a("Zakupy", "Sklep górniczy przy kopalni – mięso bez kolejki", "1 h", Rc::new(|g: &mut Gra| g.a_sklep_gorniczy()),
                &pierw_s(&[self.w_godz(10, 18), self.w_czas(1.0), cd("gorniczy")]));
        } else if m == "Radom" {
            l.a("Zakupy", "Sklep firmowy „Radoskór” – buty prosto z fabryki", "1 h", Rc::new(|g: &mut Gra| g.a_radoskor()),
                &pierw_s(&[self.w_godz(10, 18), self.w_czas(1.0), cd("radoskor")]));
            l.a("Miasto", "Spacer ulicą Żeromskiego", "1,5 h", Rc::new(|g: &mut Gra| g.a_zwiedzanie(
                "Ulica Żeromskiego, cukiernia, kino „Hel”. Miasto pamięta Czerwiec ’76, choć nikt o tym głośno nie mówi.", 1.5, 0.0, 5.0)),
                &self.w_czas(1.5));
        }
    }

    pub fn a_zwiedzanie(&mut self, txt: &str, czas: f64, koszt: f64, nastroj: f64) -> R {
        let k = Gra::zaokr(koszt * self.idx_cen());
        if k != 0.0 && self.gotowka < k {
            self.log("Nie stać Cię na bilety. Oglądasz z zewnątrz.", "zly");
            self.uplyw(0.5);
            return Ok(());
        }
        self.uplyw(czas);
        if k != 0.0 { self.gotowka_zmien(-k); }
        self.nastroj += nastroj;
        self.stat_dodaj("zwiedzanie", 1.0);
        let t = format!("{}{}", txt, if k != 0.0 { format!(" ({})", zl(k)) } else { s("") });
        self.log(&t, "dobry");
        Ok(())
    }

    pub fn a_pomnik(&mut self) -> R {
        self.uplyw(1.0);
        self.nastroj += 4.0; self.opozycja += 2.0; self.sb += 1.5;
        self.log("Trzy krzyże z kotwicami, 42 metry stali. Ludzie zapalają znicze, ktoś cicho śpiewa. Tajniak z aparatem udaje turystę.", "event");
        Ok(())
    }

    pub fn a_kuzyn(&mut self) -> R {
        self.uplyw(1.0);
        let dar = ["wodka", "wyborowa", "bimber", "kawa", "czekolada"].into_iter().find(|g| self.ile(g) >= 1.0);
        if let Some(dar) = dar {
            self.zabierz(dar, 1.0);
            let t = format!("Kuzyn rozkłada polówkę w dużym pokoju. Za {} – nocleg i śniadanie.", tow(dar).n);
            self.log(&t, "dobry");
        } else {
            self.log("Przychodzisz z pustymi rękami. Kuzynowa krzywo patrzy, ale polówkę rozkłada.", "info");
            self.znajomosci -= 1.0;
        }
        self.nocleg_rodzina = true;
        self.nastroj += 3.0;
        Ok(())
    }

    pub fn a_marynarz(&mut self) -> R {
        self.ustaw_cd("marynarz", 3);
        let oferty: [(&str, i64); 6] = [("p_jeansy", 1), ("marlboro", 5), ("p_kawa", 3), ("p_guma", 10), ("p_whisky", 1), ("towar_zach", 2)];
        let mut opcje = vec![];
        let mut ceny = vec![];
        for (tid, n) in oferty {
            let c = if tid != "towar_zach" { py_round_n(self.cena(tid, Some("pewex")).1 * n as f64 * 0.7, 2) } else { py_round_n(6.0 * n as f64, 2) };
            ceny.push(c);
            opcje.push(format!("{} × {} – {}", tow(tid).n, n, usd(c)));
        }
        opcje.push(s("Nic nie biorę"));
        self.uplyw(1.5);
        let i = self.wybor("Port – towar od marynarza", "Pod bramą portu marynarz w kurtce „Made in Hong Kong” otwiera torbę: „Wszystko z Hamburga, taniej niż w Peweksie. Tylko szybko, bo WOP się kręci”.", &opcje)?;
        if i < 0 || i as usize >= oferty.len() { self.log("Odchodzisz. Marynarz spluwa i szuka następnego frajera.", "info"); return Ok(()); }
        let (tid, n) = oferty[i as usize];
        let c = ceny[i as usize];
        if self.dolary < c { self.log("Za mało dolarów. Marynarz wzrusza ramionami.", "zly"); return Ok(()); }
        self.dolary = py_round_n(self.dolary - c, 2);
        if self.los.random() < 0.12 {
            self.sb += 3.0;
            self.log("Patrol WOP! Marynarz zwiewa z towarem i Twoimi dolarami. Zostajesz z niczym.", "zly");
            self.nastroj -= 8.0;
            return Ok(());
        }
        if tid == "p_jeansy" && !self.trwale_ma("p_jeansy") { self.trwale.push(s("p_jeansy")); } else { self.dodaj(tid, n as f64); }
        self.nastroj += 5.0;
        let t = format!("Interes ubity: {} × {} za {}. W domu pójdzie z zyskiem.", tow(tid).n, n, usd(c));
        self.log(&t, "dobry");
        Ok(())
    }

    pub fn a_sklep_gorniczy(&mut self) -> R {
        self.ustaw_cd("gorniczy", 7);
        self.uplyw(1.0);
        let koszt = Gra::zaokr((self.cena("mieso", Some("spozywczy")).1 * 2.0 + self.cena("kielbasa", Some("spozywczy")).1 * 2.0) * 1.4);
        if self.gornik || self.znajomosci >= 20.0 || self.los.random() < 0.5 {
            if self.gotowka < koszt { self.log("Mięso jest, ale Ciebie nie stać.", "zly"); return Ok(()); }
            self.gotowka_zmien(-koszt);
            self.dodaj("mieso", 2.0);
            self.dodaj("kielbasa", 2.0);
            self.nastroj += 4.0;
            let t = format!("Sklep dla górników: 2 kg mięsa i 2 kg kiełbasy bez kolejki ({}). Śląsk ma swoje przywileje.", zl(koszt));
            self.log(&t, "dobry");
        } else {
            self.log("Ekspedientka: „Tu tylko dla górników, legitymacja proszę”. Odchodzisz z niczym.", "zly");
        }
        Ok(())
    }

    pub fn a_radoskor(&mut self) -> R {
        self.ustaw_cd("radoskor", 60);
        self.uplyw(1.0);
        let k = Gra::zaokr(380.0 * self.idx_cen());
        if self.gotowka < k { self.log("Buty piękne, ale nie na Twoją kieszeń.", "zly"); return Ok(()); }
        self.gotowka_zmien(-k);
        self.nastroj += 6.0;
        self.zdrowie += 1.0;
        let t = format!("Skórzane buty prosto z fabryki „Radoskór” za {}. Na lata – w kolejce w Warszawie stałoby się tydzień.", zl(k));
        self.log(&t, "dobry");
        Ok(())
    }
}
