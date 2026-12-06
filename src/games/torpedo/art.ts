/**
 * Art for «Торпеды Пыхтелкина». Plain SVG strings (see src/art/kit.ts style rules):
 * dark outline, volume gradients, cel shadow, material texture, no Math.random.
 */
import { cloud, cyl, farGull, lin, seeded, shine, tone, vol, waveRow } from '../../art/kit';
import { OL, svg } from '../../art/objects';

const S = `stroke="${OL}" stroke-width="6" stroke-linejoin="round" stroke-linecap="round"`;
const S4 = `stroke="${OL}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"`;
const rivet = (x: number, y: number, r = 3) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${tone('#5c7c8a', 0.45)}" stroke="${tone('#5c7c8a', -0.45)}" stroke-width="1.5"/>`;

/** Sky, far islands with the magpie's striped lighthouse, the sea in perspective. 1280×720. */
export const TORP_BG = svg(1280, 720, (() => {
  const r = seeded(77);
  const glitter = Array.from({ length: 60 }, () => {
    const x = 760 + (r() - 0.5) * 520 * (0.4 + r());
    const y = 268 + r() * 150;
    const w = 6 + r() * 22 * ((y - 262) / 150 + 0.3);
    return `<path d="M${x.toFixed(0)} ${y.toFixed(0)} h${w.toFixed(0)}" stroke="#fff6d6" stroke-width="${(1.5 + r() * 2).toFixed(1)}" stroke-linecap="round" opacity="${(0.35 + r() * 0.5).toFixed(2)}"/>`;
  }).join('');
  // Perspective wave rows: denser and finer towards the horizon.
  let waves = '';
  for (let i = 0; i < 14; i++) {
    const k = i / 13;
    const y = 272 + Math.pow(k, 1.7) * 440;
    const step = 40 + k * 150;
    const amp = 2 + k * 12;
    waves += waveRow(-60 + ((i * 37) % 80), 1340, y, step, amp, tone('#7fd1f0', -k * 0.25), 1.5 + k * 4, 0.35 + 0.35 * (1 - k));
  }
  return `
  <defs>
    ${lin('sky', '#3a8fd8', '#ffe8c2', '#8cc7f0')}
    ${lin('sea', '#6fc3e6', '#0a3f66', '#1f7fb5')}
    <radialGradient id="sun" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fffbe6"/><stop offset=".35" stop-color="#ffe9a8" stop-opacity=".9"/><stop offset="1" stop-color="#ffd27a" stop-opacity="0"/></radialGradient>
    ${lin('isl', '#5f9c7a', '#2f6b55')}
    ${lin('isl2', '#9cc5b4', '#79a898')}
    ${lin('sandI', '#f8dfa3', '#d9b46a')}
    <linearGradient id="haze" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff2d8" stop-opacity="0"/><stop offset="1" stop-color="#fff2d8" stop-opacity=".75"/></linearGradient>
    <linearGradient id="hz" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff" stop-opacity=".55"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></linearGradient>
  </defs>
  <rect width="1280" height="270" fill="url(#sky)"/>
  <circle cx="900" cy="120" r="150" fill="url(#sun)"/>
  <circle cx="900" cy="120" r="44" fill="#fff8dc" stroke="#ffe08a" stroke-width="6"/>
  ${cloud(170, 80, 0.8, 0.95)}${cloud(560, 150, 0.55, 0.8)}${cloud(1160, 70, 0.7, 0.9)}
  ${farGull(330, 120, 1.1)}${farGull(372, 104, 0.8)}${farGull(1020, 190, 0.9)}
  <!-- far islands -->
  <path d="M-20 266 C40 226 110 222 170 244 C210 232 250 238 290 266Z" fill="url(#isl2)"/>
  <path d="M960 266 C1010 236 1070 230 1120 246 C1160 226 1230 230 1300 266Z" fill="url(#isl2)"/>
  <!-- the magpie's island: rocks, palms, striped lighthouse with a nest on top -->
  <path d="M300 268 C330 226 380 206 430 214 C470 196 520 204 556 236 C580 246 600 256 612 268Z" fill="url(#isl)" ${S4}/>
  <path d="M318 268 C350 254 380 250 420 256 C470 250 540 252 600 268Z" fill="url(#sandI)" stroke="${OL}" stroke-width="3"/>
  <path d="M352 232 C362 220 378 218 388 226" fill="none" stroke="#2f6b55" stroke-width="4" stroke-linecap="round"/>
  <path d="M498 206 L506 150 L526 150 L534 206Z" fill="#fffaf0" ${S4}/>
  <path d="M500 192 H532 M502 176 H530 M504 162 H528" stroke="#2b2d42" stroke-width="7"/>
  <rect x="500" y="136" width="32" height="16" rx="3" fill="#ffd166" ${S4}/>
  <path d="M496 136 L516 118 L536 136Z" fill="#e63946" ${S4}/>
  <path d="M506 118 C500 108 530 106 526 118" fill="#8d5524" stroke="${OL}" stroke-width="3"/>
  <path d="M440 214 C444 190 448 176 446 160" fill="none" stroke="#7a4a24" stroke-width="6" stroke-linecap="round"/>
  <path d="M446 160 c-20 -6 -30 4 -36 12 M446 160 c18 -8 30 0 34 10 M446 160 c-6 -16 -20 -20 -28 -18 M446 160 c8 -14 22 -16 30 -12" fill="none" stroke="#2a9d8f" stroke-width="7" stroke-linecap="round"/>
  <rect y="248" width="1280" height="24" fill="url(#haze)"/>
  <!-- sea -->
  <rect y="266" width="1280" height="454" fill="url(#sea)"/>
  <rect y="266" width="1280" height="30" fill="url(#hz)"/>
  <path d="M0 266 H1280" stroke="#e8f6ff" stroke-width="2" opacity=".8"/>
  ${waves}
  ${glitter}`;
})());

/** A sea strip with crests, tiled and scrolled to make the waves move. 512×64. */
export function waveStrip(color: string, foam: string): string {
  let d = 'M0 30';
  for (let x = 0; x < 512; x += 64) d += ` q16 -16 32 0 t32 0`;
  return svg(512, 64, `
    <defs><linearGradient id="wf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".7"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs>
    <path d="${d} V64 H0Z" fill="url(#wf)"/>
    <path d="${d}" fill="none" stroke="${foam}" stroke-width="5" stroke-linecap="round" opacity=".9"/>
    ${Array.from({ length: 8 }, (_, i) => `<path d="M${i * 64 + 18} 30 q8 -9 18 -6" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".7"/>`).join('')}`);
}

/**
 * The magpie's decoy boat in a colour: wooden hull painted `paint`, a cabin,
 * a mast with a sail that has a round white patch (the cargo picture goes on it)
 * and a black-and-white magpie pennant. 300×260, waterline at y=214.
 */
export function boatSvg(paint: string): string {
  const dark = tone(paint, -0.45);
  return svg(300, 260, `
    <defs>
      ${lin('hull', tone(paint, 0.2), tone(paint, -0.35), paint)}
      <linearGradient id="sail" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#efe6d2"/><stop offset=".45" stop-color="#fffaf0"/><stop offset="1" stop-color="#dcd0b6"/></linearGradient>
      ${cyl('mast', '#a5683a')}
      ${lin('cab', '#fff3dc', '#d9c7a4')}
      ${lin('deck', '#d9a066', '#a5683a')}
    </defs>
    <ellipse cx="150" cy="222" rx="132" ry="14" fill="#06324f" opacity=".35"/>
    <!-- rigging -->
    <path d="M148 22 L36 176 M148 22 L262 176" stroke="${OL}" stroke-width="2.5" opacity=".5"/>
    <!-- mast -->
    <path d="M148 14 V182" stroke="${OL}" stroke-width="13" stroke-linecap="round"/>
    <path d="M148 16 V180" stroke="url(#mast)" stroke-width="7" stroke-linecap="round"/>
    <!-- magpie pennant: black and white -->
    <path d="M152 16 C168 10 182 22 202 18 C190 28 176 30 152 34Z" fill="#fff" ${S4}/>
    <path d="M152 16 C164 12 172 18 180 20 L178 28 C170 30 162 32 152 34Z" fill="#22223b"/>
    <circle cx="148" cy="12" r="6" fill="#ffc94a" stroke="${OL}" stroke-width="3"/>
    <!-- square sail on a yard -->
    <path d="M88 40 H208" stroke="${OL}" stroke-width="7" stroke-linecap="round"/>
    <path d="M92 44 C86 90 86 128 96 156 H200 C210 128 210 90 204 44Z" fill="url(#sail)" ${S}/>
    <path d="M124 46 C120 90 120 126 126 154 M172 46 C176 90 176 126 170 154" fill="none" stroke="#d9cbb0" stroke-width="3"/>
    <path d="M96 156 C120 150 176 150 200 156" fill="none" stroke="${paint}" stroke-width="7"/>
    <circle cx="148" cy="98" r="46" fill="#fff" stroke="${paint}" stroke-width="7"/>
    <circle cx="148" cy="98" r="46" fill="none" stroke="${OL}" stroke-width="2.5"/>
    <!-- cabin -->
    <path d="M176 156 H236 V182 H176Z" fill="url(#cab)" ${S4}/>
    <path d="M182 150 H242 L236 158 H176Z" fill="${dark}" ${S4}/>
    <circle cx="196" cy="168" r="6" fill="#bde0fe" stroke="${OL}" stroke-width="2.5"/><circle cx="218" cy="168" r="6" fill="#bde0fe" stroke="${OL}" stroke-width="2.5"/>
    <!-- deck rail -->
    <path d="M28 182 H272" stroke="url(#deck)" stroke-width="10"/>
    <path d="M28 176 H272 M28 186 H272" stroke="${OL}" stroke-width="3"/>
    <!-- hull: painted planks -->
    <path d="M14 182 H286 C282 196 268 214 248 222 H54 C34 214 18 198 14 182Z" fill="url(#hull)" ${S}/>
    <path d="M24 196 H276 M38 208 H262" stroke="${dark}" stroke-width="2.5" opacity=".55"/>
    <path d="M70 184 V220 M120 184 V222 M180 184 V222 M230 184 V220" stroke="${dark}" stroke-width="2" opacity=".35"/>
    <path d="M18 190 H282" stroke="#fff" stroke-width="5" opacity=".85"/>
    <path d="M18 190 H282" stroke="${OL}" stroke-width="1.2" opacity=".4"/>
    ${shine('M40 200 C80 196 120 196 150 198', 5, 0.35)}
    <!-- bow and stern -->
    <path d="M14 182 C6 176 6 168 12 164 M286 182 C294 176 294 168 288 164" fill="none" stroke="${OL}" stroke-width="5" stroke-linecap="round"/>
    <!-- foam at the waterline -->
    <path d="M30 222 C50 214 66 228 90 222 C114 216 130 230 154 222 C178 216 194 230 218 222 C238 216 256 226 272 220" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" opacity=".9"/>`);
}

/** A wooden crate for counting tasks. 64×64. */
export const CRATE_SVG = svg(64, 64, `
  <defs>${lin('cr', '#e0a96d', '#a5683a')}</defs>
  <rect x="5" y="5" width="54" height="54" rx="4" fill="url(#cr)" ${S4}/>
  <rect x="5" y="5" width="54" height="54" rx="4" fill="none" stroke="#7a4a24" stroke-width="2" transform="translate(4 4) scale(.875)"/>
  <path d="M10 10 L54 54 M54 10 L10 54" stroke="#7a4a24" stroke-width="5" stroke-linecap="round"/>
  <path d="M10 10 L54 54 M54 10 L10 54" stroke="#c98b4e" stroke-width="2" stroke-linecap="round"/>
  <path d="M8 22 H56 M8 42 H56" stroke="#7a4a24" stroke-width="1.5" opacity=".5"/>
  ${shine('M12 12 H40', 3, 0.5)}`);

/** The torpedo pointing up: red nose, brass body, fins, propeller. 56×170. */
export const TORPEDO_SVG = svg(56, 170, `
  <defs>
    ${cyl('tb', '#c9a227')}
    ${vol('tn', '#e63946', 0.4, 0.3)}
  </defs>
  <path d="M28 6 C42 6 46 26 46 40 V126 H10 V40 C10 26 14 6 28 6Z" fill="url(#tb)" ${S4}/>
  <path d="M28 6 C42 6 46 26 46 40 H10 C10 26 14 6 28 6Z" fill="url(#tn)" ${S4}/>
  <path d="M10 70 H46 M10 100 H46" stroke="${OL}" stroke-width="3"/>
  <path d="M10 74 H46" stroke="#fff3c4" stroke-width="2" opacity=".6"/>
  ${[52, 86, 116].map((y) => `${rivet(16, y, 2.2)}${rivet(40, y, 2.2)}`).join('')}
  ${shine('M19 46 V120', 4, 0.5)}
  <path d="M10 112 L0 140 L12 132Z M46 112 L56 140 L44 132Z" fill="#457b9d" ${S4}/>
  <path d="M18 126 H38 L34 140 H22Z" fill="#6c757d" ${S4}/>
  <path d="M14 150 L42 158 M42 150 L14 158" stroke="${OL}" stroke-width="7" stroke-linecap="round"/>
  <path d="M14 150 L42 158 M42 150 L14 158" stroke="#adb5bd" stroke-width="3" stroke-linecap="round"/>
  <circle cx="28" cy="154" r="5" fill="#ffc94a" stroke="${OL}" stroke-width="3"/>`);

/**
 * The submarine seen from behind and above: a teal hull across the bottom of the
 * screen, the conning tower on the left with an open hatch (Pykhtelkin sits in it),
 * a periscope, and the torpedo tube in the middle. 1280×200.
 */
export const SUB_SVG = svg(1280, 200, (() => {
  const rivets = [] as string[];
  for (let x = 330; x <= 950; x += 34) rivets.push(rivet(x, 92 + Math.pow((x - 640) / 320, 2) * 26, 3.2));
  return `
  <defs>
    ${lin('subH', '#5fb0a8', '#1d4e57', '#2f7f84')}
    <radialGradient id="subT" cx=".4" cy=".3" r=".8"><stop offset="0" stop-color="#7cc8bf"/><stop offset=".6" stop-color="#2f7f84"/><stop offset="1" stop-color="#173f47"/></radialGradient>
    ${cyl('per', '#9aa5b1')}
    ${lin('tube', '#2b2d42', '#4a4e69')}
    ${lin('deckS', '#8ab9b4', '#4f8d8b')}
  </defs>
  <!-- hull -->
  <path d="M220 200 C250 120 400 78 640 74 C880 78 1030 120 1060 200Z" fill="url(#subH)" ${S}/>
  <path d="M300 160 C380 116 500 100 640 98 C780 100 900 116 980 160" fill="none" stroke="#173f47" stroke-width="3" opacity=".5"/>
  <path d="M520 84 C560 78 600 76 640 76 C680 76 720 78 760 84 L740 128 H540Z" fill="url(#deckS)" ${S4}/>
  <path d="M552 92 H728 M548 104 H732 M544 116 H736" stroke="#3d6e6c" stroke-width="2" opacity=".6"/>
  ${rivets.join('')}
  ${shine('M300 150 C380 108 500 90 600 86', 6, 0.35)}
  <!-- torpedo tube hatch, open -->
  <ellipse cx="640" cy="88" rx="44" ry="20" fill="url(#tube)" ${S4}/>
  <ellipse cx="640" cy="90" rx="30" ry="12" fill="#0b1320"/>
  <path d="M596 88 C600 70 680 70 684 88" fill="none" stroke="#e9c46a" stroke-width="5"/>
  <!-- launch arrows painted on deck -->
  <path d="M640 150 l-16 18 h10 v20 h12 v-20 h10Z" fill="#ffd166" stroke="${OL}" stroke-width="3" opacity=".9"/>
  <!-- conning tower -->
  <path d="M250 200 C254 120 270 60 300 44 H420 C446 60 458 120 460 200Z" fill="url(#subT)" ${S}/>
  <path d="M290 54 H430" stroke="#173f47" stroke-width="4"/>
  ${[90, 120, 150, 180].map((y) => `${rivet(278, y)}${rivet(432, y)}`).join('')}
  ${[0, 1, 2].map((i) => `<circle cx="${318 + i * 38}" cy="126" r="13" fill="#ffd166" stroke="${OL}" stroke-width="4"/><circle cx="${318 + i * 38}" cy="126" r="7" fill="#bde0fe"/><circle cx="${315 + i * 38}" cy="123" r="2.5" fill="#fff"/>`).join('')}
  ${shine('M276 180 C276 130 288 80 304 60', 5, 0.35)}
  <!-- hatch ring (the kettle sits in it) -->
  <ellipse cx="360" cy="46" rx="56" ry="14" fill="#173f47" ${S4}/>
  <!-- periscope -->
  <path d="M430 50 V8" stroke="${OL}" stroke-width="16" stroke-linecap="round"/>
  <path d="M430 50 V10" stroke="url(#per)" stroke-width="10" stroke-linecap="round"/>
  <rect x="416" y="2" width="34" height="18" rx="6" fill="#6c757d" ${S4}/>
  <circle cx="444" cy="11" r="5" fill="#bde0fe" stroke="${OL}" stroke-width="2.5"/>
  <!-- flag on the tower -->
  <path d="M266 44 V4" stroke="${OL}" stroke-width="6" stroke-linecap="round"/>
  <path d="M269 6 C284 0 296 12 314 6 V30 C296 36 284 24 269 30Z" fill="#e63946" ${S4}/>
  <path d="M269 18 C284 12 296 24 314 18" stroke="#fff" stroke-width="5" fill="none"/>
  <!-- foam where the hull meets water -->
  <path d="M200 196 C240 186 260 200 300 192 M980 192 C1020 200 1040 186 1080 196" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".85"/>`;
})());

/** Menu tile: a submarine with a torpedo and a magpie boat. 200×200. */
export const TORPEDO_ICON = svg(200, 200, `
  <defs>${lin('ic', '#8cd3f5', '#1f7fb5')}${lin('ish', '#5fb0a8', '#1d4e57')}${cyl('it', '#c9a227')}</defs>
  <rect x="6" y="6" width="188" height="188" rx="28" fill="url(#ic)" ${S4}/>
  ${waveRow(10, 190, 70, 30, 4, '#fff', 3, 0.8)}
  <path d="M120 64 L120 26 M120 28 L150 50 H120" fill="#fff" stroke="${OL}" stroke-width="4" stroke-linejoin="round"/>
  <path d="M88 66 H160 L150 80 H96Z" fill="#e63946" ${S4}/>
  <path d="M30 168 C40 140 80 128 110 128 C150 128 176 142 182 168Z" fill="url(#ish)" ${S4}/>
  <path d="M52 140 V112 H86 V134" fill="#2f7f84" ${S4}/>
  <path d="M76 112 V96" stroke="${OL}" stroke-width="6" stroke-linecap="round"/>
  <path d="M126 122 V96 C126 88 136 88 136 96 V122Z" fill="url(#it)" ${S4}/>
  <path d="M126 96 C126 84 136 84 136 96" fill="#e63946" stroke="${OL}" stroke-width="3"/>
  <circle cx="131" cy="114" r="3" fill="#fff" opacity=".7"/><circle cx="128" cy="104" r="2" fill="#fff" opacity=".7"/>`);
