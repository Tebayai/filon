// Dessin de la mine. Ne modifie jamais l'état du jeu.
const View = (() => {
  const C = CONFIG, cv = document.getElementById('cv'), main = cv.getContext('2d');
  let g = main;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let W = 0, H = 0, S = 60, ox = 0, camY = null, shake = 0, swing = 0, clock = 0, flash = 0;
  const mole = { x: 2.5, y: -1, dir: 1, vy: 0, from: -1, col: 2 }; // col : colonne visée, atteinte même si le bloc casse d'un coup
  let bits = [], texts = [], bolts = [], drift = 26;

  const resize = () => {
    const b = cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1);
    W = b.width; H = b.height; cv.width = Math.round(W * d); cv.height = Math.round(H * d);
    g.setTransform(d, 0, 0, d, 0, 0);
    S = Math.min(W / C.cols, H / 5.4, 104); ox = (W - S * C.cols) / 2;
  };
  new ResizeObserver(resize).observe(cv); resize();

  const mix = (hex, to, k) => {
    const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), a = p(hex), b = p(to);
    return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * k)).join()})`;
  };
  const cache = {};
  const shades = l => cache[l.c] ??= { c: l.c, hi: mix(l.c, '#ffffff', .3), lo: mix(l.c, '#2e2240', .28), dot: mix(l.c, '#2e2240', .15), far: mix(l.c, l.bg, .38), farLo: mix(l.c, l.bg, .6), wall: mix(l.bg, '#2e2240', .4), bg: l.bg };
  const box = (x, y, w, h, r, f) => { g.fillStyle = f; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
  const poly = (pts, f) => { g.fillStyle = f; g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.fill(); };

  const oval = (cx, cy, rx, ry, f) => { g.fillStyle = f; g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, 7); g.fill(); };

  // Position : la dernière ligne creusée reste un peu au-dessus du milieu.
  // Plus bas sur téléphone, sous l'objectif, et sur la Lune, où il faut voir tous les blocs à portée de saut.
  // Pendant un combat, elle descend assez pour montrer tout le gardien au-dessus des boutons.
  const camGoal = s => {
    const phone = innerWidth <= 640, g = Core.guard(s);
    if (g && s.front === g.at - 2) return (g.at - 1) * S - Math.min(H * .62, Math.max(H - S * 2.2 - (phone ? 72 : 100), S * 1.3 + (phone ? 112 : 125)));
    const reach = Core.world(s).reach, low = H * (phone ? .58 : .5);
    return (s.front + 1) * S - (reach > 1 ? Math.max(low, Math.min(H - S * 1.6, (reach + 1) * S + (phone ? 112 : 118))) : low);
  };
  const cellAt = (px, py) => ({ c: Math.floor((px - ox) / S), r: Math.floor((py + camY) / S) });

  const GOLD = { c: '#FFC531', hi: '#FFF0B8', lo: '#B9720A', dot: '#E09A12', far: '#D9A02C', farLo: '#9C6A1A' };
  const block = (s, r, c, x) => {
    const gold = x.gold && x.t === 'roche', k = gold ? GOLD : shades(Core.layer(s, r)), px = ox + c * S, py = r * S - camY, open = Core.exposed(s, r, c), gate = Core.isGate(r), rad = S * .1;
    box(px + 1, py + 1, S - 2, S - 2, rad, open ? k.lo : k.farLo);
    box(px + 1, py + 1, S - 2, S * .88, rad, open ? k.c : k.far);
    if (open) box(px + S * .1, py + S * .07, S * .8, S * .055, 3, k.hi);
    g.fillStyle = open ? k.dot : k.farLo;
    for (let i = 0; i < 3; i++) {
      const a = Core.rnd(s.seed, r, c, 10 + i), b = Core.rnd(s.seed, r, c, 20 + i);
      g.beginPath(); g.ellipse(px + S * (.18 + a * .64), py + S * (.24 + b * .5), S * .05, S * .035, 0, 0, 7); g.fill();
    }
    if (gate && !Core.isHeart(s, r)) {
      g.strokeStyle = open ? '#2E2240' : k.bg; g.lineWidth = S * .06; g.strokeRect(px + S * .13, py + S * .14, S * .74, S * .64);
      for (const [a, b] of [[.13, .14], [.87, .14], [.13, .78], [.87, .78]]) { g.fillStyle = '#C9C6DA'; g.beginPath(); g.arc(px + S * a, py + S * b, S * .055, 0, 7); g.fill(); }
    }
    if (Core.lost(s, r)) g.globalAlpha = .3; // minerai manqué
    if (Core.isHeart(s, r)) heart(px + S / 2, py + S * .45, S * (.3 + (calm.matches ? 0 : Math.sin(clock * 5) * .025)), s.world);
    else if (x.t === 'fossile') bone(px + S / 2, py + S * .45, S);
    else if (x.t === 'coffre') chest(px + S / 2, py + S * .46, S);
    else if (Core.byId(C.specials, x.t)) special(x.t, px + S / 2, py + S * .45, S, x);
    else if (x.t !== 'roche') ore(Core.byId(C.ores, x.t), px, py, s.seed, r, c);
    g.globalAlpha = 1;
    const left = x.hp / Core.maxHp(s, r, x.t);
    if (x.ice) { box(px + 1, py + 1, S - 2, S - 4, rad, 'rgba(185,230,247,.5)'); poly([[px + S * .08, py + S * .5], [px + S * .5, py + S * .08], [px + S * .68, py + S * .08], [px + S * .08, py + S * .68]], 'rgba(255,255,255,.45)'); }
    if (left < .999) cracks(px, py, 1 - left, s.seed, r, c);
    const mark = s.ev?.id, beat = calm.matches ? .5 : (Math.sin(clock * 6 + r + c) + 1) / 2;
    if (gold) star(px + S * (.3 + ((r + c) % 3) * .2), py + S * .36, S * (.1 + beat * .1), '#fff');
    if (mark === 'minerais' && (x.t === 'coffre' || Core.byId(C.ores, x.t))) star(px + S * .8, py + S * .2, S * (.12 + beat * .07), '#fff');
    if (mark === 'boum' && open) { // mèche allumée : ce bloc va sauter
      box(px + 1, py + 1, S - 2, S - 4, rad, `rgba(242,84,91,${.18 + beat * .22})`);
      if (x.t === 'roche') { oval(px + S * .5, py + S * .53, S * .17, S * .17, '#2E2240'); oval(px + S * .44, py + S * .47, S * .045, S * .045, '#8E8AA6'); g.strokeStyle = '#2E2240'; g.lineWidth = S * .05; g.beginPath(); g.moveTo(px + S * .58, py + S * .38); g.lineTo(px + S * .67, py + S * .27); g.stroke(); star(px + S * .69, py + S * .24, S * (.07 + beat * .07), '#FFC531'); }
    }
    if (x.burn > 0) { box(px + 1, py + 1, S - 2, S - 4, rad, 'rgba(242,84,59,.25)'); for (let i = 0; i < 3; i++) flame(px + S * (.22 + i * .28), py + S * .9, S * (i === 1 ? .42 : .3), r * 7 + c * 3 + i); }
  };
  const ore = (o, px, py, seed, r, c) => {
    const hi = mix(o.c, '#ffffff', .5), lo = mix(o.c, '#2e2240', .4);
    [[.32, .32, .17], [.66, .42, .2], [.38, .66, .14]].forEach(([a, b, q], i) => {
      const x = px + S * (a + (Core.rnd(seed, r, c, 30 + i) - .5) * .08), y = py + S * b, z = S * q;
      poly([[x - z, y - z * .2], [x - z * .4, y - z], [x + z * .5, y - z * .9], [x + z, y], [x + z * .3, y + z], [x - z * .6, y + z * .8]], lo);
      poly([[x - z * .82, y - z * .2], [x - z * .35, y - z * .84], [x + z * .42, y - z * .75], [x + z * .55, y + z * .1], [x - z * .1, y + z * .5]], o.c);
      poly([[x - z * .82, y - z * .2], [x - z * .35, y - z * .84], [x + z * .1, y - z * .8], [x - z * .25, y - z * .15]], hi);
    });
  };
  // Surprises. (x, y) : centre du bloc, z : taille d'une case.
  const special = (id, x, y, z, cellData) => {
    const pulse = calm.matches ? .5 : (Math.sin(clock * 4) + 1) / 2;
    const dot = (a, b, q, f) => { g.fillStyle = f; g.beginPath(); g.arc(x + a * z, y + b * z, q * z, 0, 7); g.fill(); };
    const shape = (pts, f) => poly(pts.map(([a, b]) => [x + a * z, y + b * z]), f);
    if (id === 'geode') {
      dot(0, 0, .36, '#2E2240'); dot(0, 0, .32, '#8E8AA6'); dot(0, 0, .25, '#4A3370');
      shape([[-.2, .1], [-.12, -.12], [-.02, .14]], '#A483D1'); shape([[-.08, .17], [.03, -.2], [.13, .15]], '#D9C6F2'); shape([[.06, .15], [.17, -.06], [.21, .1]], '#A483D1');
      dot(.03, -.06, .025 + pulse * .03, '#fff');
    } else if (id === 'gaz') {
      dot(0, 0, .3 + pulse * .05, 'rgba(255,197,49,.35)');
      dot(-.12, .06, .19, '#2E2240'); dot(.13, .08, .17, '#2E2240'); dot(.02, -.1, .2, '#2E2240');
      dot(-.12, .06, .155, '#C6E04A'); dot(.13, .08, .135, '#C6E04A'); dot(.02, -.1, .165, '#C6E04A'); dot(0, .03, .13, '#C6E04A');
      dot(-.04, -.16, .045, '#F6FFC4'); dot(-.17, .01, .035, '#F6FFC4');
      shape([[.03, -.13], [-.07, .06], [0, .06], [-.03, .2], [.1, 0], [.03, 0]], '#2E2240');
    } else if (id === 'champi') {
      dot(0, -.06, .36, `rgba(255,240,184,${.2 + pulse * .25})`);
      box(x - z * .13, y - z * .04, z * .26, z * .36, z * .1, '#2E2240'); box(x - z * .095, y - z * .02, z * .19, z * .305, z * .08, '#FFF0B8');
      g.fillStyle = '#2E2240'; g.beginPath(); g.arc(x, y + z * .02, z * .34, Math.PI, 0); g.closePath(); g.fill();
      g.fillStyle = '#F2545B'; g.beginPath(); g.arc(x, y, z * .3, Math.PI, 0); g.closePath(); g.fill();
      dot(-.14, -.1, .06, '#fff'); dot(.04, -.19, .07, '#fff'); dot(.18, -.07, .045, '#fff');
    } else if (id === 'givre') {
      box(x - z * .42, y - z * .39, z * .84, z * .78, z * .08, '#2F6BE4'); box(x - z * .38, y - z * .35, z * .76, z * .68, z * .06, '#E4F8FF');
      shape([[-.38, -.02], [-.02, -.35], [.16, -.35], [-.38, .16]], '#fff'); shape([[.38, -.05], [.38, .12], [.17, .33], [0, .33]], '#B9E6F7');
      g.strokeStyle = '#2F6BE4'; g.lineWidth = z * .045; g.lineCap = 'round'; g.beginPath();
      for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3, p = Math.cos(a) * z * .2, q = Math.sin(a) * z * .2; g.moveTo(x - p, y - q); g.lineTo(x + p, y + q); }
      g.stroke();
    } else if (id === 'meteore') {
      shape([[-.38, -.36], [-.1, -.3], [.12, -.1], [-.2, .14]], '#FF9A2E'); shape([[-.3, -.38], [-.08, -.26], [.06, -.08], [-.14, .06]], '#FFE27A');
      dot(.05, .06, .29 + pulse * .015, '#2E2240'); dot(.05, .06, .25, '#7A4A5E'); dot(.09, .1, .19, '#5C3348');
      dot(-.05, -.02, .06, '#3A2036'); dot(.15, .02, .045, '#3A2036'); dot(.06, .19, .055, '#3A2036'); dot(-.08, -.09, .03, '#FFB45C');
    } else if (id === 'air') {
      dot(0, 0, .34 + pulse * .03, 'rgba(228,248,255,.45)'); dot(0, 0, .31, '#2F6BE4'); dot(0, 0, .27, '#9ADBEF'); dot(.04, .05, .2, '#BDEBF8');
      dot(-.11, -.12, .065, '#fff'); dot(-.02, -.18, .03, '#fff');
      g.strokeStyle = '#2F6BE4'; g.lineWidth = z * .05; g.lineCap = 'round'; g.beginPath();
      for (const [a, b] of [[-.03, .16], [.09, .2]]) { g.moveTo(x - z * .14, y + a * z); g.quadraticCurveTo(x, y + (a - .08) * z, x + z * (b - .03), y + a * z); } g.stroke();
    } else if (id === 'echo') {
      g.strokeStyle = `rgba(255,255,255,${.75 - pulse * .5})`; g.lineWidth = z * .035; for (const q of [.3, .39]) { g.beginPath(); g.arc(x, y, (q + pulse * .05) * z, 0, 7); g.stroke(); }
      shape([[0, -.36], [.18, -.08], [.11, .3], [-.11, .3], [-.18, -.08]], '#2E2240'); shape([[0, -.3], [.14, -.07], [.08, .26], [-.08, .26], [-.14, -.07]], '#4FE0C0');
      shape([[0, -.3], [0, .26], [-.08, .26], [-.14, -.07]], '#C9FFF0'); shape([[0, -.3], [.14, -.07], [0, -.02], [-.14, -.07]], '#fff');
    } else if (id === 'alien') {
      const h = (pulse - .5) * .04;
      g.strokeStyle = '#2E2240'; g.lineWidth = z * .05; g.lineCap = 'round'; g.beginPath(); for (const d of [-1, 1]) { g.moveTo(x + d * z * .1, y - z * .18); g.lineTo(x + d * z * .19, y - z * (.34 + h)); } g.stroke();
      dot(-.19, -.35 - h, .055, '#FFC531'); dot(.19, -.35 - h, .055, '#FFC531');
      oval(x, y + z * .05, z * .33, z * .29, '#2E2240'); oval(x, y + z * .05, z * .29, z * .25, '#8BE05A'); oval(x - z * .1, y - z * .08, z * .11, z * .06, '#D6FFB0');
      for (const d of [-1, 1]) { oval(x + d * z * .12, y + z * .04, z * .085, z * .11, '#2E2240'); dot(d * .12 + .025, 0, .032, '#fff'); }
      g.strokeStyle = '#2E2240'; g.lineWidth = z * .035; g.beginPath(); g.arc(x, y + z * .15, z * .06, .3, 2.8); g.stroke();
    } else {
      const k = (cellData?.h ?? C.heatSeconds) / C.heatSeconds;
      dot(0, 0, .37 + pulse * .04 * k, `rgba(255,197,49,${.45 * k})`);
      dot(0, 0, .33, '#2E2240'); dot(0, 0, .29, mix('#6F6C85', '#F2545B', k)); dot(0, .02, .22, mix('#8E8AA6', '#FF9A2E', k)); dot(0, .04, .13, mix('#A3A0B4', '#FFF0B8', k));
      if (cellData && cellData.h < C.heatSeconds) {
        const s = `x${Math.round(Core.heat(cellData))}`; g.font = `900 ${Math.round(z * .26)}px Rubik, sans-serif`; g.textAlign = 'center'; g.lineJoin = 'round';
        g.strokeStyle = '#2E2240'; g.lineWidth = z * .08; g.strokeText(s, x, y + z * .1); g.fillStyle = '#fff'; g.fillText(s, x, y + z * .1);
      }
    }
  };
  // Dessine une surprise dans un petit canvas de l'interface
  const portrait = (el, id) => { el.width = el.height = 192; g = el.getContext('2d'); special(id, 96, 100, 210); g = main; };
  const chest = (x, y, S) => {
    box(x - S * .32, y - S * .24, S * .64, S * .52, S * .07, '#2E2240');
    box(x - S * .28, y - S * .2, S * .56, S * .18, S * .05, '#F2545B');
    box(x - S * .28, y + S * .02, S * .56, S * .22, S * .03, '#D93E47');
    box(x - S * .08, y - S * .1, S * .16, S * .2, S * .03, '#FFC531');
  };
  const bone = (x, y, z) => { // os pris dans la roche
    g.save(); g.translate(x, y); g.scale(z, z); g.rotate(-.6);
    for (const [e, f] of [[.045, '#2E2240'], [0, '#FFF6DC']]) {
      box(-.24, -.065 - e, .48, .13 + e * 2, .02, f);
      for (const a of [-.25, .25]) for (const b of [-.085, .085]) { g.beginPath(); g.arc(a, b, .1 + e, 0, 7); g.fill(); }
    }
    g.restore();
  };
  const HEARTS = { terre: ['#F2545B', '#FF9AA0', '#FF7A80'], lune: ['#7A5BE8', '#C9FFF0', '#A98BFF'] };
  const heart = (x, y, z, id = 'terre') => { // le cœur d'un monde, en cristal
    const [base, light, mid] = HEARTS[id];
    const shape = (k, f) => { g.fillStyle = f; g.beginPath(); g.moveTo(x, y + z * k); g.bezierCurveTo(x - z * 1.5 * k, y, x - z * .9 * k, y - z * 1.15 * k, x, y - z * .4 * k); g.bezierCurveTo(x + z * .9 * k, y - z * 1.15 * k, x + z * 1.5 * k, y, x, y + z * k); g.fill(); };
    shape(1.18, '#2E2240'); shape(1, base);
    poly([[x - z * .62, y - z * .45], [x - z * .1, y - z * .3], [x - z * .35, y + z * .2], [x - z * .72, y - z * .08]], light); poly([[x + z * .1, y - z * .28], [x + z * .55, y - z * .5], [x + z * .4, y + z * .1], [x, y + z * .55]], mid);
  };
  const egg = (x, y, z, f) => {
    const shape = (k, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(x, y - z * k); g.bezierCurveTo(x + z * .62 * k, y - z * k, x + z * .95 * k, y + z * .85 * k, x, y + z * .85 * k); g.bezierCurveTo(x - z * .95 * k, y + z * .85 * k, x - z * .62 * k, y - z * k, x, y - z * k); g.fill(); };
    shape(1.14, '#2E2240'); shape(1, '#FFF6DC');
    for (const [a, b, q] of [[-.28, -.2, .17], [.2, -.45, .12], [.3, .15, .19], [-.15, .4, .15]]) { g.fillStyle = f; g.beginPath(); g.arc(x + a * z, y + b * z, q * z, 0, 7); g.fill(); }
  };
  // Familiers, centrés en (0, 0) sur environ 100 unités, tournés vers la droite. w : battement d'ailes, de -1 à 1 ; k : teinte de la rareté
  const eyes = (x, y, k = 1) => { for (const d of [0, 17 * k]) { oval(x + d, y, 6 * k, 8 * k, '#fff'); oval(x + d + 2 * k, y + k, 3.2 * k, 5 * k, '#2E2240'); } };
  const wing = (x, y, f, w, side) => { const u = y - 30 * w; poly([[x, y - 8], [x + side * 26, u - 24], [x + side * 48, u - 8], [x + side * 38, u + 4], [x + side * 30, u + 12], [x + side * 18, u + 8], [x, y + 12]], '#2E2240'); poly([[x, y - 4], [x + side * 25, u - 18], [x + side * 42, u - 7], [x + side * 30, u + 6], [x, y + 7]], f); };
  const PETS = {
    luciole: (w, k) => {
      g.globalAlpha = .35; oval(-8, 14, 40 + w * 3, 36 + w * 3, k.glow); g.globalAlpha = 1; oval(-10, 16, 26, 22, '#2E2240'); oval(-10, 16, 22, 18, k.glow); oval(-14, 12, 9, 7, '#FFF6DC');
      for (const d of [-1, 1]) { g.save(); g.translate(-4, -8); g.rotate(d * .35 - .5 + w * .25); oval(0, -22, 10, 22, '#2E2240'); oval(0, -22, 7, 19, '#E4F8FF'); g.restore(); }
      oval(16, 0, 21, 20, '#2E2240'); oval(16, 0, 17, 16, '#7A4A2E'); eyes(13, -2, .85);
      g.strokeStyle = '#2E2240'; g.lineWidth = 4; g.lineCap = 'round'; g.beginPath(); g.moveTo(14, -17); g.lineTo(9, -31); g.moveTo(22, -17); g.lineTo(29, -30); g.stroke();
    },
    chauve: (w, k) => {
      wing(-12, 0, k.main, w, -1); wing(12, 0, k.main, w, 1);
      poly([[-19, -10], [-20, -36], [0, -20]], '#2E2240'); poly([[19, -10], [20, -36], [0, -20]], '#2E2240'); poly([[-15, -13], [-16, -29], [-4, -18]], '#F0A1B4'); poly([[15, -13], [16, -29], [4, -18]], '#F0A1B4');
      oval(0, 2, 25, 24, '#2E2240'); oval(0, 2, 21, 20, k.dark); eyes(-6, -1); poly([[-3, 12], [3, 12], [0, 19]], '#fff'); poly([[6, 12], [12, 12], [9, 19]], '#fff');
    },
    golem: (w, k) => {
      for (const d of [-1, 1]) { box(d * 38 - 11, -4 + w * 5 * d, 22, 26, 8, '#2E2240'); box(d * 38 - 8, -1 + w * 5 * d, 16, 20, 6, k.dark); }
      box(-28, -30, 56, 54, 14, '#2E2240'); box(-24, -26, 48, 46, 11, k.main); box(-24, 6, 48, 14, 9, k.dark); poly([[-24, -14], [-18, -26], [8, -26], [-4, -17], [-12, -18]], '#7DB081');
      box(-10, 28 + w * 3, 20, 10, 5, '#2E2240');
      for (const x of [-9, 13]) { oval(x, -5, 7, 8, '#2E2240'); oval(x, -5, 4.500, 5.500, '#4FE0C0'); }
    },
    fantome: w => {
      const body = (k, f) => { g.fillStyle = f; g.beginPath(); g.moveTo(-26 * k, 30 * k); g.lineTo(-26 * k, -8 * k); g.arc(0, -8 * k, 26 * k, Math.PI, 0); g.lineTo(26 * k, 30 * k); for (let i = 0; i < 4; i++) g.quadraticCurveTo((19.5 - i * 13) * k, (i % 2 ? 16 : 42) * k + w * 3, (13 - i * 13) * k, 29 * k); g.closePath(); g.fill(); };
      body(1.15, '#2E2240'); body(1, '#E2EEFF'); eyes(-3, -8, 1.1); oval(8, 9, 5, 6, '#2E2240');
      g.fillStyle = '#FFC531'; g.beginPath(); g.arc(0, -20, 23, Math.PI, 0); g.fill(); box(-26, -23, 54, 6, 3, '#E09A12');
    },
    dragon: w => {
      g.lineCap = 'round'; for (const [f, z] of [['#2E2240', 17], ['#D93E47', 10]]) { g.strokeStyle = f; g.lineWidth = z; g.beginPath(); g.moveTo(-14, 18); g.quadraticCurveTo(-40, 26, -42, 4 + w * 4); g.stroke(); }
      wing(-10, -2, '#FF9A2E', w, -1);
      oval(-2, 12, 25, 22, '#2E2240'); oval(-2, 12, 21, 18, '#F2545B'); oval(5, 17, 12, 12, '#FFE27A');
      poly([[4, -28], [0, -46], [14, -32]], '#2E2240'); poly([[20, -30], [24, -46], [30, -28]], '#2E2240');
      oval(18, -12, 25, 21, '#2E2240'); oval(18, -12, 21, 17, '#F2545B'); oval(33, -6, 12, 9, '#FF8A7E'); oval(37, -9, 2, 2, '#2E2240'); eyes(12, -16, .9);
    },
    scarabee: w => {
      for (const d of [-1, 0, 1]) { g.strokeStyle = '#2E2240'; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(-8 + d * 14, 20); g.lineTo(-12 + d * 20, 36 + w * 2 * d); g.stroke(); }
      for (const d of [-1, 1]) { g.save(); g.translate(-2, -8); g.rotate(-.7 + d * .3 - w * .25); oval(-22, -8, 26, 10, '#2E2240'); oval(-22, -8, 23, 7, '#E4F8FF'); g.restore(); }
      oval(-8, 6, 34, 26, '#2E2240'); oval(-8, 6, 30, 22, '#FFC531'); oval(-14, -3, 15, 7, '#FFE27A'); g.strokeStyle = '#B97A0C'; g.lineWidth = 3; g.beginPath(); g.moveTo(-36, 4); g.quadraticCurveTo(-8, -4, 14, 10); g.stroke();
      poly([[34, -8], [42, -30], [26, -14]], '#2E2240'); oval(24, 2, 18, 17, '#2E2240'); oval(24, 2, 14, 13, '#E09A12'); eyes(20, 0, .8);
    },
  };
  const flap = () => calm.matches ? .3 : Math.sin(clock * 9);
  const star = (x, y, z, f) => poly(Array.from({ length: 10 }, (_, i) => { const a = i * Math.PI / 5 - Math.PI / 2, q = i % 2 ? z * .45 : z; return [x + Math.cos(a) * q, y + Math.sin(a) * q]; }), f);
  const TINT = {
    commun: { main: '#A79C94', dark: '#857A74', glow: '#FFE27A' }, rare: { main: '#45A878', dark: '#2F7F5A', glow: '#7BE3AE' },
    epique: { main: '#9A5BE0', dark: '#6A3BA8', glow: '#D3A2FF' }, legendaire: {},
  };
  const drawPet = (id, w) => { const p = Core.byId(C.pets.list, id); PETS[p.art](w, TINT[p.rarity]); };
  const petArt = (el, id) => { el.width = el.height = 160; g = el.getContext('2d'); g.translate(80, 84); g.scale(1.45, 1.45); drawPet(id, .5); g = main; };
  // Roue des œufs. turn : angle en radians, l'aiguille est en haut
  const wheel = (el, turn) => {
    if (el.width !== 440) el.width = el.height = 440;
    g = el.getContext('2d'); g.clearRect(0, 0, 440, 440); oval(220, 226, 204, 204, '#2E2240');
    let a = turn - Math.PI / 2;
    for (const [id, n] of C.pets.wheel) {
      const b = a + n / 100 * Math.PI * 2; g.fillStyle = Core.byId(C.pets.rarities, id).c; g.beginPath(); g.moveTo(220, 226); g.arc(220, 226, 192, a, b); g.closePath(); g.fill(); g.strokeStyle = '#2E2240'; g.lineWidth = 5; g.stroke();
      if (id === 'legendaire') { g.save(); g.translate(220 + Math.cos((a + b) / 2) * 168, 226 + Math.sin((a + b) / 2) * 168); star(0, 0, 13, '#fff'); g.restore(); }
      a = b;
    }
    oval(220, 226, 70, 70, '#2E2240'); oval(220, 226, 62, 62, '#FCF7EC'); egg(220, 230, 42, '#F27DB2');
    poly([[190, 4], [250, 4], [220, 62]], '#2E2240'); poly([[201, 11], [239, 11], [220, 48]], '#FFC531'); g = main;
  };
  const eggArt = (el, f) => { el.width = el.height = 160; g = el.getContext('2d'); egg(80, 86, 58, f); g = main; };
  // Les familiers équipés volent en file derrière la taupe, du côté où il y a la place
  const equipped = s => C.pets.roles.map(x => s.fam.on[x.id]).filter(Boolean);
  const SPOTS = [[.78, .4], [1.4, .08], [2, .42]], buddies = SPOTS.map(() => ({ x: 2, y: -2 }));
  const drawBuddy = (s, dt) => {
    const ids = equipped(s), room = SPOTS[Math.max(0, ids.length - 1)][0];
    let side = -mole.dir; if (mole.x + side * room < .3 || mole.x + side * room > C.cols - .3) side = -side;
    if (mole.x + side * room < .3 || mole.x + side * room > C.cols - .3) side = mole.x > C.cols / 2 ? -1 : 1;
    ids.forEach((id, i) => {
      const b = buddies[i], gx = mole.x + side * SPOTS[i][0], gy = mole.y + SPOTS[i][1], k = 1 - Math.exp(-dt * (6 - i));
      b.x += (gx - b.x) * k; b.y = Math.abs(gy - b.y) > 4 ? gy : b.y + (gy - b.y) * k;
      const u = S / 170; g.save(); g.translate(ox + b.x * S, b.y * S - camY + (calm.matches ? 0 : Math.sin(clock * 2.6 + i * 2) * S * .06)); g.scale(u * (mole.x < b.x ? -1 : 1), u); drawPet(id, flap()); g.restore();
    });
  };
  // Carte des mondes : un monde en coupe, une couronne par couche, et le record du joueur
  const planet = (el, w, best) => {
    el.width = el.height = 320; g = el.getContext('2d');
    const n = w.layers.length, R = 140, ring = 115 / n; oval(160, 160, R + 9, R + 9, '#2E2240'); oval(160, 160, R + 3, R + 3, w.id === 'lune' ? '#EFEAF5' : '#6FBF73');
    w.layers.forEach((l, i) => oval(160, 160, R - i * ring - 4, R - i * ring - 4, l.c));
    heart(160, 160, 17, w.id);
    const d = Math.min(1, best / w.heart.depth), y = 160 - (R + 3) + d * (R - 15);
    g.strokeStyle = '#2E2240'; g.lineWidth = 12; g.lineCap = 'round'; g.beginPath(); g.moveTo(160, 160 - R - 3); g.lineTo(160, y); g.stroke(); g.strokeStyle = '#FFC531'; g.lineWidth = 6; g.stroke();
    oval(160, y, 13, 13, '#2E2240'); oval(160, y, 9, 9, '#FFC531'); g = main;
  };
  const moon = el => { el.width = el.height = 320; g = el.getContext('2d'); moonDisc(); g = main; };
  const moonDisc = () => { // centre (160, 160), rayon 129
    oval(160, 160, 129, 129, '#2E2240'); oval(160, 160, 120, 120, '#C9C6DA');
    for (const [x, y, r] of [[115, 110, 30], [205, 150, 22], [140, 205, 26], [215, 215, 14], [190, 85, 13], [85, 170, 12]]) { oval(x, y, r, r, '#A3A0B4'); oval(x + r * .12, y + r * .15, r * .8, r * .78, '#B4B1C6'); }
  };
  const earthDisc = () => { // mêmes dimensions que moonDisc
    oval(160, 160, 129, 129, '#2E2240'); oval(160, 160, 120, 120, '#4C8DF0');
    g.save(); g.beginPath(); g.arc(160, 160, 120, 0, 7); g.clip();
    for (const [x, y, a, b] of [[105, 95, 62, 40], [130, 150, 34, 46], [230, 130, 44, 56], [215, 235, 60, 26], [95, 255, 46, 24]]) oval(x, y, a, b, '#6FBF73');
    for (const [x, y, a] of [[190, 80, 46], [90, 190, 50], [220, 190, 38]]) oval(x, y, a, 9, 'rgba(255,255,255,.85)');
    g.restore();
  };
  const disc = (id, x, y, r) => { g.save(); g.translate(x, y); g.scale(r / 129, r / 129); g.translate(-160, -160); (id === 'lune' ? moonDisc : earthDisc)(); g.restore(); };
  const stars = (w, h, n, t = 0) => { for (let i = 0; i < n; i++) { const a = Core.rnd(5, i, 1, 1), b = Core.rnd(5, i, 2, 1), z = 1 + Core.rnd(5, i, 3, 1) * 2; g.fillStyle = `rgba(255,255,255,${.45 + .4 * Math.abs(Math.sin(t * 1.5 + i))})`; g.fillRect(a * w, b * h, z, z); } };
  // Voyage entre deux mondes, redessiné à chaque image par l'interface. to : monde d'arrivée ; t : secondes écoulées
  const launch = (el, s, t, to) => {
    if (el.width !== 720) { el.width = 720; el.height = 440; }
    g = el.getContext('2d'); if (calm.matches) t = 3;
    const k = Math.min(1, t / 2.6), e = k * k * (3 - 2 * k), at = q => { const u = 1 - q; return [u * u * 95 + 2 * u * q * 330 + q * q * 505, u * u * 330 + 2 * u * q * 20 + q * q * 165]; };
    g.fillStyle = '#1B1636'; g.fillRect(0, 0, 720, 440); stars(720, 440, 70, calm.matches ? 0 : t);
    disc(to === 'lune' ? 'terre' : 'lune', 70, 400, 150 - e * 45); disc(to, 575, 235, 105 + e * 55);
    for (let i = 1; i < 14; i++) { const q = e - i * .035; if (q > 0 && k < 1) { const [x, y] = at(q); oval(x, y, 17 - i, 17 - i, i < 4 ? '#FFE27A' : i < 8 ? '#FF9A2E' : 'rgba(239,234,245,.5)'); } }
    const [x, y] = at(e), [x2, y2] = at(Math.min(1, e + .02)), [x1, y1] = at(Math.max(0, e - .02));
    g.save(); g.translate(x, y); g.rotate(Math.atan2(y2 - y1, x2 - x1) + Math.PI / 2); g.scale(1.5, 1.5);
    if (k < 1) flame(0, 46, -34, 1);
    poly([[-17, 6], [-34, 34], [-14, 28]], '#2E2240'); poly([[17, 6], [34, 34], [14, 28]], '#2E2240'); poly([[-17, 12], [-29, 30], [-14, 25]], '#D93E47'); poly([[17, 12], [29, 30], [14, 25]], '#D93E47');
    const hull = (q, f) => { g.fillStyle = f; g.beginPath(); g.moveTo(0, -48 * q); g.bezierCurveTo(30 * q, -20 * q, 26 * q, 14 * q, 17 * q, 32 * q); g.lineTo(-17 * q, 32 * q); g.bezierCurveTo(-26 * q, 14 * q, -30 * q, -20 * q, 0, -48 * q); g.fill(); };
    hull(1.1, '#2E2240'); hull(1, '#EFEAF5'); g.save(); g.beginPath(); g.rect(-40, -60, 80, 36); g.clip(); hull(1, '#F2545B'); g.restore();
    oval(0, -4, 15, 15, '#2E2240'); g.save(); g.beginPath(); g.arc(0, -4, 12, 0, 7); g.clip(); oval(0, -4, 12, 12, '#9ADBEF');
    const { skin } = Core.look(s); oval(0, 3, 9, 10, skin.fur); oval(4, 3, 4, 3, '#F0A1B4'); g.fillStyle = skin.helmet; g.beginPath(); g.arc(0, -3, 9, Math.PI, 0); g.fill(); oval(2, 0, 1.6, 2, '#fff'); g.restore();
    g.restore(); g = main;
  };
  // Scène de fin, redessinée à chaque image par l'interface. t : secondes écoulées
  const ending = (el, s, t) => {
    if (el.width !== 720) { el.width = 720; el.height = 440; }
    g = el.getContext('2d'); if (calm.matches) t = 2;
    const beat = 1 + Math.max(0, Math.sin(t * 5)) * .07, grow = Math.min(1, t * 1.4);
    const lune = s.world === 'lune'; g.fillStyle = lune ? '#33286A' : '#7D3553'; g.fillRect(0, 0, 720, 440); if (lune) stars(720, 440, 60, t);
    g.save(); g.translate(360, 185); g.rotate(t * .12); for (let i = 0; i < 12; i++) { g.rotate(Math.PI / 6); poly([[0, 0], [-52, -520], [52, -520]], 'rgba(255,197,49,.2)'); } g.restore();
    oval(360, 185, 165 * beat, 165 * beat, 'rgba(255,240,184,.25)'); heart(360, 178, 105 * beat * grow, s.world);
    g.fillStyle = lune ? '#C4C0D2' : '#F0A1B4'; g.beginPath(); g.ellipse(360, 470, 460, 110, 0, 0, 7); g.fill();
    g.save(); g.translate(190, 398 - Math.abs(Math.sin(t * 4)) * 22); g.scale(1.55, 1.55); figure({ ...Core.look(s), mega: Core.byId(C.megas, s.mega), air: lune }, -.5 + Math.sin(t * 8) * .25); g.restore();
    equipped(s).forEach((id, i) => { g.save(); g.translate(500 + i * 85, 330 - (i % 2) * 85 + Math.sin(t * 3 + i) * 12); g.scale(-1.1, 1.1); drawPet(id, Math.sin(t * 9 + i)); g.restore(); });
    for (let i = 0; i < 46; i++) { const a = Core.rnd(9, i, 1, 1), b = Core.rnd(9, i, 2, 1), y = ((b * 500 + t * (70 + a * 90)) % 500) - 30; g.save(); g.translate(a * 720 + Math.sin(t * 2 + i) * 14, y); g.rotate(t * 3 + i); box(-6, -4, 12, 8, 2, ['#FFC531', '#F27DB2', '#7DB6FF', '#4FE0C0', '#fff'][i % 5]); g.restore(); }
    g = main;
  };
  // Squelettes du musée, sur 200 x 140. Un morceau = une liste de formes :
  // l : trait [épaisseur, points], o : ovale [x, y, rx, ry], p : polygone, h : trou [x, y, r].
  const spiral = (a, b, w) => ['l', w, Array.from({ length: 15 }, (_, i) => { const t = a + (b - a) * i / 14, r = 54 * .885 ** t; return [102 + Math.cos(t) * r, 72 + Math.sin(t) * r * .95]; })];
  const ribs = (x0, x1, step, y, h) => Array.from({ length: Math.floor((x1 - x0) / step) + 1 }, (_, i) => ['l', 5, [[x0 + i * step, y], [x0 + i * step - 5, y + h(i)]]]);
  const SKELETONS = {
    trilobite: [
      [['p', [[52, 50], [58, 28], [78, 14], [100, 10], [122, 14], [142, 28], [148, 50], [126, 46], [100, 48], [74, 46]]], ['h', 80, 32, 5], ['h', 120, 32, 5]],
      [['l', 9, [[56, 64], [100, 58], [144, 64]]], ['l', 9, [[59, 77], [100, 71], [141, 77]]]],
      [['l', 9, [[63, 90], [100, 84], [137, 90]]], ['l', 9, [[69, 103], [100, 97], [131, 103]]]],
      [['p', [[76, 112], [100, 107], [124, 112], [116, 126], [100, 133], [84, 126]]]],
    ],
    ammonite: [[spiral(0, 3.6, 17)], [spiral(4, 7.4, 13)], [spiral(7.9, 11.6, 9)], [spiral(12.2, 19, 6)]],
    poisson: [
      [['p', [[14, 72], [36, 48], [62, 40], [66, 70], [62, 100], [36, 94]]], ['h', 40, 64, 6]],
      [['l', 7, [[74, 70], [112, 70]]], ...[80, 94, 108].flatMap((x, i) => [['l', 5, [[x, 66], [x + 8, 38 + i * 4]]], ['l', 5, [[x, 74], [x + 8, 102 - i * 4]]]])],
      [['l', 7, [[122, 70], [156, 70]]], ...[124, 137, 150].flatMap((x, i) => [['l', 5, [[x, 66], [x + 7, 50 + i * 4]]], ['l', 5, [[x, 74], [x + 7, 90 - i * 4]]]])],
      [['p', [[164, 70], [190, 40], [184, 70], [190, 100]]]],
    ],
    tortue: [
      [['l', 9, [[54, 70], [44, 70]]], ['o', 28, 70, 17, 14], ['h', 22, 64, 4]],
      [['o', 106, 70, 48, 38], ['h', 106, 70, 13], ['h', 78, 58, 7], ['h', 78, 82, 7], ['h', 134, 58, 7], ['h', 134, 82, 7], ['h', 106, 43, 6], ['h', 106, 97, 6]],
      [['l', 11, [[72, 36], [56, 18], [40, 18]]], ['l', 11, [[72, 104], [56, 122], [40, 122]]]],
      [['l', 11, [[142, 36], [158, 20], [172, 24]]], ['l', 11, [[142, 104], [158, 120], [172, 116]]], ['l', 6, [[161, 70], [186, 74]]]],
    ],
    raptor: [
      [['p', [[8, 30], [30, 16], [50, 18], [54, 32], [38, 38], [12, 38]]], ['h', 38, 25, 4], ['l', 5, [[16, 45], [40, 43]]], ['l', 7, [[56, 34], [66, 46], [76, 54]]]],
      [['l', 7, [[84, 57], [112, 60]]], ...ribs(86, 107, 7, 64, i => 24 - i * 3), ['l', 5, [[80, 66], [66, 80], [54, 74]]]],
      [['o', 122, 64, 10, 8], ['l', 8, [[122, 74], [108, 94], [126, 112], [118, 130], [104, 130]]], ['l', 6, [[128, 74], [140, 94], [150, 112], [144, 130], [132, 130]]]],
      [['l', 7, [[138, 60], [156, 52]]], ['l', 5, [[163, 49], [178, 43]]], ['l', 4, [[184, 40], [194, 35]]]],
    ],
    mammouth: [
      [['p', [[32, 40], [42, 18], [62, 14], [74, 32], [68, 58], [46, 62]]], ['h', 56, 36, 5], ['l', 7, [[42, 64], [28, 90], [10, 92], [6, 74]]]],
      [['l', 8, [[80, 32], [104, 24], [134, 32], [152, 44]]], ...ribs(92, 140, 12, 34, i => [44, 50, 48, 42, 32][i])],
      [['l', 10, [[82, 56], [78, 90], [80, 126]]], ['l', 10, [[98, 96], [98, 126]]]],
      [['l', 10, [[156, 56], [150, 90], [156, 126]]], ['l', 10, [[138, 88], [136, 126]]], ['l', 5, [[164, 50], [180, 62], [182, 82]]]],
    ],
  };
  // have[i] : morceau trouvé ; les autres restent en creux.
  const skeleton = (el, id, have) => {
    el.width = 400; el.height = 280; g = el.getContext('2d'); g.scale(2, 2); g.lineCap = g.lineJoin = 'round';
    SKELETONS[id].forEach((part, i) => {
      for (const [e, f] of have[i] ? [[5, '#2E2240'], [0, '#FFF6DC']] : [[0, 'rgb(46,34,64)']]) {
        g.globalAlpha = have[i] ? 1 : .2; g.fillStyle = g.strokeStyle = f;
        for (const [k, ...a] of part) {
          if (k === 'h') { if (!e && have[i]) { g.fillStyle = '#2E2240'; g.beginPath(); g.arc(a[0], a[1], a[2], 0, 7); g.fill(); g.fillStyle = f; } continue; }
          g.beginPath();
          if (k === 'o') { g.ellipse(...a, 0, 0, 7); g.fill(); g.lineWidth = e; if (e) g.stroke(); continue; }
          const pts = k === 'l' ? a[1] : a[0];
          pts.forEach(([x, y], j) => j ? g.lineTo(x, y) : g.moveTo(x, y));
          if (k === 'p') { g.closePath(); g.fill(); }
          g.lineWidth = (k === 'l' ? a[0] : 0) + e; if (g.lineWidth && (k === 'l' || e)) g.stroke();
        }
      }
    });
    g = main;
  };
  const fossilIcon = el => { el.width = el.height = 192; g = el.getContext('2d'); bone(96, 96, 190); g = main; };
  const cracks = (px, py, k, seed, r, c) => {
    const n = 2 + Math.floor(k * 5), cx = px + S / 2, cy = py + S * .45;
    g.strokeStyle = 'rgba(46,34,64,.75)'; g.lineWidth = Math.max(1.5, S * .035); g.lineCap = 'round'; g.beginPath();
    for (let i = 0; i < n; i++) {
      const a = i / n * 6.28 + Core.rnd(seed, r, c, 40), l = S * (.14 + .3 * k);
      g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a + .35) * l * .55, cy + Math.sin(a + .35) * l * .5); g.lineTo(cx + Math.cos(a) * l, cy + Math.sin(a) * l * .92);
    }
    g.stroke();
  };

  // --- Gardiens ---
  // Dessinés sur 600 x 215, une colonne tous les 100. La cible se pose sur le dos, vers y = 50, et le visage est dessous.
  // m : { sleep, k : respiration de -1 à 1, look : regard de -1 à 1 }
  const INK = '#2E2240';
  const line = (pts, w, f) => { g.strokeStyle = f; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); };
  const rim = (x, y, w, h, r, f, e = 7) => { box(x - e, y - e, w + e * 2, h + e * 2, r + e, INK); box(x, y, w, h, r, f); };
  const blob = (x, y, a, b, f, e = 7) => { oval(x, y, a + e, b + e, INK); oval(x, y, a, b, f); };
  const gaze = (x, y, z, m, brow = 1, side = 1) => { // un œil ; brow : sourcil fâché
    if (m.sleep) { g.strokeStyle = INK; g.lineWidth = z * .28; g.lineCap = 'round'; g.beginPath(); g.arc(x, y - z * .2, z * .75, .35, 2.8); g.stroke(); return; }
    blob(x, y, z, z * 1.1, '#fff', z * .2); oval(x + m.look * z * .4, y + z * .1, z * .45, z * .6, INK); oval(x + m.look * z * .4 + z * .15, y - z * .15, z * .15, z * .18, '#fff');
    if (brow) line([[x - side * z * 1.1, y - z * 1.45], [x + side * z * 1.05, y - z * .75]], z * .42, INK);
  };
  const jaw = (x, y, w, h, m, f = '#7A1F3A', teeth = 4) => {
    if (m.sleep) { g.strokeStyle = INK; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.arc(x, y - 4, w * .3, .5, 2.6); g.stroke(); return; }
    const o = h * (1 + m.k * .12); box(x - w / 2 - 6, y - 6, w + 12, o + 12, 18, INK); box(x - w / 2, y, w, o, 13, f);
    for (let i = 0; i < teeth; i++) { const a = x - w / 2 + (i + .5) * w / teeth, z = w / teeth * .34; poly([[a - z, y], [a + z, y], [a, y + o * .5]], '#fff'); }
  };
  const GUARDS = {
    ver: m => {
      for (const i of [0, 5, 1, 4, 2, 3]) { const x = 50 + i * 100, y = 62 + Math.sin(clock * (m.sleep ? 1 : 4) + i) * (calm.matches ? 0 : 5); blob(x, y, 66, 58, i % 2 ? '#F0A1B4' : '#E88AA2'); oval(x - 14, y - 38, 24, 7, '#FFD3DE'); }
      blob(300, 142, 118, 66, '#F0A1B4'); oval(300, 185, 74, 17, '#E88AA2'); oval(214, 158, 17, 11, '#E8708F'); oval(386, 158, 17, 11, '#E8708F');
      gaze(255, 122, 23, m, 1, 1); gaze(345, 122, 23, m, 1, -1); jaw(300, 156, 92, 32, m);
    },
    crabe: m => {
      for (const d of [-1, 1]) for (let i = 0; i < 3; i++) line([[300 + d * (120 + i * 45), 125], [300 + d * (165 + i * 48), 165], [300 + d * (160 + i * 52), 204]], 20, INK);
      for (const d of [-1, 1]) for (let i = 0; i < 3; i++) line([[300 + d * (120 + i * 45), 125], [300 + d * (165 + i * 48), 165], [300 + d * (160 + i * 52), 202]], 9, '#8E8AA6');
      blob(300, 140, 160, 58, '#C9A08A');
      rim(8, 8, 584, 108, 52, '#A3A0B4'); box(26, 16, 548, 16, 8, '#C9C6DA'); for (const [x, y, r] of [[30, 82, 9], [98, 96, 11], [205, 90, 8], [300, 98, 12], [402, 92, 9], [498, 98, 11], [566, 80, 9]]) oval(x, y, r, r * .7, '#7C7992');
      for (const d of [-1, 1]) { const x = 300 + d * 225, y = 158 + m.k * 7 * d; blob(x, y, 52, 40, '#E2683C'); poly([[x - d * 6, y - 6], [x - d * 64, y - 34], [x - d * 64, y + 26]], INK); oval(x + d * 14, y - 18, 18, 8, '#F59A6E'); }
      gaze(258, 146, 21, m, 1, 1); gaze(342, 146, 21, m, 1, -1); jaw(300, 172, 56, 18, m, '#7A1F3A', 3);
    },
    yeti: m => {
      const fur = (e, f) => poly([[4 - e, 30 - e], [40, 4 - e], [560, 4 - e], [596 + e, 30 - e], [598 + e, 180 + e], ...Array.from({ length: 13 }, (_, i) => [575 - i * 46, (i % 2 ? 178 : 208) + e]), [2 - e, 180 + e]], f);
      for (const d of [-1, 1]) { const x = 300 + d * 165; poly([[x - 24, 120], [x + 24, 120], [x + d * 40, 52]], INK); }
      fur(8, INK); fur(0, '#E4F2FF'); for (const [x, y] of [[40, 110], [120, 130], [480, 130], [555, 110], [70, 160], [530, 160]]) line([[x - 14, y], [x, y + 13], [x + 14, y]], 6, '#A9CDEB');
      blob(300, 148, 116, 54, '#5E9FD6'); oval(300, 118, 66, 9, '#8DC1EC'); for (const d of [-1, 1]) { poly([[300 + d * 84, 116], [300 + d * 172, 74], [300 + d * 118, 146]], INK); poly([[300 + d * 96, 118], [300 + d * 156, 86], [300 + d * 116, 134]], '#E0B070'); }
      gaze(258, 134, 21, m, 1, 1); gaze(342, 134, 21, m, 1, -1); jaw(300, 162, 100, 26, m, '#1F3F66', 5);
    },
    salamandre: m => {
      for (let i = 0; i < 6; i++) { const x = 100 + i * 80; poly([[x - 26, 14], [x + 26, 14], [x, -28 - m.k * 3]], INK); poly([[x - 14, 12], [x + 14, 12], [x, -14 - m.k * 3]], '#FF9A2E'); }
      rim(8, 6, 584, 122, 46, '#5A4358'); box(30, 14, 540, 14, 7, '#7C5F78');
      const glow = m.sleep ? '#B4522F' : '#FF9A2E'; for (const p of [[[20, 92], [60, 108], [92, 96], [130, 114]], [[205, 108], [240, 96]], [[360, 96], [398, 110]], [[470, 114], [508, 96], [540, 108], [580, 92]]]) line(p, 7, glow);
      for (const d of [-1, 1]) { const x = 300 + d * 222; blob(x, 172, 46, 30, '#5A4358'); for (let i = -1; i < 2; i++) blob(x + i * 27, 196, 9, 9, '#FFC531', 5); }
      rim(168, 92, 264, 108, 50, '#73566E'); box(190, 100, 220, 12, 6, '#94728E'); oval(282, 148, 6, 5, INK); oval(318, 148, 6, 5, INK);
      gaze(228, 128, 23, m, 1, 1); gaze(372, 128, 23, m, 1, -1); jaw(300, 162, 200, 26, m, '#FF7A2E', 8);
    },
    poulpe: m => {
      for (let i = 0; i < 8; i++) { const x = 45 + i * 73, w = m.k * 8 * (i % 2 ? 1 : -1), pts = [[x, 100], [x + w, 150], [x + (i < 4 ? -16 : 16) + w * 1.6, 198]]; line(pts, 44, INK); line(pts, 30, i % 2 ? '#8E5FD0' : '#A97BE6'); oval(pts[2][0], 196, 7, 6, '#E4CFFF'); }
      rim(10, 8, 580, 122, 58, '#A97BE6'); box(40, 16, 520, 15, 8, '#CBA8F7'); for (const [x, y, r] of [[36, 90, 9], [102, 106, 12], [500, 106, 12], [566, 88, 9]]) oval(x, y, r, r * .8, '#8E5FD0');
      blob(300, 142, 122, 56, '#A97BE6'); oval(300, 108, 80, 8, '#CBA8F7'); oval(212, 160, 16, 10, '#F27DB2'); oval(388, 160, 16, 10, '#F27DB2');
      gaze(250, 134, 27, m, 1, 1); gaze(350, 134, 27, m, 1, -1); jaw(300, 168, 46, 18, m, '#3D1C66', 2);
    },
    oursin: m => {
      for (let i = 0; i < 9; i++) { const x = 60 + i * 60, h = -30 - (i % 2) * 8 - m.k * 3; poly([[x - 24, 16], [x + 24, 16], [x, h]], INK); poly([[x - 13, 14], [x + 13, 14], [x, h + 15]], '#5CB7DE'); }
      for (const d of [-1, 1]) for (let i = 0; i < 3; i++) { const x = 300 + d * (150 + i * 58); poly([[x - 21, 146], [x + 21, 146], [x + d * 12, 212]], INK); poly([[x - 11, 144], [x + 11, 144], [x + d * 10, 194]], '#5CB7DE'); }
      rim(10, 12, 580, 144, 66, '#9ADBEF'); box(44, 20, 512, 15, 8, '#E4F8FF'); for (const [x, y] of [[46, 112], [118, 128], [482, 128], [554, 112]]) star(x, y, 13, '#fff');
      blob(300, 146, 124, 56, '#C6ECF8'); oval(218, 164, 15, 9, '#F9A8CC'); oval(382, 164, 15, 9, '#F9A8CC');
      gaze(254, 136, 24, m, 1, 1); gaze(346, 136, 24, m, 1, -1); jaw(300, 170, 60, 18, m, '#1F4F7A', 3);
    },
    reine: m => {
      for (const d of [-1, 1]) { line([[300 + d * 200, 120], [300 + d * 262, 158], [300 + d * 236, 196]], 36, INK); line([[300 + d * 200, 120], [300 + d * 262, 158], [300 + d * 236, 194]], 22, '#6FC044'); for (let i = -1; i < 2; i++) blob(300 + d * 236 + i * 17, 199, 7, 8, '#8BE05A', 5); }
      rim(8, 8, 584, 112, 54, '#8BE05A'); box(40, 16, 520, 15, 8, '#D6FFB0'); for (const [x, y, r] of [[34, 90, 9], [96, 102, 12], [504, 102, 12], [568, 88, 9]]) oval(x, y, r, r * .8, '#5DA83A');
      blob(300, 148, 140, 58, '#8BE05A');
      const crown = (e, f) => poly([[222 - e, 116 + e], [210 - e, 74 - e], [250, 94 - e], [300, 62 - e * 1.6], [350, 94 - e], [390 + e, 74 - e], [378 + e, 116 + e]], f); crown(7, INK); crown(0, '#FFC531'); for (const x of [250, 300, 350]) oval(x, 104, 6, 6, '#F2545B');
      gaze(226, 146, 21, m, 1, 1); gaze(300, 140, 25, m, 0); gaze(374, 146, 21, m, 1, -1); jaw(300, 174, 84, 20, m, '#1F4A2A', 4);
    },
  };
  const bullseye = (x, y, z, real) => {
    const k = real && !calm.matches ? 1 + Math.sin(clock * 9) * .09 : 1;
    if (real) oval(x, y, z * 1.32 * k, z * 1.32 * k, 'rgba(255,226,122,.55)');
    for (const [q, f] of real ? [[1.12, INK], [1, '#fff'], [.76, '#F2545B'], [.48, '#fff'], [.27, '#F2545B']] : [[1.12, INK], [1, '#B8B3C9'], [.76, '#6F6C85'], [.48, '#B8B3C9'], [.27, '#6F6C85']]) oval(x, y, z * q * k, z * q * k, f);
  };
  let ouch = 0; // éclat blanc quand la cible est touchée
  const guardian = (s, def, dt) => {
    const f = s.fight, y0 = (def.at - 1) * S - camY, near = s.front === def.at - 2; if (y0 > H + S) return;
    ouch = Math.max(0, ouch - dt * 6);
    box(ox, y0, S * C.cols, S * 2.25, S * .16, mix(Core.layer(s, def.at - 1).bg, '#1B1636', .55)); // sa tanière
    const jolt = f?.intro > 0 && !calm.matches ? (Math.random() - .5) * S * .1 : 0, u = S / 100;
    g.save(); g.translate(ox + jolt, y0 + ouch * S * .05); g.scale(u, u);
    const m = { sleep: !f, k: calm.matches ? 0 : Math.sin(clock * (f ? 5 : 1.6)), look: Math.max(-1, Math.min(1, (mole.x - 3) / 2.5)) };
    g.save(); g.translate(300, 215); g.scale(.985 + m.k * .004, .97 + m.k * .02); g.translate(-300, -215); GUARDS[def.id](m); g.restore();
    if (f && !(f.intro > 0)) {
      if (f.shut > 0) for (let c = 0; c < C.cols; c++) { rim(c * 100 + 8, 8, 84, 92, 14, '#8E8AA6', 6); box(c * 100 + 14, 13, 72, 16, 7, '#C9C6DA'); for (const [a, b] of [[24, 42], [76, 42], [24, 84], [76, 84]]) oval(c * 100 + a, b, 6, 6, INK); }
      else { for (const c of f.fakes) bullseye(c * 100 + 50, 52, 33, false); bullseye(f.weak * 100 + 50, 52, 33 + ouch * 6, true); }
    }
    if (!f && near) {
      for (let i = 0; i < 3; i++) { const k = calm.matches ? i / 3 : (clock * .5 + i / 3) % 1; g.globalAlpha = 1 - k; g.font = `900 ${26 + k * 26}px Rubik, sans-serif`; g.textAlign = 'center'; g.strokeStyle = INK; g.lineWidth = 9; g.lineJoin = 'round'; const x = 440 + k * 60, y = 100 - k * 95; g.strokeText('Z', x, y); g.fillStyle = '#fff'; g.fillText('Z', x, y); }
      g.globalAlpha = 1;
    }
    g.restore();
    if (!f && near) {
      const t = 'Tape pour le réveiller', z = Math.max(14, S * .2); g.font = `900 ${z}px Rubik, sans-serif`; g.textAlign = 'center'; const w = g.measureText(t).width + 24;
      box(ox + S * 3 - w / 2, y0 + S * .3, w, z * 1.8, z * .6, '#fff'); g.fillStyle = INK; g.fillText(t, ox + S * 3, y0 + S * .3 + z * 1.24);
    }
    if (f?.rock) { // projectile annoncé sur une colonne
      const { c } = f.rock, k = 1 - f.rock.in / C.guards.warn, x = ox + (c + .5) * S, on = calm.matches || Math.sin(clock * 22) > -.3;
      box(ox + c * S + 3, y0 - S * 1.6, S - 6, S * 1.6, S * .1, `rgba(242,84,91,${on ? .5 : .25})`);
      g.font = `900 ${S * .55}px Rubik, sans-serif`; g.textAlign = 'center'; g.lineJoin = 'round'; g.strokeStyle = INK; g.lineWidth = S * .1; g.strokeText('!', x, y0 - S * 1.05); g.fillStyle = '#fff'; g.fillText('!', x, y0 - S * 1.05);
      const [a, b] = { yeti: ['#fff', '#C6E4F7'], salamandre: ['#FFC531', '#F2545B'], oursin: ['#E4F8FF', '#5CB7DE'] }[def.id] || ['#D6FFB0', '#8BE05A'];
      const far = 1 - k * k, y = y0 - S * .4 - far * S * 4; oval(x, y, S * .32, S * .32, INK); oval(x, y, S * .27, S * .27, b); oval(x - S * .06, y - S * .07, S * .14, S * .13, a);
    }
  };
  const dizzy = () => { for (let i = 0; i < 3; i++) { const a = clock * 6 + i * 2.1; star(ox + mole.x * S + Math.cos(a) * S * .36, mole.y * S - camY + S * .08 + Math.sin(a) * S * .1, S * .12, '#FFC531'); } };
  const guardArt = (el, id, sleep) => { el.width = 320; el.height = 160; g = el.getContext('2d'); g.translate(10, 32); g.scale(.5, .5); GUARDS[id]({ sleep: !!sleep, k: 0, look: 0 }); g = main; };

  const surface = s => { // ciel, collines et cabane au-dessus de la ligne 0
    const y0 = -camY; if (y0 < 0) return;
    if (s.world === 'lune') return moonscape(y0);
    g.fillStyle = '#9ADBEF'; g.fillRect(0, 0, W, y0);
    g.fillStyle = '#FFF0B8'; g.beginPath(); g.arc(W * .8, y0 - S * 1.7, S * .42, 0, 7); g.fill();
    for (const [a, b, col] of [[.15, 1.35, '#7CC4CF'], [.62, 1.6, '#7CC4CF'], [.38, .8, '#5DAE8B'], [.95, 1, '#5DAE8B']]) {
      g.fillStyle = col; g.beginPath(); g.ellipse(W * a, y0, W * .34, S * b, 0, Math.PI, 0); g.fill();
    }
    const x = ox + S * .15;
    box(x, y0 - S * .8, S * 1.1, S * .8, 3, '#A9683B'); box(x + S * .4, y0 - S * .52, S * .32, S * .52, 3, '#2E2240');
    poly([[x - S * .15, y0 - S * .76], [x + S * .55, y0 - S * 1.3], [x + S * 1.25, y0 - S * .76]], '#F2545B');
    g.fillStyle = '#6FBF73'; g.fillRect(0, y0 - S * .08, W, S * .1);
  };

  const moonscape = y0 => { // ciel noir, clair de Terre et module posé sur la Lune
    g.save(); g.beginPath(); g.rect(-9, -9, W + 18, y0 + 10); g.clip();
    g.fillStyle = '#1B1636'; g.fillRect(-9, -9, W + 18, y0 + 10); stars(W, y0, 60, calm.matches ? 0 : clock);
    disc('terre', W * .8, y0 - S * 1.75, S * .55);
    for (const [a, b, col] of [[.12, .9, '#6E6A8C'], [.62, 1.05, '#6E6A8C'], [.36, .5, '#908CAB'], [.93, .62, '#908CAB']]) { g.fillStyle = col; g.beginPath(); g.ellipse(W * a, y0, W * .34, S * b, 0, Math.PI, 0); g.fill(); }
    const x = ox + S * .7;
    g.strokeStyle = '#2E2240'; g.lineWidth = S * .07; g.lineCap = 'round'; g.beginPath(); for (const d of [-1, 1]) { g.moveTo(x + d * S * .25, y0 - S * .4); g.lineTo(x + d * S * .52, y0 - S * .05); g.moveTo(x + d * S * .4, y0 - S * .04); g.lineTo(x + d * S * .62, y0 - S * .04); } g.stroke();
    box(x - S * .42, y0 - S * .62, S * .84, S * .36, S * .06, '#E09A12'); box(x - S * .42, y0 - S * .62, S * .84, S * .22, S * .06, '#FFC531');
    box(x - S * .3, y0 - S * 1.12, S * .6, S * .52, S * .18, '#EFEAF5'); oval(x + S * .04, y0 - S * .86, S * .15, S * .15, '#2E2240'); oval(x + S * .04, y0 - S * .86, S * .1, S * .1, '#9ADBEF');
    g.fillStyle = '#EFEAF5'; g.fillRect(-9, y0 - S * .06, W + 18, S * .1); g.restore();
  };

  // Effets des méga pioches. Une flamme de hauteur h, posée en (x, y)
  const flame = (x, y, h, n) => {
    const w = Math.sin(clock * 13 + n * 2.1), H = h * (1 + w * .18);
    for (const [k, f] of [[1, '#F2545B'], [.72, '#FF9A2E'], [.42, '#FFE27A']]) {
      g.fillStyle = f; g.beginPath(); g.moveTo(x + w * h * .14, y - H * k);
      g.quadraticCurveTo(x + h * .42 * k, y - H * k * .35, x + h * .26 * k, y); g.quadraticCurveTo(x, y + h * .16 * k, x - h * .26 * k, y); g.quadraticCurveTo(x - h * .42 * k, y - H * k * .35, x + w * h * .14, y - H * k); g.fill();
    }
  };
  const zigzag = (x0, y0, x1, y1, spread, w, seed) => {
    const pts = Array.from({ length: 6 }, (_, i) => { const k = i / 5, j = i % 5 ? (Core.rnd(seed, i, 3, 1) - .5) * spread : 0; return [x0 + (x1 - x0) * k + j, y0 + (y1 - y0) * k + j * .7]; });
    g.lineJoin = g.lineCap = 'round';
    for (const [f, e] of [['#2E2240', w * 1.1], ['#FFC531', 0], ['#FFF6DC', -w * .6]]) { g.strokeStyle = f; g.lineWidth = w + e; g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); }
  };
  const HEAD = [[-18, -37], [-5, -44], [8, -45], [20, -40], [28, -33]];
  const pickFx = fx => {
    if (fx.includes('glace')) {
      g.lineCap = 'round'; g.strokeStyle = '#E4F8FF'; g.lineWidth = 4; g.beginPath(); g.moveTo(-20, -36); g.quadraticCurveTo(2, -56, 28, -34); g.stroke();
      for (const [i, h] of [[0, 13], [1, 9], [3, 10], [4, 15]]) { const [x, y] = HEAD[i]; poly([[x - 5, y], [x + 5, y], [x, y + h + 3]], '#2F6BE4'); poly([[x - 3, y], [x + 3, y], [x, y + h - 1]], '#B9E6F7'); }
    }
    if (fx.includes('feu')) HEAD.forEach(([x, y], i) => flame(x, y + 2, 15 + (i % 2) * 6, i));
    if (fx.includes('foudre')) { const t = Math.floor(clock * 11); zigzag(-24, -28, 6, -58, 14, 2.6, t); zigzag(8, -58, 33, -24, 14, 2.6, t + 50); }
  };
  const drawPick = (k, fx) => {
    box(-3, -44, 7, 56, 3, k.handle);
    g.lineCap = 'round'; g.strokeStyle = mix(k.head, '#2e2240', .3); g.lineWidth = 9; g.beginPath(); g.moveTo(-20, -34); g.quadraticCurveTo(2, -54, 28, -32); g.stroke();
    g.strokeStyle = k.head; g.lineWidth = 6; g.beginPath(); g.moveTo(-20, -35); g.quadraticCurveTo(2, -55, 28, -33); g.stroke();
    if (fx) pickFx(fx);
  };
  // Taupe dessinée pieds en (0, 0), sur 100 unités de haut.
  const figure = ({ skin: k, pick, mega, air }, angle) => { // air : casque bulle, pour la Lune
    oval(0, -3, 30, 5, 'rgba(46,34,64,.3)');
    oval(-13, -6, 11, 6, '#F0A1B4'); oval(13, -6, 11, 6, '#F0A1B4');
    box(-29, -68, 58, 64, 28, k.fur); oval(5, -25, 19, 19, k.belly);
    oval(24, -40, 14, 10, '#F0A1B4'); oval(35, -43, 6, 5, '#F2545B');       // museau
    oval(9, -52, 6, 7, '#fff'); oval(11, -51, 3, 4, '#2E2240');
    g.fillStyle = k.helmet; g.beginPath(); g.arc(1, -60, 28, Math.PI, 0); g.fill(); // casque
    box(-31, -63, 68, 7, 3.5, k.brim); oval(17, -74, 8, 8, '#fff');
    if (air || k.gift) {
      oval(8, -57, 44, 40, 'rgba(154,219,239,.28)'); g.strokeStyle = '#E4F8FF'; g.lineWidth = 3.5; g.beginPath(); g.ellipse(8, -57, 44, 40, 0, 0, 7); g.stroke();
      g.lineCap = 'round'; g.lineWidth = 5; g.beginPath(); g.ellipse(8, -57, 34, 31, 0, 3.6, 4.4); g.stroke(); box(-18, -23, 52, 7, 3.5, '#C9C6DA');
    }
    g.translate(12, -26); g.rotate(angle); g.save(); if (mega) g.scale(1.2 + mega.w * mega.h * .05, 1.2 + mega.w * mega.h * .05); drawPick(pick, mega?.fx); g.restore(); oval(1, 2, 9, 8, '#F0A1B4'); // bras et pioche
  };
  const drawMole = (s, busy, up) => {
    const u = S / 100, a = busy ? Math.sin(swing) : -.3;
    g.save(); g.translate(ox + mole.x * S, (mole.y + 1) * S - camY); g.scale(u * mole.dir, u);
    figure({ ...Core.look(s), mega: Core.byId(C.megas, s.mega), air: s.world === 'lune' }, up ? a * .45 - .3 : a * .9 + .25);
    g.restore();
  };
  // Chaîne de minerais au-dessus de la taupe : multiplicateur, puis un point par roche encore permise
  const drawChain = s => {
    if (!s.chain) return;
    const slack = Core.slack(s);
    const m = Core.chainMult(s.chain), goal = C.chain.steps[0][0], label = m > 1 ? `x${String(m).replace('.', ',')}` : `${s.chain} / ${goal}`;
    const h = m > 1 ? 32 : 26; g.font = `900 ${h * .62}px Rubik, sans-serif`;
    const w = g.measureText(label).width + 20 + slack * 13, x = Math.max(6, Math.min(W - w - 6, ox + mole.x * S - w / 2)), y = mole.y * S - camY - h - S * .1;
    box(x - 2, y - 2, w + 4, h + 4, h / 2 + 2, '#2E2240'); box(x, y, w, h, h / 2, m >= 3 ? '#F2545B' : m > 1 ? '#8B3FC7' : '#5B4680');
    g.fillStyle = '#fff'; g.textAlign = 'left'; g.fillText(label, x + 10, y + h * .72);
    for (let i = 0; i < slack; i++) { g.fillStyle = i < slack - s.slip ? '#FFC531' : 'rgba(46,34,64,.6)'; g.beginPath(); g.arc(x + w - 13 - (slack - 1 - i) * 13, y + h / 2, 4.5, 0, 7); g.fill(); }
  };
  // Aperçus de la boutique : la taupe entière, ou la pioche seule
  const preview = (el, look, onlyPick) => {
    el.width = el.height = 160; g = el.getContext('2d');
    if (onlyPick) { const z = look.mega ? 1.9 : 2; g.translate(look.mega ? 58 : 72, look.mega ? 128 : 118); g.scale(z, z); g.rotate(.45); drawPick(look.pick, look.mega?.fx); }
    else { g.translate(76, 148); g.scale(1.42, 1.42); figure(look, .75); }
    g = main;
  };

  // Case où la taupe pose les pieds : à côté de la cible au même niveau, sinon dessus. Sans cible, au fond du trou.
  const footing = (s, t) => {
    const col = mole.col;
    if (t && Core.overhead(s, t.r)) return { r: t.r + 1, c: t.c }; // sur la Lune, la taupe saute jusqu'au bloc
    if (t) {
      const spot = [[0, -1], [0, 1], [-1, 0]].map(([y, x]) => ({ r: t.r + y, c: t.c + x })).filter(q => Core.isEmpty(s, q.r, q.c))
        .sort((a, b) => (b.r - a.r) || Math.abs(a.c - col) - Math.abs(b.c - col))[0];
      if (spot) return spot;
    }
    let best = col;
    if (s.front >= 0) {
      const free = [...Array(C.cols).keys()].filter(c => Core.isEmpty(s, s.front, c));
      best = free.sort((a, b) => Math.abs(a - col) - Math.abs(b - col))[0] ?? col;
    }
    return { r: s.front, c: best };
  };
  const place = (s, t, dt) => {
    const f = footing(s, t), gx = f.c + .5; mole.col = f.c;
    if (t && t.c !== f.c) mole.dir = Math.sign(t.c - f.c);
    mole.x += (gx - mole.x) * (1 - Math.exp(-dt * 16));
    if (f.r < mole.y) { mole.y += (f.r - mole.y) * (1 - Math.exp(-dt * 16)); mole.vy = 0; mole.from = mole.y; return; }
    if (f.r === mole.y || Math.abs(gx - mole.x) > .35) return;
    if (!mole.vy) mole.from = mole.y;
    mole.vy += Core.world(s).fall * dt; mole.y += mole.vy * dt;           // chute
    if (mole.y >= f.r) {
      mole.y = f.r; mole.vy = 0;
      if (f.r - mole.from > 1.2) { shake = Math.max(shake, 5); burst(f.r + .5, f.c, '#EFEAF5', 8, .6); }
    }
  };

  const draw = (s, dt, { target, busy, pace = 1, hint, focus }) => {
    clock += dt; drift = Core.world(s).drift;
    if (busy) swing += dt * Math.min(12, Core.hitRate(s) * pace) * 6.28;
    const goal = camGoal(s);
    camY = camY === null || calm.matches ? goal : camY + (goal - camY) * (1 - Math.exp(-dt * 7));
    place(s, target, dt);
    shake = Math.max(0, shake - dt * 30);
    g.save();
    if (shake && !calm.matches) g.translate((Math.random() - .5) * shake, (Math.random() - .5) * shake);
    const r0 = Math.floor(camY / S), r1 = Math.ceil((camY + H) / S);
    for (let r = Math.max(0, r0); r <= r1; r++) {
      const k = shades(Core.layer(s, r)), y = r * S - camY;
      g.fillStyle = k.wall; g.fillRect(-9, y, W + 18, S + 1);
      g.fillStyle = k.bg; g.fillRect(ox, y, S * C.cols, S + 1);
      if (ox > 12) for (const side of [0, 1]) for (let i = 0; i < ox / S; i++) { // parois
        const v = Core.rnd(7, r, i + side * 50, 1), w = S * (.3 + v * .5);
        box(side ? ox + S * C.cols + i * S + v * S * .4 : ox - (i + 1) * S + v * S * .4, y + S * (.2 + v * .4), w, S * .2, S * .1, k.bg);
      }
    }
    surface(s);
    const boss = Core.guard(s), den = boss ? boss.at - 1 : Infinity;
    for (let r = Math.max(s.top, r0); r <= r1; r++) for (let c = 0; c < C.cols && r !== den && r !== den + 1; c++) {
      const x = Core.cell(s, r, c); if (x && x.hp > 0) block(s, r, c, x);
    }
    if (boss) guardian(s, boss, dt);
    if ((r0 + 1) * S > 0) { // repères de profondeur
      g.fillStyle = '#fff'; g.font = `700 13px Rubik, sans-serif`; g.textAlign = 'left';
      for (let r = Math.max(4, r0); r <= r1; r++) if ((r + 1) % 5 === 0 && ox > 50) g.fillText(`${r + 1} m`, ox - 48, (r + 1) * S - camY - 6);
    }
    if (target || focus) {
      const t = target || focus, zone = Core.area(s, t.r, t.c), [r, c] = zone[0], [r2, c2] = zone[zone.length - 1]; // toute la zone d'une méga pioche
      g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.roundRect(ox + c * S + 2, r * S - camY + 2, (c2 - c + 1) * S - 4, (r2 - r + 1) * S - 4, S * .1); g.stroke();
    }
    drawBuddy(s, dt);
    drawMole(s, busy && !(s.fight?.stun > 0), !!target && Core.overhead(s, target.r));
    if (s.fight?.stun > 0) dizzy();
    bolts = bolts.filter(b => (b.t -= dt) > 0);
    for (const b of bolts) zigzag(ox + mole.x * S, (mole.y + .3) * S - camY, ox + (b.c + .5) * S, (b.r + .5) * S - camY, S * .5, S * .08, Math.floor(b.t * 20));
    drawChain(s);
    bits = bits.filter(b => (b.t -= dt) > 0);
    for (const b of bits) { b.x += b.vx * dt; b.y += b.vy * dt; b.vy += drift * dt; const z = b.z * S * Math.min(1, b.t * 4); g.fillStyle = b.f; g.fillRect(ox + b.x * S - z / 2, b.y * S - camY - z / 2, z, z); }
    texts = texts.filter(t => (t.t -= dt) > 0);
    g.textAlign = 'center'; g.lineJoin = 'round';
    for (const t of texts) {
      g.globalAlpha = Math.min(1, t.t * 3); g.font = `900 ${t.z}px Rubik, sans-serif`;
      const x = Math.max(34, Math.min(W - 34, ox + t.x * S)), y = t.y * S - camY - (t.max - t.t) * 48;
      g.strokeStyle = '#2E2240'; g.lineWidth = 5; g.strokeText(t.s, x, y); g.fillStyle = t.f; g.fillText(t.s, x, y);
    }
    g.globalAlpha = 1;
    if (s.ev) { // cadre de couleur tant qu'un événement dure
      const e = Core.mineEvent(s.ev.id), late = s.ev.left < 4 && !calm.matches;
      g.globalAlpha = late ? .35 + .5 * Math.abs(Math.sin(clock * 7)) : .8; g.strokeStyle = e.c; g.lineWidth = 12; g.strokeRect(0, 0, W, H); g.globalAlpha = 1;
    }
    if (flash > 0) { flash -= dt * 2.2; if (!calm.matches) { g.fillStyle = `rgba(255,240,184,${Math.max(0, flash) * .8})`; g.fillRect(-9, -9, W + 18, H + 18); } }
    if (hint) { // doigt qui montre où appuyer
      const x = ox + hint.c * S + S * .5, y = hint.r * S - camY + S * .5, k = calm.matches ? 0 : (Math.sin(clock * 5) + 1) / 2;
      g.strokeStyle = '#fff'; g.lineWidth = 4; g.beginPath(); g.arc(x, y, S * (.2 + k * .22), 0, 7); g.stroke();
      const h = y + S * .1 + k * 5; g.fillStyle = '#fff'; g.strokeStyle = '#2E2240'; g.lineWidth = 3;
      g.beginPath(); g.roundRect(x - 8, h, 16, 40, 8); g.fill(); g.stroke(); g.beginPath(); g.roundRect(x - 10, h + 24, 38, 28, 10); g.fill(); g.stroke(); g.fillRect(x - 6, h + 20, 12, 12);
    }
    g.restore();
  };

  const burst = (r, c, f, n, p = 1) => {
    if (calm.matches) return;
    for (let i = 0; i < n && bits.length < 240; i++) bits.push({ x: c + .2 + Math.random() * .6, y: r + .2 + Math.random() * .6, vx: (Math.random() - .5) * 7 * p, vy: -Math.random() * (drift < 20 ? 4 : 7) * p, z: .06 + Math.random() * .1, t: (drift < 20 ? .7 : .35) + Math.random() * .35, f });
  };
  const text = (r, c, s, f = '#fff', z = 17, t = .7) => { if (texts.length > 40) texts.shift(); texts.push({ x: c + .5, y: r + .4, s, f, z, t, max: t }); };
  return { draw, guardArt, ouch: () => { ouch = 1; }, petArt, eggArt, wheel, planet, moon, ending, launch, skeleton, fossilIcon, portrait, preview, flash: () => { flash = 1; }, cellAt, burst, text, shake: v => { shake = Math.max(shake, v); }, reset: () => { camY = null; mole.x = 2.5; mole.y = -1; mole.col = 2; bits = []; texts = []; bolts = []; }, bolt: (r, c) => { bolts.push({ r, c, t: .22 }); }, col: () => mole.col, mole: () => ({ ...mole }), home: s => { const f = footing(s, null); mole.col = f.c; mole.x = f.c + .5; mole.y = f.r; mole.vy = 0; }, point: (r, c) => ({ x: ox + (c + .5) * S, y: (r + .5) * S - camY }) };
})();
