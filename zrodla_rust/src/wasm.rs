//! Interfejs WebAssembly: jedna funkcja `prl_wywolaj` przyjmuje JSON {"f": nazwa, "a": [argumenty]}.
use crate::{konta, most};
fn r(x: Result<String, String>) -> (bool, String) { match x { Ok(v) => (true, v), Err(e) => (false, e) } }
use serde_json::Value;
use std::cell::RefCell;

thread_local! { static WYNIK: RefCell<Vec<u8>> = RefCell::new(Vec::new()); }

#[no_mangle]
pub extern "C" fn prl_alokuj(n: usize) -> *mut u8 {
    let mut v = Vec::<u8>::with_capacity(n.max(1));
    let p = v.as_mut_ptr();
    std::mem::forget(v);
    p
}

/// # Safety
/// `p` musi pochodzić z `prl_alokuj(n)`.
#[no_mangle]
pub unsafe extern "C" fn prl_zwolnij(p: *mut u8, n: usize) { drop(Vec::from_raw_parts(p, 0, n.max(1))); }

#[no_mangle]
pub extern "C" fn prl_wynik_ptr() -> *const u8 { WYNIK.with(|w| w.borrow().as_ptr()) }
#[no_mangle]
pub extern "C" fn prl_wynik_dl() -> usize { WYNIK.with(|w| w.borrow().len()) }

fn arg_s(a: &[Value], i: usize) -> String { a.get(i).and_then(|v| v.as_str()).unwrap_or("").to_string() }
fn arg_i(a: &[Value], i: usize) -> i64 { a.get(i).and_then(|v| v.as_f64()).map(|x| if x.is_finite() { x.trunc() as i64 } else { 0 }).unwrap_or(0) }

/// Wywołanie z JSON-a; zwraca (czy_ok, tekst)
pub fn wywolaj(zad: &str) -> (bool, String) {
    let v: Value = match serde_json::from_str(zad) { Ok(v) => v, Err(_) => return (false, "złe zapytanie".into()) };
    let f = v.get("f").and_then(|x| x.as_str()).unwrap_or("");
    let pusty = vec![];
    let a = v.get("a").and_then(|x| x.as_array()).unwrap_or(&pusty);
    match f {
        "nowa_gra" => match most::nowa_gra(&arg_s(a, 0), &arg_s(a, 1), &arg_s(a, 2), a.get(3).and_then(|x| x.as_bool()).unwrap_or(false), a.get(4).and_then(|x| x.as_f64()).unwrap_or(1.0) as u64, a.get(5).and_then(|x| x.as_bool()).unwrap_or(false), a.get(6).and_then(|x| x.as_i64()).unwrap_or(0)) {
            Ok(x) => (true, x), Err(e) => (false, e) },
        "wczytaj" => match most::wczytaj(&arg_s(a, 0)) { Ok(()) => (true, "true".into()), Err(e) => (false, e) },
        "zapisz" => (true, most::zapisz()),
        "start" => (true, most::start(&arg_s(a, 0), a.get(1).map(|_| arg_i(a, 1)).unwrap_or(-1), &arg_s(a, 2))),
        "odpowiedz" => (true, most::odpowiedz(a.first().and_then(|x| x.as_f64()).filter(|x| x.is_finite()).map(|x| x.trunc() as i64))),
        "stan" => (true, most::stan()),
        "sklep_kup" => (true, most::sklep_kup(&arg_s(a, 0), arg_i(a, 1))),
        "sklep_spod_lady" => (true, most::sklep_spod_lady()),
        "sklep_lista" => (true, most::sklep_lista(&arg_s(a, 0))),
        "sklep_wyjdz" => { most::sklep_wyjdz(); (true, "true".into()) }
        "podsumowanie" => (true, most::podsumowanie()),
        "pomoc" => (true, most::pomoc()),
        "miasta" => (true, most::miasta()),
        "konto_utworz" => r(konta::utworz(&arg_s(a, 0), &arg_s(a, 1), &arg_s(a, 2), &arg_s(a, 3))),
        "konto_zaloguj" => r(konta::zaloguj(&arg_s(a, 0), &arg_s(a, 1))),
        "konto_wyloguj" => { konta::wyloguj(); (true, "true".into()) }
        "konto_zmien_haslo" => r(konta::zmien_haslo(&arg_s(a, 0), &arg_s(a, 1), &arg_s(a, 2), &arg_s(a, 3))),
        "szyfruj" => r(konta::szyfruj(&arg_s(a, 0), &arg_s(a, 1), &arg_s(a, 2))),
        "odszyfruj" => r(konta::odszyfruj(&arg_s(a, 0), &arg_s(a, 1))),
        "podpisz" => r(konta::podpisz(&arg_s(a, 0))),
        "sprawdz" => (true, if konta::sprawdz(&arg_s(a, 0), &arg_s(a, 1), &arg_s(a, 2)) { "true".into() } else { "false".into() }),
        "kod" => r(konta::kod(&arg_s(a, 0))),
        "majatek" => (true, most::majatek()),
        "zadanie_porzuc" => (true, most::zadanie_porzuc(&arg_s(a, 0))),
        _ => (false, format!("nieznana funkcja {}", f.chars().take(30).collect::<String>())),
    }
}

/// # Safety
/// `p` wskazuje `n` bajtów UTF-8 przekazanych przez JS.
#[no_mangle]
pub unsafe extern "C" fn prl_wywolaj(p: *const u8, n: usize) -> i32 {
    let s = std::str::from_utf8(std::slice::from_raw_parts(p, n)).unwrap_or("");
    let (ok, w) = wywolaj(s);
    WYNIK.with(|x| *x.borrow_mut() = w.into_bytes());
    if ok { 0 } else { 1 }
}
