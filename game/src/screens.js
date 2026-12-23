// Screens: menu (circuit/cup select), grid countdown with start lights, finish podium + grade.
(function () {
  'use strict';
  var DB = window.DB;

  DB.drawMenu = function (view, sel) {
    var ctx = view.ctx, W = view.W, H = view.H;
    var u = Math.min(W / 1280, H / 800) || 1; if (W < H) u = W / 760;
    var grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#16245e'); grad.addColorStop(0.55, '#2b6fd6'); grad.addColorStop(1, '#123a2a');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
    // Chequer band.
    var sq = 34 * u;
    for (var i = 0; i < Math.ceil(W / sq); i++) for (var j = 0; j < 2; j++) {
      ctx.fillStyle = (i + j) % 2 ? '#15181f' : '#ffffff';
      ctx.fillRect(i * sq, j * sq, sq, sq);
      ctx.fillRect(i * sq, H - (j + 1) * sq, sq, sq);
    }
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd76e';
    ctx.font = '900 ' + Math.round(96 * u) + 'px system-ui, sans-serif';
    ctx.fillText('DRIFTBANK GP', W / 2, 168 * u);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 ' + Math.round(31 * u) + 'px system-ui, sans-serif';
    ctx.fillText('Drift before the board, bank the boost — every metre pays +0,04s.', W / 2, 218 * u);
    ctx.fillText('Release before the glowing BANK board… or hold on and spin.', W / 2, 258 * u);

    var circuit = DB.CIRCUITS[sel.circuit], cup = DB.CUPS[sel.cup];
    var track = DB.buildTrack(circuit, sel.reverse);
    var rows = [
      ['CIRCUIT  ◀ ▶', circuit.name + (sel.reverse ? '  (REVERSE)' : '') + '  ·  ' + track.corners.length + ' named corners'],
      ['CUP  ▲ ▼', cup.name + ' — 5 races: ' + cup.races.map(function (r) { return DB.CIRCUITS[r].name.split(' ')[0]; }).join(' · ')],
      ['CONDITIONS', track.weather.name + ' · ' + track.surface.name + ' · grip ×' + DB.fmt(track.weather.grip * track.surface.grip, 2)],
      ['YOUR KART', DB.KARTS[0].name + ' — ' + DB.KARTS[0].topKmh + ' km/h · 12-kart grid · 3 laps']
    ];
    var bw = Math.min(920 * u, W - 60 * u), bx = W / 2 - bw / 2, by = 292 * u;
    rows.forEach(function (row, idx) {
      var y = by + idx * 68 * u;
      ctx.fillStyle = idx === sel.row ? 'rgba(255,184,30,0.92)' : 'rgba(10,14,34,0.78)';
      DB.roundRect(ctx, bx, y, bw, 58 * u, 14 * u); ctx.fill();
      ctx.textAlign = 'left';
      ctx.fillStyle = idx === sel.row ? '#201203' : '#ffd76e';
      ctx.font = '900 ' + Math.round(24 * u) + 'px system-ui, sans-serif';
      ctx.fillText(row[0], bx + 24 * u, y + 38 * u);
      ctx.textAlign = 'right';
      ctx.fillStyle = idx === sel.row ? '#201203' : '#ffffff';
      var vSize = 25 * u;
      ctx.font = '800 ' + Math.round(vSize) + 'px system-ui, sans-serif';
      while (ctx.measureText(row[1]).width > bw - 270 * u && vSize > 14) {
        vSize -= 1.5; ctx.font = '800 ' + Math.round(vSize) + 'px system-ui, sans-serif';
      }
      ctx.fillText(row[1], bx + bw - 24 * u, y + 38 * u);
    });
    ctx.textAlign = 'center';
    ctx.fillStyle = '#3ce8a8';
    ctx.font = '900 ' + Math.round(38 * u) + 'px system-ui, sans-serif';
    ctx.fillText('ENTER / TAP — RACE THE CUP', W / 2, by + 4 * 68 * u + 48 * u);
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.font = '700 ' + Math.round(23 * u) + 'px system-ui, sans-serif';
    ctx.fillText('Steer ←→/AD · Gas ↑/W · Brake ↓/S · DRIFT Shift/Space · Item E · R reverse · M mute', W / 2, by + 4 * 68 * u + 88 * u);
    // Medal cabinet progress, live from the same state the finish screen shows.
    var cab = DB.medalCabinet();
    ctx.fillStyle = '#ffb81e';
    ctx.font = '900 ' + Math.round(24 * u) + 'px system-ui, sans-serif';
    ctx.fillText('🏆 MEDAL CABINET — ' + cab.unlocked + '/' + cab.total +
      ' UNLOCKED · 15 CONDITIONS × 4 CUPS', W / 2, H - 108 * u);
    ctx.fillStyle = '#ffd76e';
    var sSize = 25 * u;
    ctx.font = '900 ' + Math.round(sSize) + 'px system-ui, sans-serif';
    while (ctx.measureText(DB.SCALE).width > W - 40 * u && sSize > 12) {
      sSize -= 1.5; ctx.font = '900 ' + Math.round(sSize) + 'px system-ui, sans-serif';
    }
    ctx.fillText(DB.SCALE, W / 2, H - 84 * u);
  };

  DB.drawCountdown = function (view, race) {
    var ctx = view.ctx, W = view.W, H = view.H;
    var u = Math.min(W / 1280, H / 800) || 1; if (W < H) u = W / 760;
    var n = Math.ceil(race.countdown - 0.6);
    // Start lights gantry.
    var lw = 300 * u, lh = 92 * u, x = W / 2 - lw / 2, y = 118 * u;
    ctx.fillStyle = 'rgba(10,14,34,0.88)';
    DB.roundRect(ctx, x, y, lw, lh, 16 * u); ctx.fill();
    ctx.strokeStyle = '#ffd76e'; ctx.lineWidth = 3; ctx.stroke();
    for (var i = 0; i < 3; i++) {
      var lit = race.countdown > 0.6 && (3 - n) >= i;
      var go = race.countdown <= 0.6;
      ctx.fillStyle = go ? '#3ce8a8' : (lit ? '#e8323c' : '#3a4152');
      ctx.beginPath(); ctx.arc(x + lw * (0.22 + i * 0.28), y + lh / 2, 30 * u, 0, 7); ctx.fill();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.stroke();
    }
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = 'rgba(10,14,34,0.9)'; ctx.lineWidth = 10 * u;
    ctx.font = '900 ' + Math.round(150 * u) + 'px system-ui, sans-serif';
    var label = race.countdown <= 0.6 ? 'GO!' : String(Math.max(1, n));
    ctx.strokeText(label, W / 2, H * 0.455);
    ctx.fillStyle = race.countdown <= 0.6 ? '#3ce8a8' : '#ffd76e';
    ctx.fillText(label, W / 2, H * 0.455);
    ctx.font = '800 ' + Math.round(30 * u) + 'px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = 'rgba(10,14,34,0.85)'; ctx.lineWidth = 6 * u;
    var sub = race.circuit.name.toUpperCase() + (race.reverse ? ' · REVERSE' : '') + ' — 12 KARTS · 3 LAPS';
    ctx.strokeText(sub, W / 2, H * 0.455 + 50 * u);
    ctx.fillText(sub, W / 2, H * 0.455 + 50 * u);
  };

  DB.drawFinish = function (view, race) {
    var ctx = view.ctx, W = view.W, H = view.H;
    var u = Math.min(W / 1280, H / 800) || 1; if (W < H) u = W / 760;
    var res = race.result || DB.raceResult(race);
    ctx.textAlign = 'center';
    // FINISH banner with chequer edges.
    var bw = Math.min(880 * u, W - 40 * u), bx = W / 2 - bw / 2, by = 126 * u;
    ctx.fillStyle = 'rgba(10,14,34,0.92)';
    DB.roundRect(ctx, bx, by, bw, 92 * u, 18 * u); ctx.fill();
    ctx.strokeStyle = '#ffd76e'; ctx.lineWidth = 4; ctx.stroke();
    var sq = 26 * u;
    for (var i = 0; i < Math.floor(bw / sq); i++) {
      ctx.fillStyle = i % 2 ? '#15181f' : '#ffffff';
      ctx.fillRect(bx + i * sq, by, sq, sq * 0.62);
      ctx.fillRect(bx + i * sq, by + 92 * u - sq * 0.62, sq, sq * 0.62);
    }
    ctx.fillStyle = '#ffd76e';
    ctx.font = '900 ' + Math.round(58 * u) + 'px system-ui, sans-serif';
    ctx.fillText('🏁 FINISH P' + res.position, W / 2, by + 64 * u);

    // Podium panel: top 3 + player line + grade.
    var pw = Math.min(760 * u, W - 40 * u), px = W / 2 - pw / 2, py = 234 * u;
    ctx.fillStyle = 'rgba(10,14,34,0.90)';
    DB.roundRect(ctx, px, py, pw, 308 * u, 18 * u); ctx.fill();
    ctx.strokeStyle = 'rgba(255,215,110,0.7)'; ctx.lineWidth = 3; ctx.stroke();
    var medals = ['🥇', '🥈', '🥉'];
    res.order.slice(0, 5).forEach(function (entry, idx) {
      var y = py + 50 * u + idx * 44 * u;
      ctx.textAlign = 'left';
      ctx.font = '900 ' + Math.round(32 * u) + 'px system-ui, sans-serif';
      ctx.fillStyle = entry.name === 'YOU' ? '#3ce8a8' : '#ffffff';
      ctx.fillText((medals[idx] || 'P' + (idx + 1)) + '  ' + entry.name, px + 36 * u, y);
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.font = '700 ' + Math.round(26 * u) + 'px system-ui, sans-serif';
      ctx.fillText(entry.kart, px + pw - 128 * u, y);
    });
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 ' + Math.round(26 * u) + 'px system-ui, sans-serif';
    ctx.fillText('Time ' + DB.fmtTime(res.time) + ' · Banked +' + DB.fmt(res.stats.bankedTotal, 2) + 's · Best drift +' +
      DB.fmt(res.stats.bestDrift, 2) + 's · Spins ' + res.stats.spins, W / 2, py + 280 * u);
    // Grade badge.
    var gx = px + pw - 64 * u, gy = py + 70 * u;
    ctx.fillStyle = res.grade === 'S' ? '#ffb81e' : '#2b6fd6';
    ctx.beginPath(); ctx.arc(gx, gy, 54 * u, 0, 7); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4; ctx.stroke();
    ctx.fillStyle = '#15181f';
    ctx.font = '900 ' + Math.round(62 * u) + 'px system-ui, sans-serif';
    ctx.fillText(res.grade, gx, gy + 22 * u);
    // Medal cabinet under the podium: real unlocked count + this cup's discs.
    if (race.newMedals == null) race.newMedals = DB.awardMedals(race, res);
    DB.drawMedalCabinet(view, race, px, py + 322 * u, pw, u);
    ctx.fillStyle = '#3ce8a8';
    ctx.font = '900 ' + Math.round(30 * u) + 'px system-ui, sans-serif';
    var next = race.cup != null && race.cupRace < 4
      ? 'ENTER — NEXT CUP RACE ' + (race.cupRace + 2) + '/5 · +' + res.points + ' PTS'
      : 'ENTER — BACK TO MENU';
    ctx.fillText(next, W / 2, py + 486 * u);
  };
})();
