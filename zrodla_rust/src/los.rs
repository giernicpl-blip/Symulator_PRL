//! Generator liczb losowych zgodny bit w bit z modułem `random` Pythona 3.12 (MT19937).
//! Dzięki temu wersja w Rust przy tym samym ziarnie gra dokładnie tak samo jak wersja w Pythonie.

use serde::{Deserialize, Serialize};

const N: usize = 624;
const M: usize = 397;

#[derive(Clone, Serialize, Deserialize)]
pub struct Los {
    mt: Vec<u32>,
    mti: usize,
}

impl Los {
    pub fn nowy(ziarno: u64) -> Self {
        let mut l = Los { mt: vec![0; N], mti: N + 1 };
        l.seed(ziarno);
        l
    }

    fn init_genrand(&mut self, s: u32) {
        self.mt[0] = s;
        for i in 1..N {
            let p = self.mt[i - 1];
            self.mt[i] = 1812433253u32.wrapping_mul(p ^ (p >> 30)).wrapping_add(i as u32);
        }
        self.mti = N;
    }

    fn init_by_array(&mut self, key: &[u32]) {
        self.init_genrand(19650218);
        let (mut i, mut j) = (1usize, 0usize);
        let kl = key.len();
        let mut k = if N > kl { N } else { kl };
        while k > 0 {
            let p = self.mt[i - 1];
            self.mt[i] = (self.mt[i] ^ ((p ^ (p >> 30)).wrapping_mul(1664525)))
                .wrapping_add(key[j])
                .wrapping_add(j as u32);
            i += 1;
            j += 1;
            if i >= N {
                self.mt[0] = self.mt[N - 1];
                i = 1;
            }
            if j >= kl {
                j = 0;
            }
            k -= 1;
        }
        k = N - 1;
        while k > 0 {
            let p = self.mt[i - 1];
            self.mt[i] = (self.mt[i] ^ ((p ^ (p >> 30)).wrapping_mul(1566083941))).wrapping_sub(i as u32);
            i += 1;
            if i >= N {
                self.mt[0] = self.mt[N - 1];
                i = 1;
            }
            k -= 1;
        }
        self.mt[0] = 0x8000_0000;
    }

    /// `random.seed(n)` dla nieujemnej liczby całkowitej.
    pub fn seed(&mut self, n: u64) {
        let mut key = Vec::new();
        let mut x = n;
        if x == 0 {
            key.push(0);
        }
        while x > 0 {
            key.push((x & 0xffff_ffff) as u32);
            x >>= 32;
        }
        self.init_by_array(&key);
    }

    pub fn u32(&mut self) -> u32 {
        const MAG01: [u32; 2] = [0, 0x9908_b0df];
        if self.mti >= N {
            let mut kk = 0;
            while kk < N - M {
                let y = (self.mt[kk] & 0x8000_0000) | (self.mt[kk + 1] & 0x7fff_ffff);
                self.mt[kk] = self.mt[kk + M] ^ (y >> 1) ^ MAG01[(y & 1) as usize];
                kk += 1;
            }
            while kk < N - 1 {
                let y = (self.mt[kk] & 0x8000_0000) | (self.mt[kk + 1] & 0x7fff_ffff);
                self.mt[kk] = self.mt[kk + M - N] ^ (y >> 1) ^ MAG01[(y & 1) as usize];
                kk += 1;
            }
            let y = (self.mt[N - 1] & 0x8000_0000) | (self.mt[0] & 0x7fff_ffff);
            self.mt[N - 1] = self.mt[M - 1] ^ (y >> 1) ^ MAG01[(y & 1) as usize];
            self.mti = 0;
        }
        let mut y = self.mt[self.mti];
        self.mti += 1;
        y ^= y >> 11;
        y ^= (y << 7) & 0x9d2c_5680;
        y ^= (y << 15) & 0xefc6_0000;
        y ^= y >> 18;
        y
    }

    /// `random.random()`
    pub fn random(&mut self) -> f64 {
        let a = (self.u32() >> 5) as f64;
        let b = (self.u32() >> 6) as f64;
        (a * 67108864.0 + b) * (1.0 / 9007199254740992.0)
    }

    fn getrandbits(&mut self, k: u32) -> u64 {
        if k <= 32 {
            return (self.u32() >> (32 - k)) as u64;
        }
        // k <= 64 wystarcza w tej grze
        let lo = self.u32() as u64;
        let rest = k - 32;
        let hi = (self.u32() >> (32 - rest)) as u64;
        lo | (hi << 32)
    }

    /// `random._randbelow(n)`
    pub fn ponizej(&mut self, n: u64) -> u64 {
        if n == 0 {
            return 0;
        }
        let k = 64 - n.leading_zeros();
        let mut r = self.getrandbits(k);
        while r >= n {
            r = self.getrandbits(k);
        }
        r
    }

    /// `random.randint(a, b)`
    pub fn randint(&mut self, a: i64, b: i64) -> i64 {
        if b < a {
            return a;
        }
        a + self.ponizej((b - a + 1) as u64) as i64
    }

    /// `random.randrange(a, b)`
    pub fn randrange(&mut self, a: i64, b: i64) -> i64 {
        if b <= a {
            return a;
        }
        a + self.ponizej((b - a) as u64) as i64
    }

    /// `random.uniform(a, b)`
    pub fn uniform(&mut self, a: f64, b: f64) -> f64 {
        a + (b - a) * self.random()
    }

    /// indeks dla `random.choice(seq)`
    pub fn idx(&mut self, n: usize) -> usize {
        self.ponizej(n as u64) as usize
    }

    pub fn wybierz<'a, T>(&mut self, s: &'a [T]) -> &'a T {
        let i = self.idx(s.len());
        &s[i]
    }

    pub fn wybierz_kopie<T: Clone>(&mut self, s: &[T]) -> T {
        self.wybierz(s).clone()
    }

    /// `random.sample(population, k)` – zwraca indeksy wybranych elementów
    pub fn sample_idx(&mut self, n: usize, k: usize) -> Vec<usize> {
        let k = k.min(n);
        let mut setsize = 21usize;
        if k > 5 {
            // 4 ** ceil(log(k*3, 4))
            let lg = ((k * 3) as f64).ln() / 4f64.ln();
            setsize += 4usize.pow(lg.ceil() as u32);
        }
        let mut wynik = Vec::with_capacity(k);
        if n <= setsize {
            let mut pula: Vec<usize> = (0..n).collect();
            for i in 0..k {
                let j = self.ponizej((n - i) as u64) as usize;
                wynik.push(pula[j]);
                pula[j] = pula[n - i - 1];
            }
        } else {
            let mut wybrane = std::collections::HashSet::new();
            for _ in 0..k {
                let mut j = self.ponizej(n as u64) as usize;
                while wybrane.contains(&j) {
                    j = self.ponizej(n as u64) as usize;
                }
                wybrane.insert(j);
                wynik.push(j);
            }
        }
        wynik
    }

    pub fn sample<T: Clone>(&mut self, s: &[T], k: usize) -> Vec<T> {
        self.sample_idx(s.len(), k).into_iter().map(|i| s[i].clone()).collect()
    }
}
