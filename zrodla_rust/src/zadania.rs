//! Zadania: misje główne (fabuła 1976–1989) i zadania poboczne (zlecenia rodziny, sąsiadów, kolegów).
//!
//! Stan zadań jest w `Gra::zadania` i zapisuje się razem z grą. Każde zadanie ma etapy:
//! * etap „auto” zalicza się sam, gdy spełniony jest warunek (sprawdzany po każdej akcji i po każdym dniu),
//! * etap „oddaj” wymaga pójścia na miejsce i wykonania sprawy (np. oddania towaru) – pojawia się jako akcja.
//! W trybie zgodności z wersją w Pythonie (testy porównawcze) zadania są wyłączone.

use crate::akcje::Lista;
use crate::gra::*;
use crate::narz::*;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::rc::Rc;
use std::sync::OnceLock;
use crate::zadania_gen::{z_puli, wybor_txt, MAX_ZLECEN, ODSTEP_ZLECEN, WAZNOSC_ZLECENIA, POWROT_ZLECENIA};

#[derive(Clone, Debug, Default, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct StanZad {
    /// dostepne | aktywne | zrobione | nieudane | porzucone
    pub stan: String,
    pub etap: i64,
    /// dzień rozpoczęcia bieżącego etapu
    pub od: i64,
    /// dzień przyjęcia zadania
    pub przyjete: i64,
    /// punkt odniesienia dla etapu (np. godziny w kolejkach w chwili przyjęcia)
    pub baza: f64,
    /// licznik akcji / dniówek w bieżącym etapie
    pub licz: i64,
    /// ile razy zadanie wykonano (powtarzalne)
    pub razy: i64,
    /// od którego dnia zadanie może wrócić
    pub cd: i64,
    /// wybór gracza (ścieżka fabularna)
    pub wybor: i64,
}

pub const STANY: [&str; 5] = ["dostepne", "aktywne", "zrobione", "nieudane", "porzucone"];

pub type FS = Box<dyn Fn(&Gra, &StanZad) -> String + Send + Sync>;
pub type FB = Box<dyn Fn(&Gra, &StanZad) -> bool + Send + Sync>;
pub type FW = Box<dyn Fn(&mut Gra, &mut StanZad) -> R + Send + Sync>;
pub type FP = Box<dyn Fn(&Gra, &StanZad) -> Option<(f64, f64)> + Send + Sync>;
pub type FG = Box<dyn Fn(&Gra) -> String + Send + Sync>;
pub type FD = Box<dyn Fn(&Gra) -> bool + Send + Sync>;
pub type FT = Box<dyn Fn(&Gra, &StanZad) -> i64 + Send + Sync>;
pub type FN = Box<dyn Fn(&mut Gra, &StanZad) + Send + Sync>;
pub type FBZ = Box<dyn Fn(&Gra) -> f64 + Send + Sync>;

pub fn fs(f: impl Fn(&Gra, &StanZad) -> String + Send + Sync + 'static) -> FS { Box::new(f) }
pub fn fw(f: impl Fn(&Gra) -> String + Send + Sync + 'static) -> FG { Box::new(f) }
pub fn fd(f: impl Fn(&Gra) -> bool + Send + Sync + 'static) -> FD { Box::new(f) }
pub fn ft(f: impl Fn(&Gra, &StanZad) -> i64 + Send + Sync + 'static) -> FT { Box::new(f) }
pub fn fnag(f: impl Fn(&mut Gra, &StanZad) + Send + Sync + 'static) -> FN { Box::new(f) }

pub struct Etap {
    pub cel: FS,
    /// punkt w świecie 3D, którego dotyczy etap
    pub gdzie: &'static str,
    /// nazwa akcji przy etapie „oddaj” ("" – etap zalicza się sam)
    pub akcja: &'static str,
    pub warunek: FB,
    /// dlaczego jeszcze nie można oddać ("" – można)
    pub powod: FS,
    pub wykonaj: FW,
    /// "" | "dniowka" | fragment nazwy akcji, którą liczymy
    pub licz: &'static str,
    pub baza: FBZ,
    pub postep: FP,
}

fn nie(_: &Gra, _: &StanZad) -> bool { false }
fn pusty(_: &Gra, _: &StanZad) -> String { String::new() }
fn nic(_: &mut Gra, _: &mut StanZad) -> R { Ok(()) }
fn zero(_: &Gra) -> f64 { 0.0 }
fn bez(_: &Gra, _: &StanZad) -> Option<(f64, f64)> { None }
fn bez_terminu(_: &Gra, _: &StanZad) -> i64 { 0 }

pub fn auto(cel: impl Fn(&Gra, &StanZad) -> String + Send + Sync + 'static, gdzie: &'static str,
    warunek: impl Fn(&Gra, &StanZad) -> bool + Send + Sync + 'static) -> Etap {
    Etap { cel: Box::new(cel), gdzie, akcja: "", warunek: Box::new(warunek), powod: Box::new(pusty), wykonaj: Box::new(nic), licz: "", baza: Box::new(zero), postep: Box::new(bez) }
}
pub fn oddaj(cel: impl Fn(&Gra, &StanZad) -> String + Send + Sync + 'static, gdzie: &'static str, akcja: &'static str,
    powod: impl Fn(&Gra, &StanZad) -> String + Send + Sync + 'static, wykonaj: impl Fn(&mut Gra, &mut StanZad) -> R + Send + Sync + 'static) -> Etap {
    Etap { cel: Box::new(cel), gdzie, akcja, warunek: Box::new(nie), powod: Box::new(powod), wykonaj: Box::new(wykonaj), licz: "", baza: Box::new(zero), postep: Box::new(bez) }
}
impl Etap {
    pub fn p(mut self, f: impl Fn(&Gra, &StanZad) -> Option<(f64, f64)> + Send + Sync + 'static) -> Self { self.postep = Box::new(f); self }
    pub fn l(mut self, l: &'static str) -> Self { self.licz = l; self }
    pub fn b(mut self, f: impl Fn(&Gra) -> f64 + Send + Sync + 'static) -> Self { self.baza = Box::new(f); self }
}

pub struct Zad {
    pub id: &'static str,
    pub glowna: bool,
    pub tytul: &'static str,
    pub kto: &'static str,
    /// gdzie przyjąć zlecenie (zadania poboczne)
    pub gdzie: &'static str,
    pub wstep: FG,
    /// wymagane wcześniej wykonane zadanie
    pub po: &'static str,
    pub dostepne: FD,
    /// ostatni dzień na wykonanie (0 – bez terminu)
    pub termin: FT,
    /// powtarzalne: przerwa w dniach (0 – jednorazowe)
    pub co_ile: i64,
    pub etapy: Vec<Etap>,
    pub nagroda_txt: FS,
    pub nagroda: FN,
}

pub fn zad() -> &'static [Zad] {
    static Z: OnceLock<Vec<Zad>> = OnceLock::new();
    Z.get_or_init(definicje)
}
pub fn zad_id(id: &str) -> Option<&'static Zad> { zad().iter().find(|z| z.id == id) }

/// Nazwy miejsc do komunikatów (te same punkty co w świecie 3D).
pub fn miejsce(id: &str) -> &'static str {
    match id {
        "blok" => "Twój blok (klatka B)", "blok2" => "Blok znajomych", "lawka" => "Ławka pod blokiem", "garaze" => "Garaże za blokiem",
        "park" => "Park miejski", "dzialki" => "Ogródki działkowe", "kosciol" => "Kościół parafialny", "poczta" => "Poczta",
        "pko" => "PKO", "spoldzielnia" => "Spółdzielnia Mieszkaniowa", "polmozbyt" => "Polmozbyt", "spozywczy" => "Sklep spożywczy",
        "m_kuchnia" => "kuchnia w mieszkaniu", "m_lazienka" => "łazienka w mieszkaniu", "m_drzwi" => "przedpokój (zejście do piwnicy)",
        "m_tv" => "telewizor w dużym pokoju", "m_meblosc" => "meblościanka z radiem", "z_kierownik" => "pokój kierownika w zakładzie",
        "z_pop" => "POP PZPR w zakładzie", "z_swietlica" => "świetlica zakładowa", "z_stanowisko" => "Twoje stanowisko w zakładzie",
        "kino" => "Kino", "domkultury" => "Dom Kultury",
        "bar" => "Bar mleczny", "bazar" => "Bazar", "dt" => "Dom Towarowy „Centrum”", "gielda" => "Giełda samochodowa",
        "kiosk" => "Kiosk „Ruch”", "mo" => "Komenda MO", "pewex" => "Pewex", "pks" => "Dworzec PKS", "przychodnia" => "Przychodnia rejonowa",
        "restauracja" => "Restauracja „Smakosz”", "urzad" => "Urząd Dzielnicy", "apteka" => "Apteka", "miesny" => "Sklep mięsny",
        "rybny" => "Sklep rybny", "monopolowy" => "Sklep monopolowy", "m_wersalka" => "wersalka w dużym pokoju",
        "z_kadry" => "kadry i płace w zakładzie", "z_magazyn" => "magazyn narzędziowy w zakładzie", "z_rada" => "Rada Zakładowa",
        "z_brama" => "portiernia zakładu",
        // garnizon (tylko żołnierz) i komenda MO (tylko funkcjonariusz) – nazwy stałe, kontrakt dla wątków A–D
        "g_kancelaria" => "kancelaria jednostki", "g_dowodca" => "gabinet dowódcy jednostki", "g_kwatermistrz" => "kwatermistrz jednostki",
        "g_pop" => "komórka polityczna jednostki", "g_swietlica" => "świetlica żołnierska", "g_stolowka" => "stołówka jednostki",
        "g_koszary" => "izba żołnierska w koszarach", "g_stanowisko" => "park sprzętu i warsztat jednostki", "g_plac" => "plac apelowy i poligon",
        "g_brama" => "wartownia jednostki",
        "k_dyzurka" => "dyżurka komendy MO", "k_naczelnik" => "gabinet naczelnika komendy", "k_izba" => "izba zatrzymań",
        "k_bron" => "magazyn broni i sprzętu MO", "k_kancelaria" => "kancelaria komendy", "k_pop" => "POP PZPR w komendzie",
        "k_stolowka" => "stołówka komendy", "k_brama" => "dyżurny przy wejściu do komendy", _ => "",
    }
}

// ------------------------------------------------------------------ pomocnicze
pub(crate) fn wodki(g: &Gra) -> f64 { g.ile("wodka") + g.ile("wyborowa") }
pub(crate) fn zabierz_wodki(g: &mut Gra, n: f64) {
    let a = g.ile("wodka").min(n);
    g.zabierz("wodka", a);
    if n - a > 1e-9 { g.zabierz("wyborowa", n - a); }
}
fn czekolady(g: &Gra) -> f64 { g.ile("czekolada") + g.ile("p_czekolada") }
fn brak(g: &Gra, tid: &str, n: f64, co: &str) -> String {
    if g.ile(tid) + 1e-9 >= n { s("") } else { format!("potrzeba: {} (masz {})", co, py_g(py_round_n(g.ile(tid), 1))) }
}
pub(crate) fn w_pracy(g: &Gra) -> String {
    if !g.zatrudniony { s("nie pracujesz w zakładzie") }
    else if !g.dzis_praca { s("tylko w dzień pracy") }
    else if g.godzina > 16.0 { s("po 16:00 wszyscy już wyszli") }
    else { s("") }
}
/// Godziny otwarcia miejsc służbowych (garnizon / komenda): tylko w służbie.
pub(crate) fn w_sluzbie(g: &Gra) -> String {
    if !g.sluzba() { s("tylko dla służby") }
    else if g.godzina > 22.0 || g.godzina < 5.0 { s("noc – tylko dyżurny") }
    else { s("") }
}
pub(crate) fn kw(g: &Gra, x: f64) -> f64 { Gra::zaokr(x * g.idx_cen()) }
fn kw_p(g: &Gra, x: f64) -> f64 { Gra::zaokr(x * g.idx_plac()) }
fn data_d(y: i64, m: i64, d: i64) -> i64 { D(y, m, d) }
fn i(x: i64) -> f64 { x as f64 }
fn rodzice(g: &Gra) -> bool { g.mieszkanie == "rodzice" }
fn od_startu(g: &Gra, dni: i64) -> bool { g.dzien >= start_dzien() + dni }

// ------------------------------------------------------------------ definicje
fn definicje() -> Vec<Zad> {
    let mut v = definicje_reczne();
    v.extend(crate::zadania_gen::definicje());
    v
}

fn definicje_reczne() -> Vec<Zad> {
    vec![
        // ============================================================ MISJE GŁÓWNE – życie
        Zad {
            id: "m_start", glowna: true, tytul: "Nowy w zakładzie", kto: "Kierownik wydziału", gdzie: "z_kierownik",
            wstep: fw(|g| format!("Kierownik wita Cię w zakładzie {}: „Najpierw pokaż, że umiesz robić, potem pogadamy o premii”.", g.zaklad)),
            po: "", dostepne: fd(|g| !g.sluzba()), termin: ft(bez_terminu), co_ile: 0,
            etapy: vec![
                auto(|_, _| s("Przepracuj 5 dniówek w zakładzie (zmiana 6:00–14:00)"), "z_stanowisko", |_, z| z.licz >= 5)
                    .l("dniowka").p(|_, z| Some((i(z.licz), 5.0))),
                oddaj(|_, _| s("Zgłoś się do kierownika po ocenę"), "z_kierownik", "Zgłoś się do kierownika", |g, _| w_pracy(g), |g, _| {
                    let t = format!("„No, {}, majster mówi, że się nie obijasz. Masz tu premię – i pamiętaj: w zakładzie liczą się dobre stosunki z ludźmi.”\n\nKierownik wyciąga z szuflady kopertę i paczkę „Carmenów”.", g.imie);
                    g.info("Rozmowa z kierownikiem", &t)?;
                    g.uplyw(0.5);
                    Ok(())
                }),
            ],
            nagroda_txt: fs(|g, _| format!("premia {} i +5 reputacji", zl(kw_p(g, 400.0)))),
            nagroda: fnag(|g, _| { let k = kw_p(g, 400.0); g.gotowka_zmien(k); g.reputacja += 5.0; }),
        },
        // To samo „pierwsze dni w pracy” dla żołnierza i funkcjonariusza – liczy się jak m_start (patrz `zrobione`).
        Zad {
            id: "g_start", glowna: true, tytul: "Nowy w jednostce", kto: "Dowódca jednostki", gdzie: "g_dowodca",
            wstep: fw(|g| format!("Dowódca przyjmuje Cię w jednostce: „{}, {} – najpierw pokażcie, że znacie regulamin, potem pogadamy o awansie i kwaterze”.", g.stopien_txt(), g.imie.split_whitespace().next().unwrap_or(&g.imie))),
            po: "", dostepne: fd(|g| g.zolnierz()), termin: ft(bez_terminu), co_ile: 0,
            etapy: vec![
                auto(|_, _| s("Odbądź 5 dni służby (zajęcia, wartownia, park sprzętu)"), "g_stanowisko", |_, z| z.licz >= 5)
                    .l("dniowka").p(|_, z| Some((i(z.licz), 5.0))),
                oddaj(|_, _| s("Zgłoś się do dowódcy po ocenę"), "g_dowodca", "Zgłoś się do dowódcy", |g, _| w_sluzbie(g), |g, _| {
                    let t = format!("„No, {}, dowódca kompanii mówi, że służba Wam idzie. Macie tu dodatek – i pamiętajcie: w wojsku liczy się dobra opinia u przełożonych i w komórce politycznej.”\n\nDowódca wyciąga z sejfu kopertę i paczkę „Sportów”.", g.stopien_txt());
                    g.info("Rozmowa z dowódcą", &t)?;
                    g.uplyw(0.5);
                    Ok(())
                }),
            ],
            nagroda_txt: fs(|g, _| format!("dodatek {} i +5 reputacji", zl(kw_p(g, 400.0)))),
            nagroda: fnag(|g, _| { let k = kw_p(g, 400.0); g.gotowka_zmien(k); g.reputacja += 5.0; }),
        },
        Zad {
            id: "k_start", glowna: true, tytul: "Nowy w komendzie", kto: "Naczelnik komendy", gdzie: "k_naczelnik",
            wstep: fw(|g| format!("Naczelnik wita Cię w komendzie: „{}, najpierw pokaż, że znasz teren i ludzi, potem pogadamy o awansie i mieszkaniu służbowym”.", g.imie.split_whitespace().next().unwrap_or(&g.imie))),
            po: "", dostepne: fd(|g| g.funkcjonariusz()), termin: ft(bez_terminu), co_ile: 0,
            etapy: vec![
                auto(|_, _| s("Odbądź 5 dni służby (dyżurka, patrol, dokumenty)"), "k_dyzurka", |_, z| z.licz >= 5)
                    .l("dniowka").p(|_, z| Some((i(z.licz), 5.0))),
                oddaj(|_, _| s("Zgłoś się do naczelnika po ocenę"), "k_naczelnik", "Zgłoś się do naczelnika", |g, _| w_sluzbie(g), |g, _| {
                    let t = "„No, towarzyszu, ludzie mówią, że się nie oszczędzacie. Macie tu dodatek – i pamiętajcie: w komendzie liczy się lojalność i dobre stosunki z oficerem politycznym.”\n\nNaczelnik wyciąga z szuflady kopertę i paczkę „Carmenów”.";
                    g.info("Rozmowa z naczelnikiem", t)?;
                    g.uplyw(0.5);
                    Ok(())
                }),
            ],
            nagroda_txt: fs(|g, _| format!("dodatek {} i +5 reputacji", zl(kw_p(g, 400.0)))),
            nagroda: fnag(|g, _| { let k = kw_p(g, 400.0); g.gotowka_zmien(k); g.reputacja += 5.0; }),
        },
        Zad {
            id: "m_ksiazeczka", glowna: true, tytul: "Własny kąt – książeczka mieszkaniowa", kto: "Mama", gdzie: "pko",
            wstep: fw(|g| format!("Mama przy kolacji: „{}, ty już dorosły człowiek. Załóż wreszcie książeczkę mieszkaniową, bo na M-3 czeka się latami!”", g.imie)),
            po: "m_start", dostepne: fd(|_| true), termin: ft(bez_terminu), co_ile: 0,
            etapy: vec![
                auto(|_, _| s("Załóż książeczkę mieszkaniową w PKO"), "pko", |g, _| g.ksiazeczka || !rodzice(g)),
                auto(|_, z| format!("Wpłać na wkład mieszkaniowy co najmniej {}", zl(z.baza)), "pko", |g, z| g.wklad + 1e-6 >= z.baza || !rodzice(g))
                    .b(|g| kw(g, 3000.0)).p(|g, z| Some((g.wklad, z.baza))),
            ],
            nagroda_txt: fs(|g, _| format!("babcia dokłada {} do wkładu, +5 nastroju", zl(kw(g, 1500.0)))),
            nagroda: fnag(|g, _| { if rodzice(g) { let k = kw(g, 1500.0); g.wklad += k; } g.nastroj += 5.0; }),
        },
        Zad {
            id: "m_mieszkanie", glowna: true, tytul: "Na swoim", kto: "Spółdzielnia Mieszkaniowa", gdzie: "spoldzielnia",
            wstep: fw(|_| s("Wkład to dopiero początek. Prezes spółdzielni rozkłada ręce: „Kolejka jest długa, obywatelu. Ale wszystko się da załatwić…”.")),
            po: "m_ksiazeczka", dostepne: fd(|_| true), termin: ft(bez_terminu), co_ile: 0,
            etapy: vec![
                auto(|_, _| s("Zbierz cały wymagany wkład mieszkaniowy"), "pko", |g, _| (g.ksiazeczka && g.wklad + 1e-6 >= g.wklad_wym) || !rodzice(g))
                    .p(|g, _| Some((g.wklad, g.wklad_wym.max(1.0)))),
                auto(|g, _| match g.mieszk_termin { Some(t) if t != 0 => format!("Doczekaj przydziału (około {} r.) – „koperta” dla prezesa przyspiesza", Data::z_ord(t).y),
                    _ => s("Doczekaj przydziału mieszkania") }, "spoldzielnia", |g, _| !rodzice(g))
                    .p(|g, z| match g.mieszk_termin { Some(t) if t > z.od => Some((i(g.dzien - z.od), i(t - z.od))), _ => None }),
            ],
            nagroda_txt: fs(|g, _| format!("rodzice dają {} na urządzenie mieszkania, +15 nastroju", zl(kw(g, 2000.0)))),
            nagroda: fnag(|g, _| { let k = kw(g, 2000.0); g.gotowka_zmien(k); g.nastroj += 15.0;
                g.log("Parapetówka! Sąsiedzi przynoszą sól i chleb, wujek – „Wyborową”. Pierwszy raz zamykasz drzwi na własny klucz.", "dobry"); }),
        },
        Zad {
            id: "m_auto", glowna: true, tytul: "Cztery kółka", kto: "Szwagier", gdzie: "polmozbyt",
            wstep: fw(|_| s("Szwagier pokazuje zdjęcie swojego malucha: „Bez auta to jak bez ręki. Złóż przedpłatę, a nuż przed emeryturą odbierzesz!”.")),
            po: "m_start", dostepne: fd(|g| od_startu(g, 30)), termin: ft(bez_terminu), co_ile: 0,
            etapy: vec![
                auto(|_, _| s("Złóż przedpłatę w Polmozbycie (albo zdobądź talon)"), "polmozbyt", |g, _| g.przedplata.is_some() || g.talon_do != 0 || g.samochod.is_some()),
                auto(|_, _| s("Zdobądź samochód – z przedpłaty, na talon, w Peweksie albo na giełdzie"), "polmozbyt", |g, _| g.samochod.is_some()),
            ],
            nagroda_txt: fs(|_, _| s("+10 nastroju, +3 reputacji, +3 znajomości")),
            nagroda: fnag(|g, _| { g.nastroj += 10.0; g.reputacja += 3.0; g.znajomosci += 3.0;
                g.log("Pierwsza przejażdżka po osiedlu – sąsiedzi wyglądają zza firanek. Auto trzeba będzie „opić” w garażach.", "dobry"); }),
        },
        Zad {
            id: "m_uklady", glowna: true, tytul: "Bez układów ani rusz", kto: "Wujek Zenek", gdzie: "blok2",
            wstep: fw(|_| s("Wujek Zenek przy imieninach: „W tym kraju nie ma rzeczy nie do załatwienia. Trzeba tylko znać ludzi – i wiedzieć, komu co zanieść.”")),
            po: "m_start", dostepne: fd(|g| od_startu(g, 14)), termin: ft(bez_terminu), co_ile: 0,
            etapy: vec![
                auto(|_, _| s("Odwiedź znajomych z prezentem (2 razy)"), "blok2", |_, z| z.licz >= 2)
                    .l("Odwiedź znajomych").p(|_, z| Some((i(z.licz), 2.0))),
                auto(|_, _| s("Zbuduj znajomości do poziomu 30"), "", |g, _| g.znajomosci >= 30.0).p(|g, _| Some((g.znajomosci, 30.0))),
            ],
            nagroda_txt: fs(|_, _| s("wujek załatwia 2 kg mięsa „spod lady”, +5 znajomości")),
            nagroda: fnag(|g, _| { g.dodaj("mieso", 2.0); g.znajomosci += 5.0; }),
        },
        // ============================================================ MISJE GŁÓWNE – historia
        Zad {
            id: "h_sierpien", glowna: true, tytul: "Sierpień ’80", kto: "Koledzy z wydziału", gdzie: "z_swietlica",
            wstep: fw(|_| s("Strajkuje Stocznia Gdańska, w zakładach w całym kraju stają maszyny. Na Twojej świetlicy zbierają się ludzie…")),
            po: "", dostepne: fd(|g| g.dzien >= data_d(1980, 8, 14) && g.dzien <= data_d(1981, 12, 12) && g.cywil_w_pracy()),
            termin: ft(|_, _| data_d(1981, 12, 12)), co_ile: 0,
            etapy: vec![
                oddaj(|_, _| s("Idź na zebranie na świetlicy zakładowej"), "z_swietlica", "Idź na zebranie na świetlicy", |g, _| w_pracy(g), |g, z| {
                    let i = g.wybor("Zebranie na świetlicy", "Na stole lista 21 postulatów z Gdańska. Ktoś z komitetu strajkowego pyta, czy się podpiszesz. Sekretarz POP stoi w drzwiach i notuje nazwiska.",
                        &sv(&["Podpisuję postulaty", "Popieram linię partii", "Trzymam się z boku"]))?;
                    g.uplyw(1.0);
                    z.wybor = i + 1;
                    match i {
                        0 => { g.opozycja += 5.0; g.sb += 2.0; g.log("Podpisujesz. Ręka lekko drży, ale koledzy klepią Cię po plecach.", "dobry"); }
                        1 => { g.reputacja += 3.0; g.opozycja -= 2.0; g.log("Mówisz, że trzeba pracować, a nie strajkować. Część sali odwraca wzrok.", "info"); }
                        _ => { g.log("Stoisz pod ścianą i nic nie mówisz. Jak większość.", "info"); }
                    }
                    Ok(())
                }),
                auto(|_, z| match z.wybor { 1 => s("Zapisz się do NSZZ „Solidarność” (od 17 września 1980)"),
                    2 => s("Zapisz się do PZPR (albo w niej zostań)"), _ => s("Przetrwaj „karnawał Solidarności” do czerwca 1981") },
                    "z_swietlica", |g, z| match z.wybor { 1 => g.solidarnosc, 2 => g.partia, _ => g.dzien >= data_d(1981, 6, 1) }),
            ],
            nagroda_txt: fs(|_, z| match z.wybor { 1 => s("+10 nastroju, +5 opozycji"), 2 => s("+6 reputacji, szybszy przydział mieszkania"), 3 => s("+4 nastroju"), _ => s("zależy od Twojego wyboru") }),
            nagroda: fnag(|g, z| match z.wybor {
                1 => { g.nastroj += 10.0; g.opozycja += 5.0; g.log("Pierwszy raz od lat czujesz, że coś od Ciebie zależy.", "dobry"); }
                2 => { g.reputacja += 6.0; g.przyspiesz_mieszkanie(90); g.log("Sekretarz klepie Cię po ramieniu: „Przy przydziałach będziemy pamiętać”.", "info"); }
                _ => { g.nastroj += 4.0; }
            }),
        },
        Zad {
            id: "h_stan", glowna: true, tytul: "Zima wasza, wiosna nasza", kto: "Stan wojenny", gdzie: "m_meblosc",
            wstep: fw(|_| s("13 grudnia 1981. Telefony głuche, na ulicach czołgi i koksowniki. Trzeba jakoś przetrwać.")),
            po: "", dostepne: fd(|g| g.dzien >= data_d(1981, 12, 13) && g.dzien < data_d(1983, 7, 22)), termin: ft(bez_terminu), co_ile: 0,
            etapy: vec![
                auto(|_, _| s("Zrób zapasy: 3 konserwy i 2 kg kaszy"), "spozywczy", |g, _| g.ile("konserwa") >= 3.0 && g.ile("kasza") >= 2.0)
                    .p(|g, _| Some((g.ile("konserwa").min(3.0) + g.ile("kasza").min(2.0), 5.0))),
                auto(|_, _| s("Słuchaj Radia Wolna Europa przez zagłuszarki (3 razy)"), "m_meblosc", |_, z| z.licz >= 3)
                    .l("Wolna Europa").p(|_, z| Some((i(z.licz), 3.0))),
                auto(|_, _| s("Przetrwaj do zniesienia stanu wojennego (22 lipca 1983)"), "", |g, _| g.dzien >= data_d(1983, 7, 22))
                    .p(|g, _| Some((i(g.dzien - data_d(1981, 12, 13)), i(data_d(1983, 7, 22) - data_d(1981, 12, 13))))),
            ],
            nagroda_txt: fs(|_, _| s("+10 nastroju, +5 zdrowia")),
            nagroda: fnag(|g, _| { g.nastroj += 10.0; g.zdrowie += 5.0; g.log("Stan wojenny zniesiony. Internowani wracają do domów, ale kartki zostają.", "event"); }),
        },
        Zad {
            id: "h_1989", glowna: true, tytul: "Okrągły Stół", kto: "Rok 1989", gdzie: "m_tv",
            wstep: fw(|_| s("W Magdalence i w Pałacu Namiestnikowskim władza siada do rozmów z opozycją. Coś się kończy – albo zaczyna.")),
            po: "", dostepne: fd(|g| g.dzien >= data_d(1989, 2, 6)), termin: ft(bez_terminu), co_ile: 0,
            etapy: vec![
                auto(|_, _| s("Obejrzyj w telewizji relację z obrad Okrągłego Stołu"), "m_tv", |g, z| z.licz >= 1 || g.dzien > data_d(1989, 6, 3)).l("telewizj"),
                auto(|_, _| s("Idź na wybory 4 czerwca 1989"), "", |g, _| g.flaga("glosowal_89") || g.dzien > data_d(1989, 6, 4)),
                auto(|_, _| s("Dotrwaj do końca 1989 roku"), "", |g, _| g.dzien >= data_d(1989, 12, 31))
                    .p(|g, z| Some((i(g.dzien - z.od), i((data_d(1989, 12, 31) - z.od).max(1))))),
            ],
            nagroda_txt: fs(|_, _| s("+10 nastroju – i nowa Polska")),
            nagroda: fnag(|g, _| { g.nastroj += 10.0; }),
        },
        // ============================================================ ZADANIA POBOCZNE
        Zad {
            id: "s_papier", glowna: false, tytul: "Papier dla pani Haliny", kto: "Pani Halina z parteru", gdzie: "blok",
            wstep: fw(|g| format!("„{}, złotko, w spożywczym znowu nie ma papieru, a ja z moim biodrem w kolejce nie postoję. Przyniesiesz mi cztery rolki? Oddam pieniądze i coś dołożę.”", g.imie)),
            po: "", dostepne: fd(|g| od_startu(g, 3)), termin: ft(|_, z| z.przyjete + 14), co_ile: 120,
            etapy: vec![
                oddaj(|_, _| s("Przynieś pani Halinie 4 rolki papieru toaletowego"), "blok", "Zanieś papier pani Halinie",
                    |g, _| brak(g, "papier", 4.0, "4 rolki papieru"), |g, _| {
                        g.zabierz("papier", 4.0);
                        let k = g.cena("papier", None).1 * 4.0;
                        g.gotowka_zmien(k);
                        g.log("Pani Halina chowa rolki do szafki „na czarną godzinę” i oddaje pieniądze co do grosza.", "info");
                        Ok(())
                    }).p(|g, _| Some((g.ile("papier"), 4.0))),
            ],
            nagroda_txt: fs(|_, _| s("zwrot pieniędzy, 2 słoiki przetworów, +3 znajomości")),
            nagroda: fnag(|g, _| { g.dodaj("przetwory", 2.0); g.znajomosci += 3.0; g.nastroj += 2.0; }),
        },
        Zad {
            id: "s_pomarancze", glowna: false, tytul: "Pomarańcze na Wigilię", kto: "Mama", gdzie: "m_kuchnia",
            wstep: fw(|_| s("„Na Wigilię muszą być pomarańcze, jak co roku. Rzucają je tylko przed świętami – postaraj się, dziecko. Dwa kilo wystarczą.”")),
            po: "", dostepne: fd(|g| { let d = g.data(); d.m == 12 && d.d <= 20 }),
            termin: ft(|g, _| data_d(g.data().y, 12, 24)), co_ile: 300,
            etapy: vec![
                oddaj(|_, _| s("Przynieś mamie 2 kg pomarańczy"), "m_kuchnia", "Daj mamie pomarańcze",
                    |g, _| brak(g, "pomarancze", 2.0, "2 kg pomarańczy"), |g, _| {
                        g.zabierz("pomarancze", 2.0);
                        g.log("Pomarańcze lądują w kryształowej misie. W całym mieszkaniu pachnie świętami.", "dobry");
                        Ok(())
                    }).p(|g, _| Some((g.ile("pomarancze"), 2.0))),
            ],
            nagroda_txt: fs(|_, _| s("+8 nastroju, +2 zdrowia, makowiec od mamy")),
            nagroda: fnag(|g, _| { g.nastroj += 8.0; g.zdrowie += 2.0; }),
        },
        Zad {
            id: "s_hydraulik", glowna: false, tytul: "Cieknący kran", kto: "Tata", gdzie: "m_lazienka",
            wstep: fw(|_| s("„Kran w łazience cieknie od tygodnia. Pan Zdzisio ze spółdzielni przyjdzie, ale wiesz… bez flaszki nawet nie spojrzy. Załatw jakąś porządną.”")),
            po: "", dostepne: fd(|g| od_startu(g, 20) && rodzice(g)), termin: ft(|_, z| z.przyjete + 21), co_ile: 0,
            etapy: vec![
                oddaj(|_, _| s("Postaw flaszkę hydraulikowi"), "m_lazienka", "Daj flaszkę hydraulikowi",
                    |g, _| if wodki(g) >= 1.0 { s("") } else { s("potrzeba butelki wódki") }, |g, _| {
                        zabierz_wodki(g, 1.0);
                        g.uplyw(0.5);
                        g.log("Pan Zdzisio wymienia uszczelkę w kwadrans, flaszkę chowa do torby z narzędziami: „Jakby co – wiecie, gdzie mnie szukać”.", "info");
                        Ok(())
                    }).p(|g, _| Some((wodki(g).min(1.0), 1.0))),
            ],
            nagroda_txt: fs(|_, _| s("+5 nastroju, +3 znajomości (hydraulik „swój”)")),
            nagroda: fnag(|g, _| { g.nastroj += 5.0; g.znajomosci += 3.0; }),
        },
        Zad {
            id: "s_kawa", glowna: false, tytul: "Kawa dla kierownika", kto: "Pani Bożenka, sekretarka", gdzie: "z_kierownik",
            wstep: fw(|g| format!("„Szef od miesiąca pije Inkę i jest nie do wytrzymania. Jakby {} zdobył{} prawdziwą kawę…” – mruga pani Bożenka.", g.p("pan", "pani"), g.p("", "a"))),
            po: "", dostepne: fd(|g| od_startu(g, 40) && g.cywil_w_pracy()), termin: ft(|_, z| z.przyjete + 14), co_ile: 180,
            etapy: vec![
                oddaj(|_, _| s("Przynieś kierownikowi paczkę prawdziwej kawy"), "z_kierownik", "Postaw kierownikowi kawę",
                    |g, _| { let w = w_pracy(g); if !w.is_empty() { w } else if g.ile("kawa") >= 1.0 || g.ile("p_kawa") >= 1.0 { s("") } else { s("potrzeba kawy naturalnej (albo Jacobsa z Peweksu)") } },
                    |g, _| {
                        if g.ile("p_kawa") >= 1.0 { g.zabierz("p_kawa", 1.0); g.reputacja += 3.0; g.log("Jacobs Krönung! Kierownik wącha paczkę jak perfumy.", "dobry"); }
                        else { g.zabierz("kawa", 1.0); g.log("Kierownik parzy „szwagierkę” w szklance i od razu weselszy.", "dobry"); }
                        Ok(())
                    }),
            ],
            nagroda_txt: fs(|_, _| s("+8 reputacji, kierownik chętniej porozmawia o podwyżce")),
            nagroda: fnag(|g, _| { g.reputacja += 8.0; g.cooldown.shift_remove("podwyzka"); }),
        },
        Zad {
            id: "s_babcia", glowna: false, tytul: "Lekarstwa dla babci", kto: "Babcia Stasia", gdzie: "blok2",
            wstep: fw(|_| s("Babcia Stasia z drugiego bloku łapie Cię za rękaw: „Ciśnienie mi skacze, a w aptece pustki. Kup mi dwie Polopiryny i Rutinoscorbin, dobrze?”")),
            po: "", dostepne: fd(|g| od_startu(g, 10)), termin: ft(|_, z| z.przyjete + 10), co_ile: 150,
            etapy: vec![
                oddaj(|_, _| s("Przynieś babci 2 × Polopirynę i 1 × Rutinoscorbin"), "blok2", "Zanieś babci lekarstwa",
                    |g, _| { let a = brak(g, "leki", 2.0, "2 × Polopiryna"); if !a.is_empty() { a } else { brak(g, "witaminy", 1.0, "Rutinoscorbin") } },
                    |g, _| { g.zabierz("leki", 2.0); g.zabierz("witaminy", 1.0);
                        g.log("Babcia wciska Ci do kieszeni zwinięty banknot: „Bierz, bierz, na lody”.", "info"); Ok(()) })
                    .p(|g, _| Some((g.ile("leki").min(2.0) + g.ile("witaminy").min(1.0), 3.0))),
            ],
            nagroda_txt: fs(|g, _| format!("{} od babci, +4 nastroju", zl(kw(g, 300.0)))),
            nagroda: fnag(|g, _| { let k = kw(g, 300.0); g.gotowka_zmien(k); g.nastroj += 4.0; }),
        },
        Zad {
            id: "s_kolejka", glowna: false, tytul: "Szkoła kolejkowa", kto: "Pani Krysia z ławki", gdzie: "lawka",
            wstep: fw(|_| s("„Do kolejki trzeba mieć nosa i cierpliwość, młody człowieku. Postój swoje – osiem godzin – to pogadamy. Powiem ci, gdzie i kiedy co rzucają.”")),
            po: "", dostepne: fd(|g| od_startu(g, 5)), termin: ft(|_, z| z.przyjete + 30), co_ile: 0,
            etapy: vec![
                auto(|_, _| s("Postój w kolejkach łącznie 8 godzin"), "spozywczy", |g, z| g.stat_v("kolejki_h") - z.baza >= 8.0)
                    .b(|g| g.stat_v("kolejki_h")).p(|g, z| Some((g.stat_v("kolejki_h") - z.baza, 8.0))),
                oddaj(|_, _| s("Wróć do pani Krysi na ławkę"), "lawka", "Pogadaj z panią Krysią", pusty, |g, _| {
                    g.info("Pani Krysia", "„No, widzę, że się nadajesz. Słuchaj: mięso rzucają we wtorki i czwartki rano, papier – jak przyjedzie Star z Kostrzyna. A kierowniczka mięsnego lubi czekoladę.”")?;
                    Ok(())
                }),
            ],
            nagroda_txt: fs(|_, _| s("+6 znajomości, 1 kg cukru i rolka papieru z jej zapasów")),
            nagroda: fnag(|g, _| { g.znajomosci += 6.0; g.dodaj("cukier", 1.0); g.dodaj("papier", 1.0); }),
        },
        Zad {
            id: "s_mecz", glowna: false, tytul: "Mundial w telewizji", kto: "Koledzy z garaży", gdzie: "garaze",
            wstep: fw(|g| format!("„Mundial {}! Oglądamy u Heńka w garażu na „Neptunie”. Ty stawiasz piwo – sześć butelek, bo nas sporo.”", g.data().y)),
            po: "", dostepne: fd(|g| { let d = g.data(); match d.y { 1978 => (d.m == 5 && d.d >= 25) || (d.m == 6 && d.d <= 20),
                1982 => d.m == 6 || (d.m == 7 && d.d <= 8), 1986 => (d.m == 5 && d.d >= 25) || (d.m == 6 && d.d <= 25), _ => false } }),
            termin: ft(|g, _| { let y = g.data().y; if y == 1982 { data_d(1982, 7, 11) } else { data_d(y, 6, 28) } }), co_ile: 200,
            etapy: vec![
                oddaj(|_, _| s("Przynieś 6 piw na mecz"), "garaze", "Przynieś piwo na mecz",
                    |g, _| brak(g, "piwo", 6.0, "6 piw"), |g, _| {
                        g.zabierz("piwo", 6.0);
                        g.uplyw(2.0);
                        let t = match g.data().y {
                            1978 => "Polska wychodzi z grupy, Lato strzela, ale Deyna nie trafia karnego z Argentyną. „Panie, jak można!”",
                            1982 => "Boniek strzela Belgii trzy bramki! Polska trzecia na świecie – garaż trzęsie się od krzyku.",
                            _ => "Polska odpada z Brazylią 0:4, ale wieczoru w garażu i tak nie zapomnicie.",
                        };
                        g.log(t, "event");
                        Ok(())
                    }).p(|g, _| Some((g.ile("piwo"), 6.0))),
            ],
            nagroda_txt: fs(|_, _| s("+10 nastroju, +4 znajomości")),
            nagroda: fnag(|g, _| { g.nastroj += 10.0; g.znajomosci += 4.0; }),
        },
        Zad {
            id: "s_bibula", glowna: false, tytul: "Paczka od wikarego", kto: "Ksiądz wikary", gdzie: "kosciol",
            wstep: fw(|_| s("Po mszy wikary prosi Cię do zakrystii: „Jest paczka z książkami. Trzeba ją zanieść pod czternastkę w drugim bloku. Tylko ostrożnie – wiesz, jakie czasy.”")),
            po: "", dostepne: fd(|g| g.dzien >= data_d(1982, 1, 15) && g.dzien <= data_d(1988, 12, 31) && (g.opozycja >= 5.0 || g.solidarnosc) && !g.tw),
            termin: ft(|_, z| z.przyjete + 10), co_ile: 180,
            etapy: vec![
                oddaj(|_, _| s("Odbierz paczkę z bibułą w zakrystii"), "kosciol", "Odbierz paczkę od wikarego", |g, _| g.w_godz(7, 20), |g, _| {
                    g.dodaj("bibula", 3.0);
                    g.log("Trzy egzemplarze „Tygodnika Mazowsze” zawinięte w „Trybunę Ludu”. Ironia losu.", "info");
                    Ok(())
                }),
                oddaj(|_, _| s("Zanieś bibułę pod czternastkę w drugim bloku"), "blok2", "Zanieś bibułę pod czternastkę",
                    |g, _| brak(g, "bibula", 3.0, "3 egzemplarze bibuły"), |g, _| {
                        g.zabierz("bibula", 3.0);
                        if g.los.random() < 0.15 { g.sb += 6.0; g.log("Ktoś z sąsiadów długo patrzy zza firanki. Lepiej przez jakiś czas nie rzucać się w oczy.", "zly"); }
                        else { g.log("Drzwi uchylają się na łańcuchu, paczka znika w środku. „Dziękujemy. Niech pan uważa.”", "info"); }
                        Ok(())
                    }),
            ],
            nagroda_txt: fs(|_, _| s("+6 opozycji, +5 nastroju")),
            nagroda: fnag(|g, _| { g.opozycja += 6.0; g.nastroj += 5.0; }),
        },
        Zad {
            id: "s_dzinsy", glowna: false, tytul: "Dżinsy dla kuzyna Mietka", kto: "Kuzyn Mietek", gdzie: "blok2",
            wstep: fw(|_| s("Kuzyn Mietek idzie na zabawę w Domu Kultury: „Załatw mi dżinsy, prawdziwe Levisy, z naszywką. Zapłacę więcej niż w Peweksie, słowo!”")),
            po: "", dostepne: fd(|g| od_startu(g, 25) && g.towar_w_epoce("p_jeansy")), termin: ft(|_, z| z.przyjete + 30), co_ile: 0,
            etapy: vec![
                oddaj(|_, _| s("Zdobądź dżinsy (z Peweksu albo „szyte” z bazaru) i oddaj Mietkowi"), "blok2", "Oddaj dżinsy Mietkowi",
                    |g, _| if g.trwale_ma("p_jeansy") || g.trwale_ma("b_jeansy") { s("") } else { s("potrzebne dżinsy (Pewex albo bazar)") }, |g, _| {
                        let (kto, k) = if g.trwale_ma("p_jeansy") { ("p_jeansy", g.cena("p_jeansy", Some("pewex")).1 * g.kurs() * 1.4) }
                            else { ("b_jeansy", g.cena("b_jeansy", Some("bazar")).1 * 1.1) };
                        g.trwale.retain(|x| x != kto);
                        let k = Gra::zaokr(k);
                        g.gotowka_zmien(k);
                        let t = format!("Mietek przymierza dżinsy w przedpokoju i odlicza {}. „Laski padną!”", zl(k));
                        g.log(&t, "dobry");
                        Ok(())
                    }),
            ],
            nagroda_txt: fs(|_, _| s("Mietek płaci z nawiązką, +3 znajomości")),
            nagroda: fnag(|g, _| { g.znajomosci += 3.0; }),
        },
        Zad {
            id: "s_guma", glowna: false, tytul: "Gumy Donald dla Jacusia", kto: "Jacuś spod trzepaka", gdzie: "park",
            wstep: fw(|_| s("Jacuś, syn sąsiada, ma oczy jak spodki: „A pan… a pan może kupić w Peweksie gumy Donald? Trzy! Brakuje mi historyjki numer 49!”")),
            po: "", dostepne: fd(|g| od_startu(g, 15) && g.towar_w_epoce("p_guma")), termin: ft(|_, z| z.przyjete + 20), co_ile: 200,
            etapy: vec![
                oddaj(|_, _| s("Kup w Peweksie 3 gumy Donald i daj Jacusiowi"), "park", "Daj Jacusiowi gumy Donald",
                    |g, _| brak(g, "p_guma", 3.0, "3 gumy Donald"), |g, _| {
                        g.zabierz("p_guma", 3.0);
                        g.log("Jacuś rozwija historyjki drżącymi rękami. Jest! Numer 49! Ojciec Jacusia kiwa Ci głową z balkonu.", "dobry");
                        Ok(())
                    }).p(|g, _| Some((g.ile("p_guma"), 3.0))),
            ],
            nagroda_txt: fs(|_, _| s("+5 nastroju, +3 znajomości")),
            nagroda: fnag(|g, _| { g.nastroj += 5.0; g.znajomosci += 3.0; }),
        },
        Zad {
            id: "s_imieniny", glowna: false, tytul: "Imieniny taty", kto: "Mama", gdzie: "m_kuchnia",
            wstep: fw(|_| s("„W sobotę imieniny ojca, przyjdą wujkowie. Potrzebuję półtora kilo mięsa na schabowe i flaszkę. Pomożesz?”")),
            po: "", dostepne: fd(|g| od_startu(g, 50) && rodzice(g)), termin: ft(|_, z| z.przyjete + 7), co_ile: 365,
            etapy: vec![
                oddaj(|_, _| s("Przynieś mamie 1,5 kg mięsa i butelkę wódki"), "m_kuchnia", "Daj mamie zakupy na imieniny",
                    |g, _| { let a = brak(g, "mieso", 1.5, "1,5 kg mięsa"); if !a.is_empty() { a } else if wodki(g) >= 1.0 { s("") } else { s("potrzeba butelki wódki") } },
                    |g, _| { g.zabierz("mieso", 1.5); zabierz_wodki(g, 1.0);
                        g.log("Sałatka jarzynowa, schabowe, galareta i „Sto lat”. Wujek Zenek opowiada ten sam dowcip co rok temu.", "dobry"); Ok(()) })
                    .p(|g, _| Some((g.ile("mieso").min(1.5) + wodki(g).min(1.0), 2.5))),
            ],
            nagroda_txt: fs(|_, _| s("+7 nastroju, +2 znajomości")),
            nagroda: fnag(|g, _| { g.nastroj += 7.0; g.znajomosci += 2.0; }),
        },
        Zad {
            id: "s_list", glowna: false, tytul: "List do cioci w Chicago", kto: "Ciocia Wanda z Chicago", gdzie: "poczta",
            wstep: fw(|_| s("Na poczcie czeka kartka od cioci Wandy z Chicago: „Napiszcie, jak Wam się żyje, kochani”. Adres zwrotny po angielsku, znaczek z Lincolnem.")),
            po: "", dostepne: fd(|g| od_startu(g, 20)), termin: ft(|_, z| z.przyjete + 120), co_ile: 365,
            etapy: vec![
                oddaj(|g, _| format!("Wyślij list lotniczy do Chicago ({})", zl(kw(g, 30.0))), "poczta", "Wyślij list lotniczy do Chicago",
                    |g, _| { let w = g.w_godz(8, 18); if !w.is_empty() { w } else if g.gotowka >= kw(g, 30.0) { s("") } else { s("brak pieniędzy na znaczki") } },
                    |g, _| { let k = kw(g, 30.0); g.gotowka_zmien(-k);
                        g.log("Piszesz o kolejkach tak, żeby cenzor nie miał się do czego przyczepić. Koperta z biało-czerwonym paskiem „Par avion”.", "info"); Ok(()) }),
                auto(|_, _| s("Czekaj na odpowiedź zza oceanu (ok. 5 tygodni)"), "poczta", |g, z| g.dzien - z.od >= 35)
                    .p(|g, z| Some((i(g.dzien - z.od), 35.0))),
                oddaj(|_, _| s("Odbierz paczkę od cioci na poczcie"), "poczta", "Odbierz paczkę od cioci", |g, _| g.w_godz(8, 18), |g, _| {
                    g.dolary = py_round_n(g.dolary + 30.0, 2);
                    g.dodaj("p_czekolada", 2.0); g.dodaj("p_kawa", 1.0);
                    g.log("Paczka pachnie Ameryką: czekolady, kawa, a w liście – trzy banknoty po 10 dolarów. Celnik coś grzebał, ale niewiele zginęło.", "dobry");
                    Ok(())
                }),
            ],
            nagroda_txt: fs(|_, _| s("$ 30, 2 czekolady Milka i kawa Jacobs, +6 nastroju")),
            nagroda: fnag(|g, _| { g.nastroj += 6.0; }),
        },
        Zad {
            id: "s_czyn", glowna: false, tytul: "Czyn społeczny", kto: "Sekretarz POP", gdzie: "z_pop",
            wstep: fw(|_| s("Sekretarz POP wiesza na tablicy plakat: „Zakład pracy wzorowej!”. „Plan trzeba dowieźć, towarzyszu. Trzy razy zostańcie po szychcie – pójdzie w sprawozdaniu do KW.”")),
            po: "", dostepne: fd(|g| od_startu(g, 30) && g.cywil_w_pracy()), termin: ft(|_, z| z.przyjete + 21), co_ile: 200,
            etapy: vec![
                auto(|_, _| s("Zostań 3 razy na nadgodzinach po szychcie"), "z_stanowisko", |_, z| z.licz >= 3)
                    .l("Nadgodziny").p(|_, z| Some((i(z.licz), 3.0))),
                oddaj(|_, _| s("Zamelduj wykonanie czynu w POP"), "z_pop", "Zamelduj wykonanie czynu", |g, _| w_pracy(g), |g, _| {
                    g.log("Twoje nazwisko trafia na tablicę przodowników. Ktoś dopisał długopisem „lizus”.", "info");
                    Ok(())
                }),
            ],
            nagroda_txt: fs(|g, _| format!("premia {} i +8 reputacji", zl(kw_p(g, 300.0)))),
            nagroda: fnag(|g, _| { let k = kw_p(g, 300.0); g.gotowka_zmien(k); g.reputacja += if g.partia { 12.0 } else { 8.0 }; g.opozycja -= 2.0; }),
        },
        Zad {
            id: "s_walkman", glowna: false, tytul: "Walkman dla syna dyrektora", kto: "Dyrektor zakładu", gdzie: "z_kierownik",
            wstep: fw(|_| s("Dyrektor zagląda do pokoju kierownika i mówi jakby od niechcenia: „Syn ma osiemnastkę, marzy o walkmanie. Gdyby ktoś pomógł… zapamiętam to przy regulacji płac.”")),
            po: "", dostepne: fd(|g| g.towar_w_epoce("p_walkman") && g.cywil_w_pracy() && g.reputacja >= 40.0), termin: ft(|_, z| z.przyjete + 45), co_ile: 0,
            etapy: vec![
                oddaj(|_, _| s("Kup walkmana Sony w Peweksie i podaruj dyrektorowi"), "z_kierownik", "Podaruj dyrektorowi walkmana",
                    |g, _| { let w = w_pracy(g); if !w.is_empty() { w } else if g.trwale_ma("p_walkman") { s("") } else { s("potrzebny walkman Sony (Pewex)") } },
                    |g, _| { g.trwale.retain(|x| x != "p_walkman");
                        g.log("Dyrektor zamyka pudełko w szufladzie biurka. „Porozmawiamy o pana… o Twojej przyszłości”.", "info"); Ok(()) }),
            ],
            nagroda_txt: fs(|_, _| s("wyższa grupa zaszeregowania (+10% pensji), +10 reputacji")),
            nagroda: fnag(|g, _| { g.pensja_baza = py_round_n(g.pensja_baza * 1.1, 2); g.reputacja += 10.0;
                g.log("Od przyszłego miesiąca wyższa grupa zaszeregowania. Koledzy jakby chłodniejsi.", "dobry"); }),
        },
        Zad {
            id: "s_farba", glowna: false, tytul: "Farba dla taty", kto: "Tata", gdzie: "m_drzwi",
            wstep: fw(|_| s("„Piwnica się sypie, a farby w sklepie nie ma od pół roku. U was w zakładzie farby pełno, co?” – tata puszcza oko.")),
            po: "", dostepne: fd(|g| od_startu(g, 35) && g.cywil_w_pracy() && rodzice(g)), termin: ft(|_, z| z.przyjete + 21), co_ile: 240,
            etapy: vec![
                oddaj(|_, _| s("Przynieś tacie 2 × materiał „wyniesiony” z zakładu"), "m_drzwi", "Daj tacie materiał z zakładu",
                    |g, _| brak(g, "material", 2.0, "2 × materiał z zakładu („Wynieś coś z zakładu”)"), |g, _| {
                        g.zabierz("material", 2.0);
                        g.log("Tata z dumą maluje piwnicę na zielono – „jak w wojsku”. Resztę farby wymienia u sąsiada na śruby.", "info");
                        Ok(())
                    }).p(|g, _| Some((g.ile("material"), 2.0))),
            ],
            nagroda_txt: fs(|_, _| s("+5 nastroju i „Wyborowa” od taty")),
            nagroda: fnag(|g, _| { g.nastroj += 5.0; g.dodaj("wyborowa", 1.0); }),
        },
        Zad {
            id: "s_wesele", glowna: false, tytul: "Wódka na wesele kuzynki", kto: "Ciotka Józefa", gdzie: "blok2",
            wstep: fw(|_| s("Ciotka Józefa wyprawia wesele córce: „Na kartki dostanę ledwo parę butelek, a gości będzie sześćdziesiąt! Załatw sześć flaszek – oddam z nawiązką.”")),
            po: "", dostepne: fd(|g| od_startu(g, 60)), termin: ft(|_, z| z.przyjete + 30), co_ile: 0,
            etapy: vec![
                oddaj(|_, _| s("Przynieś ciotce 6 butelek wódki"), "blok2", "Oddaj ciotce wódkę na wesele",
                    |g, _| if wodki(g) >= 6.0 { s("") } else { format!("potrzeba 6 butelek wódki (masz {})", py_g(wodki(g))) }, |g, _| {
                        zabierz_wodki(g, 6.0);
                        let k = Gra::zaokr(g.cena("wodka", None).1 * 6.0 * 1.2);
                        g.gotowka_zmien(k);
                        let t = format!("Ciotka liczy butelki dwa razy i odlicza {}. „Przyjdziesz na poprawiny!”", zl(k));
                        g.log(&t, "dobry");
                        Ok(())
                    }).p(|g, _| Some((wodki(g), 6.0))),
            ],
            nagroda_txt: fs(|_, _| s("zwrot z nawiązką, +6 znajomości, +4 nastroju")),
            nagroda: fnag(|g, _| { g.znajomosci += 6.0; g.nastroj += 4.0; }),
        },
        Zad {
            id: "s_komunia", glowna: false, tytul: "Komunia chrześniaka", kto: "Siostra", gdzie: "kosciol",
            wstep: fw(|_| s("Siostra przypomina: „W maju komunia Tomka, a ty jesteś chrzestny! Przyjdź na mszę i przynieś mu coś słodkiego – zegarek kupi babcia”.")),
            po: "", dostepne: fd(|g| { let d = g.data(); d.m == 5 && d.d <= 15 }), termin: ft(|g, _| data_d(g.data().y, 5, 31)), co_ile: 300,
            etapy: vec![
                oddaj(|_, _| s("Daj chrześniakowi 2 czekolady"), "kosciol", "Daj chrześniakowi prezent",
                    |g, _| if czekolady(g) >= 2.0 { s("") } else { s("potrzeba 2 czekolad") }, |g, _| {
                        let a = g.ile("czekolada").min(2.0);
                        g.zabierz("czekolada", a);
                        if 2.0 - a > 1e-9 { g.zabierz("p_czekolada", 2.0 - a); }
                        g.log("Tomek w białej albie chowa czekolady do kieszeni, zanim zobaczy mama.", "dobry");
                        Ok(())
                    }).p(|g, _| Some((czekolady(g), 2.0))),
                auto(|_, _| s("Bądź na mszy w parafii"), "kosciol", |_, z| z.licz >= 1).l("Msza"),
            ],
            nagroda_txt: fs(|_, _| s("+6 nastroju, +3 reputacji")),
            nagroda: fnag(|g, _| { g.nastroj += 6.0; g.reputacja += 3.0; }),
        },
        Zad {
            id: "s_dzialka", glowna: false, tytul: "Pomoc na działce", kto: "Pan Józef z ROD", gdzie: "dzialki",
            wstep: fw(|_| s("Pan Józef opiera się na grabiach: „Krzyż mnie łupie, a tu pomidory trzeba palikować. Pomożesz staremu? Nie zostaniesz bez zapłaty”.")),
            po: "", dostepne: fd(|g| { let d = g.data(); (5..=9).contains(&d.m) && od_startu(g, 7) }), termin: ft(|_, z| z.przyjete + 14), co_ile: 120,
            etapy: vec![
                oddaj(|_, _| s("Popracuj 3 godziny na działce pana Józefa"), "dzialki", "Pomóż panu Józefowi na działce",
                    |g, _| { if g.godzina > 18.0 { s("robi się ciemno") } else if !g.ma_czas(3.0) { s("za mało czasu (3 h)") } else { s("") } },
                    |g, _| { g.uplyw(3.0); g.zdrowie += 2.0;
                        g.log("Palikujesz pomidory, pan Józef opowiada o wojnie. Na koniec – kompot z altanki.", "info"); Ok(()) }),
            ],
            nagroda_txt: fs(|_, _| s("3 słoiki przetworów i jajka ze wsi, +3 nastroju")),
            nagroda: fnag(|g, _| { g.dodaj("przetwory", 3.0); g.dodaj("jajka", 1.0); g.nastroj += 3.0; }),
        },
    ]
}

// ------------------------------------------------------------------ silnik zadań
impl Gra {
    pub fn zrobione(&self, id: &str) -> bool {
        let ok = |i: &str| self.zadania.get(i).map(|z| z.stan == "zrobione" || z.razy > 0).unwrap_or(false);
        // pierwsze dni w pracy żołnierza i milicjanta zastępują „Nowy w zakładzie”
        ok(id) || (id == "m_start" && (ok("g_start") || ok("k_start")))
    }

    fn zad_ustaw(&mut self, id: &str, st: StanZad) {
        if let Some(e) = self.zadania.get_mut(id) { *e = st; } else { self.zadania.insert(id.to_string(), st); }
    }

    fn zad_etap_start(&self, z: &Zad, st: &mut StanZad) {
        st.od = self.dzien;
        st.licz = 0;
        if let Some(e) = z.etapy.get(st.etap as usize) { st.baza = (e.baza)(self); }
    }

    fn zad_ogloszenie(&mut self, z: &Zad) {
        let t = format!("Nowe zlecenie – {}: „{}”. Zajrzyj: {}.", z.kto, z.tytul, miejsce(z.gdzie));
        self.log(&t, "zadanie");
    }

    fn zad_rozpocznij(&mut self, z: &Zad) {
        let mut st = self.zadania.get(z.id).cloned().unwrap_or_default();
        st.stan = s("aktywne");
        st.etap = 0;
        st.wybor = 0;
        st.przyjete = self.dzien;
        self.zad_etap_start(z, &mut st);
        let cel = (z.etapy[0].cel)(self, &st);
        self.zad_ustaw(z.id, st);
        let t = if z.glowna { format!("★ Nowa misja: „{}”. {} Cel: {}.", z.tytul, (z.wstep)(self), cel) }
            else { format!("Przyjęte zadanie: „{}”. Cel: {}.", z.tytul, cel) };
        self.log(&t, "zadanie");
    }

    fn zad_dalej(&mut self, z: &Zad, st: &mut StanZad) {
        let byl = (z.etapy[st.etap as usize].cel)(self, st);
        st.etap += 1;
        if (st.etap as usize) < z.etapy.len() {
            self.zad_etap_start(z, st);
            let nast = (z.etapy[st.etap as usize].cel)(self, st);
            let t = format!("✔ „{}”: {}. Teraz: {}.", z.tytul, byl, nast);
            self.log(&t, "zadanie");
        }
    }

    fn zad_koniec(&mut self, z: &Zad, mut st: StanZad) {
        let nagr = (z.nagroda_txt)(self, &st);
        st.stan = s("zrobione");
        st.razy += 1;
        st.cd = self.dzien + z.co_ile;
        self.zad_ustaw(z.id, st.clone());
        let t = format!("★ {} wykonana: „{}”! Nagroda: {}.", if z.glowna { "Misja" } else { "Sprawa" }, z.tytul, nagr);
        self.log(&t, "zadanie");
        (z.nagroda)(self, &st);
    }

    fn zad_postep(&mut self, z: &Zad, mut st: StanZad) {
        let t = (z.termin)(self, &st);
        if t > 0 && self.dzien > t {
            st.stan = s("nieudane");
            st.cd = self.dzien + z.co_ile.max(30);
            self.zad_ustaw(z.id, st);
            let txt = format!("✖ Nie udało się: „{}” – minął termin. {} jest rozczarowan{}.", z.tytul, z.kto, if z.kto.starts_with("Pani") || z.kto.starts_with("Mama") || z.kto.starts_with("Babcia") || z.kto.starts_with("Ciotka") || z.kto.starts_with("Ciocia") || z.kto.starts_with("Siostra") { "a" } else { "y" });
            self.log(&txt, "zly");
            if !z.glowna { self.reputacja -= 2.0; self.znajomosci -= 1.0; }
            return;
        }
        let mut n = 0;
        while (st.etap as usize) < z.etapy.len() && n < 8 {
            let e = &z.etapy[st.etap as usize];
            if !e.akcja.is_empty() || !(e.warunek)(self, &st) { break; }
            self.zad_dalej(z, &mut st);
            n += 1;
        }
        let koniec = st.etap as usize >= z.etapy.len();
        self.zad_ustaw(z.id, st.clone());
        if koniec { self.zad_koniec(z, st); }
    }

    /// Po każdej akcji i po każdym dniu: nowe misje i zlecenia, postęp, terminy.
    pub fn zadania_sprawdz(&mut self) {
        if crate::zgodnosc() || self.koniec.is_some() { return; }
        // limit ogłoszeń z puli liczony raz na całe sprawdzenie
        let mut pula_wolna = self.cd("zlecenie_pula") && self.zadania.iter().filter(|(k, v)| z_puli(k) && v.stan == "dostepne").count() < MAX_ZLECEN;
        for z in zad() {
            let st = self.zadania.get(z.id).cloned();
            match st {
                None => {
                    if !z.po.is_empty() && !self.zrobione(z.po) { continue; }
                    let pula = z_puli(z.id);
                    if pula && !(pula_wolna && self.pula_dzis(z.id)) { continue; }
                    if !(z.dostepne)(self) { continue; }
                    if z.glowna { self.zad_rozpocznij(z); } else {
                        self.zad_ustaw(z.id, StanZad { stan: s("dostepne"), od: self.dzien, ..Default::default() });
                        self.zad_ogloszenie(z);
                        if pula { self.ustaw_cd("zlecenie_pula", ODSTEP_ZLECEN); pula_wolna = false; }
                    }
                }
                Some(st) => match st.stan.as_str() {
                    "dostepne" => {
                        let przeterm = z_puli(z.id) && self.dzien - st.od > WAZNOSC_ZLECENIA;
                        if przeterm || !(z.dostepne)(self) {
                            if przeterm { let k = format!("zl_{}", z.id); self.ustaw_cd(&k, POWROT_ZLECENIA); }
                            if st.razy > 0 {
                                // powtarzalne – wraca do historii jako wykonane
                                let n = StanZad { stan: s("zrobione"), razy: st.razy, cd: self.dzien + z.co_ile.max(30), ..Default::default() };
                                self.zad_ustaw(z.id, n);
                            } else { self.zadania.shift_remove(z.id); }
                        }
                    }
                    "aktywne" => self.zad_postep(z, st),
                    _ => {
                        let wraca = !z.glowna && (z.co_ile > 0 || st.stan == "porzucone") && self.dzien >= st.cd;
                        let pula = z_puli(z.id);
                        if wraca && (!pula || (pula_wolna && self.pula_dzis(z.id))) && (z.dostepne)(self) {
                            let n = StanZad { stan: s("dostepne"), razy: st.razy, cd: st.cd, od: self.dzien, ..Default::default() };
                            self.zad_ustaw(z.id, n);
                            self.zad_ogloszenie(z);
                            if pula { self.ustaw_cd("zlecenie_pula", ODSTEP_ZLECEN); pula_wolna = false; }
                        }
                    }
                },
            }
        }
    }

    /// Zlecenia z puli pojawiają się w różne dni, a nie zawsze pierwsze z listy.
    fn pula_dzis(&self, id: &str) -> bool {
        let h = id.bytes().fold(7u64, |a, b| a.wrapping_mul(31).wrapping_add(b as u64));
        (h.wrapping_add(self.dzien as u64)) % 5 == 0
    }

    /// Licznik akcji („Odwiedź znajomych”, „Nadgodziny”…) dla bieżących etapów.
    pub fn zadania_akcja(&mut self, nazwa: &str) {
        if crate::zgodnosc() { return; }
        for z in zad() {
            if let Some(st) = self.zadania.get_mut(z.id) {
                if st.stan != "aktywne" { continue; }
                if let Some(e) = z.etapy.get(st.etap as usize) {
                    if !e.licz.is_empty() && e.licz != "dniowka" && nazwa.contains(e.licz) { st.licz += 1; }
                }
            }
        }
    }

    /// Koniec dnia, w którym gracz był w pracy.
    pub fn zadania_dniowka(&mut self) {
        if crate::zgodnosc() || !self.dzis_praca { return; }
        for z in zad() {
            if let Some(st) = self.zadania.get_mut(z.id) {
                if st.stan != "aktywne" { continue; }
                if z.etapy.get(st.etap as usize).map(|e| e.licz == "dniowka").unwrap_or(false) { st.licz += 1; }
            }
        }
    }

    pub fn akcje_zadan(&self, l: &mut Lista) {
        if crate::zgodnosc() { return; }
        let daleko = self.w_podrozy.is_some();
        for z in zad() {
            let st = match self.zadania.get(z.id) { Some(x) => x, None => continue };
            match st.stan.as_str() {
                "dostepne" if !z.glowna => {
                    let id = z.id;
                    let n = format!("Zlecenie – {}: „{}”", z.kto, z.tytul);
                    let powod = if daleko { "jesteś w innym mieście" } else if !self.ma_czas(0.25) { "za późno na rozmowy" } else { "" };
                    l.a_gdzie("Zadania", &n, "rozmowa", Rc::new(move |g: &mut Gra| g.zad_przyjmij(id)), powod, z.gdzie);
                }
                "aktywne" => {
                    let e = match z.etapy.get(st.etap as usize) { Some(e) if !e.akcja.is_empty() => e, _ => continue };
                    let n = format!("„{}”: {}", z.tytul, e.akcja);
                    let mut powod = (e.powod)(self, st);
                    if daleko { powod = s("jesteś w innym mieście"); } else if powod.is_empty() && !self.ma_czas(0.25) { powod = s("za późno na to dziś"); }
                    let id = z.id;
                    l.a_gdzie("Zadania", &n, if z.glowna { "misja" } else { "zadanie" }, Rc::new(move |g: &mut Gra| g.zad_oddaj(id)), &powod, e.gdzie);
                }
                _ => {}
            }
        }
    }

    fn zad_termin_txt(&self, z: &Zad, st: &StanZad) -> String {
        let t = (z.termin)(self, st);
        if t > 0 { format!("\nTermin: do {}.", krotka_data(t)) } else { s("") }
    }

    pub fn zad_przyjmij(&mut self, id: &str) -> R {
        let z = match zad_id(id) { Some(z) => z, None => return Ok(()) };
        let st = self.zadania.get(id).cloned().unwrap_or_default();
        if st.stan != "dostepne" { self.log("Tej sprawy już nie ma.", "zly"); return Ok(()); }
        self.uplyw(0.25);
        let proba = StanZad { przyjete: self.dzien, od: self.dzien, ..st.clone() };
        let t = format!("{}\n\nNagroda: {}.{}", (z.wstep)(self), (z.nagroda_txt)(self, &proba), self.zad_termin_txt(z, &proba));
        let tyt = format!("{} – „{}”", z.kto, z.tytul);
        let i = self.wybor(&tyt, &t, &sv(&["Dobrze, załatwię to", "Nie teraz"]))?;
        if i != 0 { self.log("„No trudno, może innym razem.”", "info"); return Ok(()); }
        self.zad_rozpocznij(z);
        Ok(())
    }

    pub fn zad_oddaj(&mut self, id: &str) -> R {
        let z = match zad_id(id) { Some(z) => z, None => return Ok(()) };
        let mut st = match self.zadania.get(id) { Some(x) if x.stan == "aktywne" => x.clone(), _ => { self.log("To zadanie jest już nieaktualne.", "zly"); return Ok(()); } };
        let e = match z.etapy.get(st.etap as usize) { Some(e) if !e.akcja.is_empty() => e, _ => return Ok(()) };
        let p = (e.powod)(self, &st);
        if !p.is_empty() { let t = format!("{}: {}.", e.akcja, p); self.log(&t, "zly"); return Ok(()); }
        self.uplyw(0.25);
        (e.wykonaj)(self, &mut st)?;
        self.zad_dalej(z, &mut st);
        let koniec = st.etap as usize >= z.etapy.len();
        self.zad_ustaw(id, st.clone());
        if koniec { self.zad_koniec(z, st); }
        Ok(())
    }

    /// Rezygnacja z zadania pobocznego (wróci po 2 tygodniach).
    pub fn zad_porzuc(&mut self, id: &str) -> bool {
        let z = match zad_id(id) { Some(z) if !z.glowna => z, _ => return false };
        let mut st = match self.zadania.get(id) { Some(x) if x.stan == "aktywne" => x.clone(), _ => return false };
        st.stan = s("porzucone");
        st.cd = self.dzien + 14;
        self.zad_ustaw(id, st);
        let t = format!("Rezygnujesz z zadania „{}”. {} kiwa głową bez słowa.", z.tytul, z.kto);
        self.log(&t, "info");
        self.reputacja = (self.reputacja - 1.0).max(0.0);
        true
    }

    /// Porządkuje stan zadań po wczytaniu zapisu.
    pub fn zadania_napraw(&mut self) {
        self.zadania.retain(|k, v| zad_id(k).is_some() && STANY.contains(&v.stan.as_str()));
        for (k, v) in self.zadania.iter_mut() {
            let n = zad_id(k).map(|z| z.etapy.len() as i64).unwrap_or(0);
            v.etap = v.etap.clamp(0, n);
            v.licz = v.licz.clamp(0, 100_000);
            v.razy = v.razy.clamp(0, 1000);
            v.wybor = v.wybor.clamp(0, 9);
            if !v.baza.is_finite() { v.baza = 0.0; }
            if v.stan == "aktywne" && v.etap >= n { v.etap = (n - 1).max(0); }
        }
    }

    pub fn zadania_ile(&self) -> i64 { self.zadania.values().filter(|z| z.razy > 0).count() as i64 }

    pub fn zadania_json(&self) -> Value {
        let mut v = vec![];
        for z in zad() {
            let st = match self.zadania.get(z.id) { Some(x) => x, None => continue };
            if st.stan != "aktywne" && st.stan != "dostepne" {
                // historia: interfejs pokazuje tylko tytuł, stan i liczbę wykonań
                v.push(json!({"id": z.id, "glowna": z.glowna, "tytul": z.tytul, "kto": z.kto, "stan": st.stan, "razy": st.razy, "etapy": [], "gdzie": "",
                    "wybor": wybor_txt(z.id, st.wybor).map(|(e, k)| json!([crate::zadania_gen::tekst(self, e), k])).unwrap_or(Value::Null)}));
                continue;
            }
            let zrob = st.stan == "zrobione";
            let akt = if st.stan == "aktywne" { z.etapy.get(st.etap as usize) } else { None };
            let etapy: Vec<Value> = z.etapy.iter().enumerate().map(|(i, e)| {
                let i = i as i64;
                let widac = zrob || (st.stan != "dostepne" && i <= st.etap);
                json!({"cel": if widac { (e.cel)(self, st) } else { s("…") }, "ok": zrob || (st.stan != "dostepne" && i < st.etap), "gdzie": if widac { e.gdzie } else { "" }})
            }).collect();
            let postep = akt.and_then(|e| (e.postep)(self, st)).map(|(a, b)| json!([py_round_n(a.max(0.0).min(b), 1), py_round_n(b, 1)]));
            let gdzie = if st.stan == "dostepne" { z.gdzie } else { akt.map(|e| e.gdzie).unwrap_or("") };
            let powod = akt.map(|e| if e.akcja.is_empty() { s("") } else { (e.powod)(self, st) }).unwrap_or_default();
            let gotowe = akt.map(|e| !e.akcja.is_empty() && powod.is_empty()).unwrap_or(false);
            let t = if st.stan == "aktywne" { (z.termin)(self, st) } else { 0 };
            v.push(json!({
                "id": z.id, "glowna": z.glowna, "tytul": z.tytul, "kto": z.kto, "stan": st.stan, "etap": st.etap,
                "etapy": etapy, "cel": akt.map(|e| (e.cel)(self, st)).unwrap_or_default(), "akcja": akt.map(|e| e.akcja).unwrap_or(""),
                "gdzie": gdzie, "gdzie_n": miejsce(gdzie), "postep": postep, "gotowe": gotowe, "powod": powod,
                "termin": if t > 0 { krotka_data(t) } else { s("") }, "dni": if t > 0 { t - self.dzien } else { -1 },
                "nagroda": (z.nagroda_txt)(self, st), "wstep": if st.stan == "dostepne" || (z.glowna && st.stan == "aktywne") { (z.wstep)(self) } else { s("") }, "razy": st.razy,
                "wybor": wybor_txt(z.id, st.wybor).map(|(e, k)| json!([crate::zadania_gen::tekst(self, e), k])).unwrap_or(Value::Null),
            }));
        }
        Value::Array(v)
    }
}

#[cfg(test)]
mod testy {
    use super::*;
    use crate::los::Los;

    fn gra() -> Gra {
        let mut g = Gra::nowa("Jan Testowy", "M", "Radom", false, Los::nowy(7), Ui { bot: true, ..Default::default() }).unwrap();
        g.zadania_sprawdz();
        g
    }
    fn dzien(g: &mut Gra) {
        // test nie gra o przeżycie: jedzenie i zdrowie z urzędu
        g.dodaj("konserwa", 1.0); g.dodaj("chleb", 1.0); g.zdrowie = 80.0; g.nastroj = 60.0;
        g.zadania_dniowka(); g.nastepny_dzien().unwrap(); g.ogranicz(); g.zadania_sprawdz();
        assert!(g.koniec.is_none(), "gra nie powinna się skończyć");
    }
    fn akcja(g: &mut Gra, fragment: &str) -> Option<bool> {
        let a = g.akcje().into_iter().find(|a| a.nazwa.contains(fragment))?;
        if !a.ok { return Some(false); }
        (a.f)(g).unwrap();
        g.zadania_akcja(&a.nazwa);
        g.ogranicz();
        g.zadania_sprawdz();
        Some(true)
    }
    fn stan(g: &Gra, id: &str) -> String { g.zadania.get(id).map(|z| z.stan.clone()).unwrap_or_default() }

    #[test]
    fn misja_startowa() {
        let mut g = gra();
        assert_eq!(stan(&g, "m_start"), "aktywne");
        let mut n = 0;
        while g.zadania["m_start"].etap == 0 && n < 30 { dzien(&mut g); n += 1; }
        assert_eq!(g.zadania["m_start"].etap, 1, "po 5 dniówkach etap 2");
        // poczekaj na dzień pracy
        let mut n = 0;
        while !g.dzis_praca && n < 5 { dzien(&mut g); n += 1; }
        let przed = g.gotowka;
        assert_eq!(akcja(&mut g, "Zgłoś się do kierownika"), Some(true));
        assert_eq!(stan(&g, "m_start"), "zrobione");
        assert!(g.gotowka > przed, "premia wypłacona");
        assert_eq!(stan(&g, "m_ksiazeczka"), "aktywne", "następna misja startuje");
    }

    #[test]
    fn zlecenie_papier_i_termin() {
        let mut g = gra();
        for _ in 0..4 { dzien(&mut g); }
        assert_eq!(stan(&g, "s_papier"), "dostepne");
        assert_eq!(akcja(&mut g, "Zlecenie – Pani Halina"), Some(true));
        assert_eq!(stan(&g, "s_papier"), "aktywne");
        g.zabierz("papier", 100.0);
        assert_eq!(akcja(&mut g, "Zanieś papier pani Halinie"), Some(false), "bez papieru nie można");
        g.dodaj("papier", 5.0);
        let p0 = g.ile("przetwory");
        assert_eq!(akcja(&mut g, "Zanieś papier pani Halinie"), Some(true));
        assert_eq!(stan(&g, "s_papier"), "zrobione");
        assert!((g.ile("papier") - 1.0).abs() < 1e-9);
        assert!(g.ile("przetwory") >= p0 + 2.0);
        // termin: babcia (10 dni)
        for _ in 0..8 { dzien(&mut g); }
        assert_eq!(stan(&g, "s_babcia"), "dostepne");
        assert_eq!(akcja(&mut g, "Zlecenie – Babcia Stasia"), Some(true));
        for _ in 0..12 { dzien(&mut g); }
        assert_eq!(stan(&g, "s_babcia"), "nieudane");
        // powtarzalne: papier wraca po 120 dniach
        for _ in 0..125 { dzien(&mut g); }
        assert_eq!(stan(&g, "s_papier"), "dostepne");
        assert_eq!(g.zadania["s_papier"].razy, 1);
    }

    #[test]
    fn porzucenie_i_naprawa() {
        let mut g = gra();
        for _ in 0..4 { dzien(&mut g); }
        akcja(&mut g, "Zlecenie – Pani Halina");
        assert!(g.zad_porzuc("s_papier"));
        assert!(!g.zad_porzuc("m_start"), "misji głównej nie można porzucić");
        assert_eq!(stan(&g, "s_papier"), "porzucone");
        g.zadania.insert(s("nie_ma_takiego"), StanZad { stan: s("aktywne"), ..Default::default() });
        g.zadania.insert(s("s_kawa"), StanZad { stan: s("hakerskie"), ..Default::default() });
        if let Some(z) = g.zadania.get_mut("m_start") { z.etap = 99; z.licz = -5; }
        g.zadania_napraw();
        assert!(!g.zadania.contains_key("nie_ma_takiego") && !g.zadania.contains_key("s_kawa"));
        assert_eq!(g.zadania["m_start"].etap, 1);
        assert_eq!(g.zadania["m_start"].licz, 0);
        let _ = g.akcje();
        let _ = g.zadania_json();
    }

    #[test]
    fn sierpien_wybor() {
        let mut g = gra();
        g.dzien = D(1980, 8, 18);
        g.rozpocznij_dzien().unwrap();
        g.zadania_sprawdz();
        assert_eq!(stan(&g, "h_sierpien"), "aktywne");
        let mut n = 0;
        while !g.dzis_praca && n < 5 { dzien(&mut g); n += 1; }
        assert_eq!(akcja(&mut g, "Idź na zebranie na świetlicy"), Some(true));
        assert_eq!(g.zadania["h_sierpien"].wybor, 1);
        while g.dzien < D(1980, 9, 20) { dzien(&mut g); }
        let mut n = 0;
        while !g.dzis_praca && n < 5 { dzien(&mut g); n += 1; }
        akcja(&mut g, "Solidarność”");
        assert!(g.solidarnosc);
        assert_eq!(stan(&g, "h_sierpien"), "zrobione");
    }
}
