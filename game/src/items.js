// Items: floating boxes, position-based roulette, rocket / banana / shield / star / turbo.
(function () {
  'use strict';
  var DB = window.DB;

  // Comeback roulette: the further back you are, the stronger the pull.
  DB.rollItem = function (pos, rnd) {
    var table;
    if (pos <= 2) table = ['banana', 'banana', 'shield', 'turbo'];
    else if (pos <= 5) table = ['turbo', 'shield', 'banana', 'rocket'];
    else if (pos <= 8) table = ['rocket', 'triple', 'turbo', 'star'];
    else table = ['rocket', 'triple', 'star', 'star', 'rocket'];
    return table[Math.floor(rnd() * table.length)];
  };

  DB.initItems = function (race) {
    race.boxes = [];
    race.track.itemRows.forEach(function (s) {
      [-4.2, 0, 4.2].forEach(function (lat) { race.boxes.push({ s: s, lat: lat, taken: 0 }); });
    });
    race.rockets = []; race.bananas = [];
  };

  DB.stepItems = function (race, dt) {
    var track = race.track;
    race.boxes.forEach(function (box) { if (box.taken > 0) box.taken -= dt; });

    race.karts.forEach(function (kart) {
      if (kart.finished || kart.spinTime > 0) return;
      for (var i = 0; i < race.boxes.length; i++) {
        var box = race.boxes[i];
        if (box.taken > 0 || kart.item) continue;
        if (Math.abs(DB.sDist(kart.s, box.s, track.length)) < 2.4 && Math.abs(kart.lat - box.lat) < 2.2) {
          box.taken = 6;
          kart.item = DB.rollItem(kart.position || 6, race.rnd);
          kart.itemCharges = kart.item === 'triple' ? 3 : 1;
          race.events.push({ type: 'pickup', kart: kart, item: kart.item, box: box });
          break;
        }
      }
      // Banana peel check.
      for (var b = race.bananas.length - 1; b >= 0; b--) {
        var peel = race.bananas[b];
        if (peel.owner === kart && peel.age < 1.2) continue;
        if (Math.abs(DB.sDist(kart.s, peel.s, track.length)) < 2.0 && Math.abs(kart.lat - peel.lat) < 1.9) {
          race.bananas.splice(b, 1);
          if (DB.spinKart(race, kart, 'banana')) kart.stats.hitsTaken++;
          race.events.push({ type: 'bananaHit', kart: kart });
        }
      }
    });
    race.bananas.forEach(function (p) { p.age += dt; });

    // Rockets home along the ribbon to the kart ahead of their owner.
    for (var r = race.rockets.length - 1; r >= 0; r--) {
      var rocket = race.rockets[r];
      rocket.life -= dt;
      var target = rocket.target;
      if (!target || target.finished || rocket.life <= 0) { race.rockets.splice(r, 1); continue; }
      rocket.s = DB.wrapS(rocket.s + 46 * dt, track.length);
      rocket.lat = DB.lerp(rocket.lat, target.lat, Math.min(1, 4.5 * dt));
      rocket.trail.push({ s: rocket.s, lat: rocket.lat, life: 0.35 });
      rocket.trail = rocket.trail.filter(function (p) { p.life -= dt; return p.life > 0; });
      if (Math.abs(DB.sDist(rocket.s, target.s, track.length)) < 2.6 && Math.abs(rocket.lat - target.lat) < 2.4) {
        if (DB.spinKart(race, target, 'rocket')) { target.stats.hitsTaken++; rocket.owner.stats.rocketsHit++; }
        race.events.push({ type: 'rocketHit', kart: target, owner: rocket.owner });
        race.rockets.splice(r, 1);
      }
    }
  };

  DB.useItem = function (race, kart) {
    if (!kart.item || kart.spinTime > 0 || kart.finished) return false;
    var item = kart.item;
    if (item === 'turbo' || item === 'triple') {
      kart.boostTime = Math.max(kart.boostTime, 1.15); kart.boostPower = 10;
      kart.itemCharges--;
      if (kart.itemCharges <= 0) kart.item = null;
    } else if (item === 'shield') { kart.shieldTime = 7; kart.item = null; }
    else if (item === 'star') { kart.starTime = 5.5; kart.item = null; kart.stats.starUsed = true; }
    else if (item === 'banana') {
      race.bananas.push({ s: DB.wrapS(kart.s - 4, race.track.length), lat: kart.lat, owner: kart, age: 0 });
      kart.item = null;
    } else if (item === 'rocket') {
      var ahead = null, best = Infinity;
      race.karts.forEach(function (other) {
        if (other === kart || other.finished) return;
        var d = other.progress - kart.progress;
        if (d > 2 && d < best) { best = d; ahead = other; }
      });
      if (!ahead) return false; // keep the rocket until there is a target
      race.rockets.push({ s: DB.wrapS(kart.s + 3, race.track.length), lat: kart.lat, owner: kart, target: ahead, life: 7, trail: [] });
      kart.item = null;
      race.events.push({ type: 'rocketFire', kart: kart, target: ahead });
    }
    race.events.push({ type: 'useItem', kart: kart, item: item });
    return true;
  };
})();
