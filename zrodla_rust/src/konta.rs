//! Konta lokalne: hasło -> Argon2id -> klucz, zapisy szyfrowane AES-256-GCM, tożsamość gracza Ed25519.
//! Losowość dostarcza przeglądarka (crypto.getRandomValues) – moduł WASM jej nie wymyśla.

use aes_gcm::aead::{Aead, KeyInit, Payload};
use aes_gcm::{Aes256Gcm, Nonce};
use argon2::{Algorithm, Argon2, Params, Version};
use base64::engine::general_purpose::STANDARD as B64;
use base64::Engine;
use ed25519_dalek::{Signature, Signer, SigningKey, VerifyingKey};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::cell::RefCell;

const ARGON_M: u32 = 19456; // KiB (19 MiB) – zalecenie OWASP dla Argon2id
const ARGON_T: u32 = 2;
const ARGON_P: u32 = 1;

#[derive(Serialize, Deserialize, Clone)]
pub struct Konto {
    pub v: u32,
    pub login: String,
    pub imie: String,
    pub sol: String,
    pub m: u32,
    pub t: u32,
    pub weryf: String,
    pub klucz: String,
    #[serde(rename = "pub")]
    pub publ: String,
    pub sek: String,
    pub kod: String,
    #[serde(default)]
    pub staty: serde_json::Value,
}

struct Sesja { login: String, glowny: [u8; 32], podpis: SigningKey }

thread_local! { static SESJA: RefCell<Option<Sesja>> = const { RefCell::new(None) }; }

fn b64d(s: &str) -> Result<Vec<u8>, String> { B64.decode(s.as_bytes()).map_err(|_| "złe dane (base64)".to_string()) }

fn kek(haslo: &str, sol: &[u8], m: u32, t: u32) -> Result<[u8; 32], String> {
    if !(8192..=65536).contains(&m) || !(1..=4).contains(&t) { return Err("nieprawidłowe parametry konta".into()); }
    let p = Params::new(m, t, ARGON_P, Some(32)).map_err(|_| "argon2")?;
    let mut out = [0u8; 32];
    Argon2::new(Algorithm::Argon2id, Version::V0x13, p).hash_password_into(haslo.as_bytes(), sol, &mut out).map_err(|_| "argon2".to_string())?;
    Ok(out)
}

fn weryfikator(k: &[u8; 32]) -> [u8; 32] {
    let mut h = Sha256::new();
    h.update(b"prl-weryfikator-v1");
    h.update(k);
    h.finalize().into()
}

fn szyfruj_k(klucz: &[u8; 32], nonce: &[u8], dane: &[u8], aad: &[u8]) -> Result<String, String> {
    if nonce.len() != 12 { return Err("nonce".into()); }
    let c = Aes256Gcm::new(klucz.into());
    let mut out = nonce.to_vec();
    out.extend(c.encrypt(Nonce::from_slice(nonce), Payload { msg: dane, aad }).map_err(|_| "szyfrowanie".to_string())?);
    Ok(B64.encode(out))
}

fn odszyfruj_k(klucz: &[u8; 32], b: &str, aad: &[u8]) -> Result<Vec<u8>, String> {
    let d = b64d(b)?;
    if d.len() < 12 + 16 { return Err("uszkodzone dane".into()); }
    let c = Aes256Gcm::new(klucz.into());
    c.decrypt(Nonce::from_slice(&d[..12]), Payload { msg: &d[12..], aad }).map_err(|_| "złe hasło albo uszkodzone dane".to_string())
}

/// Kod znajomego = 10 bajtów SHA-256 klucza publicznego w base32 (16 znaków, np. ABCD-EFGH-JKLM-NPQR).
pub fn kod_z_pub(publ: &[u8]) -> String {
    const ALF: &[u8; 32] = b"ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let h: [u8; 32] = Sha256::digest(publ).into();
    let mut bity: u128 = 0;
    for b in &h[..10] { bity = (bity << 8) | *b as u128; }
    let mut s = String::new();
    for i in 0..16 {
        let v = ((bity >> (75 - 5 * i)) & 31) as usize;
        if i > 0 && i % 4 == 0 { s.push('-'); }
        s.push(ALF[v] as char);
    }
    s
}

pub fn login_ok(l: &str) -> bool {
    let n = l.chars().count();
    (3..=24).contains(&n) && l.chars().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '_' || c == '-' || c == '.')
}

/// losowe: 92 bajty z crypto.getRandomValues (16 sól, 32 klucz główny, 32 klucz podpisu, 12 nonce)
pub fn utworz(login: &str, haslo: &str, imie: &str, losowe_b64: &str) -> Result<String, String> {
    let login = login.trim().to_lowercase();
    if !login_ok(&login) { return Err("login: 3–24 znaki, małe litery, cyfry, kropka, myślnik lub podkreślnik".into()); }
    if haslo.chars().count() < 8 { return Err("hasło musi mieć co najmniej 8 znaków".into()); }
    if haslo.len() > 512 { return Err("hasło jest za długie".into()); }
    let imie: String = imie.chars().filter(|c| !c.is_control()).take(24).collect::<String>().trim().to_string();
    if imie.is_empty() { return Err("podaj imię gracza".into()); }
    let los = b64d(losowe_b64)?;
    if los.len() < 92 { return Err("za mało losowości".into()); }
    let (sol, glowny, seed, nonce) = (&los[0..16], &los[16..48], &los[48..80], &los[80..92]);
    let k = kek(haslo, sol, ARGON_M, ARGON_T)?;
    let mut g = [0u8; 32];
    g.copy_from_slice(glowny);
    let mut sd = [0u8; 32];
    sd.copy_from_slice(seed);
    let podpis = SigningKey::from_bytes(&sd);
    let publ = podpis.verifying_key().to_bytes();
    let aad = format!("prl-konto|{}", login);
    let mut n2 = [0u8; 12];
    n2.copy_from_slice(nonce);
    n2[0] ^= 0x5a; // drugi nonce wyprowadzony z pierwszego (inny klucz, więc i tak bezpieczne)
    let konto = Konto {
        v: 1, login: login.clone(), imie, sol: B64.encode(sol), m: ARGON_M, t: ARGON_T,
        weryf: B64.encode(weryfikator(&k)),
        klucz: szyfruj_k(&k, nonce, &g, aad.as_bytes())?,
        publ: B64.encode(publ),
        sek: szyfruj_k(&g, &n2, &sd, aad.as_bytes())?,
        kod: kod_z_pub(&publ),
        staty: serde_json::Value::Null,
    };
    serde_json::to_string(&konto).map_err(|_| "błąd".to_string())
}

fn otworz(konto_json: &str, haslo: &str) -> Result<(Konto, [u8; 32], [u8; 32], SigningKey), String> {
    let konto: Konto = serde_json::from_str(konto_json).map_err(|_| "uszkodzone konto".to_string())?;
    if konto.v != 1 || !login_ok(&konto.login) { return Err("nieobsługiwane konto".into()); }
    let sol = b64d(&konto.sol)?;
    if sol.len() != 16 { return Err("uszkodzone konto".into()); }
    let k = kek(haslo, &sol, konto.m, konto.t)?;
    let w = b64d(&konto.weryf)?;
    let wk = weryfikator(&k);
    // porównanie w stałym czasie
    let mut roz = (w.len() != 32) as u8;
    for i in 0..32 { roz |= w.get(i).copied().unwrap_or(0) ^ wk[i]; }
    if roz != 0 { return Err("złe hasło".into()); }
    let aad = format!("prl-konto|{}", konto.login);
    let g = odszyfruj_k(&k, &konto.klucz, aad.as_bytes())?;
    let sd = odszyfruj_k(&g.clone().try_into().map_err(|_| "uszkodzone konto")?, &konto.sek, aad.as_bytes())?;
    let mut gg = [0u8; 32];
    gg.copy_from_slice(&g);
    let mut ss = [0u8; 32];
    ss.copy_from_slice(&sd);
    let podpis = SigningKey::from_bytes(&ss);
    if B64.encode(podpis.verifying_key().to_bytes()) != konto.publ { return Err("uszkodzone konto (klucz)".into()); }
    Ok((konto, gg, k, podpis))
}

pub fn zaloguj(konto_json: &str, haslo: &str) -> Result<String, String> {
    let (konto, g, _, podpis) = otworz(konto_json, haslo)?;
    SESJA.with(|s| *s.borrow_mut() = Some(Sesja { login: konto.login.clone(), glowny: g, podpis }));
    Ok(serde_json::json!({"login": konto.login, "imie": konto.imie, "pub": konto.publ, "kod": konto.kod}).to_string())
}

pub fn wyloguj() { SESJA.with(|s| *s.borrow_mut() = None); }

pub fn zmien_haslo(konto_json: &str, stare: &str, nowe: &str, losowe_b64: &str) -> Result<String, String> {
    if nowe.chars().count() < 8 { return Err("nowe hasło musi mieć co najmniej 8 znaków".into()); }
    let (mut konto, g, _, _) = otworz(konto_json, stare)?;
    let los = b64d(losowe_b64)?;
    if los.len() < 28 { return Err("za mało losowości".into()); }
    let k = kek(nowe, &los[0..16], ARGON_M, ARGON_T)?;
    konto.sol = B64.encode(&los[0..16]);
    konto.m = ARGON_M; konto.t = ARGON_T;
    konto.weryf = B64.encode(weryfikator(&k));
    let aad = format!("prl-konto|{}", konto.login);
    konto.klucz = szyfruj_k(&k, &los[16..28], &g, aad.as_bytes())?;
    serde_json::to_string(&konto).map_err(|_| "błąd".to_string())
}

fn z_sesji<T>(f: impl FnOnce(&Sesja) -> Result<T, String>) -> Result<T, String> {
    SESJA.with(|s| match s.borrow().as_ref() { Some(x) => f(x), None => Err("nie jesteś zalogowany".into()) })
}

/// szyfruje dane konta (zapis, znajomi) kluczem głównym; `rodzaj` wiąże szyfrogram z przeznaczeniem
pub fn szyfruj(rodzaj: &str, tekst: &str, nonce_b64: &str) -> Result<String, String> {
    let n = b64d(nonce_b64)?;
    z_sesji(|s| szyfruj_k(&s.glowny, &n, tekst.as_bytes(), format!("prl-{}|{}", rodzaj, s.login).as_bytes()))
}

pub fn odszyfruj(rodzaj: &str, b: &str) -> Result<String, String> {
    z_sesji(|s| {
        let d = odszyfruj_k(&s.glowny, b, format!("prl-{}|{}", rodzaj, s.login).as_bytes())?;
        String::from_utf8(d).map_err(|_| "uszkodzone dane".to_string())
    })
}

pub fn podpisz(tekst: &str) -> Result<String, String> {
    z_sesji(|s| Ok(B64.encode(s.podpis.sign(tekst.as_bytes()).to_bytes())))
}

pub fn sprawdz(pub_b64: &str, tekst: &str, sig_b64: &str) -> bool {
    let (Ok(p), Ok(sg)) = (b64d(pub_b64), b64d(sig_b64)) else { return false };
    let (Ok(p), Ok(sg)): (Result<[u8; 32], _>, Result<[u8; 64], _>) = (p.try_into(), sg.try_into()) else { return false };
    let Ok(vk) = VerifyingKey::from_bytes(&p) else { return false };
    vk.verify_strict(tekst.as_bytes(), &Signature::from_bytes(&sg)).is_ok()
}

pub fn kod(pub_b64: &str) -> Result<String, String> {
    let p = b64d(pub_b64)?;
    if p.len() != 32 { return Err("zły klucz".into()); }
    Ok(kod_z_pub(&p))
}

#[cfg(test)]
mod testy {
    use super::*;
    #[test]
    fn caly_cykl() {
        let los = B64.encode([7u8; 92]);
        let k = utworz("jan.k", "tajnehaslo1", "Jan", &los).unwrap();
        assert!(zaloguj(&k, "zlehaslo12").is_err());
        let w = zaloguj(&k, "tajnehaslo1").unwrap();
        assert!(w.contains("jan.k"));
        let c = szyfruj("zapis", "ala ma kota", &B64.encode([1u8; 12])).unwrap();
        assert_eq!(odszyfruj("zapis", &c).unwrap(), "ala ma kota");
        assert!(odszyfruj("znajomi", &c).is_err());
        let p: Konto = serde_json::from_str(&k).unwrap();
        let sg = podpisz("hej").unwrap();
        assert!(sprawdz(&p.publ, "hej", &sg));
        assert!(!sprawdz(&p.publ, "hej!", &sg));
        let k2 = zmien_haslo(&k, "tajnehaslo1", "nowehaslo22", &B64.encode([9u8; 28])).unwrap();
        assert!(zaloguj(&k2, "tajnehaslo1").is_err());
        zaloguj(&k2, "nowehaslo22").unwrap();
        assert_eq!(odszyfruj("zapis", &c).unwrap(), "ala ma kota"); // klucz główny ten sam
        assert_eq!(p.kod.len(), 19);
    }
}
