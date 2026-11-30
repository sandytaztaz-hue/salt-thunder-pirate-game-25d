// Salt & Thunder — shared constants. Every number here is ours: our ship, our
// prices, our storm clock. Nothing is copied from any other entry.
export const VIEW_W = 1280;
export const VIEW_H = 480;
export const HORIZON_Y = 148;
export const STEP = 1 / 60;

// The charted sea the game plays on (world units; the camera follows the Kestrel).
export const WORLD_W = 2600;
export const WORLD_H = 1000;

export const PLAYER = {
  name: 'KESTREL',
  captain: 'ADM. MARA VOSS',
  hullMax: 160,
  crewMax: 14,
  powderStart: 24,
  goldStart: 512,
  guns: 6,
  reloadSeconds: 1.9,
  turnRate: 1.9,
  baseSpeed: 150,
};

export const GOAL_GOLD = 800;
export const STORM_SECONDS = 300;

// Wind: direction the wind blows TOWARD, in radians (0 = east, up is -y).
export const WIND = { angle: -0.5, knots: 15 };

export const SAILS = [
  { key: 'REEFED', label: 'REEFED', factor: 0.45 },
  { key: 'BATTLE', label: 'BATTLE SAIL', factor: 0.7 },
  { key: 'FULL', label: 'FULL CANVAS', factor: 1.0 },
];

// Our own commodities and prices (gold per unit). Port prices drift with the seed.
export const GOODS = [
  { key: 'salt', label: 'Sea Salt', base: 12, hold: 6 },
  { key: 'rum', label: 'Dark Rum', base: 18, hold: 5 },
  { key: 'powder', label: 'Powder Kegs', base: 24, hold: 7 },
  { key: 'relics', label: 'Sunken Relics', base: 40, hold: 2 },
];

export const ENEMIES = [
  {
    key: 'eel',
    name: 'RED EEL',
    captain: "CAPT. BRINE 'THE EEL'",
    kind: 'sloop',
    sail: 'red',
    hull: 90,
    guns: 4,
    reloadSeconds: 2.6,
    bounty: 140,
    spawn: { x: 420, y: 300 },
  },
  {
    key: 'gale',
    name: 'STORM GALE',
    captain: "CAPT. FENN 'GALE'",
    kind: 'sloop',
    sail: 'red',
    hull: 90,
    guns: 4,
    reloadSeconds: 2.8,
    bounty: 140,
    spawn: { x: 2150, y: 620 },
  },
  {
    key: 'tide',
    name: 'BLACK TIDE',
    captain: "CAPT. ORRO 'THE TIDE'",
    kind: 'galleon',
    sail: 'dark',
    hull: 170,
    guns: 8,
    reloadSeconds: 3.4,
    bounty: 260,
    spawn: { x: 2050, y: 260 },
  },
];

export const ISLANDS = [
  { key: 'home', name: 'SALTQUAY', x: 180, y: 700, kind: 'port', note: 'Home port — repairs here' },
  { key: 'wreck', name: 'WRECK OF THE MERIDIAN', x: 900, y: 430, kind: 'wreck', note: 'Salvage: 120 gold' },
  { key: 'isle', name: 'TREASURE ISLE', x: 2380, y: 500, kind: 'treasure', note: 'The prize — reach it with 800 gold' },
  { key: 'reef', name: 'SHATTER REEF', x: 1450, y: 820, kind: 'reef', note: 'Shallow water — slow going' },
];

export const GORM = {
  name: 'GORM THE TIDEBREAKER',
  hull: 400,
  slamSeconds: 9,
  slamDamage: 22,
};

export const BEST_KEY = 'salt-thunder-best-gold';
