// Ce qui bouge par-dessus la mine pendant un événement : pépites à ramasser et voleur à toucher. Gère le mouvement et le contact, pas les gains.
const Drops = (() => {
  const mine = document.getElementById('mine'), NUGGET = 48, THIEF = 92;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const rand = (a, b) => a + Math.random() * (b - a);
  let kind = null, wait = 0, nuggets = [], thief = null, finger = null, onNugget = () => {}, onThief = () => {};

  const add = (tag, cls, html) => { const el = document.createElement(tag); el.className = cls; el.innerHTML = html; tag === 'button' ? mine.append(el) : mine.firstElementChild.after(el); return el; }; // les pépites passent sous l'interface
  const move = (el, x, y, more = '') => { el.style.transform = `translate(${x}px,${y}px) ${more}`; };
  const clear = () => { nuggets.forEach(n => n.el.remove()); nuggets = []; thief?.el.remove(); thief = null; kind = null; };
  const label = (x, y, text) => {
    const el = add('div', 'gain', ''); el.textContent = text;
    el.style.left = `${Math.max(40, Math.min(mine.clientWidth - 40, x))}px`; el.style.top = `${y}px`; setTimeout(() => el.remove(), 800);
  };

  // Les pépites se ramassent au passage du doigt ou de la souris, même en creusant : elles ne captent aucun appui.
  const follow = e => { const b = mine.getBoundingClientRect(); finger = { x: e.clientX - b.left, y: e.clientY - b.top }; if (kind === 'pluie') sweep(); };
  const lift = e => { if (e.pointerType !== 'mouse') finger = null; };
  addEventListener('pointermove', follow); addEventListener('pointerdown', follow);
  addEventListener('pointerup', lift); addEventListener('pointercancel', lift);
  const sweep = () => {
    const m = View.mole(), p = View.point(m.y, m.x - .5); // la taupe ramasse aussi ce qui lui tombe dessus
    nuggets = nuggets.filter(n => {
      const x = n.x + NUGGET / 2, y = n.y + NUGGET / 2;
      if (!(finger && Math.hypot(finger.x - x, finger.y - y) < 46) && Math.hypot(p.x - x, p.y - y) > 40) return true;
      n.el.remove(); onNugget(x, y); return false;
    });
  };

  const zone = () => ({ w: mine.clientWidth - THIEF, top: mine.clientHeight * .3, low: mine.clientHeight * .66 - THIEF / 2 });
  const start = id => {
    clear(); kind = id; wait = 0;
    if (id !== 'voleur') return;
    const el = add('button', 'thief', '<svg aria-hidden="true"><use href="#i-voleur"/></svg>'), z = zone(), left = Math.random() < .5;
    el.setAttribute('aria-label', 'Toucher le voleur');
    thief = { el, x: calm.matches ? rand(0, z.w) : left ? 0 : z.w, y: rand(z.top, z.low), goal: rand(z.top, z.low), v: rand(130, 200) * (left ? 1 : -1), t: 0, hurt: 0 };
    let pressed = false; // un appui déclenche aussi « click », qui ne sert qu'au clavier
    const hit = () => {
      if (!thief) return;
      const o = thief, b = zone();
      o.hurt = 1; o.v = -Math.sign(o.v) * rand(150, 260); o.goal = rand(b.top, b.low);
      if (calm.matches) { o.x = rand(0, b.w); o.y = o.goal; }
      onThief(o.x + THIEF / 2, o.y);
    };
    el.addEventListener('pointerdown', e => { if (e.button) return; e.preventDefault(); pressed = true; hit(); });
    el.addEventListener('click', () => { if (!pressed) hit(); pressed = false; });
  };

  const step = dt => {
    if (kind === 'pluie') {
      if ((wait -= dt) <= 0) {
        wait += Core.mineEvent('pluie').gap * rand(.7, 1.3);
        nuggets.push({ el: add('div', 'nugget', '<svg aria-hidden="true"><use href="#i-pepite"/></svg>'), x: rand(8, mine.clientWidth - NUGGET - 8), y: -NUGGET, v: rand(130, 210), a: rand(0, 360), s: rand(-160, 160) });
      }
      for (const n of nuggets) { n.y += n.v * dt; if (!calm.matches) n.a += n.s * dt; move(n.el, n.x, n.y, `rotate(${n.a}deg)`); }
      nuggets = nuggets.filter(n => n.y < mine.clientHeight || n.el.remove());
      sweep();
    } else if (thief) {
      const o = thief, z = zone(); o.t += dt; o.hurt = Math.max(0, o.hurt - dt * 4);
      if (!calm.matches) {
        o.x += o.v * dt; if (o.x < 0 || o.x > z.w) { o.x = Math.max(0, Math.min(z.w, o.x)); o.v = o.x > 0 ? -Math.abs(o.v) : Math.abs(o.v); o.goal = rand(z.top, z.low); }
        o.y += (o.goal - o.y) * (1 - Math.exp(-dt * 3));
      }
      move(o.el, o.x, o.y - (calm.matches ? 0 : Math.abs(Math.sin(o.t * 9)) * 14), `scale(${(o.v < 0 ? -1 : 1) * (1 + o.hurt * .25)},${1 - o.hurt * .25})`);
    }
  };
  return { start, step, clear, label, onNugget: f => { onNugget = f; }, onThief: f => { onThief = f; }, get thief() { return thief; }, get nuggets() { return nuggets; } };
})();
