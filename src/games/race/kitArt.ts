import type Phaser from 'phaser';
import { carSvg } from './art';
import { planeSvg } from '../flight/art';
import { PLANES, type Plane } from '../flight/logic';
import { CARS, type Car, type Progress } from './logic';
import { installed, PAINT, partKey, type Part, type PartColor } from './kit';

/**
 * The parts drawn on the cars and planes (seen from behind, as in the race),
 * and each part alone on a card for the mechanic's question. Same style as the
 * rest of the race art: thick dark outline, a soft highlight.
 */

const OL = '#2b2d42';
const S = `stroke="${OL}" stroke-width="6" stroke-linejoin="round" stroke-linecap="round"`;
const T = `stroke="${OL}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"`;
const svg = (w: number, h: number, body: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;

const paint = (c: PartColor) => PAINT[c];
/** A glowing lamp. */
const lamp = (x: number, y: number, r: number, c: PartColor) => `<circle cx="${x}" cy="${y}" r="${r * 2}" fill="${paint(c)}" opacity=".3"/><circle cx="${x}" cy="${y}" r="${r}" fill="${paint(c)}" ${T}/><circle cx="${x - r * 0.35}" cy="${y - r * 0.35}" r="${r * 0.3}" fill="#fff" opacity=".8"/>`;
const star = (x: number, y: number, r: number, c: PartColor) => {
  const pts = Array.from({ length: 10 }, (_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.45 : r;
    return `${(x + Math.cos(a) * rr).toFixed(1)},${(y + Math.sin(a) * rr).toFixed(1)}`;
  }).join(' ');
  return `<polygon points="${pts}" fill="${paint(c)}" ${T}/>`;
};
/** A flag on a pole: the pole from (x, base) up to `top`, the cloth to the side `dir`. */
const flag = (x: number, base: number, top: number, c: PartColor, big: boolean, dir = 1) => {
  const w = big ? 46 : 28;
  const h = big ? 32 : 20;
  return `<path d="M${x} ${base} V${top}" stroke="${OL}" stroke-width="6" stroke-linecap="round"/><path d="M${x} ${base} V${top}" stroke="#adb5bd" stroke-width="2.5" stroke-linecap="round"/>
    <path d="M${x} ${top + 2} C${x + dir * w * 0.4} ${top - 4} ${x + dir * w * 0.6} ${top + 8} ${x + dir * w} ${top + 2} L${x + dir * w} ${top + h} C${x + dir * w * 0.6} ${top + h + 6} ${x + dir * w * 0.4} ${top + h - 6} ${x} ${top + h}Z" fill="${paint(c)}" ${T}/>`;
};
const puff = (x: number, y: number, r: number, c: PartColor) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${paint(c)}" opacity=".55"/><circle cx="${x - r * 0.3}" cy="${y - r * 0.3}" r="${r * 0.45}" fill="#fff" opacity=".35"/>`;

// ---------- cars ----------

interface CarSpots {
  tyres: [number, number, number, number][];
  lights: [number, number][];
  /** Spoiler: centre y and half width (big). */
  spoiler: { y: number; w: number; post: number };
  flag: { x: number; base: number; top: number; dir: number };
  mirrors: [number, number][];
  stripes: { y1: number; y2: number }[];
  bumper: [number, number, number, number];
  stars: [number, number][];
}

const CAR_SPOTS: Record<Car['shape'], CarSpots> = {
  formula: {
    tyres: [[8, 112, 92, 134], [300, 112, 92, 134]],
    lights: [[101, 92], [299, 92]],
    spoiler: { y: 30, w: 120, post: 0 },
    flag: { x: 54, base: 114, top: 8, dir: -1 },
    mirrors: [[128, 112], [272, 112]],
    stripes: [{ y1: 130, y2: 204 }],
    bumper: [112, 226, 176, 16],
    stars: [[150, 168], [250, 168]],
  },
  super: {
    tyres: [[36, 176, 74, 66], [290, 176, 74, 66]],
    lights: [[176, 30], [224, 30]],
    spoiler: { y: 82, w: 150, post: 104 },
    flag: { x: 354, base: 124, top: 14, dir: 1 },
    mirrors: [[92, 106], [308, 106]],
    stripes: [{ y1: 40, y2: 60 }, { y1: 114, y2: 162 }, { y1: 194, y2: 238 }],
    bumper: [34, 226, 332, 14],
    stars: [[132, 192], [268, 192]],
  },
  rally: {
    tyres: [[44, 182, 72, 62], [284, 182, 72, 62]],
    lights: [[130, 16], [176, 16], [224, 16], [270, 16]],
    spoiler: { y: 102, w: 150, post: 122 },
    flag: { x: 352, base: 126, top: 14, dir: 1 },
    mirrors: [[66, 112], [334, 112]],
    stripes: [{ y1: 40, y2: 60 }, { y1: 124, y2: 152 }, { y1: 188, y2: 200 }],
    bumper: [40, 204, 320, 20],
    stars: [[132, 162], [268, 162]],
  },
  buggy: {
    tyres: [[6, 104, 104, 142], [290, 104, 104, 142]],
    lights: [[160, 52], [200, 46], [240, 52]],
    spoiler: { y: 18, w: 110, post: 40 },
    flag: { x: 268, base: 58, top: 4, dir: 1 },
    mirrors: [[124, 122], [276, 122]],
    stripes: [{ y1: 152, y2: 160 }, { y1: 208, y2: 238 }],
    bumper: [96, 238, 208, 12],
    stars: [[140, 214], [260, 214]],
  },
};

const FLEET_CARS: typeof CAR_SPOTS = {
  formula: { ...CAR_SPOTS.formula, lights: [[104, 79], [296, 79]], spoiler: { y: 77, w: 136, post: 0 }, bumper: [108, 213, 184, 14] },
  super: { ...CAR_SPOTS.super, tyres: [[12, 161, 58, 75], [330, 161, 58, 75]], bumper: [49, 201, 302, 14], lights: [[176, 46], [224, 46]] },
  rally: { ...CAR_SPOTS.rally, tyres: [[18, 175, 63, 74], [319, 175, 63, 74]], lights: [[130, 36], [176, 36], [224, 36], [270, 36]] },
  buggy: { ...CAR_SPOTS.buggy, tyres: [[6, 127, 83, 127], [311, 127, 83, 127]], bumper: [101, 190, 198, 13], stars: [[144, 170], [256, 170]] },
};

function carPart(c: Car, p: Part): string {
  const k = bodies.has(c.id) ? FLEET_CARS[c.shape] : CAR_SPOTS[c.shape];
  const big = p.size !== 'small';
  switch (p.kind) {
    case 'wheels':
      // coloured wheels: the tyre's middle in the part's colour, dark tread over it, a shiny rim edge
      return k.tyres
        .map(([x, y, w, h]) => {
          let tread = '';
          for (let ty = y + 18; ty < y + h - 12; ty += 18) tread += `<path d="M${x + w * 0.22} ${ty} H${x + w * 0.78}" stroke="${OL}" stroke-opacity=".55" stroke-width="5"/>`;
          const edge = x < 200 ? x + w - 9 : x + 9;
          return `<rect x="${x + w * 0.18}" y="${y + 8}" width="${w * 0.64}" height="${h - 16}" rx="${Math.min(16, w / 4)}" fill="${paint(p.color)}" ${T}/>${tread}
            <path d="M${edge} ${y + 12} V${y + h - 12}" stroke="${paint(p.color)}" stroke-width="8" stroke-linecap="round"/>
            <path d="M${x + w * 0.3} ${y + 14} V${y + h - 18}" stroke="#fff" stroke-opacity=".45" stroke-width="5" stroke-linecap="round"/>`;
        })
        .join('');
    case 'lights': {
      const r = 11;
      let bar = '';
      if (c.shape === 'super' || c.shape === 'buggy') {
        const xs = k.lights.map(([x]) => x);
        const y = k.lights[0]![1];
        bar = `<rect x="${Math.min(...xs) - 20}" y="${y - 10}" width="${Math.max(...xs) - Math.min(...xs) + 40}" height="20" rx="8" fill="${OL}"/>`;
      }
      return bar + k.lights.map(([x, y]) => lamp(x, y, r, p.color)).join('');
    }
    case 'flag':
      return flag(k.flag.x, k.flag.base, k.flag.top, p.color, big, k.flag.dir);
    case 'stars':
      return k.stars.map(([x, y]) => star(x, y, 15, p.color)).join('');
    case 'stripes':
      return k.stripes.map(({ y1, y2 }) => `<rect x="178" y="${y1}" width="16" height="${y2 - y1}" fill="${paint(p.color)}" opacity=".95"/><rect x="206" y="${y1}" width="16" height="${y2 - y1}" fill="${paint(p.color)}" opacity=".95"/>`).join('');
    case 'mirrors':
      return k.mirrors
        .map(([x, y]) => {
          const d = x < 200 ? -1 : 1;
          return `<path d="M${x} ${y + 12} L${x + d * 4} ${y + 4}" stroke="${OL}" stroke-width="7" stroke-linecap="round"/>
            <ellipse cx="${x + d * 12}" cy="${y - 6}" rx="22" ry="15" fill="${paint(p.color)}" ${T}/>
            <ellipse cx="${x + d * 12}" cy="${y - 6}" rx="12" ry="8" fill="#bde0fe"/>`;
        })
        .join('');
    case 'spoiler': {
      const w = big ? k.spoiler.w : k.spoiler.w * 0.7;
      const y = k.spoiler.y;
      const h = big ? 22 : 16;
      const posts = k.spoiler.post ? `<path d="M${200 - w * 0.6} ${y} V${k.spoiler.post} M${200 + w * 0.6} ${y} V${k.spoiler.post}" stroke="${OL}" stroke-width="10" stroke-linecap="round"/>` : '';
      return `${posts}<rect x="${200 - w}" y="${y - h / 2}" width="${w * 2}" height="${h}" rx="7" fill="${paint(p.color)}" ${S}/>
        <rect x="${200 - w - 8}" y="${y - h / 2 - 8}" width="14" height="${h + 16}" rx="4" fill="${paint(p.color)}" ${T}/><rect x="${200 + w - 6}" y="${y - h / 2 - 8}" width="14" height="${h + 16}" rx="4" fill="${paint(p.color)}" ${T}/>
        <path d="M${200 - w + 14} ${y - h / 2 + 5} H${200 - 10}" stroke="#fff" stroke-opacity=".5" stroke-width="4" stroke-linecap="round"/>`;
    }
    case 'bumper': {
      const [x, y, w, h] = k.bumper;
      return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}" fill="${paint(p.color)}" ${T}/>
        <circle cx="${x + 18}" cy="${y + h / 2}" r="3.5" fill="${OL}"/><circle cx="${x + w - 18}" cy="${y + h / 2}" r="3.5" fill="${OL}"/>
        <path d="M${x + 26} ${y + 4} H${x + w * 0.45}" stroke="#fff" stroke-opacity=".55" stroke-width="3" stroke-linecap="round"/>`;
    }
    default:
      return '';
  }
}

/** A car with its parts on. */
export function carKitSvg(c: Car, parts: readonly Part[]): string {
  const base = illustrated(c.id) ?? carSvg(c);
  if (!parts.length) return base;
  return base.replace(/<\/svg>$/, `${parts.map((p) => carPart(c, p)).join('')}</svg>`);
}

// ---------- planes ----------

const CX = 210;
interface PlaneSpots {
  /** Wing: y at the centre, half span, half thickness, how much the tips rise. */
  wing: { y: number; span: number; t: number; dih: number };
  /** Top of the fin(s). */
  fins: [number, number][];
  props: [number, number, number][];
  engines: [number, number, number][];
}
const PLANE_SPOTS: Record<Plane['shape'], PlaneSpots> = {
  prop: { wing: { y: 158, span: 190, t: 16, dih: 10 }, fins: [[CX, 22]], props: [[CX, 150, 80]], engines: [] },
  biplane: { wing: { y: 92, span: 186, t: 13, dih: 4 }, fins: [[CX, 40]], props: [[CX, 150, 76]], engines: [] },
  sea: { wing: { y: 100, span: 196, t: 15, dih: -4 }, fins: [[CX, 24]], props: [[CX, 150, 74]], engines: [] },
  twin: { wing: { y: 150, span: 200, t: 15, dih: 6 }, fins: [[CX, 18]], props: [[116, 156, 52], [304, 156, 52]], engines: [[116, 156, 26], [304, 156, 26]] },
  jet: { wing: { y: 156, span: 188, t: 11, dih: -14 }, fins: [[CX - 68, 40], [CX + 68, 40]], props: [], engines: [[CX - 24, 160, 19], [CX + 24, 160, 19]] },
};

// Rear-view wing centres and engine hubs in the 420 × 260 painted cells.
const FLEET_SPOTS: typeof PLANE_SPOTS = {
  prop: { wing: { y: 149, span: 199, t: 16, dih: 5 }, fins: [[CX, 16]], props: [[CX, 135, 93]], engines: [] },
  biplane: { wing: { y: 71, span: 196, t: 15, dih: -3 }, fins: [[CX, 16]], props: [[CX, 140, 90]], engines: [] },
  sea: { wing: { y: 106, span: 197, t: 12, dih: 2 }, fins: [[CX, 14]], props: [[CX, 125, 90]], engines: [] },
  twin: { wing: { y: 149, span: 198, t: 13, dih: 3 }, fins: [[CX, 32]], props: [[128, 117, 56], [292, 117, 56]], engines: [[128, 117, 18], [292, 117, 18]] },
  jet: { wing: { y: 172, span: 194, t: 14, dih: 5 }, fins: [[CX, 16]], props: [], engines: [[CX, 181, 29]] },
};

/** A point on the wing at a share `f` of the half span, on side `side`. */
function onWing(w: PlaneSpots['wing'], side: number, f: number): [number, number] {
  return [CX + side * w.span * f, w.y - w.dih * f];
}

/** Parts drawn under the plane (the propeller blades turn behind the wings) and over it. */
function planePart(pl: Plane, p: Part): { under: string; over: string } {
  const k = bodies.has(pl.id) ? FLEET_SPOTS[pl.shape] : PLANE_SPOTS[pl.shape];
  const big = p.size !== 'small';
  const w = k.wing;
  switch (p.kind) {
    case 'lights':
      return { under: '', over: [-1, 1].map((s) => onWing(w, s, 0.96)).map(([x, y]) => lamp(x, y, 13, p.color)).join('') };
    case 'stars':
      return { under: '', over: [-1, 1].map((s) => onWing(w, s, 0.32)).map(([x, y]) => star(x, y, 18, p.color)).join('') };
    case 'stripes':
      return {
        under: '',
        over: [-1, 1]
          .map((s) => {
            const [x1, y1] = onWing(w, s, 0.46);
            const [x2, y2] = onWing(w, s, 0.56);
            return `<path d="M${x1} ${y1 - w.t + 2} L${x2} ${y2 - w.t + 2} L${x2} ${y2 + w.t - 2} L${x1} ${y1 + w.t - 2}Z" fill="${paint(p.color)}" opacity=".95"/>`;
          })
          .join(''),
      };
    case 'flag': {
      const [x, top] = k.fins[0]!;
      return { under: '', over: flag(x, top + 10, Math.max(2, top - (big ? 22 : 14)), p.color, big, pl.shape === 'jet' ? -1 : 1) };
    }
    case 'tail':
      return {
        under: '',
        over: k.fins.map(([x, top]) => `<path d="M${x - 8} ${top + 30} L${x - 6} ${top + 8} C${x - 4} ${top} ${x + 6} ${top} ${x + 8} ${top + 8} L${x + 10} ${top + 30}Z" fill="${paint(p.color)}" ${T}/>`).join(''),
      };
    case 'smoke': {
      const r = big ? 1.35 : 0.85;
      return {
        under: '',
        over: [-1, 1]
          .map((s) => {
            const [x, y] = onWing(w, s, 0.9);
            return [0, 1, 2].map((i) => puff(x - s * i * 4, Math.min(236, y + 26 + i * 22 * r), (10 + i * 7) * r, p.color)).join('');
          })
          .join(''),
      };
    }
    case 'propeller':
      return {
        under: k.props
          .map(([x, y, r]) => `<g transform="rotate(-24 ${x} ${y})"><ellipse cx="${x}" cy="${y - r * 0.55}" rx="${r * 0.13}" ry="${r * 0.48}" fill="${paint(p.color)}" ${T}/><ellipse cx="${x}" cy="${y + r * 0.55}" rx="${r * 0.13}" ry="${r * 0.48}" fill="${paint(p.color)}" ${T}/>
            <rect x="${x - r * 0.13}" y="${y - r * 1.02}" width="${r * 0.26}" height="${r * 0.16}" fill="#fff" opacity=".8"/><rect x="${x - r * 0.13}" y="${y + r * 0.86}" width="${r * 0.26}" height="${r * 0.16}" fill="#fff" opacity=".8"/></g>`)
          .join(''),
        over: k.props.length > 1 ? k.props.map(([x, y]) => `<circle cx="${x}" cy="${y + 4}" r="8" fill="${paint(p.color)}" ${T}/>`).join('') : '',
      };
    case 'engines':
      return {
        under: '',
        over: k.engines.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r + 10}" fill="${paint(p.color)}" opacity=".35"/><circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${paint(p.color)}" stroke-width="7"/><circle cx="${x}" cy="${y}" r="${r * 0.45}" fill="${paint(p.color)}" opacity=".8"/>`).join(''),
      };
    default:
      return { under: '', over: '' };
  }
}

/** A plane with its parts on. */
export function planeKitSvg(pl: Plane, parts: readonly Part[]): string {
  const base = illustrated(pl.id) ?? planeSvg(pl);
  if (!parts.length) return base;
  const bits = parts.map((p) => planePart(pl, p));
  const under = bits.map((b) => b.under).join('');
  const over = bits.map((b) => b.over).join('');
  return base.replace('</defs>', `</defs>${under}`).replace(/<\/svg>$/, `${over}</svg>`);
}

/** The texture key of a vehicle with these parts (a new key whenever the parts change). */
export function kitKey(base: string, parts: readonly Part[]): string {
  return parts.length ? `${base}~${parts.map(partKey).join('~')}` : base;
}

// ---------- a part alone, for the cards ----------

export const ICON_W = 200;
export const ICON_H = 160;

/** One part on its own, big enough to tell from the others on a card. */
export function partIconSvg(p: Part): string {
  const c = paint(p.color);
  let b = '';
  switch (p.kind) {
    case 'wheels':
      b = [60, 140].map((x) => `<circle cx="${x}" cy="84" r="46" fill="#1f1f24" ${S}/><circle cx="${x}" cy="84" r="26" fill="${c}" ${S}/><circle cx="${x}" cy="84" r="8" fill="${OL}"/>
        ${[0, 72, 144, 216, 288].map((a) => `<path d="M${x} 84 L${x + Math.cos((a * Math.PI) / 180) * 22} ${84 + Math.sin((a * Math.PI) / 180) * 22}" stroke="${OL}" stroke-width="4"/>`).join('')}`).join('');
      break;
    case 'lights':
      b = `<rect x="22" y="64" width="156" height="40" rx="14" fill="${OL}"/>${[56, 100, 144].map((x) => lamp(x, 84, 15, p.color)).join('')}`;
      break;
    case 'flag':
      b = `<path d="M60 150 V14" stroke="${OL}" stroke-width="9" stroke-linecap="round"/><path d="M60 150 V14" stroke="#adb5bd" stroke-width="4" stroke-linecap="round"/>
        <path d="M60 18 C96 8 120 30 160 18 L160 84 C120 96 96 74 60 84Z" fill="${c}" ${S}/>`;
      break;
    case 'stars':
      b = star(66, 70, 44, p.color) + star(146, 100, 34, p.color);
      break;
    case 'stripes':
      b = `<rect x="20" y="30" width="160" height="100" rx="22" fill="#6c757d" ${S}/><rect x="72" y="33" width="20" height="94" fill="${c}"/><rect x="108" y="33" width="20" height="94" fill="${c}"/><rect x="20" y="30" width="160" height="100" rx="22" fill="none" ${S}/>`;
      break;
    case 'mirrors':
      b = [54, 146].map((x, i) => `<path d="M${x + (i ? -30 : 30)} 120 L${x} 92" stroke="${OL}" stroke-width="10" stroke-linecap="round"/><ellipse cx="${x}" cy="72" rx="40" ry="30" fill="${c}" ${S}/><ellipse cx="${x}" cy="72" rx="24" ry="16" fill="#bde0fe"/>`).join('');
      break;
    case 'spoiler':
      b = `<path d="M60 70 V136 M140 70 V136" stroke="${OL}" stroke-width="14" stroke-linecap="round"/><rect x="14" y="44" width="172" height="34" rx="10" fill="${c}" ${S}/>
        <rect x="8" y="30" width="20" height="62" rx="5" fill="${c}" ${S}/><rect x="172" y="30" width="20" height="62" rx="5" fill="${c}" ${S}/><path d="M34 54 H100" stroke="#fff" stroke-opacity=".5" stroke-width="6" stroke-linecap="round"/>`;
      break;
    case 'bumper':
      b = `<path d="M14 70 C14 56 24 50 40 50 H160 C176 50 186 56 186 70 V96 C186 106 178 112 166 112 H34 C22 112 14 106 14 96Z" fill="${c}" ${S}/>
        <circle cx="40" cy="81" r="6" fill="${OL}"/><circle cx="160" cy="81" r="6" fill="${OL}"/><path d="M50 62 H120" stroke="#fff" stroke-opacity=".55" stroke-width="6" stroke-linecap="round"/>`;
      break;
    case 'smoke':
      b = [[46, 110, 30], [92, 82, 36], [146, 54, 40]].map(([x, y, r]) => puff(x!, y!, r!, p.color)).join('');
      break;
    case 'tail':
      b = `<path d="M70 150 L92 26 C96 12 112 12 116 26 L134 150Z" fill="#ced4da" ${S}/><path d="M84 84 L92 26 C96 12 112 12 116 26 L124 84Z" fill="${c}" ${S}/><path d="M30 150 H170" stroke="${OL}" stroke-width="8" stroke-linecap="round"/>`;
      break;
    case 'propeller':
      b = `<g transform="rotate(-24 100 80)"><ellipse cx="100" cy="38" rx="16" ry="40" fill="${c}" ${S}/><ellipse cx="100" cy="122" rx="16" ry="40" fill="${c}" ${S}/></g><circle cx="100" cy="80" r="18" fill="#adb5bd" ${S}/>`;
      break;
    case 'engines':
      b = [56, 144].map((x) => `<circle cx="${x}" cy="80" r="46" fill="${c}" opacity=".35"/><circle cx="${x}" cy="80" r="34" fill="#495057" ${S}/><circle cx="${x}" cy="80" r="22" fill="${c}"/><circle cx="${x}" cy="80" r="9" fill="#fff3b0"/>`).join('');
      break;
  }
  return svg(ICON_W, ICON_H, b);
}

export const iconKey = (p: Part) => `kit-icon-${partKey(p)}`;

// Sheet cells match the original SVG coordinate systems used by the mechanic.
const painted = new Map<string, string>();
const carOrder = ['red','blue','yellow','green','police','taxi','orange','purple','pink','black','silver','gold'];
const planeOrder = ['p-red','p-blue','p-green','p-white','p-yellow','p-orange','p-purple','p-silver','p-black','p-gold'];

export function installVehicles(scene: Phaser.Scene, air: boolean) {
  const sheet = air ? 'planes-atlas' : 'cars-atlas';
  const key = 'illustration-' + sheet;
  const tx = scene.textures;
  if (!tx.exists(key)) return;
  const source = tx.get(key).getSourceImage() as HTMLImageElement;
  const w = air ? 420 : 400, h = 260;
  if (source.width !== 4 * w || source.height !== 3 * h) return;
  const ids = air ? planeOrder : carOrder;
  for (const [i, id] of ids.entries()) {
    const name = (air ? 'race-plane-' : 'race-car-') + id;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(source, (i % 4) * w, Math.floor(i / 4) * h, w, h, 0, 0, w, h);
    if (tx.exists(name)) tx.remove(name);
    if (!tx.addCanvas(name, canvas)) return;
    // Encode only when first needed in the workshop.
    painted.delete(id);
    bodies.set(id, canvas);
  }
  tx.remove(key);
  scene.registry.set('sheet-ready-' + sheet, true);
}

const bodies = new Map<string, HTMLCanvasElement>();
function illustrated(id: string) {
  const c = bodies.get(id);
  if (!c) return;
  if (!painted.has(id)) {
    painted.set(id, `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${c.width}" height="${c.height}" viewBox="0 0 ${c.width} ${c.height}"><defs></defs><image width="${c.width}" height="${c.height}" xlink:href="${c.toDataURL()}"/></svg>`);
  }
  return painted.get(id);
}

// ---------- which vehicle ----------

export interface KitVehicleInfo {
  id: string;
  air: boolean;
  index: number;
  shape: string;
  name: string;
  /** Texture key without parts (the garage's old key). */
  base: string;
  draw: (parts: readonly Part[]) => string;
}

export function vehicleInfo(air: boolean, id: string): KitVehicleInfo {
  if (air) {
    const i = Math.max(0, PLANES.findIndex((p) => p.id === id));
    const pl = PLANES[i]!;
    return { id: pl.id, air, index: i, shape: pl.shape, name: pl.name, base: `race-plane-${pl.id}`, draw: (parts) => planeKitSvg(pl, parts) };
  }
  const i = Math.max(0, CARS.findIndex((c) => c.id === id));
  const c = CARS[i]!;
  return { id: c.id, air, index: i, shape: c.shape, name: c.name, base: `race-car-${c.id}`, draw: (parts) => carKitSvg(c, parts) };
}

/** Every vehicle of the game with its parts on: texture key → SVG (for preload). */
export function kitTextures(air: boolean, p: Progress): Record<string, string> {
  const out: Record<string, string> = {};
  for (const v of air ? PLANES : CARS) {
    const parts = installed(p, v.id);
    if (!parts.length) continue;
    const info = vehicleInfo(air, v.id);
    out[kitKey(info.base, parts)] = info.draw(parts);
  }
  return out;
}

/** The texture key of a vehicle as it is now. */
export const vehicleKey = (air: boolean, id: string, p: Progress) => kitKey(vehicleInfo(air, id).base, installed(p, id));
