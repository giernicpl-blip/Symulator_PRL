//! Kariera w Milicji Obywatelskiej: nabór przez układy, stopnie aż do generała, polityka, stan wojenny.
//!
//! Wspólny model (flagi `milicja`, `stopien_mo`, `funkcjonariusz()`, `wyjdz_ze_sluzby()`) jest w sluzba.rs.
//! Tu: stan dodatkowy (`MoKar`), reguły naboru i awansów oraz zdarzenia historyczne widziane oczami funkcjonariusza.
//! `milicja.rs` zostaje przeciwnikiem cywila (legitymowanie, kolegium) – funkcjonariusza nie legitymuje.

use crate::dane::d;
use crate::gra::*;
use crate::narz::*;
use serde::{Deserialize, Serialize};

/// Stopnie MO od szeregowego do generała brygady.
pub const STOPNIE_MO: [&str; 13] = ["szeregowy", "starszy szeregowy", "sierżant", "starszy sierżant", "sierżant sztabowy", "chorąży",
    "podporucznik", "porucznik", "kapitan", "major", "podpułkownik", "pułkownik", "generał brygady"];
/// Od tego stopnia wymagana jest legitymacja PZPR.
pub const MO_PARTIA_OD: i64 = 4;
/// Pierwszy stopień oficerski – wymaga Szkoły Oficerskiej MO w Szczytnie.
pub const MO_OFICER_OD: i64 = 6;
pub const SPECJALNOSCI: [&str; 3] = ["patrolowy – dzielnicowy", "ruch drogowy", "wydział dochodzeniowo-śledczy"];

/// Stan kariery w MO (jedno pole `mo_kar` w `Gra`, stare zapisy dostają wartości domyślne).
#[derive(Serialize, Deserialize, Clone, Default, Debug)]
pub struct MoKar {
    /// „Układy”: kto z Komendy i partii Cię zna i poleci (0–100). Potrzebne do przyjęcia i do góry drabiny.
    pub uklady: f64,
    /// Polityka: zaufanie sekretarza PZPR, SB i komendanta (0–100). Odblokowuje stopnie od majora.
    pub polityka: f64,
    pub oficer: bool,
    /// Indeks w SPECJALNOSCI.
    pub spec: i64,
    /// Dzień ostatniego awansu albo wstąpienia.
    pub od: i64,
    /// Wydalony dyscyplinarnie – nigdy więcej do MO.
    pub czarna_lista: bool,
    pub lapowki: i64,
    pub donosy: i64,
    /// 13 XII 1981: Some(true) – pacyfikacje, Some(false) – odmowa.
    pub stan_wojenny: Option<bool>,
    pub wujek: bool,
}

impl Gra {
    /// Układy i polityka rosną coraz wolniej (malejące przyrosty), by szczyt nie był kwestią spamowania akcji.
    pub fn mo_uklady_plus(&mut self, x: f64) { let v = self.mo_kar.uklady; self.mo_kar.uklady = (v + x * (1.0 - v / 130.0).max(0.1)).clamp(0.0, 100.0); }
    pub fn mo_polityka_plus(&mut self, x: f64) { let v = self.mo_kar.polityka; self.mo_kar.polityka = (v + x * (1.0 - v / 130.0).max(0.1)).clamp(0.0, 100.0); }

    pub fn stopien_mo_txt(&self) -> &'static str { STOPNIE_MO[(self.stopien_mo.max(0) as usize).min(STOPNIE_MO.len() - 1)] }

    fn ustaw_stanowisko_mo(&mut self) {
        let sp = SPECJALNOSCI[(self.mo_kar.spec.max(0) as usize).min(SPECJALNOSCI.len() - 1)];
        self.stanowisko = format!("{} MO – {}", self.stopien_mo_txt(), sp);
    }

    /// Szansa na przyjęcie na podstawie układów, partii, kartoteki i opozycji. Zwraca (szansa, powód odmowy z góry).
    pub fn mo_szansa_naboru(&self) -> (f64, String) {
        if self.mo_kar.czarna_lista { return (0.0, s("wydalony dyscyplinarnie – kadry nawet nie wezmą papierów")); }
        if self.solidarnosc { return (0.0, s("legitymacja „Solidarności” w teczce – kadrowy odkłada papiery")); }
        if self.sb >= 60.0 || self.opozycja >= 45.0 { return (0.0, s("SB ma o Tobie grubą teczkę – odpada")); }
        if self.mo_kar.uklady < 15.0 && self.znajomosci < 40.0 { return (0.0, s("bez polecenia nikt nie przyjmie papierów – załatw układy")); }
        let mut p = 0.08 + self.mo_kar.uklady / 130.0 + self.znajomosci / 500.0
            + if self.partia { 0.15 } else { 0.0 }
            + if self.zolnierz() { 0.1 } else { 0.0 }
            - self.sb / 300.0 - self.opozycja / 120.0 - self.mo_notowany as f64 * 0.06;
        if self.stan_wojenny() { p += 0.1; } // po 13 XII MO potrzebuje ludzi
        (p.clamp(0.02, 0.9), String::new())
    }

    /// Powód, dla którego nie można teraz awansować (pusty – można).
    pub fn mo_wymog_awansu(&self) -> String {
        let n = self.stopien_mo + 1;
        if n as usize >= STOPNIE_MO.len() { return s("masz najwyższy stopień – generał brygady"); }
        if self.poligon_wplyw_awans() == Some(true) { return s("słaba ocena z ćwiczeń ZOMO – komendant wstrzymuje awans"); }
        let wait = 150 + 30 * n;
        if self.dzien - self.mo_kar.od < wait { return format!("za wcześnie – staż na obecnym stopniu min. {} dni", wait); }
        if n >= MO_PARTIA_OD && !self.partia { return s("od sierżanta sztabowego bez legitymacji PZPR się nie awansuje"); }
        if n >= MO_OFICER_OD && !self.mo_kar.oficer { return s("do stopni oficerskich potrzebna Szkoła Oficerska MO w Szczytnie"); }
        if n >= 9 && self.mo_kar.polityka < 35.0 { return s("od majora liczy się polityka – zdobądź zaufanie partii i komendanta"); }
        if n >= 11 && (self.mo_kar.polityka < 60.0 || self.mo_kar.uklady < 40.0) { return s("pułkownik wymaga wysokiej polityki (60) i układów (40)"); }
        if n >= 12 && (self.mo_kar.polityka < 92.0 || self.mo_kar.uklady < 75.0) { return s("generał: polityka 92 i układy 75 – i czyste ręce w oczach Warszawy"); }
        if n >= 12 && self.mo_kar.stan_wojenny != Some(true) && !self.tw { return s("generałem zostaje ten, kto w grudniu 1981 stanął po właściwej stronie (albo ma teczkę w SB)"); }
        String::new()
    }

    /// Awans o jeden stopień z pominięciem szansy (ale z wymogami). Zwraca false, gdy się nie da.
    pub fn awans_mo(&mut self) -> bool {
        let n = self.stopien_mo + 1;
        if n as usize >= STOPNIE_MO.len() { return false; }
        if self.poligon_wplyw_awans() == Some(true) { return false; }
        if n >= MO_PARTIA_OD && !self.partia { return false; }
        if n >= MO_OFICER_OD && !self.mo_kar.oficer { return false; }
        if n >= 9 && self.mo_kar.polityka < 35.0 { return false; }
        if n >= 11 && (self.mo_kar.polityka < 60.0 || self.mo_kar.uklady < 40.0) { return false; }
        if n >= 12 && (self.mo_kar.polityka < 92.0 || self.mo_kar.uklady < 75.0) { return false; }
        if n >= 12 && self.mo_kar.stan_wojenny != Some(true) && !self.tw { return false; }
        self.stopien_mo = n;
        self.mo_kar.od = self.dzien;
        self.pensja_baza = py_round_n(self.pensja_baza * 1.09, 2);
        self.ustaw_stanowisko_mo();
        self.nastroj += 8.0; self.reputacja += 3.0;
        let t = if n == 12 {
            format!("Rozkaz personalny Ministra Spraw Wewnętrznych: nominacja na stopień generała brygady MO! Uroczystość w Belwederze, {} {}. Z szeregowego na generała – ta droga wymagała nie tylko służby, ale i politycznego nosa.", self.p("Towarzyszu", "Towarzyszko"), self.imie)
        } else {
            format!("Rozkaz personalny komendanta wojewódzkiego: awans na stopień – {}! Nowe gwiazdki na pagony, uposażenie w górę o 9%.", self.stopien_mo_txt())
        };
        self.log(&t, "dobry");
        true
    }

    /// Przyjęcie do MO (z cywila, bezrobocia albo z wojska). Nie zużywa losowości.
    pub fn wstap_do_mo(&mut self, spec: i64) {
        let m = &d().MIASTA[self.miasto.as_str()];
        self.wyjdz_ze_sluzby();
        self.milicja = true;
        self.garnizon = 0;
        self.gornik = false;
        self.zatrudniony = true; self.bezrobotny_od = None;
        self.stopien_mo = if self.partia && self.mo_kar.uklady >= 50.0 { 2 } else { 0 };
        self.mo_kar.spec = spec.clamp(0, SPECJALNOSCI.len() as i64 - 1);
        self.mo_kar.od = self.dzien;
        self.mo_kar.oficer = false;
        self.zaklad = format!("Komenda Miejska MO w {}", self.miasto);
        self.pensja_baza = py_round_n(m.pensja * 1.2, 2);
        self.ustaw_stanowisko_mo();
        self.reputacja = 55.0;
        self.znajomosci += 3.0;
        self.nastroj += 6.0;
        self.nieobecnosci.clear();
    }

    /// Zwolnienie dyscyplinarne z MO – bez powrotu.
    pub fn wydal_z_mo(&mut self, powod: &str) {
        self.wyjdz_ze_sluzby();
        self.mo_kar.czarna_lista = true;
        self.zatrudniony = false; self.bezrobotny_od = Some(self.dzien);
        self.nastroj -= 15.0; self.reputacja -= 10.0;
        let t = format!("{} Zostajesz wydalony(a) z szeregów Milicji Obywatelskiej – w papierach wpis, który zamyka drzwi do każdego urzędu.", powod);
        self.log(&t, "zly");
    }

    // ---------------------------------------------------------------- akcje

    /// Układy: flaszka dla człowieka z Komendy.
    pub fn a_mo_flaszka(&mut self) -> R {
        self.ustaw_cd("mo_flaszka", 20);
        self.uplyw(1.0);
        for t in ["wyborowa", "wodka"] { if self.ile(t) >= 1.0 { self.zabierz(t, 1.0); break; } }
        let dod = 4.0 + self.los.uniform(0.0, 4.0);
        self.mo_uklady_plus(dod);
        self.znajomosci += 1.0;
        self.nastroj += 2.0;
        self.log("Siadasz z podoficerem dyżurnym z Komendy przy kuchennym stole. Po drugim kieliszku wiesz już, kto w Komendzie czyj jest szwagier. „Jak będzie nabór, to ja o was pamiętam”.", "info");
        Ok(())
    }

    /// Układy: przysługa dla krewnego komendanta.
    pub fn a_mo_przyslugi(&mut self) -> R {
        self.ustaw_cd("mo_przyslugi", 30);
        self.uplyw(3.0);
        let k = Gra::zaokr(150.0 * self.idx_cen());
        self.gotowka_zmien(-self.gotowka.min(k));
        self.mo_uklady_plus(7.0);
        self.znajomosci += 2.0;
        self.log("Pomagasz szwagrowi kapitana z Komendy przewieźć kafelki na budowę domku. Nikt o nic nie prosi, wszyscy wszystko zapamiętają.", "info");
        Ok(())
    }

    /// Układy: polecenie z komitetu zakładowego PZPR (tylko dla członka partii).
    pub fn a_mo_polecenie_pop(&mut self) -> R {
        self.ustaw_cd("mo_polecenie", 120);
        self.uplyw(1.0);
        self.mo_uklady_plus(12.0);
        self.znajomosci += 2.0;
        self.log("Sekretarz POP pisze list polecający do Komendy Wojewódzkiej: „Towarzysz sprawdzony, ideowo pewny”. Taki papier otwiera drzwi.", "dobry");
        Ok(())
    }

    /// Podanie o przyjęcie do MO – rozmowa kwalifikacyjna, wywiad środowiskowy, komisja lekarska.
    pub fn a_mo_podanie(&mut self) -> R {
        self.ustaw_cd("mo_podanie", 120);
        self.uplyw(2.0);
        let (p, powod) = self.mo_szansa_naboru();
        if !powod.is_empty() { self.log(&format!("Komenda MO: {}.", powod), "zly"); return Ok(()); }
        if self.los.random() >= p {
            self.mo_kar.uklady = (self.mo_kar.uklady - 2.0).max(0.0);
            self.reputacja -= 1.0; self.nastroj -= 5.0;
            self.log("Kadrowy w Komendzie przegląda papiery i kręci głową: „Etatów brak, wywiad środowiskowy niekorzystny. Zgłoście się za jakiś czas”. Układy okazały się za słabe.", "zly");
            return Ok(());
        }
        let i = self.wybor("Przyjęty do Milicji Obywatelskiej!", "Komisja kwalifikacyjna przyjmuje Cię do służby. Naczelnik pyta, gdzie chcesz służyć. Od tego zależy, z kim będziesz się spotykał, co będziesz mógł „załatwić” i jak będzie wyglądać Twoja kariera.",
            &sv(&["Patrolowy – dzielnicowy (znasz ludzi w rejonie)", "Ruch drogowy (mandaty i okazje)", "Wydział dochodzeniowo-śledczy (teczki i przesłuchania)"]))?;
        let byl_zolnierzem = self.zolnierz();
        self.wstap_do_mo(i);
        let skad = if byl_zolnierzem { "Po zdjęciu munduru wojskowego" } else { "Po wywiadzie środowiskowym i komisji lekarskiej" };
        let t = format!("{}. {} przyjęto Cię do służby: {}, {}. Ślubowanie, mundur, legitymacja służbowa i książeczka do kasy zapomogowej.", data_txt(self.dzien), skad, self.zaklad, self.stanowisko);
        self.log(&t, "event");
        Ok(())
    }

    pub fn a_mo_raport_awans(&mut self) -> R {
        self.ustaw_cd("mo_awans", 120);
        self.uplyw(0.5);
        let p = 0.2 + (self.reputacja - 50.0) / 150.0 + self.mo_kar.polityka / 200.0 + self.mo_kar.uklady / 250.0 + if self.partia { 0.1 } else { 0.0 };
        if self.los.random() < p && self.awans_mo() { return Ok(()); }
        self.reputacja -= 2.0; self.nastroj -= 3.0;
        self.log("Naczelnik wydziału odkłada raport: „Etat jest, ale komisja kadrowa woli kogoś z lepszą opinią. Pokażcie się w terenie”.", "zly");
        Ok(())
    }

    pub fn a_mo_szkola_oficerska(&mut self) -> R {
        let i = self.wybor("Szkoła Oficerska MO w Szczytnie", "Kurs oficerski to kilka miesięcy poza domem i bez uposażenia dodatkowego. Po nim od razu jesteś podporucznikiem, a droga do kapitana i dalej stoi otworem – ale komendant musi Cię polecić.",
            &sv(&["Jadę do Szczytna", "Rezygnuję"]))?;
        if i != 0 { return Ok(()); }
        self.ustaw_cd("mo_szkola", 3650);
        self.przewin(60, "szkola")?;
        self.mo_kar.oficer = true;
        self.stopien_mo = self.stopien_mo.max(MO_OFICER_OD);
        self.mo_kar.od = self.dzien;
        self.mo_kar.polityka += 5.0;
        self.pensja_baza = py_round_n(self.pensja_baza * 1.1, 2);
        self.ustaw_stanowisko_mo();
        self.nastroj += 8.0;
        self.log("Wracasz ze Szczytna z promocją oficerską – podporucznik MO. Rodzina urządza przyjęcie, sąsiedzi patrzą z nowym szacunkiem.", "dobry");
        Ok(())
    }

    /// Zebranie POP / egzekutywa komitetu – buduje politykę (wymaga legitymacji).
    pub fn a_mo_zebranie_partyjne(&mut self) -> R {
        self.ustaw_cd("mo_zebranie", 21);
        self.uplyw(2.0);
        let dod = 4.0 + self.los.uniform(0.0, 4.0);
        self.mo_polityka_plus(dod);
        self.mo_uklady_plus(1.0);
        self.nastroj -= 1.0;
        self.log("Zebranie POP w świetlicy Komendy: referat o „czujności klasowej”, głosowanie jednogłośne. Zabierasz głos, sekretarz kiwa głową i notuje Twoje nazwisko.", "info");
        Ok(())
    }

    /// Donos / „notatka o nastrojach” dla SB – szybka droga w górę za cenę sumienia, z propozycją współpracy.
    pub fn a_mo_donos(&mut self) -> R {
        self.ustaw_cd("mo_donos", 60);
        self.uplyw(1.0);
        let i = self.wybor("Rozmowa z oficerem SB", "Porucznik z Wydziału SB zaprasza Cię na „herbatkę”. „Słyszeliśmy, że w waszym pokoju niektórzy rozmawiają o Solidarności. Wy, jako człowiek zaufany, mogliby nam pomóc”.",
            &sv(&["Piszę notatkę o kolegach", "Mówię, że nic nie słyszałem"]))?;
        if i != 0 {
            self.reputacja -= 1.0;
            self.log("Porucznik uśmiecha się chłodno: „Zapamiętamy, że nie jesteście ciekawi”. Polityki to nie ruszy, ale sumienie masz czyste.", "info");
            return Ok(());
        }
        self.mo_kar.donosy += 1;
        self.mo_polityka_plus(10.0);
        self.mo_uklady_plus(3.0);
        self.znajomosci -= 2.0; self.nastroj -= 5.0; self.opozycja = (self.opozycja - 3.0).max(0.0);
        self.log("Piszesz notatkę na dwie strony. Kolega z sąsiedniego biurka dostaje przeniesienie do magazynu. Porucznik podaje rękę: „Wiecie, w tej firmie ludzie wartościowi robią kariery”.", "zly");
        if self.mo_kar.donosy >= 3 && !self.tw {
            let j = self.wybor("Propozycja współpracy", "Porucznik kładzie na stole kartkę: zobowiązanie do współpracy, pseudonim już wpisany. W zamian – awanse, kwatera, wyjazdy służbowe.",
                &sv(&["Podpisuję", "Odmawiam"]))?;
            if j == 0 {
                self.tw = true; self.sb = 0.0;
                self.mo_polityka_plus(15.0);
                self.nastroj -= 10.0;
                self.log("Podpisujesz zobowiązanie i otrzymujesz pseudonim. Od teraz Twoja droga na szczyty jest szeroko otwarta – a teczka w archiwum SB gruba.", "zly");
            }
        }
        Ok(())
    }

    /// Prezent dla komendanta – układy i polityka za gotówkę.
    pub fn a_mo_prezent(&mut self) -> R {
        let k = Gra::zaokr(900.0 * self.idx_cen());
        if self.gotowka < k { self.log("Nie stać Cię na godny prezent dla komendanta.", "zly"); return Ok(()); }
        self.ustaw_cd("mo_prezent", 45);
        self.uplyw(0.5);
        self.gotowka_zmien(-k);
        self.mo_uklady_plus(5.0);
        self.mo_polityka_plus(3.0);
        let t = format!("Na imieniny komendanta wręczasz kryształową wazę z kopertą (w sumie {}). „Wiecie, że nie trzeba było” – mówi, chowając kopertę.", zl(k));
        self.log(&t, "info");
        Ok(())
    }

    /// Patrol dzielnicy: mandaty, pijani, spekulanci, awantury domowe.
    pub fn a_mo_patrol(&mut self) -> R {
        self.akcje_dzis.push(s("mo_patrol"));
        self.uplyw(3.0);
        let ic = self.idx_cen();
        let r = self.los.random();
        if r < 0.35 {
            let k = Gra::zaokr(200.0 * ic);
            self.gotowka_zmien(k * 0.1);
            self.reputacja += 1.0;
            let t = format!("Patrol w rejonie. Wlepiasz mandaty za przechodzenie na czerwonym i śmiecenie (łącznie {}); dzielnicowa gawędzi z babcią z parteru. Nic się nie dzieje – i dobrze.", zl(k));
            self.log(&t, "info");
        } else if r < 0.6 {
            let i = self.wybor("Pijany na ławce", "Na ławce przy przystanku chrapie pijany robotnik w roboczym kombinezonie. Obok pusta butelka po „Wyborowej”.",
                &sv(&["Odwożę do izby wytrzeźwień (protokół)", "Odprowadzam do domu – zapamięta", "Pouczam i „biorę na flaszkę”"]))?;
            if i == 0 { self.reputacja += 2.0; self.log("Izba wytrzeźwień, protokół, podpis lekarza. Rutyna – a przełożony widzi twoją „wyniki”.", "info"); }
            else if i == 1 { self.nastroj += 2.0; self.znajomosci += 1.0; self.log("Odprowadzasz go pod drzwi. Żona w szlafroku patrzy z wdzięcznością i wstydem. Rejon będzie Cię lubił.", "dobry"); }
            else {
                self.mo_lapowka_wzieta(Gra::zaokr(150.0 * ic))?;
            }
        } else if r < 0.8 {
            let i = self.wybor("Spekulant na bazarze", "Przy murze bazaru facet w skórzanej kurtce rozkłada „na kocu” zachodnie jeansy i kosmetyki. Widzi Cię i blednie.",
                &sv(&["Konfiskata towaru i protokół", "Odprowadzam go do komendy", "Odwracam wzrok (układ na przyszłość)"]))?;
            if i == 0 {
                let ile = Gra::zaokr(300.0 * ic);
                self.reputacja += 3.0;
                let t = format!("Konfiskata na „cele służbowe”, towar o wartości {} ląduje w magazynie. Część „znika” po drodze, ale protokół wygląda dobrze.", zl(ile));
                self.log(&t, "info");
            } else if i == 1 {
                self.reputacja += 4.0; self.mo_polityka_plus(1.0);
                self.log("Spekulant płacze w izbie zatrzymań. Naczelnik pochwali Cię na odprawie – statystyka wykrywalności rośnie.", "info");
            } else {
                self.znajomosci += 2.0; self.mo_uklady_plus(2.0);
                self.dodaj("towar_zach", 1.0);
                self.log("Spekulant zostawia Ci „na pamiątkę” zachodnie dżinsy. Rejon już wie, że z tobą można żyć.", "info");
            }
        } else {
            self.nastroj -= 3.0; self.zdrowie -= 2.0;
            self.log("Interwencja domowa na czwartym piętrze: mąż po pijanemu wyzywa żonę. Rozdzielasz ich, spisujesz notatkę. Żadna pomoc społeczna tu nie dociera.", "info");
        }
        Ok(())
    }

    /// Mandat „bez kwitu”. Ryzyko kontroli wewnętrznej maleje z układami, rośnie ze stanem wojennym.
    fn mo_lapowka_wzieta(&mut self, kw: f64) -> R {
        self.gotowka_zmien(kw);
        self.mo_kar.lapowki += 1;
        self.mo_uklady_plus(0.5);
        let t = format!("Banknot ({}) znika w kieszeni płaszcza. Pouczenie ustne – protokołu nie będzie.", zl(kw));
        self.log(&t, "info");
        let ryzyko = 0.07 + 0.01 * self.mo_kar.lapowki as f64 - self.mo_kar.uklady / 400.0 - self.mo_kar.polityka / 500.0;
        if self.los.random() < ryzyko.max(0.02) {
            if self.mo_kar.uklady >= 50.0 {
                self.mo_kar.uklady -= 15.0;
                self.log("Wydział Kontroli MSW składa meldunek o łapówkach w rejonie. Dzięki wysokim układom sprawę „wyciszono” – w zamian nowe zobowiązania.", "zly");
            } else {
                self.info("Wydział Kontroli", "Dwóch panów w cywilnych garniturach wchodzi do dyżurki z teczką. „Obywatelu funkcjonariuszu, mamy Wasze łapówki spisane z dat”.")?;
                self.wydal_z_mo("Prokuratura wszczyna postępowanie w sprawie przyjmowania korzyści majątkowych.");
            }
        }
        Ok(())
    }

    pub fn a_mo_mandat_bez_kwitu(&mut self) -> R {
        self.akcje_dzis.push(s("mo_lapowka"));
        self.uplyw(1.0);
        let mn = if self.mo_kar.spec == 1 { 2.0 } else { 1.0 };
        let kw = Gra::zaokr(250.0 * self.idx_cen() * mn * self.los.uniform(0.8, 1.3));
        self.mo_lapowka_wzieta(kw)
    }

    pub fn a_mo_rezerwa(&mut self) -> R {
        let i = self.wybor("Raport o zwolnienie ze służby", "Zdjąć mundur? Stracisz uposażenie i legitymację służbową; kolegom z Komendy trudno będzie spojrzeć w oczy. Pracy szukasz potem w biurze pośrednictwa.",
            &sv(&["Składam raport – wracam do cywila", "Jednak zostaję"]))?;
        if i != 0 { return Ok(()); }
        self.uplyw(1.0);
        self.wyjdz_ze_sluzby();
        self.zatrudniony = false; self.bezrobotny_od = Some(self.dzien);
        self.nastroj += 3.0;
        self.log("Odchodzisz z MO „na własną prośbę”. Mundur do szafy – od jutra szukasz pracy w cywilu (biuro pośrednictwa w Urzędach).", "info");
        Ok(())
    }

    // ---------------------------------------------------------------- historia

    /// 13 grudnia 1981 – funkcjonariusz MO: pacyfikacja albo odmowa.
    pub fn stan_wojenny_mo(&mut self, tekst: &str) -> R {
        let i = self.wybor("13 grudnia 1981 – ALARM W KOMENDZIE", &format!("{}\n\nO 2 w nocy naczelnik zarządza zbiórkę. Dostajesz broń, hełm i wykaz adresów do internowania. W kancelarii: „Rozkaz Ministra, plutony ZOMO na ulice, MO pacyfikuje zakłady”.", tekst),
            &sv(&["Wykonuję rozkazy – patrole, internowania, pacyfikacja strajków", "Odmawiam udziału w akcji"]))?;
        self.stan_wojenny_mo_skutki(i)
    }

    /// Skutki wyboru z 13 XII 1981 (0 – pacyfikacja, 1 – odmowa); wydzielone, by dało się testować obie gałęzie.
    pub fn stan_wojenny_mo_skutki(&mut self, i: i64) -> R {
        if i == 0 {
            self.mo_kar.stan_wojenny = Some(true);
            self.reputacja += 10.0;
            self.mo_polityka_plus(25.0);
            self.mo_uklady_plus(10.0);
            self.nastroj -= if self.opozycja > 15.0 { 20.0 } else { 8.0 };
            self.opozycja = (self.opozycja - 8.0).max(0.0);
            let dod = Gra::zaokr(3000.0 * self.idx_plac());
            self.gotowka_zmien(dod);
            let t = format!("Dwa tygodnie bez wychodzenia z komendy. Internujesz sąsiadów z listy, przy koksownikach pilnujesz ładu, ludzie odwracają wzrok. Dodatek „za zadania specjalne”: {}. Komendant zapamięta, kto stał po właściwej stronie.", zl(dod));
            self.log(&t, "info");
            self.przewin(14, "sluzba")?;
            self.awans_mo();
            return Ok(());
        }
        self.mo_kar.stan_wojenny = Some(false);
        self.sb += 25.0; self.opozycja += 25.0;
        self.info("Sąd dyscyplinarny MO", "Odmowa wykonania rozkazu w stanie wojennym. Areszt w komendzie, potem komisja dyscyplinarna w trybie doraźnym: wydalenie z szeregów MO „za utratę zaufania”.")?;
        self.przewin(45, "wiezienie")?;
        self.wydal_z_mo("Wracasz z aresztu.");
        self.reputacja += 3.0;
        Ok(())
    }

    /// 16 grudnia 1981, kopalnia „Wujek” – funkcjonariusz MO w Katowicach dostaje rozkaz.
    pub fn wujek_mo(&mut self) -> R {
        if !self.funkcjonariusz() || self.miasto != "Katowice" || self.mo_kar.wujek { return Ok(()); }
        self.mo_kar.wujek = true;
        let i = self.wybor("Kopalnia „Wujek” – rozkaz", "Komendant wojewódzki zarządza: plutony specjalne ZOMO wchodzą na teren kopalni, MO osłania obiekt od zewnątrz. Słychać strzały. Pierwsze karetki jadą w stronę kopalni.",
            &sv(&["Zajmuję stanowisko przy bramie – osłona", "Zgłaszam niedyspozycję i zostaję w komendzie"]))?;
        if i == 0 {
            self.mo_polityka_plus(10.0);
            self.nastroj -= 25.0; self.reputacja += 3.0; self.sb += 5.0;
            self.log("Stoisz przy bramie z tarczą i pałką, wiatr niesie echo salw. Dziewięciu górników nie żyje. Ten dzień zostanie Ci w głowie na zawsze.", "zly");
        } else {
            self.nastroj -= 8.0; self.reputacja -= 3.0; self.mo_kar.polityka = (self.mo_kar.polityka - 10.0).max(0.0);
            self.log("Dyżurny odnotowuje „niedyspozycję lekarską”. Koledzy patrzą spod oka – i trochę zazdroszczą, że nie byłeś tam.", "info");
        }
        Ok(())
    }
}

#[cfg(test)]
mod testy {
    use super::*;
    use crate::los::Los;

    fn gra() -> Gra {
        Gra::nowa("Jan Testowy", "M", "Radom", false, Los::nowy(3), Ui { bot: true, ..Default::default() }).unwrap()
    }

    #[test]
    fn nabor_wymaga_ukladow() {
        let mut g = gra();
        g.znajomosci = 10.0;
        let (p, powod) = g.mo_szansa_naboru();
        assert_eq!(p, 0.0);
        assert!(powod.contains("układy"));
        g.mo_kar.uklady = 30.0;
        let (p1, powod) = g.mo_szansa_naboru();
        assert!(powod.is_empty() && p1 > 0.0);
        g.partia = true; g.mo_kar.uklady = 80.0;
        assert!(g.mo_szansa_naboru().0 > p1);
        g.solidarnosc = true;
        assert_eq!(g.mo_szansa_naboru().0, 0.0);
    }

    #[test]
    fn zwolniony_pracownik_moze_zlozyc_podanie() {
        let mut g = gra();
        g.zatrudniony = false; g.bezrobotny_od = Some(g.dzien);
        g.mo_kar.uklady = 90.0; g.partia = true;
        // wymuszone przyjęcie: powtarzamy podanie na różnych dniach, szansa ~0,9
        for _ in 0..20 {
            g.cooldown.clear();
            g.a_mo_podanie().unwrap();
            if g.funkcjonariusz() { break; }
        }
        assert!(g.funkcjonariusz() && g.zatrudniony && !g.zolnierz());
        assert_eq!(g.sluzba_txt(), "mo");
        assert!(g.zaklad.starts_with("Komenda"));
    }

    #[test]
    fn drabina_do_generala_wymaga_polityki() {
        let mut g = gra();
        g.wstap_do_mo(0);
        // szeregowy→sierżant sztabowy: bez partii tylko do starszego sierżanta
        assert!(g.awans_mo() && g.awans_mo() && g.awans_mo());
        assert_eq!(g.stopien_mo_txt(), "starszy sierżant");
        assert!(!g.awans_mo(), "bez PZPR nie dalej");
        g.partia = true;
        assert!(g.awans_mo() && g.awans_mo());
        assert_eq!(g.stopien_mo_txt(), "chorąży");
        assert!(!g.awans_mo(), "bez szkoły oficerskiej nie dalej");
        g.mo_kar.oficer = true;
        assert!(g.awans_mo() && g.awans_mo() && g.awans_mo());
        assert_eq!(g.stopien_mo_txt(), "kapitan");
        assert!(!g.awans_mo(), "major wymaga polityki");
        g.mo_kar.polityka = 40.0;
        assert!(g.awans_mo() && g.awans_mo());
        assert_eq!(g.stopien_mo_txt(), "podpułkownik");
        assert!(!g.awans_mo(), "pułkownik wymaga polityki 60 i układów 40");
        g.mo_kar.polityka = 95.0; g.mo_kar.uklady = 80.0;
        assert!(g.awans_mo());
        assert!(!g.awans_mo(), "generał tylko dla lojalnych w stanie wojennym");
        g.mo_kar.stan_wojenny = Some(true);
        assert!(g.awans_mo());
        assert_eq!(g.stopien_mo_txt(), "generał brygady");
        assert!(!g.awans_mo());
    }

    #[test]
    fn szkola_oficerska_daje_podporucznika() {
        let mut g = gra();
        g.wstap_do_mo(0);
        g.dzien = D(1978, 1, 3);
        g.a_mo_szkola_oficerska().unwrap();
        assert!(g.mo_kar.oficer && g.stopien_mo_txt() == "podporucznik" && g.funkcjonariusz());
    }

    #[test]
    fn stan_wojenny_pacyfikacja_i_odmowa() {
        let mut g = gra();
        g.wstap_do_mo(0);
        g.dzien = D(1981, 12, 13);
        let rep = g.reputacja;
        g.historyczne().unwrap();
        assert!(g.funkcjonariusz() && g.mo_kar.stan_wojenny == Some(true) && g.reputacja > rep);
        assert!(g.dzien >= D(1981, 12, 27));
        let mut h = gra();
        h.wstap_do_mo(0);
        h.dzien = D(1981, 12, 13);
        h.stan_wojenny_mo_skutki(1).unwrap();
        assert!(!h.funkcjonariusz() && h.mo_kar.czarna_lista && h.mo_kar.stan_wojenny == Some(false));
        assert!(h.mo_szansa_naboru().0 == 0.0, "wydalony nie wraca");
    }

    #[test]
    fn cywilna_praca_po_wydaleniu_nie_przywraca_munduru() {
        let mut g = gra();
        g.wstap_do_mo(0);
        g.wydal_z_mo("Test.");
        assert!(!g.funkcjonariusz());
        g.a_posrednictwo().unwrap();
        assert!(g.cywil_w_pracy() && !g.milicja);
    }

    #[test]
    fn zapis_i_stare_zapisy() {
        let mut g = gra();
        g.wstap_do_mo(1);
        let j = serde_json::to_string(&g).unwrap();
        let g2: Gra = serde_json::from_str(&j).unwrap();
        assert!(g2.funkcjonariusz() && g2.mo_kar.spec == 1);
        let mut v: serde_json::Value = serde_json::from_str(&j).unwrap();
        v.as_object_mut().unwrap().remove("mo_kar");
        let g3: Gra = serde_json::from_value(v).unwrap();
        assert_eq!(g3.mo_kar.uklady, 0.0);
    }

    #[test]
    fn bot_dochodzi_do_konca_jako_milicjant() {
        let mut g = gra();
        g.partia = true; g.mo_kar.uklady = 90.0;
        g.wstap_do_mo(2);
        g.przewin(D(1989, 12, 30) - g.dzien, "test").unwrap();
    }
}

#[cfg(test)]
mod testy_akcji {
    use super::*;
    use crate::los::Los;
    #[test]
    fn podanie_na_liscie() {
        let mut g = Gra::nowa("Jan", "M", "Radom", false, Los::nowy(3), Ui { bot: true, ..Default::default() }).unwrap();
        g.mo_kar.uklady = 60.0; g.dzien = D(1977, 3, 8); g.godzina = 9.0;
        let a: Vec<_> = g.akcje().into_iter().filter(|a| a.zak == "Układy").collect();
        assert!(a.iter().any(|x| x.nazwa.starts_with("Komenda MO")), "{:?}", a.iter().map(|x| x.nazwa.clone()).collect::<Vec<_>>());
        let p = a.iter().find(|x| x.nazwa.starts_with("Komenda MO")).unwrap();
        assert!(p.ok, "{}", p.powod);
        g.wstap_do_mo(0);
        let b: Vec<_> = g.akcje().into_iter().filter(|a| a.zak == "Służba MO").map(|a| a.nazwa).collect();
        assert!(b.len() >= 7, "{:?}", b);
    }
}
