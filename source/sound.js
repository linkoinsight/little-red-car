// All sound is made here, nothing is recorded.
export class Sound {
  constructor() { this.off = false; this.beat = 0 }
  start() { if (this.c) { this.c.resume(); return } const C = window.AudioContext || window.webkitAudioContext; if (!C) return; const c = this.c = new C(); this.out = c.createGain(); this.out.gain.value = this.off ? 0 : .8; const k = c.createDynamicsCompressor(); this.out.connect(k); k.connect(c.destination);
    const n = c.createBuffer(1, c.sampleRate, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.noise = n;
    // the motor: two soft buzzes and a little rattle
    this.eg = c.createGain(); this.eg.gain.value = 0; const lp = this.lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 500; this.eg.connect(this.out); lp.connect(this.eg); this.o = [['sawtooth', 1], ['square', .5]].map(([t, m]) => { const o = c.createOscillator(); o.type = t; o.m = m; o.connect(lp); o.start(); return o });
    this.sk = c.createGain(); this.sk.gain.value = 0; const s = c.createBufferSource(); s.buffer = n; s.loop = true; const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1500; bp.Q.value = 1.4; s.connect(bp); bp.connect(this.sk); this.sk.connect(this.out); s.start(); this.mus = c.createGain(); this.mus.gain.value = .16; this.mus.connect(this.out); this.next = c.currentTime + .1; this.tk = 0 }
  mute() { this.off = !this.off; if (this.c) this.out.gain.setTargetAtTime(this.off ? 0 : .8, this.c.currentTime, .02); return this.off }
  hush(p) { if (this.c) p ? this.c.suspend() : this.c.resume() }
  tone(f, t, len, vol, type = 'triangle', to = this.out, slide = 0) { const c = this.c; if (!c) return; const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + len); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .006); g.gain.exponentialRampToValueAtTime(.0008, t + len); o.connect(g); g.connect(to); o.start(t); o.stop(t + len + .02) }
  hiss(t, len, vol, f, to) { const c = this.c; if (!c) return; const s = c.createBufferSource(); s.buffer = this.noise; const b = c.createBiquadFilter(); b.type = 'bandpass'; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(to, t + len); b.Q.value = .8; const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0008, t + len); s.connect(b); b.connect(g); g.connect(this.out); s.start(t, Math.random() * .5, len) }
  get t() { return this.c ? this.c.currentTime : 0 }
  beep(n) { this.tone(n ? 440 : 880, this.t, n ? .22 : .6, .3, 'square') }
  star(n) { const s = [0, 2, 4, 7, 9][n % 5] + 12 * (n % 10 > 4); const f = 784 * 2 ** (s / 12); this.tone(f, this.t, .16, .16); this.tone(f * 1.5, this.t + .05, .22, .13) }
  boost(p) { this.hiss(this.t, .5 + p * .5, .5, 500, 3800); this.tone(180, this.t, .5, .22, 'sawtooth', this.out, 720) }
  bump(v) { const a = Math.min(.5, .08 + v * .025); this.tone(130, this.t, .16, a, 'sine', this.out, 50); this.hiss(this.t, .08, a * .6, 900, 300) }
  lap() { [0, 4, 7].forEach((s, i) => this.tone(523 * 2 ** (s / 12), this.t + i * .09, .25, .2)) }
  fanfare(w) { (w ? [0, 4, 7, 12, 7, 12, 16] : [0, 4, 7, 4]).forEach((s, i) => { this.tone(523 * 2 ** (s / 12), this.t + i * .13, .4, .22); this.tone(262 * 2 ** (s / 12), this.t + i * .13, .4, .14, 'square') }) }
  run(m, st, dt) { const c = this.c; if (!c || c.state !== 'running') return; const t = c.currentTime, v = Math.abs(m.f || 0), on = st !== 'title'; const f = 48 + v * 4.3 + (m.boost > 0 ? 45 : 0) + (m.air ? 25 : 0); this.o.forEach(o => o.frequency.setTargetAtTime(f * o.m, t, .05)); this.lp.frequency.setTargetAtTime(260 + v * 26, t, .06); this.eg.gain.setTargetAtTime(on ? .05 + v * .0016 : 0, t, .08); this.sk.gain.setTargetAtTime(m.drift && !m.air ? .13 : 0, t, .04);
    if (m.drift) { this.tk += dt * (9 + m.spring * 22); if (this.tk > 1) { this.tk = 0; this.tone(1500 + m.spring * 1700, t, .03, .11, 'square') } }
    // a small tune on toy piano and bass
    const S = 60 / 132 / 2, B = [[0, 'M'], [9, 'm'], [5, 'M'], [7, 'M']], mel = [7, 0, 12, 7, 4, 7, 12, 16, 9, 4, 12, 9, 16, 12, 9, 4, 5, 9, 12, 17, 12, 9, 5, 9, 7, 11, 14, 19, 14, 11, 7, 2]; const N = q => 262 * 2 ** (q / 12);
    if (this.next < t - .3) this.next = t + .05; while (this.next < t + .15) { const b = this.beat++, bar = B[(b >> 3) % 4], q = b % 32, sw = b % 2 ? S * .12 : 0, p = this.next + sw; if (b % 4 === 0) this.tone(N(bar[0] - 24), p, .32, .9, 'triangle', this.mus); if (b % 4 === 2) for (const x of [0, bar[1] === 'm' ? 3 : 4, 7]) this.tone(N(bar[0] + x - (bar[0] > 4 ? 12 : 0)), p, .12, .28, 'triangle', this.mus); if ((b >> 5) % 4 !== 3 && [1, 1, 0, 1, 1, 0, 1, 1][b % 8]) { const o = N(mel[q] + 12); this.tone(o, p, .3, .42, 'sine', this.mus); this.tone(o * 3, p, .08, .1, 'sine', this.mus) } this.next += S } }
}
