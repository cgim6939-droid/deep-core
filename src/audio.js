// WebAudio로 효과음을 합성한다 (음원 파일 없음)

export class Sound {
  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.35;
    this.master.connect(this.ctx.destination);
    const len = this.ctx.sampleRate * 0.5;
    this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }

  noise(freq, dur, vol, q = 1.5) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq;
    f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t, Math.random() * 0.3);
    src.stop(t + dur);
  }

  tone(freq, dur, vol, type = 'sine', delay = 0, slide = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  hit(hardness) { this.noise(1800 - hardness * 220 + Math.random() * 200, 0.08, 0.5, 2); }
  crumble(hardness) {
    this.noise(500 - hardness * 50, 0.25, 0.7, 0.8);
    this.tone(120 - hardness * 8, 0.15, 0.3, 'triangle', 0, 0.5);
  }
  pickup(value) {
    const base = 520 + Math.min(value, 300) * 2;
    this.tone(base, 0.12, 0.25, 'sine');
    this.tone(base * 1.5, 0.18, 0.2, 'sine', 0.07);
  }
  discover() {
    [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.3, 0.22, 'triangle', i * 0.09));
  }
  deny() { this.tone(160, 0.15, 0.25, 'square', 0, 0.8); }
  coin(n = 1) { for (let i = 0; i < Math.min(n, 6); i++) this.tone(1200 + i * 90, 0.08, 0.15, 'square', i * 0.05); }
  upgrade() {
    this.noise(3000, 0.15, 0.5, 3);
    [392, 523, 659, 784].forEach((f, i) => this.tone(f, 0.25, 0.22, 'sawtooth', 0.12 + i * 0.08));
  }
  place() { this.noise(900, 0.06, 0.4, 3); }
  hurt() { this.tone(220, 0.25, 0.35, 'sawtooth', 0, 0.5); }
  warn() { this.tone(880, 0.1, 0.15, 'square'); }

  // 희귀 광석 획득: 등급이 높을수록 화려한 팡파르
  rare(rarity) {
    const scales = [[523, 659], [523, 659, 784], [523, 659, 784, 1047], [392, 523, 659, 784, 1047], [523, 659, 784, 1047, 1319, 1568], [262, 392, 523, 659, 784, 1047, 1319, 1568, 2093]];
    const notes = scales[Math.min(rarity, scales.length - 1)];
    notes.forEach((f, i) => { this.tone(f, 0.35, 0.2, 'triangle', i * 0.07); this.tone(f * 2, 0.25, 0.06, 'sine', i * 0.07 + 0.02); });
    if (rarity >= 4) { this.noise(6000, 0.6, 0.25, 4); [1568, 2093, 2637].forEach((f, i) => this.tone(f, 0.5, 0.08, 'sine', 0.5 + i * 0.12)); }
    if (rarity >= 5) [131, 196, 262].forEach(f => this.tone(f, 1.2, 0.18, 'sawtooth', 0.05, 1.002));
  }
  // 희귀 광석이 근처에 있을 때 들리는 맑은 울림
  shimmer(rarity) { this.tone(1800 + rarity * 300 + Math.random() * 200, 0.6, 0.035, 'sine', 0, 1.01); }

  // ---- 낚시 ----
  cast() { this.noise(2200, 0.25, 0.35, 1.2); this.tone(900, 0.2, 0.06, 'sine', 0, 0.5); }
  plop(v = 0.5) { this.tone(420 + Math.random() * 60, 0.12, 0.25 * v, 'sine', 0, 0.45); this.noise(900, 0.15, 0.3 * v, 1.5); }
  bite() { this.plop(1); this.noise(700, 0.35, 0.6, 0.8); [880, 1175].forEach((f, i) => this.tone(f, 0.12, 0.2, 'square', 0.05 + i * 0.08)); }
  reelStart() { this.noise(3000, 0.2, 0.3, 3); }
  reelTick() { this.noise(4200, 0.03, 0.12, 6); }
  lose() { this.tone(330, 0.2, 0.2, 'triangle', 0, 0.7); this.tone(247, 0.35, 0.2, 'triangle', 0.15, 0.7); }
  catch(rarity) { this.noise(1200, 0.4, 0.5, 0.9); this.rare(Math.max(1, rarity)); }
}
