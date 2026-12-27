// Règles du jeu, sans aucun affichage : utilisable aussi dans Node pour simuler une partie.
const Core = (() => {
  const C = typeof CONFIG !== 'undefined' ? CONFIG : require('./config.js');
  const byId = (list, id) => list.find(x => x.id === id);
  const world = s => byId(C.worlds, s.world);

  const newState = () => ({
    v: 1, money: 0, earned: 0, blocks: 0, crits: 0, powersUsed: 0,
    up: Object.fromEntries(C.upgrades.map(u => [u.id, 0])),
    gen: Object.fromEntries(C.generators.map(g => [g.id, 0])),
    stock: { dynamite: 1, frenesie: 0 },
    active: {}, cool: {},          // secondes restantes
    seed: (Math.random() * 2 ** 31) | 0,
    top: 0, front: -1, rows: [],   // rows[0] est la ligne « top »
    best: 0, goal: 0, gems: 0, perks: Object.fromEntries(C.perks.map(p => [p.id, 0])), runs: 0, bonusIn: C.events.first, eventIn: C.mineEvents.first, ev: null, seen: {},
    stats: { dug: 0, ores: 0, chests: 0, specials: 0, caught: 0, gens: 0, days: 0, bestChain: 0, jumps: 0 }, feats: Object.fromEntries(C.feats.map(f => [f.id, 0])), quest: null, login: { day: '', n: 0 },
    blue: 0, paid: [], ads: { day: '', n: 0 }, own: { skins: { base: true }, picks: { base: true } }, wear: { skins: 'base', picks: 'base' },
    chain: 0, slip: 0, bones: Object.fromEntries(C.fossils.list.map(f => [f.id, Array(C.fossils.parts).fill(false)])), megas: {}, mega: null,
    fam: { own: {}, on: {}, free: 0, dry: 0 }, ended: 0, guards: {}, fight: null, world: C.worlds[0].id, parked: {}, // parked : partie en pause sur chaque autre monde, voir RUN
    time: 0, lastSeen: Date.now(), sound: true, auto: true,
  });

  // Hasard reproductible par case
  const rnd = (seed, r, c, k) => {
    let h = (seed ^ Math.imul(r + 1, 374761393) ^ Math.imul(c + 7, 668265263) ^ Math.imul(k + 3, 1274126177)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
    h = Math.imul(h, 2246822519); h ^= h >>> 13;
    return (h >>> 0) / 4294967296;
  };

  const layerIndex = row => Math.floor(Math.max(0, row) / C.layerSize);
  const layer = (s, row) => {
    const i = layerIndex(row), list = world(s).layers, n = list.length;
    const l = list[i % n];
    return i < n ? l : { ...l, name: `${l.name} ${Math.floor(i / n) + 1}` };
  };
  const isGate = row => (row + 1) % C.layerSize === 0;
  const isHeart = (s, row) => row === world(s).heart.depth - 1;
  // Les premiers mètres sont plus tendres pour que le premier achat arrive vite.
  const ease = row => { const { from, to, cut } = C.rock.ease, t = (row - from) / (to - from); return t > 0 && t < 1 ? 1 - cut * Math.sin(Math.PI * t) : 1; };
  const rockHp = (s, row) => {
    const { hp, hpGrowth, deep, deepGrowth, softStart } = { ...C.rock, ...world(s).rock };
    return hp * hpGrowth ** Math.min(row, deep) * deepGrowth ** Math.max(0, row - deep) * Math.min(1, softStart + row * 0.08) * ease(row);
  };
  const rockValue = row => C.rock.value * C.rock.valueGrowth ** Math.max(0, row);
  const maxHp = (s, row, type) => rockHp(s, row) * (isGate(row) ? C.rock.gateHp : 1) * (type === 'roche' ? 1 : type === 'fossile' ? C.fossils.hp : byId(C.specials, type)?.hp ?? C.oreHp);

  // --- Surprises de couche ---
  // Une première surprise est toujours placée dès la 3e ligne de la couche, le reste est tiré au sort.
  const seeded = (seed, r, c, sp, i, n) => {
    const local = r % C.layerSize;
    if (c < 0 || c >= C.cols || local < 2 || isGate(r)) return false;
    if (local === 2 && i === 0 && c === 1 + Math.floor(rnd(seed, r, 0, 50) * 4)) return true;
    return rnd(seed, r, c, 60 + i) < sp.chance / Math.sqrt(n);
  };
  const specialAt = (s, r, c) => {
    const seed = s.seed, list = layer(s, r).sp || [];
    for (let i = 0; i < list.length; i++) {
      const sp = byId(C.specials, list[i]), at = (y, x) => seeded(seed, y, x, sp, i, list.length);
      // Le givre pousse par plaques de 2 x 2 qui se rejoignent.
      if (at(r, c) || (sp.id === 'givre' && r % C.layerSize > 2 && !isGate(r) && (at(r, c - 1) || at(r - 1, c) || at(r - 1, c - 1))) ||
        (sp.id === 'givre' && r % C.layerSize === 2 && at(r, c - 1))) return sp.id;
    }
    return null;
  };
  const oresAt = (s, r) => C.ores.filter(o => o.from <= r && (o.on || C.worlds[0].id) === s.world);
  const pickOre = (s, r, roll) => {
    const list = oresAt(s, r);
    let x = roll * list.reduce((a, o) => a + o.w, 0);
    return (list.find(o => (x -= o.w) < 0) || list[0]).id;
  };

  const perk = (s, id) => s.perks[id] * byId(C.perks, id).step;
  // --- Familiers ---
  // Bonus d'un familier à un niveau donné, et effet cumulé des familiers équipés
  const petValue = (p, lv) => p.v * (1 + (Math.max(1, lv) - 1) * C.pets.levelStep);
  const petFx = (s, k) => {
    let n = 0;
    for (const role in s.fam.on) { const p = byId(C.pets.list, s.fam.on[role]); n += (role === k ? petValue(p, s.fam.own[p.id]) : 0) + (p.plus?.[k] || 0); }
    return n;
  };
  const slack = s => C.chain.slack + petFx(s, 'slack');
  const makeRow = (s, r) => {
    const seed = s.seed, luck = 1 + perk(s, 'chance'), bones = world(s).fossils ? 1 + petFx(s, 'bones') : 0;
    return Array.from({ length: C.cols }, (_, c) => {
      let t = 'roche';
      if (!isGate(r) && r > 0) {
        const p = rnd(seed, r, c, 0);
        if (p < C.chestChance * luck) t = 'coffre';
        else if (p < (C.chestChance + C.oreChance) * luck) {
          t = pickOre(s, r, rnd(seed, r, c, 1));
        }
        if (t !== 'coffre' || r % C.layerSize === 2) t = specialAt(s, r, c) || t;
        if (r % C.layerSize !== 2 && rnd(seed, r, c, 70) < C.fossils.chance * bones) t = 'fossile';
      }
      return { t, hp: maxHp(s, r, t) };
    });
  };
  const ensureRows = s => { while (s.top + s.rows.length < s.front + 14) s.rows.push(makeRow(s, s.top + s.rows.length)); };

  const cell = (s, r, c) => (c < 0 || c >= C.cols || r < s.top) ? null : (s.rows[r - s.top] || [])[c] || null;
  const isEmpty = (s, r, c) => {
    if (c < 0 || c >= C.cols) return false;
    if (r < 0) return true;
    const x = cell(s, r, c);
    return !!x && x.hp <= 0;
  };
  // On ne remonte jamais. La taupe creuse à son niveau (ligne « front »), dessous, ou au-dessus de sa tête : une case sur Terre,
  // « reach » cases sur la Lune, où elle saute jusqu'au bloc si la colonne est libre. Comme rien n'est creusé sous cette ligne, elle a toujours un sol sous les pieds.
  const high = s => s.front - world(s).reach; // ligne la plus haute que la taupe atteint
  const lost = (s, r) => r < high(s);
  const overhead = (s, r) => r < s.front && !lost(s, r);
  const clearBelow = (s, r, c) => { for (let y = r + 1; y <= s.front; y++) if (!isEmpty(s, y, c)) return false; return true; };
  const exposed = (s, r, c) => {
    if (lost(s, r) || (overhead(s, r) && !clearBelow(s, r, c))) return false; // au plafond, il faut être dessous
    const x = cell(s, r, c);
    return !!x && x.hp > 0 && (isEmpty(s, r - 1, c) || isEmpty(s, r + 1, c) || isEmpty(s, r, c - 1) || isEmpty(s, r, c + 1));
  };

  // --- Gardiens : où ils dorment ---
  // Le prochain gardien sous la taupe. Rien ne casse à sa ligne ni en dessous tant qu'il n'est pas vaincu.
  const guard = s => C.guards.list.find(g => (g.on || C.worlds[0].id) === s.world && g.at > s.front + 1) || null;
  const wall = s => { const g = guard(s); return g ? g.at - 1 : Infinity; };
  const beaten = (s, id) => s.guards[id]?.won || 0;

  // --- Statistiques du joueur ---
  const gainPerk = s => (1 + perk(s, 'gains')) * (1 + petFx(s, 'gains'));
  const damageAt = (s, n) => (1 + n) * 2 ** Math.floor(n / 25) * (1 + perk(s, 'force')) * (1 + petFx(s, 'force'));
  const rateAt = (n, s) => (C.baseRate + n * 0.25) * (s ? (1 + perk(s, 'vitesse')) * (1 + petFx(s, 'rate')) : 1);
  const critAt = n => 0.04 + n * 0.02;
  const tradeAt = n => 1.1 ** n;
  const damage = s => damageAt(s, s.up.pioche);
  const boost = (s, id) => s.active[id] > 0 ? byId(C.events.list, id).mult : 1;
  const hitRate = s => rateAt(s.up.cadence, s) * (s.active.frenesie > 0 ? 3 : 1) * boost(s, 'eclair');
  const crit = s => critAt(s.up.chance);
  const gain = s => tradeAt(s.up.negoce) * gainPerk(s) * boost(s, 'piece');
  const chainMult = n => C.chain.steps.reduce((a, [k, m]) => n >= k ? m : a, 1);
  const mileMult = n => 2 ** C.milestones.filter(m => n >= m).length;
  const genRate = (s, g, n = s.gen[g.id]) => g.rate * n * mileMult(n) * gainPerk(s) * (1 + perk(s, 'usine'));
  const basePassive = s => C.generators.reduce((a, g) => a + genRate(s, g), 0);
  const passive = s => basePassive(s) * boost(s, 'piece');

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
    const q = genQuote(s, id, want); if (!pay(s, q)) return 0; s.gen[id] += q.n; s.stats.gens += q.n; return q.n;
  };
  const genVisible = (s, g) => s.gen[g.id] > 0 || depth(s) >= g.from;

  // --- Minage ---
  const heat = x => 1 + (C.heatMult - 1) * (x.h ?? C.heatSeconds) / C.heatSeconds;
  // share : part de vie retirée au minimum aux blocs, sauf aux dalles
  const blast = (s, r, c, down, dmg, ev, share = 0) => {
    const level = high(s), end = Math.min(r + down, wall(s) - 1);
    ev.push({ type: share ? 'pop' : 'boom', r, c });
    for (let y = Math.max(r - 1, level); y <= end; y++) for (let x = c - 1; x <= c + 1; x++) {
      const k = cell(s, y, x);
      if (!k || k.hp <= 0) continue;
      k.hp -= Math.max(damage(s) * dmg, isGate(y) ? 0 : maxHp(s, y, k.t) * share);
      if (k.hp <= 1e-9) breakCell(s, y, x, ev);
    }
  };
  // Effet d'une surprise au moment où elle casse
  const trigger = (s, t, r, c, level, ev) => {
    if (t === 'gaz') blast(s, r, c, 1, C.gasDamage, ev);
    else if (t === 'champi') { s.active.frenesie = Math.max(s.active.frenesie || 0, C.turboSeconds); ev.push({ type: 'turbo', r, c }); }
    else if (t === 'geode') {
      for (let y = Math.max(r - 1, level); y <= r + 1; y++) for (let x = c - 1; x <= c + 1; x++) {
        const k = cell(s, y, x);
        if (!k || k.hp <= 0 || k.t !== 'roche' || isGate(y)) continue;
        k.t = pickOre(s, y, Math.random()); k.hp *= C.oreHp;
      }
      ev.push({ type: 'geode', r, c });
    } else if (t === 'meteore') {
      let y = r;
      while (y < r + C.drill && !isGate(y + 1)) { y++; if (cell(s, y, c)?.hp > 0) breakCell(s, y, c, ev); }
      ev.push({ type: 'drill', r, c, to: y });
    } else if (t === 'air') { for (const p of C.powers) s.cool[p.id] = 0; givePower(s, ev); ev.push({ type: 'air', r, c }); }
    else if (t === 'echo') {
      ev.push({ type: 'echo', r, c });
      for (let y = Math.max(s.top, high(s)), end = s.front; y <= end; y++) for (let x = 0; x < C.cols; x++) {
        const k = cell(s, y, x);
        if (k?.hp > 0 && (byId(C.ores, k.t) || k.t === 'coffre')) breakCell(s, y, x, ev);
      }
    } else if (t === 'alien') { s.gems += C.alien.gems; ev.push({ type: 'caught', r, c, gems: C.alien.gems }); } else if (t === 'givre') {
      const done = new Set([`${r},${c}`]), todo = [[r, c]], found = [];
      while (todo.length) {
        const [y, x] = todo.shift();
        for (const [a, b] of [[y + 1, x], [y, x - 1], [y, x + 1], [y - 1, x]]) {
          const k = cell(s, a, b), key = `${a},${b}`;
          if (a < level || done.has(key) || !k || k.hp <= 0 || k.t !== 'givre') continue;
          done.add(key); todo.push([a, b]); found.push([a, b]);
        }
      }
      found.forEach(([a, b], i) => { if (cell(s, a, b)?.hp > 0) breakCell(s, a, b, ev, i + 1); });
      if (found.length) ev.push({ type: 'combo', r, c, n: found.length + 1 });
    }
  };
  // combo : rang dans une plaque de givre qui éclate (0 = bloc cassé directement)
  const breakCell = (s, r, c, ev, combo = 0) => {
    const x = cell(s, r, c), t = x.t, level = high(s), sp = byId(C.specials, t), gold = x.gold && t === 'roche';
    x.hp = 0; s.blocks++;
    if (t === 'fossile') findBone(s, r, c, ev); else if (t === 'coffre') s.stats.chests++; else if (sp) s.stats.specials++; else if (gold || t !== 'roche') s.stats.ores++;
    const ore = byId(C.ores, t);
    const mult = gold ? goldMult(s, r) : t === 'coffre' ? C.chestMult : ore ? ore.mult : t === 'fossile' ? C.fossils.mult : t === 'magma' ? heat(x) : sp ? Math.min(C.comboMax, sp.mult + combo) : 1;
    const amount = earnEvent(s, rockValue(r) * mult * ((ore || t === 'coffre') && s.ev?.id === 'minerais' ? mineEvent('minerais').mult : 1) * gain(s) * chainMult(s.chain) * (isGate(r) ? 3 : 1));
    ev.push({ type: 'break', r, c, t: gold ? 'or' : t, amount });
    if (t === 'coffre' && Math.random() < C.chestPowerChance) givePower(s, ev);
    if (r > s.front) {
      const from = s.front + 1;
      s.stats.dug += r - s.front;
      s.front = r;
      s.best = Math.max(s.best, depth(s));
      for (let y = from; y <= r; y++) if (isGate(y)) { // une explosion peut ouvrir un passage sous la dalle : elle compte comme franchie
        const bonus = earn(s, rockValue(y) * 30 * gain(s));
        if (isHeart(s, y) && !s.ended) {
          const { gems, skin } = world(s).heart;
          s.ended = Math.max(1, Math.floor(s.time)); s.gems += gems; if (skin) s.own.skins[skin] = true;
          ev.push({ type: 'heart', r, c });
        }
        else ev.push({ type: 'layer', row: y + 1, bonus });
        givePower(s, ev);
      }
      ensureRows(s);
      while (s.top < s.front - 8) { s.rows.shift(); s.top++; }
    }
    if (sp && !combo) trigger(s, t, r, c, level, ev);
  };
  const canEgg = s => s.fam.free > 0 || s.gems >= C.pets.cost;
  const equip = (s, p) => { s.fam.on[p.role] = p.id; s.slip = Math.min(s.slip, slack(s)); };
  // Ouvre un œuf : tire la rareté, puis un familier de cette rareté. Équipe tout seul le meilleur du rôle.
  const openEgg = (s, rand = Math.random) => {
    if (!canEgg(s)) return null;
    if (s.fam.free > 0) s.fam.free--; else s.gems -= C.pets.cost;
    const sure = s.fam.dry >= C.pets.sure - 1, pool = C.pets.rarities.slice(sure ? 2 : 0);
    let k = rand() * pool.reduce((a, x) => a + x.odds, 0);
    const rarity = pool.find(x => (k -= x.odds) < 0) || pool[0];
    s.fam.dry = C.pets.rarities.indexOf(rarity) >= 2 ? 0 : s.fam.dry + 1;
    const list = C.pets.list.filter(p => p.rarity === rarity.id), p = list[Math.floor(rand() * list.length)];
    const had = s.fam.own[p.id] || 0, full = had >= C.pets.maxLevel;
    if (full) s.gems += C.pets.refund; else s.fam.own[p.id] = had + 1;
    const now = byId(C.pets.list, s.fam.on[p.role]);
    if (!now || petValue(p, s.fam.own[p.id]) > petValue(now, s.fam.own[now.id])) equip(s, p);
    return { id: p.id, rarity: rarity.id, fresh: !had, level: s.fam.own[p.id], refund: full ? C.pets.refund : 0 };
  };
  const wearPet = (s, id) => { const p = byId(C.pets.list, id); if (!p || !s.fam.own[id] || s.fam.on[p.role] === id) return false; equip(s, p); return true; };
  const complete = (s, id) => s.bones[id].every(Boolean);
  const skeletons = s => C.fossils.list.filter(f => complete(s, f.id)).length;
  const findBone = (s, r, c, ev) => { // toujours un morceau qui manque, sinon des gemmes
    const f = C.fossils.list.find(x => r < x.to), left = s.bones[f.id].map((ok, i) => ok ? -1 : i).filter(i => i >= 0);
    if (!left.length) { s.gems += C.fossils.extra; ev.push({ type: 'spare', r, c, what: 'Fossile en double', n: C.fossils.extra }); return; }
    s.bones[f.id][left[Math.floor(Math.random() * left.length)]] = true;
    const n = skeletons(s), won = complete(s, f.id) ? C.skins.find(x => x.bones === n) : null;
    if (won) s.own.skins[won.id] = true;
    ev.push({ type: 'bone', r, c, id: f.id, have: C.fossils.parts - left.length + 1, won });
  };
  // Le bloc visé vient de casser : la chaîne monte, tient ou retombe. La dalle d'une couche ne compte pas.
  const chainStep = (s, t, r, c, ev) => {
    if (t === 'roche') {
      if (isGate(r) || !s.chain || ++s.slip <= slack(s)) return;
      ev.push({ type: 'chainLost', r, c, n: s.chain, mult: chainMult(s.chain) });
      s.chain = s.slip = 0;
      return;
    }
    const before = chainMult(s.chain);
    s.chain++; s.slip = 0; s.stats.bestChain = Math.max(s.stats.bestChain, s.chain);
    ev.push({ type: 'chain', r, c, n: s.chain, mult: chainMult(s.chain), up: chainMult(s.chain) > before });
  };
  // Cases frappées par la méga pioche équipée, bloc visé compris. La zone s'arrête à la dalle d'une couche.
  const area = (s, r, c) => {
    const m = byId(C.megas, s.mega);
    if (!m) return [[r, c]];
    const c0 = Math.max(0, Math.min(C.cols - m.w, c - Math.floor((m.w - 1) / 2)));
    let h = 1; while (h < m.h && !isGate(r + h - 1) && r + h !== wall(s)) h++;
    return Array.from({ length: m.w * h }, (_, i) => [r + Math.floor(i / m.w), c0 + i % m.w]);
  };
  const givePower = (s, ev) => {
    const p = C.powers[Math.floor(Math.random() * C.powers.length)];
    s.stock[p.id] = Math.min(9, s.stock[p.id] + 1);
    ev.push({ type: 'power', id: p.id });
  };
  const hit = (s, r, c, auto = false) => { // auto : coup du minage automatique, sans effet sur la chaîne
    const ev = [];
    if (!exposed(s, r, c)) return ev;
    if (r === wall(s)) return hitGuard(s, c, auto);
    const isCrit = Math.random() < crit(s), d = damage(s) * (isCrit ? C.critMult : 1), fx = byId(C.megas, s.mega)?.fx || [];
    if (isCrit) s.crits++;
    const zone = area(s, r, c), others = zone.filter(([y, z]) => y !== r || z !== c), id = `${r},${c}`, leap = world(s).reach > 1 && !auto && overhead(s, r);
    if (s.mega) for (const [y, z] of zone) { const k = cell(s, y, z); if (k) k.zone = k.hp > 0 ? id : null; }
    strike(s, r, c, d, isCrit, fx, !auto, ev);
    for (const [y, z] of others) if (cell(s, y, z)?.hp > 0) strike(s, y, z, d, false, fx, false, ev);
    if (s.mega && zone.some(([y, z]) => cell(s, y, z)?.hp <= 0 && cell(s, y, z).zone === id)) collapse(s, id, ev);
    if (fx.includes('foudre') && Math.random() < C.fx.boltChance) bolt(s, r, c, ev);
    if (!(cell(s, r, c)?.hp > 0)) { if (leap) s.stats.jumps++; burstEvent(s, r, c, ev); }
    return ev;
  };
  // Un coup sur un bloc, avec les effets de la méga pioche. aimed : bloc visé par le joueur, le seul qui compte pour la chaîne.
  const strike = (s, r, c, d, isCrit, fx, aimed, ev) => {
    const x = cell(s, r, c);
    if (x.t === 'alien' && hop(s, r, c, ev)) return;
    x.hp -= d;
    ev.push({ type: 'hit', r, c, d, crit: isCrit });
    if (aimed) x.aim = true;
    if (fx.includes('glace')) {
      x.ice = true;
      if (x.hp > 1e-9 && x.hp <= maxHp(s, r, x.t) * C.fx.iceAt) { x.hp = 0; ev.push({ type: 'shatter', r, c }); }
    }
    if (fx.includes('feu')) x.burn = C.fx.burnSeconds;
    if (x.hp <= 1e-9) finish(s, r, c, aimed, ev);
  };
  // Le petit alien échange sa place avec une roche à portée, hors de la zone du coup. Faux quand il est enfin attrapé.
  const hop = (s, r, c, ev) => {
    const x = cell(s, r, c), n = (x.n || 0) + 1, free = [];
    if (n >= C.alien.taps) { x.hp = 0; return false; }
    for (let y = Math.max(s.top, high(s)); y <= s.front + 1; y++) for (let z = 0; z < C.cols; z++) {
      const k = cell(s, y, z);
      if (k !== x && k?.t === 'roche' && !isGate(y) && exposed(s, y, z) && !(x.zone && k.zone === x.zone)) free.push([y, z]);
    }
    if (!free.length) { x.n = n; return true; }
    const [y, z] = free[Math.floor(Math.random() * free.length)];
    s.rows[y - s.top][z] = { t: 'alien', hp: maxHp(s, y, 'alien'), n };
    s.rows[r - s.top][c] = { t: 'roche', hp: maxHp(s, r, 'roche') };
    ev.push({ type: 'hop', r, c, to: [y, z], left: C.alien.taps - n });
    return true;
  };
  const finish = (s, r, c, aimed, ev) => { const x = cell(s, r, c); if (aimed) chainStep(s, x.gold ? 'or' : x.t, r, c, ev); breakCell(s, r, c, ev); };
  // Méga pioche : dès qu'un bloc de la zone casse, le reste suit, pour ne perdre aucun minerai.
  // Une dalle ne tombe avec le reste que si c'est elle que le joueur vise.
  const collapse = (s, id, ev) => {
    const [r, c] = id.split(',').map(Number);
    for (let y = r; y < r + 4; y++) for (let z = 0; z < C.cols; z++) {
      const x = cell(s, y, z);
      if (!x || x.zone !== id) continue;
      x.zone = null;
      if (x.hp > 0 && (!isGate(y) || y === r)) finish(s, y, z, z === c && y === r && !!x.aim, ev);
    }
  };
  // Éclair : un minerai voisin de préférence, sinon une roche. Jamais plus bas que la ligne sous la taupe.
  const bolt = (s, r, c, ev) => {
    const near = [];
    for (let y = Math.max(s.top, high(s)); y <= Math.min(s.front + 1, wall(s) - 1); y++) for (let z = 0; z < C.cols; z++) if ((y !== r || z !== c) && cell(s, y, z)?.hp > 0) near.push([y, z]);
    const rich = near.filter(([y, z]) => cell(s, y, z).t !== 'roche'), list = rich.length ? rich : near;
    if (!list.length) return;
    const [y, z] = list[Math.floor(Math.random() * list.length)], x = cell(s, y, z);
    x.hp -= damage(s) * C.fx.bolt;
    ev.push({ type: 'bolt', r: y, c: z });
    if (x.hp <= 1e-9) breakCell(s, y, z, ev);
  };
  // Les blocs en feu continuent de brûler. Renvoie les événements, comme un coup de pioche.
  const burn = (s, dt) => {
    const ev = [], lit = [];
    for (let r = Math.max(s.top, high(s)); r <= s.front + 4; r++) for (let c = 0; c < C.cols; c++) { const x = cell(s, r, c); if (x?.burn > 0 && x.hp > 0) lit.push([r, c, x]); }
    for (const [r, c, x] of lit) {
      if (x.hp <= 0) continue; // déjà emporté par un voisin
      x.hp -= damage(s) * C.fx.burn * Math.min(dt, x.burn); x.burn -= dt;
      if (x.hp <= 1e-9) { finish(s, r, c, x.aim, ev); if (x.zone) collapse(s, x.zone, ev); if (x.aim) burstEvent(s, r, c, ev); }
    }
    return ev;
  };

  // --- Pouvoirs ---
  const powerCost = (s, id) => {
    const p = byId(C.powers, id);
    return Math.ceil(rockValue(depth(s)) * p.blocks * tradeAt(s.up.negoce) * gainPerk(s) + basePassive(s) * p.seconds);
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
      if (at.r >= wall(s) || s.fight) { // elle passe à travers la carapace
        if (!s.fight) wake(s, ev);
        ev.push({ type: 'boom', r: wall(s), c: at.c }); hurt(s, damage(s) * p.dmg, ev);
      } else blast(s, at.r, at.c, 2, p.dmg, ev);
    }
    return ev;
  };

  // Valeur d'un cadeau { blocks, seconds } pour l'avancée du joueur
  const giftOf = (s, { blocks, seconds }) => rockValue(depth(s)) * blocks * tradeAt(s.up.negoce) * gainPerk(s) + basePassive(s) * seconds;

  // --- Événements de la mine ---
  // s.ev : événement en cours { id, left, won, n, need, wait }. won : argent gagné pendant l'événement ; n sur need : avancée du joueur.
  const mineEvent = id => byId(C.mineEvents.list, id);
  const earnEvent = (s, x) => { if (s.ev) s.ev.won += x; return earn(s, x); };
  const goldMult = (s, r) => {
    const list = oresAt(s, r);
    return mineEvent('veine').mult * list.reduce((a, o) => a + o.w * o.mult, 0) / list.reduce((a, o) => a + o.w, 0);
  };
  const burstEvent = (s, r, c, ev) => { if (s.ev?.id === 'boum') { const e = mineEvent('boum'); blast(s, r, c, 1, e.dmg, ev, e.share); } };
  // Nombre de blocs du défi, selon la force du joueur et la roche où il se trouve
  const challenge = (s, e) => {
    const hits = Math.ceil(rockHp(s, s.front + 3) / damage(s)), m = byId(C.megas, s.mega);
    return Math.max(2, Math.min(80, Math.round(e.seconds * e.pace * Math.min(6, rateAt(s.up.cadence, s) / hits) * (m ? Math.sqrt(m.w * m.h) : 1))));
  };
  const recent = []; // les derniers événements ne reviennent pas tout de suite
  const startEvent = (s, id) => {
    const pool = C.mineEvents.list.filter(x => !recent.includes(x.id)), e = mineEvent(id) || pool[Math.floor(Math.random() * pool.length)];
    recent.push(e.id); if (recent.length > 3) recent.shift();
    const [a, b] = C.mineEvents.every;
    s.eventIn = a + Math.random() * (b - a);
    s.ev = { id: e.id, left: e.seconds, won: 0, n: 0, need: e.id === 'defi' ? challenge(s, e) : e.taps || 0, wait: 0, from: s.blocks };
    const top = Math.max(0, s.front), each = (rows, f) => { for (let r = top; r < top + rows; r++) if (!isGate(r)) f(r); };
    const soft = (r, c) => { const x = cell(s, r, c); return x && x.hp > 0 && x.t === 'roche' ? x : null; };
    if (e.id === 'minerais') each(8, r => { for (let c = 0; c < C.cols; c++) { const x = soft(r, c); if (x && Math.random() < e.more) { x.t = pickOre(s, r, Math.random()); x.hp *= C.oreHp; } } });
    if (e.id === 'veine') { // deux blocs de large, qui serpentent vers le bas
      let c = Math.floor(Math.random() * (C.cols - 1));
      each(e.rows, r => { for (const z of [c, c + 1]) { const x = soft(r, z); if (x) x.gold = true; } c = Math.max(0, Math.min(C.cols - 2, c + (Math.random() < .5 ? -1 : 1))); });
    }
    return [{ type: 'eventStart', id: e.id, need: s.ev.need }];
  };
  const endEvent = (s, ok) => {
    const { id, won } = s.ev;
    if (id === 'veine') for (const row of s.rows) for (const x of row) delete x.gold;
    s.ev = null;
    return { type: 'eventEnd', id, won, ok };
  };
  // hold : vrai quand le prochain événement doit attendre (un bonus est déjà à l'écran). Ne pas appeler pendant une pause.
  const stepEvent = (s, dt, hold) => {
    if (!s.ev) return !hold && (s.eventIn -= dt) <= 0 ? startEvent(s) : [];
    const e = mineEvent(s.ev.id), ev = [];
    s.ev.left -= dt;
    if (e.id === 'seisme' && (s.ev.wait -= dt) <= 0) {
      s.ev.wait += e.gap;
      for (let r = Math.max(s.top, high(s)); r <= s.front + 3; r++) for (let c = 0; c < C.cols; c++) {
        const x = cell(s, r, c);
        if (x && x.hp > 0 && !isHeart(s, r) && r < wall(s)) { const m = maxHp(s, r, x.t); x.hp = Math.min(x.hp, Math.max(x.hp - m * e.share, m * e.floor)); }
      }
      ev.push({ type: 'quake' });
    }
    if (e.id === 'defi') {
      s.ev.n = Math.min(s.ev.need, s.blocks - s.ev.from);
      if (s.ev.n >= s.ev.need) { const amount = earnEvent(s, giftOf(s, e.gift)); givePower(s, ev); ev.push({ ...endEvent(s, true), amount }); return ev; }
    }
    if (s.ev.left <= 0) ev.push(endEvent(s, !['defi', 'voleur'].includes(e.id)));
    return ev;
  };
  const grabNugget = s => s.ev?.id === 'pluie' ? earnEvent(s, giftOf(s, mineEvent('pluie').gift)) : 0;
  // Un coup sur le voleur. Au dernier, il lâche tout son butin.
  const hitThief = s => {
    if (s.ev?.id !== 'voleur') return null;
    const e = mineEvent('voleur'), last = ++s.ev.n >= s.ev.need, amount = earnEvent(s, giftOf(s, last ? e.gift : e.hit));
    if (last) s.gems += e.gems;
    return { amount, ev: last ? [{ ...endEvent(s, true), amount, gems: e.gems }] : [] };
  };

  // --- Combats contre les gardiens ---
  // s.fight : { id, hp, max, intro, left, at, weak, fakes, move, shut, turn, rock, rockIn, stun }, jamais enregistré.
  // at : colonne de la taupe ; weak et fakes : colonnes des cibles ; rock : { c, in } projectile annoncé ; s.guards[id] : { won, lost }.
  const guardHp = (s, g) => rockHp(s, g.at - 1) * g.hp * Math.max(C.guards.least, 1 - C.guards.tired * (s.guards[g.id]?.lost || 0));
  const moveTarget = (s, g) => {
    const f = s.fight, free = [...Array(C.cols).keys()].filter(c => c !== f.weak), draw = () => free.splice(Math.floor(Math.random() * free.length), 1)[0];
    f.weak = draw(); f.fakes = Array.from({ length: g.fakes || 0 }, draw); f.move = g.move;
  };
  const wake = (s, ev) => {
    const g = guard(s), max = guardHp(s, g);
    if (s.ev) { ev.push({ ...endEvent(s, true), cut: true }); s.eventIn = 10; }
    // Le sol se vide d'un coup, pour laisser courir la taupe.
    for (let c = 0; c < C.cols; c++) if (cell(s, s.front, c)?.hp > 0) breakCell(s, s.front, c, ev);
    s.fight = { id: g.id, hp: max, max, intro: C.guards.intro, left: C.guards.seconds, at: 2, weak: -1, fakes: [], move: 0, shut: 0, turn: g.shield?.[0] || 0, rock: null, rockIn: g.rocks || 0, stun: 0 };
    moveTarget(s, g);
    ev.push({ type: 'guardWake', id: g.id });
  };
  const hurt = (s, d, ev) => { s.fight.hp -= d; if (s.fight.hp <= 0) winFight(s, ev); };
  const hitGuard = (s, c, auto) => {
    const ev = [], g = guard(s), f = s.fight;
    if (!f) { if (!auto || beaten(s, g.id)) wake(s, ev); return ev; } // le minage auto ne réveille qu'un gardien déjà vaincu
    if (f.intro > 0 || f.stun > 0) return ev;
    f.at = c;
    const r = g.at - 1;
    if (f.shut > 0) return [{ type: 'clang', r, c }];
    const good = area(s, r, c).some(([, z]) => z === f.weak), isCrit = Math.random() < crit(s), d = damage(s) * (isCrit ? C.critMult : 1) * (good ? C.guards.weak : 1);
    if (isCrit) s.crits++;
    ev.push({ type: 'guardHit', r, c: good ? f.weak : c, d, crit: isCrit, good });
    hurt(s, d, ev);
    return ev;
  };
  const winFight = (s, ev) => {
    const g = guard(s), r = g.at - 1, first = !beaten(s, g.id), amount = earn(s, giftOf(s, C.guards.gift));
    s.fight = null; s.guards[g.id] = { won: beaten(s, g.id) + 1, lost: 0 };
    if (first) { s.gems += g.gems; s.fam.free += C.guards.eggs; }
    ev.push({ type: 'guardWin', id: g.id, r, first, amount });
    for (const p of C.powers) s.stock[p.id] = Math.min(9, s.stock[p.id] + 1);
    for (let c = 0; c < C.cols; c++) breakCell(s, r, c, ev);
  };
  // Le temps du combat. Renvoie les événements, comme un coup de pioche. Ne pas appeler pendant une pause.
  const stepFight = (s, dt) => {
    const f = s.fight, ev = [], G = C.guards;
    if (!f) return ev;
    if (f.intro > 0) { f.intro -= dt; return ev; }
    const g = guard(s);
    f.left -= dt; f.stun = Math.max(0, f.stun - dt);
    if (g.shield && (f.turn -= dt) <= 0) {
      if (f.shut > 0) { f.shut = 0; f.turn = g.shield[0]; moveTarget(s, g); } else { f.shut = f.turn = g.shield[1]; ev.push({ type: 'guardShut' }); }
    }
    if (!f.shut && (f.move -= dt) <= 0) moveTarget(s, g);
    if (f.rock && (f.rock.in -= dt) <= 0) {
      const { c } = f.rock, got = c === f.at;
      f.rock = null; if (got) f.stun = G.stun;
      ev.push({ type: 'slam', r: g.at - 2, c, got });
    }
    if (g.rocks && (f.rockIn -= dt) <= 0) { f.rockIn = g.rocks; f.rock = { c: f.at, in: G.warn }; ev.push({ type: 'throw' }); }
    if (f.left <= 0) {
      const life = f.hp / f.max, had = s.guards[g.id] || { won: 0, lost: 0 };
      s.guards[g.id] = { ...had, lost: had.lost + 1 }; s.fight = null;
      ev.push({ type: 'guardLose', id: g.id, life, amount: earn(s, giftOf(s, G.comfort) * Math.max(.2, 1 - life)) });
    }
    return ev;
  };

  // --- Bonus attrapés à l'écran ---
  const catchEvent = (s, id) => {
    const e = byId(C.events.list, id), ev = [];
    s.stats.caught++;
    if (e.duration) { s.active[id] = e.duration; return { text: e.text, ev }; }
    const amount = earn(s, giftOf(s, C.events.gift));
    givePower(s, ev);
    return { amount, ev };
  };

  // --- Temps ---
  const tick = (s, dt) => {
    if (!(dt > 0)) return 0;
    // La pièce (x2) ne compte que pour sa durée restante, même si l'onglet dormait.
    const coin = Math.min(dt, s.active.piece || 0);
    const got = basePassive(s) * (dt + coin);
    earn(s, got);
    s.time += dt;
    for (let r = Math.max(s.top, high(s)); r <= s.front + 1; r++) for (let c = 0; c < C.cols; c++) { // le magma découvert refroidit
      const x = cell(s, r, c);
      if (x && x.t === 'magma' && exposed(s, r, c)) x.h = Math.max(0, (x.h ?? C.heatSeconds) - dt);
    }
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

  // Première rencontre avec une surprise : renvoyée une seule fois par joueur.
  const unseen = s => (layer(s, s.front + 1).sp || []).map(id => byId(C.specials, id)).find(x => !s.seen[x.id]);
  const discover = s => { const x = unseen(s); if (x) s.seen[x.id] = true; return x || null; };

  // --- Rebirth et boutique de gemmes ---
  const R = C.rebirth;
  const gemsFor = (s, d = depth(s)) => d < R.depth ? 0 : Math.floor(world(s).gems * R.gems * ((d - R.from) / 25) ** R.power + 1e-9);
  const nextGem = s => { const now = gemsFor(s); let n = Math.max(depth(s) + 1, R.depth); while (gemsFor(s, n) <= now) n++; return n; }; // profondeur de la prochaine gemme
  // Part de la cadence donnée par le minage auto, 0 tant qu'il n'est pas acheté
  const autoShare = (s, n = s.perks.auto) => n ? C.auto.base + n * byId(C.perks, 'auto').step : 0;
  const perkCost = (s, id) => { const p = byId(C.perks, id); return s.perks[id] >= p.max ? null : p.cost * (s.perks[id] + 1); };
  const buyPerk = (s, id) => {
    const cost = perkCost(s, id);
    if (cost === null || s.gems < cost) return false;
    s.gems -= cost; s.perks[id]++;
    return true;
  };
  // --- Diamants bleus et cosmétiques (kind : « skins » ou « picks ») ---
  const buyBlue = (s, n) => {
    if (!(n >= 1) || s.gems < n * C.blueRate) return false;
    s.gems -= n * C.blueRate; s.blue += n;
    return true;
  };
  // Achat en argent réel : chaque reçu (token) ne donne ses diamants qu'une fois. Renvoie les diamants reçus.
  const creditPack = (s, id, token, quantity = 1) => {
    const p = byId(C.store.packs, id);
    if (!p || !token || s.paid.includes(token)) return 0;
    const n = p.blue * Math.max(1, Math.floor(quantity));
    s.blue += n; s.paid = [...s.paid, token].slice(-50);
    return n;
  };
  // Vidéos récompensées. s.ads : { day, n }, date de la dernière vidéo et nombre de vidéos ce jour-là.
  const adsLeft = (s, today) => s.ads.day === today ? Math.max(0, C.store.ad.perDay - s.ads.n) : C.store.ad.perDay;
  const rewardAd = (s, today) => {
    if (!adsLeft(s, today)) return 0;
    s.ads = { day: today, n: s.ads.day === today ? s.ads.n + 1 : 1 }; s.blue += C.store.ad.blue;
    return C.store.ad.blue;
  };
  const wear = (s, kind, id) => { // achète si besoin, puis équipe
    const x = byId(C[kind], id);
    if (!x) return null;
    const fresh = !s.own[kind][id];
    if (fresh) { if (x.bones || x.gift || s.blue < x.cost) return null; s.blue -= x.cost; s.own[kind][id] = true; }
    s.wear[kind] = id;
    return fresh ? 'bought' : 'worn';
  };
  const wearMega = (s, id) => { // achète si besoin, puis équipe ; reprendre la même la range
    const m = byId(C.megas, id);
    if (!m) return null;
    const fresh = !s.megas[id];
    if (fresh) { if (s.gems < m.cost) return null; s.gems -= m.cost; s.megas[id] = true; }
    s.mega = !fresh && s.mega === id ? null : id;
    return fresh ? 'bought' : 'worn';
  };
  const look = s => ({ skin: byId(C.skins, s.wear.skins), pick: byId(C.picks, s.wear.picks) });
  // Ce qui survit à un rebirth
  const KEEP = ['gems', 'perks', 'blue', 'paid', 'ads', 'bonusIn', 'eventIn', 'own', 'wear', 'megas', 'mega', 'bones', 'fam', 'ended', 'world', 'parked', 'runs', 'best', 'seen', 'stats', 'guards', 'feats', 'quest', 'login', 'goal',
    'sound', 'auto', 'time', 'blocks', 'crits', 'powersUsed', 'earned'];
  const rebirth = s => {
    const n = gemsFor(s);
    if (!n) return null;
    const f = newState();
    for (const k of KEEP) f[k] = s[k];
    f.gems += n; f.runs++;
    if (f.runs === 1) f.fam.free++; // premier œuf offert, pour découvrir la roue
    f.up.pioche = perk(f, 'depart');
    ensureRows(f);
    return f;
  };

  // --- Voyage entre les mondes ---
  // Ce qui appartient à un monde : mis en pause quand on le quitte, repris tel quel au retour.
  const RUN = ['money', 'up', 'gen', 'stock', 'active', 'cool', 'seed', 'top', 'front', 'rows', 'best', 'goal', 'chain', 'slip', 'ended', 'lastSeen'];
  const pick = s => Object.fromEntries(RUN.map(k => [k, s[k]]));
  // La partie sur un monde, en cours ou en pause. null si le joueur n'y est jamais allé.
  const visit = (s, id) => id === s.world ? s : s.parked[id] || null;
  const unlocked = (s, id) => {
    const w = byId(C.worlds, id), before = w?.after && visit(s, w.after);
    return !!w && (!w.after || !!visit(s, id) || !!before && (before.ended > 0 || before.best >= byId(C.worlds, w.after).heart.depth));
  };
  // Les générateurs du monde retrouvé ont travaillé pendant l'absence, comme hors connexion. Renvoie { away, amount, first } ou null.
  const travel = (s, id, now) => {
    if (id === s.world || !unlocked(s, id)) return null;
    const next = s.parked[id], here = s.world;
    s.parked[here] = { ...pick(s), lastSeen: now }; delete s.parked[id];
    s.world = id; s.ev = null; s.fight = null;
    Object.assign(s, next || { ...pick(newState()), lastSeen: now });
    if (!next) s.up.pioche = perk(s, 'depart');
    ensureRows(s);
    return { ...offline(s, now), first: !next };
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
    { text: 'Fais ton premier rebirth', need: 1, have: s => s.runs },
  ];
  const moonGoals = [
    { text: 'Saute : casse 3 blocs au-dessus de toi', need: 3, have: s => s.stats.jumps },
    { text: 'Descends à 10 m sur la Lune', need: 10, have: s => s.best },
  ];
  const goal = s => {
    if (s.world === 'lune') {
      const need = (s.goal - moonGoals.length + 1) * 25;
      return moonGoals[s.goal] || { text: `Descends à ${need} m sur la Lune`, need, have: x => x.best };
    }
    if (s.goal < goals.length) return goals[s.goal];
    const need = 125 + (s.goal - goals.length) * 25;
    return { text: `Descends à ${need} m`, need, have: x => x.best };
  };
  const checkGoal = s => {
    const g = goal(s);
    if (g.have(s) < g.need) return null;
    s.goal++;
    return { text: g.text, reward: earn(s, rockValue(depth(s)) * 12 * tradeAt(s.up.negoce) * gainPerk(s) + basePassive(s) * 10) };
  };

  // --- Quête du jour et succès ---
  const stat = (s, id) => id === 'best' ? visit(s, 'terre')?.best ?? 0 : id === 'moon' ? visit(s, 'lune')?.best ?? 0
    : id === 'powers' ? s.powersUsed
    : id === 'found' ? C.specials.filter(x => s.seen[x.id]).length
    : id === 'looks' ? ['skins', 'picks'].reduce((a, k) => a + C[k].filter(x => x.cost && s.own[k][x.id]).length, 0)
    : id === 'guards' ? C.guards.list.filter(g => beaten(s, g.id)).length : id === 'skeletons' ? skeletons(s) : id === 'pets' ? Object.keys(s.fam.own).length : s.stats[id] ?? s[id];
  const questInfo = s => {
    const q = byId(C.daily.list, s.quest.id), have = Math.max(0, Math.min(q.need, stat(s, q.id) - s.quest.base));
    return { ...q, have, done: have >= q.need, claimed: s.quest.claimed };
  };
  const claimQuest = s => {
    const q = questInfo(s);
    if (!q.done || q.claimed) return 0;
    s.quest.claimed = true; s.stats.days++; s.gems += C.daily.gems;
    return C.daily.gems;
  };
  // today : date locale « AAAA-MM-JJ ». Renvoie les gemmes d'une quête finie la veille mais pas encore récupérée.
  const daily = (s, today) => {
    if (s.quest?.day === today) return 0;
    const late = s.quest ? claimQuest(s) : 0, pool = C.daily.list.filter(q => q.from <= stat(s, 'best') && q.id !== s.quest?.id);
    const n = [...today].reduce((h, c) => Math.imul(h, 31) + c.charCodeAt(0) | 0, 7), q = pool[Math.floor(rnd(n, 1, 1, 1) * pool.length)];
    s.quest = { day: today, id: q.id, base: stat(s, q.id), claimed: false };
    return late;
  };
  // --- Cadeaux de connexion ---
  // s.login : { day, n }, date du dernier cadeau reçu et nombre de cadeaux reçus depuis le début.
  const loginReady = (s, today) => {
    if (s.login.day > today) s.login.day = today; // horloge du téléphone reculée : on n'attend pas plus que demain
    return s.login.day !== today;
  };
  // Les 7 cadeaux de la série en cours. money est calculé à la profondeur actuelle.
  const loginDays = (s, today) => {
    const ready = loginReady(s, today), len = C.login.days.length, at = ready ? s.login.n % len : (s.login.n - 1) % len;
    return C.login.days.map((d, i) => ({ ...d, day: i + 1, money: d.money ? giftOf(s, d.money) : 0, got: i < at || (i === at && !ready), now: i === at && ready }));
  };
  const claimLogin = (s, today) => {
    const d = loginDays(s, today).find(x => x.now);
    if (!d) return null;
    if (d.money) earn(s, d.money);
    s.gems += d.gems || 0; s.fam.free += d.eggs || 0;
    for (const id in d.stock) s.stock[id] = Math.min(9, s.stock[id] + d.stock[id]);
    s.login = { day: today, n: s.login.n + 1 };
    return d;
  };
  const feat = (s, id) => {
    const f = byId(C.feats, id), i = s.feats[id], last = i >= f.tiers.length, [need, gems] = f.tiers[last ? i - 1 : i];
    return { ...f, tier: i, need, gems, have: Math.min(need, stat(s, f.stat)), over: last, done: !last && stat(s, f.stat) >= need };
  };
  const claimFeat = (s, id) => { const f = feat(s, id); if (!f.done) return 0; s.feats[id]++; s.gems += f.gems; return f.gems; };
  const rewards = s => C.feats.filter(f => feat(s, f.id).done).length + (s.quest && questInfo(s).done && !s.quest.claimed ? 1 : 0);

  // --- Sauvegarde : tout est revalidé, un code abîmé ou trafiqué ne casse pas le jeu ---
  const save = s => JSON.stringify({ ...s, lastSeen: Date.now() });
  const num = (x, def, max = 1e300) => Number.isFinite(x) && x >= 0 ? Math.min(x, max) : def;
  const TYPES = new Set(['roche', 'coffre', 'fossile', 'oeuf', ...C.ores.map(o => o.id), ...C.specials.map(x => x.id)]);
  // Relit dans « s » la partie d'un monde (champs RUN). Les bonus permanents de « s » doivent déjà être chargés.
  const loadRun = (s, d, fresh) => { // fresh : partie d'avant les surprises
    s.money = num(d.money, 0); s.lastSeen = num(d.lastSeen, Date.now());
    for (const k of ['best', 'goal', 'top', 'ended']) s[k] = Math.floor(num(d[k], 0, 1e9));
    if (Number.isInteger(d.seed)) s.seed = d.seed | 0;
    if (Number.isInteger(d.front)) s.front = Math.max(-1, Math.min(d.front, 5000));
    s.chain = Math.floor(num(d.chain, 0, 1e6)); s.slip = Math.floor(num(d.slip, 0, slack(s)));
    for (const u of C.upgrades) s.up[u.id] = Math.floor(Math.min(num(d.up?.[u.id], 0, 5000), u.max));
    for (const g of C.generators) s.gen[g.id] = Math.floor(num(d.gen?.[g.id], 0, 4000));
    for (const p of C.powers) {
      s.stock[p.id] = Math.floor(num(d.stock?.[p.id], 0, 9));
      s.active[p.id] = num(d.active?.[p.id], 0, p.duration); s.cool[p.id] = num(d.cool?.[p.id], 0, p.cooldown);
    }
    for (const e of C.events.list) if (e.duration) s.active[e.id] = num(d.active?.[e.id], 0, e.duration);
    const ok = Array.isArray(d.rows) && s.top <= s.front + 1 && s.top + d.rows.length > s.front && d.rows.length < 40 &&
      d.rows.every(r => Array.isArray(r) && r.length === C.cols && r.every(x => x && TYPES.has(x.t) && (x.hp === null || Number.isFinite(x.hp))));
    if (ok) s.rows = d.rows.map(r => r.map(x => ({ t: x.t === 'oeuf' ? 'roche' : x.t, hp: x.hp, ...(Number.isFinite(x.h) ? { h: num(x.h, 0, C.heatSeconds) } : {}) })));
    if (ok && fresh) s.rows.length = Math.min(s.rows.length, s.front + 2 - s.top); // on ajoute les surprises sous la taupe
    if (!ok) { // carte illisible : on la régénère à la même profondeur
      s.top = Math.max(0, s.front); s.rows = [];
      if (s.front >= 0) { s.rows.push(makeRow(s, s.front)); s.rows[0].forEach(x => x.hp = 0); }
    }
    s.rows.forEach((row, i) => row.forEach(x => { if (x.hp > 0) x.hp = Math.min(x.hp, maxHp(s, s.top + i, x.t)); })); // roche adoucie depuis la sauvegarde
    s.best = Math.max(s.best, depth(s));
    ensureRows(s);
  };
  const load = text => {
    const d = JSON.parse(text);
    if (!d || typeof d !== 'object' || d.v !== 1) throw new Error('format');
    const s = newState();
    for (const k of ['earned', 'time']) s[k] = num(d[k], 0);
    for (const k of ['blocks', 'crits', 'powersUsed', 'runs']) s[k] = Math.floor(num(d[k], 0, 1e9));
    s.sound = d.sound !== false; s.auto = d.auto !== false;
    // Avant la boutique, le rebirth donnait des « éclats » : ils deviennent des gemmes à dépenser.
    s.gems = Math.floor(num(d.gems ?? d.shards, 0, 1e9));
    for (const k in s.stats) s.stats[k] = Math.floor(num(d.stats?.[k], 0, 1e9));
    if (!d.stats) s.stats.gens = C.generators.reduce((a, g) => a + Math.floor(num(d.gen?.[g.id], 0, 4000)), 0); // partie d'avant les succès
    for (const f of C.feats) s.feats[f.id] = Math.floor(num(d.feats?.[f.id], 0, f.tiers.length));
    if (/^\d{4}-\d\d-\d\d$/.test(d.quest?.day) && byId(C.daily.list, d.quest.id)) s.quest = { day: d.quest.day, id: d.quest.id, base: num(d.quest.base, 0, 1e9), claimed: d.quest.claimed === true };
    if (/^\d{4}-\d\d-\d\d$/.test(d.login?.day)) s.login = { day: d.login.day, n: Math.floor(num(d.login.n, 0, 1e6)) };
    if (Array.isArray(d.paid)) s.paid = d.paid.filter(t => typeof t === 'string').slice(-50);
    if (/^\d{4}-\d\d-\d\d$/.test(d.ads?.day)) s.ads = { day: d.ads.day, n: Math.floor(num(d.ads.n, 0, 1e6)) };
    s.blue = Math.floor(num(d.blue, 0, 1e9)); s.bonusIn = num(d.bonusIn, C.events.first, C.events.every[1]);
    s.eventIn = num(d.eventIn, C.mineEvents.first, C.mineEvents.every[1]); // un événement en cours n'est pas repris
    for (const kind of ['skins', 'picks']) for (const x of C[kind]) {
      if (d.own?.[kind]?.[x.id] === true) s.own[kind][x.id] = true;
      if (d.wear?.[kind] === x.id && s.own[kind][x.id]) s.wear[kind] = x.id;
    }
    if (d.fam) {
      for (const p of C.pets.list) { const lv = Math.floor(num(d.fam.own?.[p.id], 0, C.pets.maxLevel)); if (lv) s.fam.own[p.id] = lv; }
      for (const p of C.pets.list) if (d.fam.on?.[p.role] === p.id && s.fam.own[p.id]) s.fam.on[p.role] = p.id;
      s.fam.free = Math.floor(num(d.fam.free, 0, 1e6)); s.fam.dry = Math.floor(num(d.fam.dry, 0, C.pets.sure - 1));
    } else { // partie d'avant la roue : chaque compagnon devient un familier au moins aussi fort, l'œuf en route est offert
      for (const p of C.pets.list) if (p.was && d.pets?.[p.was] === true) { s.fam.own[p.id] = 1; s.fam.on[p.role] = p.id; } // la liste va du plus faible au plus fort
      s.fam.free = (s.runs > 0 ? 1 : 0) + (d.egg?.id ? 1 : 0);
    }
    for (const f of C.fossils.list) s.bones[f.id] = s.bones[f.id].map((_, i) => d.bones?.[f.id]?.[i] === true);
    for (const x of C.skins) if (x.bones) { if (skeletons(s) >= x.bones) s.own.skins[x.id] = true; else { delete s.own.skins[x.id]; if (s.wear.skins === x.id) s.wear.skins = 'base'; } }
    for (const m of C.megas) if (d.megas?.[m.id] === true) s.megas[m.id] = true;
    s.mega = s.megas[d.mega] ? d.mega : null;
    for (const p of C.perks) s.perks[p.id] = Math.floor(Math.min(num(d.perks?.[p.id], 0, 1e6), p.max));
    for (const x of C.specials) if (d.seen?.[x.id] === true) s.seen[x.id] = true;
    for (const g of C.guards.list) { const x = d.guards?.[g.id], won = Math.floor(num(x?.won, 0, 1e6)), lost = Math.floor(num(x?.lost, 0, 1e6)); if (won || lost) s.guards[g.id] = { won, lost }; }
    if (byId(C.worlds, d.world)) s.world = d.world; // partie d'avant la Lune : on est sur Terre
    loadRun(s, d, !d.seen);
    for (const w of C.worlds) if (w.id !== s.world && d.parked?.[w.id] && typeof d.parked[w.id] === 'object') {
      const run = { ...s, ...pick(newState()), world: w.id };
      loadRun(run, d.parked[w.id]); s.parked[w.id] = pick(run);
    }
    return s;
  };

  const create = () => { const s = newState(); ensureRows(s); return s; };
  return { C, byId, create, load, save, layer, layerIndex, isGate, rockValue, maxHp, cell, isEmpty, lost, overhead, exposed, damage, damageAt, hitRate, rateAt,
    crit, critAt, tradeAt, gain, mileMult, genRate, passive, basePassive, depth, upgradeQuote, genQuote, buyUpgrade, buyGen, genVisible, hit,
    powerCost, canPower, usePower, catchEvent, mineEvent, startEvent, stepEvent, grabNugget, hitThief, guard, beaten, stepFight, tick, offline, gemsFor, autoShare, perkCost, buyPerk, nextGem, buyBlue, creditPack, adsLeft, rewardAd, wear, wearMega, area, burn, chainMult, complete, skeletons, look, isHeart, slack, petValue, canEgg, openEgg, wearPet, rebirth, world, visit, unlocked, travel, goal, checkGoal, daily, questInfo, claimQuest, loginReady, loginDays, claimLogin, feat, claimFeat, rewards, heat, unseen, discover, rnd };
})();
if (typeof module !== 'undefined') module.exports = Core;
