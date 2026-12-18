// shared helpers for every page
const $ = id => document.getElementById(id);
const toRgb = h => [1,3,5].map(i => parseInt(h.slice(i, i+2), 16));
const toHex = rgb => '#' + rgb.map(v => Math.round(v).toString(16).padStart(2,'0')).join('');
const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const randomHex = () => toHex([0,0,0].map(() => Math.random() * 255));
const isHex = v => /^#[0-9a-f]{6}$/i.test(v);

function hslOf([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r,g,b), min = Math.min(r,g,b), l = (max + min) / 2, d = max - min;
  let h = 0, s = 0;
  if (d) {
    s = d / (1 - Math.abs(2*l - 1));
    h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h = (h * 60 + 360) % 360;
  }
  return [h, s, l];
}
const toHsl = rgb => { const [h, s, l] = hslOf(rgb); return `hsl(${Math.round(h)}, ${Math.round(s*100)}%, ${Math.round(l*100)}%)`; };
const textOn = hex => hslOf(toRgb(hex))[2] > .6 ? '#111' : '#fff';

function fromHsl(h, s, l) {
  h = ((h % 360) + 360) % 360; s = Math.min(1, Math.max(0, s)); l = Math.min(1, Math.max(0, l));
  const a = s * Math.min(l, 1 - l), f = n => { const k = (n + h / 30) % 12; return 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))); };
  return toHex([f(0), f(8), f(4)]);
}

// sRGB hex <-> OKLab (Björn Ottosson's matrices)
function toOklab(hex) {
  const [r, g, b] = toRgb(hex).map(v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; });
  const l = Math.cbrt(.4122214708*r + .5363325363*g + .0514459929*b);
  const m = Math.cbrt(.2119034982*r + .6806995451*g + .1073969566*b);
  const s = Math.cbrt(.0883024619*r + .2817188376*g + .6299787005*b);
  return [.2104542553*l + .7936177850*m - .0040720468*s, 1.9779984951*l - 2.4285922050*m + .4505937099*s, .0259040371*l + .7827717662*m - .8086757660*s];
}
function oklabToLinear([L, a, b]) {
  const l = (L + .3963377774*a + .2158037573*b) ** 3, m = (L - .1055613458*a - .0638541728*b) ** 3, s = (L - .0894841775*a - 1.2914855480*b) ** 3;
  return [4.0767416621*l - 3.3077115913*m + .2309699292*s, -1.2684380046*l + 2.6097574011*m - .3413193965*s, -.0041960863*l - .7034186147*m + 1.7076147010*s];
}
const inSrgb = lab => oklabToLinear(lab).every(v => v >= -1e-4 && v <= 1 + 1e-4);
function fromOklab(lab) {
  // shortcut: out-of-gamut colors are clipped per channel, not chroma-reduced; fine for a picker
  return toHex(oklabToLinear(lab).map(v => 255 * Math.min(1, Math.max(0, v <= .0031308 ? 12.92 * v : 1.055 * v ** (1/2.4) - .055))));
}
const toLch = ([L, a, b]) => [L, Math.hypot(a, b), (Math.atan2(b, a) * 180 / Math.PI + 360) % 360];
const fromLch = ([L, C, h]) => { const r = h * Math.PI / 180; return fromOklab([L, C * Math.cos(r), C * Math.sin(r)]); };

// CIE Lab (D65) and CIEDE2000 color difference
function toLab(hex) {
  const [r, g, b] = toRgb(hex).map(v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; });
  const f = t => t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116;
  const fx = f((.4124564*r + .3575761*g + .1804375*b) / .95047), fy = f(.2126729*r + .7151522*g + .0721750*b), fz = f((.0193339*r + .1191920*g + .9503041*b) / 1.08883);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}
function deltaE([L1, a1, b1], [L2, a2, b2]) {
  const rad = Math.PI / 180, deg = x => (x / rad + 360) % 360, p7 = c => Math.sqrt(c ** 7 / (c ** 7 + 25 ** 7));
  const G = .5 * (1 - p7((Math.hypot(a1, b1) + Math.hypot(a2, b2)) / 2));
  const A1 = (1 + G) * a1, A2 = (1 + G) * a2, C1 = Math.hypot(A1, b1), C2 = Math.hypot(A2, b2);
  const h1 = C1 ? deg(Math.atan2(b1, A1)) : 0, h2 = C2 ? deg(Math.atan2(b2, A2)) : 0;
  let dh = C1 * C2 ? h2 - h1 : 0; if (dh > 180) dh -= 360; if (dh < -180) dh += 360;
  const dL = L2 - L1, dC = C2 - C1, dH = 2 * Math.sqrt(C1 * C2) * Math.sin(dh / 2 * rad);
  const L = (L1 + L2) / 2, C = (C1 + C2) / 2;
  const H = !(C1 * C2) ? h1 + h2 : Math.abs(h1 - h2) > 180 ? (h1 + h2 + (h1 + h2 < 360 ? 360 : -360)) / 2 : (h1 + h2) / 2;
  const T = 1 - .17 * Math.cos((H - 30) * rad) + .24 * Math.cos(2 * H * rad) + .32 * Math.cos((3 * H + 6) * rad) - .2 * Math.cos((4 * H - 63) * rad);
  const SL = 1 + .015 * (L - 50) ** 2 / Math.sqrt(20 + (L - 50) ** 2), SC = 1 + .045 * C, SH = 1 + .015 * C * T;
  const RT = -Math.sin(60 * Math.exp(-(((H - 275) / 25) ** 2)) * rad) * 2 * p7(C);
  return Math.sqrt((dL / SL) ** 2 + (dC / SC) ** 2 + (dH / SH) ** 2 + RT * (dC / SC) * (dH / SH));
}

// Thai names -> reference color (English names, hex and rgb() go through the browser's own CSS parser)
const THAI = {
  'แดง':'#D32F2F', 'ส้ม':'#F57C00', 'เหลือง':'#FDD835', 'เขียว':'#2E9D3A', 'ฟ้า':'#4FC3F7', 'น้ำเงิน':'#1E3A8A',
  'ม่วง':'#7B1FA2', 'ชมพู':'#F48FB1', 'น้ำตาล':'#8B5A2B', 'ดำ':'#151515', 'ขาว':'#FFFFFF', 'เทา':'#808080',
  'ครีม':'#F2E3C6', 'เบจ':'#E3D3B5', 'ไข่ไก่':'#F0E6C8', 'งาช้าง':'#FFFFF0', 'กากี':'#C3B091', 'ทอง':'#D4AF37',
  'เงิน':'#C0C0C0', 'ทองแดง':'#B87333', 'กรมท่า':'#1B2A4A', 'คราม':'#283593', 'เลือดหมู':'#800000', 'บานเย็น':'#C71585',
  'แสด':'#FF6F00', 'อิฐ':'#B5523B', 'ไวน์':'#722F37', 'ชาไทย':'#E8833A', 'พีช':'#FFCBA4', 'โอรส':'#F88379',
  'ปะการัง':'#FF7F50', 'แซลมอน':'#FA8072', 'ลาเวนเดอร์':'#B39DDB', 'ม่วงพาสเทล':'#C9B6E4', 'มิ้นท์':'#98E2C6',
  'เขียวมะกอก':'#6B8E23', 'เขียวขี้ม้า':'#4B5320', 'เขียวมรกต':'#50C878', 'เขียวหัวเป็ด':'#00827F', 'เขียวตอง':'#4CAF50',
  'เขียวมะนาว':'#9ACD32', 'ฟ้าคราม':'#1976D2', 'น้ำทะเล':'#2E86C1', 'เทอร์ควอยซ์':'#40E0D0', 'ชมพูบานเย็น':'#E0218A',
  'กุหลาบ':'#E8436B', 'เหลืองมัสตาร์ด':'#D4A017', 'มัสตาร์ด':'#D4A017', 'ช็อกโกแลต':'#5C3A21', 'กาแฟ':'#6F4E37',
  'นู้ด':'#E3BC9A', 'เนื้อ':'#E8B98F', 'ถ่าน':'#36454F', 'ม่วงองุ่น':'#5B2C6F', 'เหลืองอ่อน':'#FFF59D',
};

function parseColor(word) {
  if (!CSS.supports('color', word)) return null;
  const ctx = parseColor.ctx ||= document.createElement('canvas').getContext('2d');
  ctx.fillStyle = '#000'; ctx.fillStyle = word;
  return /^#[0-9a-f]{6}$/.test(ctx.fillStyle) ? ctx.fillStyle : null;  // skip transparent etc.
}

// "สีครีม", "navy", "#a7106e", "rgb(…)" -> "#rrggbb" or null
const colorFromText = t => THAI[t.trim().replace(/^สี/, '').replace(/\s/g, '')] || parseColor(t.trim()) || parseColor(t.trim().replace(/\s/g, ''));

// color picker + hex text field kept in sync; onChange gets a lowercase #rrggbb
function bindColorInputs(pick, hex, onChange) {
  pick.oninput = () => { hex.value = pick.value; onChange(pick.value); };
  hex.oninput = () => {
    const v = (hex.value.startsWith('#') ? '' : '#') + hex.value.trim();
    if (isHex(v)) { pick.value = v.toLowerCase(); onChange(pick.value); }
  };
}

// light/dark toggle; an empty data-theme means "follow the system"
function applyTheme() {
  const dark = document.documentElement.dataset.theme === 'dark' || (!document.documentElement.dataset.theme && matchMedia('(prefers-color-scheme: dark)').matches);
  $('themeToggle').textContent = dark ? '\u2600\uFE0E' : '\u263E';  // FE0E: text glyph, never the emoji
  $('themeToggle').setAttribute('aria-label', dark ? 'เปลี่ยนเป็นโหมดสว่าง' : 'เปลี่ยนเป็นโหมดมืด');
  document.querySelector('meta[name=theme-color]').content = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
  return dark;
}
addEventListener('DOMContentLoaded', () => {
  applyTheme();  // first: it gives the toggle its symbol, and so its width
  const cur = document.querySelector('nav [aria-current=page]'), row = cur?.parentElement;
  // narrow screens: center the current page in the part of the row the pinned toggle leaves free
  if (row && row.scrollWidth > row.clientWidth) {
    const free = row.clientWidth - $('themeToggle').offsetWidth, left = cur.offsetLeft - row.offsetLeft;
    row.scrollLeft = Math.max(left - (free - cur.offsetWidth) / 2, left + cur.offsetWidth + 4 - free);  // centered, but never under the toggle
  }
  $('themeToggle').onclick = () => {
    const next = applyTheme() ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem('theme', next); } catch {}
    applyTheme();
  };
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
});

// staggered entrance for freshly rendered items (durations from the phi scale); skipped when the user asks for less motion
function reveal(els) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  [...els].forEach((e, i) => e.animate([{ opacity: 0, transform: 'translateY(9px) scale(.97)' }, { opacity: 1, transform: 'none' }],
    { duration: 382, delay: i * 39, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'backwards' }));
}

function toast(msg) {
  $('toast').textContent = msg;
  $('toast').classList.add('on');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => $('toast').classList.remove('on'), 900);
}
function copy(text) { navigator.clipboard?.writeText(text); toast('คัดลอกแล้ว'); }

// palette lives in localStorage so every page shares it
function loadPalette() { try { return JSON.parse(localStorage.getItem('palette')) || []; } catch { return []; } }
function savePalette(p) { try { localStorage.setItem('palette', JSON.stringify(p)); } catch {} }
function addToPalette(hexes) {
  const palette = loadPalette();
  const fresh = hexes.map(h => h.toUpperCase()).filter((h, i, a) => !palette.includes(h) && a.indexOf(h) === i);
  savePalette([...palette, ...fresh]);
  toast(fresh.length ? `เพิ่ม ${fresh.length} สีลง Palette แล้ว` : 'มีสีนี้ใน Palette แล้ว');
}

console.assert(fromOklab(toOklab('#3a7bd5')) === '#3a7bd5' && fromOklab(toOklab('#ffffff')) === '#ffffff', 'oklab round trip');
console.assert(Math.abs(deltaE([50, 2.6772, -79.7751], [50, 0, -82.7485]) - 2.0425) < 1e-3 && Math.abs(deltaE([50, 2.5, 0], [73, 25, -18]) - 27.1492) < 1e-3, 'CIEDE2000 (Sharma test data)');
console.assert(colorFromText('สีครีม') === '#F2E3C6' && colorFromText('Dark Green') === '#006400' && !colorFromText('xyz'), 'colorFromText');
console.assert(inSrgb(toOklab('#ff0000')) && !inSrgb([.7, .4, 0]), 'gamut check');
console.assert(fromHsl(0, 1, .5) === '#ff0000' && fromHsl(120, 1, .25) === '#008000', 'fromHsl');
console.assert(['#123456', '#abcdef', '#ff8800'].every(h => fromHsl(...hslOf(toRgb(h))) === h), 'hsl round trip');
