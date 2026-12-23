// Tous les réglages d'équilibrage du jeu sont ici.
const CONFIG = {
  saveKey: 'filon.save.v1',
  cols: 6,
  layerSize: 25,
  rock: { hp: 7, hpGrowth: 1.08, value: 1, valueGrowth: 1.065, gateHp: 4, softStart: 0.36 },
  layers: [
    { name: 'Terre',      c: '#C98A55', bg: '#6E4630' },
    { name: 'Argile',     c: '#DB7355', bg: '#74362F' },
    { name: 'Calcaire',   c: '#DCC9A0', bg: '#77684F' },
    { name: 'Granit',     c: '#A3A0B4', bg: '#4F4B62' },
    { name: 'Mousse',     c: '#7DB081', bg: '#365440' },
    { name: 'Glace',      c: '#94CFE3', bg: '#38657D' },
    { name: 'Améthyste',  c: '#A483D1', bg: '#4A3370' },
    { name: 'Basalte',    c: '#6F6C85', bg: '#302D42' },
    { name: 'Magma',      c: '#E2683C', bg: '#6B2420' },
    { name: 'Noyau',      c: '#F0A1B4', bg: '#7D3553' },
  ],
  // from : profondeur d'apparition ; mult : valeur par rapport à la roche ; w : fréquence relative
  ores: [
    { id: 'charbon', name: 'Charbon', from: 0,   mult: 3,  w: 10, c: '#3A3346' },
    { id: 'cuivre',  name: 'Cuivre',  from: 8,   mult: 5,  w: 8,  c: '#F08A3C' },
    { id: 'argent',  name: 'Argent',  from: 25,  mult: 8,  w: 6,  c: '#EEF2F7' },
    { id: 'or',      name: 'Or',      from: 50,  mult: 14, w: 4,  c: '#FFC531' },
    { id: 'rubis',   name: 'Rubis',   from: 75,  mult: 24, w: 2.5, c: '#E8304F' },
    { id: 'saphir',  name: 'Saphir',  from: 110, mult: 40, w: 1.6, c: '#2F6BE4' },
    { id: 'diamant', name: 'Diamant', from: 150, mult: 80, w: 0.9, c: '#9FF3F5' },
  ],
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
    { id: 'ruee',     name: 'Ruée',      desc: 'Gains x3',            duration: 20, cooldown: 90, blocks: 35, seconds: 20 },
  ],
  prestigeDepth: 100, shardBonus: 0.1,
  offlineHours: 8, offlineMinSeconds: 60,
};
if (typeof module !== 'undefined') module.exports = CONFIG;
