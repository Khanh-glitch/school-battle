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

const S1: Slash = { from: -2.2, arc: 3.4, roll: -0.42 };
const S2: Slash = { from: 2, arc: -3.3, roll: 0.2 };
const SUP: Slash = { from: -1.4, arc: 2.6, roll: 1.35 };
const SDN: Slash = { from: 1.5, arc: -2.9, roll: 1.5, w: 0.44 };
const SLOW: Slash = { from: -1.9, arc: 3.6, roll: 0.02, y: 0.32, r: 1.05 };
const KR: Slash = { from: -1.7, arc: 2.5, roll: 0.1, r: 0.95, w: 0.22, y: 1.3 };
const KLf: Slash = { from: 1.7, arc: -2.5, roll: -0.1, r: 0.95, w: 0.22, y: 1.1 };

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
      open: [A('atk1', 6, 18, 24, { slash: S1, smear: 'armR' }), A('atk2', 6, 18, 24, { slash: S2, smear: 'armR' })],
      n: [A('atk1', 6, 18, 28, { ...G3, slash: { ...S1, roll: 0.3 }, smear: 'armR' }), A('thrustQ', 5, 20, 34, { ...G3, reach: 2.7, smear: 'armR' }), A('atk4', 22, 44, 62, { ...NE, slam: true, slash: SDN, reach: 2.3 })],
      u: [A('atk3', 6, 20, 28, { ...G3, slash: SUP, smear: 'armR' }), A('thrustQ', 5, 20, 30, { ...G3, reach: 2.7 }), A('kickUp', 6, 26, 44, { ...UE, slash: { ...SUP, r: 1, w: 0.24 }, smear: 'legR' })],
      d: [A('sweep', 6, 22, 28, { ...G3, slash: SLOW, smear: 'legR' }), A('atk2', 6, 18, 30, { ...G3, slash: S2 }), A('hamSlamQ', 7, 34, 58, { ...DE, slash: SDN, reach: 2.3 })],
      air: [A('air1', 5, 16, 22, { slash: S1 }), A('air2', 5, 16, 22, { slash: S2 }), A('air1', 5, 16, 24, { ...G3, slash: { ...S1, roll: 0.35 } }), A('air3', 13, 32, 52, { ...END, slam: true, slash: SDN })],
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
      open: [A('atk2', 6, 20, 28, { slash: S2, reach: 2.35 }), A('atk1', 6, 20, 28, { slash: S1, reach: 2.35 })],
      n: [A('ham2', 7, 22, 34, { ...G3, slash: { ...S2, roll: -0.35 }, reach: 2.45, smear: 'armR' }), A('ham1', 7, 22, 34, { ...G3, slash: S1, reach: 2.45, smear: 'armR' }), A('atk4', 22, 46, 70, { ...NE, slam: true, slash: SDN, reach: 2.6 })],
      u: [A('ham1', 7, 22, 30, { ...G3, slash: S1, reach: 2.4 }), A('atk3', 6, 20, 30, { ...G3, slash: SUP, reach: 2.4 }), A('hamUp', 7, 28, 48, { ...UE, slash: SUP, reach: 2.4 })],
      d: [A('sweep', 6, 22, 30, { ...G3, slash: { ...SLOW, r: 1.2 }, reach: 2.4, el: 'slick' }), A('ham2', 7, 22, 32, { ...G3, slash: S2, reach: 2.4 }), A('hamSlam', 25, 50, 66, { ...DE, slash: SDN, reach: 2.6 })],
      air: [A('air2', 5, 18, 26, { slash: S2, reach: 2.3 }), A('air1', 5, 18, 26, { slash: S1, reach: 2.3 }), A('air2', 5, 18, 28, { ...G3, slash: { ...S2, roll: -0.3 }, reach: 2.3 }), A('air3', 13, 32, 56, { ...END, slam: true, slash: SDN })],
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
      open: [A('jab', 4, 13, 18, { reach: 1.75, stop: 3, smear: 'armL' }), A('cross', 5, 14, 20, { reach: 1.75, stop: 3, smear: 'armR' })],
      n: [A('kick1', 6, 17, 28, { ...G3, slash: KR, reach: 1.95, smear: 'legR' }), A('kick2', 7, 19, 30, { ...G3, slash: KLf, reach: 1.95, smear: 'legL' }), A('axe', 22, 42, 58, { ...NE, slam: true, slash: { ...SDN, r: 1, w: 0.3 }, smear: 'legR' })],
      u: [A('knee', 5, 18, 28, { ...G3, reach: 1.8, smear: 'legR' }), A('cross', 5, 15, 24, { ...G3, reach: 1.8, smear: 'armR' }), A('kickUp', 6, 26, 44, { ...UE, slash: { ...SUP, r: 1, w: 0.24 }, reach: 1.95, smear: 'legR' })],
      d: [A('sweep', 6, 22, 26, { ...G3, slash: SLOW, smear: 'legR' }), A('kick1', 6, 17, 28, { ...G3, slash: KR, smear: 'legR' }), A('stomp', 11, 34, 56, { ...DE, reach: 2, smear: 'legR' })],
      air: [A('airK1', 5, 14, 19, { slash: KR }), A('airK2', 5, 14, 19, { slash: KLf }), A('airK1', 5, 14, 20, { ...G3, slash: KR }), A('spike', 14, 32, 54, { ...END, slam: true, slash: SDN })],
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
      open: [A('lazyKick', 6, 17, 24, { reach: 2, smear: 'legR' }), A('cross', 5, 15, 22, { reach: 1.85 })],
      n: [A('kick2', 7, 19, 30, { ...G3, slash: KLf, smear: 'legL' }), A('upper', 6, 20, 30, { ...G3, smear: 'armR' }), A('throw', 5, 30, 56, { ...NE, slam: true, reach: 2.45, el: 'fire' })],
      u: [A('knee', 5, 18, 26, { ...G3, smear: 'legR' }), A('kick1', 6, 17, 28, { ...G3, slash: KR, smear: 'legR' }), A('upper', 6, 26, 44, { ...UE, slash: { ...SUP, r: 0.95, w: 0.26 } })],
      d: [A('sweep', 6, 22, 26, { ...G3, slash: SLOW, el: 'slick' }), A('cross', 5, 15, 26, { ...G3 }), A('hamSlamQ', 7, 34, 54, { ...DE, reach: 2.2, el: 'shock' })],
      air: [A('airK1', 5, 15, 21, { slash: KR }), A('air2', 5, 16, 21, { slash: S2 }), A('airK2', 5, 15, 22, { ...G3, slash: KLf }), A('spike', 14, 32, 52, { ...END, slam: true, slash: SDN, el: 'fire' })],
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
      open: [A('ham1', 7, 22, 34, { slash: S1, reach: 2.3, stop: 4, lvl: 1, guard: 16 }), A('ham2', 7, 22, 34, { slash: S2, reach: 2.3, stop: 4, lvl: 1, guard: 16 })],
      n: [A('ham1', 7, 22, 38, { ...G3, slash: { ...S1, roll: 0.2 }, reach: 2.3, guard: 18, smear: 'armR' }), A('thrustQ', 5, 22, 36, { ...G3, reach: 2.6, guard: 18 }), A('hamSlam', 25, 52, 82, { ...NE, slam: true, slash: SDN, reach: 2.6, guard: 90 })],
      u: [A('ham2', 7, 22, 36, { ...G3, slash: S2, reach: 2.3, guard: 16 }), A('upper', 6, 20, 32, { ...G3, reach: 2 }), A('hamUp', 7, 30, 56, { ...UE, slash: SUP, reach: 2.4, guard: 30 })],
      d: [A('sweep', 6, 24, 34, { ...G3, slash: { ...SLOW, r: 1.2 }, reach: 2.3 }), A('ham1', 7, 22, 36, { ...G3, slash: S1, reach: 2.3 }), A('hamSlam', 25, 52, 74, { ...DE, slash: SDN, reach: 2.6, guard: 70 })],
      air: [A('air1', 5, 20, 30, { slash: S1, stop: 4 }), A('air2', 5, 20, 30, { slash: S2, stop: 4 }), A('air1', 5, 20, 32, { ...G3, slash: S1 }), A('air3', 13, 34, 64, { ...END, slam: true, slash: SDN, guard: 40 })],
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
      open: [A('lazyKick', 6, 18, 26, { reach: 2.1, smear: 'legR' }), A('thrustQ', 5, 18, 28, { reach: 2.7, smear: 'armR' })],
      n: [A('atk2', 6, 18, 30, { ...G3, slash: { ...S2, w: 0.2 } }), A('thrustQ', 5, 20, 30, { ...G3, reach: 2.7 }), A('throw', 5, 30, 62, { ...NE, reach: 3 })],
      u: [A('atk3', 6, 20, 28, { ...G3, slash: { ...SUP, w: 0.2 } }), A('thrustQ', 5, 20, 28, { ...G3, reach: 2.7 }), A('kickUp', 6, 26, 46, { ...UE, slash: { ...SUP, r: 1, w: 0.22 }, smear: 'legR' })],
      d: [A('sweep', 6, 22, 30, { ...G3, slash: SLOW }), A('atk2', 6, 18, 30, { ...G3, slash: S2 }), A('hamSlamQ', 7, 34, 60, { ...DE, reach: 2.6 })],
      air: [A('air2', 5, 16, 24, { slash: S2 }), A('airK1', 5, 15, 24, { slash: KR }), A('air1', 5, 16, 26, { ...G3, slash: S1 }), A('air3', 13, 32, 56, { ...END, slam: true, slash: SDN })],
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
