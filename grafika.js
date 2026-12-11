/* =====================================================================
   grafika.js – potok kolorów (ładowany przed swiat_*.js).
   Kolory w kodzie gry są zapisane „po ludzku” (sRGB, np. '#a31f1f'), a oświetlenie
   liczy się poprawnie tylko w przestrzeni liniowej. Tu przestawiamy Three.js tak,
   żeby każdy kolor podany jako tekst / liczba / HSL był od razu zamieniany na liniowy,
   a tekstury z płótna i zdjęć były oznaczone jako sRGB. Renderer wyświetla wynik w sRGB.
   ===================================================================== */
(function () {
'use strict';
const T = window.THREE;
if (!T || T.__prlKolory) return;
T.__prlKolory = true;

// 1) kolory: set / setHex / setStyle / setHSL -> zamiana sRGB -> liniowy (tylko na najwyższym poziomie wywołania)
const P = T.Color.prototype;
let glebokosc = 0;
function owin(nazwa, czy) {
  const org = P[nazwa];
  P[nazwa] = function (...a) {
    glebokosc++;
    try { org.apply(this, a); } finally { glebokosc--; }
    if (glebokosc === 0 && czy(a)) this.convertSRGBToLinear();
    return this;
  };
}
owin('set', a => typeof a[0] === 'number' || typeof a[0] === 'string');
owin('setHex', () => true);
owin('setStyle', () => true);
owin('setHSL', () => true);
// Kolor „jak zapisany” (np. do tła sceny, które Three.js r128 czyści bez kodowania sRGB)
P.wSrgb = function () { return this.clone().convertLinearToSRGB(); };

// 2) tekstury tworzone przez grę: kolorowe (sRGB)
class TexS extends T.Texture { constructor(...a) { super(...a); this.encoding = T.sRGBEncoding; } }
class CanS extends T.CanvasTexture { constructor(...a) { super(...a); this.encoding = T.sRGBEncoding; } }
T.Texture = TexS;
T.CanvasTexture = CanS;
})();
