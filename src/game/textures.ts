import * as THREE from 'three';
import { Rng } from './util';

const CHALK_FONT = '"Yusei Magic", "Dela Gothic One", sans-serif';

function canvas(w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, repeat = false) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Sàn gỗ lớp học: ván chạy dọc theo chiều nhìn lên bảng. */
export const floorTexture = () =>
  canvas(1024, 1024, (g, w, h) => {
    const r = new Rng(11);
    const n = 40;
    const pw = w / n;
    for (let i = 0; i < n; i++) {
      let y = -r.range(0, 300);
      while (y < h) {
        const len = r.range(240, 460);
        const k = r.range(0.86, 1.08);
        g.fillStyle = `rgb(${214 * k},${158 * k},${100 * k})`;
        g.fillRect(i * pw, y, pw + 1, len);
        g.strokeStyle = `rgba(120,66,40,${r.range(0.1, 0.26)})`;
        g.lineWidth = 1.2;
        for (let s = 0; s < 3; s++) {
          const x = i * pw + r.range(3, pw - 3);
          g.beginPath();
          g.moveTo(x, y);
          g.bezierCurveTo(x + r.range(-4, 4), y + len * 0.3, x + r.range(-4, 4), y + len * 0.7, x, y + len);
          g.stroke();
        }
        g.fillStyle = 'rgba(70,34,28,.62)';
        g.fillRect(i * pw, y + len - 2, pw, 2.4);
        y += len;
      }
      g.fillStyle = 'rgba(70,34,28,.55)';
      g.fillRect(i * pw - 1, 0, 2.2, h);
    }
  }, true);

const chalk = (g: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, col = '#f2f5ea') => {
  g.font = `${size}px ${CHALK_FONT}`;
  g.fillStyle = col;
  g.fillText(s, x, y);
};

const nicchoku = (g: CanvasRenderingContext2D, w: number) => {
  // Mép phải bảng: ngày tháng và học sinh trực nhật, viết dọc như thật.
  g.strokeStyle = 'rgba(242,245,234,.7)';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(w - 118, 14);
  g.lineTo(w - 118, 418);
  g.stroke();
  [...'DEC22'].forEach((c, i) => chalk(g, c, w - 52, 48 + i * 33, 28));
  chalk(g, '(TUE)', w - 72, 240, 22);
  [...'DUTY'].forEach((c, i) => chalk(g, c, w - 100, 48 + i * 34, 28, '#ffe26a'));
  [...'ALEX'].forEach((c, i) => chalk(g, c, w - 100, 200 + i * 33, 28));
  [...'BEN'].forEach((c, i) => chalk(g, c, w - 100, 342 + i * 33, 28));
};

/** Bài toán "điểm P" kinh điển: APD = 6x, rồi 18, rồi 54-6x. Lời giải trên bảng là đúng thật. */
export const boardMath = () =>
  canvas(2048, 432, (g, w) => {
    g.strokeStyle = '#ffe26a';
    g.lineWidth = 4;
    g.strokeRect(34, 26, 96, 56);
    chalk(g, 'Q1', 46, 70, 42, '#ffe26a');
    chalk(g, 'Square ABCD has sides of 6 cm.', 154, 70, 42);
    chalk(g, 'Point P starts at A and moves', 46, 148, 42);
    chalk(g, 'along B→C→D at 2 cm per second.', 46, 222, 42);
    chalk(g, 'Find the area y of △APD after x s.', 46, 296, 42);
    chalk(g, '* Point P will not stop.', 46, 376, 34, '#ff9db0');
    g.strokeStyle = '#f2f5ea';
    g.lineWidth = 5;
    g.strokeRect(1010, 74, 270, 270);
    chalk(g, 'A', 966, 74, 42);
    chalk(g, 'B', 966, 372, 42);
    chalk(g, 'C', 1292, 372, 42);
    chalk(g, 'D', 1292, 74, 42);
    g.strokeStyle = '#8fd0ff';
    g.setLineDash([12, 9]);
    g.beginPath();
    g.moveTo(1280, 74);
    g.lineTo(1160, 344);
    g.lineTo(1010, 74);
    g.stroke();
    g.setLineDash([]);
    g.fillStyle = '#ff9db0';
    g.beginPath();
    g.arc(1160, 344, 13, 0, 7);
    g.fill();
    chalk(g, 'P →', 1140, 410, 46, '#ff9db0');
    chalk(g, '0≦x≦3  y = 6x', 1390, 104, 46);
    chalk(g, '3≦x≦6  y = 18', 1390, 190, 46);
    chalk(g, '6≦x≦9  y = 54−6x', 1390, 276, 46);
    g.strokeStyle = '#ffe26a';
    g.beginPath();
    g.moveTo(1390, 306);
    g.lineTo(1800, 300);
    g.stroke();
    chalk(g, 'ON THE TEST!', 1500, 372, 42, '#ffe26a');
    nicchoku(g, w);
  });

export const boardLit = () =>
  canvas(2048, 432, (g, w) => {
    g.strokeStyle = '#ffe26a';
    g.lineWidth = 4;
    g.strokeRect(34, 26, 110, 56);
    chalk(g, 'Q1', 46, 70, 42, '#ffe26a');
    chalk(g, 'At the underlined part, how did the author feel?', 170, 70, 44);
    chalk(g, 'Answer in under 80 words. (10 pts)', 46, 150, 44);
    chalk(g, '• Sad?', 90, 238, 46);
    chalk(g, '• Nostalgic?', 420, 238, 46);
    chalk(g, '• Deadline.', 800, 238, 46, '#ff9db0');
    g.strokeStyle = '#ff9db0';
    g.lineWidth = 6;
    g.beginPath();
    g.ellipse(920, 222, 160, 46, -0.03, 0, 7);
    g.stroke();
    chalk(g, 'PLOT ARC', 1230, 160, 62);
    chalk(g, 'Theme = what the author meant', 1150, 250, 42);
    chalk(g, 'Read aloud p.128 - p.164', 1150, 330, 44, '#ffe26a');
    chalk(g, '* Sleepers go to the hallway', 46, 372, 40, '#8fd0ff');
    nicchoku(g, w);
  });

/** Bài tập thư pháp treo cuối lớp, xen vài tờ học sinh viết bậy. */
export const calligraphy = () =>
  canvas(2048, 280, (g) => {
    const words = ['HOPE', 'GRIT', 'PALS', 'NAPS', 'DARE', 'YOUTH', 'NOPE', 'PEACE', 'GUTS', 'HOME'];
    words.forEach((t, i) => {
      const x = i * 204.8 + 12;
      g.fillStyle = '#fbfaf3';
      g.fillRect(x, 8, 180, 264);
      g.strokeStyle = 'rgba(70,50,60,.6)';
      g.lineWidth = 3;
      g.strokeRect(x, 8, 180, 264);
      g.fillStyle = '#19141d';
      g.font = `${t.length > 4 ? 40 : 52}px "Dela Gothic One", sans-serif`;
      g.textAlign = 'center';
      g.fillText(t, x + 90, 168);
      g.textAlign = 'left';
      g.strokeStyle = '#ea4a32';
      g.lineWidth = 6;
      g.beginPath();
      g.arc(x + 148, 44, 20, 0.3, 6.9);
      g.stroke();
    });
  });

export const timetable = () =>
  canvas(512, 640, (g, w, h) => {
    g.fillStyle = '#fbfaf3';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#19141d';
    g.font = '48px "Dela Gothic One"';
    g.fillText('TIMETABLE', 78, 72);
    const days = ['MON', 'TUE', 'WED', 'THU', 'FRI'];
    const subj = [['MATH', 'LIT', 'P.E.', 'CHEM', 'MUSIC'], ['LIT', 'MATH', 'ENG', 'HOME', 'MATH'], ['P.E.', 'CHEM', 'LIT', 'MATH', 'ENG'], ['ENG', 'MUSIC', 'MATH', 'P.E.', 'LIT'], ['CHEM', 'LIT', 'ART', 'LIT', 'P.E.']];
    g.font = '30px "Yusei Magic"';
    days.forEach((d, i) => g.fillText(d, 34 + i * 94, 132));
    g.strokeStyle = 'rgba(25,20,29,.75)';
    g.lineWidth = 3;
    subj.forEach((r, j) => r.forEach((s, i) => {
      g.fillStyle = s === 'MATH' ? '#ffe26a' : s === 'LIT' ? '#ffb9c6' : '#ffffff';
      g.fillRect(16 + i * 96, 152 + j * 92, 96, 92);
      g.strokeRect(16 + i * 96, 152 + j * 92, 96, 92);
      g.fillStyle = '#19141d';
      g.font = '26px "Yusei Magic"';
      g.fillText(s, 24 + i * 96, 206 + j * 92);
    }));
  });

export const slogan = () =>
  canvas(1024, 256, (g, w, h) => {
    g.fillStyle = '#fbfaf3';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#19141d';
    g.font = '116px "Dela Gothic One"';
    g.fillText('GO ALL OUT!', 56, 172);
  });

export const clockFace = () =>
  canvas(256, 256, (g) => {
    g.fillStyle = '#fbfaf3';
    g.fillRect(0, 0, 256, 256);
    g.strokeStyle = '#19141d';
    g.lineWidth = 16;
    g.beginPath();
    g.arc(128, 128, 116, 0, 7);
    g.stroke();
    g.lineWidth = 7;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      g.beginPath();
      g.moveTo(128 + Math.cos(a) * 98, 128 + Math.sin(a) * 98);
      g.lineTo(128 + Math.cos(a) * 82, 128 + Math.sin(a) * 82);
      g.stroke();
    }
    const hand = (a: number, l: number, w: number) => {
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(128, 128);
      g.lineTo(128 + Math.sin(a) * l, 128 - Math.cos(a) * l);
      g.stroke();
    };
    hand(((3 + 47 / 60) / 12) * Math.PI * 2, 54, 13);
    hand((47 / 60) * Math.PI * 2, 84, 9);
  });

/** Vết nứt mực toả tròn, dùng làm decal cho cú nện. */
export const crackTexture = () =>
  canvas(512, 512, (g) => {
    const r = new Rng(5);
    g.lineCap = 'round';
    g.strokeStyle = '#120a16';
    for (let i = 0; i < 17; i++) {
      let a = (i / 17) * Math.PI * 2 + r.range(-0.15, 0.15);
      let x = 256;
      let y = 256;
      let w = r.range(7, 15);
      const steps = r.int(4, 7);
      for (let s = 0; s < steps; s++) {
        const l = r.range(18, 44);
        const nx = x + Math.cos(a) * l;
        const ny = y + Math.sin(a) * l;
        g.lineWidth = w;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(nx, ny);
        g.stroke();
        if (r.next() > 0.55) {
          g.lineWidth = w * 0.45;
          g.beginPath();
          g.moveTo(nx, ny);
          g.lineTo(nx + Math.cos(a + 0.9) * l * 0.7, ny + Math.sin(a + 0.9) * l * 0.7);
          g.stroke();
        }
        x = nx;
        y = ny;
        a += r.range(-0.5, 0.5);
        w *= 0.72;
      }
    }
  });

/** Tờ bài kiểm tra bị phê đỏ, bay tung khi nổ. */
export const examPaper = () =>
  canvas(256, 360, (g, w, h) => {
    g.fillStyle = '#fdfcf6';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#19141d';
    g.lineWidth = 3;
    g.strokeRect(12, 12, w - 24, 46);
    g.fillStyle = 'rgba(25,20,29,.7)';
    for (let i = 0; i < 9; i++) g.fillRect(18, 84 + i * 29, 130 + ((i * 47) % 84), 7);
    g.fillStyle = '#ea2f22';
    g.font = '96px "Dela Gothic One"';
    g.fillText('0', 164, 118);
    g.strokeStyle = '#ea2f22';
    g.lineWidth = 9;
    for (const y of [150, 236, 300]) {
      g.beginPath();
      g.moveTo(60, y);
      g.lineTo(110, y + 42);
      g.moveTo(110, y);
      g.lineTo(60, y + 42);
      g.stroke();
    }
  });

/** Dấu triện CẤM của hội học sinh. */
export const banStamp = () =>
  canvas(512, 512, (g) => {
    g.strokeStyle = '#e8281c';
    g.fillStyle = '#e8281c';
    g.lineWidth = 34;
    g.beginPath();
    g.arc(256, 256, 226, 0, 7);
    g.stroke();
    g.font = '196px "Dela Gothic One"';
    g.fillText('BAN', 40, 318);
    g.globalCompositeOperation = 'destination-out';
    const r = new Rng(3);
    for (let i = 0; i < 300; i++) g.fillRect(r.range(0, 512), r.range(0, 512), r.range(1, 9), r.range(1, 5));
  });

/** Bảng Hoá: công thức đúng, lời cảnh báo cũng đúng, chỉ có học sinh là sai. */
export const boardChem = () =>
  canvas(2048, 400, (g, w) => {
    chalk(g, '2H₂ + O₂ → 2H₂O', 46, 78, 58, '#8fd0ff');
    chalk(g, 'Na + H₂O → ???', 46, 170, 58);
    chalk(g, 'HCl + NaOH → NaCl + H₂O', 46, 262, 50);
    chalk(g, '* NEVER MIX THESE!', 46, 356, 52, '#ff9db0');
    g.strokeStyle = '#ffe26a';
    g.lineWidth = 6;
    for (const [cx, cy] of [[930, 130], [1064, 206], [930, 282]]) {
      g.beginPath();
      for (let i = 0; i <= 6; i++) g.lineTo(cx + Math.cos(i * 1.0472 + 0.5236) * 76, cy + Math.sin(i * 1.0472 + 0.5236) * 76);
      g.stroke();
      g.beginPath();
      g.arc(cx, cy, 44, 0, 7);
      g.stroke();
    }
    const el = [['P', '15', 'PHOS'], ['Na', '11', '!!'], ['Fe', '26', 'IRON'], ['Au', '79', 'GOLD']];
    el.forEach(([s, n, k], i) => {
      const x = 1290 + i * 158;
      g.strokeStyle = '#f2f5ea';
      g.lineWidth = 5;
      g.strokeRect(x, 70, 138, 160);
      chalk(g, n, x + 10, 104, 28);
      chalk(g, s, x + 24, 176, 66, i === 0 ? '#ff9db0' : '#f2f5ea');
      chalk(g, k, x + 44, 218, 28);
    });
    chalk(g, 'pH = 14 !!', 1300, 330, 62, '#9dffa8');
    nicchoku(g, w + 0);
  });

export const boardEng = () =>
  canvas(2048, 400, (g, w) => {
    chalk(g, 'This is a pen.', 46, 92, 78);
    chalk(g, 'Is this a pen?', 46, 196, 66, '#8fd0ff');
    chalk(g, 'No, it is an apple.', 46, 300, 66, '#ff9db0');
    chalk(g, '* It is a pen.', 46, 374, 40);
    g.lineWidth = 7;
    g.strokeStyle = '#f2f5ea';
    g.save();
    g.translate(1010, 210);
    g.rotate(-0.5);
    g.strokeRect(-150, -24, 260, 48);
    g.beginPath();
    g.moveTo(110, -24);
    g.lineTo(170, 0);
    g.lineTo(110, 24);
    g.moveTo(-110, -24);
    g.lineTo(-110, 24);
    g.stroke();
    g.restore();
    chalk(g, 'I am fine, thank you.', 1240, 110, 54);
    chalk(g, 'And you?', 1240, 186, 54, '#ffe26a');
    chalk(g, '(not fine)', 1240, 270, 44, '#ff9db0');
    nicchoku(g, w);
  });

/** Lỗ thủng hình người dang tay chân, kiểu hoạt hình. */
export const holeTexture = () =>
  canvas(512, 512, (g) => {
    const r = new Rng(17);
    const body = (k: number) => {
      const P: [number, number][] = [[256, 92], [292, 104], [304, 142], [290, 176], [330, 184], [392, 118], [430, 92], [446, 122], [400, 180], [336, 246], [328, 318], [372, 398], [396, 446], [358, 456], [312, 396], [258, 344], [206, 396], [162, 456], [122, 448], [146, 396], [186, 316], [176, 246], [112, 184], [66, 124], [82, 92], [122, 120], [184, 184], [222, 176], [208, 142], [220, 104]];
      g.beginPath();
      P.forEach(([x, y], i) => {
        const dx = 256 + (x - 256) * k + r.range(-5, 5) * k;
        const dy = 270 + (y - 270) * k + r.range(-5, 5) * k;
        if (i) g.lineTo(dx, dy);
        else g.moveTo(dx, dy);
      });
      g.closePath();
    };
    g.strokeStyle = '#1a1020';
    g.lineCap = 'round';
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * 6.283 + r.range(-0.1, 0.1);
      g.lineWidth = r.range(3, 8);
      g.beginPath();
      g.moveTo(256 + Math.cos(a) * 130, 270 + Math.sin(a) * 140);
      const m = r.range(170, 235);
      g.lineTo(256 + Math.cos(a + 0.06) * (m - 24), 270 + Math.sin(a + 0.06) * (m - 24));
      g.lineTo(256 + Math.cos(a - 0.03) * m, 270 + Math.sin(a - 0.03) * m);
      g.stroke();
    }
    body(1.14);
    g.fillStyle = '#d9c8b4';
    g.fill();
    g.lineWidth = 7;
    g.stroke();
    body(1);
    const gr = g.createLinearGradient(0, 90, 0, 460);
    gr.addColorStop(0, '#2b1a3c');
    gr.addColorStop(0.7, '#6a3550');
    gr.addColorStop(1, '#d98a4a');
    g.fillStyle = gr;
    g.fill();
    g.lineWidth = 9;
    g.stroke();
  });

/** Biên bản kỷ luật: dán lên trán như bùa trấn cương thi. */
export const slipTexture = () =>
  canvas(200, 460, (g, w, h) => {
    g.fillStyle = '#ffe07a';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#d42a1e';
    g.lineWidth = 8;
    g.strokeRect(12, 12, w - 24, h - 24);
    g.fillStyle = '#d42a1e';
    g.font = '64px "Dela Gothic One"';
    g.textAlign = 'center';
    ['F', 'I', 'N', 'E'].forEach((c, i) => g.fillText(c, w / 2, 86 + i * 72));
    g.lineWidth = 7;
    g.beginPath();
    g.arc(w / 2, 384, 42, 0, 7);
    g.stroke();
    g.font = '40px "Dela Gothic One"';
    g.fillText('!', w / 2, 398);
  });

export const rollTexture = (names: string[], pick: number) =>
  canvas(512, 720, (g, w, h) => {
    g.fillStyle = '#fbf8ec';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#19141d';
    g.font = '46px "Dela Gothic One"';
    g.fillText('SỔ GỌI TÊN', 96, 66);
    names.forEach((n, i) => {
      const y = 92 + i * 60;
      g.strokeStyle = 'rgba(30,60,120,.35)';
      g.lineWidth = 2;
      g.strokeRect(20, y, w - 40, 60);
      if (i === pick) {
        g.fillStyle = 'rgba(234,47,34,.18)';
        g.fillRect(20, y, w - 40, 60);
      }
      g.fillStyle = '#19141d';
      g.font = '30px "Dela Gothic One"';
      g.fillText(`${i + 1}. ${n}`, 40, y + 42);
    });
    g.strokeStyle = 'rgba(214,40,40,.6)';
    g.beginPath();
    g.moveTo(84, 84);
    g.lineTo(84, h - 20);
    g.stroke();
  });

export const inkSplat = () =>
  canvas(384, 384, (g) => {
    const r = new Rng(31);
    g.fillStyle = '#140d1c';
    g.beginPath();
    for (let i = 0; i <= 60; i++) {
      const a = (i / 60) * Math.PI * 2;
      const d = 92 + r.range(-14, 14) + (r.next() > 0.8 ? r.range(20, 62) : 0);
      g.lineTo(192 + Math.cos(a) * d, 192 + Math.sin(a) * d);
    }
    g.fill();
    for (let i = 0; i < 34; i++) {
      const a = r.range(0, 7);
      const d = r.range(105, 178);
      g.beginPath();
      g.arc(192 + Math.cos(a) * d, 192 + Math.sin(a) * d, r.range(2, 13), 0, 7);
      g.fill();
    }
    g.fillStyle = 'rgba(150,120,190,.55)';
    g.beginPath();
    g.ellipse(160, 158, 34, 12, -0.6, 0, 7);
    g.fill();
  });
