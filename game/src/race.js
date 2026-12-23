// Race orchestration: grid, countdown, positions, laps, finish order, grades, cup points.
(function () {
  'use strict';
  var DB = window.DB;

  DB.newRace = function (opts) {
    opts = opts || {};
    var circuit = DB.CIRCUITS[opts.circuit == null ? 0 : opts.circuit];
    var track = DB.buildTrack(circuit, !!opts.reverse);
    var race = {
      circuit: circuit, track: track, reverse: !!opts.reverse,
      state: 'countdown', countdown: 3.6, time: 0, tick: 0,
      rnd: DB.rng((opts.seed || 12345) >>> 0), events: [], banner: null, bannerTime: 0,
      cup: opts.cup == null ? null : opts.cup, cupRace: opts.cupRace || 0,
      cupPoints: opts.cupPoints || null, paused: false, scene: opts.scene || null
    };
    // 12-kart grid: player + 8 named drivers + 3 club racers, shuffled kart colours.
    var drivers = DB.DRIVERS.concat(DB.CLUB);
    var kartOrder = DB.KARTS.slice();
    for (var i = kartOrder.length - 1; i > 0; i--) {
      var j = Math.floor(race.rnd() * (i + 1)), tmp = kartOrder[i]; kartOrder[i] = kartOrder[j]; kartOrder[j] = tmp;
    }
    race.karts = [];
    race.player = DB.makeKart(DB.KARTS[0], { name: 'YOU', skill: 1, aggression: 0.6, driftLove: 0.9, cunning: 0.7 }, true, 5);
    race.karts.push(race.player);
    drivers.forEach(function (driver, idx) {
      var def = kartOrder[idx % kartOrder.length];
      if (def === DB.KARTS[0]) def = kartOrder[(idx + 3) % kartOrder.length];
      race.karts.push(DB.makeKart(def, driver, false, idx < 5 ? idx : idx + 1));
    });
    // Grid slots: two columns behind the start line, player mid-pack (slot 6).
    race.karts.forEach(function (kart) {
      var row = Math.floor(kart.gridSlot / 2), col = kart.gridSlot % 2;
      kart.s = DB.wrapS(-12 - row * 7.5, track.length);
      kart.lat = col === 0 ? -3.4 : 3.4;
      kart.lap = 0; kart.sector = 3; // crossing the line first time starts lap 1 properly
      kart.progress = kart.s - track.length;
      kart.position = kart.gridSlot + 1;
      kart.startPosition = kart.position;
    });
    DB.initItems(race);
    race.order = race.karts.slice();
    return race;
  };

  DB.stepRace = function (race, playerInput, dt) {
    race.tick++;
    race.events = [];
    if (race.state === 'countdown') {
      race.countdown -= dt;
      if (race.countdown <= 0) { race.state = 'race'; race.events.push({ type: 'go' }); }
      return race.events;
    }
    if (race.state !== 'race') return race.events;
    race.time += dt;
    if (race.bannerTime > 0) race.bannerTime -= dt;

    race.karts.forEach(function (kart) {
      if (kart.finished) { // victory cruise so the field keeps moving behind the podium
        DB.stepKart(race, kart, { steer: DB.clamp(-kart.lat * 0.1, -1, 1), gas: true, brake: false, drift: false }, dt);
        return;
      }
      var input = kart.isPlayer ? playerInput : DB.aiInput(race, kart, dt);
      if (input.item) DB.useItem(race, kart);
      DB.stepKart(race, kart, input, dt);
    });
    DB.stepItems(race, dt);
    DB.updatePositions(race);

    var p = race.player;
    p.stats.placesGained = Math.max(p.stats.placesGained, p.startPosition - p.position);
    if (p.finished && race.state === 'race') {
      race.state = 'finish';
      race.result = DB.raceResult(race);
      // Medals unlock from this race's proven stats; cabinet shows the new ones.
      race.newMedals = DB.awardMedals(race, race.result);
      race.events.push({ type: 'raceFinish', result: race.result });
    }
    return race.events;
  };

  DB.updatePositions = function (race) {
    race.order = race.karts.slice().sort(function (a, b) {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
    race.order.forEach(function (kart, i) { kart.position = i + 1; });
  };

  DB.gradeFor = function (position, stats) {
    var score = (13 - position) * 10 + Math.min(20, stats.bankedTotal * 4) - stats.spins * 6;
    if (position === 1 && score >= 128) return 'S';
    if (score >= 105) return 'A';
    if (score >= 82) return 'B';
    if (score >= 58) return 'C';
    return 'D';
  };

  DB.raceResult = function (race) {
    DB.updatePositions(race);
    var p = race.player;
    var points = DB.CUP_POINTS[p.position - 1] || 0;
    var cupPoints = race.cupPoints ? race.cupPoints.slice() : race.karts.map(function () { return 0; });
    race.order.forEach(function (kart, i) {
      var idx = race.karts.indexOf(kart);
      cupPoints[idx] += DB.CUP_POINTS[i] || 0;
    });
    // Medal evidence: winning margin over P2 and fastest lap of the field.
    var margin = null;
    if (p.position === 1 && race.order[1] && race.order[1].finished) {
      margin = race.order[1].finishTime - p.finishTime;
    }
    var bestFieldLap = Math.min.apply(null, race.karts.map(function (k) {
      return k.stats.bestLap > 0 ? k.stats.bestLap : Infinity;
    }));
    p.stats.fastestLap = p.stats.bestLap > 0 && p.stats.bestLap <= bestFieldLap;
    return {
      position: p.position, time: race.time, grade: DB.gradeFor(p.position, p.stats),
      points: points, cupPoints: cupPoints, margin: margin,
      order: race.order.map(function (k) { return { name: k.name, kart: k.def.name, finished: k.finished }; }),
      stats: p.stats
    };
  };

  DB.fmtTime = function (t) {
    var m = Math.floor(t / 60), s = t - m * 60;
    return m + ':' + (s < 10 ? '0' : '') + DB.fmt(s, 2);
  };
})();
