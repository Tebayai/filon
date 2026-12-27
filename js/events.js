// Bonus qui rebondissent sur tout l'écran. Gère leur apparition, leur mouvement et le clic, pas leur effet.
const Events = (() => {
  const E = CONFIG.events, SIZE = 84, GRAVITY = 1000;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const rand = (a, b) => a + Math.random() * (b - a);
  let now = null, lastId = null, caught = () => {};

  const remove = () => { now?.el.remove(); now = null; };
  const grab = () => {
    if (!now) return;
    const { ev, x, y } = now;
    remove();
    const ring = document.createElement('div'); ring.className = 'ring'; ring.style.left = `${x + SIZE / 2}px`; ring.style.top = `${y + SIZE / 2}px`;
    document.body.append(ring); setTimeout(() => ring.remove(), 500);
    caught(ev);
  };
  const spawn = id => {
    now?.el.remove();
    const pool = E.list.filter(x => x.id !== lastId), ev = E.list.find(x => x.id === id) || pool[Math.floor(Math.random() * pool.length)];
    lastId = ev.id;
    const el = document.createElement('button');
    el.className = 'jump'; el.setAttribute('aria-label', `Attraper : ${ev.name}`);
    el.innerHTML = `<span><svg aria-hidden="true"><use href="#i-ev-${ev.id}"/></svg></span>`;
    // pointerdown : une cible qui bouge serait souvent ratée avec un clic complet
    el.addEventListener('pointerdown', e => { if (!e.button) { e.preventDefault(); grab(); } });
    el.addEventListener('click', grab);
    document.body.append(el);
    now = { ev, el, x: rand(0, innerWidth - SIZE), y: -SIZE, vx: rand(90, 240) * (Math.random() < .5 ? -1 : 1), vy: 0, spin: 0, life: E.life, squash: 0 };
    if (calm.matches) now.y = rand(innerHeight * .25, innerHeight * .6);
    return ev;
  };

  // active : faux pendant le tutoriel ou quand une fenêtre est ouverte. Le bonus se fige alors sans perdre de temps.
  // s.bonusIn : attente avant le prochain, enregistrée avec la partie pour que recharger la page n'en donne pas un de plus.
  // hold : un événement de la mine est en cours, le prochain bonus attend sa fin.
  const step = (dt, active, s, hold) => {
    if (!active) return;
    if (!now) { if (hold) return; if ((s.bonusIn -= dt) <= 0) { s.bonusIn = rand(...E.every); spawn(); } return; }
    const o = now;
    if ((o.life -= dt) <= 0) { remove(); return; }
    const maxX = innerWidth - SIZE, floor = innerHeight - SIZE;
    if (!calm.matches) {
      o.vy += GRAVITY * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.spin += o.vx * dt * .35; o.squash = Math.max(0, o.squash - dt * 5);
      if (o.x < 0 || o.x > maxX) { o.vx = -Math.sign(o.vx) * rand(80, 300); }
      if (o.y > floor) { // chaque rebond choisit une hauteur et une direction au hasard
        o.vy = -Math.sqrt(2 * GRAVITY * floor * rand(.25, .85));
        o.vx = rand(70, 300) * (Math.random() < .5 ? -1 : 1); o.squash = 1;
      }
    }
    o.x = Math.max(0, Math.min(maxX, o.x)); o.y = Math.min(floor, o.y);
    o.el.style.transform = `translate(${o.x}px,${o.y}px) scale(${1 + o.squash * .18},${1 - o.squash * .2})`;
    o.el.firstChild.style.transform = `rotate(${Math.sin(o.spin / 40) * 22}deg)`;
    o.el.classList.toggle('late', o.life < 5);
  };
  return { step, spawn, clear: () => { if (now) remove(); }, onCatch: f => { caught = f; }, get now() { return now; } };
})();
