// HUD: position, lap, speed, held item, BOOST BANK meter, decision banner, minimap, scale strip.
(function () {
  'use strict';
  var DB = window.DB;

  function panel(ctx, x, y, w, h, fill) {
    ctx.fillStyle = fill || 'rgba(10,14,34,0.78)';
    DB.roundRect(ctx, x, y, w, h, Math.min(14, h * 0.24)); ctx.fill();
    ctx.strokeStyle = 'rgba(255,215,110,0.55)'; ctx.lineWidth = 2; ctx.stroke();
  }

  DB.drawHUD = function (view, race) {
    var ctx = view.ctx, W = view.W, H = view.H, p = race.player;
    var u = Math.min(W / 1280, H / 800) || 1;
    if (W < H) u = W / 760; // portrait: HUD stacks, text stays big
    ctx.textBaseline = 'alphabetic';

    // Top-left: POS + LAP.
    panel(ctx, 16 * u, 14 * u, 252 * u, 104 * u);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffd76e';
    ctx.font = '900 ' + Math.round(52 * u) + 'px system-ui, sans-serif';
    ctx.fillText('POS ' + (race.displayPos || p.position || 6) + '/12', 30 * u, 66 * u);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 ' + Math.round(30 * u) + 'px system-ui, sans-serif';
    ctx.fillText('LAP ' + DB.clamp(p.lap, 1, DB.LAPS) + '/' + DB.LAPS + '   ' + DB.fmtTime(race.time), 30 * u, 104 * u);

    // Top-right: speed + held item.
    panel(ctx, W - 268 * u, 14 * u, 252 * u, 104 * u);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 ' + Math.round(50 * u) + 'px system-ui, sans-serif';
    ctx.fillText(Math.round(race.displayKmh || p.speed * 3.6) + '', W - 92 * u, 66 * u);
    ctx.fillStyle = '#9fd8ff';
    ctx.font = '800 ' + Math.round(24 * u) + 'px system-ui, sans-serif';
    ctx.fillText('km/h', W - 30 * u, 66 * u);
    var item = p.item ? DB.ITEMS[p.item] : null;
    ctx.textAlign = 'left';
    if (item) {
      ctx.fillStyle = item.color;
      DB.roundRect(ctx, W - 252 * u, 76 * u, 52 * u, 34 * u, 8 * u); ctx.fill();
      ctx.fillStyle = '#15181f';
      ctx.font = '900 ' + Math.round(24 * u) + 'px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(item.icon, W - 226 * u, 102 * u);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 ' + Math.round(23 * u) + 'px system-ui, sans-serif';
      ctx.fillText(item.name + (p.itemCharges > 1 ? ' ×' + p.itemCharges : '') + '  [E]', W - 192 * u, 102 * u);
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.font = '700 ' + Math.round(22 * u) + 'px system-ui, sans-serif';
      ctx.fillText('ITEM — hit a ? box', W - 252 * u, 102 * u);
    }

    // Finish screen owns the lower centre (podium + medal cabinet).
    if (race.state !== 'finish') drawBankMeter(view, race, u);
    drawBanner(view, race, u);
    drawMinimap(view, race, u);

    // Bottom scale strip: the honest scale, always readable.
    var stripH = 40 * u;
    ctx.fillStyle = 'rgba(10,14,34,0.88)';
    ctx.fillRect(0, H - stripH, W, stripH);
    ctx.fillStyle = '#ffd76e';
    var sSize = 25 * u;
    ctx.font = '900 ' + Math.round(sSize) + 'px system-ui, sans-serif';
    while (ctx.measureText(DB.SCALE).width > W - 18 && sSize > 10) {
      sSize -= 1.5; ctx.font = '900 ' + Math.round(sSize) + 'px system-ui, sans-serif';
    }
    ctx.textAlign = 'center';
    ctx.fillText(DB.SCALE, W / 2, H - 12 * u);
  };

  function drawBankMeter(view, race, u) {
    var ctx = view.ctx, W = view.W, H = view.H, p = race.player;
    var w = Math.min(600 * u, W * 0.62), h = 64 * u;
    var x = W / 2 - w / 2, y = H - 112 * u;
    panel(ctx, x, y, w, h, p.drifting ? 'rgba(70,38,4,0.88)' : 'rgba(10,14,34,0.78)');
    var frac = DB.clamp(p.bank / DB.BANK_CAP, 0, 1);
    if (p.boostTime > 0) frac = DB.clamp(p.boostTime / DB.BANK_CAP, 0, 1);
    var barX = x + 16 * u, barW = w - 32 * u, barY = y + 34 * u, barH = 20 * u;
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    DB.roundRect(ctx, barX, barY, barW, barH, barH / 2); ctx.fill();
    if (frac > 0) {
      var grad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
      grad.addColorStop(0, '#ffb81e'); grad.addColorStop(1, '#ff5a3c');
      ctx.fillStyle = p.boostTime > 0 ? '#3ce8a8' : grad;
      DB.roundRect(ctx, barX, barY, Math.max(barH, barW * frac), barH, barH / 2); ctx.fill();
    }
    ctx.textAlign = 'center';
    ctx.font = '900 ' + Math.round(27 * u) + 'px system-ui, sans-serif';
    if (p.drifting) {
      ctx.fillStyle = '#ffd76e';
      ctx.fillText('BOOST BANK  +' + DB.fmt(p.bank, 2) + 's  ·  ' + Math.round(frac * 100) + '%', W / 2, y + 28 * u);
    } else if (p.boostTime > 0) {
      ctx.fillStyle = '#3ce8a8';
      ctx.fillText('BOOST!  ' + DB.fmt(p.boostTime, 2) + 's LEFT', W / 2, y + 28 * u);
    } else if (p.spinTime > 0) {
      ctx.fillStyle = '#ff6e6e';
      ctx.fillText('SPIN OUT — BANK LOST!', W / 2, y + 28 * u);
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fillText('BOOST BANK — DRIFT TO CHARGE', W / 2, y + 28 * u);
    }
  }

  function drawBanner(view, race, u) {
    var ctx = view.ctx, W = view.W, p = race.player;
    var text = null, sub = null, hot = false;
    if (race.banner && race.bannerTime > 0) { text = race.banner; hot = true; }
    else if (p.drifting && p.bank > 0.04) {
      var boardDist = DB.nextBoard(race.track, p.s);
      var secs = p.speed > 1 ? boardDist / p.speed : 9;
      // Two lines, quantified: the decision on top, the rate + countdown below.
      text = 'DRIFT +' + DB.fmt(p.bank, 2) + 's BANKED — RELEASE BEFORE THE BOARD OR SPIN';
      sub = '+0,04s PER METRE OF DRIFT · BOARD IN ' + DB.fmt(secs, 1) + 's';
      hot = secs < 2.2;
    } else if (p.boostTime > 0.15) {
      text = 'BANKED! BOOST +' + DB.fmt(p.boostTime, 2) + 's';
    }
    if (!text) return;
    ctx.font = '900 ' + Math.round(37 * u) + 'px system-ui, sans-serif';
    var tw = ctx.measureText(text).width;
    var w = Math.min(W - 24 * u, tw + 48 * u), h = sub ? 92 * u : 58 * u;
    var x = W / 2 - w / 2, y = 128 * u;
    ctx.fillStyle = hot ? 'rgba(160,26,26,0.94)' : 'rgba(12,60,44,0.92)';
    DB.roundRect(ctx, x, y, w, h, 14 * u); ctx.fill();
    ctx.strokeStyle = '#ffd76e'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    // Shrink to fit rather than overflow (portrait).
    var size = 37 * u;
    while (ctx.measureText(text).width > w - 30 * u && size > 15) {
      size -= 2; ctx.font = '900 ' + Math.round(size) + 'px system-ui, sans-serif';
    }
    ctx.fillText(text, W / 2, y + (sub ? 42 * u : h * 0.68));
    if (sub) {
      ctx.fillStyle = '#ffd76e';
      ctx.font = '900 ' + Math.round(27 * u) + 'px system-ui, sans-serif';
      var subSize = 27 * u;
      while (ctx.measureText(sub).width > w - 30 * u && subSize > 13) {
        subSize -= 2; ctx.font = '900 ' + Math.round(subSize) + 'px system-ui, sans-serif';
      }
      ctx.fillText(sub, W / 2, y + 78 * u);
    }
  }

  function drawMinimap(view, race, u) {
    var ctx = view.ctx, W = view.W, H = view.H, track = race.track;
    var size = 168 * u, x = W - size - 16 * u, y = H - size - 58 * u;
    if (W < H) { y = 208 * u; x = W - size - 12 * u; }
    panel(ctx, x, y, size, size, 'rgba(8,12,30,0.72)');
    var pts = track.pts, minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    pts.forEach(function (pt) {
      minX = Math.min(minX, pt.x); maxX = Math.max(maxX, pt.x);
      minY = Math.min(minY, pt.y); maxY = Math.max(maxY, pt.y);
    });
    var sc = Math.min((size - 22 * u) / (maxX - minX), (size - 22 * u) / (maxY - minY));
    function mx(wx) { return x + size / 2 + (wx - (minX + maxX) / 2) * sc; }
    function my(wy) { return y + size / 2 - (wy - (minY + maxY) / 2) * sc; }
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = Math.max(3, 5 * u); ctx.lineJoin = 'round';
    ctx.beginPath();
    for (var i = 0; i <= pts.length; i += 6) {
      var pt = pts[i % pts.length];
      if (i === 0) ctx.moveTo(mx(pt.x), my(pt.y)); else ctx.lineTo(mx(pt.x), my(pt.y));
    }
    ctx.closePath(); ctx.stroke();
    // Bank boards as gold ticks.
    ctx.fillStyle = '#ffb81e';
    track.boards.forEach(function (b) {
      var c = track.at(b);
      ctx.beginPath(); ctx.arc(mx(c.x), my(c.y), Math.max(2.5, 4 * u), 0, 7); ctx.fill();
    });
    race.karts.forEach(function (kart) {
      var w = DB.kartWorld(track, kart);
      ctx.fillStyle = kart.isPlayer ? '#ffffff' : kart.def.color;
      ctx.strokeStyle = '#10142a'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(mx(w.x), my(w.y), kart.isPlayer ? 6 * u : 4.2 * u, 0, 7); ctx.fill(); ctx.stroke();
    });
  }
})();
