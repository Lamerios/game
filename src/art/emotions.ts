/**
 * Emotion portraits of the crew: one face kit (eyes, brows, mouth, props) on
 * six heads, so the same feeling can be shown on different characters. The
 * child learns the feeling, not one picture (generalisation), and the cards
 * are our own crew, not emoji.
 *
 * Used by «Настроение команды» (cards) and by tools/emotion_pictures.ts, which
 * renders the dictionary pictures public/snake/<emotion>.webp from here.
 */
import { lin, tone, vol } from './kit';
import { OL, svg } from './objects';

export const EMOTIONS = [
  'happy', 'sad', 'angry', 'scared',
  'surprised', 'tired', 'sleepy', 'hungry', 'cold', 'hot', 'sick',
  'bored', 'excited', 'proud', 'shy', 'worried',
] as const;
export type Emotion = (typeof EMOTIONS)[number];
/** 'calm' is the neutral face (a question card before the answer); not a word to learn. */
export type Face = Emotion | 'calm';

export const FACE_CHARS = ['kettle', 'raccoon', 'blot', 'walrus', 'strelka', 'general'] as const;
export type FaceChar = (typeof FACE_CHARS)[number];

/** Who is drawn on the dictionary picture of each feeling (every hero gets a few). */
export const PICTURE_CHAR: Record<Emotion, FaceChar> = {
  happy: 'raccoon', sad: 'walrus', angry: 'kettle', scared: 'blot',
  surprised: 'strelka', tired: 'general', sleepy: 'raccoon', hungry: 'walrus',
  cold: 'strelka', hot: 'kettle', sick: 'blot', bored: 'general',
  excited: 'blot', proud: 'strelka', shy: 'raccoon', worried: 'kettle',
};

const S = `stroke="${OL}" stroke-width="6" stroke-linejoin="round" stroke-linecap="round"`;
const S4 = `stroke="${OL}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"`;

/** Where the face sits on a head. */
interface Anchor {
  cx: number;
  /** Eye centre height and half the distance between the eyes. */
  ey: number;
  ex: number;
  er: number;
  /** Mouth centre height and half width. */
  my: number;
  mw: number;
  /** Colour of eyelids (the skin around the eyes). */
  lid: string;
  /** Box of the face, for flush colour (angry red, cold blue, sick green). */
  face: { x: number; y: number; rx: number; ry: number };
  /** Top of the head (steam, Zzz, "!" go above it). */
  top: number;
  /** A light rim under line features drawn on dark fur (the raccoon's mask). */
  halo?: string;
}

interface Head {
  anchor: Anchor;
  /** Behind the face. */
  back: string;
  /** In front of the face (walrus whiskers, raccoon goggles), optional. */
  front?: string;
}

// ---------- heads ----------

const HEADS: Record<FaceChar, Head> = {
  kettle: {
    anchor: { cx: 120, ey: 142, ex: 24, er: 15, my: 186, mw: 22, lid: '#c4ccd4', face: { x: 120, y: 160, rx: 70, ry: 48 }, top: 58 },
    back: `<defs><linearGradient id="kb" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#9aa5b1"/><stop offset=".25" stop-color="#f1f3f5"/><stop offset=".45" stop-color="#ced4da"/><stop offset=".8" stop-color="#adb5bd"/><stop offset="1" stop-color="#6c757d"/></linearGradient>${lin('kl', '#e9ecef', '#8d99ae')}${vol('kn', '#e63946', 0.45, 0.25)}</defs>
      <path d="M176 126 C226 126 230 182 182 194" fill="none" stroke="${OL}" stroke-width="18" stroke-linecap="round"/>
      <path d="M176 126 C220 126 224 178 182 190" fill="none" stroke="#2b2d42" stroke-width="10" stroke-linecap="round"/>
      <path d="M62 150 L18 112 L30 102 L76 130Z" fill="url(#kl)" ${S}/>
      <path d="M44 236 C26 176 52 104 120 104 C188 104 214 176 196 236Z" fill="url(#kb)" ${S}/>
      <path d="M66 136 C74 122 88 114 104 112" fill="none" stroke="#fff" stroke-width="10" stroke-linecap="round"/>
      <ellipse cx="120" cy="106" rx="60" ry="14" fill="url(#kl)" ${S}/>
      <path d="M108 94 V82 H132 V94" fill="#495057" ${S4}/>
      <circle cx="120" cy="76" r="15" fill="url(#kn)" ${S}/><circle cx="114" cy="71" r="4" fill="#fff" opacity=".7"/>`,
  },
  raccoon: {
    anchor: { cx: 120, ey: 128, ex: 32, er: 15, my: 186, mw: 20, lid: '#4a4f57', face: { x: 120, y: 140, rx: 80, ry: 60 }, top: 40, halo: '#dee2e6' },
    back: `<defs>${vol('rf', '#b8c0c8', 0.35, 0.25)}${vol('rg', '#a8dadc', 0.5, 0.15)}</defs>
      <path d="M46 92 L58 34 L96 70Z M194 92 L182 34 L144 70Z" fill="#8d99ae" ${S}/>
      <path d="M60 78 L64 50 L82 70Z M180 78 L176 50 L158 70Z" fill="#f4acb7"/>
      <ellipse cx="120" cy="140" rx="86" ry="74" fill="url(#rf)" ${S}/>
      <path d="M38 150 l-10 8 l12 2 l-6 10 l14 -2 M202 150 l10 8 l-12 2 l6 10 l-14 -2" fill="#c9d1d9" stroke="${OL}" stroke-width="3" stroke-linejoin="round"/>
      <path d="M40 132 C64 100 176 100 200 132 C186 154 150 150 120 144 C90 150 54 154 40 132Z" fill="#343a40"/>
      <ellipse cx="120" cy="180" rx="40" ry="28" fill="#f8f9fa" ${S}/>
      <ellipse cx="120" cy="162" rx="10" ry="7" fill="${OL}"/><circle cx="116" cy="160" r="2.5" fill="#fff"/>
      <path d="M64 82 H176" stroke="#6b4f2a" stroke-width="8" stroke-linecap="round"/>
      <circle cx="94" cy="80" r="17" fill="#ffd166" ${S4}/><circle cx="146" cy="80" r="17" fill="#ffd166" ${S4}/>
      <circle cx="94" cy="80" r="11" fill="url(#rg)" stroke="${OL}" stroke-width="2"/><circle cx="146" cy="80" r="11" fill="url(#rg)" stroke="${OL}" stroke-width="2"/>
      <path d="M88 76 l5 -4 M140 76 l5 -4" stroke="#fff" stroke-width="3" stroke-linecap="round"/>`,
  },
  blot: {
    anchor: { cx: 120, ey: 136, ex: 30, er: 17, my: 186, mw: 24, lid: '#7b2cbf', face: { x: 120, y: 150, rx: 80, ry: 56 }, top: 30 },
    back: `<defs>${vol('bo', '#8a3fd1', 0.3, 0.3)}${lin('bh', '#3a3a5c', '#16162a')}</defs>
      ${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
        const x = 46 + i * 21;
        const dir = i % 2 ? 1 : -1;
        const d = `M${x} 196 C${x + dir * 8} 212 ${x - dir * 12} 222 ${x + dir * 4} 236`;
        return `<path d="${d}" fill="none" stroke="${OL}" stroke-width="20" stroke-linecap="round"/><path d="${d}" fill="none" stroke="#7b2cbf" stroke-width="11" stroke-linecap="round"/>`;
      }).join('')}
      <path d="M30 206 C14 110 62 66 120 66 C178 66 226 110 210 206Z" fill="url(#bo)" ${S}/>
      <path d="M190 112 C210 140 212 176 206 200 H178 C196 170 196 136 190 112Z" fill="#4a1a80" opacity=".4"/>
      <circle cx="176" cy="112" r="8" fill="#c77dff"/><circle cx="56" cy="168" r="7" fill="#c77dff"/><circle cx="188" cy="176" r="5" fill="#c77dff"/>
      <path d="M50 84 C74 34 166 34 190 84 C150 74 90 74 50 84Z" fill="url(#bh)" ${S}/>
      <path d="M44 86 C82 74 158 74 196 86" fill="none" stroke="#ffd166" stroke-width="5" stroke-linecap="round"/>
      <path d="M108 46 l12 -6 l12 6 l-4 10 h-16Z" fill="#fff" stroke="${OL}" stroke-width="2.5" stroke-linejoin="round"/>
      <circle cx="116" cy="47" r="2.2" fill="${OL}"/><circle cx="124" cy="47" r="2.2" fill="${OL}"/>
      <path d="M104 62 L136 62" stroke="#fff" stroke-width="4" stroke-linecap="round"/>`,
  },
  walrus: {
    anchor: { cx: 120, ey: 112, ex: 28, er: 13, my: 194, mw: 16, lid: '#b08968', face: { x: 120, y: 130, rx: 82, ry: 62 }, top: 30 },
    back: `<defs>${vol('wh', '#c8a27a', 0.35, 0.25)}${lin('wf', '#ef4b57', '#9d0208')}</defs>
      <path d="M20 240 C20 200 50 180 120 180 C190 180 220 200 220 240Z" fill="#a47e5c" ${S}/>
      <ellipse cx="120" cy="134" rx="86" ry="74" fill="url(#wh)" ${S}/>
      <path d="M62 70 H178 L166 44 H74Z" fill="url(#wf)" ${S}/>
      <rect x="56" y="68" width="128" height="12" rx="5" fill="#9d0208" ${S4}/>
      <circle cx="168" cy="70" r="6" fill="#ffd166" ${S4}/>
      <path d="M90 52 L86 64" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".5"/>`,
    front: `<defs>${vol('wm', '#efd9c1', 0.4, 0.12)}${lin('wt', '#ffffff', '#e2dccf')}</defs>
      <path d="M96 166 C94 196 90 214 82 226 C72 210 74 186 80 164Z M144 166 C146 196 150 214 158 226 C168 210 166 186 160 164Z" fill="url(#wt)" ${S4}/>
      <ellipse cx="98" cy="156" rx="28" ry="21" fill="url(#wm)" ${S}/><ellipse cx="142" cy="156" rx="28" ry="21" fill="url(#wm)" ${S}/>
      <g fill="#8a6a4f"><circle cx="86" cy="152" r="2"/><circle cx="96" cy="148" r="2"/><circle cx="90" cy="162" r="2"/><circle cx="154" cy="152" r="2"/><circle cx="144" cy="148" r="2"/><circle cx="150" cy="162" r="2"/></g>
      <path d="M72 154 L44 148 M72 162 L44 166 M168 154 L196 148 M168 162 L196 166" stroke="${OL}" stroke-width="2.5" stroke-linecap="round"/>
      <ellipse cx="120" cy="138" rx="14" ry="9" fill="${OL}"/><ellipse cx="116" cy="135" rx="4" ry="2.5" fill="#fff" opacity=".6"/>`,
  },
  strelka: {
    anchor: { cx: 120, ey: 128, ex: 28, er: 15, my: 172, mw: 22, lid: '#9ad8e8', face: { x: 120, y: 148, rx: 62, ry: 44 }, top: 44 },
    back: `<defs>${vol('sb', '#f1f3f5', 0.6, 0.25)}${lin('ss', '#d6f6ff', '#9ad8e8')}${vol('sl', '#ffd166', 0.5, 0.2)}</defs>
      <path d="M120 40 V64" ${S}/><circle cx="120" cy="38" r="10" fill="url(#sl)" ${S}/>
      <path d="M44 160 C16 160 14 196 26 208 M196 160 C224 160 226 196 214 208" fill="none" stroke="${OL}" stroke-width="12" stroke-linecap="round"/>
      <path d="M44 160 C16 160 14 196 26 208 M196 160 C224 160 226 196 214 208" fill="none" stroke="#ced4da" stroke-width="5" stroke-linecap="round"/>
      <rect x="40" y="64" width="160" height="150" rx="34" fill="url(#sb)" ${S}/>
      <rect x="58" y="88" width="124" height="108" rx="20" fill="url(#ss)" ${S}/>
      <path d="M70 98 C86 94 104 94 116 96" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".6"/>
      <circle cx="54" cy="76" r="5" fill="#80ffdb" ${S4}/><circle cx="186" cy="76" r="5" fill="#80ffdb" ${S4}/>
      <circle cx="56" cy="204" r="3" fill="#adb5bd"/><circle cx="184" cy="204" r="3" fill="#adb5bd"/>`,
  },
  general: {
    anchor: { cx: 120, ey: 132, ex: 24, er: 13, my: 178, mw: 20, lid: '#7cc79f', face: { x: 120, y: 148, rx: 60, ry: 50 }, top: 40 },
    back: `<defs>${vol('gs', '#2d6a4f', 0.3, 0.3)}${vol('gh', '#95d5b2', 0.35, 0.22)}${lin('gc', '#ffe38a', '#e0a020')}</defs>
      <path d="M24 240 C24 190 216 190 216 240Z" fill="url(#gs)" ${S}/>
      <path d="M80 238 l14 -30 l52 0 l14 30" fill="none" stroke="#74c69d" stroke-width="5" stroke-linejoin="round"/>
      <path d="M96 196 C96 214 144 214 144 196" fill="url(#gh)" ${S4}/>
      <ellipse cx="120" cy="140" rx="64" ry="60" fill="url(#gh)" ${S}/>
      <path d="M72 168 q6 4 12 0 M156 170 q6 4 12 0" fill="none" stroke="#52b788" stroke-width="3" stroke-linecap="round"/>
      <path d="M74 96 V60 H88 V72 H102 V60 H116 V72 H124 V60 H138 V72 H152 V60 H166 V96Z" fill="url(#gc)" ${S}/>
      <circle cx="96" cy="86" r="4" fill="#e63946"/><circle cx="120" cy="86" r="4" fill="#277da1"/><circle cx="144" cy="86" r="4" fill="#43aa8b"/>
      <path d="M80 66 V88" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".6"/>`,
  },
};

// ---------- face kit ----------

type Eyes = 'normal' | 'wide' | 'happy' | 'closed' | 'half' | 'star' | 'side' | 'angry' | 'down' | 'up' | 'teary';
type Brows = 'none' | 'up' | 'sad' | 'angry' | 'flat' | 'proud';
type Mouth = 'smile' | 'grin' | 'frown' | 'o' | 'bigO' | 'wavy' | 'flat' | 'yawn' | 'lick' | 'chatter' | 'pant' | 'smirk' | 'small' | 'grimace' | 'tiny' | 'sickly';
type Prop = 'tear' | 'tears' | 'sweat' | 'sweats' | 'steam' | 'zzz' | 'snow' | 'sun' | 'thermo' | 'sparkle' | 'exclaim' | 'medal' | 'blush' | 'shyBlush' | 'food' | 'drool' | 'dots' | 'tremble' | 'bubble' | 'heart';
type Flush = 'red' | 'blue' | 'green' | 'pink';

interface Look {
  eyes: Eyes;
  brows: Brows;
  mouth: Mouth;
  props?: Prop[];
  flush?: Flush;
  /** Tilt of the whole portrait in degrees (proud chin up). */
  tilt?: number;
}

const LOOKS: Record<Face, Look> = {
  calm: { eyes: 'normal', brows: 'none', mouth: 'small' },
  happy: { eyes: 'happy', brows: 'proud', mouth: 'grin', props: ['blush'] },
  sad: { eyes: 'teary', brows: 'sad', mouth: 'frown', props: ['tear'] },
  angry: { eyes: 'angry', brows: 'angry', mouth: 'grimace', props: ['steam'], flush: 'red' },
  scared: { eyes: 'wide', brows: 'sad', mouth: 'wavy', props: ['sweat', 'tremble'], flush: 'blue' },
  surprised: { eyes: 'wide', brows: 'up', mouth: 'bigO', props: ['exclaim'] },
  tired: { eyes: 'half', brows: 'flat', mouth: 'yawn', props: ['sweat'] },
  sleepy: { eyes: 'closed', brows: 'none', mouth: 'tiny', props: ['zzz', 'bubble'] },
  hungry: { eyes: 'up', brows: 'up', mouth: 'lick', props: ['food', 'drool'] },
  cold: { eyes: 'normal', brows: 'sad', mouth: 'chatter', props: ['snow', 'tremble'], flush: 'blue' },
  hot: { eyes: 'half', brows: 'sad', mouth: 'pant', props: ['sweats', 'sun'], flush: 'red' },
  sick: { eyes: 'half', brows: 'sad', mouth: 'sickly', props: ['thermo'], flush: 'green' },
  bored: { eyes: 'side', brows: 'flat', mouth: 'flat', props: ['dots'] },
  excited: { eyes: 'star', brows: 'up', mouth: 'grin', props: ['sparkle'] },
  proud: { eyes: 'happy', brows: 'proud', mouth: 'smirk', props: ['medal'], tilt: -7 },
  shy: { eyes: 'down', brows: 'sad', mouth: 'small', props: ['shyBlush', 'heart'] },
  worried: { eyes: 'down', brows: 'sad', mouth: 'sickly', props: ['sweat', 'sweats'] },
};

function eye(x: number, y: number, r: number, kind: Eyes, lid: string, side: -1 | 1, halo?: string): string {
  const rim = (d: string) => (halo ? `<path d="${d}" fill="none" stroke="${halo}" stroke-width="12" stroke-linecap="round"/>` : '');
  const white = (rr: number) => `<circle cx="${x}" cy="${y}" r="${rr}" fill="#fff" ${S4}/>`;
  const pupil = (dx: number, dy: number, rr: number) =>
    `<circle cx="${x + dx}" cy="${y + dy}" r="${rr}" fill="#3d2b1f"/><circle cx="${x + dx}" cy="${y + dy}" r="${rr * 0.62}" fill="${OL}"/><circle cx="${x + dx + rr * 0.4}" cy="${y + dy - rr * 0.45}" r="${rr * 0.36}" fill="#fff"/>`;
  switch (kind) {
    case 'happy':
      return rim(`M${x - r} ${y + r * 0.35} Q${x} ${y - r * 1.2} ${x + r} ${y + r * 0.35}`) + `<path d="M${x - r} ${y + r * 0.35} Q${x} ${y - r * 1.2} ${x + r} ${y + r * 0.35}" fill="none" stroke="${OL}" stroke-width="6" stroke-linecap="round"/>`;
    case 'closed':
      return rim(`M${x - r} ${y} Q${x} ${y + r * 0.9} ${x + r} ${y}`) + `<path d="M${x - r} ${y} Q${x} ${y + r * 0.9} ${x + r} ${y}" fill="none" stroke="${OL}" stroke-width="6" stroke-linecap="round"/><path d="M${x - r * 0.6} ${y + r * 0.55} l-3 6 M${x} ${y + r * 0.7} v7 M${x + r * 0.6} ${y + r * 0.55} l3 6" stroke="${OL}" stroke-width="3" stroke-linecap="round"/>`;
    case 'star': {
      const pts = Array.from({ length: 10 }, (_, i) => {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const rr = i % 2 ? r * 0.55 : r * 1.35;
        return `${(x + Math.cos(a) * rr).toFixed(1)},${(y + Math.sin(a) * rr).toFixed(1)}`;
      }).join(' ');
      return `<polygon points="${pts}" fill="#ffd166" ${S4}/><circle cx="${x - r * 0.25}" cy="${y - r * 0.3}" r="${r * 0.22}" fill="#fff"/>`;
    }
    case 'wide':
      return white(r * 1.22) + pupil(0, 0, r * 0.36);
    case 'half':
      return white(r) + pupil(0, r * 0.3, r * 0.5) +
        `<path d="M${x - r - 2} ${y + 1} A${r + 2} ${r + 2} 0 0 1 ${x + r + 2} ${y + 1}Z" fill="${lid}" ${S4}/>`;
    case 'angry': {
      // A lid cut slanting down to the nose.
      const inner = x - side * r;
      const outer = x + side * r;
      return white(r) + pupil(-side * r * 0.15, r * 0.15, r * 0.52) +
        `<path d="M${outer + side * 3} ${y - r - 3} L${outer + side * 3} ${y - r * 0.45} L${inner - side * 3} ${y + r * 0.1} L${inner - side * 3} ${y - r - 3}Z" fill="${lid}" ${S4}/>`;
    }
    case 'side':
      return white(r) + pupil(r * 0.42, -r * 0.3, r * 0.45) +
        `<path d="M${x - r - 2} ${y - r * 0.2} H${x + r + 2} A${r + 2} ${r + 2} 0 0 0 ${x - r - 2} ${y - r * 0.2}Z" fill="${lid}" ${S4}/>`;
    case 'down':
      return white(r) + pupil(-side * r * 0.35, r * 0.4, r * 0.48);
    case 'up':
      return white(r) + pupil(r * 0.2, -r * 0.42, r * 0.5);
    case 'teary':
      return white(r) + pupil(0, r * 0.25, r * 0.6) +
        `<circle cx="${x - r * 0.25}" cy="${y + r * 0.05}" r="${r * 0.2}" fill="#fff"/><path d="M${x - r * 0.8} ${y + r * 0.7} Q${x} ${y + r * 1.1} ${x + r * 0.8} ${y + r * 0.7}" fill="none" stroke="#8ecae6" stroke-width="4" stroke-linecap="round"/>`;
    default:
      return white(r) + pupil(0, r * 0.1, r * 0.55);
  }
}

function brow(x: number, y: number, r: number, kind: Brows, side: -1 | 1, halo?: string): string {
  // side −1 = left eye: its inner end is to the right (+r).
  const inner = x - side * r * 1.05;
  const outer = x + side * r * 1.05;
  const by = y - r * 1.55;
  const rim = (d: string, w: number) => (halo ? `<path d="${d}" fill="none" stroke="${halo}" stroke-width="${w + 6}" stroke-linecap="round"/>` : '');
  const line = (d: string) => `${rim(d, 6)}<path d="${d}" fill="none" stroke="${OL}" stroke-width="6" stroke-linecap="round"/>`;
  switch (kind) {
    case 'up':
      return line(`M${outer} ${by - r * 0.3} Q${x} ${by - r * 0.95} ${inner} ${by - r * 0.35}`);
    case 'sad':
      return line(`M${outer} ${by + r * 0.25} Q${x} ${by + r * 0.1} ${inner} ${by - r * 0.55}`);
    case 'angry':
      return `${rim(`M${outer} ${by - r * 0.25} L${inner} ${by + r * 0.55}`, 8)}<path d="M${outer} ${by - r * 0.25} L${inner} ${by + r * 0.55}" fill="none" stroke="${OL}" stroke-width="8" stroke-linecap="round"/>`;
    case 'flat':
      return line(`M${outer} ${by + r * 0.15} L${inner} ${by + r * 0.15}`);
    case 'proud':
      return line(`M${outer} ${by} Q${x} ${by - r * 0.6} ${inner} ${by - r * 0.05}`);
    default:
      return '';
  }
}

function mouth(cx: number, y: number, w: number, kind: Mouth): string {
  const dark = '#7a1020';
  const tongue = '#ff6b81';
  switch (kind) {
    case 'smile':
      return `<path d="M${cx - w} ${y - 4} Q${cx} ${y + w * 0.8} ${cx + w} ${y - 4}" fill="none" stroke="${OL}" stroke-width="5" stroke-linecap="round"/>`;
    case 'grin':
      return `<path d="M${cx - w * 1.2} ${y - 6} Q${cx} ${y - 2} ${cx + w * 1.2} ${y - 6} Q${cx + w} ${y + w * 1.2} ${cx} ${y + w * 1.2} Q${cx - w} ${y + w * 1.2} ${cx - w * 1.2} ${y - 6}Z" fill="${dark}" ${S4}/>
        <path d="M${cx - w * 0.9} ${y - 3} Q${cx} ${y} ${cx + w * 0.9} ${y - 3} L${cx + w * 0.8} ${y + 4} Q${cx} ${y + 6} ${cx - w * 0.8} ${y + 4}Z" fill="#fff"/>
        <path d="M${cx - w * 0.6} ${y + w * 1.05} Q${cx} ${y + w * 0.45} ${cx + w * 0.6} ${y + w * 1.05}Z" fill="${tongue}"/>`;
    case 'frown':
      return `<path d="M${cx - w} ${y + 8} Q${cx} ${y - w * 0.7} ${cx + w} ${y + 8}" fill="none" stroke="${OL}" stroke-width="6" stroke-linecap="round"/>`;
    case 'o':
      return `<ellipse cx="${cx}" cy="${y + 2}" rx="${w * 0.4}" ry="${w * 0.5}" fill="${dark}" ${S4}/>`;
    case 'bigO':
      return `<ellipse cx="${cx}" cy="${y + 4}" rx="${w * 0.62}" ry="${w * 0.85}" fill="${dark}" ${S4}/><ellipse cx="${cx}" cy="${y + w * 0.55}" rx="${w * 0.4}" ry="${w * 0.25}" fill="${tongue}"/>`;
    case 'wavy': {
      const s = (w * 2) / 6;
      let d = `M${cx - w} ${y}`;
      for (let i = 0; i < 6; i++) d += ` q${s / 2} ${i % 2 ? 7 : -7} ${s} 0`;
      return `<path d="M${cx - w} ${y - 2} Q${cx} ${y - 12} ${cx + w} ${y - 2} Q${cx} ${y + 22} ${cx - w} ${y - 2}Z" fill="${dark}" ${S4}/><path d="${d}" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round"/>`;
    }
    case 'flat':
      return `<path d="M${cx - w * 0.7} ${y + 2} L${cx + w * 0.9} ${y - 2}" stroke="${OL}" stroke-width="6" stroke-linecap="round"/>`;
    case 'yawn':
      return `<ellipse cx="${cx}" cy="${y + 6}" rx="${w * 0.7}" ry="${w * 1.05}" fill="${dark}" ${S4}/><ellipse cx="${cx}" cy="${y + w * 0.85}" rx="${w * 0.48}" ry="${w * 0.3}" fill="${tongue}"/>`;
    case 'lick':
      return `<path d="M${cx - w} ${y - 4} Q${cx} ${y + w * 0.8} ${cx + w} ${y - 4}" fill="none" stroke="${OL}" stroke-width="5" stroke-linecap="round"/>
        <path d="M${cx + w * 0.2} ${y + w * 0.32} Q${cx + w * 0.95} ${y + w * 1.25} ${cx + w * 1.05} ${y + w * 0.05} Z" fill="${tongue}" ${S4}/>`;
    case 'chatter': {
      let d = `M${cx - w} ${y + 1}`;
      const s = (w * 2) / 8;
      for (let i = 0; i < 8; i++) d += ` l${s / 2} ${i % 2 ? 6 : -6} l${s / 2} ${i % 2 ? -6 : 6}`;
      return `<rect x="${cx - w - 4}" y="${y - 10}" width="${w * 2 + 8}" height="22" rx="8" fill="#fff" ${S4}/><path d="${d}" fill="none" stroke="${OL}" stroke-width="3" stroke-linejoin="round"/>`;
    }
    case 'pant':
      return `<path d="M${cx - w} ${y - 6} Q${cx} ${y - 2} ${cx + w} ${y - 6} Q${cx + w * 0.8} ${y + w} ${cx} ${y + w} Q${cx - w * 0.8} ${y + w} ${cx - w} ${y - 6}Z" fill="${dark}" ${S4}/>
        <path d="M${cx - w * 0.5} ${y + w * 0.5} Q${cx - w * 0.55} ${y + w * 1.9} ${cx} ${y + w * 1.9} Q${cx + w * 0.55} ${y + w * 1.9} ${cx + w * 0.5} ${y + w * 0.5}Z" fill="${tongue}" ${S4}/><path d="M${cx} ${y + w * 0.8} V${y + w * 1.5}" stroke="#d6336c" stroke-width="3" stroke-linecap="round"/>`;
    case 'smirk':
      return `<path d="M${cx - w * 0.9} ${y + 2} Q${cx - w * 0.1} ${y + w * 0.55} ${cx + w} ${y - w * 0.35}" fill="none" stroke="${OL}" stroke-width="6" stroke-linecap="round"/>`;
    case 'small':
      return `<path d="M${cx - w * 0.5} ${y} Q${cx} ${y + w * 0.4} ${cx + w * 0.5} ${y}" fill="none" stroke="${OL}" stroke-width="5" stroke-linecap="round"/>`;
    case 'tiny':
      return `<ellipse cx="${cx}" cy="${y + 2}" rx="${w * 0.25}" ry="${w * 0.3}" fill="${dark}" ${S4}/>`;
    case 'grimace':
      return `<rect x="${cx - w * 1.05}" y="${y - 9}" width="${w * 2.1}" height="20" rx="8" fill="#fff" ${S4}/><path d="M${cx - w * 1.05} ${y + 1} H${cx + w * 1.05} M${cx - w * 0.35} ${y - 9} V${y + 11} M${cx + w * 0.35} ${y - 9} V${y + 11}" stroke="${OL}" stroke-width="3"/>`;
    case 'sickly':
      return `<path d="M${cx - w * 0.8} ${y + 4} q${w * 0.4} -8 ${w * 0.8} 0 t${w * 0.8} 0" fill="none" stroke="${OL}" stroke-width="5" stroke-linecap="round"/>`;
    default:
      return '';
  }
}

const drop = (x: number, y: number, s = 1, fill = '#8ecae6') =>
  `<path d="M${x} ${y - 12 * s} C${x + 9 * s} ${y} ${x + 9 * s} ${y + 10 * s} ${x} ${y + 10 * s} C${x - 9 * s} ${y + 10 * s} ${x - 9 * s} ${y} ${x} ${y - 12 * s}Z" fill="${fill}" stroke="${OL}" stroke-width="3" stroke-linejoin="round"/><path d="M${x - 3 * s} ${y + 2 * s} q0 4 3 5" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/>`;
const sparkle = (x: number, y: number, s: number, fill = '#ffd166') =>
  `<path d="M${x} ${y - 14 * s} Q${x + 2 * s} ${y - 2 * s} ${x + 14 * s} ${y} Q${x + 2 * s} ${y + 2 * s} ${x} ${y + 14 * s} Q${x - 2 * s} ${y + 2 * s} ${x - 14 * s} ${y} Q${x - 2 * s} ${y - 2 * s} ${x} ${y - 14 * s}Z" fill="${fill}" stroke="${OL}" stroke-width="2.5" stroke-linejoin="round"/>`;
const zed = (x: number, y: number, s: number) =>
  `<path d="M${x} ${y} h${16 * s} l${-16 * s} ${18 * s} h${16 * s}" fill="none" stroke="${OL}" stroke-width="${9 * Math.sqrt(s)}" stroke-linejoin="round" stroke-linecap="round"/><path d="M${x} ${y} h${16 * s} l${-16 * s} ${18 * s} h${16 * s}" fill="none" stroke="#9bf6ff" stroke-width="${4 * Math.sqrt(s)}" stroke-linejoin="round" stroke-linecap="round"/>`;
const flake = (x: number, y: number, s: number) =>
  `<g transform="translate(${x} ${y}) scale(${s})" stroke="${OL}" stroke-width="6" stroke-linecap="round"><path d="M0 -12 V12 M-10 -6 L10 6 M-10 6 L10 -6"/></g><g transform="translate(${x} ${y}) scale(${s})" stroke="#e0fbfc" stroke-width="3" stroke-linecap="round"><path d="M0 -12 V12 M-10 -6 L10 6 M-10 6 L10 -6"/></g>`;
const puff = (x: number, y: number, s: number) =>
  `<g transform="translate(${x} ${y}) scale(${s})"><circle cx="-8" cy="4" r="9" fill="#f1f3f5" ${S4}/><circle cx="6" cy="-4" r="11" fill="#f1f3f5" ${S4}/><circle cx="10" cy="8" r="8" fill="#f1f3f5" ${S4}/><circle cx="-8" cy="4" r="7" fill="#f8f9fa"/><circle cx="6" cy="-4" r="9" fill="#f8f9fa"/><circle cx="10" cy="8" r="6" fill="#f8f9fa"/></g>`;

function prop(p: Prop, a: Anchor): string {
  const { cx, ey, ex, er, my, mw, top } = a;
  const lx = cx - ex;
  const rx = cx + ex;
  switch (p) {
    case 'tear':
      return drop(lx - er * 0.4, ey + er * 1.9, 0.9) + `<path d="M${lx - er * 0.4} ${ey + er} v${er * 0.5}" stroke="#8ecae6" stroke-width="5" stroke-linecap="round"/>`;
    case 'tears':
      return drop(lx - er * 0.4, ey + er * 1.9, 0.9) + drop(rx + er * 0.4, ey + er * 1.9, 0.9);
    case 'sweat':
      return drop(rx + er * 2.4, ey - er * 1.2, 1.1);
    case 'sweats':
      return drop(rx + er * 2.4, ey - er * 1.4, 1.1) + drop(lx - er * 2.4, ey - er * 0.6, 0.9) + drop(rx + er * 2.8, ey + er * 1.4, 0.8);
    case 'steam':
      return puff(cx - 78, top + 6, 1.1) + puff(cx + 80, top + 2, 1.2) +
        `<path d="M${cx - 64} ${top + 26} l-8 -10 M${cx + 64} ${top + 24} l8 -10" stroke="${OL}" stroke-width="4" stroke-linecap="round"/>`;
    case 'zzz':
      return zed(cx + 62, top - 2, 1.1) + zed(cx + 90, top - 30, 0.8) + zed(cx + 108, top - 52, 0.6);
    case 'bubble':
      return `<circle cx="${cx + mw * 0.6}" cy="${my - 26}" r="10" fill="#caf0f8" fill-opacity=".75" stroke="${OL}" stroke-width="2.5"/><circle cx="${cx + mw * 0.6 - 3}" cy="${my - 29}" r="3" fill="#fff"/>`;
    case 'snow':
      return flake(30, 40, 1.1) + flake(206, 54, 0.9) + flake(24, 170, 0.8) + flake(214, 150, 1) +
        `<path d="M${cx - 20} ${my + 24} l4 12 l4 -12 M${cx + 6} ${my + 24} l3 9 l3 -9" fill="#caf0f8" stroke="${OL}" stroke-width="2.5" stroke-linejoin="round"/>`;
    case 'sun':
      return `<g transform="translate(206 34)">${Array.from({ length: 8 }, (_, i) => `<path d="M0 0 L0 -30" transform="rotate(${i * 45})" stroke="#f77f00" stroke-width="6" stroke-linecap="round"/>`).join('')}<circle r="18" fill="#ffd166" ${S4}/></g>`;
    case 'thermo':
      return `<g transform="translate(${cx + mw * 0.4} ${my + 2}) rotate(-28)"><rect x="0" y="-5" width="48" height="10" rx="5" fill="#fff" ${S4}/><rect x="4" y="-2" width="26" height="4" rx="2" fill="#e63946"/><circle cx="46" cy="0" r="7" fill="#e63946" ${S4}/></g>`;
    case 'sparkle':
      return sparkle(36, 52, 1.2) + sparkle(204, 70, 1) + sparkle(24, 150, 0.7) + sparkle(216, 168, 0.8, '#ffafcc');
    case 'exclaim':
      return `<g transform="translate(206 44) rotate(12)"><path d="M-7 -30 H7 L4 6 H-4Z" fill="#e63946" ${S4}/><circle cx="0" cy="18" r="7" fill="#e63946" ${S4}/></g>`;
    case 'medal':
      return `<path d="M104 196 L94 224 M136 196 L146 224" stroke="${OL}" stroke-width="12" stroke-linecap="round"/><path d="M104 196 L94 224 M136 196 L146 224" stroke="#277da1" stroke-width="7" stroke-linecap="round"/>
        <circle cx="120" cy="222" r="16" fill="#ffd166" ${S4}/><path d="M120 212 l3 6 l7 1 l-5 5 l1 7 l-6 -3 l-6 3 l1 -7 l-5 -5 l7 -1Z" fill="#f4a261"/>` + sparkle(196, 196, 0.8);
    case 'blush':
      return `<ellipse cx="${lx - er * 0.6}" cy="${ey + er * 1.8}" rx="${er * 0.9}" ry="${er * 0.5}" fill="#ff8fa3" opacity=".6"/><ellipse cx="${rx + er * 0.6}" cy="${ey + er * 1.8}" rx="${er * 0.9}" ry="${er * 0.5}" fill="#ff8fa3" opacity=".6"/>`;
    case 'shyBlush': {
      const hatch = (x: number) => `<path d="M${x - 10} ${ey + er * 2.1} l6 -9 M${x - 1} ${ey + er * 2.1} l6 -9 M${x + 8} ${ey + er * 2.1} l6 -9" stroke="#e5383b" stroke-width="3" stroke-linecap="round"/>`;
      return `<ellipse cx="${lx - er * 0.4}" cy="${ey + er * 1.7}" rx="${er * 1.3}" ry="${er * 0.75}" fill="#ff4d6d" opacity=".55"/><ellipse cx="${rx + er * 0.4}" cy="${ey + er * 1.7}" rx="${er * 1.3}" ry="${er * 0.75}" fill="#ff4d6d" opacity=".55"/>${hatch(lx - er * 0.4)}${hatch(rx + er * 0.4)}`;
    }
    case 'heart':
      return `<path d="M206 70 c-6 -10 -20 -6 -18 6 c1 8 12 14 18 20 c6 -6 17 -12 18 -20 c2 -12 -12 -16 -18 -6Z" fill="#ff8fa3" ${S4}/>`;
    case 'food':
      return `<g transform="translate(206 196) rotate(18)"><path d="M-6 -36 V-14 M0 -36 V-14 M6 -36 V-14 M-8 -16 Q0 -6 8 -16 M0 -10 V30" fill="none" stroke="${OL}" stroke-width="9" stroke-linecap="round"/><path d="M-6 -36 V-14 M0 -36 V-14 M6 -36 V-14 M-8 -16 Q0 -6 8 -16 M0 -10 V30" fill="none" stroke="#ced4da" stroke-width="4" stroke-linecap="round"/></g>
        <g transform="translate(34 196) rotate(-18)"><ellipse cx="0" cy="-24" rx="10" ry="14" fill="#ced4da" ${S4}/><path d="M0 -10 V30" stroke="${OL}" stroke-width="9" stroke-linecap="round"/><path d="M0 -10 V30" stroke="#ced4da" stroke-width="4" stroke-linecap="round"/></g>`;
    case 'drool':
      return drop(cx - mw * 0.9, my + 18, 0.7, '#caf0f8');
    case 'dots':
      return `<g fill="${OL}"><circle cx="${cx + 56}" cy="${top + 4}" r="7"/><circle cx="${cx + 80}" cy="${top + 4}" r="7"/><circle cx="${cx + 104}" cy="${top + 4}" r="7"/></g>`;
    case 'tremble':
      return `<path d="M26 110 q-8 12 0 24 M14 104 q-8 18 0 36 M214 110 q8 12 0 24 M226 104 q8 18 0 36" fill="none" stroke="${OL}" stroke-width="4" stroke-linecap="round"/>`;
    default:
      return '';
  }
}

const FLUSH: Record<Flush, string> = { red: '#ff4d4d', blue: '#4cc9f0', green: '#80c35a', pink: '#ff8fa3' };

/** One portrait, 240×240, transparent background. */
const PORTRAIT_ANCHORS: Record<FaceChar, Partial<Anchor>> = {
  kettle: { cx: 133, ey: 151, ex: 30, my: 188, top: 34 },
  raccoon: { cx: 122, ey: 147, ex: 39, my: 199, mw: 17, top: 50, halo: '#ffe9c7' },
  blot: { ey: 136, ex: 31, my: 169, mw: 20, top: 29 },
  walrus: { ey: 112, ex: 31, top: 45 },
  strelka: { ey: 126, ex: 31, my: 162, halo: '#a5faff', lid: '#193753', top: 28 },
  general: { ey: 139, ex: 30, er: 15, my: 182, top: 28 },
};

export function faceSvg(char: FaceChar, face: Face, portrait?: string): string {
  const h = HEADS[char];
  const a = portrait ? { ...h.anchor, ...PORTRAIT_ANCHORS[char] } : h.anchor;
  const base = portrait ? `<image width="240" height="240" href="${portrait}"/>` : h.back;
  const look = LOOKS[face];
  const id = `fl-${char}-${face}`;
  const flush = look.flush
    ? `<defs><radialGradient id="${id}"><stop offset="0" stop-color="${FLUSH[look.flush]}" stop-opacity=".55"/><stop offset=".7" stop-color="${FLUSH[look.flush]}" stop-opacity=".3"/><stop offset="1" stop-color="${FLUSH[look.flush]}" stop-opacity="0"/></radialGradient></defs>
       <ellipse cx="${a.face.x}" cy="${look.flush === 'green' ? a.face.y - a.face.ry * 0.3 : a.face.y}" rx="${a.face.rx}" ry="${a.face.ry}" fill="url(#${id})"/>`
    : '';
  const before: Prop[] = (look.props ?? []).filter((p) => p === 'tremble' || p === 'snow' || p === 'sun' || p === 'sparkle');
  const after = (look.props ?? []).filter((p) => !before.includes(p));
  const faceParts =
    eye(a.cx - a.ex, a.ey, a.er, look.eyes, a.lid, -1, a.halo) + eye(a.cx + a.ex, a.ey, a.er, look.eyes, a.lid, 1, a.halo) +
    brow(a.cx - a.ex, a.ey, a.er, look.brows, -1, a.halo) + brow(a.cx + a.ex, a.ey, a.er, look.brows, 1, a.halo);
  // The walrus mouth sits under its moustache, so it is drawn before the front layer.
  const body = `${before.map((p) => prop(p, a)).join('')}
    <g transform="rotate(${look.tilt ?? 0} 120 140)">
      ${base}${flush}${faceParts}${portrait && char === 'strelka'
        ? mouth(a.cx, a.my, a.mw, look.mouth).replaceAll(OL, '#70efff')
        : mouth(a.cx, a.my, a.mw, look.mouth)}${h.front ?? ''}
    </g>
    ${after.map((p) => prop(p, a)).join('')}`;
  return svg(240, 240, body);
}

/** The menu icon: three crew faces fanned like cards. */
export function feelingsIcon(): string {
  const card = (x: number, rot: number, char: FaceChar, face: Face, color: string) => {
    const inner = faceSvg(char, face).replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '').replace(/id="([^"]+)"/g, `id="$1-${char}"`).replace(/url\(#([^)]+)\)/g, `url(#$1-${char})`);
    return `<g transform="rotate(${rot} ${x} 150)"><rect x="${x - 62}" y="64" width="124" height="164" rx="16" fill="${color}" ${S4}/><rect x="${x - 54}" y="72" width="108" height="148" rx="11" fill="${tone(color, 0.75)}"/><g transform="translate(${x - 54} 92) scale(.45)">${inner}</g></g>`;
  };
  return svg(256, 256, card(78, -14, 'walrus', 'sad', '#4895ef') + card(178, 14, 'kettle', 'angry', '#e63946') + card(128, 0, 'raccoon', 'happy', '#ffd166'));
}
