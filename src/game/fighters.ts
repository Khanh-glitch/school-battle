import type { T2 } from '../i18n';
import type { FighterId } from './cast';
import type { DomainId } from './domains';
import type { RGB } from './fx';
import type { ClipName } from './poses';

/** Impact flavour: drives sparks, onomatopoeia and foley. */
export type HitFx = 'blade' | 'ink' | 'fist' | 'chem' | 'stamp' | 'chalk';
export interface Slash { from: number; arc: number; roll: number; r?: number; w?: number; y?: number }
export type El = 'fire' | 'shock' | 'slick';
export type Dir = 'n' | 'u' | 'd';
/** Which limb gets stretched for one drawn frame (anime smear). */
export type Smear = 'armR' | 'armL' | 'legR' | 'legL';

/** One attack. All timings are in 60 fps frames: startup → hit frame, total duration, hitstun, hitstop. */
export interface Atk {
  clip: ClipName;
  su: number;
  rec: number;
  dmg: number;
  stop: number;
  stun: number;
  kb: number;
  reach: number;
  lvl: 0 | 1 | 2;
  guard: number;
  uni: number;
  up?: number;
  step?: number;
  slash?: Slash;
  slam?: boolean;
  wall?: boolean;
  /** down-route enders cannot be recovered from */
  noRebound?: boolean;
  smear?: Smear;
  el?: El;
}

export interface Moveset {
  /** beat 1 (hits 1–2): fast, baits substitution */
  open: [Atk, Atk];
  /** beat 2 (hits 3–4 = Golden Zone) + beat 3 (ender) per stick route */
  n: [Atk, Atk, Atk];
  u: [Atk, Atk, Atk];
  d: [Atk, Atk, Atk];
  air: [Atk, Atk, Atk, Atk];
}

export interface SkillDef { name: T2; desc: T2; cd: number; icon: string }
export interface Named { name: string; desc: string }
export interface FighterDef {
  id: FighterId;
  name: string;
  /** short symbol used as the portrait watermark */
  kanji: string;
  subj: T2;
  tag: T2;
  quote: T2;
  col: string;
  dark: string;
  rgb: RGB;
  fx: HitFx;
  words: string[];
  speed: number;
  hp: number;
  /** Power, Speed, Range, Absurdity (1–5) */
  stats: [number, number, number, number];
  moves: Moveset;
  routes: [string, string, string];
  /** Ninjutsu (K → J) and its held version (K → hold J) */
  k: SkillDef;
  l: SkillDef;
  tilt: Named & { cd: number };
  grab: Named & { dmg: number };
  awaken: Named;
  u: { name: T2; desc: T2 };
  finish: string;
  domain: DomainId;
}

const A = (clip: ClipName, su: number, rec: number, dmg: number, o: Partial<Atk> = {}): Atk => ({ clip, su, rec, dmg, stop: 3, stun: 24, kb: 1.5, reach: 2, lvl: 0, step: 2.6, guard: 9, uni: 3, ...o });

/** Golden-zone hit: longer stun so jutsu / ultimate cancels connect. */
const G3: Partial<Atk> = { lvl: 1, stun: 34, stop: 4, uni: 5 };
/** Ender: heavy, knocks away / slams. */
const END: Partial<Atk> = { lvl: 2, stop: 5, stun: 36, uni: 11 };
const NE: Partial<Atk> = { ...END, kb: 9, wall: true };
const UE: Partial<Atk> = { ...END, up: 7.8, kb: 0.8 };
const DE: Partial<Atk> = { ...END, slam: true, noRebound: true, kb: 1.5 };

export const FIGHTERS: Record<FighterId, FighterDef> = {
  shino: {
    id: 'shino', name: 'SHINO', kanji: '△', subj: ['Toán hình', 'Geometry'], tag: ['', 'Her 30 cm ruler is 1.5 m long'],
    quote: ['', 'Therefore, point P must stop.'],
    col: '#2f7dff', dark: '#0d1f5c', rgb: [0.3, 0.62, 1], fx: 'blade', words: ['SLASH!', 'SHING!', 'CRACK!'], speed: 5.3, hp: 1000, stats: [3, 3, 4, 4],
    moves: {
      open: [A('sh_o1', 6, 18, 24), A('sh_o2', 6, 18, 24)],
      n: [A('sh_n1', 6, 18, 28, { ...G3, reach: 2.7 }), A('sh_n2', 6, 21, 34, { ...G3, reach: 2.9 }), A('sh_n3', 22, 44, 62, { ...NE, slam: true, reach: 2.7 })],
      u: [A('sh_u1', 6, 21, 28, G3), A('sh_n2', 6, 20, 30, { ...G3, reach: 2.8 }), A('sh_u3', 6, 26, 44, UE)],
      d: [A('sh_d1', 6, 22, 28, G3), A('sh_o2', 6, 18, 30, G3), A('sh_d3', 8, 34, 58, { ...DE, reach: 2.3 })],
      air: [A('sh_a1', 5, 16, 22), A('sh_a2', 5, 16, 22), A('sh_a1', 5, 16, 24, G3), A('sh_a4', 13, 32, 52, { ...END, slam: true })],
    },
    routes: ['Proof by Contradiction', 'Ascending Theorem', 'Perpendicular Drop'],
    k: { name: ['Điểm P', 'Point P'], desc: ['', 'Chalks square ABCD around the foe. Caught inside, they become point P and must run its edges.'], cd: 5, icon: 'P' },
    l: { name: ['Nghiêng 30°', 'Tilt 30°'], desc: ['', 'Tilts the whole room 30°. The foe slides into the wall. You do not, as stated in the problem.'], cd: 9, icon: '30°' },
    tilt: { name: 'Vector Shift', desc: 'Blink along a chalk vector and cut from behind (cross-up).', cd: 3.5 },
    grab: { name: 'Protractor Lock', desc: 'Pin them at exactly 90° and drop the angle.', dmg: 105 },
    awaken: { name: 'THEOREM MODE', desc: 'Longer blade, faster Point P, chalk geometry on every hit.' },
    u: { name: ['Điểm P phải dừng lại', 'Point P Must Stop'], desc: ['', 'A six-metre compass. The world becomes a chalk diagram.'] },
    finish: 'Q.E.D. Point P has stopped. Permanently.',
    domain: 'geometry',
  },
  fumi: {
    id: 'fumi', name: 'FUMI', kanji: '¶', subj: ['Ngữ văn', 'Literature'], tag: ['', 'Analyses even when nobody asked'],
    quote: ['', 'What did the author mean? Whatever I say.'],
    col: '#9a4dff', dark: '#2c1254', rgb: [0.72, 0.42, 1], fx: 'ink', words: ['SPLOOSH!', 'SWISH!', 'SPLAT!'], speed: 5, hp: 960, stats: [4, 2, 5, 4],
    moves: {
      open: [A('fu_o1', 6, 20, 24, { reach: 2.3 }), A('fu_o2', 6, 20, 24, { reach: 2.3 })],
      n: [A('fu_n1', 6, 20, 28, { ...G3, reach: 2.5 }), A('fu_n2', 6, 21, 30, { ...G3, reach: 2.5 }), A('fu_n3', 22, 50, 64, { ...NE, slam: true, reach: 2.7 })],
      u: [A('fu_u1', 6, 20, 27, { ...G3, reach: 2.3 }), A('fu_u2', 7, 21, 29, { ...G3, reach: 2.3 }), A('fu_u3', 6, 27, 44, { ...UE, reach: 2.4 })],
      d: [A('fu_d1', 7, 22, 28, { ...G3, reach: 2.6, el: 'slick' }), A('fu_n1', 6, 20, 28, { ...G3, reach: 2.4 }), A('fu_d3', 7, 34, 58, { ...DE, reach: 2.5, el: 'slick' })],
      air: [A('fu_a1', 5, 17, 22), A('fu_a2', 6, 17, 22), A('fu_a1', 5, 17, 24, G3), A('fu_a4', 13, 32, 52, { ...END, slam: true })],
    },
    routes: ['Run-on Sentence', 'Rising Action', 'Footnote Drop'],
    k: { name: ['Đọc chậm', 'Slow Reading'], desc: ['', 'Reads a model essay in monotone. The foe dozes off. Pop the snot bubble for huge damage.'], cd: 7, icon: 'Zz' },
    l: { name: ['Vệt mực', 'Ink Stroke'], desc: ['', 'One brush stroke across the floor launches the foe. The ink stays wet and slippery.'], cd: 5, icon: '—' },
    tilt: { name: 'Ink Footnote', desc: 'Flicks a blot that leaves a slippery ink trap at their feet.', cd: 3 },
    grab: { name: 'Book Report', desc: 'Slams 400 pages of analysis into their face.', dmg: 100 },
    awaken: { name: "AUTHOR'S POSSESSION", desc: 'Brush reach +25%, every ender floods the floor with ink.' },
    u: { name: ['Tiết 5, sau bữa trưa', 'Fifth Period, After Lunch'], desc: ['', 'Your own eyelids will get heavy too.'] },
    finish: 'In conclusion: the loss was a metaphor. It was also real.',
    domain: 'literature',
  },
  shibu: {
    id: 'shibu', name: 'SHIBU', kanji: '◍', subj: ['Thể dục', 'P.E.'], tag: ['', 'The only class she aces'],
    quote: ['', 'Warm-up done. Your face is next.'],
    col: '#ff7a1a', dark: '#5c1f05', rgb: [1, 0.56, 0.2], fx: 'fist', words: ['WHAM!', 'POW!', 'BAM!'], speed: 6, hp: 940, stats: [3, 5, 2, 3],
    moves: {
      open: [A('sb_o1', 5, 14, 20, { reach: 1.95 }), A('sb_o2', 5, 14, 20, { reach: 1.95 })],
      n: [A('sb_n1', 6, 18, 26, { ...G3, reach: 1.95 }), A('sb_n2', 5, 20, 28, { ...G3, reach: 2.1 }), A('sb_n3', 22, 48, 62, { ...NE, reach: 2.4 })],
      u: [A('sb_u1', 5, 16, 24, { ...G3, reach: 1.8 }), A('sb_u2', 6, 21, 28, { ...G3, reach: 2 }), A('sb_u3', 6, 27, 46, { ...UE, reach: 1.9 })],
      d: [A('sb_d1', 6, 20, 25, { ...G3, reach: 2 }), A('sb_d2', 5, 17, 27, { ...G3, reach: 1.9 }), A('sb_d3', 7, 34, 58, { ...DE, reach: 2.1 })],
      air: [A('sb_a1', 5, 14, 20), A('sb_a2', 5, 15, 20), A('sb_a3', 5, 15, 22, G3), A('sb_a4', 14, 32, 54, { ...END, slam: true })],
    },
    routes: ['100-Metre Sprint', 'High Jump', 'Hurdle Stomp'],
    k: { name: ['Tuýt!', 'Whistle!'], desc: ['', 'Blow the whistle. Anyone in earshot must do jumping jacks, even mid-fight.'], cd: 8, icon: '♪' },
    l: { name: ['Đập bóng', 'Spike'], desc: ['', 'The ball ricochets twice. Hit the teacher by accident and he turns around.'], cd: 4, icon: '◍' },
    tilt: { name: 'Slide Tackle', desc: 'Slides under projectiles and sweeps their legs.', cd: 3 },
    grab: { name: 'German Suplex', desc: 'Not in the curriculum. Grade: A+.', dmg: 120 },
    awaken: { name: 'SPORTS DAY MODE', desc: 'Headband ignites: +25% speed and burning strikes.' },
    u: { name: ['Bóng ném xuyên khí quyển', 'Orbital Dodgeball'], desc: ['', 'Spiked from above the school roof, straight to the face.'] },
    finish: "Ten out of ten! Next lap, sleepyhead!",
    domain: 'pe',
  },
  rin: {
    id: 'rin', name: 'RIN', kanji: '⚗', subj: ['Hoá học', 'Chemistry'], tag: ['', 'Has never read a label'],
    quote: ['', 'What if I pour this into that?'],
    col: '#25c26a', dark: '#07391f', rgb: [0.4, 1, 0.5], fx: 'chem', words: ['BOOM!', 'GLOOP!', 'FIZZ!'], speed: 5.3, hp: 940, stats: [3, 3, 4, 5],
    moves: {
      open: [A('ri_o1', 6, 18, 24, { reach: 2 }), A('ri_o2', 6, 18, 22, { reach: 2.15 })],
      n: [A('ri_n1', 7, 20, 30, { ...G3, reach: 2.2 }), A('ri_n2', 6, 20, 30, { ...G3, reach: 2.1 }), A('ri_n3', 6, 38, 56, { ...NE, slam: true, reach: 2.45, el: 'fire' })],
      u: [A('ri_u1', 6, 22, 26, G3), A('ri_u2', 6, 20, 28, G3), A('ri_u3', 6, 28, 44, { ...UE, el: 'fire' })],
      d: [A('ri_d1', 6, 22, 26, { ...G3, el: 'slick' }), A('ri_n2', 6, 18, 26, G3), A('ri_d3', 7, 34, 54, { ...DE, reach: 2.2, el: 'shock' })],
      air: [A('ri_a1', 6, 16, 21), A('ri_a2', 6, 16, 21), A('ri_a1', 6, 16, 22, G3), A('ri_a4', 14, 32, 52, { ...END, slam: true, el: 'fire' })],
    },
    routes: ['Chain Reaction', 'Exothermic Rise', 'Precipitate'],
    k: { name: ['Đổ đại', 'Just Pour It'], desc: ['', 'Throws a flask. Random reaction: blast, foam, laughing fit, shrinking or reversed controls.'], cd: 4, icon: '?!' },
    l: { name: ['Uống thử', 'Taste Test'], desc: ['', 'Drinks an unlabelled flask: giant, super speed, heal… or a stomach ache.'], cd: 11, icon: '⚗' },
    tilt: { name: 'Bunsen Burner', desc: 'A flame cone that sets them and the floor on fire.', cd: 4 },
    grab: { name: 'Mandatory Tasting', desc: 'Pours "definitely juice" down their throat.', dmg: 95 },
    awaken: { name: 'UNLABELLED OVERDOSE', desc: 'Drinks everything at once. Every hit reacts: fire, shock or foam.' },
    u: { name: ['Không đọc nội quy phòng thí nghiệm', 'Lab Safety Not Included'], desc: ['', 'An explosion so big that both of you get an afro.'] },
    finish: "Don't worry. I didn't read the label either.",
    domain: 'chemistry',
  },
  rei: {
    id: 'rei', name: 'REI', kanji: '§', subj: ['Kỷ luật', 'Discipline'], tag: ['', 'Student council president'],
    quote: ['', 'School rule 14: you lose.'],
    col: '#e6203a', dark: '#4d0713', rgb: [1, 0.3, 0.32], fx: 'stamp', words: ['STAMP!', 'CLANG!', 'BAM!'], speed: 4.8, hp: 1100, stats: [5, 1, 4, 5],
    moves: {
      open: [A('re_o1', 7, 22, 34, { reach: 2.3, stop: 5, lvl: 1, guard: 16 }), A('re_o2', 7, 22, 34, { reach: 2.3, stop: 5, lvl: 1, guard: 16 })],
      n: [A('re_n1', 7, 22, 38, { ...G3, reach: 2.2, guard: 18, stop: 5 }), A('re_n2', 6, 25, 36, { ...G3, reach: 2.9, guard: 18, stop: 6 }), A('re_n3', 25, 52, 82, { ...NE, slam: true, reach: 2.6, guard: 90, stop: 7 })],
      u: [A('re_u1', 7, 23, 36, { ...G3, reach: 2.2, guard: 16, stop: 5 }), A('re_u2', 7, 22, 32, { ...G3, reach: 2.3, stop: 5 }), A('re_u3', 7, 30, 56, { ...UE, reach: 2.4, guard: 30, stop: 7 })],
      d: [A('re_d1', 7, 24, 34, { ...G3, reach: 2.3, stop: 5 }), A('re_o2', 7, 22, 36, { ...G3, reach: 2.3, stop: 5 }), A('re_d3', 25, 52, 74, { ...DE, reach: 2.6, guard: 70, stop: 7 })],
      air: [A('re_a1', 5, 20, 30, { stop: 5 }), A('re_a2', 5, 20, 30, { stop: 5 }), A('re_a1', 5, 20, 32, G3), A('re_a4', 13, 36, 64, { ...END, slam: true, guard: 40, stop: 7 })],
    },
    routes: ['Three Strikes', 'Formal Appeal', 'Expulsion'],
    k: { name: ['Cấm!', 'Banned!'], desc: ['', 'A giant seal drops from the ceiling. Get hit and one of your buttons is banned.'], cd: 7, icon: 'BAN' },
    l: { name: ['Biên bản', 'Citation'], desc: ['', 'Slaps a citation on the forehead. The foe can only hop like a jiangshi.'], cd: 8, icon: '!' },
    tilt: { name: 'Red Pen Lunge', desc: 'A guard-shredding stab. Turtles get corrected.', cd: 3.5 },
    grab: { name: 'Detention Slip', desc: 'Stamps "DETENTION" directly onto the forehead.', dmg: 125 },
    awaken: { name: 'EMERGENCY COUNCIL POWERS', desc: 'Cannot flinch from light hits; hammer reach +25%.' },
    u: { name: ['Mời phụ huynh', 'Calling Your Parents'], desc: ['', 'The honeycomb slipper, size 39, kaiju edition.'] },
    finish: 'Your mother has been informed. Good luck.',
    domain: 'discipline',
  },
  sensei: {
    id: 'sensei', name: 'SENSEI', kanji: '✎', subj: ['Giáo viên', 'Teacher'], tag: ['', 'The final boss of childhood'],
    quote: ['', 'I will wait until everyone is quiet.'],
    col: '#1f8f6b', dark: '#06291f', rgb: [0.86, 1, 0.92], fx: 'chalk', words: ['WHIP!', 'SMACK!', 'TAK!'], speed: 5.1, hp: 1120, stats: [4, 3, 5, 4],
    moves: {
      open: [A('se_o1', 6, 18, 26, { reach: 2.8 }), A('se_o2', 6, 19, 28, { reach: 2.2 })],
      n: [A('se_n1', 6, 20, 30, { ...G3, reach: 2.9 }), A('se_n2', 5, 23, 30, { ...G3, reach: 2.3 }), A('se_n3', 6, 32, 62, { ...NE, reach: 2.7 })],
      u: [A('se_u1', 6, 21, 28, G3), A('se_n1', 6, 20, 28, { ...G3, reach: 2.8 }), A('se_u3', 6, 28, 46, { ...UE, reach: 2.2 })],
      d: [A('se_d1', 6, 21, 30, { ...G3, reach: 2.4 }), A('se_o2', 6, 18, 30, G3), A('se_d3', 7, 34, 60, { ...DE, reach: 2.8 })],
      air: [A('se_a1', 5, 16, 24), A('se_a2', 5, 16, 24), A('se_a1', 5, 16, 26, G3), A('se_a4', 13, 34, 56, { ...END, slam: true })],
    },
    routes: ['Lecture', 'Raise Your Hand', 'Sit Down'],
    k: { name: ['Ném phấn', 'Chalk Shot'], desc: ['', 'A sniper throw of chalk. He has never missed in 31 years.'], cd: 4, icon: '✎' },
    l: { name: ['Kiểm tra miệng', 'Pop Quiz'], desc: ['', 'Freeze time for an oral exam. Wrong answer = punishment.'], cd: 12, icon: '?' },
    tilt: { name: 'Pointer Parry-Poke', desc: 'A long fencing poke that stops rushdown cold.', cd: 3 },
    grab: { name: 'Ear Pull', desc: 'Lifts the student by one ear. Legal in 0 countries.', dmg: 110 },
    awaken: { name: 'OVERTIME', desc: 'Glasses glare permanently; enders fire bonus chalk.' },
    u: { name: ['Em nào lên bảng?', 'Who Comes To The Board?'], desc: ['', 'He reads down the roll call. It stops at your name.'] },
    finish: 'Class dismissed. Detention is not.',
    domain: 'teacher',
  },
};
