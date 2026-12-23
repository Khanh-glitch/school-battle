/**
 * Hyper-Foley: mọi âm thanh đều tổng hợp bằng WebAudio.
 * Nguyên tắc: lấy tiếng động học đường (phấn, thước, chuông, ghế) làm lớp "đầu", rồi độn sub và méo để có lực.
 */
export type Mood = 'off' | 'title' | 'fight' | 'boss' | 'silent';

export class Sound {
  private c: AudioContext | null = null;
  private master!: GainNode;
  private sfx!: GainNode;
  private wet!: GainNode;
  private mus!: GainNode;
  private amb!: GainNode;
  private noise!: AudioBuffer;
  private crush!: WaveShaperNode;
  private gtr!: GainNode;
  private lead!: GainNode;
  private step = 0;
  private next = 0;
  private timer = 0;
  private mood: Mood = 'off';
  private chalkNext = 0;
  /** khi tua phim hoặc tự diễn ở sảnh, tiếng động tắt nhưng nhạc vẫn chạy */
  mute = false;
  /** khoá nhạc nền ở một bản, dùng cho sảnh chờ */
  hold: Mood | null = null;
  enabled = true;

  get ready() {
    return !!this.c && this.c.state === 'running';
  }

  /** Phải gọi trong một thao tác của người dùng. */
  unlock() {
    if (this.c) {
      void this.c.resume();
      return;
    }
    const C = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!C) return;
    const c = (this.c = new C());
    this.master = c.createGain();
    this.master.gain.value = this.enabled ? 0.85 : 0;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 5;
    comp.attack.value = 0.002;
    comp.release.value = 0.14;
    this.master.connect(comp).connect(c.destination);
    const mk = (g: number) => {
      const n = c.createGain();
      n.gain.value = g;
      n.connect(this.master);
      return n;
    };
    this.sfx = mk(0.9);
    this.mus = mk(0);
    this.amb = mk(0);
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const ir = c.createBuffer(2, c.sampleRate * 1.5, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const a = ir.getChannelData(ch);
      for (let i = 0; i < a.length; i++) a[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / a.length, 3.2);
    }
    const conv = c.createConvolver();
    conv.buffer = ir;
    this.wet = c.createGain();
    this.wet.gain.value = 0.36;
    this.wet.connect(conv).connect(this.master);
    this.crush = c.createWaveShaper();
    const curve = new Float32Array(512);
    for (let i = 0; i < 512; i++) curve[i] = Math.tanh(((i / 255.5) - 1) * 4.5);
    this.crush.curve = curve;
    this.crush.connect(this.sfx);
    // ghi-ta méo: răng cưa → bão hoà → lọc thùng loa
    this.gtr = c.createGain();
    this.gtr.gain.value = 0.55;
    const drive = c.createWaveShaper();
    const cv = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) cv[i] = Math.tanh((i / 511.5 - 1) * 9) * 0.9;
    drive.curve = cv;
    const cab = c.createBiquadFilter();
    cab.type = 'lowpass';
    cab.frequency.value = 3100;
    const low = c.createBiquadFilter();
    low.type = 'highpass';
    low.frequency.value = 110;
    const gg = c.createGain();
    gg.gain.value = 0.3;
    this.gtr.connect(drive).connect(cab).connect(low).connect(gg).connect(this.mus);
    this.lead = c.createGain();
    this.lead.gain.value = 0.9;
    this.lead.connect(this.mus);
    const dl = c.createDelay(0.6);
    dl.delayTime.value = 0.268;
    const fb = c.createGain();
    fb.gain.value = 0.34;
    const dg = c.createGain();
    dg.gain.value = 0.3;
    this.lead.connect(dl).connect(fb).connect(dl);
    dl.connect(dg).connect(this.mus);
    this.timer = window.setInterval(() => this.pump(), 25);
    if (this.want !== 'off') this.setMood(this.want);
  }

  /** Compress–silence–explode: everything drops out for a beat. */
  hush(d = 0.5) {
    if (!this.live) return;
    const t = this.c!.currentTime;
    const g = this.master.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(0.05, t + 0.03);
    g.setValueAtTime(0.05, t + d);
    g.linearRampToValueAtTime(this.enabled ? 0.85 : 0, t + d + 0.05);
  }

  setEnabled(on: boolean) {
    this.enabled = on;
    if (this.c) this.master.gain.setTargetAtTime(on ? 0.85 : 0, this.c.currentTime, 0.02);
  }

  private get ok() {
    return this.c && !this.mute && this.enabled && this.c.state === 'running';
  }
  private get live() {
    return this.c && this.enabled && this.c.state === 'running';
  }

  /* ---------- viên gạch ---------- */

  private n(o: { f: number; f2?: number; q?: number; type?: BiquadFilterType; d: number; g: number; a?: number; at?: number; wet?: number; dirty?: boolean; out?: AudioNode }) {
    const c = this.c!;
    const t = c.currentTime + (o.at ?? 0);
    const s = c.createBufferSource();
    s.buffer = this.noise;
    s.loop = true;
    const f = c.createBiquadFilter();
    f.type = o.type ?? 'bandpass';
    f.frequency.setValueAtTime(o.f, t);
    if (o.f2) f.frequency.exponentialRampToValueAtTime(o.f2, t + o.d);
    f.Q.value = o.q ?? 0.8;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(o.g, t + (o.a ?? 0.002));
    g.gain.exponentialRampToValueAtTime(0.0001, t + o.d);
    s.connect(f).connect(g).connect(o.out ?? (o.dirty ? this.crush : this.sfx));
    if (o.wet) {
      const w = c.createGain();
      w.gain.value = o.wet;
      g.connect(w).connect(this.wet);
    }
    s.start(t, Math.random() * 1.5);
    s.stop(t + o.d + 0.03);
  }

  private t(o: { f: number; f2?: number; type?: OscillatorType; d: number; g: number; a?: number; at?: number; wet?: number; dirty?: boolean; out?: AudioNode }) {
    const c = this.c!;
    const t = c.currentTime + (o.at ?? 0);
    const s = c.createOscillator();
    s.type = o.type ?? 'sine';
    s.frequency.setValueAtTime(o.f, t);
    if (o.f2) s.frequency.exponentialRampToValueAtTime(o.f2, t + o.d * 0.8);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(o.g, t + (o.a ?? 0.003));
    g.gain.exponentialRampToValueAtTime(0.0001, t + o.d);
    s.connect(g).connect(o.out ?? (o.dirty ? this.crush : this.sfx));
    if (o.wet) {
      const w = c.createGain();
      w.gain.value = o.wet;
      g.connect(w).connect(this.wet);
    }
    s.start(t);
    s.stop(t + o.d + 0.03);
  }

  /* ---------- học đường ---------- */

  /** Gọi mỗi khung hình khi thầy đang viết: nét phấn rời rạc, có gõ có kéo. */
  chalk(now: number) {
    if (!this.ok || now < this.chalkNext) return;
    this.chalkNext = now + 0.07 + Math.random() * 0.13;
    const d = 0.04 + Math.random() * 0.1;
    this.n({ f: 3200 + Math.random() * 2200, q: 1.4, d, g: 0.17 });
    this.n({ f: 1500, q: 2, d: 0.014, g: 0.3 });
  }
  /** Phấn dừng: một tiếng "két" ngắn rồi trống rỗng. */
  chalkStop() {
    if (!this.ok) return;
    this.t({ f: 2850, f2: 2500, type: 'triangle', d: 0.11, g: 0.09, a: 0.02 });
    this.n({ f: 1400, q: 3, d: 0.02, g: 0.5, at: 0.11 });
  }
  /** キーンコーンカーンコーン qua loa phóng thanh. */
  chime(short = false) {
    if (!this.ok) return;
    const c = this.c!;
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1100;
    bp.Q.value = 0.5;
    bp.connect(this.sfx);
    bp.connect(this.wet);
    const N = short ? [440, 349.2, 392, 261.6] : [440, 349.2, 392, 261.6, 0, 261.6, 392, 440, 349.2];
    N.forEach((f, i) => {
      if (!f) return;
      const at = i * 0.5;
      this.t({ f, d: 1.9, g: 0.32, at, out: bp });
      this.t({ f: f * 2.01, d: 1.2, g: 0.15, at, out: bp });
      this.t({ f: f * 3.52, d: 0.5, g: 0.09, at, out: bp });
    });
  }
  chair() {
    if (!this.ok) return;
    this.n({ f: 420, f2: 760, q: 5, d: 0.12, g: 0.5, a: 0.02 });
    this.n({ f: 1800, q: 1, d: 0.03, g: 0.6, at: 0.1 });
    this.t({ f: 160, f2: 90, d: 0.07, g: 0.5, at: 0.1 });
  }
  clock() {
    if (this.ok) this.n({ f: 2600, q: 4, d: 0.018, g: 0.34, wet: 0.4 });
  }
  /** Giọng đọc bài đều đều: bộ cộng hưởng formant trên một nốt duy nhất. */
  drone(d = 1.6) {
    if (!this.ok) return;
    const c = this.c!;
    const t = c.currentTime;
    const s = c.createOscillator();
    s.type = 'sawtooth';
    s.frequency.value = 172;
    const g = c.createGain();
    g.gain.value = 0;
    const F = [[620, 1180], [320, 2100], [480, 900], [560, 1750], [360, 760]];
    const f1 = c.createBiquadFilter();
    const f2 = c.createBiquadFilter();
    f1.type = f2.type = 'bandpass';
    f1.Q.value = f2.Q.value = 7;
    for (let i = 0; i * 0.15 < d; i++) {
      const k = F[(i * 7 + 2) % F.length];
      const at = t + i * 0.15;
      f1.frequency.setTargetAtTime(k[0], at, 0.02);
      f2.frequency.setTargetAtTime(k[1], at, 0.02);
      g.gain.setTargetAtTime(0.5, at, 0.012);
      g.gain.setTargetAtTime(0.07, at + 0.1, 0.016);
    }
    g.gain.setTargetAtTime(0, t + d, 0.05);
    s.connect(f1).connect(g);
    s.connect(f2).connect(g);
    g.connect(this.sfx);
    g.connect(this.wet);
    s.start(t);
    s.stop(t + d + 0.3);
  }
  snore() {
    if (!this.ok) return;
    this.n({ f: 260, f2: 420, q: 3, d: 0.8, g: 0.5, a: 0.5 });
    this.t({ f: 900, f2: 1300, d: 0.6, g: 0.05, a: 0.3, at: 0.75 });
  }
  inflate(k = 1) {
    if (this.ok) this.t({ f: 190 * k, f2: 420 * k, type: 'triangle', d: 0.42, g: 0.22, a: 0.18 });
  }

  /* ---------- va chạm ---------- */

  whoosh(k = 1) {
    if (!this.ok) return;
    this.n({ f: 500 * k, f2: 2800 * k, q: 1.2, d: 0.16, g: 0.34, a: 0.07 });
  }
  /** Thước quất bàn: âm gốc của mọi đòn đánh thường. */
  ruler(level = 1) {
    if (!this.ok) return;
    this.n({ f: 2600, type: 'highpass', d: 0.035, g: 0.75 * level });
    this.n({ f: 900, q: 1.3, d: 0.07, g: 0.9 * level, at: 0.004, dirty: true });
    this.t({ f: 230, f2: 70, d: 0.12, g: 0.85 * level, dirty: true });
    this.n({ f: 3400, q: 2, d: 0.02, g: 0.4 * level, at: 0.03, wet: 0.3 });
  }
  heavy() {
    if (!this.ok) return;
    this.ruler(1.15);
    this.t({ f: 150, f2: 34, d: 0.5, g: 1.1, dirty: true });
    this.n({ f: 1100, f2: 160, type: 'lowpass', d: 0.4, g: 0.9, wet: 0.7 });
  }
  boom() {
    if (!this.ok) return;
    this.t({ f: 120, f2: 26, d: 1.2, g: 1.2, dirty: true });
    this.n({ f: 2600, f2: 90, type: 'lowpass', d: 1.3, g: 1, wet: 1 });
    this.n({ f: 700, q: 0.6, d: 0.14, g: 1, dirty: true });
    for (let i = 0; i < 9; i++) this.n({ f: 700 + Math.random() * 1900, q: 4, d: 0.05, g: 0.28, at: 0.16 + Math.random() * 0.7, wet: 0.3 });
  }
  pop() {
    if (!this.ok) return;
    this.t({ f: 1250, f2: 130, d: 0.07, g: 1 });
    this.n({ f: 5200, type: 'highpass', d: 0.05, g: 1 });
    this.t({ f: 90, f2: 24, d: 1.5, g: 1.2, at: 0.02, dirty: true });
    this.n({ f: 3800, f2: 120, type: 'lowpass', d: 1.7, g: 1.1, at: 0.02, wet: 1 });
  }
  /** Hít ngược trước cú nổ. */
  suck(d = 0.4) {
    if (this.ok) this.n({ f: 200, f2: 4200, q: 0.9, d, g: 0.5, a: d * 0.95 });
  }
  glint() {
    if (!this.ok) return;
    [2637, 3951, 5274].forEach((f, i) => this.t({ f, d: 0.7 - i * 0.12, g: 0.13, at: i * 0.028, wet: 0.7 }));
  }
  snipe() {
    if (!this.ok) return;
    this.n({ f: 6500, f2: 500, q: 0.8, d: 0.26, g: 1, dirty: true });
    this.t({ f: 1900, f2: 120, type: 'sawtooth', d: 0.2, g: 0.35 });
    this.t({ f: 110, f2: 30, d: 0.5, g: 1, dirty: true });
  }
  stamp() {
    if (!this.ok) return;
    this.t({ f: 180, f2: 40, d: 0.35, g: 1.2, dirty: true });
    this.n({ f: 480, q: 1.2, d: 0.1, g: 1, wet: 0.5 });
    this.n({ f: 2100, q: 1, d: 0.03, g: 0.6 });
  }
  needle() {
    if (!this.ok) return;
    this.t({ f: 3100, f2: 1500, type: 'triangle', d: 0.4, g: 0.2, wet: 0.6 });
    this.heavy();
  }
  spin(d = 1.4) {
    if (!this.ok) return;
    const c = this.c!;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'sawtooth';
    const t = c.currentTime;
    o.frequency.setValueAtTime(70, t);
    o.frequency.exponentialRampToValueAtTime(560, t + d);
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(400, t);
    f.frequency.exponentialRampToValueAtTime(3600, t + d);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.2, t + d * 0.8);
    g.gain.linearRampToValueAtTime(0.0001, t + d);
    o.connect(f).connect(g).connect(this.sfx);
    o.start(t);
    o.stop(t + d + 0.05);
    this.n({ f: 3800, q: 1.6, d, g: 0.2, a: d * 0.6 });
  }
  ui(k = 1) {
    if (!this.ok) return;
    this.n({ f: 1900 * k, q: 3, d: 0.03, g: 0.4 });
    this.t({ f: 620 * k, d: 0.06, g: 0.12, type: 'triangle' });
  }
  perfect() {
    if (!this.ok) return;
    [784, 1175, 1568].forEach((f, i) => this.t({ f, d: 0.35, g: 0.16, type: 'triangle', at: i * 0.045, wet: 0.4 }));
  }

  /* ---------- hyper-foley mới ---------- */

  punch(k = 1) {
    if (!this.ok) return;
    this.t({ f: 190, f2: 48, d: 0.16, g: 1.05 * k, dirty: true });
    this.n({ f: 1500, q: 0.9, d: 0.05, g: 0.95 * k, dirty: true });
    this.n({ f: 420, q: 1, d: 0.11, g: 0.7 * k });
  }
  thud(k = 1) {
    if (!this.ok) return;
    this.t({ f: 120, f2: 36, d: 0.24, g: 0.9 * k, dirty: true });
    this.n({ f: 500, f2: 120, type: 'lowpass', d: 0.2, g: 0.6 * k });
  }
  block() {
    if (!this.ok) return;
    this.n({ f: 1200, q: 2, d: 0.06, g: 0.8 });
    this.t({ f: 420, f2: 240, d: 0.09, g: 0.42, type: 'triangle' });
    this.t({ f: 130, f2: 70, d: 0.1, g: 0.5 });
  }
  parry() {
    if (!this.ok) return;
    [1760, 2637, 3520].forEach((f, i) => this.t({ f, d: 0.5 - i * 0.1, g: 0.2, type: 'triangle', wet: 0.7 }));
    this.n({ f: 5200, q: 3, d: 0.09, g: 0.9 });
    this.t({ f: 170, f2: 60, d: 0.2, g: 0.7, dirty: true });
  }
  crash() {
    if (!this.ok) return;
    this.heavy();
    this.n({ f: 3200, f2: 500, q: 0.6, d: 0.5, g: 0.9, wet: 0.6 });
    for (let i = 0; i < 10; i++) this.n({ f: 900 + Math.random() * 3200, q: 6, d: 0.04, g: 0.34, at: 0.05 + Math.random() * 0.45 });
  }
  glass(k = 1) {
    if (!this.ok) return;
    this.n({ f: 6200, type: 'highpass', d: 0.12, g: 0.7 * k });
    for (let i = 0; i < 7; i++) this.t({ f: 2200 + Math.random() * 3600, d: 0.12, g: 0.09 * k, at: Math.random() * 0.16, type: 'triangle', wet: 0.4 });
    this.t({ f: 160, f2: 60, d: 0.14, g: 0.6 * k, dirty: true });
  }
  fizz() {
    if (!this.ok) return;
    this.n({ f: 5200, q: 0.7, d: 1.1, g: 0.34, a: 0.05 });
    for (let i = 0; i < 12; i++) this.t({ f: 300 + Math.random() * 900, f2: 900 + Math.random() * 900, d: 0.06, g: 0.13, at: Math.random() * 0.8 });
  }
  gulp() {
    if (!this.ok) return;
    [0, 0.16, 0.32].forEach((at) => this.t({ f: 240, f2: 90, d: 0.1, g: 0.55, at }));
  }
  grow() {
    if (!this.ok) return;
    this.t({ f: 90, f2: 420, d: 0.5, g: 0.5, type: 'sawtooth', dirty: true });
    this.t({ f: 60, f2: 40, d: 0.8, g: 0.8, at: 0.3 });
  }
  shrink() {
    if (this.ok) this.t({ f: 1500, f2: 260, d: 0.4, g: 0.26, type: 'square' });
  }
  dash() {
    if (!this.ok) return;
    this.n({ f: 900, f2: 3400, q: 0.8, d: 0.2, g: 0.42, a: 0.02 });
    this.t({ f: 110, f2: 60, d: 0.1, g: 0.35 });
  }
  foot(k = 1) {
    if (!this.ok) return;
    this.n({ f: 700, q: 1.6, d: 0.035, g: 0.18 * k });
    if (k > 1) this.t({ f: 140, f2: 60, d: 0.1, g: 0.5 });
  }
  sub() {
    if (!this.ok) return;
    this.t({ f: 700, f2: 120, d: 0.09, g: 0.7 });
    this.n({ f: 2600, f2: 700, q: 0.7, d: 0.3, g: 0.6, wet: 0.3 });
    this.n({ f: 1900, q: 3, d: 0.03, g: 0.7, at: 0.12 });
  }
  /** Còi thể dục có bi lăn. */
  whistle(d = 0.4) {
    if (!this.ok) return;
    const n = Math.max(2, Math.floor(d / 0.028));
    for (let i = 0; i < n; i++) this.t({ f: 2750 + (i % 2) * 260, d: 0.04, g: 0.2, at: i * 0.028, type: 'square', wet: 0.12 });
    this.n({ f: 2900, q: 8, d, g: 0.34, a: 0.01 });
  }
  bounce() {
    if (!this.ok) return;
    this.t({ f: 230, f2: 110, d: 0.13, g: 0.85 });
    this.n({ f: 900, q: 1.6, d: 0.04, g: 0.5 });
    this.t({ f: 620, f2: 500, d: 0.09, g: 0.1, at: 0.01 });
  }
  haha() {
    if (!this.ok) return;
    [0, 0.11, 0.22].forEach((at, i) => {
      this.t({ f: 420 - i * 40, f2: 330 - i * 36, d: 0.09, g: 0.26, at, type: 'sawtooth' });
      this.n({ f: 1100, q: 4, d: 0.07, g: 0.3, at });
    });
  }
  scratch() {
    if (!this.ok) return;
    for (let i = 0; i < 4; i++) this.n({ f: 3600 + i * 300, q: 2.4, d: 0.07, g: 0.42, at: i * 0.075, a: 0.01 });
  }
  brush() {
    if (!this.ok) return;
    this.n({ f: 700, f2: 2200, q: 0.7, d: 0.42, g: 0.8, a: 0.05 });
    this.n({ f: 260, f2: 120, q: 1, d: 0.4, g: 0.6 });
  }
  creak() {
    if (!this.ok) return;
    this.t({ f: 74, f2: 118, d: 0.9, g: 0.5, type: 'sawtooth', dirty: true, a: 0.1 });
    this.n({ f: 380, f2: 700, q: 7, d: 0.7, g: 0.5, a: 0.1 });
  }
  slip() {
    if (this.ok) this.t({ f: 1900, f2: 480, d: 0.28, g: 0.24, type: 'triangle' });
  }
  paper() {
    if (!this.ok) return;
    this.n({ f: 4200, q: 1, d: 0.07, g: 0.5 });
    this.n({ f: 2600, q: 1, d: 0.12, g: 0.4, at: 0.05 });
  }
  slap() {
    if (!this.ok) return;
    this.n({ f: 2300, q: 0.7, d: 0.05, g: 1.2, dirty: true });
    this.n({ f: 900, q: 1, d: 0.08, g: 0.7 });
    this.t({ f: 240, f2: 110, d: 0.08, g: 0.5 });
  }
  buzz() {
    if (!this.ok) return;
    for (const at of [0, 0.13]) this.t({ f: 150, d: 0.11, g: 0.34, at, type: 'square' });
  }
  bell() {
    if (!this.ok) return;
    for (let i = 0; i < 10; i++) this.t({ f: i % 2 ? 1900 : 1650, d: 0.1, g: 0.16, at: i * 0.045, type: 'triangle', wet: 0.3 });
  }
  phone() {
    if (!this.ok) return;
    for (let k = 0; k < 2; k++) for (let i = 0; i < 12; i++) this.t({ f: i % 2 ? 1320 : 1100, d: 0.05, g: 0.17, at: k * 0.7 + i * 0.036, type: 'square', wet: 0.2 });
  }
  /** Bước chân kaiju của mẹ. */
  stomp() {
    if (!this.ok) return;
    this.t({ f: 70, f2: 24, d: 0.9, g: 1.3, dirty: true });
    this.n({ f: 300, f2: 60, type: 'lowpass', d: 0.7, g: 1, wet: 0.9 });
    for (let i = 0; i < 6; i++) this.n({ f: 2400 + Math.random() * 1500, q: 7, d: 0.03, g: 0.24, at: 0.06 + Math.random() * 0.3 });
  }
  /** Dép tổ ong chạm đất: tiếng "chát" phóng đại bằng nổ. */
  slipper() {
    if (!this.ok) return;
    this.n({ f: 1800, q: 0.5, d: 0.07, g: 1.6, dirty: true });
    this.n({ f: 3600, type: 'highpass', d: 0.05, g: 1.2 });
    this.boom();
    this.t({ f: 60, f2: 22, d: 1.6, g: 1.3, at: 0.03, dirty: true });
  }
  sneeze() {
    if (!this.ok) return;
    this.n({ f: 700, f2: 1300, q: 2, d: 0.4, g: 0.3, a: 0.3 });
    this.n({ f: 2600, f2: 700, q: 0.7, d: 0.24, g: 1, at: 0.46, wet: 0.5 });
    this.t({ f: 300, f2: 120, d: 0.2, g: 0.5, at: 0.46, type: 'sawtooth' });
  }
  gong() {
    if (!this.ok) return;
    this.t({ f: 98, f2: 92, d: 1.6, g: 0.6, wet: 0.7 });
    this.t({ f: 236, d: 0.9, g: 0.22, wet: 0.7 });
    this.n({ f: 1400, q: 1, d: 0.3, g: 0.6, wet: 0.5 });
  }
  pick() {
    if (!this.ok) return;
    this.n({ f: 2600, q: 2, d: 0.03, g: 0.5 });
    this.t({ f: 523, d: 0.1, g: 0.2, type: 'square' });
    this.t({ f: 784, d: 0.2, g: 0.2, type: 'square', at: 0.06 });
  }

  /* ---------- nhạc nền ---------- */

  /** Trận đánh có nhạc; thầy quay lại thì nhạc bị cắt cụt, chỉ còn ve sầu và đồng hồ. */
  setMood(m: Mood) {
    if (this.hold) m = this.hold;
    if (!this.c) {
      this.want = m;
      return;
    }
    if (this.mood === m) return;
    const was = this.mood;
    this.mood = m;
    const t = this.c.currentTime;
    const on = m === 'fight' || m === 'boss' || m === 'title';
    this.mus.gain.cancelScheduledValues(t);
    this.mus.gain.setValueAtTime(this.mus.gain.value, t);
    this.mus.gain.linearRampToValueAtTime(on ? (m === 'title' ? 0.26 : 0.3) : 0, t + (on ? 0.05 : 0.012));
    this.amb.gain.setTargetAtTime(m === 'silent' ? 1 : 0, t, m === 'silent' ? 0.12 : 0.02);
    if (on && !(was === 'silent' && m === this.last)) this.step = 0;
    if (on) {
      this.next = t + 0.05;
      this.last = m;
    }
    if (m === 'silent') this.next = t;
  }
  private last: Mood = 'off';
  private want: Mood = 'off';
  /** Cắt nhạc tức thì, chừa chỗ cho sự im lặng đáng sợ. */
  duck() {
    this.setMood('silent');
  }

  private pump() {
    const c = this.c;
    if (!c || !this.live) return;
    const t = c.currentTime;
    if (this.mood === 'silent') {
      if (this.next < t + 0.1) {
        const at = Math.max(0, this.next - t);
        for (let i = 0; i < 6; i++) this.n({ f: 4300, q: 9, d: 0.05, g: 0.06, a: 0.02, at: at + i * 0.045, out: this.amb });
        this.next = Math.max(this.next, t) + 0.28;
      }
      return;
    }
    if (this.mood === 'off') return;
    if (this.next < t - 0.3) this.next = t + 0.02;
    const bpm = this.mood === 'title' ? 96 : this.mood === 'boss' ? 152 : 168;
    const S = 60 / bpm / 4;
    while (this.next < t + 0.12) {
      const at = Math.max(0, this.next - t);
      if (this.mood === 'title') this.titleBeat(this.step++, at, S);
      else this.rockBeat(this.step++, at, S, this.mood === 'boss');
      this.next += S;
    }
  }

  /** Mô-típ chuông trường (Mi Đô Rê Sol / Sol Rê Mi Đô) là giai điệu chính của cả trò chơi. */
  private static CHIME = [659.3, 523.3, 587.3, 392, 392, 587.3, 659.3, 523.3];

  private titleBeat(s: number, at: number, S: number) {
    const o = this.mus;
    const i = s % 16;
    const bar = Math.floor(s / 16) % 8;
    const R = [174.6, 196, 164.8, 220][bar % 4];
    if (i % 4 === 0) this.t({ f: R / 2, d: S * 3.4, g: 0.5, at, out: o, type: 'triangle' });
    if (i % 2 === 0) this.t({ f: R * [1, 1.5, 2, 2.5, 3, 2.5, 2, 1.5][i / 2], d: 0.3, g: 0.13, at, out: this.lead, type: 'triangle' });
    if (i % 8 === 0) {
      const f = Sound.CHIME[(bar * 2 + i / 8) % 8];
      this.t({ f, d: 1.3, g: 0.26, at, out: this.lead });
      this.t({ f: f * 2.01, d: 0.8, g: 0.09, at, out: this.lead });
    }
    if (bar >= 4) {
      if (i === 0 || i === 10) this.t({ f: 120, f2: 44, d: 0.18, g: 0.9, at, out: o });
      if (i === 4 || i === 12) this.n({ f: 1700, q: 0.7, d: 0.12, g: 0.4, at, out: o });
      this.n({ f: 8000, type: 'highpass', d: 0.02, g: i % 4 === 2 ? 0.16 : 0.07, at, out: o });
    }
  }

  private rockBeat(s: number, at: number, S: number, boss: boolean) {
    const o = this.mus;
    const i = s % 16;
    const bar = Math.floor(s / 16) % 16;
    const fill = bar % 8 === 7 && i >= 8;
    // tiến trình "vương đạo" của nhạc anime: IV V iii vi, trùm thì đổi sang thứ
    const R = (boss ? [73.4, 69.3, 77.8, 73.4] : [87.3, 98, 82.4, 110])[bar % 4];
    const kick = boss ? [0, 3, 6, 8, 11, 14] : [0, 4, 8, 12, ...(bar % 2 ? [10] : [6])];
    if (kick.includes(i) && !fill) {
      this.t({ f: 160, f2: 42, d: 0.15, g: 1.1, at, out: o });
      this.n({ f: 3200, d: 0.01, g: 0.36, at, out: o });
    }
    if ((i === 4 || i === 12) || (fill && i % 2 === 0)) {
      this.n({ f: 2000, q: 0.55, d: 0.15, g: 0.95, at, out: o });
      this.t({ f: 230, f2: 150, d: 0.08, g: 0.55, at, out: o });
    }
    if (fill) this.t({ f: 240 - (i - 8) * 18, f2: 80, d: 0.12, g: 0.6, at, out: o });
    this.n({ f: 8600, type: 'highpass', d: i % 4 === 2 ? 0.07 : 0.022, g: i % 2 ? 0.1 : 0.22, at, out: o });
    if (i === 0 && bar % 8 === 0) this.n({ f: 6000, type: 'highpass', d: 1.1, g: 0.5, at, out: o });
    if (i % 2 === 0) this.t({ f: R * (i % 8 === 6 ? 2 : 1), type: 'sawtooth', d: S * 1.7, g: 0.32, at, out: o });
    // hợp âm năm méo tiếng
    const acc = boss ? [0, 3, 6, 10, 12] : [0, 3, 6, 8, 11, 14];
    const long = bar % 4 === 3 && i === 8;
    if (acc.includes(i) || long) for (const m of [2, 3, 4]) this.t({ f: R * m * (m === 3 ? 1 : 1.002), type: 'sawtooth', d: long ? S * 7 : S * 1.9, g: 0.24, at, out: this.gtr });
    // giai điệu
    if (bar < 8) {
      if (i % 8 === 0) {
        const f = Sound.CHIME[(bar * 2 + i / 8) % 8] * (boss ? 0.945 : 1);
        for (const d of [0.997, 1.003]) this.t({ f: f * d, type: 'sawtooth', d: S * 7, g: 0.12, a: 0.01, at, out: this.lead });
        this.t({ f: f * 2, type: 'square', d: S * 3, g: 0.05, at, out: this.lead });
      }
    } else {
      const sc = boss ? [293.7, 311.1, 349.2, 440, 466.2, 587.3, 622.3] : [440, 523.3, 587.3, 659.3, 784, 880, 1046.5];
      const M = [[4, -1, 3, 2, -1, 3, -1, 4, 5, -1, 4, 3, -1, 2, -1, 3], [3, -1, 2, 1, -1, 2, -1, 3, 4, -1, -1, 3, 2, -1, 1, -1], [2, -1, 3, 4, -1, 3, -1, 2, 1, -1, 2, 3, -1, 4, -1, 5], [5, -1, -1, 6, 5, -1, 4, -1, 3, -1, 4, -1, 2, -1, 0, -1]];
      const m = M[bar % 4][i];
      if (m >= 0) {
        this.t({ f: sc[m], type: 'square', d: S * 1.7, g: 0.1, at, out: this.lead });
        this.t({ f: sc[m] * 1.004, type: 'sawtooth', d: S * 1.7, g: 0.1, at, out: this.lead });
      }
    }
  }

  dispose() {
    window.clearInterval(this.timer);
    void this.c?.close();
    this.c = null;
  }
}
