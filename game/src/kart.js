// Kart physics + the DRIFTBANK mechanic: drift fills the boost bank at +0,04s per metre;
// release before the glowing bank board to cash it in, drift past the board and spin exactly once.
(function () {
  'use strict';
  var DB = window.DB;

  DB.makeKart = function (kartDef, driver, isPlayer, gridSlot) {
    return {
      def: kartDef, driver: driver, isPlayer: !!isPlayer, name: isPlayer ? 'YOU' : driver.name,
      s: 0, lat: 0, latVel: 0, speed: 0, lap: 1, progress: 0, sector: 0,
      steerVis: 0, driftDir: 0, drifting: false, bank: 0, boostTime: 0, boostPower: 0,
      spinTime: 0, spinCount: 0, shieldTime: 0, starTime: 0, item: null, itemCharges: 0,
      finished: false, finishTime: 0, gridSlot: gridSlot, smoke: [], wheelSpin: 0,
      lapStart: 0,
      stats: { bankedTotal: 0, bestDrift: 0, spins: 0, hitsTaken: 0, rocketsHit: 0, shortcutLaps: 0, placesGained: 0, starUsed: false, bestLap: 0, fastestLap: false },
      ai: { latTarget: 0, think: Math.random() * 0.4, driftPlan: 0, itemTimer: 0 }
    };
  };

  DB.kartWorld = function (track, kart) {
    var c = track.at(kart.s);
    var rx = c.ty, ry = -c.tx; // right-hand vector: positive lat = driver's right
    return { x: c.x + rx * kart.lat, y: c.y + ry * kart.lat, tx: c.tx, ty: c.ty, nx: rx, ny: ry, curv: c.curv };
  };

  // Distance to the next bank board ahead (metres), or Infinity when none is near.
  DB.nextBoard = function (track, s) {
    var best = Infinity;
    for (var i = 0; i < track.boards.length; i++) {
      var d = DB.wrapS(track.boards[i] - s, track.length);
      if (d < best) best = d;
    }
    return best;
  };

  DB.spinKart = function (race, kart, cause) {
    if (kart.spinTime > 0 || kart.finished) return false;
    if (kart.starTime > 0) return false;
    if (kart.shieldTime > 0) { kart.shieldTime = 0; race.events.push({ type: 'shieldBlock', kart: kart }); return false; }
    kart.spinTime = 1.15; kart.spinCount++; kart.stats.spins++;
    kart.bank = 0; kart.drifting = false; kart.driftDir = 0; kart.boostTime = 0;
    kart.speed *= 0.32;
    race.events.push({ type: 'spin', kart: kart, cause: cause });
    return true;
  };

  // One physics step. input: {steer:-1..1, gas, brake, drift, item}
  DB.stepKart = function (race, kart, input, dt) {
    var track = race.track, grip = track.weather.grip * track.surface.grip * kart.def.grip;
    var top = kart.def.topKmh / 3.6;
    if (kart.boostTime > 0) { kart.boostTime -= dt; top += kart.boostPower; }
    if (kart.starTime > 0) { kart.starTime -= dt; top += 9; }
    if (kart.shieldTime > 0) kart.shieldTime -= dt;

    var offRoad = Math.abs(kart.lat) > track.width / 2;
    var inShortcut = DB.inShortcut(track, kart);
    if (offRoad && !inShortcut) top *= 0.52;               // grass / gravel scrub
    if (inShortcut) top *= 1.04;                            // ramp cut: narrow but fast

    if (kart.spinTime > 0) {
      kart.spinTime -= dt;
      kart.speed = Math.max(6, kart.speed - 26 * dt);
      kart.latVel *= Math.pow(0.02, dt);
    } else {
      var accel = 13.5 * kart.def.accel * (kart.boostTime > 0 || kart.starTime > 0 ? 1.7 : 1);
      if (input.gas) kart.speed += accel * dt * Math.max(0.12, 1 - kart.speed / (top * 1.18));
      else kart.speed -= 7 * dt;
      if (input.brake) kart.speed -= 24 * dt;
      if (kart.speed > top) kart.speed -= (kart.speed - top) * Math.min(1, 2.2 * dt);
      kart.speed = DB.clamp(kart.speed, 0, top + 14);

      // Steering moves the kart across the ribbon; curvature pushes it wide.
      var here = track.at(kart.s);
      var steerPower = (10.5 * grip) * DB.clamp(kart.speed / 16, 0.25, 1);
      var wantDrift = input.drift && Math.abs(input.steer) > 0.25 && kart.speed > 13 && race.state === 'race';
      if (wantDrift && !kart.drifting) {
        kart.drifting = true; kart.driftDir = input.steer > 0 ? 1 : -1; kart.bank = 0;
        race.events.push({ type: 'driftStart', kart: kart });
      }
      if (kart.drifting) {
        if (!input.drift) {
          // RELEASE: cash the bank in as boost — the whole game in one decision.
          if (kart.bank >= 0.05) {
            kart.boostTime = kart.bank; kart.boostPower = 4 + kart.bank * 16; // up to ~+15 m/s
            kart.stats.bankedTotal += kart.bank;
            kart.stats.bestDrift = Math.max(kart.stats.bestDrift, kart.bank);
            race.events.push({ type: 'bankCash', kart: kart, seconds: kart.bank });
          }
          kart.drifting = false; kart.driftDir = 0; kart.bank = 0;
        } else {
          var metres = kart.speed * dt;
          kart.bank = Math.min(DB.BANK_CAP, kart.bank + metres * DB.BANK_PER_METRE * kart.def.drift);
          kart.speed -= 1.1 * dt; // drift scrub, repaid with interest at the board
          // Thick twin-tyre smoke: both rear wheels puff every tick while drifting.
          var puffSeed = ((race.tick * 37) % 100) / 100;
          kart.smoke.push({ s: kart.s - 0.9, lat: kart.lat - 0.55, life: 0.95, drift: kart.driftDir, seed: puffSeed });
          kart.smoke.push({ s: kart.s - 0.9, lat: kart.lat + 0.55, life: 0.95, drift: kart.driftDir, seed: 1 - puffSeed });
        }
      }
      var latTargetVel = input.steer * steerPower + (kart.drifting ? kart.driftDir * 3.2 : 0)
        + here.curv * kart.speed * kart.speed * 0.0105 / Math.max(0.55, grip);
      kart.latVel = DB.lerp(kart.latVel, latTargetVel, Math.min(1, (kart.drifting ? 5.5 : 8) * dt));
      kart.steerVis = DB.lerp(kart.steerVis, input.steer, Math.min(1, 10 * dt));
    }

    var prevS = kart.s;
    var gain = inShortcut ? track.shortcut.gain : 1;
    kart.s = DB.wrapS(kart.s + kart.speed * gain * dt, track.length);
    kart.lat = DB.clamp(kart.lat + kart.latVel * dt, -track.width / 2 - 9, track.width / 2 + 9);
    kart.wheelSpin += kart.speed * dt * 2.4;
    kart.smoke = kart.smoke.filter(function (p) { p.life -= dt; return p.life > 0; });

    // THE BOARD: crossing a bank board while still drifting spins you exactly once, bank lost.
    if (kart.drifting) {
      for (var i = 0; i < track.boards.length; i++) {
        var b = track.boards[i];
        var crossed = DB.sDist(prevS, b, track.length) >= 0 && DB.sDist(kart.s, b, track.length) < 0
          && Math.abs(DB.sDist(prevS, kart.s, track.length)) < 60;
        if (crossed) { DB.spinKart(race, kart, 'board'); break; }
      }
    }

    // Lap + checkpoint sectors (4 per lap, must be visited in order — anti-cut).
    // Lap crossing is checked before the sector advance, or sector 3->0 would eat the lap.
    var sector = Math.floor((kart.s / track.length) * 4) % 4;
    if (prevS > track.length * 0.82 && kart.s < track.length * 0.18 && kart.sector === 3) {
      kart.sector = 0;
      if (!kart.finished) {
        // Real lap timing feeds the Lap Record medal check.
        var lapTime = race.time - kart.lapStart;
        if (lapTime > 5 && (!kart.stats.bestLap || lapTime < kart.stats.bestLap)) {
          kart.stats.bestLap = lapTime;
        }
        kart.lapStart = race.time;
        kart.lap++;
        if (inShortcut || kart.usedShortcutThisLap) kart.stats.shortcutLaps++;
        kart.usedShortcutThisLap = false;
        race.events.push({ type: 'lap', kart: kart, lap: kart.lap });
        if (kart.lap > DB.LAPS) {
          kart.finished = true; kart.finishTime = race.time;
          race.events.push({ type: 'finish', kart: kart });
        }
      }
    }
    if (sector === (kart.sector + 1) % 4 && sector !== 0) kart.sector = sector;
    if (inShortcut) kart.usedShortcutThisLap = true;
    kart.progress = (Math.min(Math.max(kart.lap, 0), DB.LAPS + 1) - 1) * track.length + kart.s;
  };

  DB.inShortcut = function (track, kart) {
    var sc = track.shortcut;
    var dFrom = DB.sDist(sc.fromS, kart.s, track.length);
    var span = DB.sDist(sc.fromS, sc.toS, track.length);
    if (dFrom < 0 || dFrom > span) return false;
    return kart.lat * sc.side > track.width / 2 - 1.2; // out on the ramp strip
  };
})();
