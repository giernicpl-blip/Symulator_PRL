#![recursion_limit = "512"]
//! Symulator PRL – silnik gry w Rust (WebAssembly). Port 1:1 wersji w Pythonie.
pub mod los;
pub mod narz;
pub mod dane;
pub mod gra;
pub mod dzien;
pub mod historia;
pub mod losowe;
pub mod akcje;
pub mod akcje2;
pub mod podroze;
pub mod milicja;
pub mod zadania;
pub mod fuchy;
pub mod sluzba;
pub mod wojsko;
pub mod poligon;
pub mod akcje_woj;
pub mod milicja_sluzba;
pub mod milicja_akcje;
pub mod zadania_gen;
pub mod most;
pub mod konta;
pub mod wasm;

use std::sync::atomic::{AtomicBool, Ordering};
/// Tryb zgodności z wersją w Pythonie (także jej błędami) – tylko do testów porównawczych.
pub static ZGODNOSC: AtomicBool = AtomicBool::new(false);
pub fn zgodnosc() -> bool { ZGODNOSC.load(Ordering::Relaxed) }
