import { carSvg } from './race/art';
import { CARS } from './race/logic';
import { planeSvg } from './flight/art';
import { PLANES } from './flight/logic';
import { weaponSvg } from './range/art';
import { TORPEDO_ICON } from './torpedo/art';
import { MACHINE_ICON } from './machine/art';
import { CABINS_ICON } from './cabins/art';
import { feelingsIcon } from '../art/emotions';

/**
 * Every game on the main menu. To add a game: add its scene to main.ts and one
 * entry below. The menu, the `#hash` links and the parent dashboard pick it up.
 */
export interface GameEntry {
  /** Stable id: analytics `game`, URL `#id`. Never rename once shipped (old logs use it). */
  id: string;
  /** Phaser scene key to start. */
  scene: string;
  /** Data passed to scene.start. */
  data?: object;
  title: string;
  /** One short line under the title. */
  subtitle: string;
  /** What it trains: shown as chips on the card and used to group stats. */
  skills: SkillTag[];
  /** Card colour. */
  color: number;
  /** Picture for the card: an existing texture key, or one to load from url / svg. */
  icon: { key: string; url?: string; svg?: string };
  /** Shows a "Новое!" ribbon until the child opens it once. */
  isNew?: boolean;
  /** Hidden from the menu (work in progress), still reachable by #id. */
  hidden?: boolean;
}

export type SkillTag = 'english' | 'reading' | 'math' | 'logic' | 'chess' | 'attention' | 'memory' | 'space' | 'movement' | 'cause';

export const SKILL_LABEL: Record<SkillTag, string> = {
  english: 'English',
  reading: 'Чтение',
  math: 'Счёт',
  logic: 'Логика',
  chess: 'Шахматы',
  attention: 'Внимание',
  memory: 'Память',
  space: 'Пространство',
  movement: 'Движение',
  cause: 'Причины',
};

// Optional chaining: the registry is also read by node tools (tools/analyze.ts), where there is no Vite env.
const BASE: string = import.meta.env?.BASE_URL ?? './';

export const GAMES: GameEntry[] = [
  {
    id: 'voyage',
    scene: 'Harbor',
    title: 'Кругосветка',
    subtitle: 'Плавание с командой',
    skills: ['reading', 'math', 'logic', 'chess'],
    color: 0x1b4965,
    icon: { key: 'yacht-side' },
  },
  {
    id: 'jam',
    scene: 'Jam',
    title: 'Затор в гавани',
    subtitle: 'Выведи яхту из гавани',
    skills: ['space', 'logic'],
    color: 0x0077b6,
    icon: { key: 'yacht-top' },
    isNew: true,
  },
  {
    id: 'machine',
    scene: 'Machine',
    title: 'Машина Болтика',
    subtitle: 'Куда покатится шарик?',
    skills: ['cause', 'logic', 'space'],
    color: 0xb5651d,
    icon: { key: 'menu-machine', svg: MACHINE_ICON },
    isNew: true,
  },
  {
    id: 'cabins',
    scene: 'Cabins',
    title: 'Кто в какой каюте?',
    subtitle: 'Загадки команды',
    skills: ['logic', 'space'],
    color: 0x6a4c93,
    icon: { key: 'menu-cabins', svg: CABINS_ICON },
    isNew: true,
  },
  {
    id: 'snake',
    scene: 'Snake',
    title: 'Змейка Шуша',
    subtitle: 'Слова и числа',
    skills: ['english'],
    color: 0x40916c,
    icon: { key: 'menu-snake', url: `${BASE}snake/apple.webp` },
  },
  {
    id: 'parcel',
    scene: 'Parcel',
    title: 'Посылка',
    subtitle: 'Проложи маршрут',
    skills: ['english', 'logic'],
    color: 0x277da1,
    icon: { key: 'menu-parcel', url: `${BASE}parcel/package.webp` },
  },
  {
    id: 'race',
    scene: 'Race',
    title: 'Гонка слов',
    subtitle: 'Машины и приседания',
    skills: ['english', 'movement'],
    color: 0xe63946,
    icon: { key: 'menu-race', svg: carSvg(CARS[0]!) },
  },
  {
    id: 'flight',
    scene: 'Flight',
    title: 'Полёт слов',
    subtitle: 'Самолёты и ангар',
    skills: ['english', 'math', 'movement'],
    color: 0x0096c7,
    icon: { key: 'menu-flight', svg: planeSvg(PLANES[0]!) },
    isNew: true,
  },
  {
    id: 'logbook',
    scene: 'Logbook',
    title: 'Судовой журнал',
    subtitle: 'Вспомни слова',
    skills: ['english', 'memory'],
    color: 0x7a4a24,
    icon: { key: 'crate' },
    isNew: true,
  },
  {
    id: 'anchor',
    scene: 'Anchor',
    title: 'Якорь',
    subtitle: 'Где это число?',
    skills: ['math', 'english'],
    color: 0x1b4965,
    icon: { key: 'yacht-side' },
    isNew: true,
  },
  {
    id: 'galley',
    scene: 'Galley',
    title: 'Камбуз',
    subtitle: 'Заказ кока и сортировка',
    skills: ['memory', 'attention', 'english'],
    color: 0xe9a23b,
    icon: { key: 'char-kettle' },
    isNew: true,
  },
  {
    id: 'mappuzzle',
    scene: 'MapPuzzle',
    title: 'Порванная карта',
    subtitle: 'Собери карту и плыви по компасу',
    skills: ['space', 'english'],
    color: 0xa5683a,
    icon: { key: 'yacht-top' },
    isNew: true,
  },
  {
    id: 'shipyard',
    scene: 'Shipyard',
    title: 'Верфь',
    subtitle: 'Строй корабль по чертежу',
    skills: ['space', 'english', 'math'],
    color: 0x219ebc,
    icon: { key: 'char-raccoon' },
    isNew: true,
  },
  {
    id: 'crew',
    scene: 'Crew',
    title: 'Истории команды',
    subtitle: 'Чувства, истории, кто что думает',
    skills: ['english', 'logic', 'memory'],
    color: 0xe76f51,
    icon: { key: 'char-magpie' },
    isNew: true,
  },
  {
    id: 'range',
    scene: 'Range',
    title: 'Тир Пломбира',
    subtitle: 'Попади в нужную цель',
    skills: ['english', 'math', 'logic', 'space'],
    color: 0x9d4edd,
    icon: { key: 'menu-range', svg: weaponSvg('cannon') },
    isNew: true,
  },
  {
    id: 'torpedo',
    scene: 'Torpedo',
    title: 'Торпеды Пыхтелкина',
    subtitle: 'Пускай торпеду заранее',
    skills: ['english', 'attention', 'space', 'math'],
    color: 0x2f7f84,
    icon: { key: 'menu-torpedo', svg: TORPEDO_ICON },
    isNew: true,
  },
  {
    id: 'feelings',
    scene: 'Feelings',
    title: 'Настроение команды',
    subtitle: 'Чувства по-английски',
    skills: ['english', 'attention', 'memory'],
    color: 0x7b2cbf,
    icon: { key: 'menu-feelings', svg: feelingsIcon() },
    isNew: true,
  },
  {
    id: 'radio',
    scene: 'Radio',
    title: 'Радиорубка',
    subtitle: 'Гости говорят по-английски',
    skills: ['english', 'attention', 'memory'],
    color: 0x1d3557,
    icon: { key: 'menu-radio', url: `${BASE}snake/radio.webp` },
    isNew: true,
  },
  {
    id: 'expedition',
    scene: 'Expedition',
    title: 'Маяк погас',
    subtitle: 'История: радио, дорога, механизм',
    skills: ['english', 'cause', 'logic'],
    color: 0x14213d,
    icon: { key: 'menu-expedition', url: `${BASE}snake/flashlight.webp` },
    isNew: true,
  },
  {
    // Opened from «Машина Болтика» (the «Опыты» button); hidden from the menu, still reachable by #lab.
    id: 'lab',
    scene: 'Lab',
    title: 'Опыты Болтика',
    subtitle: 'Рычаг, шестерни, блоки, гидравлика',
    skills: ['cause', 'logic', 'english'],
    color: 0xb5651d,
    icon: { key: 'menu-machine', svg: MACHINE_ICON },
    hidden: true,
  },
];

export const gameById = (id: string) => GAMES.find((g) => g.id === id);

/** `#snake` → the Snake entry. */
export const gameByHash = (hash: string) => gameById(hash.replace(/^#/, ''));
