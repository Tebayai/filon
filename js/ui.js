// Entrées, panneaux, sauvegarde et boucle principale.
{
  const C = CONFIG, $ = id => document.getElementById(id);
  const icon = id => `<svg aria-hidden="true"><use href="#i-${id}"/></svg>`;
  const SUFFIX = ['', 'k', 'M', 'Md', 'T', 'P', 'E', 'Z', 'Y'];
  const fmt = n => {
    if (n < 10 && n % 1 > .04) return n.toFixed(1).replace('.', ',');
    if (n < 1000) return String(Math.floor(n + 1e-6));
    let i = Math.floor(Math.log10(n) / 3), v = n / 1000 ** i;
    if (v >= 999.5) { v /= 1000; i++; }
    if (i >= SUFFIX.length) return n.toExponential(2).replace('.', ',');
    return (v < 10 ? v.toFixed(2) : v < 100 ? v.toFixed(1) : v.toFixed(0)).replace('.', ',') + ' ' + SUFFIX[i];
  };
  const pct = n => `${Math.round(n * 100)} %`;
  const span = s => s >= 3600 ? `${Math.floor(s / 3600)} h ${Math.floor(s % 3600 / 60)} min` : s >= 60 ? `${Math.floor(s / 60)} min` : `${Math.floor(s)} s`;
  const app = window.Capacitor?.Plugins?.App; // seulement dans l'application Android
  const market = window.Capacitor?.Plugins?.Boutique; // achats et vidéos : android/.../BoutiquePlugin.java
  const about = sp => sp.text.replace('{n}', sp.id === 'alien' ? C.alien.taps : C.drill); // texte d'une surprise
  // N'écrivent que ce qui change : l'interface est rafraîchie 10 fois par seconde.
  const set = (el, v) => { if (el.textContent !== v) el.textContent = v; };
  const attr = (el, k, v) => { if (el.getAttribute(k) !== String(v)) el.setAttribute(k, v); };
  const hide = (el, v) => { if (el.hidden !== v) el.hidden = v; };

  let S, want = 1, pointer = null, keyAim = null, keyDig = false, target = null, acc = 0, idle = 0, robot = false, storageOk = true;

  // --- Sauvegarde ---
  const persist = () => { if (!S) return; S.lastSeen = Date.now(); try { localStorage.setItem(C.saveKey, Core.save(S)); storageOk = true; } catch { storageOk = false; } };
  const toCode = () => btoa(Core.save(S));
  const fromCode = t => Core.load(atob(t.trim()));

  // --- Panneaux ---
  const row = (id, name) => `<button class="item" data-id="${id}">${icon(id)}<span><strong><span>${name}</span><span class="lv num"></span></strong><span class="fx"></span></span><span class="buy"><em></em><span class="price num"></span><small></small></span></button>`;
  $('upList').innerHTML = C.upgrades.map(u => row(u.id, u.name)).join('') +
    `<button class="item pres" id="presBtn">${icon('boutique')}<span><strong>Boutique</strong><span class="fx"></span></span><span class="buy">Voir</span></button>`;
  $('genList').innerHTML = C.generators.map(x => row(x.id, x.name).replace('</span></span><span class="buy">', '</span><span class="bar"><i></i></span></span><span class="buy">')).join('') + '<div class="lock" id="genLock"></div>';
  $('powers').innerHTML = C.powers.map((p, i) => `<button class="pow" data-id="${p.id}" title="${p.desc} (touche ${i + 1})"><span class="cd"></span><span class="stock"></span>${icon(p.id)}<strong>${p.name}</strong><span class="cost num"></span></button>`).join('') +
    `<button class="pow" id="autoBtn" title="La taupe creuse seule quand tu ne joues pas (touche 3)" hidden>${icon('auto')}<strong>Auto</strong><span class="cost"></span></button>`;
  document.querySelectorAll('.qty').forEach(q => { q.innerHTML = [1, 10, 'max'].map(n => `<button data-n="${n}">${n === 'max' ? 'Max' : 'x' + n}</button>`).join(''); });
  const parts = el => ({ el, lv: el.querySelector('.lv'), fx: el.querySelector('.fx'), price: el.querySelector('.price'), small: el.querySelector('small'), em: el.querySelector('em'), bar: el.querySelector('.bar i') });
  const upRows = C.upgrades.map(u => ({ u, ...parts($('upList').querySelector(`[data-id=${u.id}]`)) }));
  const genRows = C.generators.map(x => ({ x, ...parts($('genList').querySelector(`[data-id=${x.id}]`)) }));
  const powEls = C.powers.map(p => { const el = $('powers').querySelector(`[data-id=${p.id}]`); return { p, el, cd: el.querySelector('.cd'), stock: el.querySelector('.stock'), cost: el.querySelector('.cost') }; });

  const effect = {
    pioche: n => fmt(Core.damageAt(S, n)), cadence: n => `${Core.rateAt(n, S).toFixed(1).replace('.', ',')}/s`,
    chance: n => pct(Core.critAt(n)), negoce: n => `x${fmt(Core.tradeAt(n))}`,
  };
  const priceTag = (o, q) => {
    const ok = q.n > 0 && S.money >= q.cost;
    o.el.classList.toggle('ok', ok); attr(o.el, 'aria-disabled', !ok);
    set(o.price, q.n ? fmt(q.cost) : 'Max'); set(o.small, q.n > 1 ? `x${q.n}` : '');
    o.em.style.transform = `scaleX(${q.n ? Math.min(1, S.money / q.cost) : 0})`;
    return ok;
  };
  // Pendant un combat, le même bandeau montre la vie du gardien et le chrono
  const refreshFight = (el, f) => {
    const g = Core.guard(S), life = Math.max(0, f.hp / f.max);
    if (el.dataset.id !== g.id) { el.dataset.id = g.id; el.style.setProperty('--c', g.c); $('eventIcon').innerHTML = icon('gardien'); }
    set($('eventName'), `${g.name} : ${Math.ceil(life * 100)} %`);
    set($('eventText'), f.stun > 0 ? 'Assommée ! Une seconde…' : f.shut > 0 ? 'Il se protège, attends…' : f.rock ? 'Attention, change de place !' : g.text);
    set($('eventNum'), `${Math.ceil(f.left)} s`);
    el.querySelector('.fill').style.transform = `scaleX(${life})`; el.classList.toggle('late', f.left < 6);
  };
  // Bandeau de l'événement en cours, à la place de l'objectif
  const refreshEvent = () => {
    const el = $('event'), v = S.ev, f = S.fight; hide($('goal'), !!(v || f)); hide(el, !(v || f));
    if (f) return refreshFight(el, f);
    if (!v) return;
    const e = Core.mineEvent(v.id);
    if (el.dataset.id !== v.id) { el.dataset.id = v.id; el.style.setProperty('--c', e.c); $('eventIcon').innerHTML = icon(e.icon); set($('eventName'), e.name); }
    set($('eventText'), e.text.replace('{n}', v.need));
    set($('eventNum'), v.need ? `${v.n} / ${v.need}` : `${Math.ceil(v.left)} s`);
    el.querySelector('.fill').style.transform = `scaleX(${Math.max(0, v.left / e.seconds)})`;
    el.classList.toggle('late', v.left < 4);
  };
  const newWorld = () => C.worlds.find(w => Core.unlocked(S, w.id) && !Core.visit(S, w.id)); // monde ouvert, pas encore visité
  const refresh = () => {
    set($('money'), fmt(S.money)); set($('persec'), `+${fmt(Core.passive(S))} / s`);
    document.querySelector('.cash').classList.toggle('boost', S.active.piece > 0);
    const on = C.events.list.filter(e => S.active[e.id] > 0), key = on.map(e => e.id).join();
    if ($('boosts').dataset.key !== key) { $('boosts').dataset.key = key; $('boosts').innerHTML = on.map(e => `<span>${icon('ev-' + e.id)}<b></b></span>`).join(''); }
    on.forEach((e, i) => set($('boosts').children[i].lastChild, `${e.id === 'piece' ? 'Gains' : 'Cadence'} x${e.mult} : ${Math.ceil(S.active[e.id])} s`));
    set($('depth'), `${Core.depth(S)} m`); set($('layer'), Core.layer(S, S.front + 1).name);
    attr($('worldIcon'), 'href', S.world === 'lune' ? '#i-lune' : '#i-monde');
    $('mapBtn').classList.toggle('dot', !!newWorld());
    const o = Core.goal(S), have = Math.min(o.have(S), o.need);
    refreshEvent();
    set($('goalText'), o.text); set($('goalNum'), `${have} / ${o.need}`);
    document.querySelector('#goal .fill').style.transform = `scaleX(${have / o.need})`;

    const auto = $('autoBtn'); hide(auto, !S.perks.auto); $('powers').classList.toggle('three', !auto.hidden);
    auto.classList.toggle('on', S.auto); attr(auto, 'aria-pressed', S.auto); attr(auto, 'aria-label', 'Minage auto'); set(auto.lastChild, S.auto ? 'Activé' : 'Coupé');

    let any = false;
    for (const r of upRows) {
      const q = Core.upgradeQuote(S, r.u.id, want), n = S.up[r.u.id];
      any = priceTag(r, q) || any;
      set(r.lv, `Niv. ${n}`); set(r.fx, q.n ? `${effect[r.u.id](n)} → ${effect[r.u.id](n + q.n)}` : effect[r.u.id](n));
    }
    $('tab-up').classList.toggle('dot', any);
    any = false; let next = null;
    for (const r of genRows) {
      const n = S.gen[r.x.id], vis = Core.genVisible(S, r.x);
      hide(r.el, !vis); r.el.style.display = vis ? '' : 'none';
      if (!vis) { next ??= r.x; continue; }
      const q = Core.genQuote(S, r.x.id, want);
      any = priceTag(r, q) || any;
      const to = C.milestones.find(m => m > n), from = [...C.milestones].reverse().find(m => m <= n) || 0;
      set(r.lv, String(n));
      set(r.fx, `+${fmt(n ? Core.genRate(S, r.x) : Core.genRate(S, r.x, 1))}/s${to && n ? `, x2 à ${to}` : ''}`);
      r.bar.style.transform = `scaleX(${to ? (n - from) / (to - from) : 1})`;
    }
    $('tab-gen').classList.toggle('dot', any);
    $('genLock').style.display = next ? '' : 'none';
    if (next) set($('genLock'), `${next.name} : à découvrir à ${next.from} m`);
    const sh = Core.gemsFor(S);
    set($('presBtn').querySelector('.fx'), sh ? `Rebirth : +${fmt(sh)} gemmes` : `Rebirth à ${C.rebirth.depth} m`);
    $('shopBtn').classList.toggle('dot', C.perks.some(p => { const k = Core.perkCost(S, p.id); return k !== null && k <= S.gems; }));

    $('questBtn').classList.toggle('dot', Core.rewards(S) + S.fam.free > 0 || Core.loginReady(S, today()));
    for (const { p, el, cd, stock, cost } of powEls) {
      const a = S.active[p.id] || 0, k = S.cool[p.id] || 0, ok = Core.canPower(S, p.id);
      el.classList.toggle('ok', ok && !a); el.classList.toggle('on', a > 0); el.classList.toggle('wait', a > 0 || k > 0); attr(el, 'aria-disabled', !ok);
      set(stock, S.stock[p.id] ? String(S.stock[p.id]) : '');
      set(cost, a ? `${Math.ceil(a)} s` : k ? `${Math.ceil(k)} s` : S.stock[p.id] ? 'Gratuit' : fmt(Core.powerCost(S, p.id)));
      cd.style.transform = `scaleY(${a ? 0 : k / p.cooldown})`;
    }
  };

  // --- Messages ---
  const toast = (title, sub, big) => {
    if ($('disc') || Core.unseen(S)) return void setTimeout(toast, 800, title, sub, big); // une découverte passe d'abord, seule
    const el = document.createElement('div'); el.className = 'toast' + (big ? ' big' : ''); el.textContent = title;
    if (sub) { const s = document.createElement('small'); s.textContent = sub; el.append(s); }
    $('toasts').append(el); const all = $('toasts').querySelectorAll('.toast'); if (all.length > 2) all[0].remove();
    setTimeout(() => el.remove(), big ? 2600 : 1900);
  };

  // Grande carte au moment d'une découverte. Elle couvre la zone déjà creusée et ne bloque pas le jeu.
  const card = (small, title, text, paint) => {
    if ($('disc')) return void setTimeout(card, 800, small, title, text, paint); // une carte à la fois
    const el = document.createElement('div'); el.id = 'disc';
    el.innerHTML = '<canvas></canvas><div><small></small><b></b><span></span></div>';
    el.querySelector('small').textContent = small; el.querySelector('b').textContent = title; el.querySelector('span').textContent = text;
    paint(el.querySelector('canvas'));
    $('toasts').prepend(el); setTimeout(() => el.remove(), 6000);
    View.flash(); View.shake(14); Sound.play('discover'); persist();
  };

  const reveal = sp => card('Découverte !', sp.name, about(sp), el => View.portrait(el, sp.id));

  // --- Effets des événements du jeu ---
  const times = n => `x${String(n).replace('.', ',')}`;
  const GLOW = { feu: '#FF9A2E', glace: '#E4F8FF', foudre: '#FFE27A' };
  const show = ev => {
    const glow = (Core.byId(C.megas, S.mega)?.fx || []).map(f => GLOW[f]);
    const won = ev.find(e => e.type === 'guardWin')?.r; // la prime du gardien remplace le gain de chaque bloc
    const heard = new Set(), play = (n, arg) => { if (!heard.has(n)) { heard.add(n); Sound.play(n, arg); } }; // une méga pioche casse plusieurs blocs : un seul son de chaque
    for (const e of ev) {
      if (e.type === 'hit') {
        View.burst(e.r, e.c, Core.layer(S, e.r).c, e.crit ? 7 : 2); for (const f of glow) View.burst(e.r, e.c, f, 1, 1.4);
        if (e.crit) { View.text(e.r, e.c, `${fmt(e.d)} !`, '#FF7A80', 20); View.shake(5); }
        play(e.crit ? 'crit' : 'hit');
      } else if (e.type === 'break') {
        const o = Core.byId(C.ores, e.t), sp = Core.byId(C.specials, e.t), rich = o || sp || e.t === 'coffre';
        View.burst(e.r, e.c, Core.layer(S, e.r).c, 9); if (rich) View.burst(e.r, e.c, o ? o.c : '#FFC531', 12, 1.3);
        if (e.r !== won) View.text(e.r, e.c, `+${fmt(e.amount)}`, rich ? '#FFC531' : '#fff', rich ? 23 : 17, rich ? 1 : .7);
        if (e.t === 'coffre') { toast('Coffre trouvé', `+${fmt(e.amount)}`); play('win'); } else play(e.t === 'givre' ? 'ice' : o ? 'ore' : 'rock', S.chain);
      } else if (e.type === 'chain') {
        if (e.up) { View.text(e.r - 1.1, e.c, `Chaîne ${times(e.mult)} !`, '#FFC531', 28, 1.3); View.shake(6); play('turbo'); }
      } else if (e.type === 'chainLost') {
        if (e.mult > 1) { View.text(e.r - 1.1, e.c, 'Chaîne perdue', '#fff', 20, 1); play('drop'); }
      } else if (e.type === 'bone') {
        const f = Core.byId(C.fossils.list, e.id), full = e.have === C.fossils.parts;
        card(full ? 'Squelette complet !' : 'Fossile trouvé !', f.name, e.won ? `Nouvelle taupe : ${e.won.name}. Elle t’attend au musée.` : full ? 'Il est exposé en entier au musée.' : `Morceau ${e.have} / ${C.fossils.parts}. Il est au musée, dans les quêtes.`, el => View.fossilIcon(el));
      } else if (e.type === 'spare') { toast(e.what, `+${e.n} gemmes roses`); play('win'); }
      else if (e.type === 'heart') { View.flash(); View.shake(24); play('boom'); setTimeout(openEnding, 900); }
      else if (e.type === 'shatter') { View.burst(e.r, e.c, '#E4F8FF', 10, 1.5); play('ice'); }
      else if (e.type === 'bolt') { View.bolt(e.r, e.c); View.burst(e.r, e.c, '#FFE27A', 9, 1.6); View.shake(4); play('bolt'); }
      else if (e.type === 'boom') { View.shake(16); for (let x = -1; x < 2; x++) for (let y = 0; y < 2; y++) View.burst(e.r + y, e.c + x, x ? '#FFC531' : '#F2545B', 12, 2); play('boom'); }
      else if (e.type === 'geode') { for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) View.burst(e.r + y, e.c + x, x ? '#A483D1' : '#D9C6F2', 6, 1.2); View.shake(7); play('win'); }
      else if (e.type === 'drill') { for (let y = e.r; y <= e.to; y++) View.burst(y, e.c, y % 2 ? '#FFC531' : '#FF9A2E', 10, 1.6); View.shake(16); play('boom'); }
      else if (e.type === 'air') { View.burst(e.r, e.c, '#BDEBF8', 18, 1.5); View.text(e.r - .5, e.c, 'Pouvoirs prêts !', '#B9E6F7', 24, 1.3); play('turbo'); }
      else if (e.type === 'echo') { for (let x = 0; x < C.cols; x++) View.burst(e.r, x, '#C9FFF0', 5, 1.4); View.flash(); View.shake(9); play('ice'); }
      else if (e.type === 'hop') { for (const [y, x] of [[e.r, e.c], e.to]) View.burst(y, x, '#8BE05A', 9, 1.2); View.text(e.to[0] - .5, e.to[1], e.left > 1 ? `Encore ${e.left} !` : 'Encore une fois !', '#D6FFB0', 21, 1.1); play('nugget'); }
      else if (e.type === 'caught') { View.burst(e.r, e.c, '#8BE05A', 18, 1.6); toast('Alien attrapé !', `+${e.gems} gemme rose`); play('win'); }
      else if (e.type === 'turbo') { View.burst(e.r, e.c, '#F2545B', 16, 1.6); View.text(e.r - .5, e.c, 'Turbo !', '#FF7A80', 26, 1.2); play('turbo'); }
      else if (e.type === 'combo') { View.text(e.r - .6, e.c, `Combo x${e.n}`, '#B9E6F7', 26, 1.3); View.shake(4 + e.n); }
      else if (e.type === 'layer') {
        const soon = C.specials.find(x => (x.on || C.worlds[0].id) === S.world && x.at === e.row + C.layerSize && !S.seen[x.id]);
        // Une découverte prend toute la lumière : la prime passe alors en petit.
        toast(`${Core.layer(S, e.row).name} !`, `Prime : +${fmt(e.bonus)}${soon ? `. Quelque chose t’attend à ${soon.at} m…` : ''}`, !Core.unseen(S)); View.shake(12); play('win'); persist();
      } else if (e.type === 'pop') { View.shake(5); View.burst(e.r, e.c, '#FFC531', 7, 1.7); View.burst(e.r, e.c, '#F2545B', 7, 1.7); play('pop'); }
      else if (e.type === 'quake') { View.shake(13); for (let x = 0; x < C.cols; x++) View.burst(S.front - 1, x, Core.layer(S, S.front + 1).c, 3, .8); play('quake'); }
      else if (e.type === 'eventStart') {
        const x = Core.mineEvent(e.id);
        toast(`${x.name}${/!$/.test(x.name) ? '' : ' !'}`, x.text.replace('{n}', e.need), true); View.shake(8); play('event'); Drops.start(e.id);
      } else if (e.type === 'eventEnd' && e.cut) Drops.clear(); // interrompu par un gardien
      else if (e.type === 'eventEnd') {
        const x = Core.mineEvent(e.id), won = e.won >= 1 ? `+${fmt(e.won)}` : ''; Drops.clear();
        if (e.id === 'defi') toast(e.ok ? 'Défi réussi !' : 'Défi raté', e.ok ? `+${fmt(e.amount)}` : 'Tu feras mieux au prochain', e.ok);
        else if (e.id === 'voleur') toast(e.ok ? 'Voleur attrapé !' : 'Le voleur s’est enfui', e.ok ? `+${fmt(e.won)} et ${e.gems} gemme rose` : won, e.ok);
        else toast(`${x.name} : terminé`, won);
        if (e.ok && x.gift && e.id !== 'pluie') { View.flash(); play('win'); persist(); }
      } else if (e.type === 'guardWake') { View.shake(22); View.flash(); play('roar'); $('disc')?.remove(); }
      else if (e.type === 'guardHit') {
        View.burst(e.r, e.c, e.good ? '#FFC531' : Core.guard(S)?.c || '#fff', e.good ? 6 : 2, 1.3); if (e.good) View.ouch();
        if (e.good || e.crit) View.text(e.r - .3, e.c, fmt(e.d), e.crit ? '#FF7A80' : '#FFC531', e.crit ? 25 : 19, .6);
        if (e.crit) View.shake(5); play(e.crit ? 'crit' : e.good ? 'ore' : 'hit');
      } else if (e.type === 'clang') { View.burst(e.r, e.c, '#C9C6DA', 2, 1.2); play('clang'); }
      else if (e.type === 'guardShut') play('drop');
      else if (e.type === 'throw') play('power');
      else if (e.type === 'slam') { View.shake(e.got ? 16 : 7); View.burst(e.r, e.c, '#fff', 14, 1.4); View.text(e.r - .8, e.c, e.got ? 'Aïe !' : 'Esquivé !', e.got ? '#FF7A80' : '#fff', 22, .9); play('pop'); }
      else if (e.type === 'guardWin') {
        const x = Core.byId(C.guards.list, e.id); View.flash(); View.shake(26); play('boom'); play('win');
        for (let y = 0; y < 2; y++) for (let c = 0; c < C.cols; c++) View.burst(e.r + y, c, c % 2 ? x.c : '#FFC531', 12, 2.2);
        release(); persist();
        if (e.first) setTimeout(openWin, 1100, x, e.amount); else toast(`${x.name} vaincu !`, `+${fmt(e.amount)}`, true);
      } else if (e.type === 'guardLose') {
        const x = Core.byId(C.guards.list, e.id); release(); idle = -3; persist(); play('drop');
        toast('Temps écoulé !', `Il lui restait ${Math.ceil(e.life * 100)} % de vie. Il se rendort, plus fatigué. +${fmt(e.amount)}`, true);
      } else if (e.type === 'power') toast(`${Core.byId(C.powers, e.id).name} offerte`);
    }
  };

  Events.onCatch(e => {
    Sound.unlock();
    const got = Core.catchEvent(S, e.id);
    if (!e.duration) toast(`${e.name} !`, `+${fmt(got.amount)}`, true); // un bonus à durée s'affiche en bas, à côté des pouvoirs
    show(got.ev); Sound.play('win'); View.shake(6); refresh();
  });

  Drops.onNugget((x, y) => { const n = Core.grabNugget(S); if (!n) return; Drops.label(x, y, `+${fmt(n)}`); Sound.play('nugget'); });
  Drops.onThief((x, y) => {
    Sound.unlock();
    const got = Core.hitThief(S); if (!got) return;
    Drops.label(x, y, `+${fmt(got.amount)}`); Sound.play('crit'); View.shake(6); show(got.ev); refresh();
  });

  // --- Viser et creuser ---
  const solidUnder = ({ r, c }) => { // doigt au-dessus du vide : on vise le bloc atteignable juste dessous
    if (c < 0 || c >= C.cols) return null;
    const g = Core.guard(S); if (g && S.front === g.at - 2 && r >= g.at - 1) r = g.at - 1; // toucher le corps du gardien suffit
    for (let y = r; y <= r + 8; y++) { if (Core.exposed(S, y, c)) return { r: y, c }; if (!Core.isEmpty(S, y, c)) return null; }
    return null;
  };
  const cv = $('cv');
  let warned = -1e4;
  const at = e => { const b = cv.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; };
  cv.addEventListener('pointerdown', e => {
    if (e.button) return;
    Sound.unlock(); pointer = { id: e.pointerId, ...at(e) }; keyAim = null; acc = Math.max(acc, 1);
    const q = View.cellAt(pointer.x, pointer.y), x = Core.cell(S, q.r, q.c);
    if (x && x.hp > 0 && performance.now() - warned > 2500) {
      const tip = Core.lost(S, q.r) ? ['Trop tard', Core.world(S).reach > 1 ? `Elle ne saute qu’à ${Core.world(S).reach} blocs de haut` : 'La taupe ne remonte jamais'] : Core.overhead(S, q.r) && !Core.exposed(S, q.r, q.c) ? ['Pas encore', 'Dégage d’abord la place juste dessous'] : null;
      if (tip) { warned = performance.now(); toast(...tip); }
    }
    try { cv.setPointerCapture(e.pointerId); } catch { /* pointeur déjà relâché */ }
  });
  cv.addEventListener('pointermove', e => { if (pointer?.id === e.pointerId) Object.assign(pointer, at(e)); });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) cv.addEventListener(n, e => { if (pointer?.id === e.pointerId) pointer = null; });
  cv.addEventListener('contextmenu', e => e.preventDefault());
  const release = () => { pointer = null; keyDig = false; };
  addEventListener('blur', release);

  // Le minage auto laisse au joueur le premier combat contre chaque gardien.
  const defaultAim = () => {
    if (S.fight) return { r: Core.guard(S).at - 1, c: S.fight.weak };
    const g = Core.guard(S), skip = robot && g && !Core.beaten(S, g.id) ? g.at - 1 : -1;
    let best = null;
    const near = [0, 1, 2, 3, 4, 5].sort((a, b) => Math.abs(a - View.col()) - Math.abs(b - View.col())); // au plus près de la taupe
    for (let r = S.front + 1; r >= S.top && !best; r--) for (const c of near) if (r !== skip && Core.exposed(S, r, c)) { best = { r, c }; break; }
    return best;
  };
  const ARROWS = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] };
  addEventListener('keydown', e => {
    if ($('dlg').open || e.ctrlKey || e.metaKey || e.altKey) return;
    const i = ['1', '2'].indexOf(e.key);
    if (i >= 0) { if (!e.repeat) firePower(C.powers[i].id); return; }
    if (e.key === '3') { if (!e.repeat) toggleAuto(); return; }
    if (document.activeElement !== cv && document.activeElement !== document.body) return;
    if (ARROWS[e.key]) {
      e.preventDefault(); idle = 0;
      const from = keyAim || defaultAim(), [dr, dc] = ARROWS[e.key];
      keyAim = { r: Math.max(S.front - Core.world(S).reach, 0, Math.min(S.front + 3, from.r + dr)), c: Math.max(0, Math.min(C.cols - 1, from.c + dc)) };
    } else if (e.key === ' ') { e.preventDefault(); Sound.unlock(); keyDig = true; keyAim ??= defaultAim(); }
  });
  addEventListener('keyup', e => { if (e.key === ' ') keyDig = false; });

  const dig = dt => {
    const over = pointer && View.cellAt(pointer.x, pointer.y);
    if (pointer?.stay && (over.r !== pointer.stay.r || over.c !== pointer.stay.c)) pointer.stay = null;
    const was = robot && target;
    idle = pointer || keyDig ? 0 : idle + dt;
    robot = S.auto && S.perks.auto > 0 && idle > C.auto.idle;
    if (robot) { keyAim = null; target = was && !S.fight && Core.exposed(S, was.r, was.c) ? was : defaultAim(); }
    else target = pointer ? (pointer.stay ? null : solidUnder(over)) : keyDig && keyAim ? solidUnder(keyAim) : null;
    const rate = Core.hitRate(S) * (robot ? Core.autoShare(S) : 1);
    if (!target) { acc = Math.min(1, acc + dt * rate); return; }
    acc += dt * rate;
    let n = 0;
    while (acc >= 1 && target && n++ < 8) {
      acc--;
      const ceiling = Core.overhead(S, target.r);
      show(Core.hit(S, target.r, target.c, robot));
      if (!Core.exposed(S, target.r, target.c)) {
        if (ceiling) { if (pointer) pointer.stay = target; keyDig = false; break; } // sans relâcher, on ne creuse pas aussitôt sous ses pieds
        if (keyDig && !pointer) keyAim = solidUnder(keyAim) || defaultAim();
        break;
      }
    }
  };

  const firePower = id => {
    Sound.unlock();
    const aim = target || defaultAim() || { r: S.front + 1, c: 2 };
    const ev = Core.usePower(S, id, aim);
    if (!ev) return;
    Sound.play('power'); show(ev); refresh();
  };
  const toggleAuto = () => {
    if (!S.perks.auto) return;
    S.auto = !S.auto; idle = C.auto.idle; Sound.unlock(); persist(); refresh();
    toast(S.auto ? 'Minage auto activé' : 'Minage auto coupé');
  };
  $('powers').addEventListener('click', e => { const b = e.target.closest('.pow'); if (!b) return;
    if (b === $('autoBtn')) return toggleAuto();
    const p = Core.byId(C.powers, b.dataset.id);
    if (Core.canPower(S, p.id)) firePower(p.id);
    else if (!(S.cool[p.id] > 0 || S.active[p.id] > 0)) toast(p.name, `Il te faut ${fmt(Core.powerCost(S, p.id))} pièces`); // sur téléphone, le prix n'est pas affiché
  });
  const bought = (el, n) => { if (!n) return; Sound.unlock(); Sound.play('buy'); el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); refresh(); };
  // Maintenir un bouton d'achat répète l'achat.
  const buyList = (list, buy) => {
    let timer = null, held = false;
    const stop = () => { clearTimeout(timer); timer = null; };
    list.addEventListener('pointerdown', e => {
      const b = e.target.closest('.item[data-id]'); if (!b || e.button) return; held = false; stop();
      const again = () => { held = true; bought(b, buy(S, b.dataset.id, want)); timer = setTimeout(again, 110); };
      timer = setTimeout(again, 420);
    });
    for (const n of ['pointerup', 'pointercancel', 'pointerleave', 'scroll']) list.addEventListener(n, stop);
    addEventListener('blur', stop);
    list.addEventListener('click', e => { const b = e.target.closest('.item[data-id]'); if (b && !(held && e.detail)) bought(b, buy(S, b.dataset.id, want)); held = false; });
  };
  buyList($('upList'), Core.buyUpgrade); buyList($('genList'), Core.buyGen);
  const setQty = n => { want = n; document.querySelectorAll('.qty button').forEach(b => b.setAttribute('aria-pressed', b.dataset.n === String(n))); if (S) refresh(); };
  document.querySelectorAll('.qty').forEach(q => q.addEventListener('click', e => { const n = e.target.dataset.n; if (n) setQty(n === 'max' ? n : +n); }));
  $('tabs').addEventListener('click', e => {
    const t = e.target.closest('button')?.dataset.tab; if (!t) return;
    for (const k of ['up', 'gen']) { $('p-' + k).classList.toggle('on', k === t); $('tab-' + k).setAttribute('aria-selected', k === t); }
  });

  // --- Fenêtres ---
  const dlg = $('dlg');
  const open = (html, on = {}) => {
    release(); dlg.className = ''; dlg.innerHTML = html; if (!dlg.open) dlg.showModal();
    dlg.onclick = e => { if (e.target === dlg) return dlg.close(); const a = e.target.closest('[data-a]')?.dataset.a; if (a === 'close') dlg.close(); else if (a) on[a]?.(); };
  };
  const swap = s => { S = s; Core.daily(S, today()); Events.clear(); Drops.clear(); View.reset(); View.home(S); keyAim = null; target = null; Sound.set(S.sound); persist(); refresh(); };
  const menu = () => open(`<h2>Filon</h2>
    <dl>${C.worlds.map(w => [w, Core.visit(S, w.id)]).filter(x => x[1]).map(([w, v]) => `<dt>Record sur ${w.name.replace('La', 'la')}</dt><dd>${v.best} m</dd>`).join('')}<dt>Blocs cassés</dt><dd>${fmt(S.blocks)}</dd><dt>Argent gagné</dt><dd>${fmt(S.earned)}</dd><dt>Rebirths</dt><dd>${S.runs}</dd><dt>Gemmes roses</dt><dd>${fmt(S.gems)}</dd><dt>Diamants bleus</dt><dd>${fmt(S.blue)}</dd><dt>Temps de jeu</dt><dd>${span(S.time)}</dd></dl>
    <p>${storageOk ? `La partie s’enregistre toute seule ${app ? 'sur ce téléphone' : 'dans ce navigateur'}.` : `${app ? 'Ce téléphone' : 'Ce navigateur'} bloque l’enregistrement. Copie ton code avant de fermer.`}</p>
    <div class="row"><button class="btn main" data-a="close">Continuer</button><button class="btn" data-a="book">Carnet de découvertes : ${C.specials.filter(x => S.seen[x.id]).length} / ${C.specials.length}</button><button class="btn" data-a="snd">Son : ${S.sound ? 'activé' : 'coupé'}</button><button class="btn" data-a="code">Copier ou charger une partie</button>${market && S.ads.day ? '<button class="btn" data-a="privacy">Pubs et confidentialité</button>' : ''}<button class="btn bad" data-a="wipe">Tout effacer</button></div>`,
    { privacy: adPrivacy, snd: () => { S.sound = !S.sound; Sound.set(S.sound); persist(); menu(); }, code: codes, wipe, book });
  const book = () => {
    open(`<h2>Carnet de découvertes</h2><ul class="book">${C.specials.map(x => S.seen[x.id] ? `<li><canvas data-id="${x.id}"></canvas><span><b>${x.name}</b>${about(x)}</span></li>` : `<li class="no"><canvas data-id="${x.id}"></canvas><span><b>???</b>À découvrir à ${x.at} m${x.on ? ' sur la Lune' : ''}</span></li>`).join('')}</ul><h3>Gardiens</h3><ul class="book beasts">${C.guards.list.map(x => { const n = Core.beaten(S, x.id), where = `${x.at} m${x.on ? ' sur la Lune' : ''}`; return `<li class="${n ? '' : 'no'}"><canvas data-guard="${x.id}"></canvas><span><b>${n ? x.name : '???'}</b>${n ? `Vaincu ${n} fois, à ${where}` : `Il dort à ${where}`}</span></li>`; }).join('')}</ul><button class="btn main" data-a="back">Retour</button>`, { back: menu });
    dlg.querySelectorAll('canvas[data-id]').forEach(el => View.portrait(el, el.dataset.id));
    dlg.querySelectorAll('canvas[data-guard]').forEach(el => View.guardArt(el, el.dataset.guard));
  };
  const codes = () => {
    open(`<h2>Code de partie</h2><p>Copie ce code pour garder ta partie ou la reprendre sur un autre appareil. Pour en charger une, colle son code à la place.</p>
      <textarea id="code" aria-label="Code de partie" spellcheck="false"></textarea><p id="msg" role="status"></p>
      <div class="row"><button class="btn main" data-a="copy">Copier le code</button><button class="btn" data-a="load">Charger le code collé</button><button class="btn" data-a="back">Retour</button></div>`, {
      back: menu,
      copy: () => { const c = toCode(); $('code').value = c; $('code').select(); (navigator.clipboard?.writeText(c) ?? Promise.reject()).catch(() => { if (!document.execCommand('copy')) throw 0; }).then(() => set($('msg'), 'Code copié.'), () => set($('msg'), 'Copie refusée : le code est sélectionné, copie-le à la main.')); },
      load: () => { let s; try { s = fromCode($('code').value); } catch { return set($('msg'), 'Ce code n’est pas valide. Ta partie actuelle est intacte.'); } swap(s); dlg.close(); toast('Partie chargée'); },
    });
    $('code').value = toCode();
  };
  const wipe = () => open(`<h2>Tout effacer ?</h2><p>La partie, le record, les gemmes, les diamants${market ? ', même achetés' : ''}, les bonus, les fossiles, les familiers et les cosmétiques seront perdus. Rien ne permet de les récupérer sans code de partie.</p><div class="row"><button class="btn main" data-a="back">Garder ma partie</button><button class="btn bad" data-a="yes">Effacer</button></div>`,
    { back: menu, yes: () => { swap(Core.create()); dlg.close(); } });
  $('menuBtn').addEventListener('click', menu);

  // --- Boutique ---
  const perkText = (p, n) => p.id === 'auto' ? `${Math.round(Core.autoShare(S, n) * 100)} % ${p.text}` : p.id === 'depart' ? `+${n * p.step} ${p.text}` : `+${Math.round(n * p.step * 100)} % ${p.text}`;
  const gemShop = () => {
    const d = Core.depth(S), n = Core.gemsFor(S), from = Math.min(1, d / C.rebirth.depth);
    return (n
      ? `<div class="rebirth"><strong>Rebirth : +${fmt(n)} gemmes</strong><p>Tu en es à ${d} m. Prochaine gemme à ${Core.nextGem(S)} m.</p><button class="btn pink" data-a="ask">Faire un rebirth</button></div>`
      : `<div class="rebirth"><strong>Rebirth à ${C.rebirth.depth} m</strong><p>Repars de la surface et gagne des gemmes roses pour acheter des bonus qui restent pour toujours, comme le minage auto.</p><span class="bar"><i style="transform:scaleX(${from})"></i></span></div>`) +
      `<button class="item perk own eggline" data-a="eggs">${icon('oeuf')}<span><strong>Familiers</strong><span class="fx">Ouvre des œufs et tourne la roue</span></span><span class="buy">Voir</span></button>
      <div class="perks">${C.perks.map(p => {
        const lv = S.perks[p.id], cost = Core.perkCost(S, p.id), ok = cost !== null && cost <= S.gems;
        const fx = cost === null ? perkText(p, lv) : lv ? `${perkText(p, lv).split(' ' + p.text)[0]} → ${perkText(p, lv + 1)}` : perkText(p, 1);
        return `<button class="item perk${ok ? ' ok' : ''}" data-perk="${p.id}" aria-disabled="${!ok}">${icon(p.icon)}<span><strong><span>${p.name}</span><span class="lv num">Niv. ${lv}</span></strong><span class="fx">${fx}</span></span><span class="buy num">${cost === null ? 'Max' : icon('gemme') + fmt(cost)}</span></button>`;
      }).join('')}</div>`;
  };
  // Dans l'application Android : packs en argent réel et vidéos récompensées. Absents du navigateur.
  let prices = null, busy = null, note = ''; // prices : null pendant la demande à Google Play ; busy : « ad » ou id du pack en cours
  const inDiamonds = () => dlg.open && !!dlg.querySelector('[data-shop=diamants][aria-selected=true]');
  const redraw = () => { if (inDiamonds()) openShop(); };
  const say = (text, title) => { if (inDiamonds()) { note = text; openShop(); } else whenClosed(() => toast(title || text, title ? text : '')); };
  const askPrices = async () => {
    if (!market || (prices && Object.keys(prices).length)) return;
    prices = null;
    try { prices = Object.fromEntries((await market.products({ ids: C.store.packs.map(p => p.id) })).products.map(p => [p.id, p.price])); } catch { prices = {}; }
    redraw();
  };
  // L'achat n'est terminé chez Google qu'une fois les diamants enregistrés : fermer le jeu au mauvais moment ne fait rien perdre.
  const credit = ({ purchases }) => {
    let n = 0;
    for (const p of purchases) { n += Core.creditPack(S, p.id, p.token, p.quantity); persist(); if (storageOk && S.paid.includes(p.token)) market.consume({ token: p.token }).catch(() => {}); }
    if (!n) return;
    refresh(); Sound.play('discover'); say(`+${n} diamants bleus. Merci !`, 'Achat reçu');
  };
  const settle = () => market?.unfinished().then(credit).catch(() => {}); // hors connexion : au prochain retour dans le jeu
  const buyPack = async id => {
    if (busy || !prices?.[id]) return;
    busy = id; note = ''; Sound.unlock(); redraw();
    let text = '';
    try { if ((await market.buy({ id })).state === 'pending') text = 'Paiement en attente. Tes diamants arriveront dès qu’il sera validé.'; }
    catch (e) { if (e.code === 'possede') settle(); else text = 'L’achat n’a pas abouti. Réessaie plus tard.'; }
    busy = null; if (text) say(text); else redraw();
  };
  const watchAd = async () => {
    if (busy || !Core.adsLeft(S, today())) return;
    busy = 'ad'; note = ''; Sound.unlock(); redraw();
    let text;
    try {
      const n = (await market.watch()).earned ? Core.rewardAd(S, today()) : 0;
      if (n) { persist(); refresh(); Sound.play('win'); }
      text = n ? `+${n} diamant${n > 1 ? 's bleus' : ' bleu'} !` : 'Vidéo arrêtée avant la fin, pas de diamant cette fois.';
    } catch { text = 'Pas de vidéo disponible pour le moment. Réessaie plus tard.'; }
    busy = null; say(text);
  };
  const adPrivacy = async () => {
    dlg.close();
    try { if (!(await market.privacy()).shown) toast('Rien à régler', 'Ton pays ne demande pas ce choix'); } catch { toast('Indisponible', 'Vérifie ta connexion'); }
  };
  market?.addListener('purchase', credit);
  const realShop = () => {
    const left = Core.adsLeft(S, today()), { ad, packs } = C.store, sold = packs.filter(p => prices?.[p.id]);
    return `${note ? `<p class="note" role="status">${note}</p>` : ''}
      <div class="perks"><button class="item perk own" data-ad aria-disabled="${!left || !!busy}">${icon('video')}<span><strong>Regarder une vidéo</strong><span class="fx">${busy === 'ad' ? 'Chargement…' : left ? `Encore ${left} aujourd’hui` : `Prochaine dans ${span(untilMidnight())}`}</span></span><span class="buy num">${left ? `${icon('diamant')}+${ad.blue}` : 'Fait'}</span></button></div>
      <h3>Packs de diamants</h3>${sold.length ? `<div class="perks">${sold.map(p => `<button class="item perk own" data-pack="${p.id}" aria-disabled="${!!busy}">${icon('diamant')}<span><strong>${p.name}</strong><span class="fx">${p.blue} diamants bleus</span></span><span class="buy num">${busy === p.id ? '…' : prices[p.id]}</span></button>`).join('')}</div>`
        : `<p>${prices ? 'Les packs ne sont pas disponibles. Vérifie ta connexion, puis rouvre cet onglet.' : 'Chargement des prix…'}</p>`}
      <h3>Échanger des gemmes</h3>`;
  };
  const blueShop = () => {
    const most = Math.floor(S.gems / C.blueRate), offers = [1, 5]; if (most > 1 && most !== 5) offers.push(most);
    return `${market ? realShop() : ''}<div class="rebirth blue"><strong>${C.blueRate} gemmes roses = 1 diamant bleu</strong><p>Les diamants bleus achètent les cosmétiques. L’échange ne marche que dans ce sens.</p></div>
      <div class="perks">${offers.map(n => { const ok = n <= most;
        return `<button class="item perk${ok ? ' ok' : ''}" data-blue="${n}" aria-disabled="${!ok}">${icon('diamant')}<span><strong>${fmt(n)} diamant${n > 1 ? 's bleus' : ' bleu'}</strong><span class="fx">${n === most && n !== 1 && n !== 5 ? 'Tout échanger' : ok ? 'Échanger' : `Il te manque ${fmt(n * C.blueRate - S.gems)} gemmes`}</span></span><span class="buy num">${icon('gemme')}${fmt(n * C.blueRate)}</span></button>`; }).join('')}</div>`;
  };
  const styleShop = () => [['skins', 'Couleurs de taupe'], ['picks', 'Couleurs de pioche']].map(([kind, title]) => `<h3>${title}</h3><div class="looks">${C[kind].filter(x => !(x.bones || x.gift) || S.own[kind][x.id]).map(x => {
    const own = S.own[kind][x.id], on = S.wear[kind] === x.id, ok = own || S.blue >= x.cost;
    return `<button class="look${on ? ' on' : ok ? ' ok' : ''}" data-kind="${kind}" data-look="${x.id}" aria-pressed="${on}" aria-disabled="${!ok}"><canvas></canvas><b>${x.name}</b><span class="num">${on ? 'Portée' : own ? 'Porter' : icon('diamant') + x.cost}</span></button>`;
  }).join('')}</div>`).join('');
  const shape = m => `<svg viewBox="0 0 44 44" aria-hidden="true">${Array.from({ length: m.w * m.h }, (_, i) => { const z = 40 / Math.max(3, m.w), x = 22 - m.w * z / 2 + (i % m.w) * z, y = 22 - m.h * z / 2 + Math.floor(i / m.w) * z; return `<rect x="${x + .8}" y="${y + .8}" width="${z - 1.6}" height="${z - 1.6}" rx="2" fill="#5B4680"/><rect x="${x + .8}" y="${y + .8}" width="${z - 1.6}" height="${z - 4}" rx="2" fill="#F27DB2"/>`; }).join('')}</svg>`;
  const megaShop = () => `<div class="rebirth"><strong>Méga pioches</strong><p>Plusieurs blocs par coup, un effet en plus, et tu les gardes après un rebirth. Une seule à la fois. Pour la chaîne, seul le bloc visé compte.</p></div>
    <div class="perks">${C.megas.map(m => {
      const own = S.megas[m.id], on = S.mega === m.id, ok = own || S.gems >= m.cost;
      return `<button class="item perk mega${on ? ' worn' : ok ? ' ok' : ''}" data-mega="${m.id}" aria-pressed="${on}" aria-disabled="${!ok}"><canvas></canvas><span><strong><span>${m.name}</span><span class="lv num">${shape(m)}${m.w} x ${m.h}</span></strong><span class="fx">${m.text}${on ? ' <b>Appuie pour la ranger.</b>' : ''}</span></span><span class="buy num">${on ? 'Équipée' : own ? 'Équiper' : icon('gemme') + m.cost}</span></button>`;
    }).join('')}</div>`;
  // Un onglet = une entrée ici.
  const SHOP = [{ id: 'rebirth', name: 'Rebirth', view: gemShop }, { id: 'megas', name: 'Pioches', view: megaShop }, { id: 'diamants', name: 'Diamants', view: blueShop }, { id: 'style', name: 'Style', view: styleShop }];
  let shopTab = SHOP[0].id;
  const openShop = () => {
    const tab = SHOP.find(x => x.id === shopTab), scroll = dlg.classList.contains('shop') ? dlg.scrollTop : 0;
    open(`<div class="shoptop"><div class="shophead"><h2>Boutique</h2><span class="purse num">${icon('gemme')}${fmt(S.gems)}</span><span class="purse blue num">${icon('diamant')}${fmt(S.blue)}</span><button class="x" data-a="close" aria-label="Fermer">×</button></div>
      <div class="shoptabs" role="tablist">${SHOP.map(x => `<button role="tab" data-shop="${x.id}" aria-selected="${x.id === shopTab}">${x.name}</button>`).join('')}</div></div>${tab.view()}`, { ask: askRebirth, eggs: () => { questTab = 'amis'; spin = null; openQuests(); } });
    dlg.classList.add('shop'); dlg.scrollTop = scroll;
    dlg.querySelectorAll('[data-mega]').forEach(b => View.preview(b.querySelector('canvas'), { ...Core.look(S), mega: Core.byId(C.megas, b.dataset.mega) }, true));
    dlg.querySelectorAll('.look').forEach(b => {
      const { kind, look } = b.dataset, now = Core.look(S);
      View.preview(b.querySelector('canvas'), kind === 'skins' ? { ...now, skin: Core.byId(C.skins, look) } : { ...now, pick: Core.byId(C.picks, look) }, kind === 'picks');
    });
  };
  const done = (sel, sound) => { Sound.unlock(); Sound.play(sound); persist(); refresh(); openShop(); const el = dlg.querySelector(sel); el?.focus(); el?.classList.add('bump'); };
  dlg.addEventListener('click', e => {
    const b = e.target.closest('[data-shop],[data-perk],[data-blue],[data-look],[data-mega],[data-pack],[data-ad]'); if (!b) return;
    const { shop, perk, blue, kind, look, mega, pack, ad } = b.dataset;
    if (ad !== undefined) watchAd();
    else if (pack) buyPack(pack);
    else if (shop) { shopTab = shop; note = ''; if (shop === 'diamants') askPrices(); openShop(); dlg.scrollTop = 0; dlg.querySelector(`[data-shop=${shop}]`).focus(); }
    else if (perk) { if (Core.buyPerk(S, perk)) done(`[data-perk=${perk}]`, 'win'); }
    else if (blue) { if (Core.buyBlue(S, +blue)) done(`[data-blue="${blue}"]`, 'win'); }
    else if (mega) { const got = Core.wearMega(S, mega); if (got) done(`[data-mega=${mega}]`, got === 'bought' ? 'discover' : 'buy'); }
    else if (b.closest('#museum')) { if (Core.wear(S, kind, look)) { Sound.unlock(); Sound.play('buy'); persist(); openQuests(); } }
    else { const got = Core.wear(S, kind, look); if (got) done(`[data-kind=${kind}][data-look=${look}]`, got === 'bought' ? 'discover' : 'buy'); }
  });
  const askRebirth = () => {
    const n = Core.gemsFor(S); if (!n) return;
    open(`<h2>Faire un rebirth ?</h2><div class="hero">${icon('gemme')}+${fmt(n)}</div>
      <p><b>Tu gardes</b> tes gemmes, tes diamants, tes bonus, tes méga pioches, tes cosmétiques, tes familiers, ton musée et ton record.</p><p><b>Tu perds</b> ton argent, tes améliorations et tes générateurs.</p><p>Plus tu descends avant, plus tu gagnes de gemmes : la prochaine est à ${Core.nextGem(S)} m.</p>${Object.keys(S.parked).length ? `<p>Seule ta partie sur ${Core.world(S).name.replace('La', 'la')} recommence.</p>` : ''}
      <div class="row"><button class="btn pink" data-a="go">Repartir de la surface</button><button class="btn" data-a="back">Pas maintenant</button></div>`, {
      back: openShop,
      go: () => { const s = Core.rebirth(S); if (!s) return; swap(s); View.flash(); Sound.play('discover'); shopTab = 'rebirth'; openShop(); if (S.runs === 1) hintEgg(); },
    });
  };
  for (const id of ['shopBtn', 'presBtn']) $(id).addEventListener('click', () => { note = ''; if (shopTab === 'diamants') askPrices(); openShop(); });

  // --- Quête du jour et succès ---
  const today = () => { const d = new Date(), z = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`; };
  const untilMidnight = () => { const d = new Date(); return (new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1) - d) / 1000; };
  let questTab = 'quetes';
  const museum = () => {
    const n = Core.skeletons(S);
    return `<div id="museum"><p>Chaque couche cache un squelette en ${C.fossils.parts} morceaux. Ils sont très rares. Complètes-en plusieurs pour gagner des couleurs de taupe introuvables en boutique.</p>
      <div class="looks three">${C.skins.filter(x => x.bones).map(x => { const own = S.own.skins[x.id], on = S.wear.skins === x.id;
        return `<button class="look${on ? ' on' : own ? ' ok' : ' no'}" data-kind="skins" data-look="${x.id}" aria-pressed="${on}" aria-disabled="${!own}"><canvas></canvas><b>${x.name}</b><span class="num">${on ? 'Portée' : own ? 'Porter' : `${n} / ${x.bones} ${icon('os')}`}</span></button>`; }).join('')}</div>
      <h3>Squelettes complets : ${n} / ${C.fossils.list.length}</h3>
      <div class="bones">${C.fossils.list.map(f => { const k = S.bones[f.id].filter(Boolean).length;
        return `<div class="${k === C.fossils.parts ? 'full' : ''}"><canvas data-bones="${f.id}"></canvas><b>${k ? f.name : '???'}</b><small>${f.where}</small><span class="num">${k} / ${C.fossils.parts}</span></div>`; }).join('')}</div></div>`;
  };
  // Familiers : la roue en haut, puis la collection par rôle
  const petText = (p, lv) => `+${String(Math.round(Core.petValue(p, lv) * 1000) / 10).replace('.', ',')} %`;
  let spin = null; // tirage en cours ou dernier résultat affiché : { got, over }
  const eggButton = () => {
    const free = S.fam.free, ok = Core.canEgg(S), wait = spin && !spin.over;
    return `<button class="btn pink egg" data-egg aria-disabled="${!ok || !!wait}">${wait ? 'La roue tourne…' : free ? `Ouvrir un œuf offert${free > 1 ? ` (${free})` : ''}` : ok ? `Ouvrir un œuf ${icon('gemme')}${C.pets.cost}` : `Œuf à ${C.pets.cost} gemmes, il t’en manque ${C.pets.cost - S.gems}`}</button>`;
  };
  const prize = ({ got }) => {
    const p = Core.byId(C.pets.list, got.id), rar = Core.byId(C.pets.rarities, got.rarity), role = Core.byId(C.pets.roles, p.role);
    return `<div class="prize" style="--r:${rar.c}"><canvas data-art="${p.id}"></canvas><div><span class="tag">${rar.name}</span><b>${p.name}</b><p>${petText(p, got.level)} ${role.text}${p.plusText ? `, ${p.plusText}` : ''}</p>
      <small>${got.refund ? `Niveau maximum : +${got.refund} gemmes roses` : got.fresh ? 'Nouveau familier !' : `En double : il passe au niveau ${got.level}`}</small></div></div>`;
  };
  const friends = () => `<div class="luck">${spin?.over ? prize(spin) : '<canvas id="wheel" aria-hidden="true"></canvas>'}
      <div class="odds">${C.pets.rarities.map(x => `<span><i style="background:${x.c}"></i>${x.name} ${x.odds} %</span>`).join('')}</div>${eggButton()}
      <small>${S.fam.dry >= C.pets.sure - 1 ? 'Épique ou mieux garanti au prochain œuf.' : `Épique ou mieux garanti d’ici ${C.pets.sure - S.fam.dry} œufs.`}</small></div>
    ${C.pets.roles.map(role => `<h3>${role.name}</h3><div class="looks pets">${C.pets.list.filter(p => p.role === role.id).map(p => {
      const lv = S.fam.own[p.id], on = S.fam.on[role.id] === p.id;
      return `<button class="look${on ? ' on' : lv ? ' ok' : ' no'}" data-pet="${p.id}" style="--r:${Core.byId(C.pets.rarities, p.rarity).c}" aria-pressed="${on}" aria-disabled="${!lv}" aria-label="${lv ? `${p.name}, niveau ${lv}` : 'Familier à découvrir'}, ${petText(p, lv || 1)} ${role.text}"><canvas data-art="${p.id}"></canvas><b>${petText(p, lv || 1)}</b><small>${lv ? `Niv. ${lv}` : '&nbsp;'}</small><span>${on ? 'Équipé' : lv ? 'Équiper' : '???'}</span></button>`;
    }).join('')}</div>`).join('')}
    <p>Un familier équipé par rôle, et leurs bonus s’ajoutent. Un double fait monter de niveau, jusqu’au niveau ${C.pets.maxLevel}.</p>`;
  // Le familier est déjà gagné et enregistré quand la roue part : fermer la fenêtre ne fait rien perdre.
  const turnWheel = () => {
    if (spin && !spin.over) return;
    if (!Core.canEgg(S)) return;
    const mine = spin = { got: Core.openEgg(S), over: false };
    Sound.unlock(); persist(); refresh(); openQuests(); dlg.scrollTop = 0;
    const parts = C.pets.wheel.map(([id, n], i) => ({ id, n, at: C.pets.wheel.slice(0, i).reduce((a, x) => a + x[1], 0) })).filter(x => x.id === mine.got.rarity);
    const part = parts[Math.floor(Math.random() * parts.length)], stop = part.at + part.n * (.15 + Math.random() * .7);
    const end = Math.PI * 2 * (6 - stop / 100), long = matchMedia('(prefers-reduced-motion: reduce)').matches ? 300 : 3200;
    let from = null, tick = 0;
    const step = now => {
      if (spin !== mine) return;
      const el = dlg.open ? $('wheel') : null; from ??= now;
      const k = Math.min(1, (now - from) / long), turn = end * (1 - (1 - k) ** 3);
      if (el && k < 1) {
        View.wheel(el, turn);
        if (Math.floor(turn / .5) !== tick) { tick = Math.floor(turn / .5); Sound.play('hit'); }
        requestAnimationFrame(step); return;
      }
      mine.over = true;
      if (!el) { spin = null; return; } // fenêtre fermée ou autre onglet
      Sound.play(mine.got.fresh || mine.got.rarity === 'legendaire' ? 'discover' : 'win'); refresh(); openQuests(); dlg.querySelector('[data-egg]').focus({ preventScroll: true });
    };
    requestAnimationFrame(step);
  };
  // --- Cadeaux de connexion ---
  const giftLines = d => [d.eggs && (d.eggs > 1 ? `${d.eggs} œufs` : '1 œuf'), d.money && `+${fmt(d.money)}${icon('coin')}`, d.gems && `+${d.gems} gemmes`,
    ...Object.entries(d.stock || {}).map(([id, n]) => `${n} ${Core.byId(C.powers, id).name}${n > 1 ? 's' : ''}`)].filter(Boolean);
  const openLogin = () => {
    const days = Core.loginDays(S, today()), now = days.find(d => d.now), last = days.filter(d => d.got).pop(), egg = !now && last.eggs;
    open(`<div class="shophead"><h2>${now ? 'Cadeau du jour' : 'Cadeau reçu !'}</h2><button class="x" data-a="close" aria-label="Fermer">×</button></div>
      <p>${now ? 'Reviens chaque jour, les cadeaux grossissent. Un jour manqué ne fait rien perdre.' : `Prochain cadeau dans ${span(untilMidnight())}.`}</p>
      <ol class="gifts">${days.map(d => `<li class="${d.now ? 'now' : d.got ? 'got' : ''}"${d.now ? ' aria-current="step"' : ''}><small>Jour ${d.day}</small>${icon(d.icon)}<span class="num">${d.got && d !== last ? 'Reçu' : giftLines(d).map(x => `<b>${x}</b>`).join('')}</span>${d.got ? '<i role="img" aria-label="Reçu"></i>' : ''}</li>`).join('')}</ol>
      <div class="row">${now ? '<button class="btn main" data-a="take" autofocus>Récupérer</button>' : `${egg && S.fam.free ? '<button class="btn pink" data-a="egg">Ouvrir mon œuf</button>' : ''}<button class="btn main" data-a="close">Continuer à creuser</button>`}</div>`, {
      take: () => { const d = Core.claimLogin(S, today()); if (d) { Sound.unlock(); Sound.play(d.eggs ? 'discover' : 'win'); persist(); refresh(); } openLogin(); dlg.querySelector('.row .btn').focus(); },
      egg: () => { questTab = 'amis'; spin = null; openQuests(); },
    });
    dlg.classList.add('login');
  };
  const openQuests = () => {
    const q = Core.questInfo(S), scroll = dlg.classList.contains('shop') ? dlg.scrollTop : 0, can = q.done && !q.claimed, gift = Core.loginDays(S, today()).find(d => d.now);
    // À récupérer d'abord, terminés à la fin
    const list = C.feats.map(f => Core.feat(S, f.id)).sort((a, b) => (b.done - a.done) || (a.over - b.over));
    const tabs = [['quetes', 'Quêtes'], ['musee', 'Musée'], ['amis', 'Familiers']];
    open(`<div class="shoptop"><div class="shophead"><h2>${tabs.find(x => x[0] === questTab)[1]}</h2><span class="purse num">${icon('gemme')}${fmt(S.gems)}</span><button class="x" data-a="close" aria-label="Fermer">×</button></div>
      <div class="shoptabs" role="tablist">${tabs.map(([id, name]) => `<button role="tab" data-quest="${id}" aria-selected="${id === questTab}">${name}</button>`).join('')}</div></div>` + (questTab === 'musee' ? museum() : questTab === 'amis' ? friends() : `
      <button class="item perk giftline${gift ? ' ok' : ''}" data-login>${icon('ev-cadeau')}<span><strong>Cadeau du jour</strong><span class="fx">${gift ? `Jour ${gift.day} sur ${C.login.days.length}` : `Prochain dans ${span(untilMidnight())}`}</span></span><span class="buy">${gift ? 'Ouvrir' : 'Voir'}</span></button>
      <div class="quest${can ? ' ok' : ''}"><div><strong>Quête du jour</strong><p>${q.text}</p><span class="bar"><i style="transform:scaleX(${q.have / q.need})"></i></span></div>
        <button class="buy num" data-claim="daily" aria-disabled="${!can}">${q.claimed ? 'Fait' : icon('gemme') + '+' + C.daily.gems}</button>
        <small>${q.claimed ? 'Bravo !' : `${q.have} / ${q.need}.`} Nouvelle quête dans ${span(untilMidnight())}.</small></div>
      <h3>Succès</h3><div class="perks">${list.map(f => `<button class="item perk${f.done ? ' ok' : ''}${f.over ? ' over' : ''}" data-claim="${f.id}" aria-disabled="${!f.done}">${icon(f.icon)}<span><strong><span>${f.name}</span><span class="lv num">${f.tier} / ${f.tiers.length}</span></strong><span class="fx">${f.text.replace('{n}', f.need.toLocaleString('fr-FR'))}</span><span class="bar"><i style="transform:scaleX(${f.have / f.need})"></i></span></span><span class="buy num">${f.over ? 'Fini' : icon('gemme') + '+' + f.gems}</span></button>`).join('')}</div>`));
    dlg.classList.add('shop'); dlg.scrollTop = scroll;
    dlg.querySelectorAll('[data-art]').forEach(el => View.petArt(el, el.dataset.art));
    if ($('wheel')) View.wheel($('wheel'), 0);
    dlg.querySelectorAll('[data-bones]').forEach(el => View.skeleton(el, el.dataset.bones, S.bones[el.dataset.bones]));
    dlg.querySelectorAll('#museum .look canvas').forEach(el => View.preview(el, { ...Core.look(S), skin: Core.byId(C.skins, el.parentNode.dataset.look) }));
  };
  dlg.addEventListener('click', e => {
    const tab = e.target.closest('[data-quest]')?.dataset.quest;
    if (tab) { questTab = tab; spin = null; openQuests(); dlg.scrollTop = 0; dlg.querySelector(`[data-quest=${tab}]`).focus(); return; }
    if (e.target.closest('[data-login]')) return openLogin();
    if (e.target.closest('[data-egg]')) return turnWheel();
    const pet = e.target.closest('[data-pet]')?.dataset.pet;
    if (pet) { if (!(spin && !spin.over) && Core.wearPet(S, pet)) { Sound.unlock(); Sound.play('buy'); persist(); refresh(); openQuests(); dlg.querySelector(`[data-pet=${pet}]`).focus(); } return; }
    const id = e.target.closest('[data-claim]')?.dataset.claim; if (!id) return;
    if (!(id === 'daily' ? Core.claimQuest(S) : Core.claimFeat(S, id))) return;
    Sound.unlock(); Sound.play('win'); persist(); refresh(); openQuests();
    dlg.querySelector(`[data-claim=${id}]`)?.focus();
  });
  $('questBtn').addEventListener('click', () => { spin = null; if (Core.loginReady(S, today())) questTab = 'quetes'; else if (S.fam.free && !Core.rewards(S)) questTab = 'amis'; openQuests(); });
  // Annonce un succès ou une quête au moment où l'objectif est atteint, une seule fois.
  let told = null;
  const announce = () => {
    const late = Core.daily(S, today()); if (late) toast('Quête d’hier récupérée', `+${late} gemmes roses`);
    const q = Core.questInfo(S), ready = C.feats.map(f => Core.feat(S, f.id)).filter(f => f.done).map(f => [`${f.id}${f.tier}`, `Succès : ${f.name}`, f.gems]);
    if (S.blocks >= C.login.from && Core.loginReady(S, today())) ready.push([`l${today()}`, 'Cadeau du jour']);
    if (q.done && !q.claimed) ready.push([`q${S.quest.day}`, 'Quête du jour terminée', C.daily.gems]);
    for (const [key, title, gems] of ready) if (told && !told.has(key)) { toast(title, gems ? `+${gems} gemme${gems > 1 ? 's' : ''} à récupérer` : 'Il t’attend dans le trophée'); Sound.play('win'); }
    told = new Set([...(told || []), ...ready.map(x => x[0])]);
  };

  // --- Carte des mondes, voyages et fin d'un niveau ---
  const HERE = { terre: 'sur la Terre', lune: 'sur la Lune' };
  const openMap = () => {
    const views = C.worlds.map(w => ({ w, run: Core.visit(S, w.id), open: Core.unlocked(S, w.id) }));
    open(`<div class="shoptop"><div class="shophead"><h2>Carte des mondes</h2><button class="x" data-a="close" aria-label="Fermer">×</button></div></div>
      ${views.map(({ w, run, open }, i) => {
        const goal = w.heart.depth, best = Math.min(run?.best || 0, goal), before = Core.byId(C.worlds, w.after);
        const text = !open ? `Atteins le cœur de ${before.name.replace('La', 'la')}, à ${before.heart.depth} m, pour décoller.` : run?.ended ? `Cœur atteint après ${span(run.ended)} de jeu. Bravo !`
          : w.reach > 1 && !best ? `Ici, la taupe saute ${w.reach} blocs plus haut. ${w.layers.length} couches à explorer.` : `Descends à ${goal} m pour atteindre son cœur.`;
        return `<div class="world${open ? '' : ' soon'}"><canvas></canvas><div><small>Niveau ${i + 1}</small><b>${w.name}</b><p>${text}</p>${open
          ? `<span class="bar"><i style="transform:scaleX(${run?.ended ? 1 : best / goal})"></i></span><span class="num">${run?.ended ? 'Terminé' : `Record : ${best} / ${goal} m`}</span>${w.id === S.world ? '' : `<button class="btn main" data-a="${w.id}">${i ? 'Décoller' : 'Y retourner'}</button>`}`
          : '<span class="tag">Verrouillée</span>'}${w.id === S.world && Object.keys(S.parked).length + !!newWorld() ? ' <span class="tag">Tu es ici</span>' : ''}</div></div>`;
      }).join('')}${views.filter(v => v.open).length > 1 ? '<p>Chaque monde garde son argent, ses améliorations et ses générateurs, qui travaillent aussi en ton absence. Gemmes, bonus, pioches et familiers te suivent partout.</p>' : ''}`,
      Object.fromEntries(C.worlds.map(w => [w.id, () => fly(w.id)])));
    dlg.classList.add('map');
    dlg.querySelectorAll('canvas').forEach((el, i) => { const { w, run, open } = views[i]; if (open) View.planet(el, w, run?.best || 0); else View.moon(el); });
  };
  $('mapBtn').addEventListener('click', openMap);
  // Scène animée en haut d'une fenêtre. paint(canvas, secondes)
  const scene = paint => {
    const el = dlg.querySelector('.scene'), t0 = performance.now(), step = now => { if (!el.isConnected || !dlg.open) return; paint(el, Math.max(0, now - t0) / 1000); requestAnimationFrame(step); };
    requestAnimationFrame(step);
  };
  const fly = id => {
    const got = Core.travel(S, id, Date.now()); if (!got) return;
    $('disc')?.remove(); swap(S); Sound.unlock(); Sound.play('power');
    const w = Core.world(S), gain = got.away >= C.offlineMinSeconds && got.amount >= 1;
    open(`<canvas class="scene"></canvas><h2>${got.first ? `Bienvenue ${HERE[id]} !` : `De retour ${HERE[id]}`}</h2>
      ${got.first ? `<p><b>Gravité faible :</b> la taupe saute jusqu’à ${w.reach} blocs au-dessus d’elle. Un minerai raté ? Dégage la colonne dessous et va le chercher.</p><p>La roche est plus dure et tu repars sans argent, mais un rebirth rapporte ${w.gems} fois plus de gemmes. Ta partie sur la Terre t’attend.</p>`
        : `<p>Tu reprends à ${Core.depth(S)} m, là où tu t’étais arrêté.</p>`}
      ${gain ? `<p>Tes générateurs ont travaillé pendant ${span(Math.min(got.away, C.offlineHours * 3600))}.</p><div class="hero">${icon('coin')}+${fmt(got.amount)}</div>` : ''}
      <div class="row"><button class="btn main" data-a="close">Creuser</button></div>`);
    dlg.classList.add('end'); scene((el, t) => View.launch(el, S, t, id));
  };
  const openEnding = () => {
    const w = Core.world(S), skin = Core.byId(C.skins, w.heart.skin), next = newWorld();
    open(`<canvas class="scene"></canvas><h2>Tu as atteint le cœur de ${w.name.replace('La', 'la')} !</h2><p>Le niveau ${C.worlds.indexOf(w) + 1} est terminé. ${next ? `${next.name} est ouverte : ta taupe est prête à décoller.` : 'Tu peux continuer à creuser aussi loin que tu veux.'}</p>
      <dl><dt>Temps de jeu</dt><dd>${span(S.ended)}</dd><dt>Rebirths</dt><dd>${S.runs}</dd><dt>Blocs cassés</dt><dd>${fmt(S.blocks)}</dd></dl>
      <div class="hero">${icon('gemme')}+${w.heart.gems}</div>${skin ? `<p>Nouvelle taupe : <b>${skin.name}</b>. Elle t’attend dans la boutique, onglet Style.</p>` : ''}
      <div class="row">${next ? '<button class="btn main" data-a="go">Décoller vers la Lune</button><button class="btn" data-a="close">Continuer à creuser</button>' : '<button class="btn main" data-a="close">Continuer à creuser</button><button class="btn" data-a="map">Voir la carte des mondes</button>'}</div>`, { map: openMap, go: () => fly(next.id) });
    dlg.classList.add('end'); Sound.play('discover'); persist();
    scene((el, t) => View.ending(el, S, t));
  };
  // Première victoire contre un gardien
  const openWin = (x, amount) => whenClosed(() => {
    open(`<canvas class="beast"></canvas><h2>${x.name} : vaincu !</h2><p>Le passage est libre. Il reviendra après un rebirth, avec une prime en pièces.</p>
      <ul class="loot"><li>${icon('coin')}<b>+${fmt(amount)}</b></li><li>${icon('gemme')}<b>+${x.gems}</b></li><li>${icon('oeuf')}<b>${C.guards.eggs} œuf</b></li></ul>
      <div class="row"><button class="btn main" data-a="close">Continuer à creuser</button><button class="btn pink" data-a="egg">Ouvrir mon œuf</button></div>`, { egg: () => { questTab = 'amis'; spin = null; openQuests(); } });
    View.guardArt(dlg.querySelector('.beast'), x.id, true); Sound.play('discover');
  });
  // La taupe arrive devant un gardien jamais affronté : on le présente, une fois par partie ouverte
  const met = new Set();
  const meet = () => {
    const g = Core.guard(S); if (!g || S.fight || S.front !== g.at - 2 || met.has(g.id) || S.guards[g.id]) return;
    met.add(g.id); card('Un gardien bloque la route', g.name, `${C.guards.seconds} secondes pour le vaincre. ${g.text}.`.replace('!.', '!'), el => View.guardArt(el, g.id, true)); $('disc')?.classList.add('wide');
  };
  // Un monde ouvert attend sa première visite : on l'annonce au lancement
  const hintWorld = () => whenClosed(() => { const w = newWorld(); if (w) card('Nouveau monde', `${w.name} est ouverte`, 'Appuie sur ta profondeur, en haut, pour décoller.', el => View.moon(el)); });
  // Lance fn quand plus aucune fenêtre n'est ouverte
  const whenClosed = fn => { if (dlg.open) dlg.addEventListener('close', () => whenClosed(fn), { once: true }); else fn(); };
  // Le cadeau du jour s'ouvre tout seul une fois par date, au lancement ou au retour dans le jeu. Ensuite, il attend dans le trophée.
  let offered = '';
  const offerLogin = () => whenClosed(() => {
    if (offered === today() || S.blocks < C.login.from || !Core.loginReady(S, today())) return;
    offered = today(); openLogin();
  });
  // Un œuf offert attend : on l'annonce une fois les fenêtres fermées
  const hintEgg = () => {
    if (!S.fam.free) return;
    whenClosed(() => S.fam.free && card('Cadeau', 'Un œuf t’attend', 'Ouvre le trophée, onglet Familiers, et tourne la roue.', el => View.eggArt(el, '#F27DB2')));
  };

  const welcome = away => {
    if (away.away < C.offlineMinSeconds || away.amount < 1) return;
    open(`<h2>Bon retour !</h2><p>Tes générateurs ont travaillé pendant ${span(Math.min(away.away, C.offlineHours * 3600))}.</p><div class="hero">${icon('coin')}+${fmt(away.amount)}</div><div class="row"><button class="btn main" data-a="close">Continuer à creuser</button></div>`);
  };

  // Bouton retour d'Android : ferme la fenêtre ouverte ou revient à la précédente, sinon met le jeu en arrière-plan.
  app?.addListener('backButton', () => {
    if (!dlg.open) { persist(); app.minimizeApp(); return; }
    const back = dlg.querySelector('[data-a=back]');
    if (back) back.click(); else dlg.close();
  });

  // --- Boucle ---
  let last = 0, ui = 0, saveIn = 10;
  const frame = now => {
    const dt = Math.min(1, Math.max(0, (now - last) / 1000)); last = now;
    Core.tick(S, dt); if (!dlg.open) { dig(Math.min(dt, .1)); const ev = Core.burn(S, Math.min(dt, .1)); if (ev.length) show(ev); }
    const playing = !dlg.open && S.blocks >= 8; // pas pendant les tout premiers blocs
    if (!dlg.open) { const ev = Core.stepFight(S, Math.min(dt, .1)); if (ev.length) { show(ev); refresh(); } }
    Events.step(Math.min(dt, .05), playing, S, !!S.ev || !!S.fight);
    if (playing && !S.fight) { const ev = Core.stepEvent(S, Math.min(dt, .1), !!Events.now || !!$('disc')); if (ev.length) { show(ev); refresh(); } Drops.step(Math.min(dt, .05)); }
    if ((ui += dt) > .1) {
      ui = 0;
      const done = Core.checkGoal(S); if (done) { toast('Objectif atteint', `+${fmt(done.reward)}`); Sound.play('win'); }
      announce();
      const found = Core.discover(S); if (found) reveal(found); meet();
      refresh();
    }
    if ((saveIn -= dt) < 0) { saveIn = 10; persist(); }
    View.draw(S, dt, { target, busy: !!target, pace: robot ? Core.autoShare(S) : 1, focus: keyAim, hint: S.blocks < 1 && !pointer ? { r: 0, c: 3 } : null });
    requestAnimationFrame(frame);
  };
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { release(); persist(); return; }
    const away = Core.offline(S, Date.now()); if (!busy) { welcome(away); offerLogin(); } settle(); // busy : retour d'une vidéo ou d'un achat
    last = performance.now(); refresh(); // l'onglet caché ne tourne pas : on rattrape ici
  });
  addEventListener('pagehide', persist);

  const start = kept => {
    let s = null;
    for (const read of [() => kept?.save, () => localStorage.getItem(C.saveKey)]) {
      if (s) break;
      try { const t = read(); if (t) s = Core.load(t); } catch { /* sauvegarde absente ou illisible */ }
    }
    S = s || Core.create();
    const away = Core.offline(S, Date.now()), late = Core.daily(S, today());
    if (late) toast('Quête d’hier récupérée', `+${late} gemmes roses`);
    View.home(S); Sound.set(S.sound); setQty(1); persist(); welcome(away); offerLogin(); hintEgg(); hintWorld(); settle();
    last = performance.now(); requestAnimationFrame(frame);
    if (location.hash === '#test') window.__filon = { get S() { return S; }, Events, Drops, View, Core, swap, start: id => { show(Core.startEvent(S, id)); refresh(); } }; // pour les tests automatiques
  };
  const hot = window.claude?.hot; // rechargement à chaud quand le jeu est hébergé sur claude.ai
  hot?.snapshot?.(() => ({ save: Core.save(S) }));
  if (hot?.ready) hot.ready(start); else start(hot?.data ?? {});
}
