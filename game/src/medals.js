// Medal cabinet: 60 medals (15 conditions x 4 cups) with real unlock checks.
// A medal is awarded only when the finished race's own stats prove its condition;
// progress persists in localStorage so the cabinet fills up across sessions.
(function () {
  'use strict';
  var DB = window.DB;
  var STORE_KEY = 'driftbank-medals-v1';

  // Earned medal names, e.g. "Harbour Cup — Banker". Loaded once, saved on award.
  var earned = {};
  try {
    var raw = window.localStorage && window.localStorage.getItem(STORE_KEY);
    if (raw) JSON.parse(raw).forEach(function (name) { earned[name] = true; });
  } catch (e) { earned = {}; }

  function save() {
    try {
      if (window.localStorage) {
        window.localStorage.setItem(STORE_KEY, JSON.stringify(Object.keys(earned)));
      }
    } catch (e) { /* private mode / file:// without storage: cabinet still works per session */ }
  }

  // One honest check per medal condition, keyed by the condition's short name.
  // ctx: { race, res, stats, cupFinal, cupRank } — cupRank is the player's final
  // cup standing (1-based) or null outside a cup final.
  var CHECKS = {
    'Champion': function (c) { return c.cupRank === 1; },
    'Podium': function (c) { return c.cupRank != null && c.cupRank <= 3; },
    'S Grade': function (c) { return c.res.grade === 'S'; },
    'Banker': function (c) { return c.stats.bankedTotal >= 3; },
    'No Spin': function (c) { return c.stats.spins === 0; },
    'Comeback': function (c) { return c.stats.placesGained >= 6; },
    'Rocket Ace': function (c) { return c.stats.rocketsHit >= 3; },
    'Shortcut Finder': function (c) { return c.stats.shortcutLaps >= DB.LAPS; },
    'Clean Sheet': function (c) { return c.stats.hitsTaken === 0; },
    'Photo Finish': function (c) {
      return c.res.position === 1 && c.res.margin != null && c.res.margin < 0.5;
    },
    'Lap Record': function (c) { return !!c.stats.fastestLap; },
    'Drift King': function (c) { return c.stats.bestDrift >= 0.6; },
    'Star Power': function (c) { return !!c.stats.starUsed && c.res.position <= 3; },
    'Reverse Master': function (c) { return !!c.race.reverse && c.res.position === 1; },
    'Perfect Cup': function (c) { return c.cupRank === 1 && c.race.cupWins === 5; }
  };

  function shortName(medal) { return medal.name.split(' — ')[1]; }

  // Award every medal this result proves in the race's cup. Returns the newly
  // earned medals (empty when the cabinet already held them).
  DB.awardMedals = function (race, res) {
    var cupIdx = race.cup != null ? race.cup : 0;
    var cupName = DB.CUPS[cupIdx].name;
    var cupFinal = race.cup != null && race.cupRace === 4;
    var cupRank = null;
    if (cupFinal && res.cupPoints) {
      var mine = res.cupPoints[race.karts.indexOf(race.player)] || 0;
      cupRank = 1 + res.cupPoints.filter(function (pts) { return pts > mine; }).length;
    }
    var ctx = { race: race, res: res, stats: res.stats, cupFinal: cupFinal, cupRank: cupRank };
    var fresh = [];
    DB.MEDALS.forEach(function (medal) {
      if (medal.cup !== cupName || earned[medal.name]) return;
      var check = CHECKS[shortName(medal)];
      if (check && check(ctx)) { earned[medal.name] = true; fresh.push(medal); }
    });
    if (fresh.length) save();
    return fresh;
  };

  DB.medalCabinet = function () {
    var perCup = DB.CUPS.map(function (cup) {
      var list = DB.MEDALS.filter(function (m) { return m.cup === cup.name; });
      return {
        cup: cup.name,
        medals: list.map(function (m) {
          return { name: shortName(m), condition: m.condition, earned: !!earned[m.name] };
        }),
        unlocked: list.filter(function (m) { return earned[m.name]; }).length,
        total: list.length
      };
    });
    return {
      perCup: perCup,
      unlocked: perCup.reduce(function (n, c) { return n + c.unlocked; }, 0),
      total: DB.MEDALS.length
    };
  };

  // Cabinet panel for the finish screen: big unlocked count, the current cup's
  // 15 medal discs (gold = earned, dark = locked), newly earned names, and the
  // other cups' counts. Every number comes from DB.medalCabinet() live state.
  DB.drawMedalCabinet = function (view, race, x, y, w, u) {
    var ctx = view.ctx;
    var cab = DB.medalCabinet();
    var cupIdx = race && race.cup != null ? race.cup : 0;
    var cup = cab.perCup[cupIdx];
    var h = 128 * u;
    ctx.fillStyle = 'rgba(10,14,34,0.90)';
    DB.roundRect(ctx, x, y, w, h, 18 * u); ctx.fill();
    ctx.strokeStyle = '#ffb81e'; ctx.lineWidth = 3; ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffd76e';
    ctx.font = '900 ' + Math.round(30 * u) + 'px system-ui, sans-serif';
    ctx.fillText('🏆 MEDALS — ' + cab.unlocked + '/' + cab.total + ' UNLOCKED',
      x + 28 * u, y + 40 * u);
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = '800 ' + Math.round(23 * u) + 'px system-ui, sans-serif';
    ctx.fillText(cup.cup + ' ' + cup.unlocked + '/' + cup.total, x + w - 28 * u, y + 40 * u);

    // The current cup's 15 discs in one row.
    var discR = Math.min(21 * u, (w - 56 * u) / 15 / 2 - 3 * u);
    var step = (w - 56 * u) / 15;
    cup.medals.forEach(function (medal, i) {
      var cx = x + 28 * u + step * (i + 0.5), cy = y + 78 * u;
      ctx.beginPath(); ctx.arc(cx, cy, discR, 0, 7);
      ctx.fillStyle = medal.earned ? '#ffb81e' : 'rgba(255,255,255,0.13)';
      ctx.fill();
      ctx.strokeStyle = medal.earned ? '#fff3b0' : 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 2; ctx.stroke();
      ctx.textAlign = 'center';
      ctx.fillStyle = medal.earned ? '#201203' : 'rgba(255,255,255,0.45)';
      ctx.font = '900 ' + Math.round(discR * 1.05) + 'px system-ui, sans-serif';
      ctx.fillText(medal.earned ? '★' : '·', cx, cy + discR * 0.38);
    });

    // Newly earned names this race, else the other cups' progress.
    ctx.textAlign = 'center';
    var fresh = (race && race.newMedals) || [];
    if (fresh.length) {
      ctx.fillStyle = '#3ce8a8';
      var freshText = 'NEW MEDAL' + (fresh.length > 1 ? 'S' : '') + ': ' +
        fresh.map(shortName).join(' · ').toUpperCase();
      var freshSize = 24 * u;
      ctx.font = '900 ' + Math.round(freshSize) + 'px system-ui, sans-serif';
      while (ctx.measureText(freshText).width > w - 36 * u && freshSize > 13) {
        freshSize -= 1.5; ctx.font = '900 ' + Math.round(freshSize) + 'px system-ui, sans-serif';
      }
      ctx.fillText(freshText, x + w / 2, y + 118 * u);
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.font = '700 ' + Math.round(22 * u) + 'px system-ui, sans-serif';
      ctx.fillText(cab.perCup.map(function (c) {
        return c.cup.replace(' Cup', '') + ' ' + c.unlocked + '/' + c.total;
      }).join('   ·   '), x + w / 2, y + 118 * u);
    }
    return h;
  };
})();
