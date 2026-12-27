// Tous les réglages d'équilibrage du jeu sont ici.
const CONFIG = {
  saveKey: 'filon.save.v1',
  cols: 6,
  layerSize: 25,
  rock: { hp: 7, hpGrowth: 1.08, value: 1, valueGrowth: 1.065, gateHp: 4, softStart: 0.36, deep: 150, deepGrowth: 1.038,
    ease: { from: 40, to: 120, cut: 0.15 } }, // roche un peu plus tendre au milieu de la première descente, 15 % au plus fort
  // Mondes. Chacun a sa propre partie (argent, améliorations, générateurs, profondeur) ; gemmes, bonus et familiers sont communs.
  // heart : la dalle à cette profondeur finit le niveau et donne « gems ». rock : ce qui change par rapport aux réglages de la roche.
  // gems : gemmes d'un rebirth par rapport à la Terre. reach : blocs que la taupe atteint au-dessus de sa tête.
  // fall : vitesse de chute, drift : gravité des éclats (affichage seulement).
  // sp : surprises de la couche. Les premières couches n'en ont pas, le temps d'apprendre à creuser.
  worlds: [
    {
      id: 'terre', name: 'La Terre', heart: { depth: 250, gems: 100 }, gems: 1, reach: 1, fall: 38, drift: 26, fossils: true,
      layers: [
        { name: 'Terre',      c: '#C98A55', bg: '#6E4630' },
        { name: 'Argile',     c: '#DB7355', bg: '#74362F' },
        { name: 'Calcaire',   c: '#DCC9A0', bg: '#77684F', sp: ['geode'] },
        { name: 'Granit',     c: '#A3A0B4', bg: '#4F4B62', sp: ['gaz'] },
        { name: 'Mousse',     c: '#7DB081', bg: '#365440', sp: ['champi'] },
        { name: 'Glace',      c: '#94CFE3', bg: '#38657D', sp: ['givre'] },
        { name: 'Améthyste',  c: '#A483D1', bg: '#4A3370', sp: ['geode', 'givre'] },
        { name: 'Basalte',    c: '#6F6C85', bg: '#302D42', sp: ['gaz', 'champi'] },
        { name: 'Magma',      c: '#E2683C', bg: '#6B2420', sp: ['magma'] },
        { name: 'Noyau',      c: '#F0A1B4', bg: '#7D3553', sp: ['geode', 'gaz', 'champi', 'givre', 'magma'] },
      ],
    },
    {
      id: 'lune', name: 'La Lune', after: 'terre', heart: { depth: 200, gems: 200, skin: 'cosmo' }, 
      rock: { hp: 300, hpGrowth: 1.15, deep: 45, deepGrowth: 1.035 }, gems: 2, reach: 2, fall: 13, drift: 5,
      layers: [
        { name: 'Régolithe',      c: '#C4C0D2', bg: '#4B4763' },
        { name: 'Mer sombre',     c: '#7F88A6', bg: '#2C3150', sp: ['meteore'] },
        { name: 'Cratère',        c: '#D9B48C', bg: '#5C4540', sp: ['air'] },
        { name: 'Glace éternelle', c: '#8CC6E8', bg: '#27466B', sp: ['givre', 'meteore'] },
        { name: 'Cristal',        c: '#8E7BE0', bg: '#33286A', sp: ['echo', 'air'] },
        { name: 'Tunnels',        c: '#69B59A', bg: '#1F4A4A', sp: ['alien'] },
        { name: 'Manteau',        c: '#D97C74', bg: '#5A2740', sp: ['meteore', 'echo', 'givre'] },
        { name: 'Noyau lunaire',  c: '#E6A6E8', bg: '#5B2F78', sp: ['alien', 'air', 'echo', 'meteore'] },
      ],
    },
  ],
  // from : profondeur d'apparition ; mult : valeur par rapport à la roche ; w : fréquence relative ; on : monde, la Terre par défaut
  ores: [
    { id: 'charbon', name: 'Charbon', from: 0,   mult: 3,  w: 10, c: '#3A3346' },
    { id: 'cuivre',  name: 'Cuivre',  from: 8,   mult: 5,  w: 8,  c: '#F08A3C' },
    { id: 'argent',  name: 'Argent',  from: 25,  mult: 8,  w: 6,  c: '#EEF2F7' },
    { id: 'or',      name: 'Or',      from: 50,  mult: 14, w: 4,  c: '#FFC531' },
    { id: 'rubis',   name: 'Rubis',   from: 75,  mult: 24, w: 2.5, c: '#E8304F' },
    { id: 'saphir',  name: 'Saphir',  from: 110, mult: 40, w: 1.6, c: '#2F6BE4' },
    // L'identifiant reste « diamant » pour les parties enregistrées, mais le joueur voit une émeraude :
    // le diamant bleu est la monnaie de la boutique.
    { id: 'diamant', name: 'Émeraude', from: 150, mult: 80, w: 0.9, c: '#2FBF7A' },
    { on: 'lune', id: 'titane',   name: 'Titane',         from: 0,   mult: 3,  w: 10,  c: '#34509A' },
    { on: 'lune', id: 'olivine',  name: 'Olivine',        from: 8,   mult: 5,  w: 8,   c: '#A6D93B' },
    { on: 'lune', id: 'helium',   name: 'Hélium 3',       from: 25,  mult: 8,  w: 6,   c: '#4FE0E0' },
    { on: 'lune', id: 'soleil',   name: 'Pierre de soleil', from: 50, mult: 14, w: 4,  c: '#FF9A2E' },
    { on: 'lune', id: 'nebula',   name: 'Nébulite',       from: 75,  mult: 24, w: 2.5, c: '#FF4FA0' },
    { on: 'lune', id: 'lunaire',  name: 'Pierre de lune', from: 110, mult: 40, w: 1.6, c: '#F4F0FF' },
    { on: 'lune', id: 'etoile',   name: 'Poussière d’étoile', from: 150, mult: 80, w: 0.9, c: '#FFE04A' },
  ],
  // Plus la couche est longue à traverser, plus la chance monte, pour garder une surprise toutes les quelques minutes.
  // Surprises : chance par case, dureté et valeur par rapport à la roche. « at » : première apparition.
  specials: [
    { id: 'geode',  name: 'Géode',         at: 50,  chance: 0.03,  hp: 3,   mult: 4, text: 'Casse-la : la roche autour se change en minerai.' },
    { id: 'gaz',    name: 'Poche de gaz',  at: 75,  chance: 0.045, hp: 1,   mult: 2, text: 'Elle explose, et fait sauter les poches voisines.' },
    { id: 'champi', name: 'Champi turbo',  at: 100, chance: 0.065, hp: 1,   mult: 3, text: 'Ses spores triplent ta cadence pendant 6 secondes.' },
    { id: 'givre',  name: 'Givre',         at: 125, chance: 0.03,  hp: 2,   mult: 2, text: 'Un seul se brise et tout le groupe éclate. Plus il est grand, plus ça paie.' },
    { id: 'magma',  name: 'Magma vif',     at: 200, chance: 0.065, hp: 1.5, mult: 1, text: 'Une fortune à découvert, mais il refroidit. Fais vite !' },
    { on: 'lune', id: 'meteore', name: 'Météorite', at: 25, chance: 0.04, hp: 3, mult: 6, text: 'Casse-la : elle perce un puits de {n} blocs, droit vers le bas.' },
    { on: 'lune', id: 'air',     name: 'Bulle d’air', at: 50, chance: 0.04, hp: 1, mult: 3, text: 'Une bonne bouffée : tes pouvoirs sont prêts tout de suite, et un est offert.' },
    { on: 'lune', id: 'echo',    name: 'Cristal écho', at: 100, chance: 0.04, hp: 2, mult: 5, text: 'Il résonne et brise tous les minerais autour de la taupe, même au-dessus.' },
    // Il ne craint pas la force : il faut le toucher « alien.taps » fois, et il change de bloc à chaque fois.
    { on: 'lune', id: 'alien',   name: 'Petit alien', at: 125, chance: 0.02, hp: 1, mult: 40, text: 'Il se téléporte quand tu le touches. Attrape-le {n} fois pour une gemme rose.' },
  ],
  // Chaîne de minerais : paliers [minerais d'affilée, multiplicateur]. slack : roches tolérées entre deux minerais.
  // Seul le bloc visé compte, jamais ceux cassés par une explosion ou une méga pioche.
  chain: { slack: 2, steps: [[3, 1.5], [6, 2], [10, 3]] },
  // Fossiles : 4 morceaux par squelette, cachés entre deux profondeurs. extra : gemmes si le squelette est déjà complet.
  fossils: {
    chance: 0.0015, hp: 3, mult: 10, parts: 4, extra: 2,
    list: [
      { id: 'trilobite', name: 'Trilobite', from: 0,   to: 50,       where: 'Terre et Argile' },
      { id: 'ammonite',  name: 'Ammonite',  from: 50,  to: 75,       where: 'Calcaire' },
      { id: 'poisson',   name: 'Poisson',   from: 75,  to: 100,      where: 'Granit' },
      { id: 'tortue',    name: 'Tortue',    from: 100, to: 125,      where: 'Mousse' },
      { id: 'raptor',    name: 'Raptor',    from: 125, to: 175,      where: 'Glace et Améthyste' },
      { id: 'mammouth',  name: 'Mammouth',  from: 175, to: Infinity, where: 'Basalte et au-delà' },
    ],
  },
  // Familiers : un œuf acheté en gemmes roses fait tourner la roue, qui donne une rareté. Un familier équipé par rôle.
  // Un double fait monter le familier d'un niveau (+levelStep de son bonus), puis rend « refund » gemmes au niveau maximum.
  // sure : au moins un épique ou mieux tous les « sure » œufs.
  pets: {
    cost: 10, refund: 5, maxLevel: 5, levelStep: 0.1, sure: 10,
    rarities: [
      { id: 'commun',     name: 'Commun',     odds: 60, c: '#A79C94' },
      { id: 'rare',       name: 'Rare',       odds: 27, c: '#45A878' },
      { id: 'epique',     name: 'Épique',     odds: 10, c: '#9A5BE0' },
      { id: 'legendaire', name: 'Légendaire', odds: 3,  c: '#FF8A1F' },
    ],
    // Parts de la roue dans l'ordre, en pour cent. Leur total par rareté est égal à « odds ».
    wheel: [['commun', 20], ['rare', 9], ['commun', 20], ['epique', 5], ['rare', 9], ['commun', 20], ['legendaire', 3], ['rare', 9], ['epique', 5]],
    roles: [
      { id: 'rate',  name: 'Vitesse', text: 'de cadence' },
      { id: 'force', name: 'Force',   text: 'de force' },
      { id: 'gains', name: 'Argent',  text: 'd’argent gagné' },
    ],
    // art : dessin ; plus : effet en plus du bonus de rôle ; was : ancien compagnon échangé contre ce familier
    list: [
      { id: 'chauve1',  role: 'rate',  rarity: 'commun',     name: 'Chauve-souris',           art: 'chauve',   v: 0.05 },
      { id: 'chauve2',  role: 'rate',  rarity: 'rare',       name: 'Chauve-souris de jade',   art: 'chauve',   v: 0.1,  was: 'chauve' },
      { id: 'chauve3',  role: 'rate',  rarity: 'epique',     name: 'Chauve-souris améthyste', art: 'chauve',   v: 0.18 },
      { id: 'fantome',  role: 'rate',  rarity: 'legendaire', name: 'Fantôme',                 art: 'fantome',  v: 0.3,  was: 'fantome', plus: { slack: 1 }, plusText: 'une roche de plus dans la chaîne' },
      { id: 'golem1',   role: 'force', rarity: 'commun',     name: 'Petit golem',             art: 'golem',    v: 0.15 },
      { id: 'golem2',   role: 'force', rarity: 'rare',       name: 'Golem de jade',           art: 'golem',    v: 0.3,  was: 'golem' },
      { id: 'golem3',   role: 'force', rarity: 'epique',     name: 'Golem améthyste',         art: 'golem',    v: 0.5 },
      { id: 'dragon',   role: 'force', rarity: 'legendaire', name: 'Dragonnet',               art: 'dragon',   v: 0.9,  was: 'dragon', plus: { bones: 1 }, plusText: 'deux fois plus de fossiles' },
      { id: 'luciole1', role: 'gains', rarity: 'commun',     name: 'Luciole',                 art: 'luciole',  v: 0.1 },
      { id: 'luciole2', role: 'gains', rarity: 'rare',       name: 'Luciole de jade',         art: 'luciole',  v: 0.2,  was: 'luciole' },
      { id: 'luciole3', role: 'gains', rarity: 'epique',     name: 'Luciole améthyste',       art: 'luciole',  v: 0.35 },
      { id: 'scarabee', role: 'gains', rarity: 'legendaire', name: 'Scarabée d’or',           art: 'scarabee', v: 0.75 },
    ],
  },
  gasDamage: 30, turboSeconds: 6, drill: 4, alien: { taps: 3, gems: 1 }, comboMax: 12, heatSeconds: 12, heatMult: 30,
  oreChance: 0.2, oreHp: 1.5,
  chestChance: 0.012, chestMult: 25, chestPowerChance: 0.35,
  upgrades: [
    { id: 'pioche',  name: 'Pioche',   cost: 10,  growth: 1.22, max: Infinity },
    { id: 'cadence', name: 'Cadence',  cost: 60,  growth: 1.6, max: 30 },
    { id: 'chance',  name: 'Critique', cost: 150, growth: 1.7, max: 25 },
    { id: 'negoce',  name: 'Négoce',   cost: 250, growth: 1.6, max: Infinity },
  ],
  baseRate: 3.5, critMult: 5,
  generators: [
    { id: 'wagonnet',  name: 'Wagonnet',   cost: 25,     rate: 0.5,    from: 3 },
    { id: 'treuil',    name: 'Treuil',     cost: 300,    rate: 2,      from: 12 },
    { id: 'foreuse',   name: 'Foreuse',    cost: 3200,   rate: 13,     from: 25 },
    { id: 'tapis',     name: 'Tapis roulant', cost: 3.6e4, rate: 85,  from: 45 },
    { id: 'fonderie',  name: 'Fonderie',   cost: 4.2e5,  rate: 580,   from: 70 },
    { id: 'excavatrice', name: 'Excavatrice', cost: 5e6, rate: 4000,   from: 100 },
    { id: 'raffinerie',  name: 'Raffinerie',  cost: 6.5e7, rate: 29000, from: 135 },
    { id: 'reacteur',  name: 'Réacteur',   cost: 9e8,    rate: 2.2e5,  from: 175 },
  ],
  genGrowth: 1.15,
  milestones: [10, 25, 50, 100, 150, 200, 300, 400],
  // blocks / seconds : prix = blocs de roche + secondes de revenu passif
  powers: [
    { id: 'dynamite', name: 'Dynamite',  desc: 'Explose tout autour', duration: 0,  cooldown: 20, blocks: 14, seconds: 8, dmg: 25 },
    { id: 'frenesie', name: 'Frénésie',  desc: 'Cadence x3',          duration: 12, cooldown: 60, blocks: 25, seconds: 15 },
  ],
  // Bonus à attraper, un par un : secondes avant le tout premier, puis entre deux, et durée de présence à l'écran.
  events: {
    first: 60, every: [240, 300], life: 20, gift: { blocks: 25, seconds: 45 },
    list: [
      { id: 'piece',  name: 'Pièce',  mult: 2, duration: 30, text: 'Gains x2 pendant 30 s' },
      { id: 'eclair', name: 'Éclair', mult: 2, duration: 30, text: 'Cadence x2 pendant 30 s' },
      { id: 'cadeau', name: 'Cadeau', duration: 0 },
    ],
  },
  // Événements de la mine, un à la fois : secondes de jeu avant le tout premier, puis entre la fin d'un et le début du suivant.
  // seconds : durée. c : couleur du bandeau. Gains { blocks, seconds } : blocs de roche + secondes de revenu passif.
  mineEvents: {
    first: 40, every: [45, 75],
    list: [
      // more : part de la roche proche changée en minerai au départ
      { id: 'minerais', icon: 'chaine',   name: 'Minerais x2',      seconds: 20, c: '#2F7F5A', text: 'Minerais et coffres paient double', mult: 2, more: 0.2 },
      // dmg : coups de pioche infligés aux voisins ; share : part de vie retirée au minimum, sauf aux dalles
      { id: 'boum',     icon: 'dynamite', name: 'Blocs explosifs',  seconds: 15, c: '#C2353D', text: 'Casser un bloc fait tout sauter', dmg: 3, share: 0.4 },
      // mult : valeur par rapport à un minerai moyen de cette profondeur ; rows : hauteur de la veine
      { id: 'veine',    icon: 'orbloc',   name: 'Veine dorée',      seconds: 18, c: '#9A5B00', text: 'Casse l’or avant qu’il disparaisse', mult: 3, rows: 6 },
      { id: 'pluie',    icon: 'pepite',   name: 'Pluie de pépites', seconds: 14, c: '#2A5DB8', text: 'Passe dessus pour les ramasser', gap: 0.6, gift: { blocks: 2, seconds: 2 } },
      // share : part de vie perdue à chaque secousse, sans jamais descendre sous « floor »
      { id: 'seisme',   icon: 'seisme',   name: 'Séisme',           seconds: 14, c: '#7A4A2E', text: 'La roche se fissure, fonce !', gap: 1.4, share: 0.2, floor: 0.1 },
      // pace : part du rythme théorique du joueur à tenir pour réussir
      { id: 'defi',     icon: 'cadence',  name: 'Défi éclair',      seconds: 20, c: '#7A35B0', text: 'Casse {n} blocs à temps', pace: 0.6, gift: { blocks: 25, seconds: 30 } },
      { id: 'voleur',   icon: 'voleur',   name: 'Au voleur !',      seconds: 15, c: '#4A3F6B', text: 'Touche-le {n} fois', taps: 5, hit: { blocks: 2, seconds: 2 }, gift: { blocks: 15, seconds: 15 }, gems: 1 },
    ],
  },
  // Gardiens : un monstre dort dans la dalle à « at » mètres et bloque le passage. Le premier coup le réveille.
  // hp : vie en blocs de roche de cette profondeur. weak : force d'un coup sur la cible. move : secondes entre deux places de la cible.
  // shield [ouvert, fermé] : secondes sans puis avec carapace. fakes : fausses cibles. rocks : secondes entre deux projectiles, lancés sur la taupe.
  // Chaque défaite retire « tired » de sa vie, jusqu'à « least ». gift : prime de victoire, comfort : au plus, en cas de défaite.
  // gems et un œuf : à la première victoire seulement. Il revient après un rebirth, pour la prime.
  guards: {
    seconds: 30, intro: 1.3, weak: 3, warn: 1.1, stun: 1.2, tired: 0.1, least: 0.4, eggs: 1,
    gift: { blocks: 80, seconds: 120 }, comfort: { blocks: 15, seconds: 15 },
    list: [
      { id: 'ver',        name: 'Ver glouton',         at: 50,  hp: 18, move: 3,   gems: 5,  c: '#B23A63', text: 'Vise la cible, elle bouge !' },
      { id: 'crabe',      name: 'Crabe de granit',     at: 100, hp: 7, move: 2.6, gems: 10, c: '#4F5C85', shield: [5, 1.8], text: 'Frappe quand sa carapace s’ouvre' },
      { id: 'yeti',       name: 'Yéti',                at: 150, hp: 5, move: 2.8, gems: 15, c: '#2A6A9E', rocks: 3.6, text: 'Esquive ses boules de neige' },
      { id: 'salamandre', name: 'Salamandre de lave',  at: 200, hp: 6, move: 2.6, gems: 20, c: '#A8361F', rocks: 4, fakes: 1, text: 'Une seule cible est la vraie' },
      { on: 'lune', id: 'poulpe', name: 'Poulpe lunaire', at: 50,  hp: 36, move: 2.6, gems: 20, c: '#6A3BA8', fakes: 2, text: 'Une seule cible est la vraie' },
      { on: 'lune', id: 'oursin', name: 'Oursin de givre', at: 100, hp: 24, move: 2.6, gems: 30, c: '#1F6F94', shield: [5, 1.8], rocks: 4.2, text: 'Esquive, vise quand il s’ouvre' },
      { on: 'lune', id: 'reine',  name: 'Reine alien',  at: 150, hp: 11, move: 2.3, gems: 40, c: '#2C6B2F', shield: [7, 1.5], rocks: 4, fakes: 1, text: 'Esquive et trouve la vraie cible' },
    ],
  },
  // Cadeaux de connexion : un par date, dans l'ordre, puis on recommence. Un jour manqué ne fait rien perdre.
  // from : blocs cassés avant de le proposer à un nouveau joueur.
  // money { blocks, seconds } : blocs de roche + secondes de revenu passif ; stock : pouvoirs offerts ; eggs : œufs de familier.
  login: {
    from: 40,
    days: [
      { icon: 'coin',      money: { blocks: 40, seconds: 120 } },
      { icon: 'gemme',     gems: 3 },
      { icon: 'dynamite',  money: { blocks: 100, seconds: 300 }, stock: { dynamite: 2 } },
      { icon: 'gemme',     gems: 6 },
      { icon: 'frenesie',  money: { blocks: 250, seconds: 900 }, stock: { frenesie: 2 } },
      { icon: 'gemme',     gems: 10 },
      { icon: 'oeuf',      eggs: 1, gems: 20 },
    ],
  },
  // Quête du jour : une par date, tirée dans cette liste. from : record minimal pour qu'elle puisse sortir.
  daily: {
    gems: 5,
    list: [
      { id: 'blocks',   need: 150, from: 0,  text: 'Casse 150 blocs' },
      { id: 'dug',      need: 60,  from: 0,  text: 'Creuse 60 m au total' },
      { id: 'ores',     need: 50,  from: 0,  text: 'Récolte 50 minerais' },
      { id: 'powers',   need: 5,   from: 0,  text: 'Utilise 5 pouvoirs' },
      { id: 'crits',    need: 60,  from: 25, text: 'Réussis 60 coups critiques' },
      { id: 'caught',   need: 2,   from: 25, text: 'Attrape 2 bonus à l’écran' },
      { id: 'specials', need: 8,   from: 75, text: 'Casse 8 surprises de couche' },
    ],
  },
  // Succès par paliers : [objectif, gemmes roses]. stat : compteur suivi depuis le début, jamais remis à zéro.
  feats: [
    { id: 'fond',     icon: 'foreuse',  name: 'Spéléologue',  stat: 'best',     text: 'Descends à {n} m',              tiers: [[25, 1], [50, 2], [100, 4], [150, 6], [200, 8]] },
    { id: 'lune',     icon: 'lune',     name: 'Astronaute',   stat: 'moon',     text: 'Descends à {n} m sur la Lune',  tiers: [[25, 5], [100, 10], [200, 20]] },
    { id: 'blocs',    icon: 'pioche',   name: 'Casseur',      stat: 'blocks',   text: 'Casse {n} blocs',               tiers: [[100, 1], [1000, 3], [10000, 8]] },
    { id: 'usine',    icon: 'wagonnet', name: 'Industriel',   stat: 'gens',     text: 'Installe {n} générateurs',      tiers: [[50, 2], [250, 5]] },
    { id: 'pouvoirs', icon: 'dynamite', name: 'Artificier',   stat: 'powers',   text: 'Utilise {n} pouvoirs',          tiers: [[10, 1], [100, 4]] },
    { id: 'crit',     icon: 'chance',   name: 'Coup de maître', stat: 'crits',  text: 'Réussis {n} coups critiques',   tiers: [[100, 1], [1000, 3]] },
    { id: 'coffres',  icon: 'coffre',   name: 'Pilleur',      stat: 'chests',   text: 'Ouvre {n} coffres',             tiers: [[10, 2], [50, 5]] },
    { id: 'bonus',    icon: 'ev-piece', name: 'Bons réflexes', stat: 'caught',  text: 'Attrape {n} bonus à l’écran',   tiers: [[3, 2], [25, 5]] },
    { id: 'carnet',   icon: 'geode',    name: 'Explorateur',  stat: 'found',    text: 'Découvre {n} surprises',        tiers: [[2, 1], [5, 5], [9, 10]] },
    { id: 'rebirth',  icon: 'gemme',    name: 'Phénix',       stat: 'runs',     text: 'Rebirths : {n}',                tiers: [[1, 2], [5, 4], [20, 8]] },
    { id: 'style',    icon: 'boutique', name: 'Élégance',     stat: 'looks',    text: 'Cosmétiques achetés : {n}',     tiers: [[1, 2], [6, 8]] },
    { id: 'jours',    icon: 'trophee',  name: 'Fidèle',       stat: 'days',     text: 'Quêtes du jour finies : {n}',   tiers: [[3, 3], [14, 8]] },
    { id: 'chaine',   icon: 'chaine',   name: 'Sans fausse note', stat: 'bestChain', text: 'Chaîne de {n} minerais',   tiers: [[6, 1], [12, 3], [25, 8]] },
    { id: 'musee',    icon: 'os',       name: 'Paléontologue', stat: 'skeletons', text: 'Squelettes complets : {n}', tiers: [[1, 5], [3, 10], [6, 25]] },
    { id: 'gardiens', icon: 'gardien',  name: 'Chasseur de monstres', stat: 'guards', text: 'Gardiens différents vaincus : {n}', tiers: [[1, 3], [4, 10], [7, 25]] },
    { id: 'compagnons', icon: 'oeuf',   name: 'Bien entouré', stat: 'pets',     text: 'Familiers différents : {n}',    tiers: [[1, 3], [5, 8], [10, 20]] },
  ],
  // Rebirth : gemmes roses gagnées selon la profondeur, dépensées en bonus permanents.
  // Prix d'un bonus : cost x (niveau + 1). step : gain par niveau.
  rebirth: { depth: 75, from: 50, gems: 3, power: 1.6 },
  blueRate: 10, // gemmes roses pour 1 diamant bleu
  // Seulement dans l'application Android. packs : id du produit dans la Play Console, qui fixe aussi le prix. blue : diamants bleus reçus.
  // ad : diamants par vidéo regardée jusqu'au bout, et vidéos par jour.
  store: {
    packs: [
      { id: 'diamants_petit', name: 'Poignée', blue: 3 },
      { id: 'diamants_moyen', name: 'Bourse',  blue: 8 },
      { id: 'diamants_grand', name: 'Coffre',  blue: 18 }, // de quoi acheter tous les cosmétiques
    ],
    ad: { blue: 1, perDay: 2 },
  },
  // Cosmétiques, en diamants bleus, sans effet sur le jeu. Le premier de chaque liste est offert.
  skins: [
    { id: 'base',    name: 'Classique', cost: 0, fur: '#5A4A78', belly: '#8875A8', helmet: '#FFC531', brim: '#E09A12' },
    { id: 'rousse',  name: 'Rousse',    cost: 1, fur: '#B9562B', belly: '#F3C08B', helmet: '#4C8DF0', brim: '#2A5DB8' },
    { id: 'menthe',  name: 'Menthe',    cost: 3, fur: '#2A8C79', belly: '#A7E8D3', helmet: '#F27DB2', brim: '#C2447F' },
    { id: 'polaire', name: 'Polaire',   cost: 5, fur: '#C9D8EA', belly: '#FFFFFF', helmet: '#F2545B', brim: '#B93640' },
    // Introuvables en boutique : bones = squelettes complets demandés
    { id: 'os',      name: 'Vieil os',  bones: 2, fur: '#D8C7A0', belly: '#FFF9E8', helmet: '#7A4A2E', brim: '#4F2E1D' },
    { id: 'obsi',    name: 'Obsidienne', bones: 4, fur: '#2B2836', belly: '#7A62C9', helmet: '#4FE0C0', brim: '#1F9C84' },
    { id: 'legende', name: 'Légende',   bones: 6, fur: '#F0AE1C', belly: '#FFF3C4', helmet: '#8B3FC7', brim: '#5C2489' },
    // Introuvable en boutique : offerte au cœur de la Lune
    { id: 'cosmo',   name: 'Cosmo', gift: true, fur: '#E9E6F2', belly: '#FF9A2E', helmet: '#FFFFFF', brim: '#4C8DF0' },
  ],
  // Méga pioches, en gemmes roses : w blocs de large, h de haut, tous frappés à pleine force. Bonus permanent.
  // fx : effets ajoutés à chaque coup, réglés juste en dessous.
  megas: [
    { id: 'm31', name: 'Pioche de feu',    w: 3, h: 1, cost: 50,  fx: ['feu'],    text: 'Les blocs touchés brûlent pendant 3 s, même sans toi.' },
    { id: 'm41', name: 'Pioche de glace',  w: 4, h: 1, cost: 120, fx: ['glace'],  text: 'Un bloc gelé éclate dès qu’il lui reste un quart de vie.' },
    { id: 'm22', name: 'Pioche de foudre', w: 2, h: 2, cost: 150, fx: ['foudre'], text: 'Un éclair frappe parfois un minerai voisin, 4 fois plus fort.' },
    { id: 'm33', name: 'Pioche légendaire', w: 3, h: 3, cost: 800, fx: ['feu', 'glace', 'foudre'], text: 'Feu, glace et foudre en même temps.' },
  ],
  // burn : force de pioche infligée par seconde ; iceAt : part de vie où le bloc gelé éclate ; bolt : chance par coup et force
  fx: { burnSeconds: 3, burn: 1, iceAt: 0.25, boltChance: 0.12, bolt: 4 },
  picks: [
    { id: 'base',  name: 'Acier', cost: 0, head: '#C9C6DA', handle: '#A9683B' },
    { id: 'rubis', name: 'Rubis', cost: 1, head: '#F2545B', handle: '#5B4680' },
    { id: 'azur',  name: 'Azur',  cost: 3, head: '#5CC4FF', handle: '#2A5DB8' },
    { id: 'or',    name: 'Or',    cost: 5, head: '#FFC531', handle: '#7A2F3A' },
  ],
  // Minage auto : creuse à une part de la cadence normale (base + step par niveau), après « idle » secondes sans jouer.
  auto: { idle: 0.8, base: 0.2 },
  perks: [
    { id: 'auto',     icon: 'auto',     name: 'Minage auto', cost: 2, step: 0.1,  max: 4, text: 'de ta cadence' },
    { id: 'force',    icon: 'pioche',   name: 'Pioche',      cost: 1, step: 0.3,  max: Infinity, text: 'force' },
    { id: 'gains',    icon: 'negoce',   name: 'Gains',       cost: 1, step: 0.25, max: Infinity, text: 'argent gagné' },
    { id: 'usine',    icon: 'foreuse',  name: 'Générateurs', cost: 1, step: 0.3,  max: Infinity, text: 'production' },
    { id: 'vitesse',  icon: 'cadence',  name: 'Cadence',     cost: 2, step: 0.05, max: 10, text: 'vitesse de frappe' },
    { id: 'chance',   icon: 'trefle',   name: 'Chance',      cost: 2, step: 0.08, max: 10, text: 'minerais et coffres' },
    { id: 'depart',   icon: 'fusee',    name: 'Bon départ',  cost: 2, step: 4,    max: 5,  text: 'niveaux de pioche au départ' },
  ],
  offlineHours: 8, offlineMinSeconds: 60,
};
if (typeof module !== 'undefined') module.exports = CONFIG;
