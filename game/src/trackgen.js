// Track generator: seeded closed Catmull-Rom spline, named corners, bank boards, shortcut, item rows.
(function () {
  'use strict';
  var DB = window.DB;
  var CORNER_A = ['Harbour', 'Widow', 'Corkscrew', 'Lantern', 'Ember', 'Palm', 'Thunder', 'Velvet',
    'Copper', 'Mirror', 'Sable', 'Juniper', 'Anvil', 'Compass', 'Monsoon', 'Quarry'];
  var CORNER_B = ['Hairpin', 'Sweeper', 'Kink', 'Carousel', 'Chicane', 'Elbow', 'Esses', 'Bowl',
    'Needle', 'Gate', 'Ribbon', 'Hook'];

  // Build one circuit layout. reverse=true drives the same spline the other way (48 layouts total).
  DB.buildTrack = function (circuit, reverse) {
    var rnd = DB.rng(circuit.seed * 7919 + (reverse ? 13 : 0));
    var nCtrl = 11 + Math.floor(rnd() * 4);            // 11-14 control points
    var ctrl = [];
    for (var i = 0; i < nCtrl; i++) {
      var ang = (i / nCtrl) * Math.PI * 2;
      var rad = 165 + rnd() * 115 + Math.sin(ang * 3 + circuit.seed) * 28;
      ctrl.push({ x: Math.cos(ang) * rad * 1.25, y: Math.sin(ang) * rad });
    }
    if (reverse) ctrl.reverse();

    var N = 720, pts = [];
    for (var s = 0; s < N; s++) {
      var u = (s / N) * nCtrl, i0 = Math.floor(u) % nCtrl, t = u - Math.floor(u);
      var p0 = ctrl[(i0 + nCtrl - 1) % nCtrl], p1 = ctrl[i0], p2 = ctrl[(i0 + 1) % nCtrl], p3 = ctrl[(i0 + 2) % nCtrl];
      pts.push({ x: cr(p0.x, p1.x, p2.x, p3.x, t), y: cr(p0.y, p1.y, p2.y, p3.y, t) });
    }
    // Arc lengths, tangents, normals, curvature.
    var cum = [0];
    for (var a = 1; a <= N; a++) {
      var pa = pts[a - 1], pb = pts[a % N];
      cum.push(cum[a - 1] + Math.hypot(pb.x - pa.x, pb.y - pa.y));
    }
    var length = cum[N];
    for (var b = 0; b < N; b++) {
      var prev = pts[(b + N - 4) % N], next = pts[(b + 4) % N], p = pts[b];
      var dx = next.x - prev.x, dy = next.y - prev.y, m = Math.hypot(dx, dy) || 1;
      p.tx = dx / m; p.ty = dy / m; p.nx = -p.ty; p.ny = p.tx; p.s = cum[b];
      var q = pts[(b + 8) % N], r = pts[(b + N - 8) % N];
      var a1 = Math.atan2(p.y - r.y, p.x - r.x), a2 = Math.atan2(q.y - p.y, q.x - p.x);
      var da = a2 - a1; while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2;
      p.curv = da; // signed heading change over ~16 samples
    }

    // Named corners: strongest curvature peaks, spaced apart; at least 6 per circuit (>=144 total).
    var order = pts.map(function (p, idx) { return idx; })
      .sort(function (x, y) { return Math.abs(pts[y].curv) - Math.abs(pts[x].curv); });
    var picked = [];
    for (var o = 0; o < order.length && picked.length < 9; o++) {
      var idx = order[o];
      if (picked.every(function (j) { var d = Math.abs(j - idx); return Math.min(d, N - d) > 46; })) picked.push(idx);
    }
    picked.sort(function (x, y) { return x - y; });
    var nameRnd = DB.rng(circuit.seed * 31 + 7);
    var corners = picked.map(function (idx, k) {
      var exitIdx = (idx + 26) % N; // bank board stands at the corner exit
      return {
        name: CORNER_A[Math.floor(nameRnd() * CORNER_A.length)] + ' ' + CORNER_B[Math.floor(nameRnd() * CORNER_B.length)],
        apexS: pts[idx].s, boardS: pts[exitIdx].s, dir: pts[idx].curv >= 0 ? 1 : -1,
        sharp: Math.min(1, Math.abs(pts[idx].curv) * 2.4), num: k + 1
      };
    });

    // Shortcut: a narrow ramp cut on the outside of the sharpest corner (chevron-marked, risky).
    var sharpest = corners.slice().sort(function (x, y) { return y.sharp - x.sharp; })[0];
    var shortcut = {
      fromS: wrapS(sharpest.apexS - 55, length), toS: wrapS(sharpest.boardS + 30, length),
      side: sharpest.dir, gain: 1.38
    };

    // Item box rows: 8 rows per lap, 3 boxes across the road.
    var rows = [];
    for (var r2 = 0; r2 < 8; r2++) rows.push(((r2 + 0.55) / 8) * length);

    // Scenery anchors: trees / banners / grandstand flags beside the ribbon.
    var deco = [], drnd = DB.rng(circuit.seed * 101 + 3);
    for (var d = 0; d < 150; d++) {
      deco.push({ s: drnd() * length, side: drnd() < 0.5 ? -1 : 1, off: 13 + drnd() * 30,
        kind: drnd() < 0.72 ? 'tree' : (drnd() < 0.5 ? 'banner' : 'flag'), h: 5 + drnd() * 6, hue: drnd() });
    }

    var track = {
      circuit: circuit, reverse: !!reverse, pts: pts, cum: cum, length: length, width: 15,
      corners: corners, boards: corners.map(function (c) { return c.boardS; }).sort(function (x, y) { return x - y; }),
      shortcut: shortcut, itemRows: rows, deco: deco,
      weather: DB.WEATHERS[circuit.weather], surface: DB.SURFACES[circuit.surface]
    };
    track.at = function (s) { return sampleAt(track, s); };
    return track;
  };

  function cr(p0, p1, p2, p3, t) {
    var t2 = t * t, t3 = t2 * t;
    return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
  }
  function wrapS(s, L) { s = s % L; return s < 0 ? s + L : s; }
  DB.wrapS = wrapS;
  // Signed shortest distance from a to b along the lap (positive = b ahead of a).
  DB.sDist = function (a, b, L) { var d = wrapS(b - a, L); return d > L / 2 ? d - L : d; };

  function sampleAt(track, s) {
    var L = track.length, w = wrapS(s, L), cum = track.cum, pts = track.pts, N = pts.length;
    var lo = 0, hi = N;
    while (lo < hi) { var mid = (lo + hi) >> 1; if (cum[mid + 1] < w) lo = mid + 1; else hi = mid; }
    var i = lo % N, seg = cum[i + 1] - cum[i] || 1, t = DB.clamp((w - cum[i]) / seg, 0, 1);
    var a = pts[i], b = pts[(i + 1) % N];
    var tx = DB.lerp(a.tx, b.tx, t), ty = DB.lerp(a.ty, b.ty, t), m = Math.hypot(tx, ty) || 1;
    return {
      x: DB.lerp(a.x, b.x, t), y: DB.lerp(a.y, b.y, t), tx: tx / m, ty: ty / m,
      nx: -ty / m, ny: tx / m, curv: DB.lerp(a.curv, b.curv, t), idx: i, s: w
    };
  }

  // Honest scale audit: build every layout's corner list and count.
  DB.auditScale = function () {
    var corners = 0, layouts = 0;
    DB.CIRCUITS.forEach(function (c) {
      [false, true].forEach(function (rev) {
        var t = DB.buildTrack(c, rev); layouts++; corners += t.corners.length;
      });
    });
    return {
      circuits: DB.CIRCUITS.length, layouts: layouts, namedCorners: corners,
      karts: DB.KARTS.length, drivers: DB.DRIVERS.length, weathers: DB.WEATHERS.length,
      surfaces: DB.SURFACES.length, cups: DB.CUPS.length,
      cupRaces: DB.CUPS.reduce(function (n, c) { return n + c.races.length; }, 0),
      medals: DB.MEDALS.length
    };
  };
})();
