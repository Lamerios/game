/**
 * The captain's cabin: a room in the stern of the yacht, drawn in perspective.
 * Back wall with three stern windows over the sea, the captain's desk under
 * them, a bookshelf on the left, a sea chest, a rug and a bunk in front.
 *
 * Every thing from the shop has its own place (SLOTS): it stands on the desk,
 * the shelf, the floor or hangs on the wall. An empty place shows the thing's
 * shadow, so the child sees what is still missing.
 *
 * Style: the shared kit (gradients, seeded grain, dark outline on furniture),
 * warm wood lit from the windows; no Math.random (seeded only).
 */
import { lin, seeded, tone, waveRow, cloud, farGull } from '../../art/kit';
import { OL, svg } from '../../art/objects';

/** Where a thing stands: centre, picture size, tilt; `floor` = y of its ground shadow. */
export interface Slot {
  x: number;
  y: number;
  size: number;
  angle?: number;
  /** y of the surface it stands on (ground shadow), none for things on the wall. */
  floor?: number;
  /** Hangs on a string from the ceiling. */
  hang?: boolean;
}

export const SLOTS: Record<string, Slot> = {
  // On the bookshelf (shelf boards at y 196, 300, 404).
  sailboat: { x: 262, y: 152, size: 92, floor: 196 },
  trophy: { x: 352, y: 154, size: 86, floor: 196 },
  robot: { x: 262, y: 258, size: 84, floor: 300 },
  camera: { x: 352, y: 268, size: 76, floor: 300 },
  teapot: { x: 262, y: 366, size: 76, floor: 404 },
  box: { x: 352, y: 364, size: 78, floor: 404 },
  // On the desk (top at y 382).
  globe: { x: 480, y: 330, size: 104, floor: 382 },
  compass: { x: 578, y: 352, size: 66, floor: 382 },
  ruler: { x: 664, y: 364, size: 76, angle: -18, floor: 384 },
  notebook: { x: 752, y: 348, size: 72, angle: 6, floor: 384 },
  diamond: { x: 840, y: 344, size: 56, floor: 382 },
  // On the right of the back wall.
  swords: { x: 985, y: 162, size: 116 },
  key: { x: 1032, y: 300, size: 54, angle: 20 },
  telescope: { x: 908, y: 432, size: 132, floor: 494 },
  // The left wall and the floor.
  dragon: { x: 100, y: 336, size: 84, floor: 378 },
  rocket: { x: 104, y: 474, size: 128, angle: -8, floor: 540 },
  crown: { x: 186, y: 540, size: 84, floor: 572 },
  castle: { x: 440, y: 560, size: 118, floor: 616 },
  ball: { x: 536, y: 628, size: 72, floor: 662 },
  drum: { x: 760, y: 590, size: 94, floor: 636 },
  radio: { x: 646, y: 604, size: 86, floor: 640 },
  flashlight: { x: 320, y: 610, size: 70, angle: -10, floor: 640 },
  // The bunk on the right.
  teddy: { x: 1186, y: 470, size: 94, floor: 512 },
  guitar: { x: 960, y: 560, size: 136, angle: -16, floor: 632 },
  kite: { x: 1178, y: 212, size: 120, angle: 8 },
};

const S = `stroke="${OL}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"`;
const S3 = `stroke="${OL}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"`;

/** Horizontal planks with grain, nails and seams, clipped to a shape by the caller. */
function planks(x0: number, y0: number, x1: number, y1: number, h: number, base: string, seed: number): string {
  const rnd = seeded(seed);
  let out = '';
  for (let y = y0, i = 0; y < y1; y += h, i++) {
    const c = tone(base, (rnd() - 0.5) * 0.16);
    out += `<rect x="${x0}" y="${y}" width="${x1 - x0}" height="${h}" fill="${c}"/>`;
    // Grain: long thin wavy lines.
    for (let k = 0; k < 3; k++) {
      const gy = y + 5 + rnd() * (h - 10);
      let d = `M${x0} ${gy.toFixed(1)}`;
      for (let x = x0; x < x1; x += 60) d += ` q30 ${((rnd() - 0.5) * 4).toFixed(1)} 60 0`;
      out += `<path d="${d}" fill="none" stroke="${tone(base, -0.35)}" stroke-width="1.4" opacity=".35"/>`;
    }
    // Knots.
    if (rnd() < 0.5) {
      const kx = x0 + rnd() * (x1 - x0);
      out += `<ellipse cx="${kx.toFixed(0)}" cy="${(y + h / 2).toFixed(0)}" rx="9" ry="4" fill="${tone(base, -0.3)}" opacity=".55"/>`;
    }
    // Butt joints and nails.
    const off = (i % 2) * 110;
    for (let x = x0 + 60 + off; x < x1; x += 220) {
      out += `<rect x="${x}" y="${y}" width="2" height="${h}" fill="${tone(base, -0.5)}" opacity=".6"/>`;
      out += `<circle cx="${x - 7}" cy="${y + 7}" r="2" fill="#3d2412" opacity=".6"/><circle cx="${x + 9}" cy="${y + h - 7}" r="2" fill="#3d2412" opacity=".6"/>`;
    }
    out += `<rect x="${x0}" y="${y + h - 3}" width="${x1 - x0}" height="3" fill="${tone(base, -0.55)}" opacity=".7"/>`;
    out += `<rect x="${x0}" y="${y}" width="${x1 - x0}" height="2" fill="#fff" opacity=".12"/>`;
  }
  return out;
}

/** Floor boards running to the back wall (vanishing point at the middle). */
function floorBoards(): string {
  let out = '';
  const vx = 640;
  for (let i = -12; i <= 12; i++) {
    const xb = vx + i * 46; // at the back wall (y 460)
    const xf = vx + i * 120; // at the front (y 720)
    out += `<path d="M${xb} 460 L${xf} 720" stroke="#4a2a14" stroke-width="2.5" opacity=".55"/>`;
  }
  // Cross joints, closer together further away.
  for (const [y, w] of [[492, 1.5], [540, 2], [606, 2.5], [690, 3]] as const) {
    out += `<path d="M0 ${y} H1280" stroke="#4a2a14" stroke-width="${w}" opacity=".18"/>`;
  }
  return out;
}

/** One arched stern window: sky, horizon, sea, glazing bars, frame. */
function sternWindow(cx: number, top: number, w: number, h: number, id: string): string {
  const x = cx - w / 2;
  const arch = `M${x} ${top + w / 2} A${w / 2} ${w / 2} 0 0 1 ${x + w} ${top + w / 2} V${top + h} H${x}Z`;
  const bars: string[] = [];
  for (const k of [1 / 3, 2 / 3]) bars.push(`M${x + w * k} ${top + 6} V${top + h}`);
  for (const k of [0.45, 0.72]) bars.push(`M${x} ${top + h * k} H${x + w}`);
  return `<clipPath id="${id}"><path d="${arch}"/></clipPath>
  <g clip-path="url(#${id})">
    <rect x="${x - 200 + (cx - 640) * 0.6}" y="${top - 20}" width="${w + 400}" height="${h + 40}" fill="url(#sky)"/>
    <g transform="translate(${(640 - cx) * 0.35} 0)">${cloud(cx - 30, top + 60, 0.42, 0.95)}${farGull(cx + 20, top + 44, 0.8)}</g>
    <rect x="${x}" y="${top + h * 0.6}" width="${w}" height="${h * 0.4}" fill="url(#sea)"/>
    ${waveRow(x - 10, x + w + 10, top + h * 0.7, 26, 4, '#bfe6ff', 2.5, 0.7)}
    ${waveRow(x - 20, x + w + 10, top + h * 0.85, 34, 5, '#bfe6ff', 3, 0.5)}
    <path d="M${x} ${top + h * 0.6} H${x + w}" stroke="#e8f6ff" stroke-width="2" opacity=".8"/>
    <path d="M${x + w * 0.15} ${top + h} L${x + w * 0.55} ${top} L${x + w * 0.75} ${top} L${x + w * 0.35} ${top + h}Z" fill="#fff" opacity=".16"/>
  </g>
  <path d="${bars.join(' ')}" stroke="#5a3418" stroke-width="7"/>
  <path d="${arch}" fill="none" stroke="#5a3418" stroke-width="16"/>
  <path d="${arch}" fill="none" stroke="${OL}" stroke-width="3"/>
  <path d="M${x - 14} ${top + h + 4} H${x + w + 14} V${top + h + 18} H${x - 14}Z" fill="#8a5528" ${S3}/>`;
}

/** The background: walls, windows, ceiling, floor, furniture. */
export const CABIN_BG = svg(1280, 720, `
  <defs>
    ${lin('sky', '#7cc4ec', '#e6f7ff')}
    ${lin('sea', '#3f8fcf', '#0f3556', '#2466a0')}
    ${lin('ceil', '#4a2a14', '#6b3f1f')}
    ${lin('floor', '#8a5528', '#5a3418')}
    ${lin('leftWall', '#7a4a24', '#5a3418')}
    ${lin('desk', '#9c5f2e', '#6b3f1f')}
    ${lin('deskTop', '#c58a52', '#a4693a')}
    ${lin('chest', '#a4693a', '#6b3f1f')}
    ${lin('blanket', '#2f6f9f', '#1b4965')}
    ${lin('rug', '#b5383f', '#8f2a30')}
    <radialGradient id="glow" cx=".5" cy=".35" r=".7"><stop offset="0" stop-color="#fff4d0" stop-opacity=".38"/><stop offset=".6" stop-color="#ffd98a" stop-opacity=".08"/><stop offset="1" stop-color="#ffd98a" stop-opacity="0"/></radialGradient>
    <radialGradient id="vignette" cx=".5" cy=".45" r=".75"><stop offset=".55" stop-color="#1d1f3a" stop-opacity="0"/><stop offset="1" stop-color="#1d1f3a" stop-opacity=".55"/></radialGradient>
    <linearGradient id="beam" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff6d8" stop-opacity=".35"/><stop offset="1" stop-color="#fff6d8" stop-opacity="0"/></linearGradient>
    <clipPath id="back"><rect x="200" y="70" width="880" height="390"/></clipPath>
    <clipPath id="lw"><path d="M0 0 L200 70 V460 L0 620Z"/></clipPath>
    <clipPath id="rw"><path d="M1280 0 L1080 70 V460 L1280 620Z"/></clipPath>
    <clipPath id="porthole"><circle cx="96" cy="236" r="44"/></clipPath>
  </defs>

  <!-- back wall -->
  <g clip-path="url(#back)">${planks(200, 70, 1080, 460, 39, '#a8703e', 7)}</g>
  <!-- wainscot under the windows -->
  <rect x="200" y="392" width="880" height="68" fill="#7a4a24"/>
  <path d="M200 392 H1080" stroke="#c58a52" stroke-width="5"/>
  ${[260, 380, 900, 1020].map((x) => `<rect x="${x - 40}" y="404" width="80" height="44" rx="4" fill="none" stroke="#5a3418" stroke-width="3"/>`).join('')}

  <!-- left wall (hull side) with ribs and a porthole -->
  <g clip-path="url(#lw)">
    <rect width="200" height="620" fill="url(#leftWall)"/>
    ${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => `<path d="M0 ${-10 + i * 56} L200 ${70 + i * 34}" stroke="#4a2a14" stroke-width="2" opacity=".5"/>`).join('')}
    <path d="M70 0 L70 600" stroke="#5a3418" stroke-width="16"/><path d="M64 0 L64 600" stroke="#c58a52" stroke-width="2" opacity=".5"/>
    <path d="M160 40 L160 520" stroke="#5a3418" stroke-width="12"/>
  </g>
  <g clip-path="url(#porthole)">
    <rect x="40" y="180" width="120" height="120" fill="url(#sky)"/>
    <rect x="40" y="246" width="120" height="60" fill="url(#sea)"/>
    ${waveRow(40, 160, 262, 22, 3, '#bfe6ff', 2, 0.7)}
  </g>
  <circle cx="96" cy="236" r="44" fill="none" stroke="#d9a441" stroke-width="12"/>
  <circle cx="96" cy="236" r="52" fill="none" stroke="${OL}" stroke-width="3"/>
  <circle cx="96" cy="236" r="38" fill="none" stroke="#8a5a00" stroke-width="2"/>
  ${[0, 60, 120, 180, 240, 300].map((a) => `<circle cx="${(96 + 48 * Math.cos((a * Math.PI) / 180)).toFixed(1)}" cy="${(236 + 48 * Math.sin((a * Math.PI) / 180)).toFixed(1)}" r="3" fill="#fff3c4" stroke="#8a5a00" stroke-width="1"/>`).join('')}
  <path d="M70 212 Q86 198 104 202" stroke="#fff" stroke-width="4" fill="none" opacity=".6" stroke-linecap="round"/>

  <!-- a little wall shelf under the porthole -->
  <path d="M40 372 L160 368 L160 382 L40 388Z" fill="#8a5528" ${S3}/>
  <path d="M60 386 L72 410 M140 380 L128 404" stroke="#5a3418" stroke-width="6" stroke-linecap="round"/>

  <!-- right wall -->
  <g clip-path="url(#rw)">
    <rect x="1080" width="200" height="620" fill="url(#leftWall)"/>
    ${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => `<path d="M1280 ${-10 + i * 56} L1080 ${70 + i * 34}" stroke="#4a2a14" stroke-width="2" opacity=".5"/>`).join('')}
    <path d="M1210 0 L1210 600" stroke="#5a3418" stroke-width="16"/>
    <path d="M1120 40 L1120 520" stroke="#5a3418" stroke-width="12"/>
  </g>

  <!-- ceiling with beams -->
  <path d="M0 0 H1280 L1080 70 H200Z" fill="url(#ceil)"/>
  ${[300, 520, 760, 980].map((x) => `<path d="M${x - 10} 70 L${(x - 640) * 1.9 + 640 - 26} 0 H${(x - 640) * 1.9 + 640 + 26} L${x + 10} 70Z" fill="#3d2412" opacity=".75"/>`).join('')}
  <path d="M200 70 H1080" stroke="#3d2412" stroke-width="10"/>
  <path d="M200 76 H1080" stroke="#c58a52" stroke-width="2" opacity=".4"/>
  <path d="M0 0 L200 70 M1280 0 L1080 70" stroke="#3d2412" stroke-width="8"/>

  <!-- floor -->
  <path d="M200 460 H1080 L1280 620 V720 H0 V620Z" fill="url(#floor)"/>
  <path d="M0 620 L200 460 H1080 L1280 620 V720 H0Z" fill="none"/>
  ${floorBoards()}
  <path d="M200 460 H1080" stroke="#3d2412" stroke-width="6"/>
  <path d="M0 620 L200 460 M1280 620 L1080 460" stroke="#3d2412" stroke-width="6"/>

  <!-- three stern windows -->
  ${sternWindow(512, 96, 112, 196, 'sw1')}
  ${sternWindow(640, 86, 124, 206, 'sw2')}
  ${sternWindow(768, 96, 112, 196, 'sw3')}

  <!-- light from the windows on the floor -->
  <path d="M440 470 L840 470 L1010 720 L270 720Z" fill="url(#beam)"/>
  <ellipse cx="640" cy="250" rx="520" ry="330" fill="url(#glow)"/>

  <!-- framed sea chart on the right -->
  <rect x="1010" y="360" width="56" height="70" rx="3" fill="#f1dfb4" stroke="#5a3418" stroke-width="6"/>
  <path d="M1018 380 q12 -8 20 4 t22 2 M1020 410 q10 6 20 -4" stroke="#8a5528" stroke-width="2" fill="none"/>
  <!-- hooks for the key and the swords board -->
  <circle cx="1032" cy="268" r="5" fill="#d9a441" stroke="${OL}" stroke-width="2"/>
  <ellipse cx="985" cy="162" rx="84" ry="66" fill="#6b3f1f" stroke="${OL}" stroke-width="4"/>
  <ellipse cx="985" cy="162" rx="72" ry="54" fill="#8a5528"/>
  <ellipse cx="985" cy="162" rx="72" ry="54" fill="none" stroke="#c58a52" stroke-width="2" opacity=".6"/>

  <!-- bookshelf -->
  <rect x="214" y="96" width="232" height="316" fill="#4a2a14" ${S}/>
  <rect x="226" y="106" width="208" height="296" fill="#2e1a0c"/>
  ${[196, 300, 404].map((y) => `<rect x="214" y="${y}" width="232" height="14" fill="#8a5528" ${S3}/><rect x="226" y="${y - 6}" width="208" height="6" fill="#000" opacity=".25"/>`).join('')}
  ${books(398, 196)}${books(398, 300)}${books(398, 404)}
  <rect x="206" y="86" width="248" height="16" fill="#8a5528" ${S3}/>

  <!-- the captain's desk -->
  <path d="M418 382 H862 L884 404 H396Z" fill="url(#deskTop)" ${S}/>
  <path d="M396 404 H884 V500 H396Z" fill="url(#desk)" ${S}/>
  ${[0, 1, 2].map((i) => `<rect x="${420 + i * 156}" y="420" width="128" height="34" rx="4" fill="#7a4a24" ${S3}/><circle cx="${484 + i * 156}" cy="437" r="5" fill="#d9a441" stroke="${OL}" stroke-width="2"/>`).join('')}
  <rect x="404" y="500" width="22" height="28" fill="#4a2a14"/><rect x="854" y="500" width="22" height="28" fill="#4a2a14"/>
  <ellipse cx="640" cy="530" rx="260" ry="14" fill="#1d1f3a" opacity=".22"/>
  <!-- a chart and an inkwell on the desk -->
  <path d="M530 384 L700 384 L706 396 L524 396Z" fill="#f1dfb4" opacity=".9"/>
  <path d="M548 390 q20 -4 40 0 t40 0" stroke="#8a5528" stroke-width="1.5" fill="none"/>
  <!-- a glass dome for the treasure -->
  <path d="M808 382 V340 A32 32 0 0 1 872 340 V382" fill="#dff3ff" fill-opacity=".16" stroke="#e8f6ff" stroke-width="3" opacity=".9"/>
  <path d="M818 346 Q822 320 844 314" stroke="#fff" stroke-width="4" fill="none" opacity=".7" stroke-linecap="round"/>
  <rect x="802" y="378" width="76" height="8" rx="3" fill="#5a3418"/>

  <!-- rug -->
  <ellipse cx="620" cy="628" rx="330" ry="72" fill="#1d1f3a" opacity=".18"/>
  <ellipse cx="620" cy="620" rx="322" ry="68" fill="url(#rug)" ${S}/>
  <ellipse cx="620" cy="620" rx="280" ry="54" fill="none" stroke="#f2c14e" stroke-width="5"/>
  <ellipse cx="620" cy="620" rx="190" ry="34" fill="none" stroke="#f2c14e" stroke-width="3" stroke-dasharray="14 10"/>
  <ellipse cx="620" cy="620" rx="70" ry="13" fill="#f2c14e" opacity=".8"/>

  <!-- sea chest, front left -->
  <path d="M60 574 L316 574 L330 600 V700 H46 V600Z" fill="url(#chest)" ${S}/>
  <path d="M46 600 H330" stroke="${OL}" stroke-width="4"/>
  <path d="M64 574 Q188 538 312 574" fill="#8a5528" ${S}/>
  ${[90, 288].map((x) => `<rect x="${x - 10}" y="572" width="20" height="128" fill="#6c6f7d" stroke="${OL}" stroke-width="3"/>`).join('')}
  <rect x="172" y="606" width="32" height="38" rx="4" fill="#d9a441" stroke="${OL}" stroke-width="3"/><circle cx="188" cy="622" r="5" fill="${OL}"/>
  <ellipse cx="186" cy="574" rx="70" ry="12" fill="#b5383f" stroke="${OL}" stroke-width="3"/>

  <!-- bunk on the right -->
  <path d="M1000 470 L1280 460 V640 L1000 640Z" fill="#6b3f1f" ${S}/>
  <path d="M1012 500 L1280 492 V560 L1012 566Z" fill="#f4ede1" ${S3}/>
  <path d="M1040 520 Q1120 500 1280 512 V600 L1030 604 Q1016 560 1040 520Z" fill="url(#blanket)" ${S3}/>
  ${[1080, 1140, 1200, 1260].map((x) => `<path d="M${x} 516 L${x - 12} 600" stroke="#8fc1e3" stroke-width="3" opacity=".6"/>`).join('')}
  <path d="M1132 490 Q1200 470 1262 486 Q1270 510 1250 516 Q1190 508 1140 518 Q1124 504 1132 490Z" fill="#fffaf0" ${S3}/>
  <rect x="996" y="440" width="22" height="210" fill="#5a3418" ${S3}/>
  <path d="M1000 640 H1280" stroke="${OL}" stroke-width="4"/>

  <!-- warm shade at the edges -->
  <rect width="1280" height="720" fill="url(#vignette)"/>
`);

/** A row of books leaning at the right end of a shelf. */
function books(right: number, shelfY: number): string {
  const rnd = seeded(right + shelfY);
  const colors = ['#b5383f', '#2f6f9f', '#43aa8b', '#d9a441', '#6a4c93'];
  let out = '';
  let x = right;
  for (let i = 0; i < 4; i++) {
    const w = 8 + Math.round(rnd() * 5);
    const h = 52 + Math.round(rnd() * 22);
    out += `<rect x="${x}" y="${shelfY - h}" width="${w}" height="${h}" fill="${colors[(i + shelfY) % colors.length]}" stroke="${OL}" stroke-width="2"/>`;
    out += `<rect x="${x + 1}" y="${shelfY - h + 8}" width="${w - 2}" height="3" fill="#ffd166" opacity=".8"/>`;
    x += w + 1;
  }
  return out;
}

/** The oil lamp hanging from the ceiling; swings around its top. */
export const LAMP = svg(80, 160, `
  <defs>${lin('brass', '#ffe08a', '#a8741a')}
    <radialGradient id="flame" cx=".5" cy=".6" r=".5"><stop offset="0" stop-color="#fffbe0"/><stop offset=".5" stop-color="#ffd166"/><stop offset="1" stop-color="#f4a261" stop-opacity="0"/></radialGradient></defs>
  <path d="M40 0 V70" stroke="#3d2412" stroke-width="4" stroke-dasharray="6 3"/>
  <path d="M22 76 H58 L52 86 H28Z" fill="url(#brass)" ${S3}/>
  <path d="M26 86 Q14 112 26 136 H54 Q66 112 54 86Z" fill="#fff2c4" fill-opacity=".55" ${S3}/>
  <ellipse cx="40" cy="116" rx="12" ry="18" fill="url(#flame)"/>
  <path d="M22 136 H58 L54 150 H26Z" fill="url(#brass)" ${S3}/>
  <path d="M32 92 Q28 110 32 128" stroke="#fff" stroke-width="3" fill="none" opacity=".6"/>
`);

/** Rumb's perch: a ring on a stand. */
export const PERCH = svg(140, 60, `
  <rect x="10" y="22" width="120" height="12" rx="6" fill="#a4693a" ${S3}/>
  <rect x="64" y="34" width="12" height="26" fill="#6b3f1f" ${S3}/>
`);
