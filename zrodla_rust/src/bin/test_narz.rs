use silnik_rs::{los::Los, narz::*};
fn main() {
    let mut l = Los::nowy(12345);
    let mut out = Vec::new();
    for _ in 0..5 { out.push(format!("{:?}", l.random())); }
    for _ in 0..5 { out.push(format!("{}", l.randint(1, 100))); }
    for _ in 0..3 { out.push(format!("{:?}", l.uniform(0.5, 2.0))); }
    out.push(format!("{:?}", l.sample(&(0..10).collect::<Vec<_>>(), 4)));
    out.push(format!("{:?}", l.sample(&(0..100).collect::<Vec<_>>(), 7)));
    out.push(format!("{}", l.randrange(0, 1000000007)));
    let vals = [0.125, 0.375, 2.5, 3.5, -2.5, 999.995, 1000.5, 1234567.891, -0.001, 0.0, 12.345, 2.675, 1e6, 999.999, -1500.5, 44.5];
    for v in vals { out.push(format!("{}|{}|{}|{}|{}|{}", zl(v), usd(v), h_txt(v), godz_txt(v.abs() % 24.0), py_round(v), py_round_n(v, 2))); }
    for (y, m, d) in [(1976, 1, 5), (1980, 2, 29), (1981, 12, 13), (1989, 12, 31), (1978, 1, 1)] {
        let o = D(y, m, d); let dd = Data::z_ord(o);
        out.push(format!("{} {} {} {} {}", o, data_txt(o), krotka_data(o), dd.tydzien_iso(), dzien_roboczy(dd)));
    }
    for y in 1976..1990 { let e = wielkanoc(y); out.push(format!("{}-{}-{}", e.y, e.m, e.d)); }
    println!("{}", out.join("\n"));
}
