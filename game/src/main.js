// DRIFTBANK GP — entry point: input (keys + touch), game loop, screenshot scenes, test hooks.
(function () {
  'use strict';
  var DB = window.DB;
  var canvas = document.getElementById('game');
  var view = DB.makeView(canvas);
  var params = new URLSearchParams(location.search);
  var scene = params.get('scene');
  var seed = parseInt(params.get('seed') || '20261222', 10);

  var sel = { circuit: 0, cup: 0, reverse: false, row: 1 };
  var mode = 'menu';           // menu | race
  var race = null;
  var keys = {};
  var touch = { left: false, right: false, drift: false, item: false, brake: false };
  var lastCountShown = 99;

  function resize() {
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    view.W = window.innerWidth; view.H = window.innerHeight;
    canvas.width = Math.round(view.W * dpr); canvas.height = Math.round(view.H * dpr);
    canvas.style.width = view.W + 'px'; canvas.style.height = view.H + 'px';
    view.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resize);
  resize();

  function startCupRace(cupIdx, raceIdx, cupPoints) {
    var cup = DB.CUPS[cupIdx];
    race = DB.newRace({
      circuit: cup.races[raceIdx], reverse: sel.reverse, seed: seed + raceIdx * 977,
      cup: cupIdx, cupRace: raceIdx, cupPoints: cupPoints
    });
    mode = 'race'; lastCountShown = 99;
    document.body.classList.add('racing');
  }
  function startSingle(circuitIdx, reverse, raceSeed) {
    race = DB.newRace({ circuit: circuitIdx, reverse: reverse, seed: raceSeed || seed });
    mode = 'race'; lastCountShown = 99;
    document.body.classList.add('racing');
  }

  function playerInput() {
    var steer = 0;
    if (keys.ArrowLeft || keys.KeyA || touch.left) steer -= 1;
    if (keys.ArrowRight || keys.KeyD || touch.right) steer += 1;
    return {
      steer: steer,
      gas: !!(keys.ArrowUp || keys.KeyW) || (!keys.ArrowDown && !keys.KeyS && !touch.brake && touchGas()),
      brake: !!(keys.ArrowDown || keys.KeyS || touch.brake),
      drift: !!(keys.ShiftLeft || keys.ShiftRight || keys.Space || touch.drift),
      item: !!(keys.KeyE || keys.Enter || touch.item)
    };
  }
  function touchGas() { return 'ontouchstart' in window; } // touch: auto-gas, brake button slows

  var itemLatch = false;
  function step(dt) {
    if (mode !== 'race' || !race || race.paused) return;
    var input = playerInput();
    if (input.item && itemLatch) input.item = false;
    itemLatch = !!input.item;
    var events = DB.stepRace(race, input, dt);
    handleEvents(events);
    DB.audioFrame(race);
  }

  function handleEvents(events) {
    events.forEach(function (ev) {
      var p = race.player;
      if (ev.type === 'go') DB.audioEvent('go');
      if (ev.kart === p) {
        if (ev.type === 'bankCash') {
          DB.audioEvent('bankCash');
          race.banner = 'BANKED +' + DB.fmt(ev.seconds, 2) + 's BOOST!';
          race.bannerTime = 1.4; view.shake = 0.12;
        } else if (ev.type === 'spin') {
          DB.audioEvent('spin');
          race.banner = ev.cause === 'board' ? 'PAST THE BOARD — SPIN OUT!' : 'SPIN OUT!';
          race.bannerTime = 1.6; view.shake = 0.5;
        } else if (ev.type === 'pickup') {
          DB.audioEvent('pickup');
          race.banner = 'ITEM: ' + DB.ITEMS[ev.item].name + ' — PRESS E';
          race.bannerTime = 1.3;
        } else if (ev.type === 'lap') {
          DB.audioEvent('lap');
          if (ev.lap <= DB.LAPS) { race.banner = ev.lap === DB.LAPS ? 'FINAL LAP!' : 'LAP ' + ev.lap + '/' + DB.LAPS; race.bannerTime = 1.5; }
        } else if (ev.type === 'rocketFire') DB.audioEvent('rocketFire');
      }
      if (ev.type === 'rocketHit' || ev.type === 'bananaHit') DB.audioEvent(ev.type);
      if (ev.type === 'raceFinish') DB.audioEvent('raceFinish');
    });
    if (race.state === 'countdown') {
      var n = Math.ceil(race.countdown - 0.6);
      if (n !== lastCountShown && n >= 1 && n <= 3) { lastCountShown = n; DB.audioEvent('count'); }
    }
  }

  function draw() {
    view.time += 1 / 60;
    if (mode === 'menu') { DB.drawMenu(view, sel); return; }
    if (!race) return;
    var opts = {};
    if (race.scene === 'grid') { opts.camAtS = -64; opts.camBack = 5; opts.camH = 9.5; }
    if (race.scene === 'finish') { opts.camBack = 10.5; opts.camH = 4.6; }
    DB.renderRace(view, race, opts);
    DB.drawHUD(view, race);
    if (race.state === 'countdown') DB.drawCountdown(view, race);
    if (race.state === 'finish') DB.drawFinish(view, race);
  }

  var last = performance.now(), acc = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    var dt = Math.min(0.1, (now - last) / 1000); last = now;
    acc += dt;
    var stepDt = 1 / 60, guard = 0;
    while (acc >= stepDt && guard < 6) { step(stepDt); acc -= stepDt; guard++; }
    if (guard >= 6) acc = 0;
    draw();
  }
  requestAnimationFrame(frame);

  // ---- input wiring ----
  window.addEventListener('keydown', function (e) {
    DB.audioInit();
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].indexOf(e.code) >= 0) e.preventDefault();
    keys[e.code] = true;
    if (e.code === 'KeyM') {
      var muted = DB.audioToggleMute();
      document.getElementById('mute').textContent = muted ? '🔇' : '🔊';
    }
    if (mode === 'menu') {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') sel.circuit = (sel.circuit + DB.CIRCUITS.length - 1) % DB.CIRCUITS.length;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') sel.circuit = (sel.circuit + 1) % DB.CIRCUITS.length;
      if (e.code === 'ArrowUp' || e.code === 'KeyW') sel.cup = (sel.cup + DB.CUPS.length - 1) % DB.CUPS.length;
      if (e.code === 'ArrowDown' || e.code === 'KeyS') sel.cup = (sel.cup + 1) % DB.CUPS.length;
      if (e.code === 'KeyR') sel.reverse = !sel.reverse;
      if (e.code === 'Enter' || e.code === 'Space') startCupRace(sel.cup, 0, null);
    } else if (race && race.state === 'finish' && e.code === 'Enter') {
      if (race.cup != null && race.cupRace < 4) startCupRace(race.cup, race.cupRace + 1, race.result.cupPoints);
      else { mode = 'menu'; document.body.classList.remove('racing'); }
    }
  });
  window.addEventListener('keyup', function (e) { keys[e.code] = false; });
  canvas.addEventListener('pointerdown', function () {
    DB.audioInit();
    if (mode === 'menu') startCupRace(sel.cup, 0, null);
    else if (race && race.state === 'finish') {
      if (race.cup != null && race.cupRace < 4) startCupRace(race.cup, race.cupRace + 1, race.result.cupPoints);
      else { mode = 'menu'; document.body.classList.remove('racing'); }
    }
  });
  document.getElementById('mute').addEventListener('click', function (e) {
    e.stopPropagation(); DB.audioInit();
    this.textContent = DB.audioToggleMute() ? '🔇' : '🔊';
  });
  [['t-left', 'left'], ['t-right', 'right'], ['t-drift', 'drift'], ['t-item', 'item'], ['t-brake', 'brake']]
    .forEach(function (pair) {
      var el = document.getElementById(pair[0]);
      if (!el) return;
      var on = function (e) { e.preventDefault(); DB.audioInit(); touch[pair[1]] = true; el.classList.add('on'); };
      var off = function (e) { e.preventDefault(); touch[pair[1]] = false; el.classList.remove('on'); };
      el.addEventListener('pointerdown', on);
      el.addEventListener('pointerup', off);
      el.addEventListener('pointerleave', off);
      el.addEventListener('pointercancel', off);
    });

  // ---- deterministic screenshot scenes (?scene=cover|grid|item|finish) ----
  function place(kart, s, lat, speed) {
    kart.s = DB.wrapS(s, race.track.length); kart.lat = lat; kart.speed = speed || 0;
    kart.progress = (Math.max(1, kart.lap) - 1) * race.track.length + kart.s;
  }
  function setupScene(name) {
    document.body.classList.add('scene');
    startSingle(0, false, seed);
    race.scene = name; race.paused = true;
    var p = race.player, track = race.track;
    var rivals = race.karts.filter(function (k) { return !k.isPlayer; });
    if (name === 'cover') {
      // Mid-drift before a glowing board: +0,42s banked (62%), 1,8s to the board at 118 km/h.
      var board = track.boards[2];
      race.state = 'race'; race.time = 74.36;
      p.lap = 2; place(p, board - 59, 2.6, 118 / 3.6);
      p.drifting = true; p.driftDir = 1; p.steerVis = 0.9; p.bank = 0.42; p.item = 'rocket'; p.itemCharges = 1;
      // Dense twin-tyre smoke trail, exactly what live drifting now spawns.
      for (var i = 0; i < 22; i++) {
        var puffLife = 0.95 - i * 0.033;
        p.smoke.push({ s: p.s - 0.9 - i * 0.62, lat: p.lat - 0.55 - i * 0.15, life: puffLife, drift: 1, seed: (i * 37 % 100) / 100 });
        p.smoke.push({ s: p.s - 0.9 - i * 0.62, lat: p.lat + 0.55 - i * 0.15, life: puffLife, drift: 1, seed: 1 - (i * 37 % 100) / 100 });
      }
      var ahead = [[11, -3.4], [19, 3.2], [30, -1.4], [43, 4.4]];
      rivals.forEach(function (k, idx) {
        k.lap = idx >= 2 && idx < 4 ? 1 : 2; // two leaders ahead + two backmarkers being lapped
        if (idx < ahead.length) {
          place(k, p.s + ahead[idx][0], ahead[idx][1], 31); k.drifting = idx === 1; k.driftDir = 1;
          if (k.drifting) for (var j = 0; j < 10; j++) {
            k.smoke.push({ s: k.s - 0.9 - j * 0.62, lat: k.lat - 0.4 - j * 0.09, life: 0.9 - j * 0.05, drift: 1, seed: (j * 53 % 100) / 100 });
          }
        }
        else place(k, p.s - 14 - (idx - 4) * 11, (idx % 2 ? -3.6 : 3.6), 29);
      });
      race.displayPos = 3; race.displayKmh = 118;
    } else if (name === 'grid') {
      race.state = 'countdown'; race.countdown = 2.45; race.time = 0;
      // Player slot 6 stays; camera pulled back so all 12 karts read on the grid.
      p.lap = 1;
      race.karts.forEach(function (k) { k.lap = 1; k.progress = k.s - track.length; });
      race.displayPos = 6; race.displayKmh = 0;
    } else if (name === 'item') {
      race.state = 'race'; race.time = 96.2;
      var rowS = track.itemRows[3];
      p.lap = 2; place(p, rowS - 26, -1.4, 30);
      p.item = null;
      rivals.forEach(function (k, idx) {
        k.lap = 2;
        if (idx < 4) place(k, p.s + 19 + idx * 13, [-3.4, 2.8, -0.6, 4.2][idx], 30);
        else place(k, p.s - 16 - (idx - 4) * 12, idx % 2 ? -3.4 : 3.4, 28);
      });
      // Rocket already away, chasing the kart ahead; sparkle at the box just taken.
      race.rockets.push({ s: p.s + 9, lat: -2.4, owner: p, target: rivals[0], life: 5,
        trail: [0, 1, 2, 3, 4, 5].map(function (i) { return { s: p.s + 8 - i * 1.6, lat: -2.2 + i * 0.12, life: 0.34 - i * 0.045 }; }) });
      race.banner = 'ROCKET AWAY — POS 5 → 4'; race.bannerTime = 2;
      race.displayPos = 5; race.displayKmh = 108;
    } else if (name === 'finish') {
      race.state = 'race'; race.time = 168.42;
      p.lap = 3; place(p, -3, 0.4, 32);
      p.boostTime = 0.4; p.boostPower = 10;
      rivals.forEach(function (k, idx) {
        k.lap = 3;
        place(k, -16 - idx * 10, idx % 2 ? -3.6 : 3.6, 29);
      });
      p.stats.bankedTotal = 3.84; p.stats.bestDrift = 0.64; p.stats.spins = 0;
      race.state = 'finish';
      race.result = {
        position: 1, time: 168.42, grade: 'S', points: 15,
        order: [{ name: 'YOU', kart: DB.KARTS[0].name }, { name: DB.DRIVERS[0].name, kart: DB.KARTS[1].name },
          { name: DB.DRIVERS[2].name, kart: DB.KARTS[3].name }, { name: DB.DRIVERS[4].name, kart: DB.KARTS[4].name },
          { name: DB.DRIVERS[1].name, kart: DB.KARTS[2].name }],
        stats: p.stats, cupPoints: []
      };
      // Cabinet unlocks computed from the staged stats above, not hardcoded:
      // S grade + banked 3,84s + best drift 0,64s + no spin + clean sheet.
      race.newMedals = DB.awardMedals(race, race.result);
      race.displayPos = 1; race.displayKmh = 115;
    }
    DB.updatePositions(race);
    if (race.displayPos) p.position = race.displayPos;
    draw();
  }
  if (scene) setupScene(scene);

  // ---- test hooks (automated verification drives the real simulation) ----
  window.__game = {
    DB: DB,
    get race() { return race; },
    get mode() { return mode; },
    counts: function () { return DB.auditScale(); },
    startSingle: startSingle,
    startCupRace: startCupRace,
    setScene: setupScene,
    step: function (dt, input) {
      if (!race) return null;
      race.paused = false;
      var events = DB.stepRace(race, input || DB.autopilotInput(race, race.player, dt), dt);
      handleEvents(events);
      return events;
    },
    autopilotRace: function (maxSeconds) {
      var dt = 1 / 30, t = 0;
      race.paused = false;
      if (race.state === 'countdown') race.countdown = 0.01;
      while (race.state !== 'finish' && t < (maxSeconds || 600)) {
        DB.stepRace(race, DB.autopilotInput(race, race.player, dt), dt);
        t += dt;
      }
      return {
        finished: race.state === 'finish', simSeconds: Math.round(t * 10) / 10,
        position: race.player.position, lap: race.player.lap,
        grade: race.result ? race.result.grade : null,
        banked: Math.round(race.player.stats.bankedTotal * 100) / 100,
        spins: race.player.stats.spins, itemsUsed: race.player.stats.rocketsHit
      };
    },
    // Branch test A: drift, release before the board -> boost. Branch B: hold past -> spin once.
    driftBranch: function (releaseBeforeBoard) {
      startSingle(0, false, 777);
      race.state = 'race'; race.paused = false;
      var p = race.player, track = race.track, dt = 1 / 60;
      var board = track.boards[1];
      p.lap = 1; place(p, board - 85, 0, 30);
      var spun = 0, boosted = 0, bankAtRelease = 0, released = false;
      for (var i = 0; i < 60 * 12; i++) {
        var dist = DB.nextBoard(track, p.s);
        var drift = true;
        if (releaseBeforeBoard && dist < 26 && !released) { drift = false; released = true; bankAtRelease = p.bank; }
        var before = p.spinCount;
        DB.stepRace(race, { steer: 0.85, gas: true, brake: false, drift: drift, item: false }, dt);
        if (p.spinCount > before) spun++;
        if (p.boostTime > 0) boosted = Math.max(boosted, p.boostTime);
        if ((released && i > 60) || spun > 0) break;
        if (dist > 400) break;
      }
      return { spun: spun, spinCount: p.spinCount, bankAtRelease: Math.round(bankAtRelease * 100) / 100,
        boostSeconds: Math.round(boosted * 100) / 100, bankAfter: Math.round(p.bank * 100) / 100 };
    },
    itemTest: function () {
      startSingle(0, false, 888);
      race.state = 'race'; race.paused = false;
      var p = race.player, track = race.track, dt = 1 / 60;
      var rival = race.karts[1];
      p.lap = 1; place(p, track.itemRows[0] - 30, 0, 29);
      rival.lap = 1; place(rival, p.s + 55, 0, 24);
      var picked = null, fired = false, rivalSpun = false;
      for (var i = 0; i < 60 * 14; i++) {
        var input = { steer: DB.clamp(-p.lat * 0.2, -1, 1), gas: true, brake: false, drift: false, item: false };
        if (p.item && !fired) {
          if (p.item !== 'rocket') p.item = 'rocket'; // force the homing branch deterministically
          input.item = true; fired = true;
        }
        var events = DB.stepRace(race, input, dt);
        events.forEach(function (ev) {
          if (ev.type === 'pickup' && ev.kart === p) picked = ev.item;
          if (ev.type === 'rocketHit' && ev.kart === rival) rivalSpun = true;
        });
        if (rivalSpun) break;
      }
      return { picked: picked, fired: fired, rivalSpun: rivalSpun, rivalSpinCount: rival.spinCount };
    }
  };
})();
