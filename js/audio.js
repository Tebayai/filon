// Petits sons synthétisés, sans fichier.
const Sound = (() => {
  let ctx, noise, on = true, last = 0;
  const unlock = () => {
    try {
      ctx ??= new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      if (!noise) { noise = ctx.createBuffer(1, 6000, ctx.sampleRate); noise.getChannelData(0).forEach((_, i, a) => a[i] = Math.random() * 2 - 1); }
    } catch { ctx = null; }
  };
  const env = (t, vol, len) => { const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + len); g.connect(ctx.destination); return g; };
  const tone = (f, f2, len, vol, type = 'square', at = 0) => {
    const t = ctx.currentTime + at, o = ctx.createOscillator();
    o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f2, t + len);
    o.connect(env(t, vol, len)); o.start(t); o.stop(t + len);
  };
  const puff = (freq, len, vol) => {
    const t = ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter();
    s.buffer = noise; s.loop = true; f.type = 'lowpass'; f.frequency.value = freq;
    s.connect(f); f.connect(env(t, vol, len)); s.start(t); s.stop(t + len);
  };
  const fx = {
    hit: () => puff(900 + Math.random() * 500, .06, .16),
    crit: () => { puff(2500, .09, .2); tone(330, 160, .09, .05); },
    rock: () => puff(500, .14, .28),
    // n : longueur de la chaîne, le son monte d'un demi-ton par minerai
    ore: (n = 0) => { const k = 2 ** (Math.min(12, n) / 12); puff(700, .1, .2); tone(660 * k, 880 * k, .1, .05, 'triangle'); tone(990 * k, 1320 * k, .14, .05, 'triangle', .06); },
    bolt: () => { puff(6000, .16, .22); tone(1400, 90, .16, .06, 'sawtooth'); },
    drop: () => tone(330, 165, .22, .05, 'triangle'),
    buy: () => tone(440, 740, .09, .05, 'triangle'),
    boom: () => { puff(260, .5, .7); tone(110, 35, .4, .16, 'sine'); },
    power: () => tone(300, 900, .22, .05, 'sawtooth'),
    turbo: () => { tone(330, 1320, .35, .05, 'triangle'); },
    ice: () => { puff(5000, .2, .16); [1760, 2093, 2637].forEach((f, i) => tone(f, f * .9, .14, .035, 'triangle', i * .05)); },
    discover: () => { puff(400, .5, .3); [392, 523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, f, .3, .06, 'triangle', .1 + i * .09)); },
    event: () => { [392, 523, 659].forEach((f, i) => tone(f, f, .12, .06, 'square', i * .1)); tone(784, 784, .35, .06, 'square', .3); },
    pop: () => { puff(420, .22, .4); tone(150, 50, .18, .09, 'sine'); },
    quake: () => { puff(160, .7, .7); tone(60, 34, .6, .14, 'sine'); },
    roar: () => { puff(700, .7, .5); tone(150, 48, .75, .16, 'sawtooth'); tone(210, 70, .6, .07, 'sawtooth', .08); },
    clang: () => { tone(1500, 1100, .08, .04); tone(2300, 1900, .1, .03, 'triangle'); },
    nugget: () => tone(880 + Math.random() * 120, 1500, .1, .05, 'triangle'),
    win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, f, .16, .06, 'triangle', i * .08)),
  };
  return {
    unlock, set: v => { on = v; },
    play: (n, arg) => {
      if (!on || !ctx || ctx.state !== 'running') return;
      if (n === 'hit' || n === 'clang') { if (ctx.currentTime - last < .07) return; last = ctx.currentTime; }
      fx[n](arg);
    },
  };
})();
