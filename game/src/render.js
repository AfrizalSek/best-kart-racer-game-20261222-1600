// Renderer: own canvas chase-cam 3D projection (no library). Track ribbon from the spline,
// red/white kerbs, glowing BANK board arches, item boxes, vector karts, smoke, speed lines.
(function () {
  'use strict';
  var DB = window.DB;

  DB.makeView = function (canvas) {
    return { canvas: canvas, ctx: canvas.getContext('2d'), W: 1280, H: 800, time: 0, shake: 0 };
  };

  function shade(hex, f) {
    var n = parseInt(hex.slice(1), 16);
    var r = DB.clamp(((n >> 16) & 255) * f, 0, 255), g = DB.clamp(((n >> 8) & 255) * f, 0, 255), b = DB.clamp((n & 255) * f, 0, 255);
    return 'rgb(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ')';
  }
  DB.shade = shade;

  DB.renderRace = function (view, race, opts) {
    opts = opts || {};
    var ctx = view.ctx, W = view.W, H = view.H, track = race.track, p = race.player;
    var pw = DB.kartWorld(track, p);
    if (opts.camAtS != null) { // grid shot: camera behind the whole field, not just the player
      var cc = track.at(opts.camAtS);
      pw = { x: cc.x, y: cc.y, tx: cc.tx, ty: cc.ty, nx: cc.ty, ny: -cc.tx, curv: cc.curv };
    }
    var camBack = opts.camBack || 10.5, camH = opts.camH || 4.4;
    var boostKick = p.boostTime > 0 || p.starTime > 0 ? 1.12 : 1;
    var cam = {
      x: pw.x - pw.tx * camBack, y: pw.y - pw.ty * camBack, h: camH,
      tx: pw.tx, ty: pw.ty, rx: pw.ny * -1, ry: pw.nx * -1 // pw.n is right vector already
    };
    cam.rx = pw.nx; cam.ry = pw.ny;
    if (view.shake > 0) { cam.h += (Math.random() - 0.5) * view.shake; view.shake *= 0.86; }
    var focal = H * 1.28 * boostKick;
    var horizon = H * 0.34;
    function proj(x, y, z) {
      var dx = x - cam.x, dy = y - cam.y;
      var cz = dx * cam.tx + dy * cam.ty;
      var cx = dx * cam.rx + dy * cam.ry;
      if (cz < 0.6) return null;
      var sc = focal / cz;
      return { x: W / 2 + cx * sc, y: horizon + (cam.h - (z || 0)) * sc, sc: sc, cz: cz };
    }
    view.proj = proj; view.cam = cam; view.horizon = horizon;

    drawSky(view, race, pw);
    // Ground plane below horizon.
    ctx.fillStyle = track.circuit.ground;
    ctx.fillRect(0, horizon, W, H - horizon);
    // Mown stripes on the grass for speed sensation.
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    for (var gs = 0; gs < 14; gs++) {
      var gy = horizon + Math.pow(gs / 14, 2.2) * (H - horizon);
      if ((Math.floor(p.s / 18) + gs) % 2 === 0) ctx.fillRect(0, gy, W, (H - horizon) / 14);
    }

    // Collect visible ribbon segments ahead (and a little behind for the grid shot).
    var segLen = track.length / track.pts.length;
    var camS = opts.camAtS != null ? opts.camAtS - 12 : p.s - 26;
    var startIdx = Math.floor(DB.wrapS(camS, track.length) / segLen);
    var segs = [];
    for (var i = 0; i < 190; i++) {
      var idx = (startIdx + i) % track.pts.length;
      var pt = track.pts[idx], nx = track.pts[(idx + 1) % track.pts.length];
      segs.push({ a: pt, b: nx, idx: idx });
    }
    // Far to near.
    for (var k = segs.length - 1; k >= 0; k--) drawSegment(view, race, segs[k], proj);

    drawBoards(view, race, proj);
    drawShortcutSigns(view, race, proj);
    drawDeco(view, race, proj);
    drawBoxes(view, race, proj);
    drawBananasRockets(view, race, proj);

    // Karts far to near; player last (big, centre-bottom).
    var sorted = race.karts.slice().sort(function (a, b) {
      return DB.sDist(p.s, b.s, track.length) - DB.sDist(p.s, a.s, track.length);
    });
    sorted.forEach(function (kart) {
      if (kart === p && !opts.showPlayer) { /* still draw: player is the hero */ }
      var w = DB.kartWorld(track, kart);
      var pr = proj(w.x, w.y, 0);
      if (!pr || pr.cz > 320) return;
      drawSmoke(view, race, kart, proj);
      drawKart(view, kart, pr, race);
    });

    if (p.boostTime > 0 || p.starTime > 0) drawSpeedLines(view);
    drawWeather(view, race);
    if (race.scene === 'finish') drawConfetti(view);
  };

  function drawSky(view, race, pw) {
    var ctx = view.ctx, W = view.W, H = view.H, c = race.circuit;
    var grad = ctx.createLinearGradient(0, 0, 0, view.horizon * 1.15);
    grad.addColorStop(0, c.sky); grad.addColorStop(1, c.horizon);
    ctx.fillStyle = grad; ctx.fillRect(0, 0, W, view.horizon + 2);
    var heading = Math.atan2(pw.ty, pw.tx);
    // Sun + clouds + mountain ridge, parallax by heading.
    var sunX = W * 0.78 - Math.sin(heading) * 90;
    ctx.fillStyle = 'rgba(255,244,190,0.95)';
    ctx.beginPath(); ctx.arc(sunX, H * 0.13, H * 0.045, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (var i = 0; i < 7; i++) {
      var cx = ((i * 263 - heading * 240) % (W + 260) + W + 260) % (W + 260) - 130;
      var cy = H * (0.06 + (i % 3) * 0.055), r = H * (0.028 + (i % 4) * 0.008);
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, 7); ctx.arc(cx + r * 1.1, cy + r * 0.25, r * 0.75, 0, 7); ctx.arc(cx - r * 1.05, cy + r * 0.3, r * 0.65, 0, 7);
      ctx.fill();
    }
    ctx.fillStyle = shade(c.ground, 0.62);
    ctx.beginPath(); ctx.moveTo(0, view.horizon);
    for (var m = 0; m <= 12; m++) {
      var mx = (m / 12) * W;
      var my = view.horizon - H * (0.05 + 0.075 * Math.abs(Math.sin(m * 1.7 + heading * 2.2)));
      ctx.lineTo(mx, my);
    }
    ctx.lineTo(W, view.horizon); ctx.closePath(); ctx.fill();
    // Grandstand banner strip on the horizon.
    ctx.fillStyle = 'rgba(20,24,60,0.85)';
    ctx.fillRect(0, view.horizon - H * 0.028, W, H * 0.028);
    ctx.fillStyle = '#ffd76e';
    ctx.font = '700 ' + Math.round(H * 0.02) + 'px system-ui, sans-serif';
    ctx.textAlign = 'center';
    var label = 'DRIFTBANK GP · ' + race.circuit.name.toUpperCase() + ' · ' + race.track.weather.name.toUpperCase() + ' · ' + race.track.surface.name.toUpperCase();
    ctx.fillText(label, W / 2, view.horizon - H * 0.008);
  }

  function quad(ctx, a, b, c, d, fill) {
    if (!a || !b || !c || !d) return;
    ctx.fillStyle = fill;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y);
    ctx.closePath(); ctx.fill();
  }

  function edge(pt, lat) { return { x: pt.x + pt.ty * lat, y: pt.y - pt.tx * lat }; }

  function drawSegment(view, race, seg, proj) {
    var ctx = view.ctx, track = race.track, half = track.width / 2;
    var a = seg.a, b = seg.b;
    function P(pt, lat, z) { var e = edge(pt, lat); return proj(e.x, e.y, z || 0); }
    var fogF = DB.clamp(1 - (DB.sDist(race.player.s, a.s, track.length)) / (track.weather.fog * 0.55), 0.25, 1);
    var stripe = Math.floor(a.s / 7) % 2 === 0;
    // Kerbs (red/white) then asphalt with a centre dash.
    quad(ctx, P(a, -half - 1.1), P(a, -half), P(b, -half), P(b, -half - 1.1), stripe ? '#e8323c' : '#f4f4f4');
    quad(ctx, P(a, half), P(a, half + 1.1), P(b, half + 1.1), P(b, half), stripe ? '#f4f4f4' : '#e8323c');
    var asphalt = stripe ? '#454b57' : '#4c525e';
    if (track.surface.name === 'Cobble & Ice') asphalt = stripe ? '#5a6470' : '#646e7a';
    if (track.surface.name === 'Gravel Edge') asphalt = stripe ? '#5c5348' : '#655c50';
    quad(ctx, P(a, -half), P(a, half), P(b, half), P(b, -half), asphalt);
    if (Math.floor(a.s / 9) % 2 === 0) {
      quad(ctx, P(a, -0.22), P(a, 0.22), P(b, 0.22), P(b, -0.22), 'rgba(255,255,255,0.75)');
    }
    // Shortcut ramp strip on the outside of the sharpest corner.
    var sc = track.shortcut;
    var dFrom = DB.sDist(sc.fromS, a.s, track.length), span = DB.sDist(sc.fromS, sc.toS, track.length);
    if (dFrom >= 0 && dFrom <= span) {
      var inner = sc.side * (half + 1.1), outer = sc.side * (half + 5.4);
      quad(ctx, P(a, inner), P(a, outer), P(b, outer), P(b, inner), stripe ? '#8a6a3c' : '#9a7a46');
    }
    // Start/finish chequer band.
    if (a.s < 7 || a.s > track.length - 7) {
      for (var cIdx = 0; cIdx < 8; cIdx++) {
        var lat0 = -half + (cIdx / 8) * track.width, lat1 = -half + ((cIdx + 1) / 8) * track.width;
        var dark = (cIdx + (a.s < 3.5 ? 0 : 1)) % 2 === 0;
        quad(ctx, P(a, lat0), P(a, lat1), P(b, lat1), P(b, lat0), dark ? '#15181f' : '#ffffff');
      }
    }
    if (fogF < 1) {
      ctx.fillStyle = 'rgba(220,232,245,' + ((1 - fogF) * 0.35).toFixed(3) + ')';
      var pa = P(a, -half - 1.1), pb = P(a, half + 1.1), pc = P(b, half + 1.1), pd = P(b, -half - 1.1);
      if (pa && pb && pc && pd) {
        ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y); ctx.lineTo(pc.x, pc.y); ctx.lineTo(pd.x, pd.y);
        ctx.closePath(); ctx.fill();
      }
    }
  }

  function drawBoards(view, race, proj) {
    var ctx = view.ctx, track = race.track, p = race.player;
    track.corners.forEach(function (corner) {
      var d = DB.sDist(p.s, corner.boardS, track.length);
      if (d < -18 || d > 300) return;
      var c = track.at(corner.boardS), half = track.width / 2 + 1.6;
      var rx = c.ty, ry = -c.tx;
      var lBase = proj(c.x - rx * half, c.y - ry * half, 0), rBase = proj(c.x + rx * half, c.y + ry * half, 0);
      var lTop = proj(c.x - rx * half, c.y - ry * half, 6.4), rTop = proj(c.x + rx * half, c.y + ry * half, 6.4);
      if (!lBase || !rBase || !lTop || !rTop) return;
      var isNext = p.drifting && Math.abs(d - DB.nextBoard(track, p.s)) < 2;
      var glow = isNext ? (0.75 + 0.25 * Math.sin(view.time * 10)) : 0.9;
      ctx.strokeStyle = 'rgba(255,190,40,' + glow + ')';
      ctx.lineWidth = Math.max(2, lBase.sc * 0.35);
      ctx.beginPath();
      ctx.moveTo(lBase.x, lBase.y); ctx.lineTo(lTop.x, lTop.y);
      ctx.lineTo(rTop.x, rTop.y); ctx.lineTo(rBase.x, rBase.y);
      ctx.stroke();
      // Glowing line across the road + BANK sign.
      ctx.strokeStyle = 'rgba(255,220,90,' + glow + ')';
      ctx.lineWidth = Math.max(2, lBase.sc * 0.28);
      ctx.beginPath(); ctx.moveTo(lBase.x, lBase.y); ctx.lineTo(rBase.x, rBase.y); ctx.stroke();
      var signW = Math.abs(rTop.x - lTop.x) * 0.62, signH = Math.max(10, lTop.sc * 1.7);
      var sx = (lTop.x + rTop.x) / 2 - signW / 2, sy = lTop.y - signH * 0.55;
      ctx.fillStyle = isNext ? '#ffb81e' : '#1d2a6e';
      roundRect(ctx, sx, sy, signW, signH, signH * 0.22); ctx.fill();
      ctx.strokeStyle = '#ffd76e'; ctx.lineWidth = Math.max(1.5, signH * 0.07); ctx.stroke();
      ctx.fillStyle = isNext ? '#1d1400' : '#ffd76e';
      ctx.font = '900 ' + Math.round(signH * 0.62) + 'px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('BANK ▸ +' + DB.fmt(DB.BANK_PER_METRE, 2) + 's/m', sx + signW / 2, sy + signH / 2 + 1);
      ctx.textBaseline = 'alphabetic';
    });
  }

  function drawShortcutSigns(view, race, proj) {
    var ctx = view.ctx, track = race.track, sc = track.shortcut;
    var d = DB.sDist(race.player.s, sc.fromS, track.length);
    if (d < -30 || d > 260) return;
    for (var i = 0; i < 3; i++) {
      var c = track.at(sc.fromS + i * 16), lat = sc.side * (track.width / 2 + 3.2);
      var pr = proj(c.x + c.ty * lat, c.y - c.tx * lat, 0);
      if (!pr) continue;
      var w = pr.sc * 2.6, h = pr.sc * 1.5;
      ctx.fillStyle = '#ff8a1e';
      roundRect(ctx, pr.x - w / 2, pr.y - h * 1.7, w, h, h * 0.18); ctx.fill();
      ctx.fillStyle = '#201203';
      ctx.font = '900 ' + Math.round(h * 0.72) + 'px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(sc.side > 0 ? '≫' : '≪', pr.x, pr.y - h * 0.92);
      ctx.fillStyle = '#3a3f4a';
      ctx.fillRect(pr.x - pr.sc * 0.09, pr.y - h * 0.7, pr.sc * 0.18, h * 0.7);
    }
  }

  function drawDeco(view, race, proj) {
    var ctx = view.ctx, track = race.track;
    var items = [];
    track.deco.forEach(function (d) {
      var dist = DB.sDist(race.player.s, d.s, track.length);
      if (dist < -20 || dist > 300) return;
      items.push({ d: d, dist: dist });
    });
    items.sort(function (a, b) { return b.dist - a.dist; });
    items.forEach(function (it) {
      var d = it.d, c = track.at(d.s), lat = d.side * (track.width / 2 + d.off);
      var pr = proj(c.x + c.ty * lat, c.y - c.tx * lat, 0);
      if (!pr || pr.cz < 15) return;
      if (d.kind === 'tree') {
        var th = pr.sc * d.h;
        ctx.fillStyle = '#5c4126';
        ctx.fillRect(pr.x - pr.sc * 0.16, pr.y - th * 0.42, pr.sc * 0.32, th * 0.42);
        ctx.fillStyle = d.hue < 0.2 ? '#e88ab0' : shade('#2e8f46', 0.8 + d.hue * 0.45);
        ctx.beginPath();
        ctx.arc(pr.x, pr.y - th * 0.72, th * 0.34, 0, 7);
        ctx.arc(pr.x - th * 0.24, pr.y - th * 0.52, th * 0.24, 0, 7);
        ctx.arc(pr.x + th * 0.24, pr.y - th * 0.52, th * 0.24, 0, 7);
        ctx.fill();
      } else {
        var bh = pr.sc * 4.6, bw = pr.sc * 3.4;
        ctx.fillStyle = '#2c3242';
        ctx.fillRect(pr.x - pr.sc * 0.1, pr.y - bh, pr.sc * 0.2, bh);
        ctx.fillStyle = ['#e8323c', '#2470e8', '#f5b81e', '#1ec98a'][Math.floor(d.hue * 4) % 4];
        roundRect(ctx, pr.x - bw / 2, pr.y - bh, bw, bh * 0.42, bw * 0.08); ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 ' + Math.round(bh * 0.24) + 'px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(d.kind === 'flag' ? 'GP' : 'BANK', pr.x, pr.y - bh * 0.72);
      }
    });
  }

  function drawBoxes(view, race, proj) {
    var ctx = view.ctx, track = race.track;
    var boxes = race.boxes.filter(function (b) {
      var d = DB.sDist(race.player.s, b.s, track.length);
      return b.taken <= 0 && d > -15 && d < 280;
    }).sort(function (a, b) { return DB.sDist(race.player.s, b.s, track.length) - DB.sDist(race.player.s, a.s, track.length); });
    boxes.forEach(function (box) {
      var c = track.at(box.s);
      var bob = 1.15 + Math.sin(view.time * 3 + box.s) * 0.22;
      var pr = proj(c.x + c.ty * box.lat, c.y - c.tx * box.lat, bob);
      if (!pr) return;
      var s = pr.sc * 1.15;
      ctx.save(); ctx.translate(pr.x, pr.y);
      ctx.rotate(Math.sin(view.time * 2.4 + box.s) * 0.35);
      var grad = ctx.createLinearGradient(-s / 2, -s / 2, s / 2, s / 2);
      grad.addColorStop(0, '#ffe83c'); grad.addColorStop(0.5, '#ff9e1e'); grad.addColorStop(1, '#e8329e');
      ctx.fillStyle = grad;
      roundRect(ctx, -s / 2, -s / 2, s, s, s * 0.18); ctx.fill();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1.5, s * 0.07); ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 ' + Math.round(s * 0.72) + 'px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('?', 0, s * 0.04);
      ctx.restore(); ctx.textBaseline = 'alphabetic';
    });
  }

  function drawBananasRockets(view, race, proj) {
    var ctx = view.ctx, track = race.track;
    race.bananas.forEach(function (peel) {
      var c = track.at(peel.s), pr = proj(c.x + c.ty * peel.lat, c.y - c.tx * peel.lat, 0.25);
      if (!pr) return;
      ctx.fillStyle = '#f5e81e';
      ctx.beginPath(); ctx.arc(pr.x, pr.y, Math.max(3, pr.sc * 0.42), Math.PI * 0.1, Math.PI * 1.05); ctx.fill();
      ctx.strokeStyle = '#a89a10'; ctx.lineWidth = Math.max(1, pr.sc * 0.08); ctx.stroke();
    });
    race.rockets.forEach(function (rocket) {
      rocket.trail.forEach(function (t) {
        var c = track.at(t.s), pr = proj(c.x + c.ty * t.lat, c.y - c.tx * t.lat, 0.8);
        if (!pr) return;
        ctx.fillStyle = 'rgba(255,150,60,' + (t.life * 1.6).toFixed(2) + ')';
        ctx.beginPath(); ctx.arc(pr.x, pr.y, Math.max(2, pr.sc * 0.34 * t.life * 2), 0, 7); ctx.fill();
      });
      var c2 = track.at(rocket.s), pr2 = proj(c2.x + c2.ty * rocket.lat, c2.y - c2.tx * rocket.lat, 0.85);
      if (!pr2) return;
      var s = pr2.sc;
      ctx.save(); ctx.translate(pr2.x, pr2.y);
      ctx.fillStyle = '#e8323c';
      ctx.beginPath(); ctx.ellipse(0, 0, s * 0.34, s * 0.62, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.ellipse(0, -s * 0.34, s * 0.2, s * 0.3, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#ffb81e';
      ctx.beginPath(); ctx.moveTo(-s * 0.3, s * 0.5); ctx.lineTo(0, s * 1.15); ctx.lineTo(s * 0.3, s * 0.5); ctx.closePath(); ctx.fill();
      ctx.restore();
    });
  }

  // Thick three-layer drift smoke: dark tyre core, grey body, bright top.
  // Each puff billows outward and rises as it ages, so a hard drift reads as a
  // dense cloud trailing both rear wheels, not a wisp.
  function drawSmoke(view, race, kart, proj) {
    var ctx = view.ctx, track = race.track;
    kart.smoke.forEach(function (p) {
      var c = track.at(p.s), pr = proj(c.x + c.ty * p.lat, c.y - c.tx * p.lat, 0.3);
      if (!pr) return;
      var age = Math.max(0, 0.95 - p.life);
      var alpha = Math.min(1, p.life * 1.6) * 0.95;
      var seed = p.seed == null ? 0.5 : p.seed;
      var cx = pr.x - p.drift * pr.sc * (0.55 + age * 1.65) + (seed - 0.5) * pr.sc * 0.4;
      var cy = pr.y - pr.sc * (0.16 + age * 0.80);
      // Capped billow: dense cloud at the tyres, never a screen-filling bubble.
      var r = Math.min(view.W * 0.085, Math.max(3, pr.sc * (0.40 + age * 1.05) * (0.85 + seed * 0.35)));
      ctx.fillStyle = 'rgba(232,238,248,' + (alpha * 0.50).toFixed(2) + ')';
      ctx.beginPath(); ctx.arc(cx, cy - r * 0.30, r, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(192,201,216,' + (alpha * 0.78).toFixed(2) + ')';
      ctx.beginPath(); ctx.arc(cx, cy - r * 0.13, r * 0.74, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(108,117,133,' + (alpha * 0.66).toFixed(2) + ')';
      ctx.beginPath(); ctx.arc(cx, cy + r * 0.10, r * 0.46, 0, 7); ctx.fill();
    });
  }

  // Detailed rear-view vector kart: wheels, body, spoiler, driver + helmet, number plate.
  function drawKart(view, kart, pr, race) {
    var ctx = view.ctx, s = pr.sc; // pixels per metre
    var w = s * 1.72, h = s * 1.28;
    var driftAngle = kart.drifting ? kart.driftDir * 0.34 : kart.steerVis * 0.07;
    var spinAngle = kart.spinTime > 0 ? (1.15 - kart.spinTime) / 1.15 * Math.PI * 2 : 0;
    ctx.save();
    ctx.translate(pr.x, pr.y);
    // Shadow + boost flames + star aura + shield bubble.
    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    ctx.beginPath(); ctx.ellipse(0, h * 0.06, w * 0.56, h * 0.13, 0, 0, 7); ctx.fill();
    if (kart.starTime > 0) {
      ctx.fillStyle = 'rgba(255,232,60,0.30)';
      ctx.beginPath(); ctx.arc(0, -h * 0.45, w * 0.72, 0, 7); ctx.fill();
    }
    if (kart.shieldTime > 0) {
      ctx.strokeStyle = 'rgba(90,220,255,0.85)'; ctx.lineWidth = Math.max(2, s * 0.07);
      ctx.beginPath(); ctx.arc(0, -h * 0.45, w * 0.66, 0, 7); ctx.stroke();
    }
    ctx.rotate(driftAngle + Math.sin(spinAngle) * 0.5);
    if (kart.boostTime > 0 || kart.starTime > 0) {
      [-0.24, 0.24].forEach(function (off) {
        var fl = h * (0.55 + 0.3 * Math.sin(view.time * 34 + off * 9));
        var grad = ctx.createLinearGradient(0, 0, 0, fl);
        grad.addColorStop(0, '#fff3b0'); grad.addColorStop(0.45, '#ff9e1e'); grad.addColorStop(1, 'rgba(232,50,60,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(off * w - w * 0.09, h * 0.02); ctx.lineTo(off * w, fl); ctx.lineTo(off * w + w * 0.09, h * 0.02);
        ctx.closePath(); ctx.fill();
      });
    }
    var col = kart.def.color, dark = shade(col, 0.62), light = shade(col, 1.28);
    // Rear wheels with hubs.
    [-1, 1].forEach(function (side) {
      var wx = side * w * 0.47, wy = -h * 0.20, ww = w * 0.20, wh = h * 0.42;
      ctx.fillStyle = '#14161c';
      roundRect(ctx, wx - ww / 2, wy - wh / 2, ww, wh, ww * 0.32); ctx.fill();
      ctx.fillStyle = '#c9d2de';
      ctx.beginPath(); ctx.arc(wx, wy, ww * 0.26, 0, 7); ctx.fill();
      ctx.fillStyle = '#39404e';
      ctx.beginPath(); ctx.arc(wx, wy, ww * 0.12, 0, 7); ctx.fill();
    });
    // Body: nose wedge + side pods + seat back.
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.moveTo(-w * 0.46, -h * 0.08); ctx.lineTo(-w * 0.34, -h * 0.52); ctx.lineTo(w * 0.34, -h * 0.52);
    ctx.lineTo(w * 0.46, -h * 0.08); ctx.lineTo(w * 0.40, h * 0.04); ctx.lineTo(-w * 0.40, h * 0.04);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(-w * 0.42, -h * 0.14); ctx.lineTo(-w * 0.30, -h * 0.50); ctx.lineTo(w * 0.30, -h * 0.50);
    ctx.lineTo(w * 0.42, -h * 0.14); ctx.lineTo(w * 0.36, -h * 0.02); ctx.lineTo(-w * 0.36, -h * 0.02);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = light;
    ctx.fillRect(-w * 0.30, -h * 0.50, w * 0.60, h * 0.09);
    // Racing stripe + number plate.
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-w * 0.07, -h * 0.50, w * 0.14, h * 0.44);
    ctx.fillStyle = '#15181f';
    roundRect(ctx, -w * 0.17, -h * 0.34, w * 0.34, h * 0.26, h * 0.05); ctx.fill();
    ctx.fillStyle = '#ffd76e';
    ctx.font = '900 ' + Math.round(h * 0.21) + 'px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(kart.def.number), 0, -h * 0.205);
    ctx.textBaseline = 'alphabetic';
    // Exhausts.
    [-0.24, 0.24].forEach(function (off) {
      ctx.fillStyle = '#6e7888';
      ctx.beginPath(); ctx.arc(off * w, -h * 0.03, w * 0.055, 0, 7); ctx.fill();
      ctx.fillStyle = '#22262f';
      ctx.beginPath(); ctx.arc(off * w, -h * 0.03, w * 0.033, 0, 7); ctx.fill();
    });
    // Spoiler on struts.
    ctx.fillStyle = '#22262f';
    ctx.fillRect(-w * 0.30, -h * 0.78, w * 0.07, h * 0.30);
    ctx.fillRect(w * 0.23, -h * 0.78, w * 0.07, h * 0.30);
    ctx.fillStyle = dark;
    roundRect(ctx, -w * 0.52, -h * 0.92, w * 1.04, h * 0.17, h * 0.06); ctx.fill();
    ctx.fillStyle = col;
    roundRect(ctx, -w * 0.52, -h * 0.92, w * 1.04, h * 0.08, h * 0.04); ctx.fill();
    // Driver: suit, arms to the wheel, helmet with visor + stripe.
    ctx.fillStyle = shade(col, 0.85);
    ctx.beginPath(); ctx.ellipse(0, -h * 0.56, w * 0.21, h * 0.20, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = shade(col, 0.7); ctx.lineWidth = Math.max(2, w * 0.075); ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-w * 0.17, -h * 0.60); ctx.lineTo(-w * 0.26, -h * 0.44);
    ctx.moveTo(w * 0.17, -h * 0.60); ctx.lineTo(w * 0.26, -h * 0.44);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(0, -h * 0.84, w * 0.185, 0, 7); ctx.fill();
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.arc(0, -h * 0.84, w * 0.185, Math.PI * 1.05, Math.PI * 1.95); ctx.fill();
    ctx.fillRect(-w * 0.045, -h * 1.03, w * 0.09, h * 0.30);
    ctx.fillStyle = '#1d2a3d';
    roundRect(ctx, -w * 0.15, -h * 0.90, w * 0.30, h * 0.11, h * 0.05); ctx.fill();
    ctx.fillStyle = 'rgba(160,220,255,0.8)';
    ctx.fillRect(-w * 0.12, -h * 0.885, w * 0.10, h * 0.035);
    ctx.restore();

    // Name tag for rivals close enough to read.
    if (!kart.isPlayer && pr.cz < 85) {
      ctx.font = '700 ' + Math.max(10, Math.round(s * 0.34)) + 'px system-ui, sans-serif';
      ctx.textAlign = 'center';
      var label = kart.name + ' · P' + (kart.position || '?');
      var tw = ctx.measureText(label).width + 14;
      ctx.fillStyle = 'rgba(10,14,34,0.72)';
      roundRect(ctx, pr.x - tw / 2, pr.y - h * 1.32, tw, Math.max(16, s * 0.5), 7); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillText(label, pr.x, pr.y - h * 1.32 + Math.max(12, s * 0.37));
    }
  }

  function drawSpeedLines(view) {
    var ctx = view.ctx, W = view.W, H = view.H;
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    for (var i = 0; i < 22; i++) {
      var ang = (i / 22) * Math.PI * 2 + view.time * 0.7;
      var r0 = H * (0.42 + (i % 5) * 0.05), r1 = r0 + H * 0.13;
      ctx.lineWidth = 2 + (i % 3);
      ctx.beginPath();
      ctx.moveTo(W / 2 + Math.cos(ang) * r0 * 1.5, H * 0.52 + Math.sin(ang) * r0);
      ctx.lineTo(W / 2 + Math.cos(ang) * r1 * 1.5, H * 0.52 + Math.sin(ang) * r1);
      ctx.stroke();
    }
  }

  function drawWeather(view, race) {
    var kind = race.track.weather.precip;
    if (kind === 'none') return;
    var ctx = view.ctx, W = view.W, H = view.H, rnd = DB.rng(99);
    if (kind === 'snow') {
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      for (var i = 0; i < 130; i++) {
        var x = (rnd() * W + view.time * 26 * (0.5 + rnd())) % W;
        var y = (rnd() * H + view.time * 60 * (0.4 + rnd())) % H;
        ctx.beginPath(); ctx.arc(x, y, 1.6 + rnd() * 2.4, 0, 7); ctx.fill();
      }
    } else {
      ctx.strokeStyle = kind === 'storm' ? 'rgba(200,220,255,0.55)' : 'rgba(200,225,255,0.42)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (var j = 0; j < 150; j++) {
        var rx = (rnd() * W + view.time * 190) % W;
        var ry = (rnd() * H + view.time * 620) % H;
        ctx.moveTo(rx, ry); ctx.lineTo(rx - 5, ry + 15);
      }
      ctx.stroke();
    }
  }

  function drawConfetti(view) {
    var ctx = view.ctx, W = view.W, H = view.H, rnd = DB.rng(4242);
    var colors = ['#e8323c', '#f5b81e', '#2470e8', '#1ec98a', '#f24a9e', '#ffffff'];
    for (var i = 0; i < 240; i++) {
      ctx.save();
      ctx.translate(rnd() * W, rnd() * H * 0.82);
      ctx.rotate(rnd() * Math.PI);
      ctx.fillStyle = colors[i % colors.length];
      ctx.fillRect(-5, -2.5, 10, 5);
      ctx.restore();
    }
  }

  function roundRect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  DB.roundRect = roundRect;
})();
