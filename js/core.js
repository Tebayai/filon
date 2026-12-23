// Règles du jeu, sans aucun affichage : utilisable aussi dans Node pour simuler une partie.
const Core = (() => {
  const C = typeof CONFIG !== 'undefined' ? CONFIG : require('./config.js');
  const byId = (list, id) => list.find(x => x.id === id);

  const newState = () => ({
    v: 1, money: 0, earned: 0, blocks: 0, crits: 0, powersUsed: 0,
    up: Object.fromEntries(C.upgrades.map(u => [u.id, 0])),
    gen: Object.fromEntries(C.generators.map(g => [g.id, 0])),
    stock: { dynamite: 1, frenesie: 0, ruee: 0 },
    active: {}, cool: {},          // secondes restantes
    seed: (Math.random() * 2 ** 31) | 0,
    top: 0, front: -1, rows: [],   // rows[0] est la ligne « top »
    best: 0, goal: 0, shards: 0, runs: 0, time: 0, lastSeen: Date.now(), sound: true,
  });

  // Hasard reproductible par case
  const rnd = (seed, r, c, k) => {
    let h = (seed ^ Math.imul(r + 1, 374761393) ^ Math.imul(c + 7, 668265263) ^ Math.imul(k + 3, 1274126177)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
    h = Math.imul(h, 2246822519); h ^= h >>> 13;
    return (h >>> 0) / 4294967296;
  };

  const layerIndex = row => Math.floor(Math.max(0, row) / C.layerSize);
  const layer = row => {
    const i = layerIndex(row), n = C.layers.length;
    const l = C.layers[i % n];
    return i < n ? l : { ...l, name: `${l.name} ${Math.floor(i / n) + 1}` };
  };
  const isGate = row => (row + 1) % C.layerSize === 0;
  // Les premiers mètres sont plus tendres pour que le premier achat arrive vite.
  const rockHp = row => C.rock.hp * C.rock.hpGrowth ** row * Math.min(1, C.rock.softStart + row * 0.08);
  const rockValue = row => C.rock.value * C.rock.valueGrowth ** Math.max(0, row);
  const maxHp = (row, type) => rockHp(row) * (isGate(row) ? C.rock.gateHp : 1) * (type === 'roche' ? 1 : C.oreHp);

  const makeRow = (seed, r) => Array.from({ length: C.cols }, (_, c) => {
    let t = 'roche';
    if (!isGate(r) && r > 0) {
      const p = rnd(seed, r, c, 0);
      if (p < C.chestChance) t = 'coffre';
      else if (p < C.chestChance + C.oreChance) {
        const list = C.ores.filter(o => o.from <= r);
        let x = rnd(seed, r, c, 1) * list.reduce((a, o) => a + o.w, 0);
        t = (list.find(o => (x -= o.w) < 0) || list[0]).id;
      }
    }
    return { t, hp: maxHp(r, t) };
  });
  const ensureRows = s => { while (s.top + s.rows.length < s.front + 14) s.rows.push(makeRow(s.seed, s.top + s.rows.length)); };

  const cell = (s, r, c) => (c < 0 || c >= C.cols || r < s.top) ? null : (s.rows[r - s.top] || [])[c] || null;
  const isEmpty = (s, r, c) => {
    if (c < 0 || c >= C.cols) return false;
    if (r < 0) return true;
    const x = cell(s, r, c);
    return !!x && x.hp <= 0;
  };
  // On ne remonte jamais. La taupe creuse à son niveau (ligne « front »), dessous, ou la case juste au-dessus de sa tête.
  // Comme rien n'est creusé sous cette ligne, elle a toujours un sol sous les pieds.
  const lost = (s, r) => r < s.front - 1;
  const overhead = (s, r) => r === s.front - 1;
  const exposed = (s, r, c) => {
    if (lost(s, r) || (overhead(s, r) && !isEmpty(s, r + 1, c))) return false; // au plafond, il faut être dessous
    const x = cell(s, r, c);
    return !!x && x.hp > 0 && (isEmpty(s, r - 1, c) || isEmpty(s, r + 1, c) || isEmpty(s, r, c - 1) || isEmpty(s, r, c + 1));
  };

  // --- Statistiques du joueur ---
  const shardMult = s => 1 + s.shards * C.shardBonus;
  const damageAt = (s, n) => (1 + n) * 2 ** Math.floor(n / 25) * shardMult(s);
  const rateAt = n => C.baseRate + n * 0.25;
  const critAt = n => 0.04 + n * 0.02;
  const tradeAt = n => 1.1 ** n;
  const damage = s => damageAt(s, s.up.pioche);
  const hitRate = s => rateAt(s.up.cadence) * (s.active.frenesie > 0 ? 3 : 1);
  const crit = s => critAt(s.up.chance);
  const gain = s => tradeAt(s.up.negoce) * shardMult(s) * (s.active.ruee > 0 ? 3 : 1);
  const mileMult = n => 2 ** C.milestones.filter(m => n >= m).length;
  const genRate = (s, g, n = s.gen[g.id]) => g.rate * n * mileMult(n) * shardMult(s);
  const basePassive = s => C.generators.reduce((a, g) => a + genRate(s, g), 0);
  const passive = s => basePassive(s) * (s.active.ruee > 0 ? 3 : 1);

  const depth = s => s.front + 1;
  const earn = (s, x) => { s.money += x; s.earned += x; return x; };

  // --- Achats ---
  const sumCost = (base, g, owned, n) => base * g ** owned * (g ** n - 1) / (g - 1);
  const quote = (base, g, owned, max, money, want) => {
    const room = max - owned;
    let n = want === 'max'
      ? Math.max(1, Math.floor(Math.log(money * (g - 1) / (base * g ** owned) + 1) / Math.log(g) + 1e-9))
      : want;
    n = Math.max(0, Math.min(n, room));
    return { n, cost: Math.ceil(sumCost(base, g, owned, n)) };
  };
  const upgradeQuote = (s, id, want = 1) => { const u = byId(C.upgrades, id); return quote(u.cost, u.growth, s.up[id], u.max, s.money, want); };
  const genQuote = (s, id, want = 1) => quote(byId(C.generators, id).cost, C.genGrowth, s.gen[id], Infinity, s.money, want);
  const pay = (s, q) => { if (!q.n || s.money < q.cost) return false; s.money -= q.cost; return true; };
  const buyUpgrade = (s, id, want) => { const q = upgradeQuote(s, id, want); if (!pay(s, q)) return 0; s.up[id] += q.n; return q.n; };
  const buyGen = (s, id, want) => {
    if (!genVisible(s, byId(C.generators, id))) return 0;
    const q = genQuote(s, id, want); if (!pay(s, q)) return 0; s.gen[id] += q.n; return q.n;
  };
  const genVisible = (s, g) => s.gen[g.id] > 0 || depth(s) >= g.from;

  // --- Minage ---
  const breakCell = (s, r, c, ev) => {
    const x = cell(s, r, c), t = x.t;
    x.hp = 0; s.blocks++;
    const ore = byId(C.ores, t);
    const mult = t === 'coffre' ? C.chestMult : ore ? ore.mult : 1;
    const amount = earn(s, rockValue(r) * mult * gain(s) * (isGate(r) ? 3 : 1));
    ev.push({ type: 'break', r, c, t, amount });
    if (t === 'coffre' && Math.random() < C.chestPowerChance) givePower(s, ev);
    if (r > s.front) {
      s.front = r;
      s.best = Math.max(s.best, depth(s));
      if (isGate(r)) {
        const bonus = earn(s, rockValue(r) * 30 * gain(s));
        ev.push({ type: 'layer', row: r + 1, bonus });
        givePower(s, ev);
      }
      ensureRows(s);
      while (s.top < s.front - 8) { s.rows.shift(); s.top++; }
    }
  };
  const givePower = (s, ev) => {
    const p = C.powers[Math.floor(Math.random() * C.powers.length)];
    s.stock[p.id] = Math.min(9, s.stock[p.id] + 1);
    ev.push({ type: 'power', id: p.id });
  };
  const hit = (s, r, c) => {
    const ev = [];
    if (!exposed(s, r, c)) return ev;
    const x = cell(s, r, c), isCrit = Math.random() < crit(s);
    const d = damage(s) * (isCrit ? C.critMult : 1);
    if (isCrit) s.crits++;
    x.hp -= d;
    ev.push({ type: 'hit', r, c, d, crit: isCrit });
    if (x.hp <= 1e-9) breakCell(s, r, c, ev);
    return ev;
  };

  // --- Pouvoirs ---
  const powerCost = (s, id) => {
    const p = byId(C.powers, id);
    return Math.ceil(rockValue(depth(s)) * p.blocks * tradeAt(s.up.negoce) * shardMult(s) + basePassive(s) * p.seconds);
  };
  const canPower = (s, id) => !(s.cool[id] > 0) && (s.stock[id] > 0 || s.money >= powerCost(s, id));
  const usePower = (s, id, at) => {
    if (!canPower(s, id)) return null;
    const p = byId(C.powers, id), ev = [];
    if (s.stock[id] > 0) s.stock[id]--; else s.money -= powerCost(s, id);
    s.powersUsed++;
    s.cool[id] = p.cooldown;
    if (p.duration) s.active[id] = p.duration;
    if (id === 'dynamite') {
      const { r, c } = at, level = s.front - 1;
      ev.push({ type: 'boom', r, c });
      for (let y = Math.max(r - 1, level); y <= r + 2; y++) for (let x = c - 1; x <= c + 1; x++) {
        const k = cell(s, y, x);
        if (!k || k.hp <= 0) continue;
        k.hp -= damage(s) * p.dmg;
        if (k.hp <= 1e-9) breakCell(s, y, x, ev);
      }
    }
    return ev;
  };

  // --- Temps ---
  const tick = (s, dt) => {
    if (!(dt > 0)) return 0;
    // La ruée ne compte que pour sa durée restante, même si l'onglet dormait.
    const boosted = Math.min(dt, s.active.ruee || 0);
    const got = basePassive(s) * (dt + 2 * boosted);
    earn(s, got);
    s.time += dt;
    for (const k of ['active', 'cool']) for (const id in s[k]) s[k][id] = Math.max(0, s[k][id] - dt);
    return got;
  };
  const offline = (s, now) => {
    const away = Math.max(0, (now - s.lastSeen) / 1000);
    const secs = Math.min(away, C.offlineHours * 3600);
    s.lastSeen = now;
    for (const k of ['active', 'cool']) for (const id in s[k]) s[k][id] = Math.max(0, s[k][id] - away);
    return { away, amount: earn(s, basePassive(s) * secs) };
  };

  // --- Nouveau filon ---
  const shardsFor = d => d < C.prestigeDepth ? 0 : Math.floor(5 * ((d - 75) / 25) ** 1.5);
  const prestige = s => {
    const n = shardsFor(depth(s));
    if (!n) return null;
    const f = newState();
    Object.assign(f, { shards: s.shards + n, runs: s.runs + 1, best: s.best, goal: s.goal, sound: s.sound, time: s.time,
      blocks: s.blocks, crits: s.crits, powersUsed: s.powersUsed, earned: s.earned });
    ensureRows(f);
    return f;
  };

  // --- Objectifs ---
  const gen = (id, n, text) => ({ text, need: n, have: s => s.gen[id] });
  const up = (id, n, text) => ({ text, need: n, have: s => s.up[id] });
  const goals = [
    { text: 'Reste appuyé sur un bloc pour creuser', need: 5, have: s => s.blocks },
    up('pioche', 2, 'Améliore ta pioche au niveau 2'),
    { text: 'Descends à 5 m', need: 5, have: s => s.best },
    gen('wagonnet', 1, 'Achète un wagonnet, il travaille tout seul'),
    { text: 'Utilise un pouvoir', need: 1, have: s => s.powersUsed },
    up('cadence', 2, 'Monte la cadence au niveau 2'),
    gen('wagonnet', 10, '10 wagonnets : leur production double'),
    { text: 'Casse la dalle à 25 m', need: 25, have: s => s.best },
    up('pioche', 15, 'Pioche au niveau 15'),
    gen('treuil', 10, 'Installe 10 treuils'),
    { text: 'Descends à 50 m', need: 50, have: s => s.best },
    gen('foreuse', 10, 'Installe 10 foreuses'),
    { text: 'Casse 500 blocs', need: 500, have: s => s.blocks },
    { text: 'Descends à 75 m', need: 75, have: s => s.best },
    { text: 'Utilise 15 pouvoirs', need: 15, have: s => s.powersUsed },
    { text: 'Descends à 100 m', need: 100, have: s => s.best },
    { text: 'Ouvre un nouveau filon', need: 1, have: s => s.runs },
  ];
  const goal = s => {
    if (s.goal < goals.length) return goals[s.goal];
    const need = 125 + (s.goal - goals.length) * 25;
    return { text: `Descends à ${need} m`, need, have: x => x.best };
  };
  const checkGoal = s => {
    const g = goal(s);
    if (g.have(s) < g.need) return null;
    s.goal++;
    return { text: g.text, reward: earn(s, rockValue(depth(s)) * 12 * tradeAt(s.up.negoce) * shardMult(s) + basePassive(s) * 10) };
  };

  // --- Sauvegarde : tout est revalidé, un code abîmé ou trafiqué ne casse pas le jeu ---
  const save = s => JSON.stringify({ ...s, lastSeen: Date.now() });
  const load = text => {
    const d = JSON.parse(text);
    if (!d || typeof d !== 'object' || d.v !== 1) throw new Error('format');
    const s = newState();
    const num = (x, def, max = 1e300) => Number.isFinite(x) && x >= 0 ? Math.min(x, max) : def;
    for (const k of ['money', 'earned', 'time']) s[k] = num(d[k], 0);
    for (const k of ['blocks', 'crits', 'powersUsed', 'shards', 'runs', 'best', 'goal', 'top']) s[k] = Math.floor(num(d[k], 0, 1e9));
    s.lastSeen = num(d.lastSeen, Date.now()); s.sound = d.sound !== false;
    if (Number.isInteger(d.seed)) s.seed = d.seed | 0;
    if (Number.isInteger(d.front)) s.front = Math.max(-1, Math.min(d.front, 5000));
    for (const u of C.upgrades) s.up[u.id] = Math.floor(Math.min(num(d.up?.[u.id], 0, 5000), u.max));
    for (const g of C.generators) s.gen[g.id] = Math.floor(num(d.gen?.[g.id], 0, 4000));
    for (const p of C.powers) {
      s.stock[p.id] = Math.floor(num(d.stock?.[p.id], 0, 9));
      s.active[p.id] = num(d.active?.[p.id], 0, p.duration); s.cool[p.id] = num(d.cool?.[p.id], 0, p.cooldown);
    }
    const types = new Set(['roche', 'coffre', ...C.ores.map(o => o.id)]);
    const ok = Array.isArray(d.rows) && s.top <= s.front + 1 && s.top + d.rows.length > s.front && d.rows.length < 40 &&
      d.rows.every(r => Array.isArray(r) && r.length === C.cols && r.every(x => x && types.has(x.t) && (x.hp === null || Number.isFinite(x.hp))));
    if (ok) s.rows = d.rows.map(r => r.map(x => ({ t: x.t, hp: x.hp })));
    else { // carte illisible : on la régénère à la même profondeur
      s.top = Math.max(0, s.front); s.rows = [];
      if (s.front >= 0) { s.rows.push(makeRow(s.seed, s.front)); s.rows[0].forEach(x => x.hp = 0); }
    }
    s.best = Math.max(s.best, depth(s));
    ensureRows(s);
    return s;
  };

  const create = () => { const s = newState(); ensureRows(s); return s; };
  return { C, byId, create, load, save, layer, layerIndex, isGate, rockValue, maxHp, cell, isEmpty, lost, overhead, exposed, damage, damageAt, hitRate, rateAt,
    crit, critAt, tradeAt, gain, mileMult, genRate, passive, basePassive, depth, upgradeQuote, genQuote, buyUpgrade, buyGen, genVisible, hit,
    powerCost, canPower, usePower, tick, offline, shardsFor, shardMult, prestige, goal, checkGoal, rnd };
})();
if (typeof module !== 'undefined') module.exports = Core;
