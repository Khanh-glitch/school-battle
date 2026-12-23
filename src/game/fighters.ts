import type { T2 } from '../i18n';
import type { FighterId } from './cast';
import type { RGB } from './fx';
import type { ClipName } from './poses';

/** Kiểu va chạm, quyết định tia lửa, chữ tượng thanh và âm thanh. */
export type HitFx = 'blade' | 'ink' | 'fist' | 'chem' | 'stamp' | 'chalk';
export interface Slash { from: number; arc: number; roll: number; r?: number; w?: number; y?: number }

/** Một đòn đánh. Thời gian tính bằng giây, `stop` tính bằng khung hình 60 fps. */
export interface Atk {
  clip: ClipName;
  at: number;
  end: number;
  dmg: number;
  stop: number;
  kb: number;
  reach: number;
  lvl: 0 | 1 | 2;
  up?: number;
  step?: number;
  crush?: number;
  slash?: Slash;
  /** trúng cả người đang ngồi, có sóng xung kích quanh điểm rơi */
  slam?: boolean;
  /** đẩy văng, có thể dính tường */
  wall?: boolean;
}
export interface MoveKit { string: Atk[]; launch: Atk; crush: Atk; air: Atk[]; airEnd: Atk }
export interface SkillDef { name: T2; desc: T2; cd: number; icon: string }
export interface FighterDef {
  id: FighterId;
  name: string;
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
  /** Lực, Tốc, Tầm, Bựa (1–5) */
  stats: [number, number, number, number];
  kit: MoveKit;
  k: SkillDef;
  l: SkillDef;
  u: { name: T2; desc: T2 };
}

const A = (clip: ClipName, at: number, end: number, dmg: number, o: Partial<Atk> = {}): Atk => ({ clip, at, end, dmg, stop: 4, kb: 1.8, reach: 2, lvl: 0, step: 2.6, crush: 11, ...o });
const S1: Slash = { from: -2.2, arc: 3.4, roll: -0.42 };
const S2: Slash = { from: 2, arc: -3.3, roll: 0.2 };
const SUP: Slash = { from: -1.4, arc: 2.6, roll: 1.35 };
const SDN: Slash = { from: 1.5, arc: -2.9, roll: 1.5, w: 0.44 };
const KR: Slash = { from: -1.7, arc: 2.5, roll: 0.1, r: 0.95, w: 0.22, y: 1.3 };
const KLf: Slash = { from: 1.7, arc: -2.5, roll: -0.1, r: 0.95, w: 0.22, y: 1.1 };

export const FIGHTERS: Record<FighterId, FighterDef> = {
  shino: {
    id: 'shino', name: 'SHINO', kanji: '数', subj: ['Toán hình', 'Geometry'], tag: ['Thước 30 cm dài 1,5 m', 'Her 30 cm ruler is 1.5 m long'],
    quote: ['Vậy, điểm P phải dừng lại.', 'Therefore, point P must stop.'],
    col: '#2f7dff', dark: '#0d1f5c', rgb: [0.3, 0.62, 1], fx: 'blade', words: ['ズバッ', 'ザンッ', 'バキッ'], speed: 5.3, hp: 1000, stats: [3, 3, 4, 4],
    kit: {
      string: [
        A('atk1', 0.09, 0.25, 26, { slash: S1 }), A('atk2', 0.09, 0.25, 26, { slash: S2 }), A('atk1', 0.09, 0.25, 26, { slash: { ...S1, roll: 0.3 } }),
        A('thrustQ', 0.08, 0.28, 32, { reach: 2.7, lvl: 1, stop: 6 }), A('atk4', 0.35, 0.68, 58, { slash: SDN, lvl: 2, stop: 10, kb: 9, wall: true, slam: true, reach: 2.3 }),
      ],
      launch: A('atk3', 0.1, 0.32, 34, { slash: SUP, up: 7.6, lvl: 2, stop: 9 }),
      crush: A('thrust', 0.36, 0.7, 64, { crush: 72, lvl: 2, stop: 12, kb: 12, wall: true, reach: 2.9, step: 6 }),
      air: [A('air1', 0.08, 0.22, 24, { slash: S1 }), A('air2', 0.08, 0.22, 24, { slash: S2 })],
      airEnd: A('air3', 0.21, 0.46, 52, { slash: SDN, lvl: 2, stop: 12 }),
    },
    k: { name: ['Điểm P', 'Point P'], desc: ['Vẽ hình vuông ABCD quanh địch. Đứng trong đó là thành điểm P, phải chạy theo cạnh.', 'Draws square ABCD around the foe. Caught inside, they become point P and must run its edges.'], cd: 7, icon: 'P' },
    l: { name: ['Nghiêng 30°', 'Tilt 30°'], desc: ['Bẻ cả lớp học nghiêng 30°. Địch trượt vào tường, bạn thì không, vì đề bài cho vậy.', 'Tilts the whole room 30°. The foe slides into the wall. You do not, as stated in the problem.'], cd: 11, icon: '30°' },
    u: { name: ['Điểm P phải dừng lại', 'Point P Must Stop'], desc: ['Compa cao 6 mét. Cả thế giới hoá thành hình vẽ trên bảng.', 'A six-metre compass. The world becomes a chalk diagram.'] },
  },
  fumi: {
    id: 'fumi', name: 'FUMI', kanji: '文', subj: ['Ngữ văn', 'Literature'], tag: ['Phân tích cả khi không ai hỏi', 'Analyses even when nobody asked'],
    quote: ['Tác giả muốn nói gì? Tôi muốn nói gì.', 'What did the author mean? Whatever I say.'],
    col: '#9a4dff', dark: '#2c1254', rgb: [0.72, 0.42, 1], fx: 'ink', words: ['ズバッ', 'ベチャッ', 'ザザッ'], speed: 5, hp: 960, stats: [4, 2, 5, 4],
    kit: {
      string: [
        A('atk2', 0.09, 0.29, 32, { slash: S2, reach: 2.3 }), A('atk1', 0.09, 0.29, 32, { slash: S1, reach: 2.3 }), A('ham2', 0.12, 0.33, 38, { slash: { ...S2, roll: -0.35 }, reach: 2.4, lvl: 1, stop: 6 }),
        A('atk4', 0.35, 0.7, 66, { slash: SDN, lvl: 2, stop: 11, kb: 9, wall: true, slam: true, reach: 2.5 }),
      ],
      launch: A('hamUp', 0.12, 0.38, 36, { slash: SUP, up: 7.6, lvl: 2, stop: 9, reach: 2.3 }),
      crush: A('hamSlam', 0.42, 0.78, 70, { crush: 76, lvl: 2, stop: 12, kb: 11, wall: true, slam: true, reach: 2.6, step: 4.5, slash: SDN }),
      air: [A('air2', 0.08, 0.24, 28, { slash: S2 }), A('air1', 0.08, 0.24, 28, { slash: S1 })],
      airEnd: A('air3', 0.21, 0.46, 54, { slash: SDN, lvl: 2, stop: 12 }),
    },
    k: { name: ['Đọc chậm', 'Slow Reading'], desc: ['Đọc văn mẫu bằng giọng đều đều. Trúng là ngủ gật, đập vỡ bong bóng mũi để nổ sát thương.', 'Reads a model essay in monotone. The foe dozes off. Pop the snot bubble for huge damage.'], cd: 9, icon: 'Zz' },
    l: { name: ['Vệt mực', 'Ink Stroke'], desc: ['Quét một nét mực dọc sàn, hất tung địch. Mực còn ướt, ai chạy qua là trượt ngã.', 'One brush stroke across the floor launches the foe. The ink stays wet and slippery.'], cd: 7, icon: '一' },
    u: { name: ['Tiết 5, sau bữa trưa', 'Fifth Period, After Lunch'], desc: ['Mí mắt bạn cũng sẽ nặng dần.', 'Your own eyelids will get heavy too.'] },
  },
  shibu: {
    id: 'shibu', name: 'SHIBU', kanji: '体', subj: ['Thể dục', 'P.E.'], tag: ['Môn duy nhất được 10', 'The only class she aces'],
    quote: ['Khởi động xong rồi. Giờ tới lượt mặt bạn.', 'Warm-up done. Your face is next.'],
    col: '#ff7a1a', dark: '#5c1f05', rgb: [1, 0.56, 0.2], fx: 'fist', words: ['ドカッ', 'バキッ', 'ドゴッ'], speed: 6, hp: 940, stats: [3, 5, 2, 3],
    kit: {
      string: [
        A('jab', 0.06, 0.17, 17, { reach: 1.75, stop: 3 }), A('cross', 0.07, 0.19, 19, { reach: 1.75, stop: 3 }), A('kick1', 0.1, 0.26, 28, { slash: KR, reach: 1.9 }),
        A('kick2', 0.12, 0.29, 30, { slash: KLf, reach: 1.9, lvl: 1, stop: 6 }), A('axe', 0.36, 0.68, 56, { slash: { ...SDN, r: 1, w: 0.3 }, lvl: 2, stop: 11, kb: 9, wall: true, slam: true }),
      ],
      launch: A('kickUp', 0.1, 0.34, 32, { slash: { ...SUP, r: 1, w: 0.24 }, up: 7.8, lvl: 2, stop: 9, reach: 1.9 }),
      crush: A('punch', 0.5, 0.78, 68, { crush: 72, lvl: 2, stop: 13, kb: 13, wall: true, reach: 2.2, step: 8 }),
      air: [A('airK1', 0.08, 0.2, 20, { slash: KR }), A('airK2', 0.08, 0.2, 20, { slash: KLf }), A('airK1', 0.08, 0.2, 20, { slash: KR })],
      airEnd: A('spike', 0.23, 0.46, 54, { slash: SDN, lvl: 2, stop: 13 }),
    },
    k: { name: ['Tuýt!', 'Whistle!'], desc: ['Thổi còi. Ai nghe thấy cũng phải nhảy dang tay chân, kể cả đang đánh nhau.', 'Blow the whistle. Anyone in earshot must do jumping jacks, even mid-fight.'], cd: 10, icon: '♪' },
    l: { name: ['Đập bóng', 'Spike'], desc: ['Bóng nảy tường hai lần. Lỡ trúng đầu thầy thì thầy quay lại ngay.', 'The ball ricochets twice. Hit the teacher by accident and he turns around.'], cd: 6, icon: '◍' },
    u: { name: ['Bóng ném xuyên khí quyển', 'Orbital Dodgeball'], desc: ['Đập bóng từ ngoài mái trường xuống giữa mặt.', 'Spiked from above the school roof, straight to the face.'] },
  },
  rin: {
    id: 'rin', name: 'RIN', kanji: '化', subj: ['Hoá học', 'Chemistry'], tag: ['Chưa bao giờ đọc nhãn', 'Has never read a label'],
    quote: ['Cái này đổ vào cái kia thì sao nhỉ?', 'What if I pour this into that?'],
    col: '#25c26a', dark: '#07391f', rgb: [0.4, 1, 0.5], fx: 'chem', words: ['ボンッ', 'パリン', 'ドロッ'], speed: 5.3, hp: 940, stats: [3, 3, 4, 5],
    kit: {
      string: [
        A('lazyKick', 0.1, 0.25, 24, { reach: 2 }), A('cross', 0.07, 0.21, 22, { reach: 1.8 }), A('kick2', 0.12, 0.29, 30, { slash: KLf, lvl: 1, stop: 6 }),
        A('throw', 0.07, 0.42, 54, { lvl: 2, stop: 10, kb: 9, wall: true, slam: true, reach: 2.4 }),
      ],
      launch: A('upper', 0.1, 0.34, 32, { up: 7.8, lvl: 2, stop: 9, slash: { ...SUP, r: 0.95, w: 0.26 } }),
      crush: A('punch', 0.5, 0.8, 66, { crush: 74, lvl: 2, stop: 12, kb: 12, wall: true, slam: true, reach: 2.2, step: 7 }),
      air: [A('airK1', 0.08, 0.22, 22, { slash: KR }), A('air2', 0.08, 0.22, 22, { slash: S2 })],
      airEnd: A('spike', 0.23, 0.46, 52, { slash: SDN, lvl: 2, stop: 12 }),
    },
    k: { name: ['Đổ đại', 'Just Pour It'], desc: ['Ném bình thí nghiệm, phản ứng ngẫu nhiên: nổ, sùi bọt, cười không ngừng, teo nhỏ, đảo nút.', 'Throws a flask. Random reaction: blast, foam, laughing fit, shrinking or reversed controls.'], cd: 6, icon: '?!' },
    l: { name: ['Uống thử', 'Taste Test'], desc: ['Uống bình không nhãn: khổng lồ, siêu tốc, hồi máu… hoặc đau bụng.', 'Drinks an unlabelled flask: giant, super speed, heal… or a stomach ache.'], cd: 13, icon: '⚗' },
    u: { name: ['Không đọc nội quy phòng thí nghiệm', 'Lab Safety Not Included'], desc: ['Nổ to tới mức cả hai cùng xù tóc.', 'An explosion so big that both of you get an afro.'] },
  },
  rei: {
    id: 'rei', name: 'REI', kanji: '規', subj: ['Kỷ luật', 'Discipline'], tag: ['Hội trưởng Hội học sinh', 'Student council president'],
    quote: ['Nội quy điều 14: bạn thua.', 'School rule 14: you lose.'],
    col: '#e6203a', dark: '#4d0713', rgb: [1, 0.3, 0.32], fx: 'stamp', words: ['ドンッ', 'ダンッ', 'ガンッ'], speed: 4.8, hp: 1100, stats: [5, 1, 4, 5],
    kit: {
      string: [
        A('ham1', 0.12, 0.35, 40, { slash: S1, reach: 2.3, stop: 6, lvl: 1 }), A('ham2', 0.12, 0.35, 40, { slash: S2, reach: 2.3, stop: 6, lvl: 1 }),
        A('hamSlamQ', 0.12, 0.5, 74, { slash: SDN, lvl: 2, stop: 14, kb: 10, wall: true, slam: true, reach: 2.4 }),
      ],
      launch: A('hamUp', 0.12, 0.38, 40, { slash: SUP, up: 7.8, lvl: 2, stop: 11, reach: 2.3 }),
      crush: A('hamSlam', 0.42, 0.8, 82, { crush: 101, lvl: 2, stop: 15, kb: 12, wall: true, slam: true, reach: 2.6, step: 4, slash: SDN }),
      air: [A('air1', 0.08, 0.26, 34, { slash: S1, stop: 6 })],
      airEnd: A('air3', 0.21, 0.5, 62, { slash: SDN, lvl: 2, stop: 14 }),
    },
    k: { name: ['Cấm!', 'Banned!'], desc: ['Con dấu rơi từ trần nhà. Trúng là bị cấm một nút bấm trong 4,5 giây.', 'A giant seal drops from the ceiling. Get hit and one of your buttons is banned.'], cd: 8, icon: '禁' },
    l: { name: ['Biên bản', 'Citation'], desc: ['Dán biên bản lên trán. Địch chỉ còn biết nhảy cóc như cương thi.', 'Slaps a citation on the forehead. The foe can only hop like a jiangshi.'], cd: 10, icon: '罰' },
    u: { name: ['Mời phụ huynh', 'Calling Your Parents'], desc: ['Dép tổ ong cỡ 39, bản kaiju.', 'The honeycomb slipper, size 39, kaiju edition.'] },
  },
  sensei: {
    id: 'sensei', name: 'SENSEI', kanji: '師', subj: ['Giáo viên', 'Teacher'], tag: ['Trùm cuối của tuổi thơ', 'The final boss of childhood'],
    quote: ['Cả lớp im lặng tôi mới nói tiếp.', 'I will wait until everyone is quiet.'],
    col: '#1f8f6b', dark: '#06291f', rgb: [0.86, 1, 0.92], fx: 'chalk', words: ['ビシッ', 'パシッ', 'カッ'], speed: 5.1, hp: 1120, stats: [4, 3, 5, 4],
    kit: {
      string: [
        A('lazyKick', 0.1, 0.27, 28, { reach: 2.1 }), A('thrustQ', 0.08, 0.26, 30, { reach: 2.6 }), A('atk2', 0.09, 0.26, 30, { slash: { ...S2, w: 0.2 }, lvl: 1, stop: 6 }),
        A('throw', 0.07, 0.42, 60, { lvl: 2, stop: 11, kb: 10, wall: true, reach: 3 }),
      ],
      launch: A('kickUp', 0.1, 0.34, 34, { up: 7.8, lvl: 2, stop: 9, slash: { ...SUP, r: 1, w: 0.22 } }),
      crush: A('thrust', 0.36, 0.7, 68, { crush: 78, lvl: 2, stop: 12, kb: 12, wall: true, reach: 2.9, step: 6 }),
      air: [A('air2', 0.08, 0.22, 26, { slash: S2 }), A('airK1', 0.08, 0.22, 26, { slash: KR })],
      airEnd: A('air3', 0.21, 0.46, 56, { slash: SDN, lvl: 2, stop: 13 }),
    },
    k: { name: ['Phấn siêu thanh', 'Supersonic Chalk'], desc: ['Búng một viên phấn nhanh hơn tiếng thầy.', 'Flicks a chalk faster than his own voice.'], cd: 5, icon: '✎' },
    l: { name: ['Kiểm tra đột xuất', 'Pop Quiz'], desc: ['Địch phải trả lời đúng trong 4 giây. Sai là 0 điểm.', 'The foe has four seconds to answer. Wrong means a zero.'], cd: 15, icon: '15′' },
    u: { name: ['Em nào lên bảng?', 'Any Volunteers?'], desc: ['Ngón tay thầy rà xuống sổ điểm. Một trăm viên phấn chờ sẵn.', 'His finger slides down the roll book. A hundred chalks are waiting.'] },
  },
};
