// WebAudio synth: engine, drift screech, boost, item, spin, fanfare. No audio assets.
(function () {
  'use strict';
  var DB = window.DB;
  var ctx = null, engineOsc = null, engineGain = null, driftNode = null, muted = false;

  DB.audioInit = function () {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      engineOsc = ctx.createOscillator(); engineOsc.type = 'sawtooth';
      var filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 900;
      engineGain = ctx.createGain(); engineGain.gain.value = 0;
      engineOsc.connect(filter); filter.connect(engineGain); engineGain.connect(ctx.destination);
      engineOsc.start();
    } catch (e) { ctx = null; }
  };
  DB.audioToggleMute = function () {
    muted = !muted;
    if (engineGain) engineGain.gain.value = 0;
    return muted;
  };
  DB.audioMuted = function () { return muted; };

  function tone(freq, dur, type, vol, slideTo) {
    if (!ctx || muted) return;
    var o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime;
    o.type = type || 'square'; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t + dur);
    g.gain.setValueAtTime(vol || 0.08, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + dur + 0.02);
  }

  DB.audioFrame = function (race) {
    if (!ctx || muted || !engineOsc) return;
    var p = race.player;
    var target = race.state === 'race' ? 0.028 + Math.min(0.05, p.speed * 0.0012) : 0.012;
    engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
    engineOsc.frequency.setTargetAtTime(62 + p.speed * 4.6 + (p.boostTime > 0 ? 55 : 0), ctx.currentTime, 0.05);
    if (p.drifting && !driftNode) {
      driftNode = ctx.createOscillator(); driftNode.type = 'triangle';
      var g = ctx.createGain(); g.gain.value = 0.035;
      driftNode.frequency.value = 1180; driftNode.connect(g); g.connect(ctx.destination);
      driftNode.start(); driftNode._gain = g;
    } else if (!p.drifting && driftNode) {
      try { driftNode.stop(); } catch (e) { /* already stopped */ }
      driftNode = null;
    } else if (driftNode) {
      driftNode.frequency.setTargetAtTime(1050 + p.bank * 700, ctx.currentTime, 0.03);
    }
  };

  DB.audioEvent = function (type) {
    if (!ctx || muted) return;
    if (type === 'go') { tone(880, 0.35, 'square', 0.10); }
    else if (type === 'count') { tone(440, 0.16, 'square', 0.08); }
    else if (type === 'bankCash') { tone(520, 0.28, 'sawtooth', 0.07, 1240); }
    else if (type === 'spin') { tone(700, 0.5, 'triangle', 0.10, 140); }
    else if (type === 'pickup') { tone(990, 0.12, 'square', 0.07); setTimeout(function () { tone(1320, 0.14, 'square', 0.07); }, 90); }
    else if (type === 'rocketFire') { tone(300, 0.4, 'sawtooth', 0.08, 1500); }
    else if (type === 'rocketHit' || type === 'bananaHit') { tone(180, 0.3, 'square', 0.11, 60); }
    else if (type === 'lap') { tone(784, 0.14, 'square', 0.07); setTimeout(function () { tone(1046, 0.18, 'square', 0.07); }, 120); }
    else if (type === 'raceFinish') {
      [523, 659, 784, 1046].forEach(function (f, i) {
        setTimeout(function () { tone(f, 0.32, 'square', 0.09); }, i * 160);
      });
    }
  };
})();
