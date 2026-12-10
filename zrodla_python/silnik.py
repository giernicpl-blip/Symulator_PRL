#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
SYMULATOR PRL 1976–1989
=======================
Symulator codziennego życia w Polsce Ludowej – od epoki Gierka, przez
Sierpień '80, stan wojenny, kartki i Pewex, aż po Okrągły Stół i wybory 1989.

Uruchomienie:   python symulator_prl.py      (wymaga Pythona 3.8+ z Tkinterem)

Wszystkie ceny, kursy i przydziały kartkowe są przybliżone – oddają realia
i proporcje epoki, a nie dokładne notowania z każdego miesiąca.
"""

import datetime as dt
import json
import math
import random

try:
    import tkinter as tk
    from tkinter import ttk, messagebox, simpledialog, filedialog
    from tkinter.scrolledtext import ScrolledText
except ImportError:          # pozwala testować silnik bez Tkintera
    tk = None

# ============================================================================
#  NARZĘDZIA
# ============================================================================

MIESIACE = ['stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca', 'lipca',
            'sierpnia', 'września', 'października', 'listopada', 'grudnia']
MIESIACE_M = ['styczeń', 'luty', 'marzec', 'kwiecień', 'maj', 'czerwiec', 'lipiec',
              'sierpień', 'wrzesień', 'październik', 'listopad', 'grudzień']
DNI_TYG = ['Poniedziałek', 'Wtorek', 'Środa', 'Czwartek', 'Piątek', 'Sobota', 'Niedziela']


def D(y, m, d):
    return dt.date(y, m, d).toordinal()


def data_txt(o):
    d = dt.date.fromordinal(o)
    return f"{DNI_TYG[d.weekday()]}, {d.day} {MIESIACE[d.month - 1]} {d.year}"


def krotka_data(o):
    d = dt.date.fromordinal(o)
    return f"{d.day:02d}.{d.month:02d}.{d.year}"


def godz_txt(h):
    hh = int(h)
    mm = int(round((h - hh) * 60))
    if mm == 60:
        hh, mm = hh + 1, 0
    return f"{hh:02d}:{mm:02d}"


def zl(x):
    """Format kwoty w złotych w stylu polskim."""
    if abs(x) < 1000:
        return f"{x:.2f}".replace('.', ',') + " zł"
    return f"{x:,.0f}".replace(',', ' ') + " zł"


def h_txt(x):
    return f"{x:.1f}".replace('.', ',')


def usd(x):
    return f"$ {x:,.2f}".replace(',', ' ').replace('.', ',')


def ogr(x, a=0, b=100):
    return max(a, min(b, x))


def wielkanoc(y):
    a = y % 19; b = y // 100; c = y % 100; d = b // 4; e = b % 4
    f = (b + 8) // 25; g = (b - f + 1) // 3; h = (19 * a + b - d - g + 15) % 30
    i = c // 4; k = c % 4; l = (32 + 2 * e + 2 * i - h - k) % 7
    m = (a + 11 * h + 22 * l) // 451
    mies = (h + l - 7 * m + 114) // 31
    dz = ((h + l - 7 * m + 114) % 31) + 1
    return dt.date(y, mies, dz)


def swieto(d):
    """Dni ustawowo wolne w PRL."""
    if (d.month, d.day) in {(1, 1), (5, 1), (7, 22), (11, 1), (12, 25), (12, 26)}:
        return True
    if d.year == 1989 and (d.month, d.day) == (11, 11):   # przywrócone w 1989
        return True
    e = wielkanoc(d.year)
    if d == e + dt.timedelta(1) or d == e + dt.timedelta(60):  # Pon. Wielkanocny, Boże Ciało
        return True
    return False


def dzien_roboczy(d):
    if swieto(d):
        return False
    wd = d.weekday()
    if wd == 6:
        return False
    if wd == 5:
        # do 1981 r. co druga sobota pracująca; potem „soboty są nasze"
        if d < dt.date(1981, 2, 1):
            return d.isocalendar()[1] % 2 == 0
        return False
    return True


def _t(d):
    return d.year * 12 + d.month - 1 + (d.day - 1) / 31.0


def interp(pkt, d):
    t = _t(d)
    xs = [y * 12 + m - 1 for (y, m), _ in pkt]
    if t <= xs[0]:
        return pkt[0][1]
    for i in range(1, len(pkt)):
        if t <= xs[i]:
            x0, x1 = xs[i - 1], xs[i]
            v0, v1 = pkt[i - 1][1], pkt[i][1]
            return v0 + (v1 - v0) * (t - x0) / (x1 - x0)
    return pkt[-1][1]


# ============================================================================
#  EKONOMIA EPOKI (wartości przybliżone)
# ============================================================================

# indeks cen (1976 = 1,0) – podwyżki 1976, 1980, luty 1982, luty 1988, urynkowienie VIII 1989
INDEKS_CEN = [((1976, 1), 1.0), ((1976, 6), 1.0), ((1977, 1), 1.05), ((1978, 1), 1.12),
              ((1979, 1), 1.22), ((1980, 1), 1.30), ((1980, 7), 1.36), ((1981, 1), 1.45),
              ((1981, 12), 1.75), ((1982, 1), 1.8), ((1982, 2), 2.9), ((1983, 1), 3.4),
              ((1984, 1), 3.9), ((1985, 1), 4.5), ((1986, 1), 5.3), ((1987, 1), 6.6),
              ((1988, 1), 8.3), ((1988, 2), 10.0), ((1988, 12), 12.5), ((1989, 1), 13.0),
              ((1989, 4), 15.5), ((1989, 7), 20.0), ((1989, 8), 24.0), ((1989, 9), 31.0),
              ((1989, 10), 41.0), ((1989, 11), 64.0), ((1989, 12), 78.0), ((1990, 1), 92.0)]

# indeks płac – realnie płace goniły ceny z opóźnieniem
INDEKS_PLAC = [((1976, 1), 1.0), ((1977, 6), 1.07), ((1978, 6), 1.13), ((1979, 6), 1.22),
               ((1980, 6), 1.38), ((1981, 6), 1.75), ((1982, 1), 1.95), ((1982, 3), 2.3),
               ((1982, 6), 2.4), ((1983, 6), 3.0), ((1984, 6), 3.6), ((1985, 6), 4.3),
               ((1986, 6), 5.2), ((1987, 6), 6.5), ((1988, 1), 8.0), ((1988, 6), 11.0),
               ((1988, 12), 15.0), ((1989, 6), 28.0), ((1989, 9), 42.0), ((1989, 12), 80.0),
               ((1990, 1), 85.0)]

# kurs czarnorynkowy dolara (zł za 1 USD) – „u cinkciarza"
KURS_CZARNY = [((1976, 1), 110), ((1979, 1), 130), ((1980, 6), 140), ((1981, 6), 300),
               ((1982, 1), 430), ((1983, 1), 550), ((1984, 1), 650), ((1985, 1), 700),
               ((1986, 1), 800), ((1987, 1), 1000), ((1988, 1), 1500), ((1988, 10), 3000),
               ((1989, 3), 4500), ((1989, 8), 7000), ((1989, 12), 8000), ((1990, 1), 9500)]

# kurs oficjalny NBP
KURS_NBP = [((1976, 1), 33), ((1981, 1), 35), ((1982, 1), 80), ((1984, 1), 100),
            ((1985, 1), 130), ((1986, 1), 170), ((1987, 1), 230), ((1988, 1), 320),
            ((1989, 1), 500), ((1989, 6), 1600), ((1989, 9), 2600), ((1989, 12), 6500),
            ((1990, 1), 9500)]

# dostępność towarów w sklepach państwowych (1 = półki pełne)
ZAOPATRZENIE = [((1976, 1), 0.95), ((1976, 6), 0.85), ((1977, 1), 0.85), ((1979, 1), 0.75),
                ((1980, 6), 0.65), ((1980, 9), 0.5), ((1981, 3), 0.4), ((1981, 10), 0.28),
                ((1982, 1), 0.33), ((1982, 3), 0.6), ((1983, 1), 0.6), ((1985, 1), 0.7),
                ((1987, 1), 0.7), ((1988, 6), 0.6), ((1989, 6), 0.4), ((1989, 8), 0.6),
                ((1989, 10), 0.9), ((1990, 1), 0.95)]

# ile razy drożej na bazarze niż w sklepie państwowym
MNOZNIK_BAZAR = [((1976, 1), 2.0), ((1980, 9), 2.5), ((1981, 6), 3.5), ((1982, 3), 2.5),
                 ((1986, 1), 2.0), ((1989, 7), 1.8), ((1989, 8), 1.15), ((1990, 1), 1.05)]


# ============================================================================
#  MIASTA I ZAKŁADY PRACY
# ============================================================================

MIASTA = {
    'Radom': dict(
        zaklad='Zakłady Metalowe im. gen. Waltera „Łucznik”', stanowisko='ślusarz-narzędziowiec',
        pensja=3900, gazeta='Słowo Ludu',
        opis='Miasto „Łucznika” – maszyny do szycia, broń i przemysł skórzany. W czerwcu 1976 r. '
             'radomscy robotnicy wyjdą na ulicę przeciw podwyżkom.'),
    'Warszawa': dict(
        zaklad='Fabryka Samochodów Osobowych na Żeraniu', stanowisko='monter na linii montażu',
        pensja=4300, gazeta='Express Wieczorny',
        opis='Stolica: Pałac Kultury, Dworzec Centralny, najwięcej Peweksów. Ale kolejki też najdłuższe.'),
    'Gdańsk': dict(
        zaklad='Stocznia Gdańska im. Lenina', stanowisko='spawacz kadłubowy',
        pensja=4600, gazeta='Dziennik Bałtycki',
        opis='Stocznia, port, marynarze z Baltony i dolarami. W sierpniu 1980 r. wszystko zacznie się tutaj.'),
    'Katowice': dict(
        zaklad='KWK „Wujek”', stanowisko='górnik przodowy', pensja=7400, gornik=True,
        gazeta='Trybuna Robotnicza',
        opis='Śląsk – węgiel to „czarne złoto”. Górnik zarabia najlepiej, ma deputat i kartkę „G” '
             'z większym przydziałem mięsa. Ale praca na przodku niszczy zdrowie.'),
}

# ============================================================================
#  TOWARY
#  c = cena bazowa w zł (1976), usd = cena w Peweksie
#  jedz = ile „dni jedzenia" daje 1 jednostka, nastr = wpływ na nastrój
#  kartka = rodzaj kartki, zuz = na ile dni wystarcza (chemia, używki)
# ============================================================================

TOWARY = {
    # --- spożywcze ---
    'chleb':      dict(n='Chleb zwykły', j='bochenek', c=4.5, kat='jedz', jedz=0.55, psuje=True),
    'mleko':      dict(n='Mleko w szklanej butelce', j='butelka 1 l', c=4.0, kat='jedz', jedz=0.3, psuje=True),
    'maslo':      dict(n='Masło Extra', j='kostka 250 g', c=17, kat='jedz', jedz=0.4, nastr=1, kartka='maslo', psuje=True),
    'smalec':     dict(n='Smalec wieprzowy', j='kostka', c=14, kat='jedz', jedz=0.7),
    'cukier':     dict(n='Cukier biały', j='kg', c=10.5, kat='jedz', jedz=0.35, kartka='cukier'),
    'maka':       dict(n='Mąka pszenna typ 500', j='kg', c=9, kat='jedz', jedz=0.8, kartka='maka'),
    'ryz':        dict(n='Ryż', j='kg', c=16, kat='jedz', jedz=1.0, kartka='maka'),
    'kasza':      dict(n='Kasza jęczmienna', j='kg', c=8, kat='jedz', jedz=0.9, kartka='maka'),
    'jajka':      dict(n='Jajka', j='10 szt.', c=22, kat='jedz', jedz=0.8),
    'mieso':      dict(n='Mięso wieprzowe z kością', j='kg', c=75, kat='jedz', jedz=2.5, nastr=3, kartka='mieso', psuje=True, miesne=True),
    'kielbasa':   dict(n='Kiełbasa zwyczajna', j='kg', c=56, kat='jedz', jedz=2.2, nastr=2, kartka='mieso', psuje=True, miesne=True),
    'salceson':   dict(n='Salceson ozorkowy', j='kg', c=40, kat='jedz', jedz=1.8, nastr=1, kartka='mieso', psuje=True),
    'szynka':     dict(n='Szynka konserwowa „Krakus” (eksportowa!)', j='puszka 455 g', c=120, kat='jedz', jedz=1.5, nastr=6, kartka='mieso', kart_ile=0.5, miesne=True),
    'konserwa':   dict(n='Konserwa turystyczna', j='puszka', c=16, kat='jedz', jedz=0.6),
    'sledz':      dict(n='Śledzie solone z beczki', j='kg', c=30, kat='jedz', jedz=1.5, nastr=1, psuje=True),
    'mintaj':     dict(n='Mintaj mrożony', j='kg', c=24, kat='jedz', jedz=1.6, psuje=True),
    'karp':       dict(n='Karp żywy (pływa w wannie do Wigilii)', j='szt.', c=95, kat='jedz', jedz=1.5, nastr=3),
    'pomarancze': dict(n='Pomarańcze z Kuby', j='kg', c=60, kat='jedz', jedz=0.4, nastr=5),
    'ocet':       dict(n='Ocet spirytusowy 10%', j='butelka', c=6, kat='jedz', jedz=0.0),
    'przetwory':  dict(n='Słoik ogórków kiszonych / przetworów z działki', j='słoik', c=0, kat='jedz', jedz=0.6, nastr=0.5, niekupne=True),
    # --- używki ---
    'herbata':    dict(n='Herbata „Popularna”', j='paczka 100 g', c=12, kat='uzyw', zuz=8, grupa='herbata'),
    'kawa':       dict(n='Kawa naturalna mielona', j='paczka 100 g', c=48, kat='uzyw', zuz=8, grupa='kawa', prezent=5),
    'inka':       dict(n='Kawa zbożowa „Inka”', j='puszka', c=9, kat='uzyw', zuz=14, grupa='kawa'),
    'czekolada':  dict(n='Czekolada mleczna z „22 Lipca” (d. Wedel)', j='tabliczka', c=24, kat='slod', nastr=4, kartka='slodycze', prezent=3),
    'czekopod':   dict(n='Wyrób czekoladopodobny', j='tabliczka', c=14, kat='slod', nastr=1),
    'ptasie':     dict(n='Ptasie mleczko', j='pudełko', c=48, kat='slod', nastr=6, prezent=4),
    'wodka':      dict(n='Wódka „Czysta” 0,5 l', j='butelka', c=95, kat='alk', kartka='wodka', flaszka=True, prezent=6),
    'wyborowa':   dict(n='Wódka „Wyborowa” 0,5 l', j='butelka', c=112, kat='alk', kartka='wodka', flaszka=True, prezent=7),
    'wino':       dict(n='Wino owocowe „Patykiem pisane” (jabol)', j='butelka', c=38, kat='alk'),
    'piwo':       dict(n='Piwo jasne pełne 0,5 l', j='butelka', c=11, kat='alk'),
    'bimber':     dict(n='Bimber domowej roboty', j='butelka 0,5 l', c=0, kat='alk', flaszka=True, niekupne=True, prezent=4),
    'sporty':     dict(n='Papierosy „Sporty”', j='paczka', c=6, kat='tyton', kartka='papierosy'),
    'popularne':  dict(n='Papierosy „Popularne” (bez filtra)', j='paczka', c=8, kat='tyton', kartka='papierosy'),
    'carmen':     dict(n='Papierosy „Carmen”', j='paczka', c=24, kat='tyton', kartka='papierosy'),
    # --- chemia ---
    'papier':     dict(n='Papier toaletowy', j='rolka', c=3.5, kat='chem', zuz=4, grupa='papier'),
    'mydlo':      dict(n='Mydło szare', j='kostka', c=6, kat='chem', zuz=14, grupa='mydlo'),
    'proszek':    dict(n='Proszek do prania „IXI”', j='paczka', c=24, kat='chem', zuz=20, grupa='proszek'),
    # --- apteka ---
    'leki':       dict(n='Polopiryna S', j='opakowanie', c=8, kat='lek', zdrowie=6),
    'witaminy':   dict(n='Rutinoscorbin', j='opakowanie', c=10, kat='lek', zdrowie=3),
    # --- Pewex (dolary) ---
    'marlboro':   dict(n='Papierosy Marlboro', j='paczka', usd=1.0, kat='tyton', nastr=2, prezent=3),
    'p_kawa':     dict(n='Kawa Jacobs Krönung 250 g', j='paczka', usd=3.5, kat='uzyw', zuz=20, grupa='kawa', prezent=8),
    'p_czekolada': dict(n='Czekolada Milka', j='tabliczka', usd=0.7, kat='slod', nastr=5, prezent=3),
    'p_whisky':   dict(n='Whisky Johnnie Walker 0,7 l', j='butelka', usd=12, kat='alk', flaszka=True, prezent=12),
    'p_cola':     dict(n='Coca-Cola w puszce', j='puszka', usd=0.5, kat='slod', nastr=3),
    'p_guma':     dict(n='Guma do żucia „Donald” z historyjką', j='szt.', usd=0.2, kat='slod', nastr=2),
    'p_mydlo':    dict(n='Mydło Fa', j='kostka', usd=0.6, kat='chem', zuz=20, grupa='mydlo', nastr=1),
    'p_proszek':  dict(n='Proszek do prania Persil', j='paczka', usd=4, kat='chem', zuz=40, grupa='proszek'),
    'p_papier':   dict(n='Papier toaletowy z Zachodu (miękki!)', j='rolka', usd=0.4, kat='chem', zuz=5, grupa='papier'),
    'p_jeansy':   dict(n="Dżinsy Levi's 501", j='para', usd=24, kat='trwale', dz=0.4),
    'p_adidasy':  dict(n='Adidasy (oryginalne, z trzema paskami)', j='para', usd=28, kat='trwale', dz=0.3),
    'p_walkman':  dict(n='Walkman Sony', j='szt.', usd=85, kat='trwale', dz=0.5, od=1981),
    'p_spectrum': dict(n='Komputer ZX Spectrum', j='szt.', usd=150, kat='trwale', dz=0.6, od=1983),
    'p_video':    dict(n='Magnetowid VHS', j='szt.', usd=480, kat='trwale', dz=0.9, od=1983),
    'p_atari':    dict(n='Komputer Atari 65XE', j='szt.', usd=180, kat='trwale', dz=0.6, od=1986),
    # --- dobra trwałe z Domu Towarowego ---
    'tv_cb':      dict(n='Telewizor czarno-biały (Unitra)', j='szt.', c=7200, kat='trwale', dz=0.5),
    'tv_kol':     dict(n='Telewizor kolorowy „Rubin” (ZSRR)', j='szt.', c=24000, kat='trwale', dz=0.9),
    'pralka':     dict(n='Pralka wirnikowa „Frania”', j='szt.', c=2600, kat='trwale', dz=0.3),
    'pralka_auto': dict(n='Pralka automatyczna „Polar”', j='szt.', c=14000, kat='trwale', dz=0.5, od=1979),
    'lodowka':    dict(n='Lodówka „Mińsk” (ZSRR)', j='szt.', c=6800, kat='trwale', dz=0.3),
    'magnetofon': dict(n='Magnetofon kasetowy „Kasprzak”', j='szt.', c=4800, kat='trwale', dz=0.4),
    'meblosc':    dict(n='Meblościanka na wysoki połysk', j='komplet', c=19000, kat='trwale', dz=0.4),
    'dywan':      dict(n='Dywan z Kowar', j='szt.', c=6500, kat='trwale', dz=0.2),
    'krysztaly':  dict(n='Kryształowy wazon z Krosna', j='szt.', c=1400, kat='trwale', dz=0.1),
    'odkurzacz':  dict(n='Odkurzacz „Zelmer”', j='szt.', c=2300, kat='trwale', dz=0.2),
    # --- bazar ---
    'b_jeansy':   dict(n="Dżinsy „Levi's” szyte na prywatnej maszynie", j='para', c=2800, kat='trwale', dz=0.25),
    'b_kaseta':   dict(n='Kaseta z nagraniami z Zachodu (przegrywana)', j='szt.', c=350, kat='slod', nastr=3, prezent=2),
    'aparatura':  dict(n='Aparatura do bimbru (od „złotej rączki”)', j='komplet', c=1800, kat='sprzet'),
    'choinka':    dict(n='Choinka (świerk z Lasów Państwowych)', j='szt.', c=120, kat='sprzet'),
    'zaproszenie': dict(n='Zaproszenie od „cioci” z RFN (lewe)', j='szt.', c=0, usd=40, kat='sprzet'),
    # --- inne ---
    'bibula':     dict(n='Bibuła – wydawnictwo drugiego obiegu', j='egz.', c=30, kat='bib', niekupne=True),
    'material':   dict(n='Materiał „wyniesiony” z zakładu (farba, blacha, śruby)', j='paczka', c=0, kat='sprzet', niekupne=True, prezent=4),
    'towar_zach': dict(n='Towar z wyjazdu (swetry, kurtki, elektronika)', j='paczka', c=0, kat='sprzet', niekupne=True),
}

# co i za ile można sprzedać na bazarze (mnożnik ceny bazarowej / wartość w $)
SPRZEDAWALNE = ['wodka', 'wyborowa', 'bimber', 'kawa', 'p_kawa', 'marlboro', 'carmen', 'popularne',
                'p_whisky', 'material', 'towar_zach', 'p_jeansy', 'b_kaseta', 'czekolada', 'p_czekolada',
                'szynka', 'mieso', 'cukier']
WARTOSC_ZACHOD = {'material': 600, 'towar_zach': 9.0}  # material w zł (bazowo), towar w $

# ============================================================================
#  SKLEPY:  towary = {id: (prawdopodobieństwo bazowe, limit na osobę)}
# ============================================================================

SKLEPY = {
    'spozywczy': dict(n='Sklep spożywczy „Społem”', godz=(6, 19), niedz=(8, 13), kol=(0.4, 2.0), panstw=True, towary={
        'chleb': (0.9, 3), 'mleko': (0.75, 4), 'maslo': (0.35, 2), 'smalec': (0.5, 2), 'cukier': (0.45, 2),
        'maka': (0.45, 2), 'ryz': (0.3, 2), 'kasza': (0.6, 2), 'jajka': (0.45, 1), 'herbata': (0.55, 2),
        'kawa': (0.12, 1), 'inka': (0.7, 2), 'ocet': (1.0, 5), 'konserwa': (0.5, 3), 'czekolada': (0.15, 1),
        'czekopod': (0.7, 3), 'ptasie': (0.05, 1), 'papier': (0.12, 4), 'mydlo': (0.35, 2),
        'proszek': (0.25, 1), 'pomarancze': (0.0, 2)}),
    'miesny': dict(n='Sklep mięsny „Społem” (Mięso – Wędliny)', godz=(7, 18), kol=(1.5, 4.5), panstw=True, towary={
        'mieso': (0.35, 2), 'kielbasa': (0.45, 1), 'salceson': (0.5, 1), 'szynka': (0.04, 1), 'smalec': (0.55, 2)}),
    'rybny': dict(n='Sklep rybny „Centrala Rybna”', godz=(7, 18), kol=(0.3, 1.5), panstw=True, towary={
        'sledz': (0.6, 2), 'mintaj': (0.55, 2), 'karp': (0.0, 2)}),
    'monopolowy': dict(n='Sklep monopolowy', godz=(10, 20), kol=(0.3, 1.5), panstw=True, towary={
        'wodka': (0.7, 2), 'wyborowa': (0.35, 2), 'wino': (0.8, 3), 'piwo': (0.35, 4)}),
    'kiosk': dict(n='Kiosk „Ruch”', godz=(6, 18), niedz=(8, 12), kol=(0.1, 0.5), panstw=True, towary={
        'sporty': (0.7, 5), 'popularne': (0.75, 5), 'carmen': (0.35, 3)}),
    'apteka': dict(n='Apteka', godz=(8, 20), kol=(0.2, 1.0), panstw=True, towary={
        'leki': (0.6, 2), 'witaminy': (0.5, 2)}),
    'bazar': dict(n='Bazar (targowisko – „prywatna inicjatywa”)', godz=(7, 15), kol=(0.0, 0.3), panstw=False, towary={
        'mieso': (0.75, 5), 'kielbasa': (0.7, 3), 'jajka': (0.85, 3), 'maslo': (0.6, 4), 'cukier': (0.5, 5),
        'kawa': (0.5, 2), 'wodka': (0.6, 5), 'popularne': (0.6, 10), 'carmen': (0.5, 10), 'papier': (0.4, 10),
        'pomarancze': (0.1, 3), 'b_jeansy': (0.4, 1), 'b_kaseta': (0.6, 3), 'aparatura': (0.25, 1),
        'choinka': (0.0, 1), 'zaproszenie': (0.15, 1)}),
    'pewex': dict(n='Pewex – Przedsiębiorstwo Eksportu Wewnętrznego', godz=(10, 18), kol=(0.0, 0.4), panstw=False, usd=True, towary={
        'marlboro': (0.95, 10), 'p_kawa': (0.9, 5), 'p_czekolada': (0.95, 10), 'p_whisky': (0.85, 3),
        'p_cola': (0.9, 10), 'p_guma': (0.95, 20), 'p_mydlo': (0.9, 5), 'p_proszek': (0.85, 3),
        'p_papier': (0.8, 10), 'p_jeansy': (0.8, 1), 'p_adidasy': (0.75, 1), 'p_walkman': (0.6, 1),
        'p_video': (0.5, 1), 'p_spectrum': (0.5, 1), 'p_atari': (0.6, 1)}),
    'dt': dict(n='Dom Towarowy „Centrum” – RTV, AGD, meble', godz=(10, 19), kol=(2.0, 6.0), panstw=True, towary={
        'tv_cb': (0.10, 1), 'tv_kol': (0.05, 1), 'pralka': (0.15, 1), 'pralka_auto': (0.04, 1),
        'lodowka': (0.07, 1), 'magnetofon': (0.08, 1), 'meblosc': (0.04, 1), 'dywan': (0.08, 1),
        'krysztaly': (0.3, 1), 'odkurzacz': (0.1, 1)}),
}

# ============================================================================
#  KARTKI (reglamentacja) – miesięczny przydział na osobę dorosłą
# ============================================================================

KARTKI = {
    'cukier':    dict(n='Cukier', j='kg', okresy=[((1976, 8, 12), (1981, 1, 31), 2.0), ((1981, 2, 1), (1985, 12, 31), 1.5)]),
    'mieso':     dict(n='Mięso i wędliny', j='kg', okresy=[((1981, 4, 1), (1989, 7, 31), 2.5)]),
    'maslo':     dict(n='Masło', j='kostka', okresy=[((1981, 2, 1), (1985, 12, 31), 3)]),
    'maka':      dict(n='Mąka, ryż, kasze', j='kg', okresy=[((1981, 10, 1), (1983, 12, 31), 1.5)]),
    'wodka':     dict(n='Wódka', j='butelka', okresy=[((1982, 1, 1), (1983, 12, 31), 1)]),
    'papierosy': dict(n='Papierosy', j='paczka', okresy=[((1982, 1, 1), (1983, 12, 31), 10)]),
    'slodycze':  dict(n='Słodycze (tylko kartka dziecięca)', j='tabliczka', okresy=[((1982, 1, 1), (1985, 12, 31), 0)]),
}

# ============================================================================
#  KULTURA: telewizja, radio, kino, prasa
# ============================================================================

SERIALE = [
    ('„Czterdziestolatek” – inżynier Karwowski i jego kryzys wieku średniego', 1976, 1978),
    ('„07 zgłoś się” – porucznik Borewicz na tropie', 1976, 1988),
    ('„Polskie drogi”', 1977, 1978),
    ('„Lalka” według Prusa', 1978, 1979),
    ('„Kariera Nikodema Dyzmy”', 1980, 1981),
    ('„Dom” – losy mieszkańców kamienicy przy Złotej', 1980, 1989),
    ('„Jan Serce”', 1982, 1983),
    ('„Alternatywy 4” – serial, który przeleżał lata na półce', 1986, 1987),
    ('„Zmiennicy” – przygody taksówkarzy', 1987, 1988),
    ('„Czterej pancerni i pies” (powtórka)', 1976, 1989),
    ('„Stawka większa niż życie” (powtórka)', 1976, 1989),
    ('Kobra – Teatr Sensacji', 1976, 1989),
    ('teleturniej „Wielka Gra”', 1976, 1989),
    ('„Sonda” – program popularnonaukowy', 1977, 1989),
    ('„Studio 2” – sobotni blok rozrywkowy', 1976, 1981),
]

DOBRANOCKI = ['„Bolek i Lolek”', '„Reksio”', '„Miś Uszatek”', '„Pomysłowy Dobromir”', '„Przygody kota Filemona”',
              '„Krecik” (z Czechosłowacji)', '„Wilk i Zając” (z ZSRR)', '„Jacek i Placek”']

FILMY = [
    ('„Brunet wieczorową porą”', 1976), ('„Noce i dnie”', 1976), ('„Rejs” (powtórka – kultowy!)', 1976),
    ('„Kochaj albo rzuć”', 1977), ('„Człowiek z marmuru”', 1977), ('„Barwy ochronne”', 1977),
    ('„Gwiezdne wojny” – kolejka po bilety jak po mięso', 1979), ('„Moskwa nie wierzy łzom”', 1981),
    ('„Miś” – „Łubu dubu, łubu dubu…”', 1981), ('„Człowiek z żelaza”', 1981), ('„Vabank”', 1982),
    ('„Znachor”', 1982), ('„Seksmisja”', 1984), ('„Akademia Pana Kleksa”', 1984), ('„Kingsajz”', 1988),
    ('„Kogel-mogel”', 1988), ('„Pan Kleks w kosmosie”', 1988), ('„Przesłuchanie” – wreszcie zdjęte z półki', 1989),
]

PRASA = ['„Trybuna Ludu”', '„Przekrój” (z Filutkiem i krzyżówką)', '„Szpilki” (satyra)', '„Polityka”',
         '„Sztandar Młodych”', '„Kobieta i Życie”', '„Panorama”', '„Przegląd Sportowy”']

DOWCIPY = [
    '— Co to jest: długie, szare i je kapustę? — Kolejka po mięso.',
    '— Dlaczego milicjanci chodzą trójkami? — Jeden umie czytać, drugi pisać, a trzeci pilnuje tych dwóch inteligentów.',
    'Pytanie do Radia Erewań: czy w Szwajcarii można zbudować socjalizm? Odpowiedź: można, tylko szkoda Szwajcarii.',
    '— Co będzie, jak na Saharze wprowadzą socjalizm? — Przez pięć lat nic, a potem zabraknie piasku.',
    'Klient w sklepie: — Nie ma mięsa? — Tu nie ma ryb. Mięsa nie ma naprzeciwko.',
    'Pesymista mówi: gorzej już być nie może. Optymista na to: może, może!',
    '— Jaka jest różnica między kapitalizmem a socjalizmem? — W kapitalizmie człowiek wyzyskuje człowieka, a w socjalizmie odwrotnie.',
    '— Kiedy w Polsce będzie dobrze? — Już było.',
    'Facet stoi w kolejce, w końcu nie wytrzymuje: — Idę zabić sekretarza! Wraca po godzinie: — I co? — Tam jeszcze dłuższa kolejka.',
    '— Czym jest pół litra wódki? — Walutą wymienialną.',
]

HASLA = ['Partia z narodem, naród z partią!', 'Polak potrafi!', 'Socjalizm – tak, wypaczenia – nie!',
         'Aby Polska rosła w siłę, a ludzie żyli dostatniej!', 'Proletariusze wszystkich krajów, łączcie się!',
         'Plan to prawo, wykonanie – obowiązek, przekroczenie – honor!', 'Cały naród buduje swoją stolicę!']

NAGLOWKI = {
    'gierek': [
        'Polska dziesiątą potęgą przemysłową świata!', 'Druga Polska rośnie w oczach – nowe osiedla w całym kraju',
        'Huta Katowice przekracza plan produkcji', 'Kolejna partia Fiatów 126p zjechała z taśmy w Bielsku-Białej',
        'Rekordowe zbiory w państwowych gospodarstwach rolnych', 'Coca-Cola z polskich rozlewni podbija rynek',
        'Kredyty z Zachodu wspierają modernizację przemysłu', 'Załoga przodującego zakładu zobowiązuje się wykonać plan przed terminem',
        'Delegacja partyjno-rządowa z przyjacielską wizytą w ZSRR', 'Pewex poszerza ofertę dla obywateli posiadających dewizy',
        'Nowa trasa szybkiego ruchu skraca podróż ze Śląska do stolicy'],
    'solidarnosc': [
        'Apel o spokój, rozwagę i wydajną pracę', 'Trudna sytuacja zaopatrzeniowa – wprowadzone zostaną kartki',
        'Siły antysocjalistyczne zakłócają pracę zakładów', 'Strajki pogłębiają kryzys gospodarczy',
        'Bratnie kraje z niepokojem obserwują sytuację w Polsce', 'Rząd gotów do dialogu z przedstawicielami załóg',
        'Manewry wojsk Układu Warszawskiego'],
    'stan_wojenny': [
        'Wojskowa Rada Ocalenia Narodowego czuwa nad bezpieczeństwem kraju', 'Sytuacja w kraju normalizuje się',
        'Zakłady pracy wracają do normalnego rytmu', 'Komisarze wojskowi w przedsiębiorstwach strategicznych',
        'Pomoc z bratnich krajów socjalistycznych', 'Zachodnie sankcje uderzają w polskie rodziny',
        'Zdecydowana walka ze spekulacją i chuligaństwem'],
    'jaruzelski': [
        'Reforma gospodarcza przynosi pierwsze efekty', 'PRON jednoczy społeczeństwo wokół programu odnowy',
        'Rzecznik rządu odpiera kłamstwa zachodnich rozgłośni', 'Drugi etap reformy gospodarczej',
        'Nowe osiedla w wielkiej płycie dla młodych małżeństw', 'Zachodnie sankcje hamują rozwój kraju',
        'Wzrost produkcji rynkowej w przemyśle lekkim', 'Kolejne spotkanie na najwyższym szczeblu w Moskwie'],
    'przelom': [
        'Obrady Okrągłego Stołu', 'Porozumienie przy Okrągłym Stole', 'Wybory do Sejmu i Senatu',
        'Nowy rząd przedstawia program reform', 'Ceny żywności uwolnione – sklepy zapełniają się towarem',
        'Inflacja – nowe wyzwanie dla gospodarki'],
}

IMIONA = {'M': ['Krzysztof', 'Andrzej', 'Tomasz', 'Marek', 'Piotr', 'Grzegorz', 'Jarosław', 'Zbigniew', 'Dariusz'],
          'K': ['Małgorzata', 'Elżbieta', 'Bożena', 'Ewa', 'Grażyna', 'Jolanta', 'Barbara', 'Iwona', 'Beata', 'Danuta']}

SAMOCHODY = {
    'Fiat 126p':   dict(c=69000, usd=2100, czek=(3, 6), dz=1.0),
    'Fiat 125p':   dict(c=145000, usd=3500, czek=(2, 4), dz=1.2, do=1989),
    'Polonez':     dict(c=220000, usd=4500, czek=(4, 8), dz=1.4, od=1978),
    'Syrena 105':  dict(c=60000, usd=0, czek=(1, 2), dz=0.7, do=1983),
    'Trabant 601': dict(c=62000, usd=0, czek=(2, 4), dz=0.8),
}

WCZASY = ['Ośrodek FWP w Łebie', 'Dom wczasowy FWP w Zakopanem', 'Ośrodek zakładowy w Mielnie',
          'Dom wczasowy w Szklarskiej Porębie', 'Ośrodek nad Zalewem Zegrzyńskim', 'Ośrodek w Ustce']


# ============================================================================
#  SILNIK GRY
# ============================================================================

START = D(1976, 1, 5)
KONIEC = D(1989, 12, 31)
KONIEC_DNIA = 22.0

PREZENTY = ['p_whisky', 'p_kawa', 'wyborowa', 'wodka', 'bimber', 'kawa', 'p_czekolada', 'marlboro',
            'ptasie', 'czekolada', 'material', 'b_kaseta']
ALKOHOLE = ['bimber', 'wino', 'piwo', 'wodka', 'wyborowa', 'p_whisky']
TYTON = ['popularne', 'sporty', 'carmen', 'marlboro']
JEDZ_KOLEJNOSC = ['chleb', 'mleko', 'sledz', 'mintaj', 'mieso', 'kielbasa', 'salceson', 'jajka', 'maslo',
                  'karp', 'smalec', 'szynka', 'przetwory', 'konserwa', 'kasza', 'ryz', 'maka',
                  'pomarancze', 'cukier']
GRUPY_CHEM = {'papier': ['papier', 'p_papier'], 'mydlo': ['mydlo', 'p_mydlo'], 'proszek': ['proszek', 'p_proszek']}


class BotUI:
    """Interfejs zastępczy podejmujący losowe decyzje – używany w testach."""
    def wybor(self, tytul, tekst, opcje):
        return random.randrange(len(opcje))

    def liczba(self, tytul, tekst, mn, mx):
        if mx < mn or random.random() < 0.1:
            return None
        return random.randint(int(mn), int(max(mn, mx)))

    def info(self, tytul, tekst):
        pass

    def sklep(self, gra, sesja):
        if random.random() < 0.2:
            gra.spod_lady(sesja)
        for tid in list(sesja['towary']):
            if random.random() < 0.6:
                gra.kup(sesja, tid, random.randint(1, 2))
        if sesja['sklep'] == 'dt' and random.random() < 0.3:
            for tid in SKLEPY['dt']['towary']:
                if tid not in sesja['towary']:
                    gra.zapisz_na_liste(tid)
                    break


class Gra:
    def __init__(self, imie='Jan Kowalski', plec='M', miasto='Radom', palacz=True, ui=None):
        self.ui = ui or BotUI()
        self.dziennik_nowe = []
        self.imie, self.plec, self.miasto = imie, plec, miasto
        m = MIASTA[miasto]
        self.zaklad, self.stanowisko = m['zaklad'], m['stanowisko']
        self.pensja_baza = float(m['pensja'])
        self.gornik = bool(m.get('gornik'))
        self.dzien = START
        self.godzina = 8.0
        self.gotowka, self.dolary, self.pko = 2500.0, 0.0, 6000.0
        self.zdrowie, self.nastroj, self.reputacja = 85.0, 55.0, 50.0
        self.znajomosci, self.opozycja, self.sb = 10.0, 0.0, 0.0
        self.partia = self.solidarnosc = self.tw = False
        self.palacz, self.alkohol, self.odwyk = palacz, 10.0, 0
        self.ekw = {'chleb': 1, 'maslo': 1, 'cukier': 2, 'herbata': 1, 'papier': 2, 'mydlo': 1,
                    'proszek': 1, 'wodka': 1, 'kasza': 1, 'konserwa': 2, 'jajka': 1}
        if palacz:
            self.ekw['popularne'] = 5
        self.kartki = {}
        self.trwale = []
        self.mieszkanie = 'rodzice'
        self.ksiazeczka, self.wklad, self.wklad_wym, self.mieszk_termin = False, 0.0, 0.0, None
        self.samochod, self.przedplata, self.talon_do = None, None, 0
        self.telefon, self.telefon_termin = False, None
        self.paszport, self.paszport_wniosek = None, None
        self.urlop, self.l4_do = 20, 0
        self.dzis_praca = False
        self.dni_przepr = self.dni_l4 = self.dni_rob = 0
        self.nieobecnosci = []
        self.zatrudniony, self.bezrobotny_od = True, None
        self.listy = {}
        self.apel_dzis = self.stacz = False
        self.dt_rzucili, self.dostawa, self.rzucili_papier = None, {}, False
        self.dzialka, self.plony = False, 0
        self.partner, self.relacja, self.zareczyny, self.malzonek, self.dzieci = None, 0.0, False, False, 0
        self.cooldown = {}
        self.flagi = []
        self.kupony, self.kredyt = 0, 0.0
        self.zjedzone_dzis, self.dni_bez_miesa, self.glod_dni = 0.0, 0, 0
        self.wczasy_termin = None
        self.akcje_dzis = []
        self.strajk_wujek = False
        self.nieobecny, self.nieobecny_typ, self.przerwij = False, None, False
        self.stat = {'kolejki_h': 0.0, 'kolejki_n': 0, 'flaszki': 0, 'kino': 0, 'msza': 0,
                     'max_dolary': 0.0, 'nieudane_kolejki': 0, 'izba': 0}
        self.koniec = None
        self._wydaj_kartki()
        self._rozpocznij_dzien()
        self.log(f'{data_txt(self.dzien)}. Witaj, {self.imie}! Zaczynasz pracę w zakładzie: {self.zaklad} '
                 f'({self.stanowisko}). Na razie mieszkasz z rodzicami w M-3 na blokowisku – śpisz na '
                 f'wersalce w dużym pokoju.', 'event')

    # ------------------------------------------------------------ pomocnicze
    def log(self, txt, tag='info'):
        self.dziennik_nowe.append((txt, tag))

    @property
    def data(self):
        return dt.date.fromordinal(self.dzien)

    @property
    def idx_cen(self):
        return interp(INDEKS_CEN, self.data)

    @property
    def idx_plac(self):
        return interp(INDEKS_PLAC, self.data)

    @property
    def kurs(self):
        return interp(KURS_CZARNY, self.data)

    @property
    def kurs_nbp(self):
        return interp(KURS_NBP, self.data)

    @property
    def zaopatrzenie(self):
        return interp(ZAOPATRZENIE, self.data)

    @property
    def stan_wojenny(self):
        return D(1981, 12, 13) <= self.dzien < D(1983, 7, 22)

    def epoka(self):
        o = self.dzien
        if o < D(1980, 8, 14):
            return 'gierek', 'Epoka Gierka – „propaganda sukcesu”'
        if o < D(1981, 12, 13):
            return 'solidarnosc', 'Karnawał „Solidarności”'
        if o < D(1983, 7, 22):
            return 'stan_wojenny', 'Stan wojenny'
        if o < D(1989, 2, 6):
            return 'jaruzelski', 'Późny PRL – ekipa gen. Jaruzelskiego'
        return 'przelom', 'Przełom 1989 roku'

    def p(self, m, k):
        """Forma zależna od płci postaci."""
        return m if self.plec == 'M' else k

    @staticmethod
    def zaokr(c):
        if c < 100:
            return round(c, 2)
        if c < 5000:
            return float(round(c))
        return float(round(c, -1))

    def cena(self, tid, sid=None):
        t = TOWARY[tid]
        if sid == 'pewex' or (not t.get('c') and 'usd' in t):
            return 'usd', t['usd']
        c = t['c'] * self.idx_cen
        if sid == 'bazar':
            c *= interp(MNOZNIK_BAZAR, self.data)
        return 'zl', self.zaokr(c)

    def cena_txt(self, tid, sid=None):
        w, c = self.cena(tid, sid)
        return usd(c) if w == 'usd' else zl(c)

    def pensja_teraz(self):
        return self.pensja_baza * self.idx_plac

    def ma_czas(self, h):
        return self.godzina + h <= KONIEC_DNIA + 1e-6

    def uplyw(self, h):
        self.godzina += h

    def ile(self, tid):
        return self.ekw.get(tid, 0)

    def dodaj(self, tid, n):
        self.ekw[tid] = self.ekw.get(tid, 0) + n
        if self.ekw[tid] < 0.01:
            del self.ekw[tid]

    def zabierz(self, tid, n=1):
        self.dodaj(tid, -n)

    def gotowka_zmien(self, x):
        self.gotowka = round(self.gotowka + x, 2)

    def _ogranicz(self):
        for a in ('zdrowie', 'nastroj', 'reputacja', 'znajomosci', 'opozycja', 'sb', 'alkohol', 'relacja'):
            setattr(self, a, ogr(getattr(self, a)))
        self.stat['max_dolary'] = max(self.stat['max_dolary'], self.dolary)

    def _cd(self, klucz):
        """Czy minął czas odnowienia (cooldown)."""
        return self.dzien >= self.cooldown.get(klucz, 0)

    def _ustaw_cd(self, klucz, dni):
        self.cooldown[klucz] = self.dzien + dni

    def towar_w_epoce(self, tid):
        t = TOWARY[tid]
        y = self.data.year
        return t.get('od', 0) <= y <= t.get('do', 9999)

    # ------------------------------------------------------------ kartki
    def przydzial(self, k):
        d = self.data
        for a, b, ile in KARTKI[k]['okresy']:
            if dt.date(*a) <= d <= dt.date(*b):
                return ile
        return None

    def kartka_aktywna(self, k):
        return self.przydzial(k) is not None

    def _przydzial_domu(self, k):
        p = self.przydzial(k)
        if p is None:
            return None
        dorosli = 1 + (1 if self.malzonek else 0)
        if k == 'slodycze':
            return 2 * self.dzieci
        if k in ('wodka', 'papierosy'):
            return p * dorosli
        ile = p * (dorosli + 0.5 * self.dzieci)
        if k == 'mieso' and self.gornik:
            ile += p          # kartka „G" dla górników
        return ile

    def _wydaj_kartki(self):
        self.kartki = {}
        for k in KARTKI:
            v = self._przydzial_domu(k)
            if v is not None:
                self.kartki[k] = v

    def _kartki_dzienne(self):
        d = self.data
        for k, kd in KARTKI.items():
            for a, b, _ in kd['okresy']:
                if dt.date(*a) == d and d.day != 1:
                    self.kartki[k] = self._przydzial_domu(k)
        for k in list(self.kartki):
            if not self.kartka_aktywna(k):
                del self.kartki[k]

    # ------------------------------------------------------------ sklepy
    def sklep_otwarty(self, sid):
        s = SKLEPY[sid]
        d = self.data
        if swieto(d):
            return False, 'święto – zamknięte'
        if d.weekday() == 6:
            if 'niedz' not in s:
                return False, 'w niedzielę zamknięte'
            o, z = s['niedz']
        else:
            o, z = s['godz']
            if d.weekday() == 5 and sid in ('pewex', 'dt'):
                z = 14
        if sid == 'monopolowy' and self.dzien >= D(1982, 11, 1):
            o = max(o, 13)          # ustawa o wychowaniu w trzeźwości
        if self.godzina < o:
            return False, f'otwierają o {o}:00'
        if self.godzina > z - 0.5:
            return False, f'zamknięte (czynne do {z}:00)'
        return True, ''

    def mn_kolejki(self):
        return 0.5 + (1 - self.zaopatrzenie) * 2

    def _p_towaru(self, sid, tid, bazowe):
        t = TOWARY[tid]
        d = self.data
        s = SKLEPY[sid]
        if not self.towar_w_epoce(tid):
            return 0.0
        zp = self.zaopatrzenie
        if s.get('usd'):
            pp = bazowe
        elif sid == 'bazar':
            pp = bazowe * (0.6 + 0.4 * zp)
        else:
            pp = bazowe * zp / 0.85
            k = t.get('kartka')
            if k and self.kartka_aktywna(k):
                pp = min(0.95, pp * 1.5)
            if self.dzien >= D(1989, 9, 1):
                pp = max(pp, 0.85)
        dec = d.month == 12
        if tid == 'karp':
            pp = 0.75 if dec and 8 <= d.day <= 24 else 0.0
        elif tid == 'choinka':
            pp = 0.9 if dec and 6 <= d.day <= 24 else 0.0
        elif tid == 'pomarancze':
            if dec and d.day <= 24:
                pp = 0.5 if sid == 'spozywczy' else 0.7
            else:
                pp = 0.1 if sid == 'bazar' else 0.0
        if d.weekday() == 0 and t.get('miesne') and sid != 'bazar':
            pp = 0.0                 # poniedziałek – dzień bezmięsny
        if self.dostawa.get(sid) and pp > 0:
            pp = min(0.97, pp + 0.35)
        if tid == 'papier' and self.rzucili_papier and sid == 'spozywczy':
            pp = 0.95
        if sid == 'dt' and self.dt_rzucili == tid:
            pp = 1.0
        return pp

    def idz_do_sklepu(self, sid):
        ok, pw = self.sklep_otwarty(sid)
        if not ok:
            self.log(f'{SKLEPY[sid]["n"]}: {pw}.', 'zly')
            return
        s = SKLEPY[sid]
        d = self.data
        lo, hi = s['kol']
        mn = 1.0 if sid in ('pewex', 'bazar') else self.mn_kolejki()
        if d.month == 12 and 10 <= d.day <= 24:
            mn *= 1.5
        q = random.uniform(lo, hi) * mn
        if self.dostawa.get(sid) or (sid == 'dt' and self.dt_rzucili):
            q *= 1.4
        if self.stacz and s.get('panstw') and q > 0.3:
            q = max(0.2, q * 0.15)
            self.stacz = False
            self.log('Wynajęty emeryt trzymał Ci miejsce w kolejce – wchodzisz prawie od razu.', 'dobry')
        z = (s['niedz'] if d.weekday() == 6 else s['godz'])[1]
        if d.weekday() == 5 and sid in ('pewex', 'dt'):
            z = 14
        if self.godzina + q > min(z, KONIEC_DNIA):
            stracone = max(0.3, min(z, KONIEC_DNIA) - self.godzina)
            self.uplyw(stracone)
            self.stat['kolejki_h'] += stracone
            self.stat['nieudane_kolejki'] += 1
            self.nastroj -= 4
            self.log(f'Stoisz w kolejce {h_txt(stracone)} h… i ekspedientka wywiesza kartkę: '
                     f'„Remanent” / „Zamknięte – dostawa jutro”. Nic nie kupujesz.', 'zly')
            return
        self.uplyw(q)
        self.stat['kolejki_h'] += q
        self.stat['kolejki_n'] += 1
        ludzi = int(q * 22 + random.randint(0, 8))
        if q >= 0.5:
            self.log(f'{s["n"]}: odstałeś {h_txt(q)} h w kolejce (przed Tobą ~{ludzi} osób).'
                     .replace('odstałeś', self.p('odstałeś', 'odstałaś')), 'info')
        if q > 2.5:
            self.nastroj -= 2
            self.zdrowie -= 0.5
        sesja = {'sklep': sid, 'towary': {}, 'spod_lady': False}
        for tid, (pb, lim) in s['towary'].items():
            if random.random() < self._p_towaru(sid, tid, pb):
                sesja['towary'][tid] = lim
        if sid == 'miesny' and d.weekday() == 0:
            self.log('Poniedziałek – dzień bezmięsny. W mięsnym tylko podroby, salceson i smalec.', 'info')
        if not sesja['towary']:
            self.log('Półki puste – stoi tylko ocet i musztarda. „Nie ma i nie będzie!”', 'zly')
        self.ui.sklep(self, sesja)

    def kup(self, sesja, tid, n):
        n = int(n)
        if n <= 0:
            return False, 'Podaj ilość.'
        lim = sesja['towary'].get(tid, 0)
        if n > lim:
            return False, f'Sprzedaż reglamentowana – najwyżej {lim} na osobę.'
        t = TOWARY[tid]
        sid = sesja['sklep']
        if t.get('kat') == 'trwale' and tid in self.trwale:
            return False, 'Już to masz.'
        waluta, c = self.cena(tid, sid)
        koszt = round(c * n, 2)
        if waluta == 'usd' and self.dolary + 1e-9 < koszt:
            return False, 'Brakuje Ci dolarów.'
        if waluta == 'zl' and self.gotowka + 1e-9 < koszt:
            return False, 'Brakuje Ci pieniędzy.'
        k = t.get('kartka')
        if k and SKLEPY[sid].get('panstw') and self.kartka_aktywna(k):
            potrzeba = n * t.get('kart_ile', 1)
            zostalo = self.kartki.get(k, 0)
            if zostalo + 1e-9 < potrzeba:
                return False, f'Brak kartek „{KARTKI[k]["n"]}” – zostało {zostalo:g} {KARTKI[k]["j"]}.'
            self.kartki[k] = zostalo - potrzeba
        if waluta == 'usd':
            self.dolary = round(self.dolary - koszt, 2)
        else:
            self.gotowka_zmien(-koszt)
        sesja['towary'][tid] = lim - n
        if t.get('kat') == 'trwale':
            self.trwale.append(tid)
            self.nastroj += 12
            self.log(f'Kupujesz: {t["n"]}! Cała rodzina przychodzi oglądać.', 'dobry')
        else:
            self.dodaj(tid, n)
            if tid == 'aparatura':
                self.log('Aparatura do bimbru chowasz w piwnicy, pod workami z ziemniakami.', 'info')
        kw = usd(koszt) if waluta == 'usd' else zl(koszt)
        return True, f'Kupiono: {t["n"]} × {n} ({kw}).'

    def spod_lady(self, sesja):
        if sesja['spod_lady']:
            return False, 'Raz już dziś załatwiałeś spod lady.'.replace('załatwiałeś', self.p('załatwiałeś', 'załatwiałaś'))
        if not SKLEPY[sesja['sklep']].get('panstw'):
            return False, 'Tu nie ma „lady” – tu się płaci.'
        if self.znajomosci < 25:
            return False, 'Nie masz tu znajomości. Ekspedientka patrzy na Ciebie jak na powietrze.'
        dar = next((g for g in PREZENTY if self.ile(g) >= 1), None)
        if not dar:
            return False, 'Bez „flaszki”, kawy albo czekolady nie ma co zaczynać.'
        self.zabierz(dar)
        sid = sesja['sklep']
        brak = [tid for tid, (pb, lim) in SKLEPY[sid]['towary'].items()
                if tid not in sesja['towary'] and self.towar_w_epoce(tid)
                and not (tid in ('karp', 'choinka', 'pomarancze') and self._p_towaru(sid, tid, pb) == 0)
                and not (self.data.weekday() == 0 and TOWARY[tid].get('miesne'))]
        sesja['spod_lady'] = True
        self.znajomosci += 1
        if not brak:
            return True, f'Dajesz {TOWARY[dar]["n"]}, ale i tak wszystko już jest na półce.'
        wyc = random.sample(brak, min(len(brak), random.choice([1, 2])))
        for tid in wyc:
            sesja['towary'][tid] = max(1, SKLEPY[sid]['towary'][tid][1] // 2)
        nazwy = ', '.join(TOWARY[t]['n'] for t in wyc)
        return True, (f'Wręczasz dyskretnie: {TOWARY[dar]["n"]}. Pani kierowniczka znika na zapleczu '
                      f'i wraca z paczką zawiniętą w szary papier: {nazwy}.')

    def zapisz_na_liste(self, tid):
        if tid in self.listy:
            return False, 'Już jesteś na tej liście.'
        if tid in self.trwale:
            return False, 'Przecież to już masz.'
        self.listy[tid] = random.randint(8, 35)
        nr = random.randint(120, 900)
        return True, (f'Zapisano na listę społeczną: {TOWARY[tid]["n"]} – Twój numer {nr}. '
                      f'Komitet kolejkowy robi apel codziennie o 20:00. Nie przyjdziesz – skreślają!')

    # ======================================================== PRZEBIEG DNIA
    def nastepny_dzien(self):
        if self.koniec:
            return
        self._koniec_dnia()
        if self.dzien >= KONIEC:
            self.koniec = 'czas'
            return
        self.dzien += 1
        self._nowy_dzien()

    def _nowy_dzien(self):
        d = self.data
        if d.day == 1:
            self._nowy_miesiac()
        else:
            self._kartki_dzienne()
        if d.month == 1 and d.day == 1:
            self._nowy_rok()
        if d.day == 10:
            self._wyplata()
        self._rozpocznij_dzien()
        if d.weekday() == 6 and self.kupony:
            self._losowanie_lotka()
        self._sprawy_w_toku()
        self._historyczne()
        if not self.nieobecny and not self.koniec:
            self._plotki()
            self._kalendarz()
            self._losowe()
        if self.nieobecny_typ == 'internowanie' and self.dzien >= D(1982, 12, 23):
            self.przerwij = True
        self._ogranicz()
        self._sprawdz_koniec()

    def _rozpocznij_dzien(self):
        d = self.data
        self.zjedzone_dzis = 0.0
        self.apel_dzis = False
        self.dostawa, self.rzucili_papier, self.dt_rzucili = {}, False, None
        self.akcje_dzis = []
        self.dzis_praca = False
        rob = dzien_roboczy(d)
        if rob:
            self.dni_rob += 1
        if self.nieobecny:
            if rob and self.zatrudniony:
                if self.nieobecny_typ in ('wczasy', 'wycieczka', 'strajk', 'pielgrzymka'):
                    self.dni_przepr += 1
                elif self.nieobecny_typ == 'szpital':
                    self.dni_l4 += 1
            self.godzina = KONIEC_DNIA
            return
        if rob and self.zatrudniony:
            if self.dzien <= self.l4_do:
                self.dni_l4 += 1
                self.godzina = 8.0
                self.log('Jesteś na zwolnieniu lekarskim (L4) – dostaniesz 80% pensji.', 'info')
            else:
                self.dzis_praca = True
                self.dni_przepr += 1
                self.godzina = 15.0
                self.reputacja += 0.15
                self.zdrowie -= 0.25 if self.gornik else 0.1
                self.nastroj -= 0.3
                koszt = self.zaokr(9 * self.idx_cen)
                if self.gotowka >= koszt:
                    self.gotowka_zmien(-koszt)
                    self.zjedzone_dzis += 0.4
        else:
            self.godzina = 8.0

    def _nowy_miesiac(self):
        self._wydaj_kartki()
        self.pko = round(self.pko * 1.004, 2)
        if self.kartki:
            opis = ', '.join(f'{KARTKI[k]["n"].lower()} {v:g} {KARTKI[k]["j"]}' for k, v in self.kartki.items() if v)
            self.log(f'Nowe kartki na {MIESIACE_M[self.data.month - 1]}: {opis}.', 'info')

    def _nowy_rok(self):
        zostalo = self.urlop
        self.urlop = 20 + min(6, zostalo)
        self.log(f'Szczęśliwego Nowego Roku {self.data.year}! Nowy wymiar urlopu: {self.urlop} dni.', 'event')

    def _koniec_dnia(self):
        if self.nieobecny:
            zm = {'internowanie': (-0.6, -0.25), 'wiezienie': (-0.8, -0.3), 'wczasy': (2.0, 1.0),
                  'saksy': (0.2, -0.15), 'szpital': (0.0, 3.0), 'wycieczka': (2.5, 0.8),
                  'strajk': (1.0, -0.2), 'pielgrzymka': (2.0, -0.4)}.get(self.nieobecny_typ, (0, 0))
            self.nastroj += zm[0]
            self.zdrowie += zm[1]
            self._ogranicz()
            return
        self._jedzenie()
        self._chemia_uzywki()
        self._listy_spoleczne()
        self._dryf()
        self._ogranicz()

    def potrzeba_jedzenia(self):
        return 1.0 + (0.9 if self.malzonek else 0) + 0.6 * self.dzieci

    def _jedzenie(self):
        d = self.data
        lodowka = 'lodowka' in self.trwale or self.mieszkanie == 'rodzice'
        zepsute = 0.0
        for tid in list(self.ekw):
            t = TOWARY[tid]
            if not t.get('psuje'):
                continue
            if tid == 'chleb':
                self.ekw[tid] *= 0.92
            elif not lodowka and 5 <= d.month <= 9:
                strata = self.ekw[tid] * 0.25
                zepsute += strata
                self.ekw[tid] -= strata
        if zepsute > 0.3:
            self.log('Bez lodówki w upale część jedzenia się psuje (mięso za oknem latem to zły pomysł).', 'zly')
        pokrycie = self.zjedzone_dzis + (0.45 if self.mieszkanie == 'rodzice' else 0) + (0.35 if self.malzonek else 0)
        if self.malzonek and random.random() < 0.5:
            # współmałżonek też stoi w kolejkach
            ile = random.uniform(0.5, 1.3)
            koszt = self.zaokr(45 * ile * self.idx_cen)
            if self.gotowka >= koszt:
                self.gotowka_zmien(-koszt)
                pokrycie += ile
                if random.random() < 0.15:
                    self.log(f'{self.partner} wraca z zakupami po trzech kolejkach ({zl(koszt)} z domowej kasy).', 'info')
        if self.mieszkanie == 'wlasne' and self.glod_dni >= 2 and random.random() < 0.5:
            pokrycie += 0.7
            self.log('Mama przyjeżdża z siatką słoików: bigos, gołąbki, kompot. „Dziecko, Ty nic nie jesz!”', 'info')
        need = max(0.0, self.potrzeba_jedzenia() - pokrycie)
        miesne = False
        bonus = 0.0
        for tid in JEDZ_KOLEJNOSC:
            if need <= 0.001:
                break
            if tid == 'karp' and not (d.month == 12 and d.day >= 24):
                continue
            have = self.ile(tid)
            v = TOWARY[tid]['jedz']
            if have <= 0 or v <= 0:
                continue
            units = min(have, need / v)
            self.zabierz(tid, units)
            need -= units * v
            bonus += TOWARY[tid].get('nastr', 0) * units * 0.4
            if TOWARY[tid].get('miesne') or tid == 'salceson':
                miesne = True
        if need > 0.05:
            frac = need / self.potrzeba_jedzenia()
            self.zdrowie -= 6 * frac
            self.nastroj -= 8 * frac
            self.glod_dni += 1
            self.log('W domu pusto – kolacja z suchego chleba i herbaty bez cukru. Burczy w brzuchu.'
                     if frac < 0.5 else 'Głodujesz! Spiżarnia pusta – trzeba stanąć w kolejce.', 'zly')
        else:
            self.glod_dni = 0
        if miesne or self.mieszkanie == 'rodzice' and random.random() < 0.3:
            self.dni_bez_miesa = 0
        else:
            self.dni_bez_miesa += 1
        if self.dni_bez_miesa > 10:
            self.nastroj -= 1
            if self.dni_bez_miesa % 7 == 0:
                self.log(f'Od {self.dni_bez_miesa} dni nie było schabowego. Śni Ci się mielony.', 'zly')
        self.nastroj += min(4, bonus)

    def _zuzyj(self, ids, osoby, na_dzien=None):
        """Zużywa towary z grupy; zwraca (zaspokojona część, użyte id)."""
        f = 1.0
        uzyte = []
        for tid in ids:
            have = self.ile(tid)
            if have <= 0:
                continue
            rate = na_dzien if na_dzien else osoby / TOWARY[tid]['zuz']
            take = min(have, rate * f)
            self.zabierz(tid, take)
            uzyte.append(tid)
            f -= take / rate
            if f <= 0.001:
                break
        return 1 - max(0, f), uzyte

    def _chemia_uzywki(self):
        osoby = 1 + (1 if self.malzonek else 0) + 0.5 * self.dzieci
        u_rodz = self.mieszkanie == 'rodzice'
        if u_rodz:
            osoby *= 0.5
        kary = {'papier': 2.0, 'mydlo': 1.0, 'proszek': 1.0}
        for g, ids in GRUPY_CHEM.items():
            ok, _ = self._zuzyj(ids, osoby)
            brak = 1 - ok
            if brak > 0.3:
                self.nastroj -= kary[g] * brak * (0.5 if u_rodz else 1)
                if g == 'papier' and random.random() < 0.15:
                    self.log('Brak papieru toaletowego – w ruch idzie pocięta „Trybuna Ludu”.', 'zly')
        ok, uz = self._zuzyj(['p_kawa', 'kawa', 'inka'], 1)
        if 'p_kawa' in uz:
            self.nastroj += 1.5
        elif 'kawa' in uz:
            self.nastroj += 1.0
        elif ok > 0:
            self.nastroj += 0.3
        ok, _ = self._zuzyj(['herbata'], 1)
        self.nastroj += 0.4 * ok
        if self.palacz:
            ok, uz = self._zuzyj(TYTON, 1, na_dzien=1.0)
            self.zdrowie -= 0.25 * ok
            if 'marlboro' in uz:
                self.nastroj += 1
            if ok < 0.7:
                self.nastroj -= 5 * (1 - ok)
                if random.random() < 0.3:
                    self.log('Głód nikotynowy – „pożyczasz sztukę” od sąsiada z klatki.', 'zly')
        if self.odwyk > 0:
            self.odwyk -= 1
            self.nastroj -= 2
        self.alkohol = max(0, self.alkohol - 0.4)
        if self.alkohol > 60:
            self.nastroj -= 1
            self.zdrowie -= 0.3

    def _listy_spoleczne(self):
        if not self.listy:
            return
        if random.random() < 0.3 and not self.apel_dzis:
            nazwy = ', '.join(TOWARY[t]['n'] for t in self.listy)
            self.listy = {}
            self.nastroj -= 6
            self.log(f'Wieczorem był apel komitetu kolejkowego, a Ciebie nie było – skreślono Cię z list: {nazwy}.', 'zly')
            return
        for tid in list(self.listy):
            self.listy[tid] -= 1
            if self.listy[tid] <= 0:
                del self.listy[tid]
                self._oferta_z_listy(tid)

    def _oferta_z_listy(self, tid):
        _, c = self.cena(tid, 'dt')
        t = TOWARY[tid]
        i = self.ui.wybor('Lista społeczna', f'Twoja kolej na liście! W Domu Towarowym czeka na Ciebie: {t["n"]}.\n'
                          f'Cena: {zl(c)}. Masz przy sobie {zl(self.gotowka)} (na książeczce PKO {zl(self.pko)}).',
                          ['Biorę! (płacę gotówką, resztę z PKO)', 'Rezygnuję – miejsce przechodzi na następnego'])
        if i == 0:
            if self.gotowka + self.pko < c:
                self.log('Nie masz tyle pieniędzy. Towar bierze następny z listy.', 'zly')
                return
            z_got = min(self.gotowka, c)
            self.gotowka_zmien(-z_got)
            self.pko -= c - z_got
            if tid not in self.trwale:
                self.trwale.append(tid)
            self.nastroj += 15
            self.log(f'Wynosisz z DT: {t["n"]}! Sąsiedzi patrzą z zazdrością.', 'dobry')

    def _dryf(self):
        n = (50 - self.nastroj) * 0.03
        if self.mieszkanie == 'rodzice':
            n -= 1.0 if self.malzonek else 0.4
        else:
            n += 0.4
        n += sum(TOWARY[t].get('dz', 0) for t in self.trwale) * 0.15
        if self.samochod:
            n += SAMOCHODY[self.samochod]['dz'] * 0.3
        n += (0.3 if self.malzonek else 0) + 0.2 * self.dzieci + (0.1 if self.telefon else 0)
        if self.stan_wojenny:
            n -= 0.5
        elif D(1981, 1, 1) <= self.dzien < D(1981, 12, 13):
            n -= 0.2
        self.nastroj += n
        if self.glod_dni == 0:
            self.zdrowie += (80 - self.zdrowie) * 0.02
        self.sb -= 0.05
        self.opozycja -= 0.02
        self.znajomosci -= 0.03
        if self.partner and not self.malzonek:
            self.relacja -= 0.3
            if self.relacja <= 0:
                self.log(f'{self.partner} ma dość czekania na randkę. To koniec waszej znajomości.', 'zly')
                self.partner, self.zareczyny = None, False
                self.nastroj -= 10

    # ======================================================== WYPŁATA
    def _wyplata(self):
        rob = max(1, self.dni_rob)
        wsp = min(1.0, (self.dni_przepr + 0.8 * self.dni_l4) / rob)
        baza = self.pensja_teraz()
        pensja = baza * wsp
        premia = baza * max(0, self.reputacja - 50) / 200 * wsp
        linie = []
        netto = pensja + premia
        if pensja > 0:
            linie.append(f'pensja {zl(pensja)}')
        if premia > 1:
            linie.append(f'premia {zl(premia)}')
        if self.data.month == 2 and pensja > 0:
            t13 = baza * 0.9
            netto += t13
            linie.append(f'„trzynastka” {zl(t13)}')
        if self.gornik and self.data.month == 1 and pensja > 0:
            linie.append('deputat węglowy (na zimę)')
        if self.partia and pensja > 0:
            s = netto * 0.015
            netto -= s
            linie.append(f'składka partyjna −{zl(s)}')
        if self.solidarnosc and pensja > 0:
            s = netto * 0.01
            netto -= s
            linie.append(f'składka „Solidarności” −{zl(s)}')
        if self.malzonek:
            pm = 3600 * self.idx_plac * random.uniform(0.95, 1.05)
            netto += pm
            linie.append(f'pensja współmałżonka {zl(pm)}')
        if self.dzieci:
            zr = 300 * self.idx_plac * self.dzieci
            netto += zr
            linie.append(f'zasiłek rodzinny {zl(zr)}')
        if self.mieszkanie == 'rodzice':
            nd = max(0.0, (pensja + premia) * 0.25)
            netto -= nd
            if nd:
                linie.append(f'oddajesz mamie „na dom” −{zl(nd)}')
        else:
            cz = 380 * self.idx_cen
            netto -= cz
            linie.append(f'czynsz i opłaty −{zl(cz)}')
        if self.samochod:
            ks = 400 * self.idx_cen
            netto -= ks
            linie.append(f'benzyna i części −{zl(ks)}')
        if self.kredyt > 0:
            rata = min(self.kredyt, max(500 * self.idx_cen, self.kredyt * 0.04))
            self.kredyt -= rata
            netto -= rata
            linie.append(f'rata kredytu PKO −{zl(rata)}')
        self.gotowka_zmien(round(netto, 2))
        self.dni_przepr = self.dni_l4 = self.dni_rob = 0
        if not linie:
            self.log('Dziesiąty – dzień wypłaty, ale Ty nic nie dostajesz.', 'zly')
            return
        self.log('Dziesiąty – wypłata w okienku kasy! ' + '; '.join(linie) + f'. Na rękę: {zl(netto)}.',
                 'dobry' if netto > 0 else 'zly')

    # ======================================================== SPRAWY W TOKU
    def _sprawy_w_toku(self):
        o = self.dzien
        if self.mieszk_termin and o >= self.mieszk_termin and self.mieszkanie == 'rodzice':
            self._przydzial_mieszkania()
        if self.przedplata and o >= self.przedplata['termin']:
            model = self.przedplata['model']
            self.przedplata = None
            if self.samochod:
                self.log(f'Przyszło awizo z Polmozbytu: {model} do odbioru. Masz już auto – '
                         f'odsprzedajesz przydział z zyskiem.', 'dobry')
                self.gotowka_zmien(SAMOCHODY[model]['c'] * self.idx_cen * 0.6)
            else:
                self.samochod = model
                self.nastroj += 30
                self.ui.info('Polmozbyt', f'Po latach czekania przyszło awizo: Twój {model} czeka na odbiór!\n'
                             f'Przedpłata wpłacona dawno temu – dziś to prawdziwy skarb. Cała ulica przychodzi popatrzeć.')
                self.log(f'Odbierasz z Polmozbytu wymarzony samochód: {model}!', 'dobry')
        if self.telefon_termin and o >= self.telefon_termin:
            self.telefon, self.telefon_termin = True, None
            self.nastroj += 8
            self.log('Monter z Telekomunikacji podłącza Ci telefon! Pierwsza rozmowa: „Halo? Słychać?”', 'dobry')
        if self.paszport_wniosek and o >= self.paszport_wniosek['termin']:
            self._decyzja_paszportowa()
        if self.talon_do and o > self.talon_do:
            self.talon_do = 0
            self.log('Talon na samochód stracił ważność.', 'zly')
        if self.wczasy_termin and o >= self.wczasy_termin and not self.nieobecny:
            self.wczasy_termin = None
            self._wyjazd_na_wczasy()
        if self.malzonek and self.data.day == 1 and self.dzieci < 3 and random.random() < 0.04:
            self.dzieci += 1
            self.nastroj += 20
            self._przyspiesz_mieszkanie(365)
            imie = random.choice(IMIONA[random.choice('MK')])
            self.log(f'Na świat przychodzi dziecko – {imie}! Becik, wózek „Polo” i pieluchy tetrowe '
                     f'do prania we Frani.', 'event')
        if not self.zatrudniony and self.bezrobotny_od and self.data.year >= 1983 \
                and o - self.bezrobotny_od == 90:
            self.nastroj -= 5
            self.log('Wezwanie do urzędu: jako osoba „uchylająca się od pracy” trafiasz do rejestru. '
                     'Idź do biura pośrednictwa pracy!', 'zly')

    def _przyspiesz_mieszkanie(self, dni):
        if self.mieszk_termin and self.mieszkanie == 'rodzice':
            self.mieszk_termin = max(self.dzien + 30, self.mieszk_termin - dni)

    def _przydzial_mieszkania(self):
        self.mieszk_termin = None
        doplata = self.zaokr(25000 * self.idx_cen)
        txt = (f'Przydział ze spółdzielni! M-3 w bloku z wielkiej płyty: 4. piętro bez windy, ślepa kuchnia, '
               f'łazienka z „koci łeb” glazurą. Dopłata do wkładu: {zl(doplata)}.')
        self.ui.info('Klucze do własnego mieszkania!', txt)
        z_got = min(self.gotowka, doplata)
        self.gotowka_zmien(-z_got)
        reszta = doplata - z_got
        z_pko = min(self.pko, reszta)
        self.pko -= z_pko
        reszta -= z_pko
        if reszta > 0:
            self.kredyt += reszta
            self.log(f'Brakującą kwotę ({zl(reszta)}) pokrywa kredyt PKO dla młodych małżeństw.', 'info')
        self.mieszkanie = 'wlasne'
        self.nastroj += 25
        self.log('Przeprowadzka! Własne cztery kąty – nareszcie bez rodziców za ścianą.', 'dobry')

    def _decyzja_paszportowa(self):
        typ = self.paszport_wniosek['typ']
        self.paszport_wniosek = None
        if self.stan_wojenny:
            self.log('Biuro Paszportowe: odmowa. W stanie wojennym wyjazdy są wstrzymane.', 'zly')
            return
        if typ == 'soc':
            p = 0.92 - self.sb / 200 - self.opozycja / 300
        else:
            p = 0.5 + (0.2 if self.partia else 0) - self.sb / 100 - self.opozycja / 150 \
                + (0.25 if self.data.year >= 1987 else 0) + (0.3 if self.tw else 0)
            if not self.tw and random.random() < 0.35:
                i = self.ui.wybor('Rozmowa w Biurze Paszportowym',
                                  'Przy odbiorze decyzji uprzejmy pan w cywilu zaprasza Cię do pokoju obok.\n'
                                  '„Chcemy pomóc. Wyjedzie pan/pani, a po powrocie opowie nam, z kim się widywał(a)… '
                                  'Tylko podpis tutaj.”',
                                  ['Podpisuję zobowiązanie do współpracy', 'Odmawiam – nie będę donosić'])
                if i == 0:
                    self.tw = True
                    self.nastroj -= 15
                    p = 1.0
                    self.log('Podpisujesz. Paszport dostajesz od ręki, ale coś w środku pęka.', 'zly')
                else:
                    p *= 0.5
                    self.sb += 5
        if random.random() < p:
            self.paszport = typ
            kraje = 'do krajów demokracji ludowej' if typ == 'soc' else 'do krajów kapitalistycznych'
            self.log(f'Decyzja pozytywna! Paszport {kraje} do odebrania – po powrocie oddasz go do depozytu.', 'dobry')
        else:
            self.nastroj -= 6
            self.log('Biuro Paszportowe: „Odmowa wydania paszportu – ze względu na ważny interes społeczny”. '
                     'Bez uzasadnienia.', 'zly')

    def _losowanie_lotka(self):
        n, self.kupony = self.kupony, 0
        wyg = 0.0
        best = 0
        for _ in range(n):
            r = random.random()
            if r < 1 / 13983816:
                wyg += 5_000_000 * self.idx_cen; best = max(best, 6)
            elif r < 1 / 54201:
                wyg += 60000 * self.idx_cen; best = max(best, 5)
            elif r < 1 / 1032:
                wyg += 2500 * self.idx_cen; best = max(best, 4)
            elif r < 1 / 57:
                wyg += 80 * self.idx_cen; best = max(best, 3)
        if wyg:
            self.gotowka_zmien(round(wyg, 2))
            self.nastroj += 3 + best * 3
            self.log(f'Losowanie Dużego Lotka: trafiasz „{best}”! Wygrana: {zl(wyg)}.', 'dobry')
        else:
            self.log(f'Losowanie Dużego Lotka – na {n} kuponach ani jednej trójki.', 'info')

    def _sprawdz_koniec(self):
        if self.koniec:
            return
        if self.zdrowie < 12 and not self.nieobecny and self._cd('szpital'):
            self._ustaw_cd('szpital', 365)
            self.ui.info('Szpital', 'Zasłabnięcie na ulicy – karetka zabiera Cię do szpitala wojewódzkiego. '
                         'Sala na dwanaście łóżek, łóżko na korytarzu, kroplówka i kaszka manna. '
                         'Lekarz kręci głową: „Skrajne wyczerpanie. Jeszcze raz i może się to źle skończyć”.')
            self.log('Trafiasz do szpitala na 10 dni (L4).', 'zly')
            self.przewin(10, 'szpital')
            return
        if self.zdrowie <= 0:
            self.koniec = 'smierc'
            self.przerwij = True

    # ---------------------------------------------------------------- przewijanie
    def przewin(self, dni, typ):
        """Pomija dni (wyjazd, internowanie, areszt). Po powrocie jest wieczór."""
        self.nieobecny, self.nieobecny_typ, self.przerwij = True, typ, False
        for _ in range(dni):
            if self.koniec or self.przerwij:
                break
            self._koniec_dnia()
            if self.dzien >= KONIEC:
                self.koniec = 'czas'
                break
            self.dzien += 1
            self._nowy_dzien()
        self.nieobecny, self.nieobecny_typ, self.przerwij = False, None, False
        self.dzis_praca = False
        self.godzina = 18.0

    # ======================================================== HISTORIA 1976–1989
    HIST = {
        (1976, 2, 10): '_h_konstytucja', (1976, 6, 24): '_h_zapowiedz76', (1976, 6, 25): '_h_czerwiec76',
        (1976, 7, 30): '_h_siatkarze', (1976, 8, 12): '_h_kartki_cukier', (1976, 9, 23): '_h_kor',
        (1978, 10, 16): '_h_papiez', (1978, 12, 30): '_h_zima', (1979, 6, 2): '_h_pielgrzymka79',
        (1980, 7, 1): '_h_lipiec80', (1980, 7, 30): '_h_kozakiewicz', (1980, 8, 14): '_h_stocznia',
        (1980, 8, 26): '_h_strajk_solidarnosciowy', (1980, 8, 31): '_h_porozumienia',
        (1980, 9, 17): '_h_solidarnosc', (1981, 3, 27): '_h_strajk_ostrzegawczy',
        (1981, 4, 1): '_h_kartki_mieso', (1981, 7, 30): '_h_marsze', (1981, 12, 13): '_h_stan_wojenny',
        (1981, 12, 14): '_h_strajk_wujek', (1981, 12, 16): '_h_wujek', (1982, 2, 1): '_h_podwyzki82',
        (1982, 5, 3): '_h_demonstracja', (1982, 7, 10): '_h_mundial', (1982, 8, 31): '_h_demonstracja',
        (1982, 10, 8): '_h_delegalizacja', (1982, 12, 31): '_h_zawieszenie', (1983, 6, 16): '_h_pielgrzymka83',
        (1983, 7, 22): '_h_zniesienie', (1983, 10, 5): '_h_nobel', (1984, 10, 19): '_h_porwanie',
        (1984, 10, 30): '_h_popieluszko', (1986, 4, 29): '_h_czarnobyl', (1986, 9, 11): '_h_amnestia',
        (1987, 6, 8): '_h_pielgrzymka87', (1987, 11, 29): '_h_referendum', (1988, 2, 1): '_h_podwyzki88',
        (1988, 8, 22): '_h_strajki88', (1988, 11, 30): '_h_debata', (1989, 2, 6): '_h_okragly',
        (1989, 4, 5): '_h_porozumienie89', (1989, 5, 8): '_h_wyborcza', (1989, 6, 4): '_h_wybory',
        (1989, 8, 1): '_h_urynkowienie', (1989, 8, 24): '_h_mazowiecki', (1989, 12, 29): '_h_rzeczpospolita',
    }

    def _historyczne(self):
        d = self.data
        m = self.HIST.get((d.year, d.month, d.day))
        if m:
            getattr(self, m)()

    def _news(self, tytul, tekst, nastr=0, okno=True):
        self.nastroj += nastr
        self.log(f'★ {tytul}: {tekst}', 'event')
        if okno and not self.nieobecny:
            self.ui.info(tytul, tekst)

    def _pytaj(self, tytul, tekst, opcje):
        """Pytanie historyczne – jeśli gracza nie ma (wyjazd), zwraca None."""
        if self.nieobecny:
            self.log(f'★ {tytul}: {tekst}', 'event')
            return None
        return self.ui.wybor(tytul, tekst, opcje)

    def _h_konstytucja(self):
        self._news('Nowelizacja konstytucji', 'Sejm wpisuje do konstytucji kierowniczą rolę PZPR i przyjaźń ze '
                   'Związkiem Radzieckim. Intelektualiści protestowali listami – bez skutku.', -1, okno=False)

    def _h_zapowiedz76(self):
        i = self._pytaj('Zapowiedź podwyżek!', 'Premier ogłasza w Sejmie podwyżki od poniedziałku: mięso o 69%, '
                        'cukier o 100%, masło o 33%. W sklepach natychmiast tłumy – ludzie wykupują cukier i mąkę.',
                        ['Lecę robić zapasy po starych cenach (3 h w kolejkach)', 'Nie panikuję'])
        self.nastroj -= 5
        if i == 0 and self.ma_czas(3):
            self.uplyw(3)
            self.dodaj('cukier', 4); self.dodaj('maka', 3)
            self.gotowka_zmien(-(4 * 10.5 + 27))
            self.log('Wracasz z 4 kg cukru i 3 kg mąki. Szafki pękają w szwach.', 'dobry')

    def _h_czerwiec76(self):
        if self.miasto == 'Radom' and not self.nieobecny:
            i = self.ui.wybor('Radom, 25 czerwca 1976', 'Rano w „Łuczniku” staje produkcja. Załoga wychodzi z hal '
                              'i maszeruje pod gmach Komitetu Wojewódzkiego PZPR. Ludzie krzyczą, że nie stać ich '
                              'na nowe ceny. Koledzy wołają Cię ze sobą.',
                              ['Idę z załogą pod Komitet', 'Zostaję w zakładzie / wracam do domu'])
            if i == 0:
                self.opozycja += 15; self.nastroj += 5
                if random.random() < 0.45:
                    self.zdrowie -= 30; self.sb += 40; self.nastroj -= 20
                    self.zatrudniony, self.bezrobotny_od = False, self.dzien
                    self.ui.info('Zatrzymanie', 'Wieczorem zatrzymuje Cię milicja. Na komendzie przechodzisz '
                                 '„ścieżkę zdrowia” – szpaler funkcjonariuszy z pałkami. Po kilku dniach wypuszczają, '
                                 'ale w zakładzie czeka już dyscyplinarne zwolnienie.')
                    self.log('Zwolnienie dyscyplinarne za udział w „wydarzeniach radomskich”.', 'zly')
                    self.przewin(3, 'wiezienie')
                    return
                self.log('Udaje Ci się wrócić do domu przed łapankami. Pod Komitetem płonęło…', 'info')
            self.log('Wieczorem premier odwołuje podwyżki w telewizji. Ale represje dopiero się zaczynają.', 'event')
        else:
            extra = ' W Ursusie robotnicy zatrzymali pociągi na torach.' if self.miasto == 'Warszawa' else ''
            self._news('Strajki w Radomiu, Ursusie i Płocku', 'Fala protestów przeciw podwyżkom. Wieczorem rząd '
                       'odwołuje podwyżki, a uczestników czekają represje.' + extra, -2)

    def _h_siatkarze(self):
        self._news('Złoto w Montrealu!', 'Polscy siatkarze mistrzami olimpijskimi! Dzień wcześniej Irena '
                   'Szewińska wygrała bieg na 400 m z rekordem świata.', 6, okno=False)

    def _h_kartki_cukier(self):
        self._news('Kartki na cukier', 'Wprowadzono „bony towarowe” na cukier – 2 kg na osobę miesięcznie. '
                   'Pierwszy raz od lat 50. wracają kartki.', -3)

    def _h_kor(self):
        self._news('Powstaje KOR', 'Intelektualiści zakładają Komitet Obrony Robotników, by pomagać '
                   'represjonowanym z Radomia i Ursusa.', 0, okno=False)
        if self.opozycja > 5:
            self.dodaj('bibula', 1)

    def _h_papiez(self):
        self._news('Habemus papam!', 'Kardynał Karol Wojtyła z Krakowa został wybrany na papieża – przyjął imię '
                   'Jan Paweł II. Ludzie płaczą ze wzruszenia na ulicach, biją dzwony.', 12)

    def _h_zima(self):
        self.flagi.append('zima')
        self._news('Zima stulecia', 'Śnieżyce i mróz do −30°C. Pociągi stoją, węgiel zamarza na hałdach, '
                   'elektrownie wyłączają prąd całym dzielnicom. Na kilka tygodni kraj staje.', -5)

    def _h_pielgrzymka79(self):
        i = self._pytaj('Papież w Polsce!', 'Jan Paweł II przyjeżdża do Ojczyzny. Na placu Zwycięstwa w Warszawie '
                        'mówi o Duchu, który „odnowi oblicze ziemi – tej ziemi”. Jedziesz na mszę?',
                        ['Jadę na mszę z papieżem (cały dzień)', 'Oglądam fragmenty w telewizji'])
        if i == 0:
            if self.dzis_praca and self.urlop > 0:
                self.urlop -= 1
            self.godzina = KONIEC_DNIA
            self.nastroj += 18; self.opozycja += 3
            self.log('Milion ludzi i ani jednego milicjanta w tłumie – porządku pilnują sami wierni. '
                     'Czujesz, że coś się zmienia.', 'dobry')
        else:
            self.nastroj += 6

    def _h_lipiec80(self):
        self._news('Podwyżki cen mięsa', 'Po cichu podniesiono ceny mięsa w sklepach komercyjnych i bufetach '
                   'zakładowych. W Lublinie i innych miastach zaczynają się strajki.', -3, okno=False)

    def _h_kozakiewicz(self):
        self._news('Igrzyska w Moskwie', 'Władysław Kozakiewicz wygrywa skok o tyczce z rekordem świata '
                   'i pokazuje gwiżdżącej publiczności słynny gest. Cała Polska się śmieje.', 6, okno=False)

    def _h_stocznia(self):
        if self.miasto == 'Gdańsk' and not self.nieobecny:
            i = self.ui.wybor('Strajk w Stoczni!', 'Rano na wydziałach staje praca – chodzi o zwolnioną suwnicową '
                              'Annę Walentynowicz. Elektryk Lech Wałęsa przeskakuje przez płot i staje na czele '
                              'strajku. Brama nr 2 zamknięta, na niej kwiaty i obraz Matki Boskiej.',
                              ['Zostaję w stoczni – strajk okupacyjny', 'Wracam do domu'])
            if i == 0:
                self.opozycja += 20; self.nastroj += 10; self.sb += 10
                self.log('Spisz na styropianie. Ludzie z miasta podają jedzenie przez płot.', 'event')
                self.przewin(16, 'strajk')
                return
        self._news('Strajk w Stoczni Gdańskiej', 'Stocznia im. Lenina staje. Strajkujący spisują 21 postulatów – '
                   'z wolnymi związkami zawodowymi na czele. Strajki rozlewają się po całym Wybrzeżu.', 2)

    def _h_strajk_solidarnosciowy(self):
        if self.miasto == 'Gdańsk' or not self.zatrudniony:
            return
        i = self._pytaj('Strajk solidarnościowy', f'W Twoim zakładzie ({self.zaklad}) koledzy zakładają komitet '
                        'strajkowy na wzór Wybrzeża. Zbierają podpisy pod poparciem dla stoczniowców.',
                        ['Podpisuję i strajkuję', 'Nie mieszam się'])
        if i == 0:
            self.opozycja += 8; self.nastroj += 6; self.reputacja -= 3; self.sb += 3
        elif i == 1:
            self.nastroj -= 2

    def _h_porozumienia(self):
        self._news('Porozumienia Sierpniowe!', 'Rząd podpisuje porozumienie ze strajkującymi: wolne związki '
                   'zawodowe, prawo do strajku, transmisje mszy w radiu. Wałęsa podpisuje wielkim długopisem.', 14)

    def _h_solidarnosc(self):
        self._news('NSZZ „Solidarność”', 'Powstaje Niezależny Samorządny Związek Zawodowy „Solidarność”. '
                   'W ciągu kilku miesięcy zapisze się do niego prawie 10 milionów ludzi.', 3, okno=False)
        if self.zatrudniony and not self.solidarnosc:
            i = self._pytaj('„Solidarność” w zakładzie', 'W zakładzie powstaje komisja „Solidarności”. '
                            'Zapisujesz się?', ['Zapisuję się!', 'Jeszcze się zastanowię'])
            if i == 0:
                self._zapisz_solidarnosc()

    def _h_strajk_ostrzegawczy(self):
        if self.solidarnosc:
            self.nastroj += 3
            self.log('Czterogodzinny strajk ostrzegawczy w całym kraju po pobiciu działaczy w Bydgoszczy. '
                     'Stoisz z biało-czerwoną opaską przy maszynie.', 'event')
        else:
            self._news('Strajk ostrzegawczy', 'Cała Polska staje na 4 godziny po wydarzeniach bydgoskich.', 0, okno=False)

    def _h_kartki_mieso(self):
        self._news('Kartki na mięso', 'Od dziś mięso i wędliny tylko na kartki. Przydział: ok. 2,5 kg na '
                   'osobę miesięcznie (górnicy więcej – kartka „G”).', -4)

    def _h_marsze(self):
        self._news('Marsze głodowe', 'W Łodzi tysiące kobiet z dziećmi przechodzą ulicami w marszu głodowym. '
                   'Półki puste, kolejki całodobowe.', -3, okno=False)

    def _h_stan_wojenny(self):
        self.nastroj -= 15
        tekst = ('O 6 rano zamiast „Teleranka” na ekranie gen. Wojciech Jaruzelski ogłasza wprowadzenie stanu '
                 'wojennego. Na ulicach czołgi i koksowniki, telefony głuche, granice zamknięte, godzina '
                 'policyjna od 22:00. W nocy internowano tysiące działaczy „Solidarności”.')
        self.log('★ Stan wojenny: ' + tekst, 'event')
        if self.nieobecny:
            return
        self.ui.info('13 grudnia 1981 – STAN WOJENNY', tekst)
        p = 0.0
        if self.solidarnosc:
            p = min(0.85, max(0.0, (self.opozycja - 15) / 50))
        elif self.opozycja > 25:
            p = min(0.6, (self.opozycja - 25) / 60)
        if random.random() < p:
            dni = min(D(1982, 12, 23) - self.dzien, random.randint(90, 330))
            self.ui.info('Internowanie', 'O świcie łomot do drzwi: „Milicja, otwierać!”. Dostajesz decyzję '
                         'o internowaniu. Trafiasz do ośrodka odosobnienia – barak, drut kolczasty, cenzurowane listy.')
            self.sb += 20
            self.przewin(dni, 'internowanie')
            if random.random() < 0.4:
                self.zatrudniony, self.bezrobotny_od = False, self.dzien
                self.log('Po zwolnieniu z internowania okazuje się, że w zakładzie już na Ciebie nie czekają.', 'zly')
            self.log('Wracasz z internowania. Rodzina płacze na Twój widok.', 'event')

    def _h_strajk_wujek(self):
        if self.miasto != 'Katowice' or not self.zatrudniony:
            return
        i = self._pytaj('Strajk w kopalni', 'Po aresztowaniu przewodniczącego komisji zakładowej górnicy z „Wujka” '
                        'ogłaszają strajk. Zostajesz w kopalni?', ['Zostaję z chłopakami', 'Wracam do domu'])
        self.strajk_wujek = i == 0
        if i == 0:
            self.opozycja += 10

    def _h_wujek(self):
        if self.miasto == 'Katowice' and self.strajk_wujek:
            self.strajk_wujek = False
            txt = ('Do kopalni wkraczają czołgi i ZOMO, pluton specjalny otwiera ogień. Ginie dziewięciu górników.')
            if random.random() < 0.35:
                self.zdrowie -= 35
                txt += ' Ty zostajesz ranny – kilka tygodni spędzasz w szpitalu.'
                self.ui.info('Pacyfikacja kopalni „Wujek”', txt)
                self.przewin(21, 'szpital')
            else:
                self.ui.info('Pacyfikacja kopalni „Wujek”', txt + ' Ty cudem wychodzisz bez szwanku.')
            self.nastroj -= 25; self.sb += 25; self.opozycja += 15
            if random.random() < 0.5:
                self.zatrudniony, self.bezrobotny_od = False, self.dzien
                self.log('Dyrekcja zwalnia „prowodyrów” – jesteś na liście.', 'zly')
            return
        self._news('Pacyfikacja kopalni „Wujek”', 'Podczas pacyfikacji strajku w kopalni „Wujek” w Katowicach '
                   'od kul ginie dziewięciu górników.', -8)

    def _h_podwyzki82(self):
        self._news('Wielka podwyżka cen', 'Ceny żywności rosną średnio o ponad 200%, opału i energii o 170%. '
                   'Pensje dostają „rekompensatę”, ale nie nadążają.', -8)

    def _h_demonstracja(self):
        d = self.data
        nazwa = '3 Maja' if d.month == 5 else 'rocznicy Porozumień Sierpniowych'
        if self.opozycja < 10:
            self._news('Demonstracje', f'W wielu miastach demonstracje w dniu {nazwa}. ZOMO używa armatek wodnych '
                       'i gazu łzawiącego.', -1, okno=False)
            return
        i = self._pytaj('Demonstracja', f'Podziemie wzywa do demonstracji w dniu {nazwa}. Ludzie zbierają się '
                        'po mszy, ktoś rozwija transparent „Solidarność walczy”.',
                        ['Idę na demonstrację', 'Zostaję w domu'])
        if i != 0:
            return
        self.opozycja += 10; self.nastroj += 4; self.sb += 15
        self.godzina = min(KONIEC_DNIA, self.godzina + 4)
        r = random.random()
        if r < 0.3:
            self.zdrowie -= 15
            self.log('ZOMO szarżuje – dostajesz pałką, gaz łzawiący pali oczy. Uciekasz bramami.', 'zly')
        elif r < 0.5:
            kara = self.zaokr(5000 * self.idx_cen)
            self.gotowka_zmien(-min(self.gotowka, kara))
            self.log(f'Zatrzymanie! 48 godzin w areszcie, potem kolegium ds. wykroczeń: grzywna {zl(kara)}.', 'zly')
            self.przewin(2, 'wiezienie')
        else:
            self.log('Skandujecie „Solidarność!” zanim nadjadą suki ZOMO. Udaje się uciec.', 'dobry')

    def _h_mundial(self):
        self._news('Brąz na Mundialu!', 'Polska pokonuje Francję 3:2 i zdobywa trzecie miejsce na mistrzostwach '
                   'świata w Hiszpanii. Boniek, Lato, Smolarek – bohaterowie narodu!', 10)

    def _h_delegalizacja(self):
        self.solidarnosc = False
        self._news('Delegalizacja „Solidarności”', 'Sejm uchwala nową ustawę o związkach zawodowych – „Solidarność” '
                   'przestaje legalnie istnieć. Działa dalej w podziemiu.', -5)

    def _h_zawieszenie(self):
        self._news('Zawieszenie stanu wojennego', 'Od jutra stan wojenny zostaje zawieszony. Większość internowanych '
                   'wypuszczono przed świętami.', 3, okno=False)

    def _h_pielgrzymka83(self):
        self._news('Druga pielgrzymka Jana Pawła II', 'Papież znów w Polsce – na mszach tłumy z transparentami '
                   '„Solidarności”. Spotyka się też z Lechem Wałęsą.', 8, okno=False)

    def _h_zniesienie(self):
        self._news('Zniesienie stanu wojennego', 'Stan wojenny zostaje formalnie zniesiony, ogłoszono amnestię. '
                   'Paszporty znów można składać.', 3)

    def _h_nobel(self):
        self._news('Pokojowy Nobel dla Wałęsy', 'Lech Wałęsa otrzymuje Pokojową Nagrodę Nobla. Do Oslo pojedzie '
                   'po nią żona Danuta.', 6, okno=False)

    def _h_porwanie(self):
        self._news('Porwanie księdza Popiełuszki', 'Funkcjonariusze SB uprowadzili ks. Jerzego Popiełuszkę, '
                   'kapelana robotników, który odprawiał Msze za Ojczyznę. Cała Polska modli się o jego powrót.', -4)

    def _h_popieluszko(self):
        self.opozycja += 3
        self._news('Śmierć księdza Jerzego', 'Ciało ks. Popiełuszki wyłowiono z zalewu na Wiśle pod Włocławkiem. '
                   'Na pogrzeb przyjdą setki tysięcy ludzi.', -10)

    def _h_czarnobyl(self):
        i = self._pytaj('Chmura z Czarnobyla', 'Wczoraj radio przyznało, że w elektrowni atomowej w Czarnobylu była '
                        'awaria. Nad Polską przechodzi radioaktywna chmura. W przychodniach i szkołach rozdają '
                        'płyn Lugola – głównie dzieciom.',
                        ['Idę do przychodni wypić Lugola (1 h)', 'Nie wierzę w te bajki – zostaję w domu'])
        self.nastroj -= 4
        if i == 0 and self.ma_czas(1):
            self.uplyw(1)
            self.zdrowie += 2
            self.log('Paskudny w smaku, ale spokojniej się śpi.', 'info')

    def _h_amnestia(self):
        self._news('Amnestia', 'Na mocy amnestii wychodzą na wolność wszyscy więźniowie polityczni.', 4, okno=False)

    def _h_pielgrzymka87(self):
        self._news('Trzecia pielgrzymka', 'Jan Paweł II w Gdańsku mówi do robotników o „Solidarności”. '
                   'Władza zgrzyta zębami.', 7, okno=False)

    def _h_referendum(self):
        i = self._pytaj('Referendum', 'Władza pyta w referendum o poparcie dla „radykalnego uzdrowienia gospodarki” '
                        '(czytaj: podwyżek) i „demokratyzacji”. Podziemie wzywa do bojkotu.',
                        ['Głosuję „tak”', 'Głosuję „nie”', 'Bojkotuję'])
        if i == 2:
            self.opozycja += 2
            if self.partia:
                self.reputacja -= 3
        self.log('Wyniki: za mało głosów „tak” wśród uprawnionych – rząd przegrywa referendum.', 'event')

    def _h_podwyzki88(self):
        self._news('Podwyżki 1988', 'Ceny rosną średnio o 40%, żywność jeszcze bardziej. Inflacja rozpędza się.', -6, okno=False)

    def _h_strajki88(self):
        if self.miasto in ('Gdańsk', 'Katowice') and self.zatrudniony:
            i = self._pytaj('Strajki 1988', 'Młodzi robotnicy strajkują – żądają legalizacji „Solidarności”. '
                            'W Twoim zakładzie też stoją.', ['Dołączam', 'Pracuję dalej'])
            if i == 0:
                self.opozycja += 8; self.reputacja -= 5; self.nastroj += 4
        else:
            self._news('Fala strajków', 'Strajki w kopalniach i stoczniach – władza zaczyna rozmawiać z Wałęsą.', 1, okno=False)

    def _h_debata(self):
        self._news('Debata w telewizji', 'Lech Wałęsa w telewizyjnej debacie z szefem OPZZ Alfredem Miodowiczem. '
                   'Wałęsa wypada świetnie – miliony przed telewizorami.', 5, okno=False)

    def _h_okragly(self):
        self._news('Okrągły Stół', 'W Pałacu Namiestnikowskim zasiadają do rozmów władza i opozycja.', 4)

    def _h_porozumienie89(self):
        self._news('Porozumienia Okrągłego Stołu', 'Legalizacja „Solidarności”, częściowo wolne wybory do Sejmu '
                   'i całkowicie wolne do nowego Senatu.', 5, okno=False)

    def _h_wyborcza(self):
        self._news('„Gazeta Wyborcza”', 'Wychodzi pierwszy numer „Gazety Wyborczej” – pierwszego legalnego dziennika '
                   'opozycji.', 2, okno=False)

    def _h_wybory(self):
        i = self._pytaj('Wybory 4 czerwca 1989', 'Pierwsze częściowo wolne wybory. Na plakatach kandydaci '
                        '„Solidarności” zdjęci z Lechem Wałęsą, na mieście plakat z szeryfem „W samo południe”. '
                        'Idziesz głosować?',
                        ['Głosuję na kandydatów Komitetu Obywatelskiego', 'Głosuję na kandydatów koalicji rządowej',
                         'Nie idę głosować'])
        if i == 0:
            self.nastroj += 4
        self.log('Wynik: Komitet Obywatelski „Solidarność” zdobywa (po drugiej turze) wszystkie 161 mandatów, '
                 'o które mógł walczyć w Sejmie, i 99 na 100 miejsc w Senacie.', 'event')
        self.nastroj += 6

    def _h_urynkowienie(self):
        self._news('Urynkowienie cen żywności', 'Wczoraj zniesiono ostatnie kartki na mięso, dziś ceny żywności '
                   'zostają uwolnione. Mięso drożeje kilkakrotnie, ale półki zaczynają się zapełniać.', -5)

    def _h_mazowiecki(self):
        self._news('Pierwszy niekomunistyczny premier', 'Sejm wybiera Tadeusza Mazowieckiego na premiera – '
                   'pierwszego niekomunistycznego szefa rządu w bloku wschodnim.', 8)

    def _h_rzeczpospolita(self):
        self._news('Rzeczpospolita Polska', 'Sejm zmienia konstytucję: znika „kierownicza rola partii”, '
                   'a państwo znów nazywa się Rzeczpospolita Polska. Przygotuj się na plan Balcerowicza…', 6)

    # ======================================================== KALENDARZ ROCZNY
    def _kalendarz(self):
        d = self.data
        md = (d.month, d.day)
        e = wielkanoc(d.year)
        if md == (3, 8):
            if self.plec == 'K':
                self.nastroj += 3
                self.log('Dzień Kobiet: w zakładzie dostajesz goździka i parę rajstop. Kierownik całuje w rękę.', 'dobry')
            else:
                self.log('Dzień Kobiet: z kolegami kupujecie koleżankom goździki i rajstopy.', 'info')
        elif md == (5, 1) and d.year < 1989 and self.zatrudniony:
            if self.stan_wojenny and d.year == 1982:
                self.log('1 Maja w stanie wojennym – oficjalny pochód skromny, podziemie organizuje kontrmanifestacje.', 'info')
                return
            i = self.ui.wybor('Święto Pracy – pochód pierwszomajowy', 'Zakład zbiera się pod bramą. Kierownik '
                              'z listą obecności rozdaje transparenty: „Partia z narodem, naród z partią!”. '
                              'Na trybunie honorowej sekretarze machają do tłumu.',
                              ['Idę na pochód z zakładem (3 h)', 'Zostaję w domu'])
            if i == 0:
                self.uplyw(3)
                self.reputacja += 4
                self.nastroj -= 6 if self.opozycja > 20 else 1
                self.log('Maszerujesz z transparentem. Potem kiełbaska z grilla i oranżada od zakładu.', 'info')
            else:
                self.reputacja -= 8 if self.partia else 2
                self.log('Kierownik skrupulatnie odnotował Twoją nieobecność.', 'zly')
        elif md == (7, 22):
            self.log('22 Lipca – Narodowe Święto Odrodzenia Polski. Wolne, wieczorem fajerwerki i akademia w TV.', 'info')
        elif md == (11, 1):
            self.nastroj += 1
            self.log('Wszystkich Świętych – zapalasz znicze na grobach bliskich. Na cmentarzach tłumy.', 'info')
        elif md == (12, 4) and self.gornik and self.zatrudniony:
            pr = self.pensja_teraz() * 0.3
            self.gotowka_zmien(pr)
            self.nastroj += 5
            self.log(f'Barbórka! Premia {zl(pr)}, a wieczorem karczma piwna w mundurach galowych.', 'dobry')
        elif md == (12, 24):
            self._wigilia()
        elif md == (12, 31):
            if self.ui.wybor('Sylwester', 'Jak witasz Nowy Rok?', ['Bal sylwestrowy w zakładowym klubie',
                             'Sylwester przed telewizorem z kabaretem']) == 0:
                k = self.zaokr(1500 * self.idx_cen)
                if self.gotowka >= k:
                    self.gotowka_zmien(-k); self.nastroj += 10; self.zdrowie -= 2
                    self.log(f'Bal za {zl(k)}: orkiestra, sałatka jarzynowa, o północy szampan „Igristoje”.', 'dobry')
                    return
                self.log('Nie stać Cię na bilety – zostaje telewizor.', 'zly')
            self.nastroj += 3
        elif d == e - dt.timedelta(1):
            if self.ile('jajka') >= 0.5 and (self.ile('kielbasa') > 0 or self.ile('szynka') > 0):
                self.nastroj += 5
                self.log('Wielka Sobota: święconka z jajkami i kiełbasą – jak należy.', 'dobry')
            else:
                self.nastroj += 1
                self.log('Wielka Sobota: w koszyczku do święcenia tylko chleb i sól. Brakuje kiełbasy.', 'info')
        if self.partia and d.day == 15 and self.dzis_praca:
            i = self.ui.wybor('Zebranie POP', 'Dziś zebranie Podstawowej Organizacji Partyjnej. Referat o '
                              '„umacnianiu przewodniej roli partii”. Obecność obowiązkowa.',
                              ['Idę (2 h)', 'Wymiguję się'])
            if i == 0:
                self.uplyw(2); self.reputacja += 2; self.znajomosci += 1
            else:
                self.reputacja -= 4

    def _wigilia(self):
        pkt = 0
        opis = []
        if self.ile('karp') >= 1:
            self.zabierz('karp'); pkt += 1; opis.append('karp (wczoraj jeszcze pływał w wannie)')
        if self.ile('choinka') >= 1:
            self.zabierz('choinka'); pkt += 1; opis.append('choinka')
        if self.ile('pomarancze') >= 0.5:
            self.zabierz('pomarancze', min(1, self.ile('pomarancze'))); pkt += 1; opis.append('pomarańcze')
        for s in ('p_czekolada', 'ptasie', 'czekolada'):
            if self.ile(s) >= 1:
                self.zabierz(s); pkt += 1; opis.append('słodycze'); break
        if self.mieszkanie == 'rodzice':
            pkt += 1
        self.nastroj += -8 + pkt * 6
        if pkt >= 3:
            self.log('Wigilia jak z obrazka: ' + ', '.join(opis) + '. Opłatek, kolędy, pasterka.', 'dobry')
        else:
            self.log('Skromna Wigilia' + (': ' + ', '.join(opis) if opis else ' – bez karpia i pomarańczy') +
                     '. W tym roku nie udało się „zdobyć” wszystkiego.', 'zly' if pkt < 2 else 'info')

    # ======================================================== PLOTKI I ZDARZENIA LOSOWE
    def _plotki(self):
        if random.random() < 0.15:
            sid = random.choice(['spozywczy', 'miesny', 'monopolowy', 'rybny'])
            self.dostawa[sid] = True
            txt = {'spozywczy': 'w spożywczym ma być dostawa – podobno masło i kawa',
                   'miesny': 'w mięsnym dziś „rzucą” mięso – ludzie już stoją',
                   'monopolowy': 'do monopolowego przywieźli wódkę',
                   'rybny': 'do rybnego przyszła dostawa'}[sid]
            self.log(f'Sąsiadka z klatki szepcze: {txt}!', 'plotka')
        if random.random() < 0.07:
            self.rzucili_papier = True
            self.log('„Rzucili papier toaletowy!” – po osiedlu chodzą ludzie z rolkami nawleczonymi na sznurek.', 'plotka')
        if random.random() < 0.08:
            tid = random.choice([t for t in SKLEPY['dt']['towary'] if self.towar_w_epoce(t)])
            self.dt_rzucili = tid
            self.log(f'Na mieście mówią, że dziś w Domu Towarowym będzie: {TOWARY[tid]["n"]}!', 'plotka')
        if 'zima' in self.flagi and self.dzien <= D(1979, 1, 25):
            self.nastroj -= 1; self.zdrowie -= 0.5
            if random.random() < 0.4:
                self.log('Mróz trzaska, kaloryfery ledwo letnie, wieczorem wyłączenie prądu – świeczki na stół.', 'zly')

    def _losowe(self):
        if random.random() > 0.13:
            return
        d = self.data
        kand = [('dowcip', 3), ('imieniny', 2), ('fucha', 1.5), ('grypa', 1.2 if d.month in (1, 2, 3, 11, 12) else 0.5),
                ('kieszonkowiec', 0.7 if self.gotowka > 300 else 0), ('paczka', 0.6), ('awaria', 1.0),
                ('legitymowanie', 0.6), ('kolega', 1.0)]
        if self.sb >= 35 and not self.tw:
            kand.append(('sb', 3))
        if self.opozycja >= 8:
            kand.append(('bibula', 1.2))
        if self.samochod:
            kand.append(('awaria_auta', 0.8))
        if self.dzieci and D(1981, 1, 1) <= self.dzien <= D(1989, 8, 1):
            kand.append(('mleko_dla_dziecka', 0.6))
        if not self.partner and not self.malzonek:
            kand.append(('poznanie', 0.5))
        if self.zatrudniony and self.reputacja >= 85 and self._cd('awans'):
            kand.append(('awans', 0.8))
        if self.zatrudniony and d.weekday() == 5:
            kand.append(('czyn', 1.0))
        if self.ile('bimber') > 0 or self.ile('aparatura') > 0:
            kand.append(('donos', 0.4))
        tot = sum(w for _, w in kand)
        r = random.uniform(0, tot)
        for nazwa, w in kand:
            r -= w
            if r <= 0:
                getattr(self, '_z_' + nazwa)()
                return

    def _z_dowcip(self):
        self.nastroj += 2
        self.log('Kolega opowiada dowcip: ' + random.choice(DOWCIPY), 'dowcip')

    def _z_imieniny(self):
        kto = random.choice(['sąsiada z trzeciego piętra', 'kolegi z wydziału', 'szwagra', 'kierowniczki z mięsnego'])
        i = self.ui.wybor('Imieniny', f'Zaproszenie na imieniny {kto}. Stół zastawiony: śledzik, sałatka jarzynowa, '
                          'galareta, a na środku – flaszka.',
                          ['Idę z prezentem (flaszka albo kawa z mojej szafki)', 'Idę z kwiatkiem', 'Wymawiam się'])
        if i == 2 or not self.ma_czas(2):
            return
        self.uplyw(min(3, KONIEC_DNIA - self.godzina))
        self.nastroj += 5; self.zdrowie -= 1
        dar = next((g for g in PREZENTY if self.ile(g) >= 1), None) if i == 0 else None
        if dar:
            self.zabierz(dar)
            self.znajomosci += TOWARY[dar].get('prezent', 4) + 2
            self.log(f'Wręczasz {TOWARY[dar]["n"]}. Gospodarz wzruszony – „jakby co, to dzwoń”.', 'dobry')
        else:
            self.znajomosci += 2
            self.log('Wesoło było – śpiewy do północy.', 'info')

    def _z_fucha(self):
        k = self.zaokr(random.uniform(200, 600) * self.idx_plac)
        i = self.ui.wybor('Fucha', f'Znajomy potrzebuje kogoś „złotej rączki” – położyć kafelki / naprawić pralkę. '
                          f'Płaci {zl(k)} do ręki, bez kwitów.', ['Biorę (3 h)', 'Nie mam czasu'])
        if i == 0:
            if not self.ma_czas(3):
                self.log('Dziś już nie dasz rady.', 'zly'); return
            self.uplyw(3); self.gotowka_zmien(k); self.znajomosci += 2; self.zdrowie -= 1
            self.log(f'Fucha zrobiona – {zl(k)} w kieszeni.', 'dobry')

    def _z_grypa(self):
        self.zdrowie -= 15; self.nastroj -= 5
        self.log('Łapie Cię grypa – gorączka, łamanie w kościach. Przydałyby się Polopiryna i lekarz.', 'zly')

    def _z_kieszonkowiec(self):
        strata = round(self.gotowka * random.uniform(0.1, 0.3), 2)
        self.gotowka_zmien(-strata)
        self.nastroj -= 6
        self.log(f'W zatłoczonym autobusie „Jelcz” ktoś wyciąga Ci portfel. Tracisz {zl(strata)}.', 'zly')

    def _z_paczka(self):
        r = random.random()
        if r < 0.4:
            x = random.choice([20, 30, 50, 100])
            self.dolary += x
            self.log(f'List od cioci z Chicago – w środku {usd(x)} „na zdrowie”!', 'dobry')
        else:
            self.dodaj('p_kawa', 1); self.dodaj('p_czekolada', 2)
            if random.random() < 0.5:
                self.dodaj('marlboro', 2)
            self.log('Paczka z RFN: kawa Jacobs, czekolady, a w środku pachnie „Zachodem”.', 'dobry')
        self.nastroj += 6

    def _z_awaria(self):
        self.nastroj -= 2
        self.log(random.choice(['Wyłączenie prądu – „stopnie zasilania”. Wieczór przy świeczkach.',
                                'Nie ma ciepłej wody w całym bloku. Kąpiel w misce.',
                                'Winda znowu stoi – na drzwiach kartka „Awaria”.',
                                'Pękła rura w piwnicy, administracja „przyjdzie w przyszłym tygodniu”.']), 'zly')

    def _z_legitymowanie(self):
        if self.ile('bibula') >= 1 and random.random() < 0.5:
            self.zabierz('bibula', self.ile('bibula'))
            self.sb += 12; self.nastroj -= 6
            kara = self.zaokr(3000 * self.idx_cen)
            self.gotowka_zmien(-min(self.gotowka, kara))
            self.log(f'Patrol MO legitymuje Cię na ulicy, w torbie znajdują bibułę! Konfiskata, notatka do SB '
                     f'i kolegium – grzywna {zl(kara)}.', 'zly')
        else:
            self.log('Patrol MO: „Obywatel(ka) dowód osobisty poproszę”. Spisują i puszczają.', 'info')

    def _z_kolega(self):
        self.znajomosci += 4; self.nastroj += 2
        self.log('Wpadasz na kolegę z wojska – teraz jest zaopatrzeniowcem w PSS. „Jakby co, załatwię!”', 'dobry')

    def _z_sb(self):
        i = self.ui.wybor('Wezwanie na rozmowę', 'Dostajesz wezwanie na komendę „w celu złożenia wyjaśnień”. '
                          'Esbek częstuje papierosem: „Wiemy o wszystkim. Ale możemy się dogadać – będzie paszport, '
                          'mieszkanie szybciej… wystarczy raz w miesiącu porozmawiać.”',
                          ['Podpisuję zobowiązanie (zostaję TW)', 'Odmawiam i niczego nie podpisuję',
                           'Udaję głupka i nic nie wiem'])
        self.uplyw(min(2, KONIEC_DNIA - self.godzina))
        if i == 0:
            self.tw = True; self.sb = 0; self.nastroj -= 20
            self._przyspiesz_mieszkanie(365)
            self.log('Podpisujesz. Dostajesz pseudonim. Nikomu o tym nie mówisz…', 'zly')
        elif i == 1:
            self.nastroj -= 5; self.sb += 5; self.opozycja += 2
            self.log('Wychodzisz z drżącymi rękami, ale z czystym sumieniem.', 'info')
        else:
            self.sb -= 10; self.nastroj -= 3
            self.log('Po trzech godzinach esbek macha ręką: „Idź pan/pani do domu”.', 'info')

    def _z_bibula(self):
        n = random.randint(1, 3)
        self.dodaj('bibula', n)
        self.log(f'Znajomy z pracy dyskretnie wsuwa Ci do torby {n} egz. bibuły – „przeczytaj i podaj dalej”.', 'info')

    def _z_awaria_auta(self):
        k = self.zaokr(1500 * self.idx_cen)
        i = self.ui.wybor(f'{self.samochod} się zepsuł', 'Auto nie odpala. Mechanik z warsztatu „Pod Lipą” mówi, '
                          'że części nie ma, „chyba że…”.', [f'Płacę za naprawę i części ({zl(k)})',
                          'Daję mechanikowi flaszkę', 'Grzebię sam pod blokiem (3 h)'])
        if i == 0 and self.gotowka >= k:
            self.gotowka_zmien(-k); self.log('Naprawione.', 'info')
        elif i == 1 and any(self.ile(a) >= 1 for a in ('wodka', 'wyborowa', 'bimber', 'p_whisky')):
            a = next(a for a in ('bimber', 'wodka', 'wyborowa', 'p_whisky') if self.ile(a) >= 1)
            self.zabierz(a); self.log('Flaszka zrobiła swoje – część „się znalazła”.', 'dobry')
        else:
            self.uplyw(min(3, KONIEC_DNIA - self.godzina)); self.nastroj -= 4
            self.log('Godziny z kluczem pod blokiem, sąsiedzi doradzają z balkonów. Jakoś zapaliło.', 'info')

    def _z_mleko_dla_dziecka(self):
        self.nastroj -= 4
        self.log('W aptekach nie ma mleka w proszku dla dziecka. Ratuje Cię paczka z darów kościelnych.', 'zly')

    def _z_poznanie(self):
        plec_p = 'K' if self.plec == 'M' else 'M'
        self.partner = random.choice(IMIONA[plec_p])
        self.relacja = 25
        gdzie = random.choice(['w kolejce po mięso', 'na przystanku tramwajowym', 'w bibliotece osiedlowej',
                               'na imieninach u znajomych'])
        self.log(f'Poznajesz {gdzie} – {self.partner}. Rozmowa klei się od pierwszej chwili.', 'dobry')
        self.nastroj += 6

    def _z_awans(self):
        self._ustaw_cd('awans', 400)
        self.pensja_baza *= 1.12
        self.stanowisko = 'brygadzista – ' + self.stanowisko if 'brygadzista' not in self.stanowisko else 'mistrz zmiany'
        self.nastroj += 10
        self.log(f'Awans! Zostajesz: {self.stanowisko}. Pensja w górę o 12%.', 'dobry')

    def _z_czyn(self):
        i = self.ui.wybor('Czyn społeczny', 'Zakład organizuje sobotni czyn społeczny: sadzenie drzewek przy '
                          'nowym osiedlu i sprzątanie terenu. Dobrowolnie-obowiązkowo.',
                          ['Idę (4 h)', 'Nie idę'])
        if i == 0 and self.ma_czas(4):
            self.uplyw(4); self.reputacja += 3; self.nastroj -= 2
            self.log('Kopiesz doły pod drzewka. Potem grochówka z kotła i zdjęcie do gazetki ściennej.', 'info')
        else:
            self.reputacja -= 1

    def _z_donos(self):
        self.log('Sąsiadka spod szóstki „interesuje się”, co tak pachnie z Twojej piwnicy…', 'zly')
        self.sb += 2

    # ---------------------------------------------------------------- wczasy
    def _wyjazd_na_wczasy(self):
        gdzie = random.choice(WCZASY)
        k = self.zaokr(1200 * self.idx_cen)
        i = self.ui.wybor('Skierowanie na wczasy', f'Zaczyna się Twój turnus wczasów pracowniczych: {gdzie}, 14 dni. '
                          f'Dopłata z funduszu socjalnego, Ty płacisz {zl(k)}. Potrzebne 12 dni urlopu.',
                          ['Jadę!', 'Rezygnuję'])
        if i != 0:
            return
        if self.urlop < 12 or self.gotowka < k:
            self.log('Brakuje urlopu albo pieniędzy – skierowanie przepada.', 'zly')
            return
        self.urlop -= 12
        self.gotowka_zmien(-k)
        self.log(f'Wyjazd na wczasy: {gdzie}. Parawany, gimnastyka poranna, wieczorek zapoznawczy, '
                 f'zupa mleczna na śniadanie.', 'event')
        self.przewin(14, 'wczasy')
        self.log('Wracasz z wczasów opalony(a) i wypoczęty(a).', 'dobry')

    # ======================================================== AKCJE GRACZA
    def _w_czas(self, h):
        return '' if self.ma_czas(h) else 'za późno na to dziś'

    def _w_godz(self, o, z):
        if self.godzina < o:
            return f'od {o}:00'
        if self.godzina > z - 0.25:
            return f'czynne do {z}:00'
        return ''

    def _w_urzad(self, o=8, z=15, sobota=False):
        d = self.data
        if swieto(d) or d.weekday() == 6 or (d.weekday() == 5 and not sobota):
            return 'dziś nieczynne'
        if self.godzina < o:
            return f'otwierają o {o}:00'
        if self.godzina > z - 0.5:
            return f'czynne {o}–{z}' + (' (weź urlop!)' if self.dzis_praca else '')
        return ''

    @staticmethod
    def _pierw(*p):
        return next((x for x in p if x), '')

    def akcje(self):
        L = []
        P = self._pierw
        d = self.data
        wd = d.weekday()
        wolne = not dzien_roboczy(d)

        def A(zak, nazwa, czas, fn, powod=''):
            L.append(dict(zak=zak, nazwa=nazwa, czas=czas, fn=fn, ok=not powod, powod=powod))

        # ---------------- ZAKUPY
        for sid in ['spozywczy', 'miesny', 'rybny', 'monopolowy', 'kiosk', 'apteka', 'bazar', 'pewex', 'dt']:
            ok, pw = self.sklep_otwarty(sid)
            lo, hi = SKLEPY[sid]['kol']
            mn = 1.0 if sid in ('pewex', 'bazar') else self.mn_kolejki()
            czas = f'kolejka {h_txt(lo * mn)}–{h_txt(hi * mn)} h' if hi * mn >= 0.5 else 'bez kolejki'
            A('Zakupy', SKLEPY[sid]['n'], czas, lambda s=sid: self.idz_do_sklepu(s), '' if ok else pw)
        A('Zakupy', 'Obiad w barze mlecznym', '1 h', self.a_bar,
          P('' if wd < 6 and not swieto(d) else 'dziś zamknięte', self._w_godz(7, 18), self._w_czas(1)))
        A('Zakupy', 'Restauracja kat. II – schabowy z kapustą', '2 h', self.a_restauracja,
          P(self._w_godz(12, 22), self._w_czas(2)))
        A('Zakupy', 'Wynajmij emeryta do stania w kolejce', f'{zl(60 * self.idx_cen)}', self.a_stacz,
          'już wynajęty' if self.stacz else '')
        A('Zakupy', 'Apel listy społecznej (komitet kolejkowy)', '0,5 h', self.a_apel,
          P('' if self.listy else 'nie jesteś na żadnej liście', 'już dziś byłeś' if self.apel_dzis else '',
            '' if 19 <= self.godzina <= 21 else 'apel wieczorem 19–21'))
        A('Zakupy', 'Wyprawa na wieś po mięso od gospodarza', '3 h autem / 5 h PKS', self.a_wies,
          P('' if wolne else 'tylko w dzień wolny', '' if self.godzina <= 12 else 'trzeba wyjechać rano',
            self._w_czas(3 if self.samochod else 5)))

        # ---------------- URZĘDY
        A('Urzędy', 'Przychodnia rejonowa – wizyta u lekarza', '1–3 h', self.a_lekarz,
          P(self._w_urzad(8, 18, sobota=True) if wd != 5 else self._w_urzad(8, 13, sobota=True), self._w_czas(1)))
        A('Urzędy', 'PKO – wpłata na książeczkę oszczędnościową', '0,5 h', self.a_pko_wplata, self._w_urzad(8, 18))
        A('Urzędy', 'PKO – wypłata z książeczki', '0,5 h', self.a_pko_wyplata, self._w_urzad(8, 18))
        A('Urzędy', 'PKO – książeczka mieszkaniowa' + (' (wpłać wkład)' if self.ksiazeczka else ' (załóż)'), '0,5 h',
          self.a_ksiazeczka, P('' if self.mieszkanie == 'rodzice' else 'masz już mieszkanie', self._w_urzad(8, 18)))
        A('Urzędy', 'Spółdzielnia mieszkaniowa – „koperta” dla prezesa', '1 h', self.a_koperta,
          P('' if self.mieszk_termin else 'najpierw musisz być w kolejce', self._w_urzad(8, 15)))
        A('Urzędy', 'Wkład dewizowy na mieszkanie ($ 2 500)', '0,5 h', self.a_wklad_dewizowy,
          P('' if self.ksiazeczka and self.mieszkanie == 'rodzice' else 'potrzebna książeczka mieszkaniowa',
            '' if self.dolary >= 2500 else 'brak $ 2 500', self._w_urzad(8, 15)))
        A('Urzędy', 'Biuro Paszportowe KW MO – wniosek o paszport', '1,5 h', self.a_paszport,
          P('wniosek w toku' if self.paszport_wniosek else '', 'paszport już czeka' if self.paszport else '',
            self._w_urzad(8, 15)))
        A('Urzędy', 'Polmozbyt – przedpłata na samochód', '1 h', self.a_przedplata,
          P('masz już przedpłatę' if self.przedplata else '', self._w_urzad(8, 16)))
        A('Urzędy', 'Polmozbyt – kup samochód na talon', '1 h', self.a_talon,
          P('' if self.talon_do else 'nie masz talonu', 'masz już auto' if self.samochod else '', self._w_urzad(8, 16)))
        A('Urzędy', 'Pewex – samochód za dolary', '1 h', self.a_auto_pewex,
          P('masz już auto' if self.samochod else '', self._w_urzad(10, 18, sobota=True)))
        A('Urzędy', 'Giełda samochodowa (używane – drożej niż nowe!)', '3 h', self.a_gielda,
          P('masz już auto' if self.samochod else '', '' if wd == 6 else 'tylko w niedzielę',
            self._w_godz(8, 14), self._w_czas(3)))
        A('Urzędy', 'Urząd Telekomunikacji – wniosek o telefon', '1 h', self.a_telefon,
          P('już masz' if self.telefon else '', 'wniosek złożony' if self.telefon_termin else '', self._w_urzad(8, 15)))
        A('Urzędy', 'Biuro pośrednictwa pracy', '2 h', self.a_posrednictwo,
          P('' if not self.zatrudniony else 'masz pracę', self._w_urzad(8, 15)))
        A('Urzędy', 'Kolektura Totalizatora – kupon Dużego Lotka', f'{zl(20 * self.idx_cen)}', self.a_lotek,
          P('' if wd < 6 else 'w niedzielę zamknięte', self._w_godz(8, 19)))

        # ---------------- PRACA
        rano = self.dzis_praca and self.godzina <= 15.0
        if not self.zatrudniony:
            A('Praca', 'Jesteś bez pracy – idź do biura pośrednictwa (Urzędy)', '', lambda: None, 'bezrobotny')
        else:
            A('Praca', 'Weź dziś dzień urlopu', f'zostało {self.urlop} dni', self.a_urlop,
              P('' if rano else 'tylko rano w dzień pracy', '' if self.urlop > 0 else 'brak urlopu'))
            A('Praca', 'Nie idź dziś do pracy (nieobecność nieusprawiedliwiona)', 'ryzykowne', self.a_wagary,
              '' if rano else 'tylko rano w dzień pracy')
            A('Praca', 'Nadgodziny po szychcie', '3 h', self.a_nadgodziny,
              P('' if self.dzis_praca else 'tylko w dzień pracy', '' if self.godzina <= 15.5 else 'tylko zaraz po zmianie',
                'już dziś' if 'nadg' in self.akcje_dzis else ''))
            A('Praca', 'Fucha na zakładowej maszynie', '3 h', self.a_fucha_zaklad,
              P('' if self.dzis_praca else 'tylko w dzień pracy', '' if self.godzina <= 16 else 'za późno',
                'już dziś' if 'fucha' in self.akcje_dzis else ''))
            A('Praca', 'Wynieś coś z zakładu („czyje? – państwowe!”)', 'ryzyko', self.a_wynies,
              P('' if self.dzis_praca else 'tylko w dzień pracy', 'już dziś' if 'wynies' in self.akcje_dzis else ''))
            A('Praca', 'Rozmowa z kierownikiem o podwyżce', '0,5 h', self.a_podwyzka,
              P('' if self.dzis_praca else 'tylko w dzień pracy', '' if self._cd('podwyzka') else 'za wcześnie – kierownik pamięta'))
            A('Praca', 'Rada Zakładowa – wnioski socjalne', '1 h', self.a_rada,
              P('' if self.dzis_praca else 'tylko w dzień pracy', self._w_czas(1)))
            if self.partia:
                A('Praca', 'Oddaj legitymację PZPR', '1 h', self.a_wystap, '' if self.dzis_praca else 'tylko w dzień pracy')
            else:
                A('Praca', 'Zapisz się do PZPR', '1 h', self.a_partia, '' if self.dzis_praca else 'tylko w dzień pracy')
            okno_s = D(1980, 9, 17) <= self.dzien < D(1981, 12, 13) or self.dzien >= D(1989, 4, 17)
            A('Praca', 'Zapisz się do NSZZ „Solidarność”', '1 h', self._zapisz_solidarnosc,
              P('już jesteś' if self.solidarnosc else '', '' if okno_s else 'związek nie działa legalnie'))
            podz = D(1982, 10, 8) <= self.dzien < D(1989, 4, 17)
            A('Praca', 'Składka na podziemną „Solidarność”', '0,5 h', self.a_podziemie,
              P('' if podz else 'tylko w czasach podziemia', '' if self.opozycja >= 10 else 'nie masz kontaktów',
                'już w tym miesiącu' if not self._cd('podziemie') else ''))
        return L + self._akcje2()

    # ------------------------------------------------ zakupy
    def a_bar(self):
        k = self.zaokr(14 * self.idx_cen)
        if self.gotowka < k:
            return self.log('Nie stać Cię nawet na pierogi.', 'zly')
        self.uplyw(1); self.gotowka_zmien(-k); self.zjedzone_dzis += 0.6
        if self.data.weekday() == 0:
            dan = 'pierogi ruskie i kompot (poniedziałek – dzień bezmięsny)'
        else:
            dan = random.choice(['pomidorowa z ryżem i kotlet mielony', 'pyzy z okrasą', 'naleśniki z serem',
                                 'żurek i ziemniaki z kefirem', 'leniwe z bułką tartą'])
        self.nastroj += 2
        self.log(f'Bar mleczny: {dan} za {zl(k)}. Łyżki przykręcone… a nie, tylko przywiązane do stołu.', 'info')

    def a_restauracja(self):
        k = self.zaokr(90 * self.idx_cen)
        if self.gotowka < k:
            return self.log('Szatniarz mierzy Cię wzrokiem – nie stać Cię.', 'zly')
        self.uplyw(2); self.gotowka_zmien(-k); self.zjedzone_dzis += 0.8; self.nastroj += 5
        if self.data.weekday() == 0:
            self.log('Kelner: „Schabowego nie ma, poniedziałek. Jest ryba po grecku.” Zjadasz rybę.', 'info')
        else:
            self.log(f'Schabowy z kapustą i ziemniakami, do tego setka i ogórek. Rachunek: {zl(k)}.', 'dobry')

    def a_stacz(self):
        k = self.zaokr(60 * self.idx_cen)
        if self.gotowka < k:
            return self.log('Nie masz czym zapłacić.', 'zly')
        self.gotowka_zmien(-k); self.stacz = True
        self.log('Pan Zdzisio, emeryt z parteru, za drobną opłatą będzie stał za Ciebie w następnej kolejce.', 'info')

    def a_apel(self):
        self.uplyw(0.5); self.apel_dzis = True
        self.log('Stawiasz się na apelu. Członek komitetu kolejkowego odhacza Twój numer ołówkiem kopiowym.', 'info')

    def a_wies(self):
        h = 3 if self.samochod else 5
        self.uplyw(h)
        kg = random.randint(3, 7)
        _, c = self.cena('mieso', 'bazar')
        c = self.zaokr(c * 0.8)
        if self.dzien >= D(1981, 4, 1) and random.random() < 0.12:
            self.nastroj -= 6
            return self.log('Kontrola drogowa MO: „nielegalny ubój”! Mięso skonfiskowane, ledwie unikasz mandatu.', 'zly')
        if self.gotowka < c * kg:
            kg = int(self.gotowka // c)
        if kg <= 0:
            return self.log('Gospodarz ma świeżynę, ale nie masz pieniędzy.', 'zly')
        self.gotowka_zmien(-c * kg); self.dodaj('mieso', kg); self.nastroj += 4
        self.log(f'U gospodarza na wsi było świniobicie: kupujesz {kg} kg mięsa po {zl(c)}/kg, bez kartek. '
                 f'Wracasz {"autem" if self.samochod else "zatłoczonym PKS-em"} z torbą na kolanach.', 'dobry')

    # ------------------------------------------------ urzędy
    def a_lekarz(self):
        q = random.uniform(1, 3)
        if not self.ma_czas(q):
            return self.log('Rejestratorka: „Numerków na dziś już nie ma”.', 'zly')
        self.uplyw(q); self.stat['kolejki_h'] += q
        if self.zdrowie < 55:
            dni = random.randint(3, 7)
            self.l4_do = self.dzien + dni
            self.zdrowie += 12
            self.log(f'Po {h_txt(q)} h w poczekalni lekarz bada Cię i wypisuje L4 na {dni} dni oraz receptę. '
                     f'„Leżeć, pić herbatę z malinami”.', 'dobry')
            return
        k = self.zaokr(500 * self.idx_cen)
        i = self.ui.wybor('Gabinet lekarski', '„Zdrowy jak ryba, obywatelu” – mówi lekarz, nie podnosząc głowy '
                          'znad kartoteki. Co robisz?',
                          ['Dziękuję i wychodzę', f'Wsuwam kopertę ({zl(k)}) i proszę o L4 na 3 dni'])
        if i == 1:
            if self.gotowka < k:
                return self.log('Nie masz tyle przy sobie.', 'zly')
            self.gotowka_zmien(-k)
            self.l4_do = self.dzien + 3
            self.log('Koperta znika w szufladzie. „No, coś mi się te migdałki nie podobają…” – L4 na 3 dni.', 'info')
        else:
            self.zdrowie += 2

    def a_pko_wplata(self):
        x = self.ui.liczba('PKO', f'Ile wpłacić na książeczkę? (gotówka: {zl(self.gotowka)})', 1, int(self.gotowka))
        if not x:
            return
        self.uplyw(0.5); self.gotowka_zmien(-x); self.pko += x
        self.log(f'Wpłacasz {zl(x)}. Kasjerka wpisuje kwotę do książeczki i przybija pieczątkę.', 'info')

    def a_pko_wyplata(self):
        x = self.ui.liczba('PKO', f'Ile wypłacić? (na książeczce: {zl(self.pko)})', 1, int(self.pko))
        if not x:
            return
        self.uplyw(0.5); self.pko -= x; self.gotowka_zmien(x)
        self.log(f'Wypłacasz {zl(x)} z książeczki PKO.', 'info')

    def a_ksiazeczka(self):
        self.uplyw(0.5)
        if not self.ksiazeczka:
            self.ksiazeczka = True
            self.wklad_wym = self.zaokr(30000 * self.idx_cen)
            self.log(f'Zakładasz książeczkę mieszkaniową PKO. Wymagany wkład: {zl(self.wklad_wym)}. '
                     f'Gdy go zbierzesz, trafisz do kolejki po mieszkanie spółdzielcze.', 'info')
            return
        x = self.ui.liczba('Książeczka mieszkaniowa', f'Wkład: {zl(self.wklad)} z {zl(self.wklad_wym)}. '
                           f'Ile wpłacasz? (gotówka {zl(self.gotowka)})', 1, int(self.gotowka))
        if not x:
            return
        self.gotowka_zmien(-x); self.wklad += x
        self.log(f'Wpłacasz {zl(x)} na wkład mieszkaniowy.', 'info')
        if self.wklad >= self.wklad_wym and not self.mieszk_termin:
            lata = random.uniform(5, 9) - (1.5 if self.malzonek else 0) - self.dzieci - (1 if self.partia else 0)
            self.mieszk_termin = self.dzien + int(max(0.8, lata) * 365)
            self.log(f'Wkład zebrany! Jesteś w kolejce spółdzielni. Przewidywany przydział: około '
                     f'{dt.date.fromordinal(self.mieszk_termin).year} roku.', 'dobry')

    def a_koperta(self):
        k = self.zaokr(20000 * self.idx_cen)
        i = self.ui.wybor('Spółdzielnia mieszkaniowa', f'Prezes spółdzielni „jest bardzo zajęty”. Sekretarka '
                          f'sugeruje, że „sprawę można przyspieszyć”. Koperta: {zl(k)}.', ['Daję kopertę', 'Rezygnuję'])
        if i != 0:
            return
        if self.gotowka < k:
            return self.log('Nie masz tyle gotówki.', 'zly')
        self.uplyw(1); self.gotowka_zmien(-k)
        r = random.random()
        if r < 0.65:
            dni = random.randint(300, 700)
            self._przyspiesz_mieszkanie(dni)
            self.log(f'Prezes chowa kopertę: „Zobaczymy, co się da zrobić”. Twój numer przesuwa się do przodu '
                     f'(o ok. {dni // 30} mies.).', 'dobry')
        elif r < 0.9:
            self.log('Koperta znika, a w kolejce nic się nie zmienia. Reklamacji nie ma gdzie złożyć.', 'zly')
        else:
            self.sb += 8; self.nastroj -= 8
            self.log('Afera łapówkowa w spółdzielni! Prokurator przesłuchuje Cię jako świadka – pieniądze przepadły.', 'zly')

    def a_wklad_dewizowy(self):
        self.uplyw(0.5); self.dolary -= 2500
        nowy = self.dzien + random.randint(180, 400)
        self.mieszk_termin = min(self.mieszk_termin, nowy) if self.mieszk_termin else nowy
        self.log('Wpłacasz wkład dewizowy. Za dolary kolejka nagle staje się bardzo krótka – mieszkanie '
                 f'do ok. {MIESIACE_M[dt.date.fromordinal(self.mieszk_termin).month - 1]} '
                 f'{dt.date.fromordinal(self.mieszk_termin).year}.', 'dobry')

    def a_paszport(self):
        if self.stan_wojenny:
            return self.log('Biuro Paszportowe w stanie wojennym nie przyjmuje wniosków.', 'zly')
        i = self.ui.wybor('Biuro Paszportowe', 'Formularz w trzech egzemplarzach, zdjęcia, opinia z zakładu pracy. '
                          'Dokąd chcesz jechać?',
                          ['Kraje socjalistyczne (Bułgaria, NRD, Węgry) – wkładka paszportowa',
                           'Kraje kapitalistyczne (RFN, Austria, Turcja)', 'Rezygnuję'])
        if i == 2:
            return
        if i == 1 and self.data.year < 1988 and self.ile('zaproszenie') < 1:
            return self.log('Na Zachód potrzebne zaproszenie od kogoś z zagranicy (można „załatwić” na bazarze).', 'zly')
        self.uplyw(1.5)
        typ = 'soc' if i == 0 else 'kap'
        self.paszport_wniosek = {'typ': typ, 'termin': self.dzien + random.randint(14, 45)}
        self.log('Wniosek złożony. „Decyzję otrzyma obywatel pocztą”.', 'info')

    def _wybierz_model(self, tytul, ceny):
        """ceny: lista (model, kwota, waluta)"""
        opcje = [f'{m} – {usd(c) if w == "usd" else zl(c)}' for m, c, w in ceny] + ['Rezygnuję']
        i = self.ui.wybor(tytul, 'Który model?', opcje)
        if i is None or i >= len(ceny):
            return None
        return ceny[i]

    def _modele(self):
        y = self.data.year
        return [m for m, s in SAMOCHODY.items() if s.get('od', 0) <= y <= s.get('do', 9999)]

    def _zaplac_zl(self, k):
        if self.gotowka + self.pko < k:
            return False
        z = min(self.gotowka, k)
        self.gotowka_zmien(-z)
        self.pko -= k - z
        return True

    def a_przedplata(self):
        ceny = [(m, self.zaokr(SAMOCHODY[m]['c'] * self.idx_cen), 'zl') for m in self._modele()]
        w = self._wybierz_model('Polmozbyt – przedpłata', ceny)
        if not w:
            return
        m, c, _ = w
        if not self._zaplac_zl(c):
            return self.log(f'Przedpłata to cała kwota z góry – {zl(c)}. Nie masz tyle (gotówka + PKO).', 'zly')
        self.uplyw(1)
        lo, hi = SAMOCHODY[m]['czek']
        self.przedplata = {'model': m, 'termin': self.dzien + int(random.uniform(lo, hi) * 365)}
        self.log(f'Wpłacasz {zl(c)} przedpłaty na {m}. Odbiór „w miarę możliwości produkcyjnych” – szacunkowo '
                 f'{dt.date.fromordinal(self.przedplata["termin"]).year} r.', 'info')

    def a_talon(self):
        ceny = [(m, self.zaokr(SAMOCHODY[m]['c'] * self.idx_cen), 'zl') for m in self._modele()]
        w = self._wybierz_model('Zakup na talon', ceny)
        if not w:
            return
        m, c, _ = w
        if not self._zaplac_zl(c):
            return self.log('Nie masz tyle pieniędzy.', 'zly')
        self.uplyw(1); self.samochod = m; self.talon_do = 0; self.nastroj += 25
        self.log(f'Z talonem w ręku odbierasz nowiutki samochód: {m}!', 'dobry')

    def a_auto_pewex(self):
        ceny = [(m, SAMOCHODY[m]['usd'], 'usd') for m in self._modele() if SAMOCHODY[m]['usd']]
        w = self._wybierz_model('Pewex – samochody za dewizy', ceny)
        if not w:
            return
        m, c, _ = w
        if self.dolary < c:
            return self.log('Za mało dolarów.', 'zly')
        self.uplyw(1); self.dolary -= c; self.samochod = m; self.nastroj += 25
        self.log(f'Płacisz dolarami i od ręki odjeżdżasz: {m}. Bez kolejki, bez talonu – tak działa „zielona waluta”.', 'dobry')

    def a_gielda(self):
        self.uplyw(3)
        mn = {'Fiat 126p': 1.7, 'Fiat 125p': 1.3, 'Polonez': 1.5, 'Syrena 105': 0.7, 'Trabant 601': 0.8}
        modele = random.sample(self._modele(), min(2, len(self._modele())))
        ceny = [(m, self.zaokr(SAMOCHODY[m]['c'] * self.idx_cen * mn[m] * random.uniform(0.85, 1.15)), 'zl')
                for m in modele]
        w = self._wybierz_model('Giełda samochodowa', ceny)
        if not w:
            return self.log('Chodzisz między autami, kopiesz w opony i wracasz do domu.', 'info')
        m, c, _ = w
        if not self._zaplac_zl(c):
            return self.log('Handlarz w skórzanej kurtce śmieje się – „przyjdź, jak uzbierasz”.', 'zly')
        self.samochod = m; self.nastroj += 18
        self.log(f'Kupujesz używany {m} za {zl(c)} – drożej niż nowy w salonie, ale za to dziś!', 'dobry')

    def a_telefon(self):
        k = self.zaokr(2000 * self.idx_cen)
        if self.gotowka < k:
            return self.log(f'Opłata za wniosek: {zl(k)}. Nie masz tyle.', 'zly')
        self.uplyw(1); self.gotowka_zmien(-k)
        lata = random.uniform(6, 14) - (3 if self.partia else 0) - self.znajomosci / 25
        self.telefon_termin = self.dzien + int(max(1, lata) * 365)
        self.log(f'Wniosek o telefon przyjęty. „Linia będzie, jak rozbudujemy centralę” – czyli może około '
                 f'{dt.date.fromordinal(self.telefon_termin).year} r.', 'info')

    def a_posrednictwo(self):
        self.uplyw(2)
        oferty = random.sample([('Zakład Usług Komunalnych', 'konserwator', 0.85),
                                ('Państwowe Gospodarstwo Rolne', 'mechanik maszyn rolniczych', 0.8),
                                ('Spółdzielnia Pracy „Metalowiec”', 'tokarz', 0.9),
                                ('Miejskie Przedsiębiorstwo Komunikacyjne', 'kierowca autobusu', 0.95),
                                ('Przedsiębiorstwo Budownictwa Mieszkaniowego', 'monter wielkiej płyty', 1.0)], 3)
        bazowa = MIASTA[self.miasto]['pensja'] if not self.gornik else 4500
        i = self.ui.wybor('Biuro pośrednictwa pracy', 'W PRL nie ma bezrobocia – urzędniczka od ręki ma kilka ofert:',
                          [f'{z} – {s} ({zl(bazowa * w * self.idx_plac)})' for z, s, w in oferty])
        z, s, w = oferty[i]
        self.zaklad, self.stanowisko, self.pensja_baza = z, s, bazowa * w
        self.gornik = False
        self.zatrudniony, self.bezrobotny_od, self.reputacja = True, None, 50
        self.log(f'Od jutra pracujesz: {z}, {s}.', 'dobry')

    def a_lotek(self):
        k = self.zaokr(20 * self.idx_cen)
        if self.gotowka < k:
            return self.log('Nie masz drobnych.', 'zly')
        self.gotowka_zmien(-k); self.kupony += 1; self.uplyw(0.2)
        liczby = sorted(random.sample(range(1, 50), 6))
        self.log(f'Skreślasz na kuponie: {", ".join(map(str, liczby))}. Losowanie w niedzielę.', 'info')

    def _akcje2(self):
        L = []
        P = self._pierw
        d = self.data
        wd = d.weekday()
        wolne = not dzien_roboczy(d)

        def A(zak, nazwa, czas, fn, powod=''):
            L.append(dict(zak=zak, nazwa=nazwa, czas=czas, fn=fn, ok=not powod, powod=powod))

        alk = any(self.ile(a) >= (3 if a == 'piwo' else 1) for a in ALKOHOLE)
        tv = self.mieszkanie == 'rodzice' or 'tv_cb' in self.trwale or 'tv_kol' in self.trwale
        # ---------------- DOM
        A('Dom', 'Odpoczynek na wersalce', '2 h', self.a_odpoczynek, self._w_czas(2))
        A('Dom', 'Oglądaj telewizję', '2 h', self.a_tv, P('' if tv else 'nie masz telewizora', self._w_czas(2)))
        A('Dom', 'Posłuchaj Radia Wolna Europa (przez zagłuszarki)', '1 h', self.a_rwe, self._w_czas(1))
        A('Dom', 'Polskie Radio – Trójka / Jedynka', '1 h', self.a_radio, self._w_czas(1))
        A('Dom', 'Poczytaj prasę', '1 h', self.a_prasa, self._w_czas(1))
        A('Dom', 'Przeczytaj bibułę', '1 h', self.a_bibula,
          P('' if self.ile('bibula') >= 1 else 'nie masz bibuły', self._w_czas(1)))
        A('Dom', 'Flaszka z kolegami', '3 h', self.a_flaszka, P('' if alk else 'nie masz alkoholu', self._w_czas(3)))
        A('Dom', 'Pędź bimber w piwnicy', '4 h', self.a_bimber,
          P('' if self.ile('aparatura') >= 1 else 'brak aparatury (bazar)', '' if self.ile('cukier') >= 2 else 'potrzeba 2 kg cukru',
            self._w_czas(4)))
        A('Dom', 'Praca na działce', '3 h', self.a_dzialka,
          P('' if self.dzialka else 'nie masz działki (Rada Zakładowa)', '' if 4 <= d.month <= 10 else 'poza sezonem',
            self._w_czas(3), '' if self.godzina <= 19 else 'robi się ciemno'))
        A('Dom', 'Czas z rodziną', '2 h', self.a_rodzina,
          P('' if self.malzonek or self.dzieci else 'nie masz rodziny na swoim', self._w_czas(2)))
        A('Dom', 'Partyjka tysiąca z sąsiadami', '2 h', self.a_karty, self._w_czas(2))
        if self.palacz:
            A('Dom', 'Rzuć palenie', '', self.a_rzuc)
        else:
            A('Dom', 'Zapal znowu „sporta”', '', self.a_zapal)
        A('Dom', 'Zażyj Polopirynę / witaminy', '', self.a_leki,
          '' if self.ile('leki') >= 1 or self.ile('witaminy') >= 1 else 'apteczka pusta')
        # ---------------- MIASTO
        A('Miasto', 'Spacer po osiedlu i parku', '1 h', self.a_spacer, self._w_czas(1))
        A('Miasto', 'Kino', '2,5 h', self.a_kino, P(self._w_godz(14, 21), self._w_czas(2.5)))
        A('Miasto', 'Dancing w Domu Kultury', '4 h', self.a_dancing,
          P('' if wd in (4, 5) else 'tylko piątek i sobota', '' if 18 <= self.godzina <= 19.5 else 'start 18:00–19:30'))
        A('Miasto', f'Randka{" z: " + self.partner if self.partner else ""}', '3 h', self.a_randka,
          P('' if self.partner and not self.malzonek else 'nie masz z kim', self._w_czas(3)))
        A('Miasto', 'Oświadczyny', '1 h', self.a_oswiadczyny,
          P('' if self.partner and not self.malzonek and not self.zareczyny else 'nie teraz',
            '' if self.relacja >= 70 else 'za wcześnie (relacja < 70)', self._w_czas(1)))
        A('Miasto', 'Wesele w remizie OSP', 'cały dzień', self.a_wesele,
          P('' if self.zareczyny else 'najpierw zaręczyny', '' if wd == 5 else 'wesela tylko w soboty',
            '' if self.godzina <= 10 else 'trzeba zacząć rano'))
        A('Miasto', 'Msza św. w parafii', '1,5 h', self.a_msza,
          P('' if wd == 6 or swieto(d) else 'w niedzielę lub święto', self._w_godz(7, 20), self._w_czas(1.5)))
        A('Miasto', 'Odwiedź znajomych z prezentem (budowanie „układów”)', '2 h', self.a_znajomi,
          P('' if any(self.ile(g) >= 1 for g in PREZENTY) else 'nie masz prezentu', self._w_czas(2)))
        # ---------------- LEWE INTERESY
        A('Lewe interesy', f'Cinkciarz pod Peweksem – kup dolary (~{zl(self.kurs * 1.05)}/$)', '0,5 h',
          self.a_cinkciarz_kup, P(self._w_godz(10, 18), '' if wd != 6 else 'w niedzielę go nie ma'))
        A('Lewe interesy', f'Cinkciarz – sprzedaj dolary (~{zl(self.kurs * 0.95)}/$)', '0,5 h', self.a_cinkciarz_sprzedaj,
          P('' if self.dolary >= 1 else 'nie masz dolarów', self._w_godz(10, 18), '' if wd != 6 else 'w niedzielę go nie ma'))
        A('Lewe interesy', 'Sprzedaj towar na bazarze („spekulacja”)', '2 h', self.a_sprzedaj,
          P('' if wd != 6 and not swieto(d) else 'bazar nieczynny', self._w_godz(7, 15), self._w_czas(2)))
        A('Lewe interesy', 'Kolportaż bibuły', '2 h', self.a_kolportaz,
          P('' if self.ile('bibula') >= 1 else 'nie masz bibuły', '' if self.opozycja >= 12 else 'nie masz kontaktów w podziemiu',
            self._w_czas(2)))
        # ---------------- WYJAZDY
        A('Wyjazdy', 'Wycieczka Orbisu do Bułgarii – Złote Piaski (10 dni)', f'{zl(9000 * self.idx_cen)}',
          self.a_bulgaria, P('' if self.paszport else 'potrzebny paszport', '' if 5 <= d.month <= 9 else 'turnusy maj–wrzesień',
                             '' if self.urlop >= 8 else 'za mało urlopu (8 dni)'))
        A('Wyjazdy', 'Saksy w RFN – 8 tygodni na budowie i przy szparagach', 'urlop bezpłatny', self.a_saksy,
          P('' if self.paszport == 'kap' else 'potrzebny paszport na Zachód',
            '' if self.ile('zaproszenie') >= 1 or self.data.year >= 1988 else 'potrzebne zaproszenie'))
        cel = 'Berlin Zachodni' if self.data.year >= 1988 else 'Turcja (Stambuł)'
        A('Wyjazdy', f'Wyjazd handlowy: {cel} (7 dni)', '5 dni urlopu', self.a_handel,
          P('' if self.data.year >= 1984 else 'jeszcze nikt tak nie jeździ', '' if self.paszport == 'kap' else 'potrzebny paszport na Zachód',
            '' if self.urlop >= 5 else 'za mało urlopu'))
        A('Wyjazdy', 'Piesza pielgrzymka na Jasną Górę (9 dni)', '6 dni urlopu', self.a_pielgrzymka,
          P('' if d.month == 8 and 4 <= d.day <= 6 else 'wyrusza 6 sierpnia', '' if self.urlop >= 6 else 'za mało urlopu'))
        return L

    # ------------------------------------------------ praca
    def a_urlop(self):
        self.urlop -= 1
        self.dzis_praca = False
        self.godzina = 8.0
        self.zjedzone_dzis = max(0, self.zjedzone_dzis - 0.4)
        self.log(f'Bierzesz dzień urlopu. Cały dzień przed Tobą – urzędy otwarte! (zostało {self.urlop} dni)', 'info')

    def a_wagary(self):
        self.dni_przepr -= 1
        self.dzis_praca = False
        self.godzina = 8.0
        self.reputacja -= 10
        self.nieobecnosci = [o for o in self.nieobecnosci if self.dzien - o < 90] + [self.dzien]
        if len(self.nieobecnosci) >= 3:
            self.zatrudniony, self.bezrobotny_od = False, self.dzien
            self.nieobecnosci = []
            self.nastroj -= 15
            self.ui.info('Zwolnienie dyscyplinarne', 'Kadrowa wręcza Ci wypowiedzenie dyscyplinarne z art. 52 '
                         '– trzecia nieobecność nieusprawiedliwiona w ciągu kwartału. W świadectwie pracy wpis '
                         '„rozwiązanie z winy pracownika”.')
            self.log('Zwolniono Cię dyscyplinarnie!', 'zly')
        else:
            self.log('Zostajesz w domu. W zakładzie wpiszą „nn” – nieobecność nieusprawiedliwiona.', 'zly')

    def a_nadgodziny(self):
        self.akcje_dzis.append('nadg')
        k = self.pensja_teraz() / 168 * 3 * 1.5
        self.uplyw(3); self.gotowka_zmien(round(k, 2))
        self.reputacja += 1; self.zdrowie -= 1.5; self.nastroj -= 2
        self.log(f'Trzy godziny nadliczbowe – plan trzeba wykonać. Dostajesz {zl(k)}.', 'info')

    def a_fucha_zaklad(self):
        self.akcje_dzis.append('fucha')
        self.uplyw(3)
        if random.random() < 0.06:
            self.reputacja -= 15; self.nastroj -= 5
            return self.log('Mistrz przyłapuje Cię, jak toczysz na zakładowej tokarce części do prywatnej Syrenki. '
                            'Nagana i obcięta premia.', 'zly')
        k = self.zaokr(random.uniform(250, 700) * self.idx_plac)
        self.gotowka_zmien(k); self.znajomosci += 1
        self.log(f'Fucha po godzinach: dorabiasz klucz, toczysz wałek, spawasz bramę sąsiadowi. {zl(k)} w kieszeni.', 'dobry')

    def a_wynies(self):
        self.akcje_dzis.append('wynies')
        p = 0.15 if self.stan_wojenny else 0.08
        if random.random() < p:
            self.reputacja -= 25; self.nastroj -= 10
            if random.random() < 0.3:
                self.zatrudniony, self.bezrobotny_od = False, self.dzien
                return self.log('Portier na bramie każe otworzyć torbę… Kradzież mienia społecznego – zwolnienie dyscyplinarne!', 'zly')
            return self.log('Portier na bramie każe otworzyć torbę! Protokół, nagana, koniec premii.', 'zly')
        self.dodaj('material', 1); self.nastroj += 1
        self.log('Puszka farby i paczka śrub lądują w torbie. „Czyje to? Państwowe. Czyli niczyje. Czyli moje”.', 'info')

    def a_podwyzka(self):
        self._ustaw_cd('podwyzka', 180)
        self.uplyw(0.5)
        p = (self.reputacja - 45) / 60 + (0.15 if self.partia else 0)
        if random.random() < p:
            w = random.uniform(1.05, 1.12)
            self.pensja_baza *= w
            self.nastroj += 6
            self.log(f'Kierownik kiwa głową: „Zasłużyliście, towarzyszu”. Podwyżka o {(w - 1) * 100:.0f}%.', 'dobry')
        else:
            self.reputacja -= 2; self.nastroj -= 3
            self.log('„Fundusz płac jest wyczerpany. Wróćcie za pół roku.”', 'zly')

    def a_rada(self):
        d = self.data
        opcje, klucze = [], []
        if 2 <= d.month <= 6 and not self.wczasy_termin and self._cd('wczasy'):
            opcje.append('Skierowanie na wczasy FWP / zakładowe (lato)'); klucze.append('wczasy')
        if not self.samochod and self._cd('talon'):
            opcje.append('Talon na samochód'); klucze.append('talon')
        if self.mieszkanie == 'rodzice' and self._cd('mieszk'):
            opcje.append('Przydział mieszkania zakładowego'); klucze.append('mieszk')
        if not self.dzialka and self._cd('dzialka'):
            opcje.append('Działka w Rodzinnych Ogrodach Działkowych'); klucze.append('dzialka')
        if self._cd('zapomoga'):
            opcje.append('Zapomoga z funduszu socjalnego'); klucze.append('zapomoga')
        if not opcje:
            return self.log('Przewodniczący Rady Zakładowej: „W tym roku już składaliście wszystko, co się da”.', 'info')
        i = self.ui.wybor('Rada Zakładowa', 'Przewodniczący Rady przegląda segregator. W jakiej sprawie?',
                          opcje + ['Wychodzę'])
        if i >= len(opcje):
            return
        k = klucze[i]
        self.uplyw(1)
        bon = 0.15 if self.partia else 0
        if k == 'wczasy':
            self._ustaw_cd('wczasy', 300)
            if random.random() < 0.25 + self.reputacja / 150 + bon:
                self.wczasy_termin = D(d.year, random.choice([7, 8]), random.randint(1, 15))
                return self.log(f'Jest skierowanie! Turnus od {krotka_data(self.wczasy_termin)}.', 'dobry')
        elif k == 'talon':
            self._ustaw_cd('talon', 365)
            if random.random() < max(0, (self.reputacja - 60) / 80) + bon + (0.1 if self.gornik else 0):
                self.talon_do = self.dzien + 90
                return self.log('Dostajesz TALON na samochód! Ważny 90 dni – biegnij do Polmozbytu.', 'dobry')
        elif k == 'mieszk':
            self._ustaw_cd('mieszk', 365)
            p = (max(0, self.reputacja - 70) / 100) + (0.15 if self.malzonek else 0) + 0.1 * min(1, self.dzieci) + bon
            if not self.malzonek:
                p *= 0.2          # kawalerom mieszkań zakładowych raczej nie dają
            if random.random() < p:
                nowy = self.dzien + random.randint(60, 300)
                self.mieszk_termin = min(self.mieszk_termin, nowy) if self.mieszk_termin else nowy
                return self.log(f'Rada przyznaje Ci mieszkanie zakładowe! Klucze około {krotka_data(self.mieszk_termin)}.', 'dobry')
        elif k == 'dzialka':
            self._ustaw_cd('dzialka', 365)
            if random.random() < 0.25 + self.reputacja / 300:
                self.dzialka = True
                return self.log('Dostajesz działkę w ROD: 300 m², altanka z dykty, beczka na deszczówkę.', 'dobry')
        elif k == 'zapomoga':
            self._ustaw_cd('zapomoga', 180)
            if random.random() < (0.7 if self.gotowka < 1000 * self.idx_cen else 0.2):
                z = 1500 * self.idx_plac
                self.gotowka_zmien(z)
                return self.log(f'Zapomoga przyznana: {zl(z)}.', 'dobry')
        self.log('„Rozpatrzono negatywnie. Są bardziej potrzebujący.”', 'zly')

    def a_partia(self):
        if self.opozycja > 35 or (self.solidarnosc and self.dzien < D(1982, 1, 1)):
            return self.log('Sekretarz POP krzywo patrzy: „Wy, z waszą postawą? Nie sądzę”.', 'zly')
        self.uplyw(1)
        self.partia = True
        self.reputacja += 8; self.znajomosci += 10
        if self.opozycja > 10:
            self.nastroj -= 6
        self._przyspiesz_mieszkanie(365)
        self.log('Zostajesz członkiem PZPR. Czerwona legitymacja otwiera wiele drzwi… a koledzy przy piwie milkną.', 'info')

    def a_wystap(self):
        self.uplyw(1)
        self.partia = False
        lagodnie = D(1980, 9, 1) <= self.dzien < D(1982, 1, 1) or self.data.year >= 1989
        self.reputacja -= 2 if lagodnie else 12
        self.nastroj += 4 if self.opozycja > 15 else 0
        self.log('Kładziesz legitymację partyjną na biurku sekretarza.' +
                 (' Nie Ty jeden – w tym roku robią to setki tysięcy.' if lagodnie else ' Kierownik zapamięta.'), 'info')

    def _zapisz_solidarnosc(self):
        self.solidarnosc = True
        self.opozycja += 8; self.nastroj += 6
        self.log('Wypisujesz deklarację członkowską NSZZ „Solidarność”. Na klapie znaczek z charakterystycznym logo.', 'dobry')

    def a_podziemie(self):
        self._ustaw_cd('podziemie', 30)
        k = self.pensja_teraz() * 0.02
        self.uplyw(0.5); self.gotowka_zmien(-k)
        self.opozycja += 3; self.sb += 3
        if random.random() < 0.03:
            self.zabierz('bibula', self.ile('bibula')); self.sb += 10; self.nastroj -= 5
            return self.log('Rewizja SB w mieszkaniu! Przewracają wszystko do góry nogami, zabierają bibułę.', 'zly')
        self.log(f'Przekazujesz {zl(k)} składki na podziemie. W zamian dostajesz cegiełkę podziemnego wydawnictwa.', 'info')

    # ------------------------------------------------ dom
    def naglowek(self):
        return random.Random(self.dzien).choice(NAGLOWKI[self.epoka()[0]])

    def program_tv(self):
        d = self.data
        h = self.godzina
        wd = d.weekday()
        sw = ' (spiker w mundurze wojskowym)' if self.stan_wojenny and self.dzien < D(1982, 6, 1) else ''
        if self.dzien == D(1981, 12, 13):
            return 'Zamiast programu – przemówienie gen. Jaruzelskiego w kółko i Chopin. Teleranka nie ma.', -4
        if wd == 6 and h < 12:
            return '„Teleranek” – program dla dzieci, a potem „Zwierzyniec”.', 3
        if h < 16 and wd < 5:
            return 'TTR – Telewizyjne Technikum Rolnicze: „Nowoczesny tucz trzody chlewnej”.', 0
        if h < 19:
            return random.choice(['„Kronika Filmowa” i reportaż o przodownikach pracy', '„Klub Pancernych” – teleturniej dla dzieci',
                                  'transmisja meczu ligowego (Górnik Zabrze, Widzew, Legia)', 'program publicystyczny – „Studio Rana”']), 1
        if h < 19.5:
            return f'Dobranocka: {random.choice(DOBRANOCKI)}.', 2
        if h < 20.5:
            return f'Dziennik Telewizyjny{sw}: „{self.naglowek()}”.', -1
        akt = [s for s, a, b in SERIALE if a <= d.year <= b]
        return f'{random.choice(akt)}.', 5

    def a_odpoczynek(self):
        self.uplyw(2); self.zdrowie += 3; self.nastroj += 2
        self.log('Leżysz na wersalce pod makatką z jeleniem na rykowisku. Błogi spokój.', 'info')

    def a_tv(self):
        txt, n = self.program_tv()
        self.uplyw(2)
        if random.random() < 0.08:
            self.nastroj -= 1
            return self.log('Nagle obraz znika – awaria nadajnika albo wyłączenie prądu. Patrzysz w ciemny ekran.', 'zly')
        if 'tv_kol' in self.trwale:
            n += 1
        self.nastroj += n
        self.log(f'W telewizji: {txt}', 'tv')

    def a_rwe(self):
        self.uplyw(1)
        e = self.epoka()[0]
        tresc = {'gierek': 'o represjach po Radomiu i o długach zaciągniętych na Zachodzie',
                 'solidarnosc': 'o rozmowach rządu z „Solidarnością” i o napięciu na granicy',
                 'stan_wojenny': 'o internowanych, podziemnych strukturach i sankcjach Zachodu',
                 'jaruzelski': 'o działalności podziemia i reformach Gorbaczowa w ZSRR',
                 'przelom': 'o przemianach w Polsce, na Węgrzech i w NRD'}[e]
        self.nastroj += 2; self.opozycja += 1.5
        if self.partia:
            self.sb += 0.5
        self.log(f'Przez pisk zagłuszarek przebija się Rozgłośnia Polska RFE – mówią {tresc}.', 'tv')

    def a_radio(self):
        self.uplyw(1)
        d = self.data
        if d.weekday() in (4, 5) and self.dzien >= D(1982, 4, 24) and self.godzina >= 19:
            txt = 'Lista Przebojów Programu Trzeciego – nagrywasz na kasetę z radia, przekleństwo, gdy spiker wchodzi na piosenkę!'
            self.nastroj += 4
        elif d.weekday() == 6:
            txt = 'w Jedynce słuchowisko „Matysiakowie” – nadawane od 1956 r.'
            self.nastroj += 2
        elif d.month in (7, 8):
            txt = '„Lato z Radiem” – przeboje i wakacyjne relacje z całej Polski'
            self.nastroj += 3
        else:
            txt = random.choice(['„Koncert życzeń”', 'audycja „Muzyka młodej generacji”', 'kabaret radiowy',
                                 'transmisja Wyścigu Pokoju' if d.month == 5 else 'muzyka rozrywkowa w Trójce'])
            self.nastroj += 2
        self.log(f'Radio: {txt}.', 'tv')

    def a_prasa(self):
        k = self.zaokr(3 * self.idx_cen)
        self.uplyw(1); self.gotowka_zmien(-min(self.gotowka, k))
        g = random.choice(PRASA + [f'„{MIASTA[self.miasto]["gazeta"]}”'])
        if 'Trybuna' in g:
            self.log(f'„Trybuna Ludu”, na pierwszej stronie: „{self.naglowek()}”. Na ostatniej – nekrologi.', 'tv')
        else:
            self.nastroj += 2
            self.log(f'Czytasz {g}. Krzyżówka prawie rozwiązana.', 'tv')

    def a_bibula(self):
        self.uplyw(1); self.zabierz('bibula')
        self.nastroj += 3; self.opozycja += 3; self.sb += 1
        t = random.choice(['„Tygodnik Mazowsze”', 'kwartalnik „Zapis”', '„Robotnik”', 'Orwell, „Rok 1984” z podziemnej oficyny',
                           'Miłosz, „Zniewolony umysł”', 'Konwicki, „Mała apokalipsa”'])
        self.log(f'Czytasz pod kołdrą przy latarce: {t}. Potem podajesz dalej.', 'info')

    def a_flaszka(self):
        a = next(a for a in ALKOHOLE if self.ile(a) >= (3 if a == 'piwo' else 1))
        self.zabierz(a, 3 if a == 'piwo' else 1)
        self.uplyw(3)
        self.nastroj += 8; self.zdrowie -= 4; self.znajomosci += 3; self.alkohol += 8
        self.stat['flaszki'] += 1
        if random.random() < 0.05 + self.alkohol / 1000:
            k = self.zaokr(1200 * self.idx_cen)
            self.gotowka_zmien(-min(self.gotowka, k))
            self.reputacja -= 8; self.nastroj -= 12; self.stat['izba'] += 1
            self.godzina = KONIEC_DNIA
            return self.log(f'Patrol MO zgarnia Cię z ławki – noc w izbie wytrzeźwień! Rachunek za „pobyt”: {zl(k)}, '
                            f'a pismo pójdzie do zakładu pracy.', 'zly')
        self.log(f'{TOWARY[a]["n"]} na stół, ogórki z beczki, polityka i wspomnienia z wojska. '
                 f'„No to chlup w ten głupi dziób!”', 'info')

    def a_bimber(self):
        self.uplyw(4); self.zabierz('cukier', 2)
        if random.random() < 0.05:
            k = self.zaokr(3000 * self.idx_cen)
            self.zabierz('aparatura', 1); self.zabierz('bimber', self.ile('bimber'))
            self.gotowka_zmien(-min(self.gotowka, k)); self.nastroj -= 8; self.sb += 2
            return self.log(f'Nalot dzielnicowego! Aparatura i bimber skonfiskowane, kolegium – {zl(k)} grzywny.', 'zly')
        self.dodaj('bimber', 3)
        self.log('Z rurki kapie „księżycówka”. Z 2 kg cukru – 3 butelki bimbru. Uniwersalna waluta!', 'dobry')

    def a_dzialka(self):
        self.uplyw(3)
        m = self.data.month
        self.zdrowie += 2; self.nastroj += 3
        if m <= 7:
            self.plony = min(15, self.plony + 1)
            self.log('Kopanie, plewienie, podlewanie z beczki. Ogórki i pomidory rosną.', 'info')
        elif self.plony > 0:
            n = min(self.plony, 4)
            self.plony -= n
            self.dodaj('przetwory', n * 1.5)
            self.log(f'Zbiory! Robisz przetwory: {n * 1.5:g} słoików ogórków kiszonych, dżemów i kompotów na zimę.', 'dobry')
        else:
            self.log('Grabisz liście w altance i pijesz herbatę z termosu.', 'info')

    def a_rodzina(self):
        self.uplyw(2); self.nastroj += 5
        self.log(random.choice(['Niedzielny spacer z wózkiem do parku.', 'Wspólne oglądanie albumu ze zdjęciami ze ślubu.',
                                'Budujecie z dziećmi zamek z klocków.', 'Rodzinny obiad: rosół i kurczak.']), 'dobry')

    def a_karty(self):
        self.uplyw(2); self.nastroj += 3; self.znajomosci += 1
        w = self.zaokr(random.uniform(-50, 60) * self.idx_cen)
        self.gotowka_zmien(max(-self.gotowka, w))
        self.log(f'Tysiąc z sąsiadami przy stole w kuchni. {"Wygrywasz" if w >= 0 else "Przegrywasz"} {zl(abs(w))}.', 'info')

    def a_rzuc(self):
        self.palacz = False; self.odwyk = 10
        self.log('Rzucasz palenie! Najbliższe dni będą ciężkie.', 'info')

    def a_zapal(self):
        self.palacz = True
        self.log('Wracasz do nałogu. „Jeden papierosek nie zaszkodzi”.', 'info')

    def a_leki(self):
        t = 'leki' if self.ile('leki') >= 1 else 'witaminy'
        self.zabierz(t); self.zdrowie += TOWARY[t]['zdrowie']
        self.log(f'Zażywasz: {TOWARY[t]["n"]}.', 'info')

    # ------------------------------------------------ miasto
    def a_spacer(self):
        self.uplyw(1); self.nastroj += 2; self.zdrowie += 1
        m = self.data.month
        pora = ('po ośnieżonym osiedlu, dzieci zjeżdżają na sankach z górki' if m in (12, 1, 2) else
                'wśród kwitnących kasztanów' if m in (4, 5) else
                'po parku, z lodami Bambino w ręku' if m in (6, 7, 8) else 'w szarym, jesiennym deszczu')
        self.log(f'Spacer {pora}. Na trzepaku dzieciaki grają w kapsle.', 'info')

    def a_kino(self):
        k = self.zaokr(15 * self.idx_cen)
        if self.gotowka < k:
            return self.log('Nie masz na bilet.', 'zly')
        y = self.data.year
        filmy = [f for f, r in FILMY if r <= y <= r + 3] or [FILMY[0][0]]
        f = random.choice(filmy)
        self.uplyw(2.5); self.gotowka_zmien(-k); self.nastroj += 5; self.stat['kino'] += 1
        self.log(f'Kino „{random.choice(["Moskwa", "Wisła", "Relax", "Bałtyk", "Kosmos"])}”: najpierw Polska Kronika '
                 f'Filmowa, potem {f}. Bilet {zl(k)}.', 'dobry')

    def a_dancing(self):
        k = self.zaokr(200 * self.idx_cen)
        if self.gotowka < k:
            return self.log('Bramkarz: „Bez krawata i bez pieniędzy nie wchodzimy”.', 'zly')
        self.uplyw(4); self.gotowka_zmien(-k); self.nastroj += 7; self.zdrowie -= 2
        if not self.partner and not self.malzonek and random.random() < 0.35:
            self._z_poznanie()
        else:
            self.log('Orkiestra gra „na życzenie” przeboje Krawczyka i Rodowicz. Tańczysz do upadłego.', 'dobry')

    def a_randka(self):
        k = self.zaokr(150 * self.idx_cen)
        self.uplyw(3)
        if self.gotowka >= k:
            self.gotowka_zmien(-k)
            self.relacja += random.uniform(8, 15)
            gdzie = random.choice(['kawiarnia z lodami i oranżadą', 'kino i spacer pod rękę', 'wycieczka nad zalew',
                                   'koncert w amfiteatrze'])
        else:
            self.relacja += random.uniform(3, 7)
            gdzie = 'spacer po parku (na kawiarnię Cię nie stać)'
        self.nastroj += 5
        self.log(f'Randka z: {self.partner} – {gdzie}. (relacja: {self.relacja:.0f}/100)', 'dobry')

    def a_oswiadczyny(self):
        self.uplyw(1)
        if random.random() < 0.85:
            self.zareczyny = True; self.nastroj += 15; self.relacja += 10
            self.log(f'{self.partner} mówi „TAK”! Zaręczyny. Teraz trzeba wyprawić wesele w sobotę.', 'dobry')
        else:
            self.relacja -= 15; self.nastroj -= 10
            self.log(f'{self.partner} prosi o czas do namysłu… „Jeszcze nie teraz”.', 'zly')

    def a_wesele(self):
        koszt = self.zaokr(20000 * self.idx_cen)
        butelki = sum(self.ile(a) for a in ('wodka', 'wyborowa', 'bimber'))
        brak = max(0, 15 - int(butelki))
        _, cb = self.cena('wodka', 'bazar')
        dokup = brak * cb
        txt = (f'Wesele w remizie OSP dla 80 gości: orkiestra, mięso, ciasta. Koszt: {zl(koszt)}. Wódki masz '
               f'{int(butelki)} butelek z 15 potrzebnych.')
        if brak:
            txt += f' Brakujące {brak} trzeba kupić na lewo po {zl(cb)} (razem {zl(dokup)}).'
        if self.kartka_aktywna('mieso'):
            txt += ' Na podstawie zaświadczenia z USC dostajecie przydział dodatkowych kartek na mięso i alkohol.'
        if self.ui.wybor('Wesele', txt, ['Robimy wesele!', 'Jeszcze nie teraz']) != 0:
            return
        if not self._zaplac_zl(koszt + dokup):
            return self.log('Nie macie tyle pieniędzy – trzeba jeszcze odłożyć.', 'zly')
        uzyj = 15 - brak
        for a in ('bimber', 'wodka', 'wyborowa'):
            n = min(int(self.ile(a)), uzyj)
            self.zabierz(a, n); uzyj -= n
        self.godzina = KONIEC_DNIA
        koperty = self.zaokr((koszt + dokup) * random.uniform(0.6, 1.3))
        self.gotowka_zmien(koperty)
        self.malzonek, self.zareczyny = True, False
        self.nastroj += 30; self.zdrowie -= 5
        self._przyspiesz_mieszkanie(int(1.5 * 365))
        self.ui.info('Wesele!', f'Ślub w USC i w kościele, potem wesele do białego rana. „Gorzko, gorzko!”, '
                     f'oczepiny, poprawiny w niedzielę. W kopertach od gości: {zl(koperty)}.')
        self.log(f'Bierzesz ślub z: {self.partner}! Teraz jesteście rodziną – kartki i kolejka po mieszkanie liczą się podwójnie.', 'dobry')

    def a_msza(self):
        self.uplyw(1.5); self.nastroj += 4; self.stat['msza'] += 1
        extra = ''
        if self.miasto == 'Warszawa' and D(1982, 2, 1) <= self.dzien <= D(1984, 10, 19) and self.data.day >= 25:
            extra = ' To Msza za Ojczyznę u św. Stanisława Kostki – ks. Popiełuszko mówi o prawdzie i godności.'
            self.opozycja += 2
        elif self.dzien >= D(1980, 9, 1):
            self.opozycja += 0.5
        if self.partia and random.random() < 0.15:
            self.reputacja -= 3
            extra += ' Ktoś z POP Cię widział – „towarzysz w kościele?”'
        self.log('Msza w zatłoczonym kościele, ludzie stoją aż na schodach.' + extra, 'info')

    def a_znajomi(self):
        dary = [g for g in PREZENTY if self.ile(g) >= 1]
        i = self.ui.wybor('Prezent', 'Co zanosisz? (im cenniejszy, tym lepsze „układy”)',
                          [TOWARY[g]['n'] for g in dary] + ['Rezygnuję'])
        if i >= len(dary):
            return
        g = dary[i]
        self.zabierz(g); self.uplyw(2)
        self.znajomosci += TOWARY[g].get('prezent', 3)
        self.nastroj += 2
        kto = random.choice(['kierowniczki sklepu mięsnego', 'zaopatrzeniowca z PSS', 'pani z kadr', 'mechanika z Polmozbytu',
                             'sąsiada, który „zna kogoś w spółdzielni”'])
        self.log(f'Odwiedzasz {kto} z prezentem: {TOWARY[g]["n"]}. „Pan(i) to wie, jak się żyje!”', 'dobry')

    # ------------------------------------------------ lewe interesy
    def a_cinkciarz_kup(self):
        kurs = self.kurs * 1.05
        mx = int(self.gotowka // kurs)
        if mx < 1:
            return self.log(f'Cinkciarz: „Za dolara {zl(kurs)}, szefie”. Nie stać Cię nawet na jednego.', 'zly')
        x = self.ui.liczba('Cinkciarz', f'„Change money?” – kurs {zl(kurs)} za dolara. Ile dolarów kupujesz? (max {mx})', 1, mx)
        if not x:
            return
        self.uplyw(0.5)
        self.gotowka_zmien(-round(x * kurs, 2))
        if x >= 10 and random.random() < 0.05:
            self.nastroj -= 15
            return self.log('W bramie liczysz zwitek… w środku pocięta gazeta, tylko na wierzchu prawdziwy dolar. '
                            'Oszukali Cię „na lalkę”!', 'zly')
        if random.random() < 0.02:
            self.nastroj -= 10
            return self.log('Wpada milicja w cywilu! Dolary skonfiskowane jako „nielegalny obrót dewizami”.', 'zly')
        self.dolary += x
        self.log(f'Kupujesz {usd(x)} po {zl(kurs)}. Zielone chowasz w skarpetce.', 'dobry')

    def a_cinkciarz_sprzedaj(self):
        kurs = self.kurs * 0.95
        x = self.ui.liczba('Cinkciarz', f'Kurs skupu: {zl(kurs)} za dolara. Ile sprzedajesz? (masz {usd(self.dolary)})',
                           1, int(self.dolary))
        if not x:
            return
        self.uplyw(0.5); self.dolary -= x; self.gotowka_zmien(round(x * kurs, 2))
        self.log(f'Sprzedajesz {usd(x)} – dostajesz gruby plik banknotów: {zl(x * kurs)}.', 'dobry')

    def _wartosc_sprzedazy(self, tid):
        t = TOWARY[tid]
        if tid == 'material':
            return self.zaokr(WARTOSC_ZACHOD['material'] * self.idx_cen)
        if tid == 'towar_zach':
            return self.zaokr(WARTOSC_ZACHOD['towar_zach'] * self.kurs)
        if 'usd' in t and not t.get('c'):
            return self.zaokr(t['usd'] * self.kurs * 1.2)
        if tid == 'bimber':
            return self.zaokr(TOWARY['wodka']['c'] * self.idx_cen * 1.5)
        return self.zaokr(self.cena(tid, 'bazar')[1] * 0.85)

    def a_sprzedaj(self):
        towary = [t for t in SPRZEDAWALNE if self.ile(t) >= 1 or (t == 'p_jeansy' and t in self.trwale)]
        if not towary:
            return self.log('Nie masz nic, co dałoby się sprzedać.', 'zly')
        i = self.ui.wybor('Bazar', 'Co wystawiasz na łóżku polowym?',
                          [f'{TOWARY[t]["n"]} – {zl(self._wartosc_sprzedazy(t))}/szt.' for t in towary] + ['Nic'])
        if i >= len(towary):
            return
        tid = towary[i]
        mx = 1 if tid == 'p_jeansy' and self.ile(tid) < 1 else int(self.ile(tid))
        n = self.ui.liczba('Bazar', f'Ile sztuk? (max {mx})', 1, mx)
        if not n:
            return
        self.uplyw(2)
        if random.random() < (0.09 if self.stan_wojenny else 0.05):
            if tid == 'p_jeansy' and self.ile(tid) < 1:
                self.trwale.remove(tid)
            else:
                self.zabierz(tid, n)
            k = self.zaokr(2000 * self.idx_cen)
            self.gotowka_zmien(-min(self.gotowka, k)); self.nastroj -= 10
            return self.log(f'Obława na spekulantów! Towar skonfiskowany, kolegium – {zl(k)} grzywny.', 'zly')
        kw = self._wartosc_sprzedazy(tid) * n
        if tid == 'p_jeansy' and self.ile(tid) < 1:
            self.trwale.remove(tid)
        else:
            self.zabierz(tid, n)
        self.gotowka_zmien(kw)
        self.log(f'Sprzedajesz {TOWARY[tid]["n"]} × {n} – zarabiasz {zl(kw)}.', 'dobry')

    def a_kolportaz(self):
        self.uplyw(2)
        self.opozycja += 5; self.sb += 6; self.nastroj += 4
        if random.random() < (0.12 if self.stan_wojenny else 0.05):
            self.zabierz('bibula', self.ile('bibula'))
            self.log('Wpadka! Zatrzymanie na 48 godzin, przesłuchanie, rewizja w domu.', 'zly')
            self.przewin(2, 'wiezienie')
            return
        self.zabierz('bibula')
        self.log('Roznosisz bibułę po skrzynkach pocztowych i zostawiasz w tramwaju. Serce wali jak młot.', 'info')

    # ------------------------------------------------ wyjazdy
    def a_bulgaria(self):
        k = self.zaokr(9000 * self.idx_cen)
        if not self._zaplac_zl(k):
            return self.log('Nie stać Cię na wycieczkę.', 'zly')
        self.urlop -= 8
        self.log('Autokarem Orbisu przez Rumunię do Złotych Piasków: morze, słońce, wino „Sophia” i kożuchy na handel.', 'event')
        self.przewin(10, 'wycieczka')
        self.paszport = None
        self.log('Wracasz opalony(a). Paszport oddajesz do depozytu w Biurze Paszportowym.', 'dobry')

    def a_saksy(self):
        if self.zatrudniony:
            if self.reputacja >= 45 and random.random() < 0.8:
                self.log('Kierownik podpisuje urlop bezpłatny – „tylko wróćcie, a nie jak Kowalski”.', 'info')
            else:
                i = self.ui.wybor('Urlop bezpłatny', 'Kierownik odmawia urlopu bezpłatnego. Co robisz?',
                                  ['Zwalniam się i jadę', 'Zostaję'])
                if i != 0:
                    return
                self.zatrudniony, self.bezrobotny_od = False, self.dzien
        k = self.zaokr(4000 * self.idx_cen)
        self.gotowka_zmien(-min(self.gotowka, k))
        if self.ile('zaproszenie') >= 1:
            self.zabierz('zaproszenie')
        self.log('Pociąg do Berlina, potem dalej na zachód. Na saksach: budowa, zbiór szparagów, spanie w kontenerze.', 'event')
        self.przewin(56, 'saksy')
        if self.koniec:
            return
        zarobek = round(random.uniform(900, 1600) * (1.0 if self.data.year < 1982 else 1.25), 2)
        self.dolary += zarobek
        i = self.ui.wybor('Koniec saksów', f'Zarobiono {usd(zarobek)} – w Polsce to fortuna. Wielu znajomych '
                          'zostaje na Zachodzie, prosi o azyl. A Ty?',
                          ['Wracam do Polski', 'Zostaję na Zachodzie – emigruję'])
        if i == 1:
            self.koniec = 'emigracja'
            return
        self.paszport = None
        self.nastroj += 10
        self.log(f'Wracasz z {usd(zarobek)} i torbą pełną kawy, czekolad i kolorowych gazet. Paszport do depozytu.', 'dobry')

    def a_handel(self):
        cel = 'Berlina Zachodniego' if self.data.year >= 1988 else 'Stambułu'
        k = self.zaokr(5000 * self.idx_cen)
        if not self._zaplac_zl(k):
            return self.log('Nie stać Cię na bilet.', 'zly')
        self.urlop -= 5
        w = min(10, int(sum(self.ile(a) for a in ('wodka', 'wyborowa'))))
        p = min(40, int(sum(self.ile(a) for a in ('popularne', 'carmen', 'sporty'))))
        for a in ('wodka', 'wyborowa'):
            z = min(int(self.ile(a)), w); self.zabierz(a, z)
        pp = p
        for a in ('popularne', 'carmen', 'sporty'):
            z = min(int(self.ile(a)), pp); self.zabierz(a, z); pp -= z
        self.log(f'Autokarem do {cel} z torbami w kratę: {w} butelek wódki, {p} paczek papierosów.', 'event')
        self.przewin(7, 'wycieczka')
        if self.koniec:
            return
        zysk = w * 4 + p * 1.2
        if random.random() < 0.12:
            zysk /= 2
            self.log('Na granicy celnik „przegląda” bagaże – połowa towaru zostaje w budce celnej.', 'zly')
        self.dolary += round(zysk, 2)
        n = random.randint(2, 5)
        self.dodaj('towar_zach', n)
        self.paszport = None
        self.log(f'Wracasz z {usd(zysk)} i {n} paczkami towaru na bazar (swetry, kurtki, elektronika).', 'dobry')

    def a_pielgrzymka(self):
        self.urlop -= 6
        self.log('Wyruszasz z pielgrzymką: 9 dni marszu, śpiewy, noclegi w stodołach, gościnność wsi.', 'event')
        self.przewin(9, 'pielgrzymka')
        self.opozycja += 3 if self.data.year >= 1980 else 0
        self.log('Docierasz na Jasną Górę. Zmęczony(a), ale szczęśliwy(a).', 'dobry')

    # ======================================================== PODSUMOWANIE
    def majatek_usd(self):
        k = self.kurs
        zl_ = self.gotowka + self.pko + self.wklad - self.kredyt
        for t in self.trwale:
            w, c = self.cena(t, 'dt')
            zl_ += c * 0.6 if w == 'zl' else TOWARY[t]['usd'] * k * 0.6
        if self.samochod:
            zl_ += SAMOCHODY[self.samochod]['c'] * self.idx_cen * 1.2
        if self.mieszkanie == 'wlasne':
            zl_ += 250000 * self.idx_cen
        return zl_ / k + self.dolary

    def podsumowanie(self):
        lata = (self.dzien - START) / 365.25
        if self.koniec == 'smierc':
            tytul = 'Koniec drogi'
            wstep = (f'{self.imie} nie wytrzymuje trudów życia w PRL – zdrowie odmówiło posłuszeństwa '
                     f'({data_txt(self.dzien)}). Pogrzeb skromny, ale przyszli wszyscy z zakładu.')
        elif self.koniec == 'emigracja':
            tytul = 'Emigracja'
            wstep = (f'{self.imie} zostaje na Zachodzie ({data_txt(self.dzien)}). Zmywak, budowa, obóz dla '
                     f'uchodźców – ale też wolność. Do Polski wróci dopiero po 1989 roku, w odwiedziny.')
        else:
            tytul = 'Koniec PRL!'
            wstep = (f'Jest 31 grudnia 1989 r. Polska Rzeczpospolita Ludowa przechodzi do historii. '
                     f'Od jutra plan Balcerowicza i kapitalizm. Oto bilans Twojego życia w PRL:')
        majatek = self.majatek_usd()
        rangi = []
        if self.opozycja >= 60 and not self.tw:
            rangi.append('Bohater(ka) podziemia')
        if self.partia and self.reputacja >= 75:
            rangi.append('Aparatczyk z perspektywami')
        if self.tw:
            rangi.append('Tajny współpracownik (Twoja teczka czeka w archiwum…)')
        if majatek > 8000:
            rangi.append('Cwaniak PRL – „prywaciarz” z dolarami')
        if self.stat['kolejki_h'] > 500:
            rangi.append('Mistrz kolejki')
        if self.samochod and self.mieszkanie == 'wlasne' and self.telefon:
            rangi.append('Spełniony sen o dobrobycie: M-3, auto i telefon!')
        if not rangi:
            rangi.append('Szary obywatel – przetrwał(a) i to się liczy')
        linie = [wstep, '',
                 f'Czas gry: {h_txt(lata)} lat',
                 f'Majątek (wg kursu czarnorynkowego): ok. {usd(majatek)}',
                 f'Mieszkanie: {"własne M-3" if self.mieszkanie == "wlasne" else "nadal u rodziców"}',
                 f'Samochód: {self.samochod or "brak"}   |   Telefon: {"jest" if self.telefon else "brak"}',
                 f'Rodzina: {"w związku małżeńskim" if self.malzonek else "stan wolny"}, dzieci: {self.dzieci}',
                 f'Sprzęty: {", ".join(TOWARY[t]["n"] for t in self.trwale) or "brak"}',
                 f'W kolejkach: {self.stat["kolejki_h"]:.0f} godzin ({h_txt(self.stat["kolejki_h"] / 24)} doby), '
                 f'{self.stat["kolejki_n"]} udanych i {self.stat["nieudane_kolejki"]} na darmo',
                 f'Wypite flaszki z kolegami: {self.stat["flaszki"]}, noce w izbie wytrzeźwień: {self.stat["izba"]}',
                 f'Seanse kinowe: {self.stat["kino"]}, msze: {self.stat["msza"]}',
                 f'Najwięcej dolarów w skarpecie: {usd(self.stat["max_dolary"])}',
                 '', 'Tytuł: ' + ' • '.join(rangi)]
        return tytul, '\n'.join(linie)

    # ======================================================== ZAPIS / ODCZYT
    def do_json(self):
        st = {k: v for k, v in self.__dict__.items() if k not in ('ui', 'dziennik_nowe')}
        return json.dumps(st, ensure_ascii=False, indent=1)

    @classmethod
    def z_json(cls, s, ui):
        st = json.loads(s)
        g = cls.__new__(cls)
        tmp = Gra(ui=BotUI())          # domyślne wartości dla brakujących pól
        g.__dict__.update({k: v for k, v in tmp.__dict__.items()})
        g.__dict__.update(st)
        g.ui = ui
        g.dziennik_nowe = []
        return g

POMOC_TXT = """JAK GRAĆ W SYMULATOR PRL

Cel: przeżyć lata 1976–1989 i dorobić się tego, o czym marzył każdy obywatel PRL –
własnego M-3, samochodu, telefonu, kolorowego telewizora i dolarów w skarpecie.

DZIEŃ: w dni robocze pracujesz na pierwszej zmianie (6:00–14:00), więc czas wolny masz od 15:00
do 22:00. W wolne soboty, niedziele i święta – od 8:00. Do 1981 r. co druga sobota jest pracująca.
Urzędy są czynne zwykle 8–15 – żeby coś załatwić, trzeba wziąć dzień urlopu (zakładka Praca).

JEDZENIE: każdego dnia zjadasz zapasy ze spiżarni. Pomaga obiad w stołówce zakładowej (automatycznie
w dni pracy) i mama, póki mieszkasz z rodzicami. Pusta spiżarnia = głód, a głód niszczy zdrowie!
Bez lodówki latem mięso się psuje. W poniedziałki – dzień bezmięsny.

KOLEJKI I KARTKI: w sklepach państwowych stoisz w kolejkach, a towar „rzucają” nieregularnie – słuchaj
plotek w dzienniku. Od 1976 r. cukier, a od 1981 r. mięso, masło i inne są na kartki (zakładka „Kartki”).
Bazar ma wszystko bez kartek, ale 2–3 razy drożej. Pewex – tylko za dolary.
Znajomości (min. 25) i „flaszka” pozwalają załatwić towar spod lady.
Dobra trwałe z Domu Towarowego zdobywa się przez listy społeczne – codzienny apel o 20:00!

PIENIĄDZE: wypłata 10. dnia miesiąca, „trzynastka” w lutym. Dolary kupisz u cinkciarza pod Peweksem –
uważaj na oszustów „na lalkę”. Inflacja w latach 80. zjada oszczędności – dolar to najlepsza lokata.

MIESZKANIE: załóż książeczkę mieszkaniową w PKO, zbierz wkład i czekaj latami. Przyspieszyć mogą:
ślub, dzieci, legitymacja partyjna, koperta dla prezesa, wkład dewizowy albo Rada Zakładowa.
SAMOCHÓD: przedpłata w Polmozbycie (lata czekania), talon z zakładu, Pewex za dolary albo giełda.

POLITYKA: PZPR daje przywileje, „Solidarność” i podziemie – satysfakcję i… teczkę w SB.
Historia toczy się sama: Radom '76, papież, Sierpień '80, stan wojenny, Czarnobyl, Okrągły Stół.

WYJAZDY: paszport z Biura Paszportowego (na Zachód potrzebne zaproszenie do 1988 r.). Saksy w RFN dają
dolary – i pokusę emigracji. Po powrocie paszport wraca do depozytu.

Gra kończy się 31 grudnia 1989 r. bilansem Twojego życia w PRL.
Ceny, kursy i przydziały są przybliżone – oddają realia i proporcje epoki."""

# =====================================================================
#  PODRÓŻE DO INNYCH MIAST (dodatek do wersji 3D)
# =====================================================================
_KM = {frozenset(('Radom', 'Warszawa')): 105, frozenset(('Radom', 'Gdańsk')): 450, frozenset(('Radom', 'Katowice')): 230,
       frozenset(('Warszawa', 'Gdańsk')): 340, frozenset(('Warszawa', 'Katowice')): 300, frozenset(('Gdańsk', 'Katowice')): 580}
_MIEJSC = {'Radom': 'Radomia', 'Warszawa': 'Warszawy', 'Gdańsk': 'Gdańska', 'Katowice': 'Katowic'}
_MIEJSC_W = {'Radom': 'w Radomiu', 'Warszawa': 'w Warszawie', 'Gdańsk': 'w Gdańsku', 'Katowice': 'w Katowicach'}
_POCIAGI = {
    frozenset(('Radom', 'Warszawa')): 'osobowy przez Warkę',
    frozenset(('Warszawa', 'Gdańsk')): 'ekspres „Neptun”',
    frozenset(('Warszawa', 'Katowice')): 'ekspres „Górnik”',
    frozenset(('Gdańsk', 'Katowice')): 'pospieszny „Bałtyk”',
}


def _gdzie(self):
    return getattr(self, 'w_podrozy', None) or self.miasto


def _km(a, b):
    return _KM.get(frozenset((a, b)), 300)


def _bilet(self, a, b):
    return self.zaokr((12 + _km(a, b) * 0.2) * self.idx_cen)


def _czas_jazdy(a, b):
    return round(_km(a, b) / 68 + 0.3, 1)


def _blokada_podrozy(self):
    if self.stan_wojenny and self.dzien < D(1982, 2, 1):
        return 'stan wojenny – na wyjazd poza województwo potrzebna przepustka'
    if self.nieobecny:
        return 'jesteś w drodze'
    return ''


def _w_pociagu(self, czas):
    """Losowe przygody w pociągu; zwraca rzeczywisty czas jazdy."""
    r = random.random()
    if r < 0.22:
        op = round(random.uniform(0.5, 1.6), 1)
        self.log(f'Pociąg ma {h_txt(op)} h opóźnienia – „z przyczyn technicznych”. Stoicie w polu.', 'zly')
        czas += op
        self.nastroj -= 3
    elif r < 0.42:
        self.log('Tłok jak w puszce – całą drogę stoisz na korytarzu przy ubikacji, z czyjąś walizką na nodze.', 'zly')
        self.nastroj -= 3
        self.zdrowie -= 1
    elif r < 0.58:
        self.log('W „Warsie” kawa po turecku w szklance z koszyczkiem i kanapka z jajkiem. Przedział jak salon.', 'dobry')
        self.nastroj += 3
    elif r < 0.72:
        self.log('Współpasażer wyciąga flaszkę i jajka na twardo, opowiada dowcipy o Breżniewie. Czas leci.', 'info')
        self.nastroj += 2
        self.znajomosci += 1
    elif r < 0.82:
        self.log('Kontrola SOK i milicji: „Dokumenty proszę”. Przeglądają Ci torbę, ale puszczają.', 'info')
        self.sb += 0.5
    else:
        self.log('Za oknem pola, PGR-y i kominy. Przysypiasz z głową na szybie.', 'info')
    return czas


def a_podroz(self, cel, nocny=False):
    skad = _gdzie(self)
    cena = _bilet(self, skad, cel) + (self.zaokr(55 * self.idx_cen) if nocny else 0)
    self.gotowka_zmien(-cena)
    poc = _POCIAGI.get(frozenset((skad, cel)), 'pospieszny')
    dom = cel == self.miasto
    self.stat['podroze'] = self.stat.get('podroze', 0) + 1
    if nocny:
        self.log(f'Nocny pociąg {poc}, kuszetka za {zl(cena)}. Konduktor zbiera bilety i dowody, '
                 f'sąsiad z dolnej kuszetki chrapie do Kutna.', 'info')
        self.w_podrozy = None if dom else cel
        self.nocleg_rodzina = True
        self.nastepny_dzien()
        self.godzina = max(self.godzina, 7.0)
        self.zdrowie -= 1
        self.log(f'Rano wysiadasz na dworcu {_MIEJSC[cel]}. Kawa z automatu, zimna bułka – dzień przed Tobą.', 'event')
    else:
        czas = _w_pociagu(self, _czas_jazdy(skad, cel))
        self.uplyw(czas)
        self.w_podrozy = None if dom else cel
        self.log(f'Jedziesz pociągiem {poc} ({zl(cena)}). Po {h_txt(czas)} h wysiadasz {_MIEJSC_W[cel]}.', 'event')
    if dom:
        self.log('Wracasz do domu. Mama: „No, nareszcie! Obiad stygnie”.', 'dobry')
        self.nastroj += 3
    else:
        self.log(f'Osiedle {_MIEJSC_W[cel]} wygląda dokładnie jak Twoje – te same bloki, ten sam pawilon. '
                 f'Tylko zaopatrzenie inne.', 'info')


def _lokalne(self, A, P):
    """Sprawy dostępne tylko w odwiedzanym mieście."""
    m = self.w_podrozy
    if not m:
        return
    A('Miasto', 'Nocleg u kuzyna (za flaszkę zamiast hotelu)', '1 h', self.a_kuzyn,
      P('' if not getattr(self, 'nocleg_rodzina', False) else 'już załatwione', self._w_godz(16, 22), self._w_czas(1)))
    if m == 'Warszawa':
        A('Miasto', 'Pałac Kultury i Nauki – taras na 30. piętrze', '2 h', lambda: self.a_zwiedzanie(
            'Wjeżdżasz windą na taras widokowy PKiN. Cała Warszawa jak na dłoni – mówią, że to najlepszy widok, '
            'bo jedyny, z którego nie widać Pałacu.', 2, 12, 9), P(self._w_godz(9, 20), self._w_czas(2)))
        zamek = self.dzien >= D(1984, 8, 31)
        A('Miasto', 'Stare Miasto i Zamek Królewski' if zamek else 'Stare Miasto i odbudowa Zamku (cegiełka)', '2 h',
          lambda: self.a_zwiedzanie(
              'Zamek Królewski – odbudowany ze składek całego narodu – w końcu otwarty dla zwiedzających. Kapcie na buty!'
              if zamek else 'Zamek Królewski wciąż w odbudowie. Kupujesz cegiełkę na odbudowę i kartkę z Kolumną Zygmunta.',
              2, 8, 7), P(self._w_godz(9, 19), self._w_czas(2)))
    elif m == 'Gdańsk':
        A('Miasto', 'Długi Targ, Neptun i spacer na Westerplatte', '3 h', lambda: self.a_zwiedzanie(
            'Długi Targ, fontanna Neptuna, a potem statkiem białej floty na Westerplatte. Wiatr od morza, mewy, gofry.',
            3, 15, 10), P(self._w_godz(9, 19), self._w_czas(3)))
        if self.dzien >= D(1980, 12, 16):
            A('Miasto', 'Pomnik Poległych Stoczniowców 1970', '1 h', self.a_pomnik, P(self._w_czas(1)))
        A('Lewe interesy', 'Port – towar od marynarza (za dolary)', '1,5 h', self.a_marynarz,
          P('' if self.dolary >= 5 else 'potrzebujesz dolarów', self._w_godz(10, 21), self._w_czas(1.5), self._pierw('marynarz')))
    elif m == 'Katowice':
        A('Miasto', 'Spodek – mecz albo koncert', '3 h', lambda: self.a_zwiedzanie(
            'Spodek pełen ludzi, bilety od konika pod halą. Trybuny ryczą, ktoś obok ma termos z czymś mocniejszym.',
            3, 25, 12), P(self._w_godz(16, 22), self._w_czas(3)))
        A('Zakupy', 'Sklep górniczy przy kopalni – mięso bez kolejki', '1 h', self.a_sklep_gorniczy,
          P(self._w_godz(10, 18), self._w_czas(1), self._pierw('gorniczy')))
    elif m == 'Radom':
        A('Zakupy', 'Sklep firmowy „Radoskór” – buty prosto z fabryki', '1 h', self.a_radoskor,
          P(self._w_godz(10, 18), self._w_czas(1), self._pierw('radoskor')))
        A('Miasto', 'Spacer ulicą Żeromskiego', '1,5 h', lambda: self.a_zwiedzanie(
            'Ulica Żeromskiego, cukiernia, kino „Hel”. Miasto pamięta Czerwiec ’76, choć nikt o tym głośno nie mówi.',
            1.5, 0, 5), P(self._w_czas(1.5)))


def a_zwiedzanie(self, txt, czas, koszt, nastroj):
    k = self.zaokr(koszt * self.idx_cen)
    if k and self.gotowka < k:
        self.log('Nie stać Cię na bilety. Oglądasz z zewnątrz.', 'zly')
        self.uplyw(0.5)
        return
    self.uplyw(czas)
    if k:
        self.gotowka_zmien(-k)
    self.nastroj += nastroj
    self.stat['zwiedzanie'] = self.stat.get('zwiedzanie', 0) + 1
    self.log(txt + (f' ({zl(k)})' if k else ''), 'dobry')


def a_pomnik(self):
    self.uplyw(1)
    self.nastroj += 4
    self.opozycja += 2
    self.sb += 1.5
    self.log('Trzy krzyże z kotwicami, 42 metry stali. Ludzie zapalają znicze, ktoś cicho śpiewa. '
             'Tajniak z aparatem udaje turystę.', 'event')


def a_kuzyn(self):
    self.uplyw(1)
    dar = next((g for g in ('wodka', 'wyborowa', 'bimber', 'kawa', 'czekolada') if self.ile(g) >= 1), None)
    if dar:
        self.zabierz(dar)
        self.log(f'Kuzyn rozkłada polówkę w dużym pokoju. Za {TOWARY[dar]["n"]} – nocleg i śniadanie.', 'dobry')
    else:
        self.log('Przychodzisz z pustymi rękami. Kuzynowa krzywo patrzy, ale polówkę rozkłada.', 'info')
        self.znajomosci -= 1
    self.nocleg_rodzina = True
    self.nastroj += 3


def a_marynarz(self):
    self._ustaw_cd('marynarz', 3)
    oferty = [('p_jeansy', 1), ('marlboro', 5), ('p_kawa', 3), ('p_guma', 10), ('p_whisky', 1), ('towar_zach', 2)]
    opcje, ceny = [], []
    for tid, n in oferty:
        c = round(self.cena(tid, 'pewex')[1] * n * 0.7, 2) if tid != 'towar_zach' else round(6.0 * n, 2)
        ceny.append(c)
        opcje.append(f'{TOWARY[tid]["n"]} × {n} – {usd(c)}')
    opcje.append('Nic nie biorę')
    self.uplyw(1.5)
    i = self.ui.wybor('Port – towar od marynarza',
                      'Pod bramą portu marynarz w kurtce „Made in Hong Kong” otwiera torbę: „Wszystko z Hamburga, '
                      'taniej niż w Peweksie. Tylko szybko, bo WOP się kręci”.', opcje)
    if i >= len(oferty):
        self.log('Odchodzisz. Marynarz spluwa i szuka następnego frajera.', 'info')
        return
    tid, n = oferty[i]
    if self.dolary < ceny[i]:
        self.log('Za mało dolarów. Marynarz wzrusza ramionami.', 'zly')
        return
    self.dolary = round(self.dolary - ceny[i], 2)
    if random.random() < 0.12:
        self.sb += 3
        self.log('Patrol WOP! Marynarz zwiewa z towarem i Twoimi dolarami. Zostajesz z niczym.', 'zly')
        self.nastroj -= 8
        return
    if tid == 'p_jeansy' and 'p_jeansy' not in self.trwale:
        self.trwale.append('p_jeansy')
    else:
        self.dodaj(tid, n)
    self.nastroj += 5
    self.log(f'Interes ubity: {TOWARY[tid]["n"]} × {n} za {usd(ceny[i])}. W domu pójdzie z zyskiem.', 'dobry')


def a_sklep_gorniczy(self):
    self._ustaw_cd('gorniczy', 7)
    self.uplyw(1)
    koszt = self.zaokr((self.cena('mieso', 'spozywczy')[1] * 2 + self.cena('kielbasa', 'spozywczy')[1] * 2) * 1.4)
    if self.gornik or self.znajomosci >= 20 or random.random() < 0.5:
        if self.gotowka < koszt:
            self.log('Mięso jest, ale Ciebie nie stać.', 'zly')
            return
        self.gotowka_zmien(-koszt)
        self.dodaj('mieso', 2)
        self.dodaj('kielbasa', 2)
        self.nastroj += 4
        self.log(f'Sklep dla górników: 2 kg mięsa i 2 kg kiełbasy bez kolejki ({zl(koszt)}). Śląsk ma swoje przywileje.', 'dobry')
    else:
        self.log('Ekspedientka: „Tu tylko dla górników, legitymacja proszę”. Odchodzisz z niczym.', 'zly')


def a_radoskor(self):
    self._ustaw_cd('radoskor', 60)
    self.uplyw(1)
    k = self.zaokr(380 * self.idx_cen)
    if self.gotowka < k:
        self.log('Buty piękne, ale nie na Twoją kieszeń.', 'zly')
        return
    self.gotowka_zmien(-k)
    self.nastroj += 6
    self.zdrowie += 1
    self.log(f'Skórzane buty prosto z fabryki „Radoskór” za {zl(k)}. Na lata – w kolejce w Warszawie stałoby się tydzień.', 'dobry')


import re
# ------------------------------------------------------------------ nakładki na silnik
_stare_init = Gra.__init__
_stare_akcje = Gra.akcje
_stare_rozpocznij = Gra._rozpocznij_dzien
_stare_nastepny = Gra.nastepny_dzien
_stare_p_towaru = Gra._p_towaru
_stare_mn = Gra.mn_kolejki


def _init(self, *a, **k):
    _stare_init(self, *a, **k)
    self.w_podrozy = None
    self.nocleg_rodzina = False


def _akcje(self):
    L = _stare_akcje(self)
    m = getattr(self, 'w_podrozy', None)
    if m:
        for a in L:
            if not a['ok']:
                continue
            n = a['nazwa']
            if ((a['zak'] == 'Dom' and not re.match('Rzuć|Zapal|Zażyj', n)) or a['zak'] in ('Praca', 'Wyjazdy')
                    or (a['zak'] == 'Urzędy' and not re.search('PKO|Lotk|Pewex|Giełda|Przychodnia', n))
                    or (a['zak'] == 'Zakupy' and re.match('Apel|Wyprawa', n))
                    or (a['zak'] == 'Miasto' and re.match('Randka|Oświadczyny|Wesele|Odwiedź', n))):
                a['ok'], a['powod'] = False, f'jesteś {_MIEJSC_W[m]}'
    P = self._pierw

    def A(zak, nazwa, czas, fn, powod=''):
        L.append(dict(zak=zak, nazwa=nazwa, czas=czas, fn=fn, ok=not powod, powod=powod))

    skad = _gdzie(self)
    blok = _blokada_podrozy(self)
    cele = [self.miasto] if m else [c for c in MIASTA if c != self.miasto]
    for cel in cele:
        cz = _czas_jazdy(skad, cel)
        cena = _bilet(self, skad, cel)
        nazwa = (f'Powrót pociągiem do {_MIEJSC[cel]}' if m else f'Pociąg do {_MIEJSC[cel]}')
        A('Wyjazdy', nazwa, f'{h_txt(cz)} h • {zl(cena)}', lambda c=cel: self.a_podroz(c),
          P(blok, '' if self.godzina + cz <= KONIEC_DNIA + 1 else 'ostatni pociąg już odjechał',
            '' if self.gotowka >= cena else 'brakuje na bilet'))
        cn = cena + self.zaokr(55 * self.idx_cen)
        A('Wyjazdy', f'Nocny z kuszetką {"do domu" if m else "do " + _MIEJSC[cel]}', f'noc w pociągu • {zl(cn)}',
          lambda c=cel: self.a_podroz(c, True),
          P(blok, '' if self.godzina >= 18 else 'nocne odjeżdżają wieczorem', '' if self.gotowka >= cn else 'brakuje na bilet'))
    if m:
        for c in MIASTA:
            if c not in (m, self.miasto):
                cz, cena = _czas_jazdy(m, c), _bilet(self, m, c)
                A('Wyjazdy', f'Pociąg dalej – do {_MIEJSC[c]}', f'{h_txt(cz)} h • {zl(cena)}', lambda c=c: self.a_podroz(c),
                  P(blok, '' if self.godzina + cz <= KONIEC_DNIA + 1 else 'ostatni pociąg już odjechał',
                    '' if self.gotowka >= cena else 'brakuje na bilet'))
    _lokalne(self, A, P)
    return L


def _rozpocznij(self):
    _stare_rozpocznij(self)
    m = getattr(self, 'w_podrozy', None)
    if m and self.dzis_praca:
        self.reputacja -= 0.15
        self.zjedzone_dzis = max(0.0, self.zjedzone_dzis - 0.4)
        if self.urlop > 0:
            self.urlop -= 1
            self.dni_przepr -= 1
            self.dzis_praca = False
            self.godzina = 8.0
            self.log(f'Jesteś {_MIEJSC_W[m]}. Z budki na dworcu dzwonisz do kadr: urlop na żądanie '
                     f'(zostało {self.urlop} dni).', 'info')
        else:
            self.log(f'Jesteś {_MIEJSC_W[m]}, a urlopu już nie masz. W zakładzie wpisują „nn”.', 'zly')
            self.a_wagary()


def _nastepny(self):
    m = getattr(self, 'w_podrozy', None)
    if m and not self.nieobecny:
        if getattr(self, 'nocleg_rodzina', False):
            self.log('Noc na polówce u rodziny. Śniadanie: chleb ze smalcem i herbata z cytryną.', 'info')
        else:
            k = self.zaokr(45 * self.idx_cen)
            if self.gotowka >= k:
                self.gotowka_zmien(-k)
                self.log(f'Nocleg w hotelu robotniczym – pokój czteroosobowy, ręcznik jak papier ścierny ({zl(k)}).', 'info')
            else:
                self.zdrowie -= 3
                self.nastroj -= 5
                self.log('Nie stać Cię na hotel – noc na ławce w poczekalni dworca. SOK budzi co dwie godziny.', 'zly')
        self.nocleg_rodzina = False
    _stare_nastepny(self)


def _p_towaru(self, sid, tid, pb):
    pp = _stare_p_towaru(self, sid, tid, pb)
    m = getattr(self, 'w_podrozy', None)
    if not m or pp <= 0 or sid in ('bazar', 'pewex'):
        return pp
    t = TOWARY[tid]
    if m == 'Warszawa':
        pp = min(0.97, pp * 1.3 + 0.05)
    elif m == 'Gdańsk' and (sid == 'rybny' or tid in ('sledz', 'mintaj')):
        pp = min(0.97, pp * 1.6 + 0.1)
    elif m == 'Katowice' and t.get('miesne'):
        pp = min(0.97, pp * 1.35 + 0.05)
    return pp


def _mn(self):
    v = _stare_mn(self)
    return v * 1.25 if getattr(self, 'w_podrozy', None) == 'Warszawa' else v


Gra.__init__ = _init
Gra.akcje = _akcje
Gra._rozpocznij_dzien = _rozpocznij
Gra.nastepny_dzien = _nastepny
Gra._p_towaru = _p_towaru
Gra.mn_kolejki = _mn
for _n, _f in [('a_podroz', a_podroz), ('a_zwiedzanie', a_zwiedzanie), ('a_pomnik', a_pomnik), ('a_kuzyn', a_kuzyn),
               ('a_marynarz', a_marynarz), ('a_sklep_gorniczy', a_sklep_gorniczy), ('a_radoskor', a_radoskor)]:
    setattr(Gra, _n, _f)
# =====================================================================
#  MILICJA OBYWATELSKA – patrole, legitymowanie, rozmowy, kolegium, dołek
# =====================================================================

_GODZ_MILICYJNA = (D(1981, 12, 13), D(1982, 5, 1))     # 22:00–6:00 (zniesiona wiosną 1982)
_KONTRA = ['wodka', 'wyborowa', 'kawa', 'p_kawa', 'marlboro', 'carmen', 'p_whisky', 'p_jeansy', 'b_jeansy']

_DOWCIPY_MO = [
    'Dlaczego milicjanci chodzą parami? Bo jeden umie czytać, a drugi pisać.',
    'Milicjant kupił dwie książki. Kolega pyta: „Po co ci druga?”. „Pierwszą już mam”.',
    'Dlaczego radiowozy mają na dachu niebieskie koguty? Żeby milicjant wiedział, gdzie jest góra.',
    'Ilu milicjantów trzeba do wkręcenia żarówki? Trzech: jeden trzyma, dwóch kręci stołem.',
]
_DROGA = [
    '„Prosto, za kioskiem w lewo, obywatelu. A po co tam idziecie?” – patrzy podejrzliwie.',
    '„Tam, gdzie kolejka. Zawsze tam, gdzie kolejka” – śmieje się drugi milicjant.',
    '„A skąd ja mam wiedzieć? My nie z tej dzielnicy” – wzrusza ramionami sierżant.',
]
_PLOTKI_MO = [
    '„Słyszałem, że jutro rano rzucą mięso w mięsnym. Ale ja wam nic nie mówiłem”.',
    '„Uważajcie przy bazarze, kontrola skarbowa robi obławę na spekulantów”.',
    '„Na dworcu złapaliśmy wczoraj cinkciarza z tysiącem dolarów. Ładny był zegarek”.',
    '„Nie łaźcie wieczorem koło garaży. Tam się dzieją rzeczy” – mruga sierżant.',
]


def _mo_init(self):
    self.mo_poszukiwany = getattr(self, 'mo_poszukiwany', 0)        # dzień, do którego „poszukiwany”
    self.mo_wypil = getattr(self, 'mo_wypil', 0)                    # dzień ostatniej flaszki
    self.mo_notowany = getattr(self, 'mo_notowany', 0)              # ile razy na kolegium / w dołku
    self.mo_donosy = getattr(self, 'mo_donosy', 0)


_init_mo = Gra.__init__
def _gra_init_mo(self, *a, **k):
    _init_mo(self, *a, **k)
    _mo_init(self)
Gra.__init__ = _gra_init_mo

_flaszka_mo = Gra.a_flaszka
def _a_flaszka_mo(self):
    _mo_init(self)
    self.mo_wypil = self.dzien
    return _flaszka_mo(self)
Gra.a_flaszka = _a_flaszka_mo


def _mo_godz_milicyjna(self):
    return _GODZ_MILICYJNA[0] <= self.dzien < _GODZ_MILICYJNA[1] and (self.godzina >= 22 or self.godzina < 6)


def _mo_pijany(self):
    _mo_init(self)
    return self.mo_wypil == self.dzien


def _mo_kontrabanda(self):
    """Co nielegalnego masz przy sobie: [(klucz, opis, waga)] – najcięższe najpierw."""
    L = []
    if self.ile('bibula') >= 1:
        L.append(('bibula', f'{int(self.ile("bibula"))} egz. bibuły (wydawnictwa drugiego obiegu)', 5))
    if self.ile('material') >= 1:
        L.append(('material', 'materiał „wyniesiony” z zakładu – mienie społeczne', 4))
    if self.dolary >= 20:
        L.append(('dolary', f'{usd(self.dolary)} w zielonych – „nielegalny obrót dewizami”', 3))
    if self.ile('bimber') >= 1:
        L.append(('bimber', f'{int(self.ile("bimber"))} but. bimbru', 2))
    if self.ile('towar_zach') >= 2:
        L.append(('przemyt', 'towar z zagranicy w ilości „handlowej”', 2))
    if sum(self.ile(t) for t in _KONTRA) >= 8:
        L.append(('spekulacja', 'towar deficytowy w ilości wskazującej na spekulację', 2))
    return sorted(L, key=lambda x: -x[2])


def _mo_ryzyko(self):
    """0–100: jak bardzo patrol jest Tobą zainteresowany (dla świata 3D)."""
    _mo_init(self)
    r = 12 + (18 if self.stan_wojenny else 0) + self.sb / 4 + self.opozycja / 8
    if _mo_pijany(self):
        r += 25
    if self.godzina >= 20 or self.godzina < 6:
        r += 10
    if self.mo_poszukiwany >= self.dzien:
        r += 40
    if _mo_godz_milicyjna(self):
        r = 100
    if self.partia:
        r -= 8
    return int(max(3, min(100, r)))


def _mo_grzywna(self, kwota, za):
    """Kolegium ds. wykroczeń – płacisz z kieszeni, potem z PKO, a jak brak – zamiana na areszt."""
    _mo_init(self)
    self.mo_notowany += 1
    kw = self.zaokr(kwota)
    z_kieszeni = min(self.gotowka, kw)
    self.gotowka_zmien(-z_kieszeni)
    reszta = kw - z_kieszeni
    if reszta > 0 and self.pko >= reszta:
        self.pko = round(self.pko - reszta, 2)
        reszta = 0
    if reszta > 0:
        dni = min(14, max(2, int(reszta / (60 * self.idx_cen))))
        self.log(f'Kolegium ds. wykroczeń ({za}): grzywna {zl(kw)}. Nie masz z czego zapłacić – zamiana na '
                 f'{dni} dni aresztu.', 'zly')
        _mo_dolek(self, dni, cicho=True)
    else:
        self.log(f'Kolegium ds. wykroczeń ({za}): grzywna {zl(kw)}. Pismo idzie do zakładu pracy.', 'zly')
    self.reputacja -= 4


def _mo_mandat(self, kwota, za):
    kw = self.zaokr(kwota)
    self.gotowka_zmien(-min(self.gotowka, kw))
    self.log(f'Mandat karny: {zl(kw)} ({za}).', 'zly')


def _mo_konfiskata(self, klucze):
    for k in klucze:
        if k == 'dolary':
            self.dolary = 0.0
        elif k == 'spekulacja':
            for t in _KONTRA:
                if self.ile(t) > 2:
                    self.zabierz(t, self.ile(t) - 2)
        elif k == 'przemyt':
            self.zabierz('towar_zach', self.ile('towar_zach'))
        elif self.ile(k):
            self.zabierz(k, self.ile(k))


def _mo_dolek(self, dni=2, cicho=False):
    _mo_init(self)
    self.mo_notowany += 1
    self.nastroj -= 10
    self.zdrowie -= 3
    if not cicho:
        self.log(f'Komenda MO: {48 * dni // 2} godzin w izbie zatrzymań („dołek”). Prycza, smród, '
                 f'kubek zimnej kawy zbożowej i przesłuchanie o trzeciej w nocy.', 'zly')
    self.przewin(dni, 'areszt')


def _mo_izba(self):
    _mo_init(self)
    k = self.zaokr(1200 * self.idx_cen)
    self.gotowka_zmien(-min(self.gotowka, k))
    self.reputacja -= 8
    self.nastroj -= 12
    self.stat['izba'] = self.stat.get('izba', 0) + 1
    self.godzina = KONIEC_DNIA
    self.log(f'Suka zabiera Cię do izby wytrzeźwień. Zimny prysznic, prześcieradło i rachunek za „pobyt”: '
             f'{zl(k)}. Pismo pójdzie do zakładu pracy.', 'zly')


def _mo_ucieczka(self, wsp=1.0):
    p = (0.22 + max(0, self.zdrowie) / 260 - (0.18 if _mo_pijany(self) else 0)) * wsp
    if random.random() < p:
        _mo_init(self)
        self.mo_poszukiwany = self.dzien + 10
        self.nastroj += 4
        self.zdrowie -= 2
        self.uplyw(0.5)
        self.log('Rzucasz się do ucieczki – przez podwórko, między garażami, przez dziurę w płocie. '
                 'Gwizdki milkną. Udało się! Ale przez kilka dni lepiej nie rzucać się w oczy.', 'dobry')
        return True
    self.zdrowie -= 12
    self.nastroj -= 8
    self.sb += 3
    self.log('Nie zdążasz dobiec do bramy – milicjant podcina Cię pałką. Lądujesz w suce z rękami na plecach.', 'zly')
    return False


def _mo_lapowka(self, powaga, opis):
    """Próba „dogadania się”. Zwraca True (puścili), False (odmowa), None (zrezygnowałeś)."""
    if self.gotowka < 50 and self.dolary < 5:
        self.ui.info('Kieszenie puste', 'Sięgasz do kieszeni… pusto. Milicjant patrzy z politowaniem.')
        return None
    kw = [self.zaokr(100 * self.idx_cen), self.zaokr(300 * self.idx_cen), self.zaokr(800 * self.idx_cen)]
    opcje, wart = [], []
    for k in kw:
        if self.gotowka >= k:
            opcje.append(f'Wsuwam {zl(k)} do dowodu'); wart.append(('zl', k))
    if self.dolary >= 10:
        opcje.append('Wsuwam 10 $ do dowodu'); wart.append(('usd', 10))
    opcje.append('Jednak nie')
    i = self.ui.wybor('„Może się jakoś dogadamy, panie władzo?”',
                      f'Sierżant rozgląda się na boki. Kapral udaje, że ogląda wystawę. Sprawa: {opis}.', opcje)
    if i >= len(wart):
        return None
    wal, k = wart[i]
    sila = (k / (60 * self.idx_cen) if wal == 'zl' else 10 * 1.2) / (powaga + 1)
    p = min(0.9, 0.15 + sila * 0.18) * (0.25 if powaga >= 5 else 1) * (0.6 if self.stan_wojenny else 1)
    if wal == 'zl':
        self.gotowka_zmien(-k)
    else:
        self.dolary -= 10
    if random.random() < p:
        self.log(f'Banknot znika w kieszeni munduru. „No dobrze, obywatelu, tym razem pouczenie. Ale ja was zapamiętam”. '
                 f'Łapówka: {zl(k) if wal == "zl" else "10 $"}.', 'info')
        return True
    self.log('„Przekupstwo funkcjonariusza?!” – sierżant chowa pieniądze jako „dowód rzeczowy”. Robi się bardzo źle.', 'zly')
    return False


def _mo_wyrok(self, kontr, przyznal=False):
    """Konsekwencje znalezionej kontrabandy."""
    klucze = [k for k, _, _ in kontr]
    najg = kontr[0][0]
    _mo_konfiskata(self, klucze)
    if najg == 'bibula':
        self.sb += 15
        self.opozycja += 2
        self.log('Bibuła trafia do worka z dowodami, a Twoje nazwisko – do notatki dla SB.', 'zly')
        if self.stan_wojenny and random.random() < 0.5:
            _mo_dolek(self, 2)
        _mo_grzywna(self, 3000 * self.idx_cen * (0.7 if przyznal else 1), 'rozpowszechnianie nielegalnych wydawnictw')
    elif najg == 'material':
        self.reputacja -= 8
        _mo_grzywna(self, 1800 * self.idx_cen * (0.7 if przyznal else 1), 'kradzież mienia społecznego')
    elif najg == 'dolary':
        _mo_grzywna(self, 2000 * self.idx_cen * (0.7 if przyznal else 1), 'nielegalny obrót dewizami')
    elif najg == 'bimber':
        _mo_grzywna(self, 1500 * self.idx_cen * (0.6 if przyznal else 1), 'nielegalny wyrób spirytusu')
    else:
        _mo_grzywna(self, 2000 * self.idx_cen * (0.6 if przyznal else 1), 'spekulacja')


def _mo_rewizja(self, zlosc):
    kontr = _mo_kontrabanda(self)
    znalezione = [x for x in kontr if random.random() < 0.75]
    if not znalezione:
        self.ui.info('Rewizja', 'Milicjant przetrząsa torbę: chleb, gazeta, siatka z cebulą. Nic. '
                     '„Dobra, idźcie, obywatelu. I nie stójcie tak po ulicach”.')
        self.log('Rewizja na ulicy – nic nie znaleźli.', 'info')
        return
    lista = '\n'.join('• ' + o for _, o, _ in znalezione)
    i = self.ui.wybor('Rewizja', f'Milicjant wyjmuje z torby:\n{lista}\n\n„No proszę, proszę. Co to jest, obywatelu?”',
                      ['Przyznaję się – to dla rodziny, na imieniny', '„Może się jakoś dogadamy?” (łapówka)',
                       '„To nie moje! Ktoś mi podrzucił!”', 'Wyrywam torbę i uciekam'])
    if i == 0:
        self.log('Przyznajesz się. Sierżant pisze protokół, kapral liczy butelki.', 'info')
        _mo_wyrok(self, znalezione, przyznal=True)
    elif i == 1:
        r = _mo_lapowka(self, znalezione[0][2] + zlosc, znalezione[0][1])
        if r:
            if znalezione[0][0] in ('dolary', 'spekulacja', 'bimber'):
                self.log('Część „dowodów” i tak znika – sierżant zabiera dwie flaszki „do analizy”.', 'info')
                for t in ('bimber', 'wodka', 'wyborowa'):
                    if self.ile(t) >= 1:
                        self.zabierz(t, 1)
            return
        if r is False:
            _mo_dolek(self, 2)
        _mo_wyrok(self, znalezione)
    elif i == 2:
        if random.random() < 0.12 + self.znajomosci / 400:
            self.log('Sierżant długo patrzy Ci w oczy… „Dobra, zabieramy to, a wy znikajcie”. Konfiskata bez protokołu.', 'info')
            _mo_konfiskata(self, [k for k, _, _ in znalezione])
        else:
            self.log('„Podrzucił?! A dowód też wam podrzucił?”. Kłamstwo tylko pogarsza sprawę.', 'zly')
            _mo_dolek(self, 2)
            _mo_wyrok(self, znalezione)
    else:
        if not _mo_ucieczka(self, 0.8):
            _mo_dolek(self, 2)
            _mo_wyrok(self, znalezione)
        else:
            _mo_konfiskata(self, [k for k, _, _ in znalezione if k != 'dolary'])
            self.log('Torbę z towarem musisz porzucić w krzakach.', 'zly')


def _mo_legitymowanie(self, skad='patrol'):
    """Zatrzymanie przez patrol MO – rozmowa z wyborami."""
    _mo_init(self)
    if self.nieobecny:
        return
    pij, godz = _mo_pijany(self), _mo_godz_milicyjna(self)
    obyw = self.p('Obywatelu', 'Obywatelko')
    if godz:
        wstep = (f'Z bramy wyłania się patrol: milicjant i żołnierz z kałasznikowem. „{obyw}, godzina milicyjna! '
                 f'Przepustka jest?”. Latarka świeci Ci prosto w oczy.')
    elif skad == 'nysa':
        wstep = ('Przy krawężniku z piskiem hamuje niebiesko-biała Nysa. Wysiada dwóch milicjantów w czapkach '
                 f'z orzełkiem: „{obyw}, kontrola. Dowód osobisty proszę”.')
    else:
        wstep = (f'Dwóch milicjantów w szarych płaszczach zagradza Ci chodnik. Sierżant salutuje niedbale: '
                 f'„Sierżant Kowalczyk, MO. {obyw}, dowód osobisty poproszę”.')
    if pij:
        wstep += '\n\nKapral pociąga nosem: „Czuć coś, prawda, sierżancie?”.'
    if self.mo_poszukiwany >= self.dzien:
        wstep += '\n\nMłodszy milicjant przygląda Ci się uważnie, jakby skądś Cię znał…'
    opcje = ['Grzecznie podaję dowód osobisty', '„A o co chodzi, panie władzo?” (pyskuję)', 'Rzucam się do ucieczki']
    if self.partia:
        opcje.insert(1, 'Pokazuję legitymację partyjną PZPR')
    i = self.ui.wybor('Legitymowanie – patrol MO', wstep, opcje)
    akcja = opcje[i]
    zlosc = 0
    if akcja.startswith('Pokazuję legitymację'):
        if not godz and random.random() < 0.75:
            self.log('Sierżant prostuje się: „Przepraszam, towarzyszu. Rutynowa kontrola. Miłego dnia”.', 'dobry')
            return
        self.log('„Partia partią, a przepisy przepisami, towarzyszu”. Sierżant i tak bierze dowód.', 'info')
    elif akcja.startswith('„A o co'):
        zlosc = 2
        if random.random() < 0.45:
            _mo_mandat(self, 300 * self.idx_cen, 'niestosowne zachowanie wobec funkcjonariusza')
        self.log('„Mądrala się znalazł!” – sierżant czerwienieje. Teraz już na pewno sprawdzą wszystko.', 'zly')
    elif akcja.startswith('Rzucam'):
        if _mo_ucieczka(self):
            return
        _mo_dolek(self, 2)
        _mo_grzywna(self, 1500 * self.idx_cen, 'ucieczka przed kontrolą, czynna napaść… „i co tam jeszcze wpiszemy”')
        _mo_konfiskata(self, [k for k, _, _ in _mo_kontrabanda(self)])
        return
    # --- dowód w ręku milicjanta
    if self.mo_poszukiwany >= self.dzien and random.random() < 0.6:
        self.ui.info('„A, to wy!”', 'Sierżant porównuje dowód z kartką w notesie. „To wy nam niedawno zwialiście. '
                     'No to teraz pojedziemy na komendę”.')
        self.mo_poszukiwany = 0
        _mo_dolek(self, 2)
        _mo_grzywna(self, 1200 * self.idx_cen, 'ucieczka przed kontrolą')
        return
    if godz:
        i = self.ui.wybor('Godzina milicyjna', 'Przepustki nie masz. „No to co, obywatelu, jedziemy na komendę?”',
                          ['Tłumaczę, że wracam z drugiej zmiany', '„Może się jakoś dogadamy?” (łapówka)', 'Uciekam przez podwórka'])
        if i == 0 and random.random() < 0.35 + (0.25 if self.dzis_praca else 0):
            self.log('Żołnierz kiwa głową: „Prosto do domu. Jak was jeszcze raz zobaczę – dołek”.', 'info')
            return
        if i == 1:
            r = _mo_lapowka(self, 3, 'naruszenie godziny milicyjnej')
            if r:
                return
        elif i == 2:
            if _mo_ucieczka(self, 0.7):
                return
        _mo_dolek(self, 2)
        _mo_grzywna(self, 2500 * self.idx_cen, 'naruszenie godziny milicyjnej')
        return
    if pij:
        i = self.ui.wybor('„Obywatel pił?”', 'Sierżant każe Ci chuchnąć i przejść po krawężniku.',
                          ['Idę po krawężniku najprościej, jak umiem', '„Ja? Jedno piwko, panie władzo…”',
                           '„Może się jakoś dogadamy?” (łapówka)'])
        if i == 0 and random.random() < 0.4:
            self.log('Jakimś cudem przechodzisz po krawężniku. „Do domu, obywatelu, i to już!”.', 'info')
            return
        if i == 2:
            r = _mo_lapowka(self, 1, 'nietrzeźwość w miejscu publicznym')
            if r:
                return
        elif i == 1 and random.random() < 0.15:
            _mo_mandat(self, 200 * self.idx_cen, 'zakłócanie porządku')
            return
        _mo_izba(self)
        return
    # --- rewizja?
    p_rew = 0.25 + zlosc * 0.2 + self.sb / 200 + (0.2 if self.stan_wojenny else 0)
    if random.random() < p_rew:
        _mo_rewizja(self, zlosc)
        return
    self.uplyw(0.25)
    self.log('Sierżant spisuje dane do notesu, oddaje dowód: „Można iść”. Serce wali jak młot.', 'info')


def _mo_rozmowa(self):
    """Sam zagadujesz do milicjanta."""
    _mo_init(self)
    if _mo_pijany(self) or _mo_godz_milicyjna(self):
        return _mo_legitymowanie(self)
    opcje = ['Pytam o drogę', 'Pytam, co słychać na mieście', 'Opowiadam dowcip o milicjantach',
             'Zgłaszam, że sąsiad pędzi bimber (donos)', 'Pytam, czy przyjmują do milicji', 'Nic, tylko mówię „dzień dobry”']
    i = self.ui.wybor('Rozmowa z milicjantem',
                      'Dwóch milicjantów stoi przy krawężniku. Sierżant wsadził kciuki za pas, kapral żuje zapałkę. '
                      '„Słucham, obywatelu?”', opcje)
    self.uplyw(0.25)
    if i == 0:
        self.log('Milicjant o drogę: ' + random.choice(_DROGA), 'info')
        if random.random() < 0.15:
            return _mo_legitymowanie(self)
    elif i == 1:
        self.log('Sierżant ścisza głos: ' + random.choice(_PLOTKI_MO), 'info')
        self.znajomosci += 1
    elif i == 2:
        d = random.choice(_DOWCIPY_MO)
        r = random.random()
        if r < 0.3:
            self.nastroj += 5; self.znajomosci += 2
            self.log(f'Opowiadasz: „{d}”. Kapral parska śmiechem, sierżant udaje, że nie słyszał. Uff.', 'dobry')
        elif r < 0.75:
            self.log(f'Opowiadasz: „{d}”. Cisza. Sierżant wyciąga bloczek mandatowy.', 'zly')
            _mo_mandat(self, 400 * self.idx_cen, 'znieważenie funkcjonariusza na służbie')
        else:
            self.log(f'Opowiadasz: „{d}”. „Ach tak? To poproszę dowód, dowcipnisiu”.', 'zly')
            return _mo_legitymowanie(self)
    elif i == 3:
        j = self.ui.wybor('Donos', 'Sierżant wyjmuje notes: „Nazwisko sąsiada? Numer mieszkania?”. Kapral patrzy na Ciebie z ukosa.',
                          ['Podaję nazwisko i numer mieszkania', 'Rozmyślam się – „może mi się wydawało”'])
        if j == 0:
            self.mo_donosy += 1
            self.sb -= 3; self.reputacja -= 4; self.nastroj -= 6
            self.log('Sierżant notuje. Za tydzień u sąsiada będzie nalot – a na klatce szybko wszyscy zgadną, kto doniósł.', 'zly')
        else:
            self.log('„No to po co zawracacie głowę?” – milicjant chowa notes.', 'info')
    elif i == 4:
        self.log('„Do milicji zawsze przyjmiemy! Mieszkanie służbowe, przydział na mięso, mundur za darmo. '
                 'Tylko po wojsku i z dobrą opinią z zakładu” – zachęca sierżant.', 'info')
    else:
        self.log('„Dzień dobry, panie władzo”. Milicjant dotyka daszka czapki. Idziesz dalej.', 'info')

# =====================================================================
#  MOST DLA PRZEGLĄDARKI (Pyodide) – dialogi przez powtórne odtwarzanie
# =====================================================================
import copy as _copy
import json as _json
import math as _math
import traceback as _tb


class Potrzeba(Exception):
    def __init__(self, pyt):
        super().__init__('potrzeba odpowiedzi')
        self.pyt = pyt


class WebUI:
    """Silnik zadaje pytanie -> wyjątek; JS pokazuje okno, a akcja jest
    odtwarzana od zapisanego stanu z podanymi już odpowiedziami."""
    def __init__(self):
        self.odp = []
        self.i = 0

    def __deepcopy__(self, memo):
        return self

    def _daj(self, pyt):
        if self.i < len(self.odp):
            v = self.odp[self.i]
            self.i += 1
            return v
        raise Potrzeba(pyt)

    def wybor(self, tytul, tekst, opcje):
        v = self._daj({'typ': 'wybor', 'tytul': tytul, 'tekst': tekst, 'opcje': [str(o) for o in opcje]})
        return int(v)

    def info(self, tytul, tekst):
        self._daj({'typ': 'wybor', 'tytul': tytul, 'tekst': tekst, 'opcje': ['OK']})

    def liczba(self, tytul, tekst, mn, mx):
        if mx < mn:
            return None
        v = self._daj({'typ': 'liczba', 'tytul': tytul, 'tekst': tekst, 'min': int(mn), 'max': int(mx)})
        return None if v is None else int(v)

    def sklep(self, gra, sesja):
        gra.web_sesja = sesja


UI = WebUI()
G = None
_SNAP = None
_CEL = None
_DZIENNIK = []          # wpisy do pokazania w JS: (godz, tekst, tag)


def _zbierz_log():
    if G is None:
        return
    for txt, tag in G.dziennik_nowe:
        _DZIENNIK.append([godz_txt(min(G.godzina, 23.99)), txt, tag])
    G.dziennik_nowe.clear()


def nowa_gra(imie, plec, miasto, palacz):
    global G
    random.seed()
    G = Gra(imie=imie or 'Jan Kowalski', plec=plec, miasto=miasto, palacz=bool(palacz), ui=UI)
    G.web_sesja = None
    _DZIENNIK.clear()
    return MIASTA[miasto]['opis']


_MAX_ZAPIS = 2_000_000          # znaków – prawdziwy zapis ma kilkadziesiąt KB


def _czysty(v, gl=0):
    """Czy wartość z zapisu to „zwykłe dane” (bez NaN/nieskończoności, rozsądnej wielkości)."""
    if gl > 8:
        return False
    if v is None or isinstance(v, bool):
        return True
    if isinstance(v, (int, float)):
        return _math.isfinite(v) and abs(v) < 1e15
    if isinstance(v, str):
        return len(v) <= 4000
    if isinstance(v, list):
        return len(v) <= 20000 and all(_czysty(x, gl + 1) for x in v)
    if isinstance(v, dict):
        return len(v) <= 20000 and all(isinstance(k, str) and len(k) <= 200 and _czysty(x, gl + 1) for k, x in v.items())
    return False


def _sprawdz_zapis(st):
    if not isinstance(st, dict):
        raise ValueError('to nie jest zapis gry')
    wzor = Gra(ui=BotUI()).__dict__
    czyste = {}
    for k, v in st.items():
        if not isinstance(k, str) or k.startswith('__') or k in ('ui', 'dziennik_nowe', 'web_sesja') or hasattr(Gra, k):
            continue                                   # pole nadpisujące metodę klasy albo wewnętrzne – pomijamy
        if not _czysty(v):
            raise ValueError(f'nieprawidłowe pole „{k[:30]}”')
        d = wzor.get(k, None)
        if k in wzor and d is not None:
            if isinstance(d, bool):
                ok = isinstance(v, bool)
            elif isinstance(d, (int, float)):
                ok = isinstance(v, (int, float)) and not isinstance(v, bool)
            elif isinstance(d, str):
                ok = isinstance(v, str)
            elif isinstance(d, list):
                ok = isinstance(v, list)
            elif isinstance(d, dict):
                ok = isinstance(v, dict)
                if ok and d and all(isinstance(x, (int, float)) and not isinstance(x, bool) for x in d.values()):
                    ok = all(isinstance(x, (int, float)) and not isinstance(x, bool) for x in v.values())
            else:
                ok = True
            if not ok:
                raise ValueError(f'pole „{k}” ma zły typ')
        czyste[k] = v
    if czyste.get('miasto') not in MIASTA or czyste.get('w_podrozy') not in (None, *MIASTA) or czyste.get('plec') not in ('M', 'K'):
        raise ValueError('nieznane miasto lub płeć')
    if not isinstance(czyste.get('imie'), str) or not (0 < len(czyste['imie']) <= 40):
        raise ValueError('nieprawidłowe imię')
    return czyste


def wczytaj(txt):
    """Wczytuje zapis tylko wtedy, gdy jest poprawny i gra na nim działa – inaczej stara gra zostaje nietknięta."""
    global G
    if not isinstance(txt, str) or len(txt) > _MAX_ZAPIS:
        raise ValueError('zapis jest za duży albo pusty')
    try:
        st = _json.loads(txt)
    except (ValueError, RecursionError):
        raise ValueError('to nie jest poprawny zapis gry')
    st = _sprawdz_zapis(st)
    g = Gra.z_json(_json.dumps(st), UI)
    g.web_sesja = None
    # próba generalna na kopii: stan, lista spraw i jeden dzień gry
    los = random.getstate()
    try:
        proba = _copy.deepcopy(g)
        proba.ui = BotUI()
        data_txt(proba.dzien)
        proba.akcje()
        proba.nastepny_dzien()
        if not all(_math.isfinite(x) for x in (proba.gotowka, proba.dolary, proba.pko)):
            raise ValueError('liczby poza zakresem')
    except Exception as e:
        raise ValueError('zapis jest uszkodzony (' + type(e).__name__ + ')')
    finally:
        random.setstate(los)
    G = g
    _DZIENNIK.clear()
    G.log(f'Wczytano zapis gry: {data_txt(G.dzien)}.', 'event')
    return True


def zapisz():
    return G.do_json()


class _Pomin(Exception):
    pass


def _kwota(t):
    """Kwota z multiplayera: liczba skończona, 0–50 000 zł, zaokrąglona do groszy. Wszystko inne -> 0."""
    try:
        v = float(str(t)[:20])
    except ValueError:
        return 0.0
    if not _math.isfinite(v) or v <= 0:
        return 0.0
    return round(min(v, 50000.0), 2)


def _uruchom():
    global G
    G = _copy.deepcopy(_SNAP[0])
    random.setstate(_SNAP[1])
    G.ui = UI
    UI.i = 0
    znacznik = None
    try:
        typ = _CEL[0]
        if typ == 'akcja':
            lista = G.akcje()
            a = lista[_CEL[1]] if 0 <= _CEL[1] < len(lista) else None
            if a is None or a['nazwa'] != _CEL[2]:
                a = next((x for x in lista if x['nazwa'] == _CEL[2]), None)
            if a is None:
                G.log('Tej sprawy nie da się już teraz załatwić.', 'zly')
            elif not a['ok']:
                G.log(f'{a["nazwa"]}: {a["powod"]}.', 'zly')
            else:
                a['fn']()
        elif typ == 'potracenie':
            G.web_sesja = None
            _potracenie(_CEL[2])
        elif typ == 'milicja':
            G.web_sesja = None
            if _CEL[2] == 'rozmowa':
                _mo_rozmowa(G)
            else:
                _mo_legitymowanie(G, _CEL[2] or 'patrol')
        elif typ == 'mp_daj':
            G.web_sesja = None
            kw, _, komu = str(_CEL[2]).partition('|')
            kw = _kwota(kw)
            if kw <= 0:
                G.log('Nieprawidłowa kwota pożyczki.', 'zly')
            elif G.gotowka + 1e-9 < kw:
                G.log('Nie masz tyle w portfelu.', 'zly')
            else:
                G.gotowka_zmien(-kw)
                G.log(f'Pożyczasz {zl(kw)} – {komu[:30] or "koledze"}. „Oddam w pierwszy po wypłacie!”', 'info')
        elif typ == 'mp_dostan':
            G.web_sesja = None
            kw, _, od = str(_CEL[2]).partition('|')
            kw = _kwota(kw)
            if kw <= 0:
                raise _Pomin()
            G.gotowka_zmien(kw)
            G.log(f'{od[:30] or "Kolega"} pożycza Ci {zl(kw)}. Prawdziwy przyjaciel w biedzie!', 'dobry')
        elif typ == 'dzien':
            G.web_sesja = None
            G.nastepny_dzien()
            znacznik = f'— {data_txt(G.dzien)} —'
    except _Pomin:
        pass
    except Potrzeba as p:
        return _json.dumps({'pyt': p.pyt})
    except Exception as e:          # jedna akcja nie może wysypać gry
        _tb.print_exc()
        G.log(f'(Błąd programu: {e})', 'zly')
    try:
        # koniec gry / szpital może zadać pytanie (okienko) – obsłużone tak samo jak w akcji
        G._ogranicz()
        G._sprawdz_koniec()
    except Potrzeba as p:
        return _json.dumps({'pyt': p.pyt})
    if znacznik:
        _DZIENNIK.append(['', znacznik, 'data'])
    _zbierz_log()
    return _json.dumps({'gotowe': True})


_POJAZDY = {
    'maluch': ('Malucha', 'Kierowca Malucha wyskakuje: „Panie, jak pan łazi?! Pasy są dwadzieścia metrów dalej!”'),
    'polonez': ('Poloneza', 'Kierowca Poloneza, w skórzanej kurtce, klnie, że mu wgnieciesz maskę, a części nie dostanie do jesieni.'),
    'fiat125': ('Dużego Fiata', 'Taksówkarz z Dużego Fiata pomaga Ci wstać i od razu pyta, czy masz świadków.'),
    'syrena': ('Syreny', 'Syrena ledwo hamuje – „hamulce mam od tygodnia na zamówienie” – tłumaczy się starszy pan.'),
    'trabant': ('Trabanta', 'Trabant odbija Cię jak tektura. Kierowca z NRD-owskimi blachami nic nie rozumie i powtarza „Entschuldigung”.'),
    'nysa': ('Nysy', 'Z Nysy wysiada dwóch panów, patrzą na Ciebie i odjeżdżają, zanim ktokolwiek zapisze numer.'),
    'star': ('Stara', 'Ciężarowy Star nawet nie zwalnia – kierowca pewnie nic nie poczuł.'),
    'ikarus': ('Ikarusa MZK', 'Kierowca Ikarusa trąbi do ostatniej chwili. Pasażerowie przyklejają się do szyb.'),
}


def _potracenie(typ):
    g = G
    typ, _, ulica = str(typ).partition('|')
    ulica = ulica or 'ul. Świerczewskiego'
    naz, opis = _POJAZDY.get(typ, _POJAZDY['maluch'])
    ciezki = typ in ('ikarus', 'star', 'nysa')
    dni = random.randint(14, 26) if ciezki else random.randint(5, 11)
    rany = random.uniform(28, 42) if ciezki else random.uniform(14, 26)
    g.zdrowie -= rany
    g.nastroj -= 12
    wpadles = g.p('Wpadłeś', 'Wpadłaś')
    txt = (f'{wpadles} pod {naz} na jezdni – {ulica}. {opis}\n\n'
           f'Milicjant z drogówki spisuje protokół, a karetka – biała Nysa z czerwonym krzyżem – wiezie Cię '
           f'do szpitala wojewódzkiego. Diagnoza: ' +
           ('złamana noga, wstrząśnienie mózgu, żebra do wymiany. Ordynator kręci głową.' if ciezki else
            'stłuczenia, rozcięta głowa i podejrzenie pęknięcia kości. Gips i obserwacja.'))
    if g.zdrowie <= 0:
        g.ui.info('Wypadek na jezdni', txt + '\n\nNiestety, tym razem lekarze są bezradni.')
        g.koniec = 'smierc'
        g.przerwij = True
        return
    g.ui.info('Wypadek na jezdni', txt)
    koperta = round(400 * g.idx_cen, -1)
    opcje = ['Leżę jak wszyscy – łóżko na korytarzu']
    if g.gotowka >= koperta:
        opcje.insert(0, f'Wsuwam ordynatorowi kopertę ({zl(koperta)})')
    i = g.ui.wybor('Szpital wojewódzki',
                   f'Sala na dwanaście łóżek, kaszka manna i jeden termometr na całe piętro. '
                   f'Lekarz mówi, że poleżysz ok. {dni} dni.\n\nRodzina szepcze, że „wszyscy coś dają”.', opcje)
    if len(opcje) == 2 and i == 0:
        g.gotowka_zmien(-koperta)
        dni = max(3, int(dni * 0.6))
        g.zdrowie += 8
        g.log(f'Koperta działa: osobna sala, lepsze leki i wypis po {dni} dniach.', 'info')
    else:
        g.log('Leżysz na korytarzu przy oknie, które się nie domyka. Mama przynosi rosół w słoiku.', 'zly')
    g.log(f'Szpital po wypadku: {dni} dni na L4.', 'zly')
    g.przewin(dni, 'szpital')
    if not g.koniec:
        g.zdrowie = min(g.zdrowie, 68 if ciezki else 84)
        g.log('Wychodzisz ze szpitala o kulach – jeszcze długo będzie bolało.', 'info')


def start(typ, idx=-1, nazwa=''):
    global _SNAP, _CEL
    _zbierz_log()
    _SNAP = (_copy.deepcopy(G), random.getstate())
    _CEL = (typ, int(idx), nazwa)
    UI.odp = []
    return _uruchom()


def odpowiedz(v):
    UI.odp.append(None if v is None else int(v))
    return _uruchom()


# ------------------------------------------------------------------ sklep
def _sklep_wynik(ok, msg, tag):
    if ok:
        G.log(msg, tag)
    _zbierz_log()
    return _json.dumps({'ok': ok, 'msg': msg})


def sklep_kup(tid, n):
    if not G.web_sesja:
        return _json.dumps({'ok': False, 'msg': 'Sklep zamknięty.'})
    try:
        n = int(n)
    except (TypeError, ValueError):
        n = 0
    ok, msg = G.kup(G.web_sesja, tid, n)
    return _sklep_wynik(ok, msg, 'info')


def sklep_spod_lady():
    if not G.web_sesja:
        return _json.dumps({'ok': False, 'msg': 'Sklep zamknięty.'})
    ok, msg = G.spod_lady(G.web_sesja)
    return _sklep_wynik(ok, msg, 'dobry')


def sklep_lista(tid):
    ok, msg = G.zapisz_na_liste(tid)
    return _sklep_wynik(ok, msg, 'info')


def sklep_wyjdz():
    G.web_sesja = None
    return True


def _sklep_stan():
    s = G.web_sesja
    if not s:
        return None
    sid = s['sklep']
    rz = []
    for tid, lim in s['towary'].items():
        t = TOWARY[tid]
        k = t.get('kartka')
        rz.append(dict(tid=tid, n=t['n'], j=t['j'], cena=G.cena_txt(tid, sid), lim=lim,
                       kartki=bool(k and SKLEPY[sid].get('panstw') and G.kartka_aktywna(k))))
    lista = []
    if sid == 'dt':
        for tid in SKLEPY['dt']['towary']:
            if tid not in s['towary'] and G.towar_w_epoce(tid) and tid not in G.trwale:
                lista.append(dict(tid=tid, n=TOWARY[tid]['n'], cena=G.cena_txt(tid, 'dt'), na=tid in G.listy))
    kart = ', '.join(f'{KARTKI[k]["n"].split(" (")[0].lower()}: {v:g}' for k, v in G.kartki.items())
    return dict(sid=sid, nazwa=SKLEPY[sid]['n'], panstw=bool(SKLEPY[sid].get('panstw')), towary=rz,
                lista=lista, spod=s['spod_lady'], kartki=kart if SKLEPY[sid].get('panstw') else '')


# ------------------------------------------------------------------ stan dla interfejsu
_ZBUDOWANE = {}


def _kolejka_srednia(sid):
    lo, hi = SKLEPY[sid]['kol']
    mn = 1.0 if sid in ('pewex', 'bazar') else G.mn_kolejki()
    q = (lo + hi) / 2 * mn
    if G.dostawa.get(sid) or (sid == 'dt' and G.dt_rzucili):
        q *= 1.4
    ok, _ = G.sklep_otwarty(sid)
    return round(q, 2) if ok else 0.0


def stan():
    g = G
    _zbierz_log()
    d = g.data
    if g.dzis_praca:
        st = 'Dziś byłeś w pracy (6:00–14:00).'.replace('byłeś', g.p('byłeś', 'byłaś'))
    elif dzien_roboczy(d) and g.zatrudniony and g.dzien <= g.l4_do:
        st = 'Zwolnienie lekarskie (L4).'
    elif dzien_roboczy(d) and g.zatrudniony:
        st = 'Dzień urlopu / wolne od pracy.'
    else:
        st = 'Dzień wolny od pracy.'
    jedz = sum(g.ile(t) * TOWARY[t]['jedz'] for t in g.ekw if TOWARY[t].get('jedz') and t != 'karp')
    pokr = (0.45 if g.mieszkanie == 'rodzice' else 0) + (0.35 if g.malzonek else 0) + 0.3
    dni = jedz / max(0.2, g.potrzeba_jedzenia() - pokr)
    akcje = [dict(i=i, zak=a['zak'], nazwa=a['nazwa'], czas=a['czas'], ok=a['ok'], powod=a['powod'])
             for i, a in enumerate(g.akcje())]
    ekw = []
    for tid in sorted(g.ekw, key=lambda t: TOWARY[t]['n']):
        v = g.ekw[tid]
        if v < 0.05:
            continue
        j = TOWARY[tid]['j']
        il = h_txt(v) if abs(v - round(v)) > 0.05 else f'{round(v)}'
        il = f'{il} × {j}' if j[0].isdigit() else f'{il} {j.split()[0]}'
        ekw.append([TOWARY[tid]['n'], il])
    kartki = [[KARTKI[k]['n'], f'{v:g} {KARTKI[k]["j"]}'] for k, v in g.kartki.items()]
    linie = ([f'W PODRÓŻY: {g.w_podrozy} (nocleg: {"u rodziny" if g.nocleg_rodzina else "hotel robotniczy"})', '']
             if getattr(g, 'w_podrozy', None) else [])
    linie += [f'MIESZKANIE: {"własne M-3 w bloku" if g.mieszkanie == "wlasne" else "u rodziców (wersalka w dużym pokoju)"}']
    if g.mieszkanie == 'rodzice':
        if g.ksiazeczka:
            linie.append(f'  Książeczka mieszkaniowa: {zl(g.wklad)} / {zl(g.wklad_wym)}')
        if g.mieszk_termin:
            linie.append(f'  Przydział przewidywany: {krotka_data(g.mieszk_termin)}')
    linie.append(f'SAMOCHÓD: {g.samochod or "brak"}')
    if g.przedplata:
        linie.append(f'  Przedpłata: {g.przedplata["model"]}, odbiór ok. {dt.date.fromordinal(g.przedplata["termin"]).year} r.')
    if g.talon_do:
        linie.append(f'  TALON ważny do {krotka_data(g.talon_do)}!')
    linie.append(f'TELEFON: {"jest" if g.telefon else "brak"}' +
                 (f' (wniosek – ok. {dt.date.fromordinal(g.telefon_termin).year} r.)' if g.telefon_termin else ''))
    pas = {'soc': 'do krajów socjalistycznych', 'kap': 'na Zachód'}
    linie.append(f'PASZPORT: {pas.get(g.paszport, "w depozycie / brak")}' +
                 (f' (wniosek – decyzja ok. {krotka_data(g.paszport_wniosek["termin"])})' if g.paszport_wniosek else ''))
    if g.wczasy_termin:
        linie.append(f'WCZASY: skierowanie od {krotka_data(g.wczasy_termin)}')
    if g.dzialka:
        linie.append('DZIAŁKA w ROD: jest')
    if g.kredyt > 0:
        linie.append(f'KREDYT PKO: {zl(g.kredyt)}')
    linie.append(f'RODZINA: {"małżeństwo" if g.malzonek else ("zaręczyny" if g.zareczyny else "stan wolny")}'
                 + (f', dzieci: {g.dzieci}' if g.dzieci else ''))
    if g.partner and not g.malzonek:
        linie.append(f'  {g.partner} – relacja {g.relacja:.0f}/100')
    linie.append('')
    linie.append('SPRZĘTY:')
    linie += [f'  • {TOWARY[x]["n"]}' for x in g.trwale] or ['  (nic poza tym, co mają rodzice)']
    if g.listy:
        linie.append('')
        linie.append('LISTY SPOŁECZNE (apel o 20:00!):')
        linie += [f'  • {TOWARY[x]["n"]} – jeszcze ok. {dd} dni' for x, dd in g.listy.items()]
    if g.kupony:
        linie.append('')
        linie.append(f'Kupony Lotka na niedzielę: {g.kupony}')
    cennik = [[TOWARY[t]['n'][:34], g.cena_txt(t)] for t in
              ['chleb', 'mleko', 'maslo', 'cukier', 'mieso', 'kielbasa', 'jajka', 'kawa', 'wodka', 'popularne',
               'papier', 'tv_kol', 'lodowka', 'pralka']]
    cennik += [['Fiat 126p (Polmozbyt)', zl(SAMOCHODY['Fiat 126p']['c'] * g.idx_cen)],
               ['Mięso na bazarze (kg)', g.cena_txt('mieso', 'bazar')],
               ['Dolar u cinkciarza', zl(g.kurs)]]
    kol = {sid: _kolejka_srednia(sid) for sid in SKLEPY}
    dz = list(_DZIENNIK)
    _DZIENNIK.clear()
    return _json.dumps(dict(
        data=data_txt(g.dzien), rok=d.year, mies=d.month, dzien_m=d.day, dow=d.weekday(),
        godz=godz_txt(min(g.godzina, 23.99)), godzina=g.godzina, epoka=g.epoka()[1], epoka_k=g.epoka()[0],
        gazeta=g.naglowek(), haslo=random.Random(g.dzien * 7).choice(HASLA), praca=st,
        imie=g.imie, plec=g.plec, miasto=g.miasto,
        opis=(f'{g.stanowisko} • {g.zaklad}' if g.zatrudniony else 'BEZ PRACY')
        + (' • PZPR' if g.partia else '') + (' • „Solidarność”' if g.solidarnosc else ''),
        zaklad=g.zaklad, zatrudniony=g.zatrudniony,
        gotowka=zl(g.gotowka), gotowka_n=round(g.gotowka, 2), dolary=usd(g.dolary), pko=zl(g.pko),
        paski=dict(zdrowie=g.zdrowie, nastroj=g.nastroj, reputacja=g.reputacja, znajomosci=g.znajomosci,
                   opozycja=g.opozycja, sb=g.sb),
        jedzenie_dni=round(dni, 1), urlop=g.urlop, kurs=zl(g.kurs), kurs_nbp=zl(g.kurs_nbp),
        srednia=zl(4300 * g.idx_plac), palacz=g.palacz, partner=g.partner or '',
        akcje=akcje, ekw=ekw, kartki=kartki, majatek='\n'.join(linie), cennik=cennik,
        sklep=_sklep_stan(), koniec=bool(g.koniec), kolejki=kol,
        stan_wojenny=bool(g.stan_wojenny), solidarnosc_legalna=D(1980, 9, 17) <= g.dzien <= D(1981, 12, 12),
        samochod=g.samochod or '', mieszkanie=g.mieszkanie, w_podrozy=getattr(g, 'w_podrozy', None) or '',
        ryzyko_mo=_mo_ryzyko(g), godz_milicyjna=_mo_godz_milicyjna(g), pijany=_mo_pijany(g),
        poszukiwany=getattr(g, 'mo_poszukiwany', 0) >= g.dzien,
        trwale=list(g.trwale), gornik=bool(g.gornik), partia=bool(g.partia), solidarnosc=bool(g.solidarnosc),
        karp=g.ile('karp') > 0, telefon=bool(g.telefon), bimber_ap=g.ile('aparatura') > 0, choinka=g.ile('choinka') > 0,
        stanowisko=g.stanowisko, malzonek=bool(g.malzonek), dzieci=g.dzieci,
        dziennik=dz))


def podsumowanie():
    t, txt = G.podsumowanie()
    return _json.dumps([t, txt])


def pomoc():
    return POMOC_TXT


def miasta():
    return _json.dumps({m: dict(zaklad=v['zaklad'], stanowisko=v['stanowisko'], pensja=zl(v['pensja']), opis=v['opis'])
                        for m, v in MIASTA.items()})
