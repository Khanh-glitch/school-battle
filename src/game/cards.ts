import type { T2 } from '../i18n';
import { rng } from './util';

export interface Card { id: string; name: T2; text: T2; tag: T2 }
const MATH: T2 = ['Toán', 'Math'];
const LIT: T2 = ['Văn', 'Literature'];
const PE: T2 = ['Thể dục', 'P.E.'];
const CHEM: T2 = ['Hoá', 'Chemistry'];
const PHY: T2 = ['Lý', 'Physics'];
const CON: T2 = ['Hạnh kiểm', 'Conduct'];
const FOOD: T2 = ['Căng tin', 'Canteen'];

/** "Hiểu lầm": mỗi lá là một kiến thức bị nhớ sai, và trong game thì nó đúng. Mười lá đầu kế thừa từ hai bản gốc. */
export const CARDS: Card[] = [
  { id: 'pi4', tag: MATH, name: ['π = 4', 'π = 4'], text: ['Chiêu môn học và tuyệt kỹ thêm 27% sát thương.', 'Skills and ultimates deal 27% more damage.'] },
  { id: 'ruler', tag: MATH, name: ['Thước 30 cm dài 3 m', 'A 30 cm ruler is 3 m long'], text: ['Tầm đánh tăng 40%. Không ai kiểm tra lại đơn vị.', 'Attack range +40%. Nobody double-checks the units.'] },
  { id: 'sum', tag: MATH, name: ['1 + 1 = 3', '1 + 1 = 3'], text: ['Cứ đòn thứ ba trong combo là đau gấp đôi.', 'Every third hit of a combo deals double.'] },
  { id: 'loud', tag: LIT, name: ['Đọc nhỏ thôi', 'Read quietly'], text: ['Địch đang bị khống chế nhận thêm 40% sát thương.', 'Controlled foes take 40% more damage.'] },
  { id: 'nap', tag: LIT, name: ['Ngủ cũng là học', 'Sleeping is studying'], text: ['Đứng yên một giây là bắt đầu hồi máu.', 'Stand still for a second to start healing.'] },
  { id: 'slam', tag: CON, name: ['Ngồi cái rầm', 'Sit down hard'], text: ['Ngồi xuống tạo sóng xung kích hất địch.', 'Sitting creates a shockwave that launches the foe.'] },
  { id: 'model', tag: CON, name: ['Học sinh gương mẫu', 'Model student'], text: ['Diễn sâu hồi 90 máu và cộng thêm 2 điểm.', 'Perfect acting heals 90 HP and grants 2 extra points.'] },
  { id: 'pierce', tag: CON, name: ['Phấn không bụi', 'Dustless chalk'], text: ['Phấn của thầy gây gấp rưỡi sát thương lên địch.', "The teacher's chalk hurts the foe 50% more."] },
  { id: 'pan', tag: FOOD, name: ['Bánh mì cuối cùng', 'The last bread roll'], text: ['Đầu mỗi hiệp có thêm 180 máu.', 'Start every round with 180 extra HP.'] },
  { id: 'seat', tag: CON, name: ['Bàn cuối cạnh cửa sổ', 'Back row, window seat'], text: ['Ghế nhân vật chính: bắt đầu hiệp với 4 điểm.', 'The protagonist seat: start rounds with 4 points.'] },
  { id: 'grav', tag: PHY, name: ['Trọng lực là tuỳ chọn', 'Gravity is optional'], text: ['Địch bị hất tung bay lâu hơn hẳn.', 'Launched foes hang in the air much longer.'] },
  { id: 'fric', tag: PHY, name: ['Bỏ qua ma sát', 'Ignore friction'], text: ['Chạy và lướt nhanh hơn 22%.', 'Run and dash 22% faster.'] },
  { id: 'retake', tag: CON, name: ['Thi lại', 'Retake'], text: ['Lần đầu hết máu trong trận, sống lại với 1 máu.', 'The first time you hit zero, survive with 1 HP.'] },
  { id: 'iron', tag: CHEM, name: ['Sắt có trong rau', 'Spinach is iron'], text: ['Giảm 15% sát thương nhận vào.', 'Take 15% less damage.'] },
  { id: 'proxy', tag: CON, name: ['Bạn cùng bàn uy tín', 'Reliable desk mate'], text: ['Điểm danh hộ hồi nhanh gấp đôi.', 'Proxy attendance recharges twice as fast.'] },
  { id: 'warm', tag: PE, name: ['Khởi động kỹ', 'Proper warm-up'], text: ['Hồi chiêu nhanh hơn 30%.', 'Cooldowns are 30% shorter.'] },
];
export const cardOf = (id: string) => CARDS.find((c) => c.id === id)!;
export function deal(have: Iterable<string>, n = 3) {
  const own = new Set(have);
  const pool = CARDS.filter((c) => !own.has(c.id));
  const out: Card[] = [];
  while (out.length < n && pool.length) out.push(pool.splice(rng.int(0, pool.length - 1), 1)[0]);
  return out;
}

export interface Quiz { q: T2; a: [T2, T2, T2, T2]; ok: number }
const n4 = (a: string, b: string, c: string, d: string): Quiz['a'] => [[a, a], [b, b], [c, c], [d, d]];
/** Câu dễ tới mức sai là nhục. Áp lực mới là thứ khó. */
export const QUIZ: Quiz[] = [
  { q: ['7 × 8 = ?', '7 × 8 = ?'], a: n4('54', '56', '58', '63'), ok: 1 },
  { q: ['6 × 9 = ?', '6 × 9 = ?'], a: n4('54', '56', '69', '45'), ok: 0 },
  { q: ['−3 − 5 = ?', '−3 − 5 = ?'], a: n4('2', '−2', '−8', '8'), ok: 2 },
  { q: ['1/2 + 1/3 = ?', '1/2 + 1/3 = ?'], a: n4('2/5', '1/5', '5/5', '5/6'), ok: 3 },
  { q: ['Nước là?', 'Water is?'], a: n4('HO₂', 'H₂O', 'H₂O₂', 'OH'), ok: 1 },
  { q: ['0 ÷ 7 = ?', '0 ÷ 7 = ?'], a: n4('0', '7', '∞', '1'), ok: 0 },
  { q: ['2³ = ?', '2³ = ?'], a: n4('6', '5', '9', '8'), ok: 3 },
  { q: ['√81 = ?', '√81 = ?'], a: n4('8', '18', '9', '40,5'), ok: 2 },
  { q: ['Tháng nào có 28 ngày?', 'Which month has 28 days?'], a: [['Tháng 2', 'February'], ['Tháng 4', 'April'], ['Không có', 'None'], ['Tháng nào cũng có', 'All of them']], ok: 3 },
  { q: ['Tác giả đang nghĩ gì?', 'What was the author thinking?'], a: [['Nhân sinh', 'Life itself'], ['Quê hương', 'Homeland'], ['Hạn nộp bài', 'The deadline'], ['Tình yêu', 'Love']], ok: 2 },
  { q: ['12 × 12 = ?', '12 × 12 = ?'], a: n4('124', '144', '122', '1212'), ok: 1 },
  { q: ['Góc vuông bằng?', 'A right angle is?'], a: n4('90°', '45°', '180°', '100°'), ok: 0 },
];
