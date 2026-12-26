/* GeminiGlass Interactive Snowman Toy (High-DPI Illustrated Canvas 2D)
 * - Full-viewport overlay canvas: drag snowballs & snowmen freely on/off screen
 * - Zero hint text, zero tooltips, zero target ring clutter
 * - Real 1D scoopable snow heightfield refilled by falling snowflakes
 * - Max 1 loose snowball at a time: balls stay pinned above the composer ridge (up or left/right exits only)
 * - Roll a 2nd ball and release anywhere over the composer to glide straight onto the body into a snowman
 * - Click snowman -> stationary smooth RGB outfit cross-fade & gentle blink; hover to wave
 * - Drop above composer -> inelastic zero-bounce crater + flanking berms; toss off-edge -> slow snow crumble
 * - Persists snowbank, loose snowball & snowmen in localStorage
 */
(function () {
  'use strict';
  if (typeof window.__GG_SNOW_CLEANUP__ === 'function') {
    try { window.__GG_SNOW_CLEANUP__(); } catch (_) {}
  }

  var STORE_KEY = 'gg_snowman_state_v1';
  var CELL_PX = 4;
  var MAX_SNOW_H = 19;
  var START_SNOW_MIN = 10.5;
  var START_SNOW_MAX = 14.5;
  var START_BALL_R = 5.4;
  var BODY_MIN_R = 11.5;
  var BODY_MAX_R = 23.0;
  var HEAD_MIN_R = 6.5;
  var STAND_RATIO = 0.56; // consistent height ratio so crater sinkIn has 0.00px jump/bounce!

  // Curated winter pastel knit palettes: [main, lightRib, darkShade, outline, flower]
  var PALETTE = [
    { main: '#7b5490', rib: '#a985bd', dark: '#5e3c72', out: '#382246', flower: '#f4bacb' },
    { main: '#a84762', rib: '#d67e96', dark: '#803148', out: '#4a1b2a', flower: '#ffe4a8' },
    { main: '#527ca6', rib: '#8ab1d8', dark: '#3c5d80', out: '#22364d', flower: '#ffe7ee' },
    { main: '#c87790', rib: '#eab2c3', dark: '#9e566d', out: '#5e303f', flower: '#fff4d4' },
    { main: '#c4933b', rib: '#e8c274', dark: '#9a7026', out: '#5c4113', flower: '#f9ccd9' },
    { main: '#4f8572', rib: '#82b9a5', dark: '#3a6656', out: '#1f3b31', flower: '#ffd8d0' },
    { main: '#ba634d', rib: '#e19883', dark: '#8f4736', out: '#54271d', flower: '#fff0c4' },
    { main: '#5b6488', rib: '#8e97ba', dark: '#424a69', out: '#252a3f', flower: '#f8c8d8' },
    { main: '#8a6653', rib: '#be9b87', dark: '#664839', out: '#3c2920', flower: '#ffdbe5' },
    { main: '#8f4d7a', rib: '#c384af', dark: '#6b365a', out: '#3f1e35', flower: '#cbf2e6' }
  ];

  function pickPalette(avoidIdx) {
    var idx = Math.floor(Math.random() * PALETTE.length);
    if (PALETTE.length > 1 && idx === avoidIdx) {
      idx = (idx + 1 + Math.floor(Math.random() * (PALETTE.length - 1))) % PALETTE.length;
    }
    return idx;
  }

  function rollOutfit(prev) {
    var hatIdx = pickPalette(prev ? prev.hatIdx : -1);
    var scarfIdx = Math.random() < 0.55 ? hatIdx : pickPalette(hatIdx);
    return { hatIdx: hatIdx, scarfIdx: scarfIdx };
  }

  function hexToRgb(h) {
    var s = String(h || '#888888').replace('#', '');
    return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)];
  }
  function mixHex(a, b, t) {
    var c1 = hexToRgb(a), c2 = hexToRgb(b);
    var r = Math.round(c1[0] + (c2[0] - c1[0]) * t);
    var g = Math.round(c1[1] + (c2[1] - c1[1]) * t);
    var bl = Math.round(c1[2] + (c2[2] - c1[2]) * t);
    return 'rgb(' + r + ',' + g + ',' + bl + ')';
  }
  function mixPalette(pA, pB, t) {
    if (!pA || t >= 1) return pB;
    if (t <= 0) return pA;
    return {
      main: mixHex(pA.main, pB.main, t),
      rib: mixHex(pA.rib, pB.rib, t),
      dark: mixHex(pA.dark, pB.dark, t),
      out: mixHex(pA.out, pB.out, t),
      flower: mixHex(pA.flower, pB.flower, t)
    };
  }
  function easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  // Unified snowbank index mapping (matches drawSnowbank insetX=11 exactly!)
  function snowIdxFloat(lx) {
    if (!compRect || !state.snow.length) return 0;
    var insetX = 11;
    var innerW = Math.max(20, compRect.width - insetX * 2);
    var u = Math.max(0, Math.min(1, (lx - insetX) / innerW));
    return u * (state.snow.length - 1);
  }

  // TRUE mass-conserving snow crater displacement: carves footprint & piles displaced snow sideways!
  function displaceSnow(lx, radiusPx, carveDepth) {
    var s = state.snow, n = s.length;
    if (n < 6 || !compRect || carveDepth <= 0.05) return;
    var insetX = 11;
    var innerW = Math.max(20, compRect.width - insetX * 2);
    var cellW = innerW / Math.max(1, n - 1);
    var cx = snowIdxFloat(lx) * cellW + insetX;
    var carved = 0;
    var rIn = radiusPx * 0.92;
    var i0 = Math.max(0, Math.floor((cx - insetX - rIn) / cellW));
    var i1 = Math.min(n - 1, Math.ceil((cx - insetX + rIn) / cellW));
    for (var i = i0; i <= i1; i++) {
      var x = insetX + i * cellW;
      var d = Math.abs(x - cx) / Math.max(1, rIn);
      if (d >= 1) continue;
      var w = Math.cos(d * Math.PI * 0.5);
      var take = Math.min(s[i] * 0.90, carveDepth * w * w);
      if (take > 0.01) {
        s[i] -= take;
        carved += take;
      }
    }
    if (carved <= 0.05) return;
    // Pile displaced snow sideways into two unmistakable flanking berms (mass conserved!)
    var bermWeights = [], wSum = 0;
    var b0 = Math.max(0, Math.floor((cx - insetX - radiusPx * 2.35) / cellW));
    var b1 = Math.min(n - 1, Math.ceil((cx - insetX + radiusPx * 2.35) / cellW));
    for (var j = b0; j <= b1; j++) {
      var bx = insetX + j * cellW;
      var dist = Math.abs(bx - cx) / Math.max(1, radiusPx);
      if (dist > 0.85 && dist < 2.35) {
        var u = (dist - 0.85) / 1.50;
        var bw = Math.sin(u * Math.PI);
        if (bw > 0) { bermWeights.push({ idx: j, w: bw * bw }); wSum += bw * bw; }
      }
    }
    if (wSum > 0) {
      var gainUnit = (carved * 0.94) / wSum;
      for (var k = 0; k < bermWeights.length; k++) {
        var bw2 = bermWeights[k];
        var bu = bw2.idx / Math.max(1, n - 1);
        var cap = (MAX_SNOW_H + 5) * Math.pow(Math.min(1, Math.min(bu, 1 - bu) / 0.035), 0.55);
        s[bw2.idx] = Math.min(cap, s[bw2.idx] + gainUnit * bw2.w);
      }
    }
  }

  // Two realistic low angled snow plumes spraying outward left & right on landing impact
  function spawnSidewaysSnowPlume(cx, surfaceY, bodyR, imp) {
    var count = Math.round(7 + 8 * imp);
    for (var i = 0; i < count; i++) {
      var side = i % 2 === 0 ? -1 : 1;
      var spd = (32 + Math.random() * 58) * (0.55 + 0.7 * imp);
      var ang = (14 + Math.random() * 34) * (Math.PI / 180);
      particles.push({
        x: cx + side * bodyR * (0.55 + Math.random() * 0.40),
        y: surfaceY - 1 - Math.random() * 3,
        vx: side * Math.cos(ang) * spd,
        vy: -Math.sin(ang) * spd - 6,
        r: 1.4 + Math.random() * 2.2,
        a: 0.86,
        life: 0,
        maxLife: 0.42 + Math.random() * 0.36,
        kind: 'snow',
        color: null
      });
    }
    // 2-4 tiny packed clumps arcing & tumbling slightly sideways
    for (var c = 0; c < Math.round(2 + 2 * imp); c++) {
      var cs = c % 2 === 0 ? -1 : 1;
      particles.push({
        x: cx + cs * bodyR * 0.72, y: surfaceY - 2,
        vx: cs * (28 + Math.random() * 32) * (0.6 + 0.5 * imp),
        vy: -(24 + Math.random() * 24) * (0.6 + 0.5 * imp),
        r: 2.2 + Math.random() * 1.4, a: 0.92,
        life: 0, maxLife: 0.38 + Math.random() * 0.22, kind: 'snow', color: null
      });
    }
  }

  // Calm, natural packed-snow collapse on hard floor (rounded clumps, real inertia, slow linger!)
  function shatterSnowChunks(cx, cy, count, radiusScale, baseVx) {
    // 3-4 medium heavy packed clumps near center + smaller crumbling snow pebbles around
    for (var i = 0; i < count; i++) {
      var isBig = i < Math.max(2, Math.round(count * 0.24));
      var spread = (Math.random() - 0.5) * 2.0;
      var spd = isBig ? (10 + Math.random() * 26) : (18 + Math.random() * 44);
      var r = (isBig ? (4.6 + Math.random() * 2.6) : (1.7 + Math.random() * 2.3)) * radiusScale;
      debris.push({
        kind: 'chunk',
        x: cx + (Math.random() - 0.5) * 16 * radiusScale,
        y: cy - Math.random() * (isBig ? 14 : 20) * radiusScale,
        vx: baseVx * 0.42 + spread * spd * 0.85,
        vy: isBig ? -(5 + Math.random() * 18) : -(12 + Math.random() * 30),
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 2.6,
        r: r,
        seed: Math.random() * 50,
        age: 0, life: 3.1 + Math.random() * 1.1, bounced: false
      });
    }
    // Soft low curling snow-dust mist hugging the floor (lingers gently!)
    for (var j = 0; j < Math.round(count * 1.45); j++) {
      var side = j % 2 === 0 ? -1 : 1;
      particles.push({
        x: cx + (Math.random() - 0.5) * 22 * radiusScale,
        y: cy - Math.random() * 10,
        vx: baseVx * 0.22 + side * (10 + Math.random() * 34),
        vy: -(4 + Math.random() * 14),
        r: 2.0 + Math.random() * 3.4,
        a: 0.52, life: 0, maxLife: 1.55 + Math.random() * 1.05,
        kind: 'mist', color: null
      });
    }
  }

  function shatterBall(f, floorY) {
    shatterSnowChunks(f.x, floorY - f.r * 0.45, 9 + Math.round(f.r * 0.25), Math.max(0.7, f.r / 15), f.vx);
  }

  function shatterSnowman(f, floorY) {
    var s = f.bodyR / 20;
    var hatPal = PALETTE[f.hatIdx % PALETTE.length];
    var scarfPal = PALETTE[f.scarfIdx % PALETTE.length];
    var baseY = floorY - f.bodyR * 0.5;
    shatterSnowChunks(f.x, baseY, 17, Math.max(0.78, s), f.vx);
    // 2 wooden twig arms break gently outward
    for (var ai = -1; ai <= 1; ai += 2) {
      debris.push({
        kind: 'twig', x: f.x + ai * f.bodyR * 0.72, y: baseY - f.bodyR * 0.55,
        vx: f.vx * 0.45 + ai * (28 + Math.random() * 26),
        vy: -(22 + Math.random() * 24),
        rot: ai * 0.45, vrot: ai * (2.2 + Math.random() * 1.8),
        r: f.bodyR * 0.78, side: ai, s: s,
        age: 0, life: 3.6 + Math.random() * 0.7, bounced: false
      });
    }
    // 2 small wooden buttons drop & roll lightly
    for (var bi = 0; bi < 2; bi++) {
      debris.push({
        kind: 'button', x: f.x + (Math.random() - 0.5) * 6, y: baseY - bi * 8,
        vx: f.vx * 0.42 + (bi === 0 ? -1 : 1) * (16 + Math.random() * 22),
        vy: -(24 + Math.random() * 20),
        rot: 0, vrot: (Math.random() - 0.5) * 4.2,
        r: Math.max(1.7, f.bodyR * 0.125), s: s,
        age: 0, life: 3.8 + Math.random() * 0.7, bounced: false
      });
    }
    // Orange carrot nose tumbles calmly off
    debris.push({
      kind: 'carrot', x: f.x, y: baseY - f.bodyR * 1.15,
      vx: f.vx * 0.40 - (14 + Math.random() * 22),
      vy: -(22 + Math.random() * 18),
      rot: -0.3, vrot: -(2.0 + Math.random() * 1.5),
      r: f.headR * 0.42, s: s,
      age: 0, life: 3.8 + Math.random() * 0.6, bounced: false
    });
    // Light knitted beanie flutters slowly down from real head height
    debris.push({
      kind: 'hat', x: f.x, y: baseY - f.bodyR * 1.65,
      vx: f.vx * 0.24 + (Math.random() - 0.5) * 18,
      vy: -(14 + Math.random() * 12),
      rot: -0.10, vrot: (Math.random() - 0.5) * 1.0,
      r: f.headR, pal: hatPal, s: s,
      age: 0, life: 4.3 + Math.random() * 0.5, bounced: false
    });
    // Light knitted scarf drifts gently down onto the snow heap
    debris.push({
      kind: 'scarf', x: f.x + 4, y: baseY - f.bodyR * 1.0,
      vx: f.vx * 0.22 + (10 + Math.random() * 16),
      vy: -(10 + Math.random() * 10),
      rot: 0.12, vrot: (Math.random() - 0.5) * 1.2,
      r: f.headR, pal: scarfPal, s: s,
      age: 0, life: 4.3 + Math.random() * 0.5, bounced: false
    });
    if (debris.length > 90) debris.splice(0, debris.length - 90);
  }

  function drawDebrisPiece(d, floorY, t) {
    var lifeLeft = d.life - d.age;
    var a = lifeLeft < 1.25 ? Math.max(0, lifeLeft / 1.25) : 1;
    if (a <= 0.01) return;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(d.x, d.y);
    ctx.rotate(d.rot);
    if (d.kind === 'chunk') {
      // Soft rounded irregular packed-snow clump (NO sharp glass pentagon shards!)
      var r = d.r;
      tracePackedContour(0, 0, r * 1.06, r * 0.86, 0, d.seed || 1.1, 0.14);
      var cg = ctx.createLinearGradient(-r * 0.6, -r * 0.7, r * 0.6, r * 0.7);
      cg.addColorStop(0, '#fbfdff');
      cg.addColorStop(0.65, '#e8f1fb');
      cg.addColorStop(1, '#c3d6ec');
      ctx.fillStyle = cg;
      ctx.fill();
      ctx.strokeStyle = 'rgba(130, 158, 194, 0.22)';
      ctx.lineWidth = 0.55;
      ctx.stroke();
    } else if (d.kind === 'twig') {
      var L = d.r, s = d.s;
      drawTaperedBranch(-L * 0.45, 0, L * 0.35, 0, 1.9 * s, 1.0 * s, '#7a4b29', '#3e2110', 'rgba(182,126,78,0.45)');
      drawTaperedBranch(L * 0.3, 0, L * 0.58, d.side * (-L * 0.28), 0.9 * s, 0.3 * s, '#7a4b29', '#3e2110', null);
      drawTaperedBranch(L * 0.3, 0, L * 0.62, d.side * (L * 0.14), 0.85 * s, 0.28 * s, '#7a4b29', '#3e2110', null);
    } else if (d.kind === 'button') {
      ctx.fillStyle = '#5c2e16';
      ctx.strokeStyle = '#2c1308';
      ctx.lineWidth = 0.6;
      ctx.beginPath(); ctx.arc(0, 0, d.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#e1c2a2';
      ctx.fillRect(-d.r * 0.3, -0.4, d.r * 0.6, 0.8);
    } else if (d.kind === 'carrot') {
      var cr = d.r;
      ctx.fillStyle = '#eb8026';
      ctx.strokeStyle = '#8b410e';
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.moveTo(cr * 0.5, -cr * 0.38);
      ctx.lineTo(-cr * 0.85, 0.08 * cr);
      ctx.lineTo(cr * 0.5, cr * 0.34);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
    } else if (d.kind === 'hat') {
      var hr = d.r * 0.92, p = d.pal;
      ctx.fillStyle = p.main; ctx.strokeStyle = p.out; ctx.lineWidth = 0.85;
      ctx.beginPath(); ctx.arc(0, hr * 0.15, hr, Math.PI, 0, false); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = p.rib;
      ctx.beginPath(); ctx.ellipse(0, hr * 0.15, hr * 1.08, hr * 0.28, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, -hr * 0.92, Math.max(2.2, hr * 0.3), 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else if (d.kind === 'scarf') {
      var sr = d.r * 0.85, sp = d.pal, sw = Math.sin(t * 7 + d.age) * 2.5;
      ctx.fillStyle = sp.main; ctx.strokeStyle = sp.out; ctx.lineWidth = 0.75;
      ctx.beginPath();
      ctx.moveTo(-sr * 0.9, -sr * 0.2);
      ctx.quadraticCurveTo(0, -sr * 0.45 + sw, sr * 0.95, -sr * 0.12);
      ctx.lineTo(sr * 0.85, sr * 0.28);
      ctx.quadraticCurveTo(0, sr * 0.05 + sw, -sr * 0.88, sr * 0.22);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }

  var state = {
    snow: [],
    bodies: [],   // { id, nx, r }
    snowmen: [],  // { id, nx, bodyR, headR, hatIdx, scarfIdx, prevHatIdx, prevScarfIdx, fadeT, blinkAt, blinkEnd, wave, phase }
    nextId: 1
  };

  var falling = [];    // { kind, phase:'fall'|'landFall', x, y, vx, vy, rot, vrot, r, bodyR, headR, hatIdx, scarfIdx, age }
  var debris = [];     // { kind:'chunk'|'twig'|'button'|'carrot'|'hat'|'scarf', x, y, vx, vy, rot, vrot, r, w, pal, age, life, side, bounced }
  var particles = [];  // { x, y, vx, vy, r, a, life, maxLife, kind, color }
  var drag = null;
  var hoverSmId = null;

  var compEl = null, canvas = null, ctx = null, hitLayer = null, snowStrip = null, itemHits = null;
  var viewW = window.innerWidth || 1280, viewH = window.innerHeight || 720;
  var compRect = null;
  var ro = null, mountTimer = null, rafId = 0, lastTs = 0, lastDraw = 0, lastFeedAt = 0, lastBoundsAt = 0, dead = false;
  var saveTimer = null;

  function loadState() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (!raw) return;
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return;
      if (Array.isArray(parsed.snow) && parsed.snow.length >= 20) {
        state.snow = parsed.snow.map(function (v) { return Math.max(0, Math.min(MAX_SNOW_H, Number(v) || 0)); });
      }
      if (Array.isArray(parsed.bodies)) {
        var validBodies = parsed.bodies.filter(function (b) {
          return (Number(b && b.r) || 0) >= HEAD_MIN_R;
        });
        if (validBodies.length > 1) {
          validBodies.sort(function (a, b) { return (Number(b.r) || 0) - (Number(a.r) || 0); });
        }
        state.bodies = validBodies.slice(0, 1).map(function (b) {
          return { id: b.id || state.nextId++, nx: Math.max(0.04, Math.min(0.96, Number(b.nx) || 0.5)), r: Math.max(HEAD_MIN_R, Math.min(BODY_MAX_R, Number(b.r) || 12)) };
        });
      }
      if (Array.isArray(parsed.snowmen)) {
        state.snowmen = parsed.snowmen.slice(0, 16).map(function (s) {
          return {
            id: s.id || state.nextId++,
            nx: Math.max(0.04, Math.min(0.96, Number(s.nx) || 0.5)),
            bodyR: Math.max(BODY_MIN_R, Math.min(BODY_MAX_R, Number(s.bodyR) || 18)),
            headR: Math.max(HEAD_MIN_R, Math.min(17.5, Number(s.headR) || 12.5)),
            hatIdx: Number(s.hatIdx) || 0,
            scarfIdx: Number(s.scarfIdx) || 0,
            blinkAt: performance.now() + 2000 + Math.random() * 4000,
            blinkEnd: 0,
            wave: 0,
            phase: Math.random() * 6.28
          };
        });
      }
      if (Number.isFinite(parsed.nextId)) state.nextId = parsed.nextId;
    } catch (_) {}
  }

  function scheduleSave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      try {
        localStorage.setItem(STORE_KEY, JSON.stringify({
          snow: state.snow.map(function (v) { return Math.round(v * 100) / 100; }),
          bodies: state.bodies,
          snowmen: state.snowmen.map(function (s) {
            return { id: s.id, nx: s.nx, bodyR: s.bodyR, headR: s.headR, hatIdx: s.hatIdx, scarfIdx: s.scarfIdx };
          }),
          nextId: state.nextId
        }));
      } catch (_) {}
    }, 300);
  }

  function initSnowArray(n) {
    var arr = new Array(n);
    for (var i = 0; i < n; i++) {
      var u = i / Math.max(1, n - 1);
      var edge = Math.min(1, Math.min(u, 1 - u) / 0.04);
      var ridge = 0.55 + 0.24 * Math.sin(i * 0.22) + 0.14 * Math.cos(i * 0.51) + 0.07 * Math.sin(i * 0.93);
      arr[i] = (START_SNOW_MIN + (START_SNOW_MAX - START_SNOW_MIN) * ridge) * Math.pow(edge, 0.55);
    }
    return arr;
  }

  function ensureSnowLength(w) {
    var n = Math.max(24, Math.ceil(w / CELL_PX));
    if (state.snow.length === 0) {
      state.snow = initSnowArray(n);
    } else if (state.snow.length !== n) {
      var old = state.snow, next = new Array(n);
      for (var i = 0; i < n; i++) {
        var pos = (i / Math.max(1, n - 1)) * (old.length - 1);
        var a = Math.floor(pos), b = Math.min(old.length - 1, a + 1), f = pos - a;
        next[i] = old[a] * (1 - f) + old[b] * f;
      }
      state.snow = next;
    }
  }

  function snowHeightAtLocal(lx) {
    if (!state.snow.length || !compRect) return 0;
    var insetX = 11;
    var innerW = Math.max(20, compRect.width - insetX * 2);
    var u = Math.max(0, Math.min(1, (lx - insetX) / innerW));
    var pos = u * (state.snow.length - 1);
    var a = Math.floor(pos), b = Math.min(state.snow.length - 1, a + 1), frac = pos - a;
    var h = state.snow[a] * (1 - frac) + state.snow[b] * frac;
    var edge = Math.pow(Math.min(1, Math.min(u, 1 - u) / 0.032), 0.65);
    return h * edge;
  }

  function smoothSnowHeightAtLocal(lx, r) {
    if (!state.snow.length || !compRect) return 0;
    var span = Math.max(6, Math.min(18, (r || 10) * 0.7));
    return snowHeightAtLocal(lx - span) * 0.12
      + snowHeightAtLocal(lx - span * 0.5) * 0.22
      + snowHeightAtLocal(lx) * 0.32
      + snowHeightAtLocal(lx + span * 0.5) * 0.22
      + snowHeightAtLocal(lx + span) * 0.12;
  }

  function diffuseSnow() {
    var s = state.snow, n = s.length;
    if (n < 3) return;
    // Preserve broad sculpted craters & berms while smoothing jagged 4px spikes!
    for (var i = 1; i < n - 1; i++) {
      var avg = (s[i - 1] + s[i + 1]) * 0.5;
      var diff = avg - s[i];
      if (Math.abs(diff) > 3.2) s[i] += diff * 0.06;
    }
  }

  function scoopSnow(lx, widthPx, maxAmount) {
    var n = state.snow.length;
    if (!n || !compRect) return 0;
    var insetX = 11;
    var innerW = Math.max(20, compRect.width - insetX * 2);
    var cellW = innerW / Math.max(1, n - 1);
    var relX = lx - insetX;
    var i0 = Math.max(0, Math.floor((relX - widthPx) / cellW));
    var i1 = Math.min(n - 1, Math.ceil((relX + widthPx) / cellW));
    var gained = 0;
    for (var i = i0; i <= i1; i++) {
      var dist = Math.abs(i * cellW - relX) / Math.max(1, widthPx);
      if (dist > 1) continue;
      var c = Math.cos(dist * Math.PI * 0.5);
      var factor = c * c; // smooth bell curve (no sharp notch walls!)
      var take = Math.min(state.snow[i], maxAmount * factor);
      if (take > 0.001) {
        state.snow[i] -= take;
        gained += take;
      }
    }
    return gained;
  }

  window.__GG_ADD_SNOW__ = function (normX, amount) {
    if (!state.snow.length || dead) return;
    lastFeedAt = performance.now();
    var n = state.snow.length;
    var idx = Math.max(0, Math.min(n - 1, Math.floor(normX * n)));
    var amt = Math.max(0, amount || 0.45);
    var weights = [
      { off: -2, w: 0.18 }, { off: -1, w: 0.48 }, { off: 0, w: 1.0 },
      { off: 1, w: 0.48 }, { off: 2, w: 0.18 }
    ];
    for (var k = 0; k < weights.length; k++) {
      var j = idx + weights[k].off;
      if (j < 0 || j >= n) continue;
      var u = j / Math.max(1, n - 1);
      var edgeCap = MAX_SNOW_H * Math.pow(Math.min(1, Math.min(u, 1 - u) / 0.045), 0.55);
      state.snow[j] = Math.min(edgeCap, state.snow[j] + amt * weights[k].w);
    }
  };

  function spawnPuffs(x, y, count, speed) {
    for (var i = 0; i < count; i++) {
      var ang = Math.random() * Math.PI * 2;
      var spd = (0.35 + Math.random() * 0.85) * speed;
      particles.push({
        x: x + (Math.random() - 0.5) * 8,
        y: y + (Math.random() - 0.5) * 6,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 38,
        r: 1.5 + Math.random() * 2.2,
        a: 0.94,
        life: 0,
        maxLife: 0.42 + Math.random() * 0.48,
        kind: 'snow'
      });
    }
    if (particles.length > 180) particles.splice(0, particles.length - 180);
  }

  function isDarkMode() {
    var sc = document.documentElement.getAttribute('data-gg-scene') || 'winter-dark';
    return sc.indexOf('dark') !== -1;
  }

  // ---- Organic Hand-Packed Snowball Shader (NOT a sterile geometric ping-pong ball!) ----
  function tracePackedContour(cx, cy, rx, ry, rot, seed, bumpAmp) {
    var segs = 14;
    var pts = [];
    for (var i = 0; i < segs; i++) {
      var a = (i / segs) * Math.PI * 2;
      var wobble = 1.0
        + bumpAmp * Math.sin(a * 3 + seed * 1.7)
        + bumpAmp * 0.65 * Math.cos(a * 5 - seed * 2.3)
        + bumpAmp * 0.35 * Math.sin(a * 7 + seed * 0.9);
      var lx = Math.cos(a) * rx * wobble;
      var ly = Math.sin(a) * ry * wobble;
      var cr = Math.cos(rot), sr = Math.sin(rot);
      pts.push({ x: cx + lx * cr - ly * sr, y: cy + lx * sr + ly * cr });
    }
    ctx.beginPath();
    var pLast = pts[segs - 1], p0 = pts[0];
    ctx.moveTo((pLast.x + p0.x) * 0.5, (pLast.y + p0.y) * 0.5);
    for (var k = 0; k < segs; k++) {
      var curr = pts[k], next = pts[(k + 1) % segs];
      ctx.quadraticCurveTo(curr.x, curr.y, (curr.x + next.x) * 0.5, (curr.y + next.y) * 0.5);
    }
    ctx.closePath();
  }

  function drawSnowSphere(cx, cy, rx, ry, alpha, opts) {
    opts = opts || {};
    var rot = opts.rot || 0;
    var seed = opts.seed === undefined ? 1.3 : opts.seed;
    var isChar = Boolean(opts.isChar);

    ctx.save();
    ctx.globalAlpha = alpha === undefined ? 1 : alpha;

    // Smooth non-rotating outer contour (no jagged wobble or tumbling egg while rolling!)
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#fcfdff';
    ctx.fill();

    // Clip interior for asymmetric sunlight, soft packed snow texture & rotating ice sparkles
    ctx.save();
    ctx.clip();

    // 1) Asymmetric sunlit shading (top-left bright pure snow; cool-blue core shadow lower-right ONLY!)
    var g = ctx.createLinearGradient(cx - rx * 0.78, cy - ry * 0.85, cx + rx * 0.82, cy + ry * 0.88);
    g.addColorStop(0, 'rgba(255, 255, 255, 0)');
    g.addColorStop(0.52, 'rgba(244, 249, 255, 0.14)');
    g.addColorStop(0.78, 'rgba(196, 217, 240, 0.58)');
    g.addColorStop(1, 'rgba(154, 184, 218, 0.86)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - rx * 1.25, cy - ry * 1.25, rx * 2.5, ry * 2.5);

    // Subtle cool bounce glow along bottom rim (reflected snowbank light!)
    var bGrad = ctx.createRadialGradient(cx, cy + ry * 0.92, rx * 0.08, cx, cy + ry * 0.82, rx * 0.85);
    bGrad.addColorStop(0, 'rgba(240, 247, 255, 0.55)');
    bGrad.addColorStop(1, 'rgba(240, 247, 255, 0)');
    ctx.fillStyle = bGrad;
    ctx.fillRect(cx - rx * 1.2, cy, rx * 2.4, ry * 1.2);

    // 2) Hand-packed texture rotated cleanly with the ball's roll angle!
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    var dCount = isChar ? 2 : 4;
    for (var di = 0; di < dCount; di++) {
      var da = seed * 2.1 + di * 1.65;
      var drDist = (0.28 + (di % 2) * 0.24) * rx;
      var dx = Math.cos(da) * drDist;
      var dy = Math.sin(da) * drDist * 0.85;
      var dRad = Math.max(1.6, rx * (isChar ? 0.18 : 0.24) * (0.8 + (di % 2) * 0.35));
      var dg = ctx.createRadialGradient(dx, dy, 0.3, dx, dy, dRad);
      dg.addColorStop(0, isChar ? 'rgba(176, 200, 228, 0.14)' : 'rgba(160, 188, 222, 0.16)');
      dg.addColorStop(1, 'rgba(160, 188, 222, 0)');
      ctx.fillStyle = dg;
      ctx.beginPath();
      ctx.ellipse(dx, dy, dRad, dRad * 0.68, da * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
    // Soft translucent packed-snow layer blotches (no curved arcs that can accidentally look like a face!)
    if (!isChar && rx >= 7) {
      for (var li = 0; li < 2; li++) {
        var la = seed * 1.4 + li * 2.8;
        var lx0 = Math.cos(la) * rx * 0.34, ly0 = Math.sin(la) * ry * 0.28;
        ctx.fillStyle = 'rgba(170, 198, 228, 0.10)';
        ctx.beginPath();
        ctx.ellipse(lx0, ly0, rx * 0.30, ry * 0.11, la + 0.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Tiny sparkling ice-crystal glints (rotates slightly with ball!)
    var gCount = isChar ? 4 : 7;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.90)';
    for (var gi = 0; gi < gCount; gi++) {
      var ga = seed * 3.1 + gi * 2.3999;
      var gr = (0.18 + ((gi * 0.29) % 0.62)) * rx;
      ctx.beginPath();
      ctx.arc(Math.cos(ga) * gr, Math.sin(ga) * gr * 0.9, Math.max(0.55, rx * 0.045), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Soft bright top-left key highlight patch
    ctx.fillStyle = 'rgba(255, 255, 255, 0.52)';
    ctx.beginPath();
    ctx.ellipse(cx - rx * 0.34, cy - ry * 0.36, rx * 0.32, ry * 0.20, -0.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Variable natural outline: faint on sunlit upper-left, deeper slate on shadowed lower-right!
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    var og = ctx.createLinearGradient(cx - rx, cy - ry, cx + rx, cy + ry);
    if (isChar) {
      og.addColorStop(0, 'rgba(66, 84, 114, 0.42)');
      og.addColorStop(1, 'rgba(42, 56, 82, 0.72)');
    } else {
      og.addColorStop(0, 'rgba(130, 156, 188, 0.26)');
      og.addColorStop(0.55, 'rgba(92, 118, 154, 0.42)');
      og.addColorStop(1, 'rgba(58, 78, 110, 0.62)');
    }
    ctx.strokeStyle = og;
    ctx.lineWidth = Math.max(0.75, rx * (isChar ? 0.050 : 0.048));
    ctx.stroke();
    ctx.restore();
  }

  function drawSnowbank() {
    if (!compRect || state.snow.length < 2) return;
    var s = state.snow, n = s.length;
    var insetX = 11;
    var innerW = Math.max(20, compRect.width - insetX * 2);
    var baseY = compRect.top + 2;
    ctx.save();
    function sampleDrawH(idx) {
      var a = s[Math.max(0, idx - 1)], b = s[idx], c = s[Math.min(n - 1, idx + 1)];
      return a * 0.22 + b * 0.56 + c * 0.22;
    }
    ctx.beginPath();
    ctx.moveTo(compRect.left + insetX, baseY + 1);
    for (var i = 0; i < n; i++) {
      var u = i / Math.max(1, n - 1);
      var px = compRect.left + insetX + u * innerW;
      var edge = Math.pow(Math.min(1, Math.min(u, 1 - u) / 0.032), 0.65);
      var py = compRect.top - sampleDrawH(i) * edge + 2;
      if (i === 0) ctx.lineTo(px, py);
      else {
        var pu = (i - 1) / Math.max(1, n - 1);
        var prevX = compRect.left + insetX + pu * innerW;
        var pEdge = Math.pow(Math.min(1, Math.min(pu, 1 - pu) / 0.032), 0.65);
        var prevY = compRect.top - sampleDrawH(i - 1) * pEdge + 2;
        ctx.quadraticCurveTo(prevX, prevY, (prevX + px) * 0.5, (prevY + py) * 0.5);
      }
    }
    ctx.lineTo(compRect.right - insetX, baseY + 1);
    ctx.closePath();

    var dark = isDarkMode();
    var g = ctx.createLinearGradient(0, compRect.top - MAX_SNOW_H, 0, baseY);
    g.addColorStop(0, '#f9fcff');
    g.addColorStop(0.62, dark ? '#dce8f8' : '#e2ecf8');
    g.addColorStop(1, dark ? '#bdd0e8' : '#bfd3ec');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = dark ? 'rgba(255,255,255,0.68)' : 'rgba(110,142,184,0.62)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }

  // Tapered organic bark polygon (NOT blunt rounded sticks!)
  function drawTaperedBranch(x0, y0, x1, y1, w0, w1, fill, stroke, hi) {
    var dx = x1 - x0, dy = y1 - y0;
    var len = Math.hypot(dx, dy) || 1;
    var nx = -dy / len, ny = dx / len;
    ctx.beginPath();
    ctx.moveTo(x0 + nx * w0, y0 + ny * w0);
    ctx.lineTo(x1 + nx * w1, y1 + ny * w1);
    ctx.quadraticCurveTo(x1 + (dx / len) * w1 * 0.9, y1 + (dy / len) * w1 * 0.9, x1 - nx * w1, y1 - ny * w1);
    ctx.lineTo(x0 - nx * w0, y0 - ny * w0);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 0.85;
    ctx.lineJoin = 'round';
    ctx.stroke();
    // Subtle sunlit upper bark highlight
    if (hi) {
      ctx.beginPath();
      ctx.moveTo(x0 - nx * w0 * 0.35, y0 - ny * w0 * 0.35);
      ctx.lineTo(x1 - nx * w1 * 0.35, y1 - ny * w1 * 0.35);
      ctx.strokeStyle = hi;
      ctx.lineWidth = Math.max(0.45, w1 * 0.65);
      ctx.lineCap = 'round';
      ctx.stroke();
    }
  }

  // Soft foreground snow cushion ONLY when planted on snowbank (scales gently with snow depth!)
  function drawNestleSnowLip(cx, groundY, bodyR, depthAlpha) {
    var a = depthAlpha === undefined ? 1 : depthAlpha;
    if (a <= 0.04) return;
    ctx.save();
    ctx.globalAlpha = a;
    var w = bodyR * 1.08;
    ctx.beginPath();
    ctx.moveTo(cx - w, groundY + 1.4);
    ctx.quadraticCurveTo(cx - w * 0.62, groundY - bodyR * 0.22, cx - w * 0.26, groundY - bodyR * 0.07);
    ctx.quadraticCurveTo(cx + w * 0.06, groundY - bodyR * 0.18, cx + w * 0.44, groundY - bodyR * 0.06);
    ctx.quadraticCurveTo(cx + w * 0.80, groundY - bodyR * 0.15, cx + w, groundY + 1.4);
    ctx.quadraticCurveTo(cx, groundY + 3.2, cx - w, groundY + 1.4);
    ctx.closePath();
    var lg = ctx.createLinearGradient(0, groundY - bodyR * 0.20, 0, groundY + 3);
    lg.addColorStop(0, '#f4f9ff');
    lg.addColorStop(1, 'rgba(216, 232, 248, 0.0)');
    ctx.fillStyle = lg;
    ctx.fill();
    ctx.restore();
  }

  function drawKnitSnowman(cx, groundY, bodyR, headR, hatIdx, scarfIdx, opts) {
    opts = opts || {};
    var hatBase = PALETTE[hatIdx % PALETTE.length];
    var scarfBase = PALETTE[scarfIdx % PALETTE.length];
    var blend = opts.colorBlend === undefined ? 1 : opts.colorBlend;
    var hat = (opts.prevHatIdx !== undefined && opts.prevHatIdx !== null && blend < 1)
      ? mixPalette(PALETTE[opts.prevHatIdx % PALETTE.length], hatBase, blend)
      : hatBase;
    var scarf = (opts.prevScarfIdx !== undefined && opts.prevScarfIdx !== null && blend < 1)
      ? mixPalette(PALETTE[opts.prevScarfIdx % PALETTE.length], scarfBase, blend)
      : scarfBase;
    var t = opts.time || 0;
    var sx = opts.scaleX || 1;
    var sy = opts.scaleY || 1;
    var wave = opts.wave || 0;
    var blinking = Boolean(opts.blinking);
    var happyEyes = Boolean(opts.happyEyes);
    var alpha = opts.alpha === undefined ? 1 : opts.alpha;
    var rot = opts.rot || 0;
    var dragSway = opts.dragSway || 0;
    var s = bodyR / 20;

    // Snowman body sits snugly slightly tucked into snowbank; head nicely perched!
    var bodyRx = bodyR * 1.04, bodyRy = bodyR * 0.96;
    var headRx = headR * 1.06, headRy = headR * 0.95;
    var bodyCy = groundY - bodyRy * 0.84;
    var headCy = bodyCy - bodyRy * 0.72 - headRy * 0.74;

    ctx.save();
    ctx.globalAlpha = alpha;
    // Transform around feet pivot (stays planted solidly in snow — zero jumping!)
    ctx.translate(cx, groundY);
    if (rot) ctx.rotate(rot);
    if (sx !== 1 || sy !== 1) ctx.scale(sx, sy);
    ctx.translate(-cx, -groundY);

    // ---- 1) Tapered organic twig arms emerging from behind torso sides ----
    var drawArm = function (side) {
      ctx.save();
      var ax = cx + side * bodyRx * 0.82;
      var ay = bodyCy - bodyRy * 0.22;
      ctx.translate(ax, ay);
      var baseAng = side === -1 ? -Math.PI + 0.46 : -0.46; // gentle upward V angle like reference!
      var wag = wave > 0 ? Math.sin(t * 15) * 0.24 * wave : Math.sin(t * 1.5 + (opts.phase || 0)) * 0.03;
      ctx.rotate(baseAng + side * wag);
      var L = bodyR * 0.92;
      var fill = '#7a4b29', out = '#3e2110', hi = 'rgba(182, 126, 78, 0.55)';
      // Main branch tapering toward wrist fork
      drawTaperedBranch(-2 * s, 0, L * 0.68, 0, 2.2 * s, 1.15 * s, fill, out, hi);
      // 3 fine organic forked twig fingers
      var fx = L * 0.64;
      drawTaperedBranch(fx, 0, fx + L * 0.34, side * (-L * 0.34), 1.05 * s, 0.32 * s, fill, out, hi);
      drawTaperedBranch(fx, 0, fx + L * 0.40, side * (-L * 0.03), 1.05 * s, 0.30 * s, fill, out, hi);
      drawTaperedBranch(fx - L * 0.06, 0, fx + L * 0.24, side * (L * 0.25), 0.92 * s, 0.28 * s, fill, out, hi);
      ctx.restore();
    };
    drawArm(-1);
    drawArm(1);

    // ---- 2) Big chubby belly snowball ----
    drawSnowSphere(cx, bodyCy, bodyRx, bodyRy, alpha, { isChar: true, seed: (opts.phase || 1) + 0.4 });

    // 2 small crafted wooden buttons with stitched holes (proportional to belly!)
    for (var bi = 0; bi < 2; bi++) {
      var by = bodyCy + (bi === 0 ? bodyRy * 0.18 : bodyRy * 0.56);
      var br = Math.max(1.7, bodyR * 0.125);
      ctx.save();
      // Soft contact shadow under button
      ctx.fillStyle = 'rgba(65, 86, 120, 0.18)';
      ctx.beginPath(); ctx.ellipse(cx + 0.4 * s, by + 0.7 * s, br, br * 0.92, 0, 0, Math.PI * 2); ctx.fill();
      // Outer walnut rim
      ctx.fillStyle = '#4e2613';
      ctx.strokeStyle = '#2d1408';
      ctx.lineWidth = Math.max(0.55, 0.7 * s);
      ctx.beginPath(); ctx.arc(cx, by, br, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      // Recessed concave wood center
      ctx.fillStyle = '#7c4427';
      ctx.beginPath(); ctx.arc(cx, by, br * 0.72, 0, Math.PI * 2); ctx.fill();
      // Tiny rim highlight arc
      ctx.strokeStyle = 'rgba(196, 134, 88, 0.55)';
      ctx.lineWidth = Math.max(0.45, 0.55 * s);
      ctx.beginPath(); ctx.arc(cx, by, br * 0.80, Math.PI * 1.05, Math.PI * 1.78); ctx.stroke();
      // 2 pinholes + cream cross-stitch thread
      var hdx = br * 0.25;
      ctx.fillStyle = '#240f06';
      ctx.beginPath();
      ctx.arc(cx - hdx, by, Math.max(0.35, br * 0.13), 0, Math.PI * 2);
      ctx.arc(cx + hdx, by, Math.max(0.35, br * 0.13), 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#e1c2a2';
      ctx.lineWidth = Math.max(0.45, 0.55 * s);
      ctx.beginPath();
      ctx.moveTo(cx - hdx, by); ctx.lineTo(cx + hdx, by);
      ctx.stroke();
      ctx.restore();
    }

    // ---- 3) Head (slightly wider cute oval snow head) ----
    drawSnowSphere(cx, headCy, headRx, headRy, alpha, { isChar: true, seed: (opts.phase || 1) + 2.7 });

    // ---- 4) 3D Draped Knitted Scarf (tails BEHIND curved U-collar!) ----
    var neckMidY = bodyCy - bodyRy * 0.72; // right on the snug neck pinch!
    var sway = Math.sin(t * 2.1 + (opts.phase || 0)) * (1.8 * s) + dragSway;

    var drawScarfTail = function (startX, tipX, lenMul, swayMul, isBack) {
      ctx.save();
      var wTop = headRx * 0.34, wBot = headRx * 0.44;
      var y0 = neckMidY + headRy * 0.10;
      var y1 = neckMidY + bodyRy * 0.86 * lenMul;
      var midX = cx + (startX + tipX) * 0.56 + sway * 0.48 * swayMul + bodyRx * 0.10;
      var midY = (y0 + y1) * 0.50;
      var endX = cx + tipX + sway * swayMul;

      ctx.beginPath();
      ctx.moveTo(cx + startX, y0);
      ctx.quadraticCurveTo(midX + wTop * 0.55, midY, endX + wBot * 0.52, y1);
      ctx.lineTo(endX - wBot * 0.48, y1 + 1.2 * s);
      ctx.quadraticCurveTo(midX - wTop * 0.52, midY + 1.2 * s, cx + startX - wTop, y0 + 1.5 * s);
      ctx.closePath();

      ctx.fillStyle = isBack ? scarf.dark : scarf.main;
      ctx.fill();
      ctx.strokeStyle = scarf.out;
      ctx.lineWidth = Math.max(0.7, 0.9 * s);
      ctx.lineJoin = 'round';
      ctx.stroke();

      // Subtle knit chevron V-rows following the flowing tail curve
      ctx.strokeStyle = isBack ? scarf.main : scarf.rib;
      ctx.lineWidth = Math.max(0.55, 0.75 * s);
      for (var r = 1; r <= 3; r++) {
        var u = r / 4;
        var kx = (1 - u) * (1 - u) * (cx + startX - wTop * 0.5) + 2 * (1 - u) * u * midX + u * u * endX;
        var ky = (1 - u) * (1 - u) * y0 + 2 * (1 - u) * u * midY + u * u * y1;
        ctx.beginPath();
        ctx.moveTo(kx - wTop * 0.36, ky - 0.8 * s);
        ctx.lineTo(kx, ky + 1.2 * s);
        ctx.lineTo(kx + wTop * 0.36, ky - 0.8 * s);
        ctx.stroke();
      }
      // Gravity-hanging crimped fringes
      ctx.strokeStyle = isBack ? scarf.main : scarf.rib;
      ctx.lineWidth = Math.max(0.55, 0.72 * s);
      ctx.lineCap = 'round';
      for (var f = 0; f < 4; f++) {
        var fu = (f + 0.5) / 4 - 0.5;
        var fx = endX + fu * wBot * 0.88;
        var fy = y1 + 0.5 * s;
        ctx.beginPath();
        ctx.moveTo(fx, fy);
        ctx.quadraticCurveTo(fx + sway * 0.14, fy + 2.2 * s, fx + sway * 0.25 + fu * 1.4, fy + 4.0 * s);
        ctx.stroke();
      }
      ctx.restore();
    };
    // Back tail right, front tail tucked slightly left-front curving along belly!
    drawScarfTail(headRx * 0.48, headRx * 1.18, 0.84, 1.15, true);
    drawScarfTail(headRx * 0.26, headRx * 0.76, 0.96, 0.92, false);

    // 3D curved U-shaped neck wrap hugging bottom sphere of head!
    ctx.save();
    var cW = headRx * 0.96;
    var cThick = Math.max(4.6, headRy * 0.42);
    ctx.beginPath();
    ctx.moveTo(cx - cW, neckMidY - cThick * 0.72);
    ctx.quadraticCurveTo(cx, neckMidY - cThick * 0.02, cx + cW, neckMidY - cThick * 0.72);
    ctx.quadraticCurveTo(cx + cW * 1.07, neckMidY + cThick * 0.15, cx + cW * 0.92, neckMidY + cThick * 0.44);
    ctx.quadraticCurveTo(cx, neckMidY + cThick * 1.08, cx - cW * 0.92, neckMidY + cThick * 0.44);
    ctx.quadraticCurveTo(cx - cW * 1.07, neckMidY + cThick * 0.15, cx - cW, neckMidY - cThick * 0.72);
    ctx.closePath();

    var sg = ctx.createLinearGradient(0, neckMidY - cThick * 0.6, 0, neckMidY + cThick * 0.95);
    sg.addColorStop(0, scarf.rib);
    sg.addColorStop(0.42, scarf.main);
    sg.addColorStop(1, scarf.dark);
    ctx.fillStyle = sg;
    ctx.fill();
    ctx.strokeStyle = scarf.out;
    ctx.lineWidth = Math.max(0.75, 0.95 * s);
    ctx.stroke();

    // Soft knit chevron ticks curving along U-collar
    ctx.strokeStyle = scarf.rib;
    ctx.globalAlpha = alpha * 0.72;
    ctx.lineWidth = Math.max(0.55, 0.7 * s);
    for (var ck = -3; ck <= 3; ck++) {
      var u = ck / 3.8;
      var kx = cx + u * cW * 0.84;
      var dip = (1 - u * u) * cThick * 0.40;
      ctx.beginPath();
      ctx.moveTo(kx - 1.1 * s, neckMidY - cThick * 0.25 + dip);
      ctx.lineTo(kx, neckMidY + cThick * 0.08 + dip);
      ctx.lineTo(kx + 1.1 * s, neckMidY - cThick * 0.25 + dip);
      ctx.stroke();
    }
    // Small folded knot loop tucked cleanly over tail root
    ctx.globalAlpha = alpha;
    ctx.fillStyle = scarf.main;
    ctx.strokeStyle = scarf.out;
    ctx.lineWidth = Math.max(0.65, 0.8 * s);
    ctx.beginPath();
    ctx.ellipse(cx + headRx * 0.34, neckMidY + cThick * 0.28, headRx * 0.25, cThick * 0.40, 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // ---- 5) Expressive Face (breathing room beneath curved beanie!) ----
    var eyeY = headCy - headRy * 0.02;
    var eyeDx = headRx * 0.34;
    var er = Math.max(1.3, headRy * 0.145);

    // Feathered soft peach-pink blush cheeks (no harsh sticker ovals!)
    for (var ch = -1; ch <= 1; ch += 2) {
      var chx = cx + ch * headRx * 0.54;
      var chy = eyeY + headRy * 0.24;
      var chg = ctx.createRadialGradient(chx, chy, 0.2, chx, chy, er * 1.45);
      chg.addColorStop(0, 'rgba(246, 146, 172, 0.62)');
      chg.addColorStop(1, 'rgba(246, 146, 172, 0)');
      ctx.fillStyle = chg;
      ctx.beginPath();
      ctx.ellipse(chx, chy, er * 1.45, er * 0.86, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Delicate arched eyebrows (high enough to clear eyes & below beanie cuff!)
    ctx.strokeStyle = '#2d2638';
    ctx.lineWidth = Math.max(0.65, 0.85 * s);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx - eyeDx, eyeY - er * 1.15, er * 1.10, Math.PI * 1.22, Math.PI * 1.72);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx + eyeDx, eyeY - er * 1.15, er * 1.10, Math.PI * 1.28, Math.PI * 1.78);
    ctx.stroke();

    // Eyes (big shiny ovals with offset catchlights; happy arc on click/blink!)
    if (blinking || happyEyes) {
      ctx.strokeStyle = '#181a24';
      ctx.lineWidth = Math.max(1.0, 1.3 * s);
      ctx.lineCap = 'round';
      for (var bi2 = -1; bi2 <= 1; bi2 += 2) {
        ctx.beginPath();
        ctx.arc(cx + bi2 * eyeDx, eyeY + er * 0.22, er * 0.82, Math.PI * 1.14, Math.PI * 1.86);
        ctx.stroke();
      }
    } else {
      for (var ei = -1; ei <= 1; ei += 2) {
        var ex = cx + ei * eyeDx;
        ctx.fillStyle = '#171923';
        ctx.beginPath();
        ctx.ellipse(ex, eyeY, er * 0.72, er * 1.04, 0, 0, Math.PI * 2);
        ctx.fill();
        // Big bright upper-left catchlight oval
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(ex - er * 0.22, eyeY - er * 0.34, Math.max(0.55, er * 0.30), Math.max(0.65, er * 0.38), -0.25, 0, Math.PI * 2);
        ctx.fill();
        // Tiny lower sparkle dot
        ctx.beginPath();
        ctx.arc(ex + er * 0.22, eyeY + er * 0.38, Math.max(0.32, er * 0.14), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Thin delicate happy smile (well above scarf collar!)
    ctx.strokeStyle = '#2d2836';
    ctx.lineWidth = Math.max(0.75, 0.95 * s);
    ctx.lineCap = 'round';
    var smR = headRx * 0.38;
    var smCy = headCy + headRy * 0.11;
    ctx.beginPath();
    ctx.arc(cx, smCy, smR, Math.PI * 0.24, Math.PI * 0.76);
    ctx.stroke();
    // Subtle upturned dimple ticks
    for (var smi = -1; smi <= 1; smi += 2) {
      var sang = smi === -1 ? Math.PI * 0.76 : Math.PI * 0.24;
      var dx0 = cx + Math.cos(sang) * smR;
      var dy0 = smCy + Math.sin(sang) * smR;
      ctx.beginPath();
      ctx.moveTo(dx0 - smi * 0.55 * s, dy0 - 0.5 * s);
      ctx.lineTo(dx0 + smi * 0.9 * s, dy0 - 0.8 * s);
      ctx.stroke();
    }

    // Rounded carrot nose curving softly down-left with warm gradient & ridges
    ctx.save();
    var ng = ctx.createLinearGradient(cx + headRx * 0.06, eyeY + headRy * 0.08, cx - headRx * 0.30, eyeY + headRy * 0.28);
    ng.addColorStop(0, '#ffa849');
    ng.addColorStop(0.55, '#eb8026');
    ng.addColorStop(1, '#c95e14');
    ctx.beginPath();
    ctx.moveTo(cx + headRx * 0.02, eyeY + headRy * 0.04);
    ctx.quadraticCurveTo(cx + headRx * 0.16, eyeY + headRy * 0.14, cx + headRx * 0.04, eyeY + headRy * 0.24);
    ctx.quadraticCurveTo(cx - headRx * 0.18, eyeY + headRy * 0.29, cx - headRx * 0.30, eyeY + headRy * 0.28);
    ctx.quadraticCurveTo(cx - headRx * 0.35, eyeY + headRy * 0.25, cx - headRx * 0.26, eyeY + headRy * 0.20);
    ctx.quadraticCurveTo(cx - headRx * 0.10, eyeY + headRy * 0.09, cx + headRx * 0.02, eyeY + headRy * 0.04);
    ctx.closePath();
    ctx.fillStyle = ng;
    ctx.fill();
    ctx.strokeStyle = '#8b410e';
    ctx.lineWidth = Math.max(0.55, 0.72 * s);
    ctx.stroke();
    // 2 delicate curved ridges + highlight
    ctx.strokeStyle = 'rgba(130, 56, 12, 0.55)';
    ctx.lineWidth = Math.max(0.45, 0.55 * s);
    ctx.beginPath();
    ctx.moveTo(cx - headRx * 0.04, eyeY + headRy * 0.10); ctx.quadraticCurveTo(cx - headRx * 0.02, eyeY + headRy * 0.17, cx + headRx * 0.01, eyeY + headRy * 0.23);
    ctx.moveTo(cx - headRx * 0.15, eyeY + headRy * 0.15); ctx.quadraticCurveTo(cx - headRx * 0.14, eyeY + headRy * 0.21, cx - headRx * 0.11, eyeY + headRy * 0.26);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 224, 178, 0.78)';
    ctx.beginPath();
    ctx.moveTo(cx - headRx * 0.02, eyeY + headRy * 0.07);
    ctx.lineTo(cx - headRx * 0.20, eyeY + headRy * 0.18);
    ctx.stroke();
    ctx.restore();

    // ---- 6) Slightly tilted curved Knitted Beanie Hat (reveals forehead!) ----
    ctx.save();
    ctx.translate(cx, headCy);
    ctx.rotate(-0.05);
    var cuffMidY = -headRy * 0.54;
    var cuffH = Math.max(4.0, headRy * 0.36);

    // Pom-pom puff at top
    var pomR = Math.max(2.6, headRy * 0.33);
    var pomX = -headRx * 0.05, pomY = -headRy * 1.46;
    ctx.fillStyle = hat.rib;
    ctx.strokeStyle = hat.out;
    ctx.lineWidth = Math.max(0.7, 0.85 * s);
    ctx.beginPath(); ctx.arc(pomX, pomY, pomR, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    ctx.fillRect(pomX - pomR * 0.34, pomY - pomR * 0.34, 1.2, 1.2);
    ctx.fillRect(pomX + pomR * 0.20, pomY - pomR * 0.08, 1.0, 1.0);

    // Rounded knit beanie dome
    ctx.beginPath();
    ctx.moveTo(-headRx * 0.94, cuffMidY + headRy * 0.16);
    ctx.bezierCurveTo(-headRx * 0.96, -headRy * 1.38, headRx * 0.96, -headRy * 1.38, headRx * 0.94, cuffMidY + headRy * 0.16);
    ctx.quadraticCurveTo(0, cuffMidY - headRy * 0.06, -headRx * 0.94, cuffMidY + headRy * 0.16);
    ctx.closePath();
    var dg = ctx.createLinearGradient(0, -headRy * 1.35, 0, cuffMidY + headRy * 0.18);
    dg.addColorStop(0, hat.rib);
    dg.addColorStop(0.55, hat.main);
    dg.addColorStop(1, hat.dark);
    ctx.fillStyle = dg;
    ctx.fill();
    ctx.strokeStyle = hat.out;
    ctx.lineWidth = Math.max(0.75, 0.92 * s);
    ctx.stroke();

    // Curved knit rib lines converging toward pom-pom
    ctx.strokeStyle = hat.rib;
    ctx.globalAlpha = alpha * 0.65;
    ctx.lineWidth = Math.max(0.55, 0.72 * s);
    for (var rk = -3; rk <= 3; rk++) {
      ctx.beginPath();
      ctx.moveTo(rk * headRx * 0.24, cuffMidY);
      ctx.quadraticCurveTo(rk * headRx * 0.20, -headRy * 0.95, pomX + rk * pomR * 0.10, pomY + pomR * 0.76);
      ctx.stroke();
    }
    ctx.globalAlpha = alpha;

    // Curved folded cuff wrapping naturally over rounded forehead!
    ctx.beginPath();
    ctx.moveTo(-headRx * 1.04, cuffMidY + headRy * 0.26);
    ctx.quadraticCurveTo(0, cuffMidY - headRy * 0.22, headRx * 1.04, cuffMidY + headRy * 0.26);
    ctx.quadraticCurveTo(headRx * 1.08, cuffMidY + headRy * 0.26 - cuffH * 0.55, headRx * 0.98, cuffMidY + headRy * 0.18 - cuffH);
    ctx.quadraticCurveTo(0, cuffMidY - headRy * 0.26 - cuffH, -headRx * 0.98, cuffMidY + headRy * 0.18 - cuffH);
    ctx.quadraticCurveTo(-headRx * 1.08, cuffMidY + headRy * 0.26 - cuffH * 0.55, -headRx * 1.04, cuffMidY + headRy * 0.26);
    ctx.closePath();
    var cg = ctx.createLinearGradient(0, cuffMidY - cuffH, 0, cuffMidY + headRy * 0.28);
    cg.addColorStop(0, hat.rib);
    cg.addColorStop(1, hat.main);
    ctx.fillStyle = cg;
    ctx.fill();
    ctx.strokeStyle = hat.out;
    ctx.lineWidth = Math.max(0.75, 0.95 * s);
    ctx.stroke();

    // Vertical knit ticks following the cuff curve
    ctx.strokeStyle = hat.out;
    ctx.globalAlpha = alpha * 0.35;
    ctx.lineWidth = Math.max(0.55, 0.72 * s);
    for (var cf = -4; cf <= 4; cf++) {
      var cu = cf / 4.8;
      var cfx = cu * headRx * 0.94;
      var arch = (cu * cu) * headRy * 0.34;
      ctx.beginPath();
      ctx.moveTo(cfx, cuffMidY - cuffH * 0.95 + arch);
      ctx.lineTo(cfx, cuffMidY - headRy * 0.02 + arch);
      ctx.stroke();
    }
    ctx.globalAlpha = alpha;

    // Cute 5-petal flower pin with teal leaves on left cuff curve!
    var flx = -headRx * 0.62, fly = cuffMidY - cuffH * 0.18 + headRy * 0.12;
    var flr = Math.max(1.2, headRy * 0.13);
    ctx.fillStyle = '#4f918d';
    ctx.strokeStyle = '#244d4a';
    ctx.lineWidth = 0.5;
    ctx.beginPath(); ctx.ellipse(flx - flr * 1.15, fly + flr * 0.85, flr * 0.85, flr * 0.42, -0.55, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(flx + flr * 1.05, fly + flr * 0.90, flr * 0.75, flr * 0.38, 0.48, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = hat.flower;
    for (var pi = 0; pi < 5; pi++) {
      var pa = (pi / 5) * Math.PI * 2 - 0.3;
      ctx.beginPath();
      ctx.arc(flx + Math.cos(pa) * flr * 0.70, fly + Math.sin(pa) * flr * 0.70, flr * 0.54, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#fff5cf';
    ctx.beginPath(); ctx.arc(flx, fly, flr * 0.45, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    ctx.restore();

    // Nestle lip drawn in world space ONLY when firmly grounded on actual snow!
    if (opts.grounded && !opts.falling) {
      drawNestleSnowLip(cx, groundY, bodyR, opts.lipAlpha);
    }
  }

  // ---- Bounds & Hit Target Sync (zero text, zero tooltips!) ----
  function updateBounds() {
    var c = document.querySelector('.surface-composer') || document.querySelector('.surface-composer-card');
    if (!c) {
      if (compRect) { compEl = null; compRect = null; syncHitTargets(); }
      else if (snowStrip) snowStrip.style.display = 'none';
      return false;
    }
    var r = c.getBoundingClientRect();
    if (r.width < 120 || r.height < 20 || r.bottom < 0 || r.top > window.innerHeight) {
      if (compRect) { compRect = null; syncHitTargets(); }
      else if (snowStrip) snowStrip.style.display = 'none';
      return false;
    }
    var changed = !compRect || Math.abs(compRect.left - r.left) > 0.5 || Math.abs(compRect.top - r.top) > 0.5 || Math.abs(compRect.width - r.width) > 0.5;
    compEl = c;
    compRect = { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
    ensureSnowLength(Math.round(compRect.width));
    if (snowStrip) {
      snowStrip.style.left = (compRect.left + 10) + 'px';
      snowStrip.style.top = (compRect.top - 22) + 'px';
      snowStrip.style.width = Math.max(40, compRect.width - 20) + 'px';
      snowStrip.style.display = 'block';
    }
    if (changed) syncHitTargets();
    return true;
  }

  function syncHitTargets() {
    if (!itemHits) return;
    itemHits.textContent = '';
    if (!compRect) {
      if (snowStrip) snowStrip.style.display = 'none';
      return;
    }

    state.bodies.forEach(function (b, idx) {
      var lx = b.nx * compRect.width;
      var cx = compRect.left + lx;
      var by = ballRollY(lx, b.r);
      var cy = by;
      var pad = Math.max(5, 10 - b.r * 0.3);
      var el = document.createElement('div');
      el.style.cssText = 'position:absolute;pointer-events:auto;cursor:default;border-radius:50%;' +
        'left:' + (cx - b.r - pad) + 'px;top:' + (cy - b.r - pad) + 'px;' +
        'width:' + ((b.r + pad) * 2) + 'px;height:' + ((b.r + pad) * 2) + 'px;';
      el.addEventListener('pointerdown', function (ev) { startBodyDrag(ev, idx); });
      itemHits.appendChild(el);
    });

    state.snowmen.forEach(function (s, idx) {
      var lx = s.nx * compRect.width;
      var cx = compRect.left + lx;
      var gy = compRect.top - snowHeightAtLocal(lx) * STAND_RATIO;
      var totalH = s.bodyR * 1.72 + s.headR * 2.25 + 10;
      var el = document.createElement('div');
      el.style.cssText = 'position:absolute;pointer-events:auto;cursor:default;' +
        'left:' + (cx - s.bodyR - 6) + 'px;top:' + (gy - totalH) + 'px;' +
        'width:' + (s.bodyR * 2 + 12) + 'px;height:' + (totalH + 4) + 'px;';
      el.addEventListener('pointerenter', function () { hoverSmId = s.id; });
      el.addEventListener('pointerleave', function () { if (hoverSmId === s.id) hoverSmId = null; });
      el.addEventListener('pointerdown', function (ev) { startSnowmanDrag(ev, idx); });
      itemHits.appendChild(el);
    });
  }

  function isOverSnowbank(x, y) {
    if (!compRect) return false;
    return x >= compRect.left - 14 && x <= compRect.right + 14 && y >= compRect.top - 96 && y <= compRect.top + 32;
  }

  function isAboveComposer(x, y) {
    if (!compRect) return false;
    return x >= compRect.left - 8 && x <= compRect.right + 8 && y < compRect.top + 32;
  }

  // Return excess snow mass when a large ball snaps as a smaller head (0 extra ball spawned!)
  function returnExcessSnow(nx, excessArea) {
    var n = state.snow.length;
    if (n < 4 || excessArea <= 1.0) return;
    var totalH = excessArea / 7.4;
    var center = Math.max(0, Math.min(n - 1, Math.round(nx * (n - 1))));
    var weights = [
      { off: -3, w: 0.10 }, { off: -2, w: 0.18 }, { off: -1, w: 0.24 },
      { off: 0, w: 0.28 }, { off: 1, w: 0.24 }, { off: 2, w: 0.18 }, { off: 3, w: 0.10 }
    ];
    var sumW = 1.32;
    for (var k = 0; k < weights.length; k++) {
      var idx = center + weights[k].off;
      if (idx < 0 || idx >= n) continue;
      var u = idx / Math.max(1, n - 1);
      var cap = (MAX_SNOW_H + 4) * Math.pow(Math.min(1, Math.min(u, 1 - u) / 0.035), 0.55);
      state.snow[idx] = Math.min(cap, state.snow[idx] + (totalH * weights[k].w) / sumW);
    }
  }

  // Cap the 2nd snowball at head proportion when a waiting body (r >= BODY_MIN_R) exists
  function maxBallRadiusFor(mode, item) {
    if (state.bodies.length === 1 && state.bodies[0].r >= BODY_MIN_R) {
      var bodyR = state.bodies[0].r;
      if (mode === 'roll' || (item && item.r < bodyR)) {
        return Math.max(HEAD_MIN_R, Math.min(BODY_MAX_R, bodyR * 0.74));
      }
    }
    return BODY_MAX_R;
  }

  // Find the nearest non-overlapping X clear of existing snowman bodies & twig arms
  function resolveBallX(lx, ballR) {
    if (!compRect) return lx;
    var lo = 14, hi = Math.max(lo, compRect.width - 14);
    var target = Math.max(lo, Math.min(hi, lx));
    function isClear(cand) {
      for (var i = 0; i < state.snowmen.length; i++) {
        var s = state.snowmen[i];
        var sx = s.nx * compRect.width;
        if (Math.abs(cand - sx) < s.bodyR * 1.65 + ballR + 6) return false;
      }
      return true;
    }
    if (isClear(target)) return target;
    var maxDist = hi - lo;
    for (var d = 2; d <= maxDist; d += 2) {
      var right = target + d;
      if (right <= hi && isClear(right)) return right;
      var left = target - d;
      if (left >= lo && isClear(left)) return left;
    }
    return target;
  }

  // Tightly seated ball center Y hugging the smoothed snow footprint (zero choppy hopping!)
  function ballRollY(lx, r) {
    if (!compRect) return 0;
    var crestY = compRect.top - smoothSnowHeightAtLocal(lx, r) + 2;
    return Math.min(compRect.top - r * 0.90, crestY - r * 0.72);
  }

  function pushSnowman(nx, bodyR, headR) {
    var outfit = rollOutfit(null);
    state.snowmen.push({
      id: state.nextId++,
      nx: nx,
      bodyR: bodyR,
      headR: headR,
      hatIdx: outfit.hatIdx,
      scarfIdx: outfit.scarfIdx,
      blinkAt: performance.now() + 2000 + Math.random() * 3600,
      blinkEnd: 0,
      prevHatIdx: null,
      prevScarfIdx: null,
      fadeT: 0,
      wave: 0.9,
      phase: Math.random() * 6.28
    });
  }

  function hasPendingBallInAir() {
    for (var i = 0; i < falling.length; i++) {
      var f = falling[i];
      if (f.phase === 'snapGlide') return true;
      if (f.kind === 'ball' && (f.phase === 'landFall' || f.phase === 'sinkIn')) return true;
    }
    return false;
  }

  function trySnapBallOntoExisting(ballX, ballY, ballR) {
    if (!compRect) return false;
    var extraTol = state.bodies.length === 1 ? 18 : 10;
    for (var i = 0; i < state.bodies.length; i++) {
      var b = state.bodies[i];
      var bLx = b.nx * compRect.width;
      var bx = compRect.left + bLx;
      var by = ballRollY(bLx, b.r);
      var hitDist = b.r + ballR + extraTol;
      if (Math.hypot(ballX - bx, ballY - by) <= hitDist || (Math.abs(ballX - bx) <= hitDist && ballY < by + b.r * 0.5 && ballY > by - b.r * 2.8)) {
        var bigR = Math.max(b.r, ballR);
        var smallR = Math.min(b.r, ballR);
        if (bigR >= BODY_MIN_R && smallR >= HEAD_MIN_R) {
          var headR = Math.min(smallR, bigR * 0.74);
          // Return trimmed excess snow right back onto the snowbank (zero extra ball!)
          if (smallR > headR) {
            returnExcessSnow(b.nx, smallR * smallR - headR * headR);
          }
          pushSnowman(b.nx, bigR, headR);
          state.bodies.splice(i, 1);
          spawnPuffs(bx, by - bigR * 0.9, 10, 40, 'snow');
          return true;
        }
      }
    }
    return false;
  }

  function releaseDrag() {
    if (!drag) return;
    var d = drag;
    drag = null;
    window.removeEventListener('pointermove', onDragMove);
    window.removeEventListener('pointerup', releaseDrag);
    window.removeEventListener('pointercancel', releaseDrag);

    var onBank = isOverSnowbank(d.x, d.y);

    if (d.mode === 'roll' || d.mode === 'body') {
      // Accidental tiny click/tap or drag with no snow -> cancel cleanly, zero stray snowball!
      if (d.mode === 'roll' && !d.spawned) {
        return;
      }
      var ballR = d.mode === 'roll' ? d.ballR : d.item.r;
      var ballRot = d.mode === 'roll' ? (d.rot || 0) : (d.item.rot || 0);
      var ballSeed = d.mode === 'roll' ? (d.seed || 1.2) : (d.item.seed || 1.2);
      var bLx = compRect ? Math.max(12, Math.min(compRect.width - 12, d.x - compRect.left)) : 0;
      // Dissolve tiny unbuildable rolled wisps (< HEAD_MIN_R) back into the snowbank
      if (d.mode === 'roll' && ballR < HEAD_MIN_R) {
        if (compRect && (d.scoopedTotal || 0) > 0) {
          returnExcessSnow(bLx / Math.max(1, compRect.width), d.scoopedTotal * 7.4);
          scheduleSave();
        }
        return;
      }
      var bRestY = compRect ? ballRollY(bLx, ballR) : d.y;
      var ballAbove = compRect && isAboveComposer(d.x, d.y) && d.y < bRestY - 12;

      // Invariant: NEVER leave 2 loose/baby snowballs on the snowbank!
      // Releasing a 2nd rolled ball anywhere over the composer always merges straight into the waiting ball.
      if (d.mode === 'roll' && state.bodies.length === 1 && compRect) {
        if (!onBank && !ballAbove) {
          falling.push({
            kind: 'ball', phase: 'fall', x: d.x, y: d.y,
            vx: Math.max(-680, Math.min(680, d.smoothVx * 0.85)),
            vy: Math.min(280, Math.max(-280, d.smoothVy * 0.65)),
            rot: ballRot, vrot: Math.max(-4.5, Math.min(4.5, d.smoothVx * 0.014)),
            seed: ballSeed, r: ballR, age: 0
          });
        } else {
          var target = state.bodies[0];
          var bigR = Math.max(target.r, ballR);
          var smallR = Math.min(target.r, ballR);
          var tLx = target.nx * compRect.width;
          var tx = compRect.left + tLx;
          var ty = ballRollY(tLx, target.r);
          if (bigR >= BODY_MIN_R && smallR >= HEAD_MIN_R) {
            state.bodies.splice(0, 1);
            var headR = Math.min(smallR, bigR * 0.74);
            if (smallR > headR) {
              returnExcessSnow(target.nx, smallR * smallR - headR * headR);
            }
            if (Math.hypot(d.x - tx, d.y - ty) <= target.r + ballR + 28) {
              pushSnowman(target.nx, bigR, headR);
              spawnPuffs(tx, ty - bigR * 0.9, 10, 40, 'snow');
            } else {
              var groundY = compRect.top - snowHeightAtLocal(tLx) * STAND_RATIO;
              var bodyCy = groundY - bigR * 0.96 * 0.84;
              var headCy = bodyCy - bigR * 0.96 * 0.72 - headR * 0.95 * 0.74;
              falling.push({
                kind: 'snap', phase: 'snapGlide',
                nx: target.nx, bodyR: bigR, headR: headR,
                bodyRot: target.rot || 0, bodySeed: target.seed || (target.id || 1) * 2.3,
                headRot: ballRot, headSeed: ballSeed,
                startX: d.x, startY: d.y, endX: tx, endY: headCy,
                elapsed: 0, dur: 0.24
              });
            }
          } else {
            // Both balls are small (< BODY_MIN_R): pack them together into 1 bigger ball!
            target.r = Math.min(BODY_MAX_R, Math.sqrt(target.r * target.r + ballR * ballR));
            spawnPuffs(tx, ty, 6, 26, 'snow');
          }
        }
        syncHitTargets();
        scheduleSave();
        return;
      }

      if (ballAbove && !trySnapBallOntoExisting(d.x, d.y, ballR)) {
        // Dropped ABOVE composer -> falls naturally onto snowbank, carves real dent & stops (0 bounce)!
        falling.push({
          kind: 'ball', phase: 'landFall',
          id: (d.item && d.item.id) || state.nextId++,
          x: d.x, y: d.y,
          vx: Math.max(-160, Math.min(160, d.smoothVx * 0.30)),
          vy: Math.min(140, Math.max(-140, d.smoothVy * 0.28)),
          rot: ballRot, vrot: Math.max(-2.5, Math.min(2.5, d.smoothVx * 0.008)),
          seed: ballSeed, r: Math.max(HEAD_MIN_R, Math.min(BODY_MAX_R, ballR)), age: 0
        });
      } else if (!onBank) {
        falling.push({
          kind: 'ball', phase: 'fall', x: d.x, y: d.y,
          vx: Math.max(-680, Math.min(680, d.smoothVx * 0.85)),
          vy: Math.min(280, Math.max(-280, d.smoothVy * 0.65)),
          rot: ballRot, vrot: Math.max(-4.5, Math.min(4.5, d.smoothVx * 0.014)),
          seed: ballSeed, r: ballR, age: 0
        });
      } else if (!trySnapBallOntoExisting(d.x, d.y, ballR)) {
        if (state.bodies.length < 1) {
          var cleanLx = resolveBallX(bLx, ballR);
          state.bodies.push({
            id: (d.item && d.item.id) || state.nextId++,
            nx: cleanLx / Math.max(1, compRect.width),
            r: Math.max(HEAD_MIN_R, Math.min(BODY_MAX_R, ballR)),
            rot: ballRot,
            seed: ballSeed
          });
          spawnPuffs(compRect.left + cleanLx, compRect.top - snowHeightAtLocal(cleanLx) * STAND_RATIO, 6, 22, 'snow');
        } else if (compRect && (d.scoopedTotal || 0) > 0) {
          returnExcessSnow(bLx / Math.max(1, compRect.width), d.scoopedTotal * 7.4);
        }
      }
      syncHitTargets();
      scheduleSave();
      return;
    }

    if (d.mode === 'snowman') {
      if (!d.moved) {
        // Click -> 100% stationary! 0px shift, 0 deg tilt, 0 glow halo — ONLY soft RGB cross-fade & gentle blink!
        d.item.prevHatIdx = d.item.hatIdx;
        d.item.prevScarfIdx = d.item.scarfIdx;
        var next = rollOutfit(d.item);
        d.item.hatIdx = next.hatIdx;
        d.item.scarfIdx = next.scarfIdx;
        d.item.fadeT = 0;
        state.snowmen.push(d.item);
      } else {
        var relLx = Math.max(12, Math.min(compRect.width - 12, d.x - compRect.left));
        var relSh = compRect ? snowHeightAtLocal(relLx) : 0;
        var relSurfY = compRect ? compRect.top - relSh * STAND_RATIO : d.y + d.item.bodyR * 0.85;
        var dropFeetY = d.y + d.item.bodyR * 0.85;
        var aboveSurface = compRect && isAboveComposer(d.x, d.y) && dropFeetY < relSurfY - 12;

        if (aboveSurface) {
          // ANY lift >12px above composer surface drops with REAL gravity & carves a snow crater + berms!
          falling.push({
            kind: 'snowman', phase: 'landFall',
            id: d.item.id, smPhase: d.item.phase || 0,
            x: d.x, y: dropFeetY,
            vx: Math.max(-180, Math.min(180, d.smoothVx * 0.35)),
            vy: Math.min(140, Math.max(-140, d.smoothVy * 0.30)),
            rot: Math.max(-0.22, Math.min(0.22, -d.smoothVx * 0.00038)),
            vrot: 0,
            bodyR: d.item.bodyR, headR: d.item.headR, hatIdx: d.item.hatIdx, scarfIdx: d.item.scarfIdx,
            age: 0
          });
        } else if (!onBank) {
          // Released outside composer edges or below top rim -> preserve smooth momentum into shatter fall!
          falling.push({
            kind: 'snowman', phase: 'fall',
            x: d.x, y: dropFeetY,
            vx: Math.max(-720, Math.min(720, d.smoothVx * 0.85)),
            vy: Math.min(280, Math.max(-280, d.smoothVy * 0.65)),
            rot: Math.max(-0.28, Math.min(0.28, -d.smoothVx * 0.00045)),
            vrot: Math.max(-1.4, Math.min(1.4, d.smoothVx * 0.003)),
            bodyR: d.item.bodyR, headR: d.item.headR, hatIdx: d.item.hatIdx, scarfIdx: d.item.scarfIdx,
            age: 0
          });
        } else {
          // Placed gently right on the snowbank
          d.item.nx = relLx / Math.max(1, compRect.width);
          if (relSh >= 2.0) {
            var placeDepth = Math.min(relSh * 0.50, 3.0);
            displaceSnow(relLx, d.item.bodyR * 0.95, placeDepth);
            spawnSidewaysSnowPlume(compRect.left + relLx, relSurfY, d.item.bodyR, 0.32);
          }
          state.snowmen.push(d.item);
        }
      }
      syncHitTargets();
      scheduleSave();
    }
  }

  function onDragMove(ev) {
    if (!drag) return;
    var px = ev.clientX, py = ev.clientY;
    var now = performance.now();
    var rawDt = (now - drag.lastTs) / 1000;
    var dt = Math.max(0.004, Math.min(0.08, rawDt));
    var prevX = drag.x, prevY = drag.y;
    var nextX = px - (drag.grabOffX || 0);
    var nextY = py - (drag.grabOffY || 0);
    var rawVx = Math.max(-1200, Math.min(1200, (nextX - prevX) / dt));
    var rawVy = Math.max(-1200, Math.min(1200, (nextY - prevY) / dt));
    drag.vx = rawVx;
    drag.vy = rawVy;
    drag.smoothVx = drag.smoothVx * 0.58 + rawVx * 0.42;
    drag.smoothVy = drag.smoothVy * 0.58 + rawVy * 0.42;
    var prevLastY = drag.lastY !== undefined ? drag.lastY : py;
    var stepX = px - drag.lastX;
    var dx = Math.abs(stepX);
    var dy = Math.abs(py - prevLastY);
    drag.lastX = px; drag.lastY = py; drag.lastTs = now;
    if (Math.hypot(px - drag.startX, py - drag.startY) > 5) drag.moved = true;

    drag.x = nextX;
    drag.y = nextY;

    if ((drag.mode === 'roll' || drag.mode === 'body') && compRect) {
      if (drag.mode === 'roll' && !drag.spawned) {
        var horizDist = Math.abs(px - drag.startX);
        if (horizDist < 22 || py > compRect.top + 18) return;
        var spawnLx = Math.max(0, Math.min(compRect.width, drag.x - compRect.left));
        if (snowHeightAtLocal(spawnLx) < 1.2) return;
        var spawnScoop = scoopSnow(spawnLx, 10, 0.9);
        if (spawnScoop < 0.30) return;
        drag.spawned = true;
        drag.scoopedTotal = spawnScoop;
      }

      var lx = drag.x - compRect.left;
      var curR = drag.mode === 'roll' ? drag.ballR : drag.item.r;
      var snowY = ballRollY(lx, curR);
      var inHoriz = lx >= 0 && lx <= compRect.width;
      // Glued to snow crest: allow moving UP or LEFT/RIGHT off the edges, never DOWN into composer!
      var pullingUp = (py < snowY - 18) || (dy > dx * 0.9 && py < snowY - 10);

      if (inHoriz && !drag.lifted && !pullingUp) {
        if (dx > 0.2) {
          var dRot = stepX / Math.max(4, curR);
          if (drag.mode === 'roll') drag.rot = (drag.rot || 0) + dRot;
          else drag.item.rot = (drag.item.rot || 0) + dRot;
          var maxR = maxBallRadiusFor(drag.mode, drag.item);
          if (curR < maxR) {
            var scooped = scoopSnow(lx, Math.max(14, curR * 1.35), Math.min(1.6, dx * 0.16));
            if (scooped > 0.001) {
              if (drag.mode === 'roll') drag.scoopedTotal = (drag.scoopedTotal || 0) + scooped;
              var nextR = Math.min(maxR, Math.sqrt(curR * curR + scooped * 7.4));
              if (drag.mode === 'roll') drag.ballR = nextR;
              else drag.item.r = nextR;
              if (Math.random() < 0.55) {
                spawnPuffs(drag.x, snowY + curR * 0.85, 1, 18, 'snow');
              }
            }
          }
        }
        var targetRollY = ballRollY(lx, drag.mode === 'roll' ? drag.ballR : drag.item.r);
        drag.y = drag.wasRolling ? (prevY + (targetRollY - prevY) * Math.min(1, dt * 16)) : targetRollY;
        drag.wasRolling = true;
      } else if (inHoriz && drag.lifted && drag.y >= snowY) {
        drag.y = snowY;
        drag.grabOffY = py - snowY;
        drag.lifted = false;
        drag.wasRolling = true;
      } else {
        if (drag.wasRolling) {
          drag.y = prevY;
          drag.grabOffY = py - prevY;
          drag.wasRolling = false;
        }
        if (pullingUp) drag.lifted = true;
        if (inHoriz && drag.y > snowY) drag.y = snowY;
      }
    }
  }

  function startRoll(ev) {
    if (ev.button !== 0 || drag || !compRect) return;
    // Reaching near an existing loose snowball grabs it instead of spawning a duplicate beside it
    for (var bi = 0; bi < state.bodies.length; bi++) {
      var bb = state.bodies[bi];
      var bbX = compRect.left + bb.nx * compRect.width;
      if (Math.abs(ev.clientX - bbX) < bb.r + 18) {
        startBodyDrag(ev, bi);
        return;
      }
    }
    // Wait until any in-flight/gliding ball settles so no extra ball can ever spawn!
    if (hasPendingBallInAir()) return;
    if (state.bodies.length >= 2) return;
    // Block spawning a stray snowball anywhere near an existing snowman's belly/arms!
    for (var si = 0; si < state.snowmen.length; si++) {
      var sm = state.snowmen[si];
      var smX = compRect.left + sm.nx * compRect.width;
      if (Math.abs(ev.clientX - smX) < sm.bodyR * 1.45 + 10) return;
    }
    ev.preventDefault(); ev.stopPropagation();
    var lx = Math.max(0, Math.min(compRect.width, ev.clientX - compRect.left));
    var startY = ballRollY(lx, START_BALL_R);
    drag = {
      mode: 'roll', ballR: START_BALL_R, rot: Math.random() * 6.28, seed: Math.random() * 100,
      spawned: false, scoopedTotal: 0,
      lifted: false, wasRolling: true, grabOffX: 0, grabOffY: ev.clientY - startY,
      x: ev.clientX, y: startY,
      lastX: ev.clientX, lastY: ev.clientY, startX: ev.clientX, startY: ev.clientY, lastTs: performance.now(),
      vx: 0, vy: 0, smoothVx: 0, smoothVy: 0, moved: false
    };
    window.addEventListener('pointermove', onDragMove);
    window.addEventListener('pointerup', releaseDrag);
    window.addEventListener('pointercancel', releaseDrag);
  }

  function startBodyDrag(ev, idx) {
    if (ev.button !== 0 || drag) return;
    ev.preventDefault(); ev.stopPropagation();
    var item = state.bodies.splice(idx, 1)[0];
    if (item.rot === undefined) item.rot = (item.id || 1) * 1.1;
    if (item.seed === undefined) item.seed = (item.id || 1) * 2.3;
    var lx = compRect ? item.nx * compRect.width : 0;
    var anchorX = compRect ? compRect.left + lx : ev.clientX;
    var anchorY = compRect ? ballRollY(lx, item.r) : ev.clientY;
    drag = {
      mode: 'body', item: item, lifted: false, wasRolling: true,
      anchorX: anchorX, anchorY: anchorY,
      grabOffX: ev.clientX - anchorX, grabOffY: ev.clientY - anchorY,
      x: anchorX, y: anchorY,
      lastX: ev.clientX, lastY: ev.clientY, startX: ev.clientX, startY: ev.clientY, lastTs: performance.now(),
      vx: 0, vy: 0, smoothVx: 0, smoothVy: 0, moved: false
    };
    syncHitTargets();
    window.addEventListener('pointermove', onDragMove);
    window.addEventListener('pointerup', releaseDrag);
    window.addEventListener('pointercancel', releaseDrag);
  }

  function startSnowmanDrag(ev, idx) {
    if (ev.button !== 0 || drag) return;
    ev.preventDefault(); ev.stopPropagation();
    var item = state.snowmen.splice(idx, 1)[0];
    var lx = compRect ? item.nx * compRect.width : 0;
    var sh = compRect ? snowHeightAtLocal(lx) : 0;
    var anchorX = compRect ? compRect.left + lx : ev.clientX;
    var anchorGroundY = compRect ? compRect.top - sh * STAND_RATIO : ev.clientY + item.bodyR * 0.85;
    var anchorCenterY = anchorGroundY - item.bodyR * 0.85;
    drag = {
      mode: 'snowman', item: item,
      anchorX: anchorX, anchorGroundY: anchorGroundY, anchorSh: sh,
      grabOffX: ev.clientX - anchorX, grabOffY: ev.clientY - anchorCenterY,
      x: anchorX, y: anchorCenterY,
      lastX: ev.clientX, lastY: ev.clientY, startX: ev.clientX, startY: ev.clientY, lastTs: performance.now(),
      vx: 0, vy: 0, smoothVx: 0, smoothVy: 0, moved: false
    };
    syncHitTargets();
    window.addEventListener('pointermove', onDragMove);
    window.addEventListener('pointerup', releaseDrag);
    window.addEventListener('pointercancel', releaseDrag);
  }

  function resizeViewport() {
    if (!canvas) return;
    viewW = Math.max(1, window.innerWidth || 1280);
    viewH = Math.max(1, window.innerHeight || 720);
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(viewW * dpr);
    canvas.height = Math.round(viewH * dpr);
    if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    updateBounds();
    syncHitTargets();
  }

  function detach() {
    if (ro) { try { ro.disconnect(); } catch (_) {} ro = null; }
    window.removeEventListener('resize', resizeViewport);
    if (canvas && canvas.parentNode) canvas.parentNode.removeChild(canvas);
    if (hitLayer && hitLayer.parentNode) hitLayer.parentNode.removeChild(hitLayer);
    canvas = null; ctx = null; hitLayer = null; snowStrip = null; itemHits = null; compEl = null; compRect = null;
  }

  function ensureMounted() {
    if (dead) return false;
    if (!document.body) return false;
    if (canvas && canvas.isConnected) return true;
    detach();

    canvas = document.createElement('canvas');
    canvas.id = 'gg-snowman-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:25;display:block;';
    document.body.appendChild(canvas);
    ctx = canvas.getContext('2d');

    hitLayer = document.createElement('div');
    hitLayer.id = 'gg-snowman-hits';
    hitLayer.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:26;';

    snowStrip = document.createElement('div');
    snowStrip.style.cssText = 'position:absolute;height:24px;pointer-events:auto;cursor:default;display:none;';
    snowStrip.addEventListener('pointerdown', startRoll);
    hitLayer.appendChild(snowStrip);

    itemHits = document.createElement('div');
    itemHits.style.cssText = 'position:absolute;inset:0;pointer-events:none;';
    hitLayer.appendChild(itemHits);

    document.body.appendChild(hitLayer);
    window.addEventListener('resize', resizeViewport);
    resizeViewport();
    return true;
  }

  // Pure stationary color cross-fade (0px shift, 0 deg tilt, 0 glow halo!)
  function computeFadeAnim(t) {
    var DUR = 0.42;
    if (t < 0 || t > DUR) return { blend: 1, happy: false };
    var u = t / DUR;
    return {
      blend: easeInOutCubic(u),
      happy: u > 0.10 && u < 0.65
    };
  }

  function renderFrame(now) {
    rafId = 0;
    if (dead || document.hidden) return;
    if (!ensureMounted()) return;

    var hasAnim = state.snowmen.some(function (s) { return s.fadeT >= 0 && s.fadeT <= 0.42; });
    var active = Boolean(drag || falling.length || debris.length || particles.length || hoverSmId !== null || hasAnim);
    var minGap = active ? 16 : 48;
    if (lastDraw && now - lastDraw < minGap) {
      rafId = requestAnimationFrame(renderFrame);
      return;
    }

    var dt = Math.min(0.05, Math.max(0.004, (now - (lastTs || now)) / 1000));
    lastTs = now;
    lastDraw = now;
    var t = now * 0.001;

    if (active || now - lastBoundsAt > 180) {
      updateBounds();
      lastBoundsAt = now;
    }

    ctx.clearRect(0, 0, viewW, viewH);

    if (compRect) {
      if (Math.random() < 0.25) diffuseSnow();
      if (now - lastFeedAt > 4000 && Math.random() < 0.04) {
        window.__GG_ADD_SNOW__(0.08 + Math.random() * 0.84, 0.55);
      }

      // 1) Scoopable snowbank
      drawSnowbank();

      // 2) Persistent resting snowballs (seated cleanly on snow ridge, never poking under composer rim!)
      for (var bi = 0; bi < state.bodies.length; bi++) {
        var b = state.bodies[bi];
        var lx = b.nx * compRect.width;
        var bx = compRect.left + lx;
        var by = ballRollY(lx, b.r);
        drawSnowSphere(bx, by, b.r * 1.02, b.r * 0.96, 1, { rot: b.rot || 0, seed: b.seed || (b.id || 1) * 2.3 });
      }

      // 3) Grounded illustrated snowmen (100% stationary on click; exact STAND_RATIO match!)
      for (var si = 0; si < state.snowmen.length; si++) {
        var s = state.snowmen[si];
        if (now >= s.blinkAt) {
          s.blinkEnd = now + 160;
          s.blinkAt = now + 2600 + Math.random() * 4400;
        }
        var fade = { blend: 1, happy: false };
        if (s.fadeT !== undefined && s.fadeT >= 0) {
          s.fadeT += dt;
          fade = computeFadeAnim(s.fadeT);
          if (s.fadeT > 0.42) { s.fadeT = -1; s.prevHatIdx = null; s.prevScarfIdx = null; }
        }
        if (hoverSmId === s.id) s.wave = Math.min(1, s.wave + dt * 5);
        else s.wave = Math.max(0, s.wave - dt * 3);

        var slx = s.nx * compRect.width;
        var sx = compRect.left + slx;
        var sh = snowHeightAtLocal(slx);
        var gy = compRect.top - sh * STAND_RATIO;
        drawKnitSnowman(sx, gy, s.bodyR, s.headR, s.hatIdx, s.scarfIdx, {
          time: t, prevHatIdx: s.prevHatIdx, prevScarfIdx: s.prevScarfIdx, colorBlend: fade.blend,
          wave: s.wave, blinking: now < s.blinkEnd, happyEyes: fade.happy, phase: s.phase,
          grounded: true, lipAlpha: Math.min(1, sh / 5.5)
        });
      }
    }

    // 4) Currently dragged item (100% continuous opacity, ZERO edge flicker, ZERO click shift!)
    if (drag) {
      drag.smoothVx *= 0.94;
      drag.smoothVy *= 0.94;
      if (drag.mode === 'roll' || drag.mode === 'body') {
        if (drag.mode === 'roll' && !drag.spawned) {
          // Wait until user drags >= 22px horizontally across real snow before drawing a new snowball
        } else {
          var r = drag.mode === 'roll' ? drag.ballR : drag.item.r;
          var bRot = drag.mode === 'roll' ? (drag.rot || 0) : (drag.item.rot || 0);
          var bSeed = drag.mode === 'roll' ? (drag.seed || 1.2) : (drag.item.seed || 1.2);
          var drawBx = (drag.mode === 'body' && !drag.moved) ? drag.anchorX : drag.x;
          var drawBy = (drag.mode === 'body' && !drag.moved) ? drag.anchorY : drag.y;
          drawSnowSphere(drawBx, drawBy, r * 1.02, r * 0.96, 1, { rot: bRot, seed: bSeed });
        }
      } else if (drag.mode === 'snowman') {
        if (!drag.moved) {
          drawKnitSnowman(drag.anchorX, drag.anchorGroundY, drag.item.bodyR, drag.item.headR, drag.item.hatIdx, drag.item.scarfIdx, {
            time: t, alpha: 1, wave: drag.item.wave || 0, phase: drag.item.phase,
            grounded: true, lipAlpha: Math.min(1, (drag.anchorSh || 0) / 5.5)
          });
        } else {
          var tilt = Math.max(-0.28, Math.min(0.28, -drag.smoothVx * 0.00045));
          var sDrag = Math.max(-12, Math.min(12, -drag.smoothVx * 0.025));
          drawKnitSnowman(drag.x, drag.y + drag.item.bodyR * 0.85, drag.item.bodyR, drag.item.headR, drag.item.hatIdx, drag.item.scarfIdx, {
            time: t, alpha: 1, rot: tilt, dragSway: sDrag, wave: 0.35, phase: drag.item.phase, falling: true, grounded: false
          });
        }
      }
    }

    // 5) Continuous C0 physics: fall -> monotonic sinkIn (0 bounce!) -> real-time crater & berms!
    var floorY = viewH - 5;
    for (var fi = falling.length - 1; fi >= 0; fi--) {
      var f = falling[fi];
      if (f.phase === 'snapGlide') {
        if (!compRect) {
          pushSnowman(f.nx, f.bodyR, f.headR);
          falling.splice(fi, 1);
          syncHitTargets();
          scheduleSave();
          continue;
        }
        f.elapsed += dt;
        var su = Math.min(1, f.elapsed / f.dur);
        var se = easeInOutCubic(su);
        var sbLx = f.nx * compRect.width;
        var sbx = compRect.left + sbLx;
        var sby = ballRollY(sbLx, f.bodyR);
        var arcLift = Math.sin(su * Math.PI) * 38;
        var hx = f.startX + (sbx - f.startX) * se;
        var hy = f.startY + (f.endY - f.startY) * se - arcLift;
        drawSnowSphere(sbx, sby, f.bodyR * 1.02, f.bodyR * 0.96, 1, { rot: f.bodyRot, seed: f.bodySeed });
        drawSnowSphere(hx, hy, f.headR * 1.02, f.headR * 0.96, 1, { rot: f.headRot + se * 2.2, seed: f.headSeed });
        if (su >= 1) {
          pushSnowman(f.nx, f.bodyR, f.headR);
          spawnPuffs(sbx, sby - f.bodyR * 0.9, 10, 40, 'snow');
          falling.splice(fi, 1);
          syncHitTargets();
          scheduleSave();
        }
        continue;
      }
      if (f.phase === 'sinkIn') {
        if (!compRect) { f.phase = 'fall'; }
        else {
          f.sinkElapsed += dt;
          var u = Math.min(1, f.sinkElapsed / f.sinkDur);
          // Pure monotonic inelastic deceleration: ALWAYS downward, ZERO bounce back up!
          var ease = 1 - Math.pow(1 - u, 3.0);
          var targetCarve = f.maxCarve * ease;
          var dCarve = targetCarve - f.carvedSoFar;
          var sinkLx = Math.max(12, Math.min(compRect.width - 12, f.landLx));
          if (dCarve > 0.02) {
            displaceSnow(sinkLx, f.carveRad, dCarve);
            f.carvedSoFar = targetCarve;
          }
          f.y = f.sinkStartY + (f.targetY - f.sinkStartY) * ease;
          f.rot *= Math.max(0, 1 - 14 * dt);

          var drawX = compRect.left + sinkLx;
          if (f.kind === 'snowman') {
            var curS = snowHeightAtLocal(sinkLx);
            drawKnitSnowman(drawX, f.y, f.bodyR, f.headR, f.hatIdx, f.scarfIdx, {
              time: t, alpha: 1, rot: f.rot, dragSway: (1 - u) * 3.0, wave: 0.25 * (1 - u),
              grounded: true, lipAlpha: Math.min(1, curS / 5.5)
            });
          } else {
            drawSnowSphere(drawX, f.y, f.r * 1.02, f.r * 0.96, 1, { rot: f.rot || 0, seed: f.seed || 1.2 });
          }

          if (u >= 1) {
            if (f.kind === 'snowman') {
              state.snowmen.push({
                id: f.id || state.nextId++,
                nx: sinkLx / Math.max(1, compRect.width),
                bodyR: f.bodyR, headR: f.headR, hatIdx: f.hatIdx, scarfIdx: f.scarfIdx,
                blinkAt: performance.now() + 2000 + Math.random() * 3600, blinkEnd: 0,
                prevHatIdx: null, prevScarfIdx: null, fadeT: -1,
                wave: 0.2, phase: f.smPhase || Math.random() * 6.28
              });
            } else {
              state.bodies.push({
                id: f.id || state.nextId++,
                nx: sinkLx / Math.max(1, compRect.width),
                r: f.r, rot: f.rot || 0, seed: f.seed || 1.2
              });
            }
            falling.splice(fi, 1);
            syncHitTargets();
            scheduleSave();
          }
          continue;
        }
      }
      if (f.phase === 'landFall') {
        if (!compRect) { f.phase = 'fall'; }
        else {
          f.age += dt;
          f.vy = Math.min(480, f.vy + 540 * dt);
          f.vx *= Math.max(0.80, 1 - 2.6 * dt);
          f.x += f.vx * dt;
          f.y += f.vy * dt;
          if (f.kind === 'snowman') {
            var lrTarget = Math.max(-0.22, Math.min(0.22, f.vx * 0.0014 + Math.sin(t * 4.8 + f.age) * 0.035));
            f.rot += (lrTarget - f.rot) * Math.min(1, dt * 5.0);
          } else {
            f.rot += f.vrot * dt;
          }
          if (Math.random() < 0.24) {
            particles.push({
              x: f.x + (Math.random() - 0.5) * 12, y: f.y - 6,
              vx: -f.vx * 0.1 + (Math.random() - 0.5) * 12, vy: -10 - Math.random() * 12,
              r: 1.2 + Math.random() * 1.4, a: 0.36, life: 0, maxLife: 0.38 + Math.random() * 0.22, kind: 'snow', color: null
            });
          }
          // Falling snowball snaps right onto an existing snowball if it lands on it!
          if (f.kind === 'ball' && trySnapBallOntoExisting(f.x, f.y, f.r)) {
            falling.splice(fi, 1);
            syncHitTargets();
            scheduleSave();
            continue;
          }
          if (f.x < compRect.left - 18 || f.x > compRect.right + 18) {
            f.phase = 'fall';
          } else {
            var landClampedX = Math.max(compRect.left + 12, Math.min(compRect.right - 12, f.x));
            var landLx = landClampedX - compRect.left;
            var snowBefore = snowHeightAtLocal(landLx);
            var surfaceY = f.kind === 'snowman'
              ? (compRect.top - snowBefore * STAND_RATIO)
              : ballRollY(landLx, f.r);

            if (f.y >= surfaceY) {
              var imp = Math.max(0.22, Math.min(1.0, (f.vy - 55) / 310));
              var maxCarve = 0;
              var carveRad = f.kind === 'snowman' ? f.bodyR * 0.94 : f.r * 0.92;
              if (snowBefore >= 1.5) {
                var depthCap = f.kind === 'snowman' ? (3.2 + 7.4 * imp) : (1.8 + 4.8 * imp * (f.r / 18));
                maxCarve = Math.min(snowBefore * 0.68, depthCap);
                spawnSidewaysSnowPlume(landClampedX, surfaceY + (f.kind === 'ball' ? f.r * 0.74 : 0), carveRad, imp);
              } else {
                spawnPuffs(landClampedX, compRect.top, 4, 22, 'snow');
              }
              var targetY = f.kind === 'snowman'
                ? (compRect.top - (snowBefore - maxCarve) * STAND_RATIO)
                : Math.min(compRect.top - f.r * 0.90, (compRect.top - (snowBefore - maxCarve) + 2) - f.r * 0.72);
              // Transition seamlessly into continuous downward sinkIn (ZERO upward teleport!)
              f.phase = 'sinkIn';
              f.landLx = landLx;
              f.carveRad = carveRad;
              f.sinkStartY = surfaceY;
              f.y = surfaceY;
              f.targetY = Math.max(surfaceY, targetY);
              f.maxCarve = maxCarve;
              f.carvedSoFar = 0;
              f.sinkElapsed = 0;
              f.sinkDur = maxCarve > 0.2 ? (0.16 + 0.08 * imp) : 0.02;
              continue;
            }
          }
          if (f.kind === 'snowman') {
            var landSway = Math.max(-10, Math.min(10, -f.vx * 0.02 + Math.sin(t * 9) * 2.2));
            drawKnitSnowman(f.x, f.y, f.bodyR, f.headR, f.hatIdx, f.scarfIdx, {
              time: t, alpha: 1, rot: f.rot, dragSway: landSway, wave: 0.35, falling: true, grounded: false
            });
          } else {
            drawSnowSphere(f.x, f.y, f.r * 1.02, f.r * 0.96, 1, { rot: f.rot || 0, seed: f.seed || 1.2 });
          }
          continue;
        }
      }
      if (f.phase === 'fall') {
        f.age += dt;
        f.vy = Math.min(480, f.vy + 520 * dt);
        f.vx *= Math.max(0.84, 1 - 1.0 * dt);
        f.x += f.vx * dt;
        f.y += f.vy * dt;
        if (f.kind === 'snowman') {
          var targetRot = Math.max(-0.52, Math.min(0.52, f.vx * 0.0018 + Math.sin(t * 5.2 + f.age) * 0.06));
          f.rot += (targetRot - f.rot) * Math.min(1, dt * 4.2);
        } else {
          f.rot += f.vrot * dt;
        }
        if (Math.random() < 0.30) {
          particles.push({
            x: f.x + (Math.random() - 0.5) * 14, y: f.y - 6,
            vx: -f.vx * 0.12 + (Math.random() - 0.5) * 16, vy: -14 - Math.random() * 14,
            r: 1.3 + Math.random() * 1.5, a: 0.42, life: 0, maxLife: 0.45 + Math.random() * 0.25, kind: 'snow', color: null
          });
        }
        if (f.x < -80 || f.x > viewW + 80) { falling.splice(fi, 1); continue; }
        var hitY = f.kind === 'ball' ? (floorY - f.r * 0.72) : floorY;
        if (f.y >= hitY) {
          if (f.kind === 'snowman') shatterSnowman(f, floorY);
          else shatterBall(f, floorY);
          falling.splice(fi, 1);
          continue;
        }
        if (f.kind === 'snowman') {
          var airSway = Math.max(-10, Math.min(10, -f.vx * 0.025 + Math.sin(t * 9) * 2.5));
          drawKnitSnowman(f.x, f.y, f.bodyR, f.headR, f.hatIdx, f.scarfIdx, {
            time: t, alpha: 1, rot: f.rot, dragSway: airSway, wave: 0.45, falling: true, grounded: false
          });
        } else {
          drawSnowSphere(f.x, f.y, f.r * 1.02, f.r * 0.96, 1, { rot: f.rot || 0, seed: f.seed || 1.2 });
        }
      }
    }

    // 5b) Scattered shatter debris (~0.52× silky-slow winter collapse so every piece reads clearly!)
    var debDt = dt * 0.52;
    for (var di = debris.length - 1; di >= 0; di--) {
      var db = debris[di];
      db.age += dt;
      if (db.age >= db.life) { debris.splice(di, 1); continue; }
      var isLight = db.kind === 'hat' || db.kind === 'scarf';
      db.vy += (isLight ? 105 : 380) * debDt;
      if (isLight) {
        db.vx *= Math.max(0.84, 1 - 2.6 * debDt);
        db.vx += Math.sin(t * 3.8 + db.age * 2.2) * 18 * debDt;
        db.vy = Math.min(46, db.vy);
      } else {
        db.vx *= Math.max(0.92, 1 - 0.85 * debDt);
      }
      db.x += db.vx * debDt;
      db.y += db.vy * debDt;
      db.rot += db.vrot * debDt;
      var dFloor = floorY - (db.kind === 'chunk' ? db.r * 0.62 : (db.kind === 'button' ? db.r : 3.5));
      if (db.y >= dFloor) {
        db.y = dFloor;
        if (!isLight && Math.abs(db.vy) > 28) {
          var rest = db.kind === 'button' ? 0.22 : (db.kind === 'carrot' ? 0.14 : (db.kind === 'twig' ? 0.11 : 0.05));
          db.vy = -db.vy * rest;
          db.vx *= db.kind === 'chunk' ? 0.42 : 0.58;
          db.vrot *= 0.40;
        } else {
          db.vy = 0;
          db.vx *= Math.max(0.62, 1 - 6.5 * debDt);
          db.vrot *= 0.64;
        }
      }
      drawDebrisPiece(db, floorY, t);
    }

    // 6) Snow puffs & curling frost mist
    for (var pi = particles.length - 1; pi >= 0; pi--) {
      var pt = particles[pi];
      pt.life += dt;
      if (pt.life >= pt.maxLife) { particles.splice(pi, 1); continue; }
      if (pt.kind === 'mist') {
        pt.vy += 20 * dt;
        pt.vx *= Math.max(0.88, 1 - 1.8 * dt);
        pt.x += pt.vx * dt * 0.65;
        pt.y += pt.vy * dt * 0.65;
      } else {
        pt.vy += 75 * dt;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
      }
      var pl = pt.life / pt.maxLife;
      var pa = (pt.kind === 'mist' ? Math.sin(Math.min(1, pl * 4) * Math.PI * 0.5) * (1 - pl) : (1 - pl)) * pt.a;
      ctx.fillStyle = 'rgba(244, 249, 255, ' + Math.max(0, pa).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2); ctx.fill();
    }

    rafId = requestAnimationFrame(renderFrame);
  }

  function start() {
    if (!dead && !document.hidden && !rafId && ensureMounted()) {
      lastTs = 0; lastDraw = 0;
      rafId = requestAnimationFrame(renderFrame);
    }
  }
  function stop() { if (rafId) { cancelAnimationFrame(rafId); rafId = 0; } }
  function onVis() { if (document.hidden) stop(); else start(); }

  loadState();
  document.addEventListener('visibilitychange', onVis);
  start();
  mountTimer = setInterval(function () { if (!dead && !document.hidden && !rafId) start(); }, 1500);

  window.__GG_SNOW_CLEANUP__ = function () {
    dead = true;
    stop();
    if (mountTimer) { clearInterval(mountTimer); mountTimer = null; }
    clearTimeout(saveTimer);
    document.removeEventListener('visibilitychange', onVis);
    window.removeEventListener('pointermove', onDragMove);
    window.removeEventListener('pointerup', releaseDrag);
    window.removeEventListener('pointercancel', releaseDrag);
    delete window.__GG_ADD_SNOW__;
    detach();
  };
})();
