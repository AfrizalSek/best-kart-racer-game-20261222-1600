// AI rivals: racing line, temperament, drift-bank decisions, item use, light rubber-band.
(function () {
  'use strict';
  var DB = window.DB;

  DB.aiInput = function (race, kart, dt) {
    var track = race.track, d = kart.driver, ai = kart.ai;
    ai.think -= dt;
    var ahead = track.at(kart.s + 26 + kart.speed * 0.55);
    // Racing line: apex inside of the coming corner, tempered by aggression.
    var lineLat = DB.clamp(-ahead.curv * 26, -5.2, 5.2);
    if (ai.think <= 0) {
      ai.think = 0.35 + race.rnd() * 0.4;
      ai.latTarget = lineLat + (race.rnd() - 0.5) * (3.4 - d.skill * 2.2);
      // Occasionally dive for an item box row or the shortcut mouth.
      var nextRow = Infinity;
      track.itemRows.forEach(function (s) {
        var dist = DB.wrapS(s - kart.s, track.length);
        if (dist < nextRow) nextRow = dist;
      });
      if (!kart.item && nextRow < 70 && race.rnd() < 0.45 + d.cunning * 0.4) {
        ai.latTarget = [-4.2, 0, 4.2][Math.floor(race.rnd() * 3)];
      }
      if (race.rnd() < d.aggression * 0.16) {
        var sc = track.shortcut;
        if (DB.sDist(kart.s, sc.fromS, track.length) > 0 && DB.sDist(kart.s, sc.fromS, track.length) < 90) {
          ai.latTarget = sc.side * (track.width / 2 + 2.5);
        }
      }
    }
    var steer = DB.clamp((ai.latTarget - kart.lat) * 0.22 - kart.latVel * 0.05, -1, 1);

    // Corner speed discipline: brake for sharp curvature ahead, skill sets the margin.
    var sharp = Math.abs(ahead.curv);
    var cornerTop = (kart.def.topKmh / 3.6) * DB.clamp(1.06 - sharp * (1.25 - d.skill * 0.45), 0.52, 1.02);
    var player = race.player;
    var gap = kart.progress - player.progress;                 // light rubber-band
    if (gap > 130) cornerTop *= 0.94;
    if (gap < -130) cornerTop *= 1.045;
    var gas = kart.speed < cornerTop + 2, brake = kart.speed > cornerTop + 7;

    // Drift-bank: start drifting into a real corner, release before the board (usually).
    var boardDist = DB.nextBoard(track, kart.s);
    var wantDrift = false;
    if (kart.drifting) {
      var releaseAt = 16 + (1 - d.skill) * 26 + (ai.sloppy ? -14 : 0); // sloppy = spins past the board
      wantDrift = boardDist > releaseAt && kart.bank < DB.BANK_CAP - 0.02;
      if (Math.abs(steer) < 0.3) steer = kart.driftDir * 0.7;
    } else if (sharp > 0.16 && kart.speed > 17 && boardDist > 45 && boardDist < 150
        && race.rnd() < d.driftLove * dt * 2.4) {
      ai.sloppy = race.rnd() > d.skill + 0.14;
      wantDrift = true;
      steer = (ahead.curv >= 0 ? 1 : -1) * 0.85;
    }

    // Item use with temperament timing.
    ai.itemTimer -= dt;
    var useItem = false;
    if (kart.item && ai.itemTimer <= 0) {
      ai.itemTimer = 1.2 + race.rnd() * 2.4;
      useItem = race.rnd() < 0.35 + d.cunning * 0.55;
    }
    return { steer: steer, gas: gas, brake: brake, drift: wantDrift, item: useItem };
  };

  // Autopilot used by the automated full-race test (and attract mode): same brain, player stats.
  DB.autopilotInput = function (race, kart, dt) {
    var input = DB.aiInput(race, kart, dt);
    input.gas = true;
    return input;
  };
})();
