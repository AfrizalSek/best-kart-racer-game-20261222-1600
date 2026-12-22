// DRIFTBANK GP — static data: circuits, karts, drivers, weather, surfaces, cups, medals.
// Every scale number in the title is a real entry in the tables below (counted by __game.counts()).
(function () {
  'use strict';
  var DB = window.DB = window.DB || {};

  // Deterministic seeded RNG (mulberry32) — same seed, same circuit, every machine.
  DB.rng = function (seed) {
    var a = (seed >>> 0) || 1;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  DB.clamp = function (v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; };
  DB.lerp = function (a, b, t) { return a + (b - a) * t; };
  DB.fmt = function (v, d) { return v.toFixed(d == null ? 2 : d).replace('.', ','); };

  // 24 seeded circuits. seed -> closed spline in trackgen.js; reverse gear = 48 layouts.
  // theme: sky top/horizon, ground, track tint; surface + home weather index into tables below.
  var C = [
    ['Harbour Hairpin GP', 1101, '#2b6fd6', '#bfe6ff', '#3f9e4d', 0, 0],
    ['Volcano Rim Circuit', 2202, '#7a3b8f', '#ffb27a', '#5c7a3a', 1, 3],
    ['Palm Coast Sprint', 3303, '#1e9bd8', '#d8f6ff', '#58b368', 0, 0],
    ['Neon Dockyard Loop', 4404, '#1b2450', '#5a6fd6', '#2e6b46', 0, 4],
    ['Bamboo Forest Run', 5505, '#3a8f6e', '#d9f2c9', '#2f7d3e', 2, 1],
    ['Desert Mirage Mile', 6606, '#e08a3c', '#ffe3b3', '#c9a45c', 2, 0],
    ['Glacier Pass GP', 7707, '#7fb6e8', '#eef7ff', '#dfeaf2', 1, 5],
    ['Old Town Cobble Cup', 8808, '#5a7fd6', '#f2ddba', '#6d9e57', 1, 2],
    ['Coral Bay Circuit', 9909, '#1493c9', '#c9f2ff', '#4da95e', 0, 0],
    ['Thunder Ridge Raceway', 10110, '#46506e', '#aab6cc', '#4a7a44', 0, 3],
    ['Sakura Valley Loop', 11111, '#d67fb0', '#ffe3f0', '#5da653', 0, 1],
    ['Canyon Echo GP', 12112, '#c96a3c', '#ffd9ae', '#b08a4e', 2, 0],
    ['Midnight Metro Ring', 13113, '#141c3d', '#4a5a9e', '#2c5c40', 0, 4],
    ['Rice Terrace Climb', 14114, '#4a9e6e', '#e6f5c9', '#69b84a', 2, 1],
    ['Aurora Ice Shelf', 15115, '#1e3a6e', '#7fe8c9', '#e8f2f8', 1, 5],
    ['Market Street Dash', 16116, '#d68a3c', '#ffe9c9', '#5c9e4e', 1, 2],
    ['Mangrove Swamp GP', 17117, '#2e7d6e', '#c9ecd9', '#3e7d3a', 2, 1],
    ['Summit Cloud Circuit', 18118, '#6ea8e8', '#ffffff', '#7ab86a', 0, 2],
    ['Ember Foundry Loop', 19119, '#6e2e2e', '#ff9e6e', '#4e6e3e', 1, 3],
    ['Lagoon Boardwalk GP', 20120, '#1ea8b8', '#d3fbff', '#52ad63', 0, 0],
    ['Pinewood Hollow Run', 21121, '#3a6e9e', '#cfe6d9', '#2e6e38', 2, 4],
    ['Golden Steppe Mile', 22122, '#e0a83c', '#fff0c9', '#b8a84e', 2, 0],
    ['Rainforest Falls GP', 23123, '#1e7d5c', '#c9f2dd', '#2f8f46', 0, 1],
    ['Champions Crown Final', 24124, '#3c2e7d', '#ffd76e', '#3f8f52', 0, 0]
  ];
  DB.CIRCUITS = C.map(function (c, i) {
    return { id: i, name: c[0], seed: c[1], sky: c[2], horizon: c[3], ground: c[4], surface: c[5], weather: c[6] };
  });

  // 12 karts: distinct colour + stat spread (top km/h, accel, grip, drift-bank rate).
  var K = [
    ['Crimson Comet', '#e8323c', 122, 0.92, 0.90, 1.00], ['Azure Arrow', '#2470e8', 120, 0.95, 0.94, 1.02],
    ['Solar Hornet', '#f5b81e', 124, 0.88, 0.86, 1.08], ['Violet Viper', '#8a3ce8', 121, 0.94, 0.92, 1.05],
    ['Mint Missile', '#1ec98a', 119, 0.97, 0.96, 0.98], ['Coral Charger', '#ff6e4a', 123, 0.90, 0.88, 1.04],
    ['Indigo Ghost', '#3c4ad8', 118, 0.96, 0.98, 1.10], ['Rose Rocket', '#f24a9e', 122, 0.93, 0.90, 1.03],
    ['Lime Lightning', '#8ad81e', 125, 0.86, 0.84, 1.06], ['Teal Tornado', '#14b8c9', 120, 0.94, 0.95, 1.01],
    ['Amber Ace', '#e88a1e', 121, 0.91, 0.91, 1.07], ['Pearl Phantom', '#e8e4da', 119, 0.95, 0.97, 1.09]
  ];
  DB.KARTS = K.map(function (k, i) {
    return { id: i, name: k[0], color: k[1], topKmh: k[2], accel: k[3], grip: k[4], drift: k[5], number: i + 1 };
  });

  // 8 named AI drivers with temperaments (skill, aggression, drift love, item cunning).
  var D = [
    ['MIRA "APEX" SOL', 0.97, 0.55, 0.95, 0.70], ['KOBO TANAKA', 0.93, 0.80, 0.85, 0.60],
    ['LENA VOSS', 0.95, 0.40, 0.90, 0.85], ['DIEGO MAR', 0.90, 0.95, 0.75, 0.50],
    ['SARI WULAN', 0.92, 0.60, 1.00, 0.75], ['OTTO BRANDT', 0.88, 0.70, 0.65, 0.90],
    ['NIA OKAFOR', 0.94, 0.65, 0.88, 0.80], ['REX CALLAHAN', 0.89, 1.00, 0.80, 0.45]
  ];
  DB.DRIVERS = D.map(function (d, i) {
    return { id: i, name: d[0], skill: d[1], aggression: d[2], driftLove: d[3], cunning: d[4] };
  });
  // Grid filler so the field is 12: player + 8 named + 3 club racers.
  DB.CLUB = ['PIP CLUB', 'JO CLUB', 'SAM CLUB'].map(function (n, i) {
    return { id: 100 + i, name: n, skill: 0.82 + i * 0.02, aggression: 0.5, driftLove: 0.6, cunning: 0.5 };
  });

  // 6 weathers: grip multiplier, visibility (fog metres), precipitation kind.
  DB.WEATHERS = [
    { name: 'Clear Sun', grip: 1.00, fog: 900, precip: 'none' },
    { name: 'Warm Drizzle', grip: 0.88, fog: 420, precip: 'rain' },
    { name: 'Overcast', grip: 0.96, fog: 620, precip: 'none' },
    { name: 'Storm Front', grip: 0.80, fog: 340, precip: 'storm' },
    { name: 'Night Lights', grip: 0.97, fog: 520, precip: 'none' },
    { name: 'Snow Drift', grip: 0.78, fog: 300, precip: 'snow' }
  ];

  // 3 surfaces: grip + bumpiness (visual shake + scrub).
  DB.SURFACES = [
    { name: 'Smooth Asphalt', grip: 1.00, bump: 0.0 },
    { name: 'Cobble & Ice', grip: 0.90, bump: 0.6 },
    { name: 'Gravel Edge', grip: 0.86, bump: 1.0 }
  ];

  // 4 cups x 5 races = 20 cup races over the 24 circuits.
  DB.CUPS = [
    { name: 'Harbour Cup', races: [0, 2, 8, 19, 4] },
    { name: 'Summit Cup', races: [6, 17, 14, 1, 9] },
    { name: 'Lantern Cup', races: [3, 12, 15, 10, 20] },
    { name: 'Crown Cup', races: [11, 5, 21, 22, 23] }
  ];
  DB.CUP_POINTS = [15, 12, 10, 8, 7, 6, 5, 4, 3, 2, 1, 0];

  // 60 medals: 15 real conditions x 4 cups, each earned in that cup.
  var MEDAL_DEFS = [
    ['Champion', 'Win the cup'], ['Podium', 'Finish the cup top 3'], ['S Grade', 'Earn grade S in any race'],
    ['Banker', 'Bank 3,00s of drift boost in one race'], ['No Spin', 'Finish a race without spinning'],
    ['Comeback', 'Gain 6 places in one race'], ['Rocket Ace', 'Hit 3 rivals with rockets'],
    ['Shortcut Finder', 'Take the shortcut every lap'], ['Clean Sheet', 'No item hits taken in a race'],
    ['Photo Finish', 'Win by under 0,50s'], ['Lap Record', 'Set the fastest lap'],
    ['Drift King', 'One drift banking +0,60s'], ['Star Power', 'Finish top 3 using a star'],
    ['Reverse Master', 'Win a reverse-layout race'], ['Perfect Cup', 'Win all 5 races']
  ];
  DB.MEDALS = [];
  DB.CUPS.forEach(function (cup) {
    MEDAL_DEFS.forEach(function (m) {
      DB.MEDALS.push({ cup: cup.name, name: cup.name + ' — ' + m[0], condition: m[1] });
    });
  });

  // Items. Position-based roulette tables live in items.js.
  DB.ITEMS = {
    turbo: { name: 'TURBO', icon: '»', color: '#f5b81e' },
    triple: { name: 'TRIPLE TURBO', icon: '»»»', color: '#ff8a1e' },
    rocket: { name: 'ROCKET', icon: '➤', color: '#e8323c' },
    banana: { name: 'BANANA', icon: '◠', color: '#f5e81e' },
    shield: { name: 'SHIELD', icon: '◯', color: '#3cc9e8' },
    star: { name: 'STAR', icon: '★', color: '#ffe83c' }
  };

  DB.TITLE = 'DRIFTBANK GP';
  DB.THESIS = 'Drift before the board, bank the boost: every metre of drift pays +0,04s — hold past the board and you spin.';
  DB.SCALE = '24 CIRCUITS ×2 = 48 LAYOUTS · 12 KARTS · 8 DRIVERS · 6 WEATHERS · 3 SURFACES · 4 CUPS · 60 MEDALS';
  DB.BANK_PER_METRE = 0.04;   // seconds of boost banked per metre drifted
  DB.BANK_CAP = 0.68;         // meter full at 0,68s (cover: +0,42s = 62%)
  DB.LAPS = 3;
})();
