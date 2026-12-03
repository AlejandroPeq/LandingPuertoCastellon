/* =============================================================
   Puerto de Castellón · Smart Port — Landing a pantalla completa
   - Carga de configuración (conf.json)
   - Puerto dibujado con partículas (se ensambla, reacciona al cursor,
     ondas al hacer clic, haz de escaneo, reflejo en el mar)
   - Constelación ambiental con remolino alrededor de los CTA
   - Transición "warp" antes de navegar al visor / aplicaciones
   ============================================================= */
(() => {
  'use strict';

  /* ---------------------------------------------------------------
     Valores por defecto (si conf.json no se puede leer, p. ej. file://)
     --------------------------------------------------------------- */
  const DEFAULTS = {
    site: { title: 'Puerto de Castellón · Smart Port' },
    theme: {
      background: '#050B18', surface: '#0A1630', primary: '#4FF0FF', secondary: '#7B8CFF',
      accent: '#E7C987', success: '#5CFFB0', text: '#E9F1FF', muted: '#8A9BBF'
    },
    links: {
      main: { url: '#', target: '_top' },
      apps: { url: '#', target: '_top' }
    },
    particles: { count: 110, linkDistance: 130, linkOpacity: 0.2, speed: 0.3, size: [0.6, 2.2], mouseRadius: 230, swirl: 0.35 },
    port: {
      gap: 6, spring: 0.05, damping: 0.86, mouseRadius: 130, mouseForce: 3,
      reflection: true, scanInterval: 7, turbineSpeed: 0.9, intro: true
    },
    sea: { rows: 10, spacing: 18, amplitude: 4 },
    ripple: { speed: 750, strength: 3.5 },
    transition: { enabled: true, duration: 1100 }
  };

  /* ---------------------------------------------------------------
     Utilidades
     --------------------------------------------------------------- */
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => Array.from(c.querySelectorAll(s));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (a, b) => a + Math.random() * (b - a);
  const TAU = Math.PI * 2;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function hexToRgb(hex) {
    let h = String(hex).replace('#', '').trim();
    if (h.length === 3) h = h.split('').map((c) => c + c).join('');
    const n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  const rgba = (rgb, a) => `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`;

  function getPath(obj, path) {
    return path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
  }

  function deepMerge(base, extra) {
    if (Array.isArray(extra)) return extra.slice();
    if (extra && typeof extra === 'object') {
      const out = { ...(base && typeof base === 'object' && !Array.isArray(base) ? base : {}) };
      for (const k of Object.keys(extra)) out[k] = deepMerge(out[k], extra[k]);
      return out;
    }
    return extra === undefined ? base : extra;
  }

  /* ---------------------------------------------------------------
     Configuración y contenido
     --------------------------------------------------------------- */
  async function loadConfig() {
    try {
      const res = await fetch('conf.json', { cache: 'no-store' });
      if (!res.ok) throw new Error(res.status);
      return deepMerge(DEFAULTS, await res.json());
    } catch (err) {
      console.warn('[Smart Port] No se pudo leer conf.json (¿abierto con file://?). Se usan los valores por defecto.', err);
      return DEFAULTS;
    }
  }

  function applyTheme(theme) {
    const map = {
      background: '--bg', surface: '--surface', primary: '--primary', secondary: '--secondary',
      accent: '--accent', success: '--success', text: '--text', muted: '--muted'
    };
    for (const [k, v] of Object.entries(map)) if (theme[k]) document.documentElement.style.setProperty(v, theme[k]);
    const meta = $('meta[name="theme-color"]');
    if (meta && theme.background) meta.setAttribute('content', theme.background);
  }

  function setLink(el, link) {
    if (!el || !link) return;
    if (link.url) el.setAttribute('href', link.url);
    const target = link.target || '_top';
    el.setAttribute('target', target);
    if (target === '_blank') el.setAttribute('rel', 'noopener');
  }

  function applyContent(conf) {
    if (conf.site && conf.site.title) document.title = conf.site.title;
    $$('[data-conf]').forEach((el) => {
      const val = getPath(conf, el.dataset.conf);
      if (typeof val === 'string' || typeof val === 'number') el.textContent = val;
    });
    setLink($('#ctaMain'), conf.links.main);
    setLink($('#ctaApps'), conf.links.apps);

    const chips = $('#appsChips');
    const items = conf.links.apps && conf.links.apps.items;
    if (chips && Array.isArray(items)) {
      chips.innerHTML = '';
      items.forEach((txt) => {
        const s = document.createElement('span');
        s.textContent = txt;
        chips.append(s);
      });
    }
  }

  /* ---------------------------------------------------------------
     Geometría del puerto (unidades: 1000 de ancho, línea de agua y=500)
     Dibujo lineal: grúas STS, buque portacontenedores, pilas de
     contenedores, torre de control y aerogenerador.
     Índices de color: 0 primary · 1 secondary · 2 accent · 3 text · 4 success
     --------------------------------------------------------------- */
  function buildGeometry() {
    const segs = [], fills = [], lights = [];
    const line = (pts, c = 0) => { for (let i = 0; i < pts.length - 1; i++) segs.push({ a: pts[i], b: pts[i + 1], c }); };
    const rect = (x, y, w, h, c = 0, d = 0) => {
      line([[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]], c);
      if (d) fills.push({ x, y, w, h, d, c });
    };

    // muelle
    line([[0, 488], [1000, 488]], 0);
    fills.push({ x: 0, y: 489, w: 1000, h: 10, d: 0.25, c: 1 });

    // aerogenerador (torre; las palas se animan aparte)
    line([[104, 488], [110, 150]], 3);

    // pilas de contenedores en el muelle
    [[14, 4], [54, 3], [94, 5], [134, 2], [174, 4]].forEach(([x, n], i) => {
      for (let k = 0; k < n; k++) rect(x, 488 - 16 * (k + 1), 38, 16, (i + k) % 3 === 0 ? 2 : 1, 0.12);
    });

    // grúas portacontenedores
    const crane = (x) => {
      const l = x, r = x + 70;
      line([[l, 488], [l, 300]]);
      line([[r, 488], [r, 300]]);
      line([[l, 400], [r, 400]]);
      line([[l, 488], [r, 400]], 1);
      line([[r, 488], [l, 400]], 1);
      const b0 = x - 70, b1 = x + 250;
      line([[b0, 300], [b1, 300]]);
      line([[b0, 288], [b1 - 12, 288], [b1, 300]]);
      for (let k = b0; k < b1 - 24; k += 26) line([[k, 300], [k + 13, 288], [k + 26, 300]], 1);
      const ax = x + 35;
      line([[l, 288], [ax, 226], [r, 288]]);
      line([[ax, 226], [b1, 296]], 1);
      line([[ax, 226], [b0, 296]], 1);
      const tx = x + 175;
      rect(tx, 300, 20, 8, 2, 0.6);
      line([[tx + 10, 308], [tx + 10, 392]], 3);
      rect(tx - 6, 392, 32, 8, 2, 0.6);
      lights.push({ x: ax, y: 222, c: 2 }, { x: b1, y: 296, c: 0 }, { x: b0, y: 296, c: 0 });
    };
    crane(230);
    crane(520);

    // buque
    line([[310, 452], [880, 452], [920, 436], [898, 500], [332, 500], [310, 452]], 3);
    line([[318, 470], [906, 470]], 1);
    fills.push({ x: 334, y: 456, w: 556, h: 40, d: 0.14, c: 3 });
    const cargo = [0, 1, 2];
    for (let x = 384, j = 0; x < 846; x += 34, j++) {
      const n = 1 + ((j * 7) % 4);
      for (let k = 0; k < n; k++) rect(x, 452 - 14 * (k + 1), 32, 14, cargo[(j + k) % 3], 0.1);
    }
    // puente de mando y chimenea
    rect(328, 372, 46, 80, 3, 0.08);
    line([[332, 386], [370, 386]], 0);
    line([[332, 398], [370, 398]], 0);
    rect(340, 348, 18, 24, 3);
    line([[349, 348], [349, 318]], 3);
    lights.push({ x: 349, y: 314, c: 4 });

    // torre de control
    line([[924, 488], [931, 300]], 3);
    line([[958, 488], [951, 300]], 3);
    for (let y = 470; y > 316; y -= 30) line([[926, y], [955, y - 15]], 1);
    rect(912, 276, 58, 24, 0, 0.35);
    line([[941, 276], [941, 236]], 3);
    lights.push({ x: 941, y: 232, c: 2 });

    return { segs, fills, lights, turbine: { x: 110, y: 146, len: 82 } };
  }

  /* ---------------------------------------------------------------
     Escena
     --------------------------------------------------------------- */
  function initScene(canvas, conf) {
    const ctx = canvas.getContext('2d');
    const T = conf.theme;
    const PAL = [T.primary, T.secondary, T.accent, T.text, T.success].map(hexToRgb);
    const CSS = PAL.map((c) => rgba(c, 1));
    const BASE_ALPHA = [0.9, 0.75, 0.9, 0.55, 0.9];
    const PA = conf.particles, PORT = conf.port, SEA = conf.sea, RIP = conf.ripple;
    const GEO = buildGeometry();

    let W = 0, H = 0, dpr = 1, time = 0, last = performance.now(), introT = 0;
    let L = null;                // layout del puerto
    const mouse = { x: -9999, y: -9999, on: false };
    const ripples = [];
    let vortex = null;           // { x, y, r, c, el }
    let leaving = null;          // { x, y, t0 }
    const sparks = [];
    let sparkAcc = 0;

    // sprites de brillo precalculados
    const sprites = PAL.map((rgb) => {
      const c = document.createElement('canvas');
      c.width = c.height = 64;
      const g = c.getContext('2d');
      const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, rgba(rgb, 1));
      gr.addColorStop(0.22, rgba(rgb, 0.5));
      gr.addColorStop(1, rgba(rgb, 0));
      g.fillStyle = gr;
      g.fillRect(0, 0, 64, 64);
      return c;
    });

    /* ---- partículas del puerto (arrays tipados) ---- */
    let N = 0;
    let hx, hy, px, py, vx, vy, col, kind, delay;

    function computeLayout() {
      const mobile = W < 760;
      const area = mobile
        ? { x: W * 0.03, w: W * 0.94, base: H * 0.82, h: H * 0.19 }
        : { x: W * 0.36, w: W * 0.6, base: H * 0.82, h: H * 0.62 };
      const s = Math.min(area.w / 1000, area.h / 440);
      const ox = mobile ? area.x + (area.w - 1000 * s) / 2 : area.x + area.w - 1000 * s;
      const oy = area.base - 500 * s;
      const gap = PORT.gap * (mobile ? 0.75 : 1) * clamp(Math.sqrt(s / 0.75), 0.75, 1.15);
      return { s, ox, oy, base: area.base, gap, mobile };
    }

    const toScreen = (u, v) => [L.ox + u * L.s, L.oy + v * L.s];

    function buildShape(intro) {
      const pts = [];
      const seen = new Set();
      const q = L.gap * 0.65;
      const add = (x, y, c, k) => {
        const key = Math.round(x / q) + ',' + Math.round(y / q);
        if (seen.has(key)) return;
        seen.add(key);
        pts.push([x, y, c, k]);
      };
      for (const sg of GEO.segs) {
        const [ax, ay] = toScreen(sg.a[0], sg.a[1]);
        const [bx, by] = toScreen(sg.b[0], sg.b[1]);
        const n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / L.gap));
        for (let i = 0; i <= n; i++) add(lerp(ax, bx, i / n), lerp(ay, by, i / n), sg.c, 0);
      }
      for (const f of GEO.fills) {
        const [fx, fy] = toScreen(f.x, f.y);
        const fw = f.w * L.s, fh = f.h * L.s;
        const n = Math.round(((fw * fh) / (L.gap * L.gap)) * f.d);
        for (let i = 0; i < n; i++) add(fx + Math.random() * fw, fy + Math.random() * fh, f.c, 1);
      }
      for (const lt of GEO.lights) {
        const [x, y] = toScreen(lt.x, lt.y);
        pts.push([x, y, lt.c, 2]);
      }
      pts.sort((a, b) => a[2] - b[2] || a[3] - b[3]);

      const old = N ? { px, py, vx, vy, N } : null;
      N = pts.length;
      hx = new Float32Array(N); hy = new Float32Array(N);
      px = new Float32Array(N); py = new Float32Array(N);
      vx = new Float32Array(N); vy = new Float32Array(N);
      col = new Uint8Array(N); kind = new Uint8Array(N); delay = new Float32Array(N);

      const width = 1000 * L.s;
      for (let i = 0; i < N; i++) {
        const [x, y, c, k] = pts[i];
        hx[i] = x; hy[i] = y; col[i] = c; kind[i] = k;
        if (intro) {
          // nacen en el mar y ascienden en barrido de izquierda a derecha
          px[i] = x + rand(-120, 120);
          py[i] = H + rand(10, 260);
          delay[i] = ((x - L.ox) / width) * 1.1 + rand(0, 0.5);
        } else if (old && i < old.N) {
          px[i] = old.px[i]; py[i] = old.py[i]; vx[i] = old.vx[i]; vy[i] = old.vy[i];
        } else {
          px[i] = x; py[i] = y;
        }
      }
    }

    /* ---- constelación ambiental ---- */
    const amb = [];
    function buildAmbient() {
      const n = Math.round(PA.count * (W < 760 ? 0.5 : 1));
      while (amb.length < n) {
        const a = rand(0, TAU), sp = rand(0.3, 1) * PA.speed * 60;
        const r = Math.random();
        amb.push({
          x: rand(0, W), y: rand(0, H * 0.85),
          bvx: Math.cos(a) * sp, bvy: Math.sin(a) * sp, vx: 0, vy: 0,
          s: rand(PA.size[0], PA.size[1]),
          c: r < 0.65 ? 0 : r < 0.88 ? 1 : 2,
          ph: rand(0, TAU)
        });
      }
      amb.length = n;
    }

    /* ---- actualización ---- */
    function update(dt) {
      const k = dt * 60;

      // ondas
      for (let i = ripples.length - 1; i >= 0; i--) {
        const r = ripples[i];
        r.r += RIP.speed * dt;
        r.s *= Math.pow(0.975, k);
        if (r.r > Math.hypot(W, H) || r.s < 0.05) ripples.splice(i, 1);
      }

      // puerto
      const spring = PORT.spring;
      const damp = Math.pow(PORT.damping, k);
      const MR = PORT.mouseRadius, MR2 = MR * MR, MF = PORT.mouseForce;
      const since = time - introT;
      for (let i = 0; i < N; i++) {
        let ax = 0, ay = 0;
        const x = px[i], y = py[i];
        if (leaving) {
          const dx = x - leaving.x, dy = y - leaving.y, d = Math.hypot(dx, dy) || 1;
          const f = 0.9 + (time - leaving.t0) * 3;
          vx[i] = (vx[i] + (dx / d) * f * k) * 1.01;
          vy[i] = (vy[i] + (dy / d) * f * k) * 1.01;
          px[i] += vx[i] * k;
          py[i] += vy[i] * k;
          continue;
        }
        if (since > delay[i]) {
          ax = (hx[i] - x) * spring;
          ay = (hy[i] - y) * spring;
        } else {
          ay = -0.05;
        }
        ax += Math.sin(time * 1.3 + i * 0.7) * 0.015;
        ay += Math.cos(time * 1.1 + i * 0.3) * 0.015;
        if (mouse.on) {
          const dx = x - mouse.x, dy = y - mouse.y, d2 = dx * dx + dy * dy;
          if (d2 < MR2 && d2 > 0.5) {
            const d = Math.sqrt(d2);
            let f = 1 - d / MR;
            f = f * f * MF;
            ax += (dx / d) * f;
            ay += (dy / d) * f;
          }
        }
        for (const r of ripples) {
          const dx = x - r.x, dy = y - r.y, d = Math.hypot(dx, dy) || 1;
          const dd = Math.abs(d - r.r);
          if (dd < 44) {
            const f = (1 - dd / 44) * r.s;
            ax += (dx / d) * f;
            ay += (dy / d) * f;
          }
        }
        vx[i] = (vx[i] + ax * k) * damp;
        vy[i] = (vy[i] + ay * k) * damp;
        px[i] += vx[i] * k;
        py[i] += vy[i] * k;
      }

      // constelación
      const AR = PA.mouseRadius;
      for (const p of amb) {
        if (leaving) {
          const dx = p.x - leaving.x, dy = p.y - leaving.y, d = Math.hypot(dx, dy) || 1;
          const f = 1.2 + (time - leaving.t0) * 4;
          p.vx += (dx / d) * f * k * 8;
          p.vy += (dy / d) * f * k * 8;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          continue;
        }
        p.vx = lerp(p.vx, p.bvx, Math.min(1, 0.02 * k));
        p.vy = lerp(p.vy, p.bvy, Math.min(1, 0.02 * k));

        if (vortex) {
          // remolino: órbita elíptica alrededor de todo el CTA
          const dx = p.x - vortex.x, dy = p.y - vortex.y, d = Math.hypot(dx, dy) || 1;
          if (d < 650) {
            const w = 1 - d / 650;
            const ex = dx / vortex.rx, ey = dy / vortex.ry;
            const e = Math.hypot(ex, ey) || 1;
            const radial = (1 - e) * 220 * w;
            const tang = 170 * (0.4 + w);
            const tx = -ey / e * vortex.rx, ty = ex / e * vortex.ry;
            const tl = Math.hypot(tx, ty) || 1;
            p.vx += ((dx / d) * radial + (tx / tl) * tang - p.vx * 0.6) * 0.05 * k;
            p.vy += ((dy / d) * radial + (ty / tl) * tang - p.vy * 0.6) * 0.05 * k;
          }
        } else if (mouse.on) {
          // el cursor atrae con un giro suave
          const dx = p.x - mouse.x, dy = p.y - mouse.y, d = Math.hypot(dx, dy) || 1;
          if (d < AR) {
            const w = 1 - d / AR;
            p.vx += (-(dy / d) * PA.swirl * 60 * w - (dx / d) * 18 * w) * 0.05 * k;
            p.vy += ((dx / d) * PA.swirl * 60 * w - (dy / d) * 18 * w) * 0.05 * k;
          }
        }
        for (const r of ripples) {
          const dx = p.x - r.x, dy = p.y - r.y, d = Math.hypot(dx, dy) || 1;
          const dd = Math.abs(d - r.r);
          if (dd < 60) {
            const f = (1 - dd / 60) * r.s * 40;
            p.vx += (dx / d) * f * 0.05 * k;
            p.vy += (dy / d) * f * 0.05 * k;
          }
        }
        const sp = Math.hypot(p.vx, p.vy), max = vortex ? 420 : 260;
        if (sp > max) { p.vx *= max / sp; p.vy *= max / sp; }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.x < -30) p.x = W + 30; else if (p.x > W + 30) p.x = -30;
        if (p.y < -30) p.y = H + 30; else if (p.y > H + 30) p.y = -30;
        p.ph += dt * 2;
      }

      // chispas que brotan del núcleo del CTA y orbitan el botón
      if (vortex && !leaving) {
        sparkAcc += dt * 70;
        while (sparkAcc > 1 && sparks.length < 160) {
          sparkAcc -= 1;
          sparks.push({
            a: rand(0, TAU), sp: rand(1.4, 2.6) * (Math.random() < 0.85 ? 1 : -1),
            off: rand(-14, 26), grow: 0, life: rand(1.6, 3.2), age: 0,
            c: Math.random() < 0.75 ? vortex.c : (vortex.c === 0 ? 2 : 0),
            free: false, x: vortex.x, y: vortex.y, vx: 0, vy: 0
          });
        }
      }
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.age += dt;
        if (s.free || !vortex || leaving) {
          if (!s.free) {
            s.free = true;
            const ang = Math.atan2(s.y - s.cy, s.x - s.cx) || rand(0, TAU);
            const v = rand(80, 220) * (leaving ? 4 : 1);
            s.vx = Math.cos(ang) * v + -Math.sin(s.a) * s.sp * 60;
            s.vy = Math.sin(ang) * v + Math.cos(s.a) * s.sp * 30;
            s.life = Math.min(s.life, s.age + 0.9);
          }
          s.x += s.vx * dt;
          s.y += s.vy * dt;
          s.vx *= 0.97;
          s.vy *= 0.97;
        } else {
          s.grow = Math.min(1, s.grow + dt * 2.2);
          s.a += s.sp * dt;
          s.cx = vortex.x;
          s.cy = vortex.y;
          s.px = s.x;
          s.py = s.y;
          s.x = vortex.x + Math.cos(s.a) * (vortex.rx + s.off) * s.grow;
          s.y = vortex.y + Math.sin(s.a) * (vortex.ry + s.off * 0.5) * s.grow;
        }
        if (s.age > s.life) sparks.splice(i, 1);
      }
    }

    function drawSparks() {
      for (const s of sparks) {
        const fade = clamp(Math.min(s.age * 3, (s.life - s.age) * 1.5), 0, 1);
        if (fade <= 0) continue;
        ctx.globalAlpha = fade * 0.9;
        ctx.drawImage(sprites[s.c], s.x - 6, s.y - 6, 12, 12);
        if (s.px != null) {
          ctx.strokeStyle = rgba(PAL[s.c], (fade * 0.5).toFixed(3));
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(s.px, s.py);
          ctx.lineTo(s.x, s.y);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
    }

    /* ---- render ---- */
    function drawSea() {
      const base = L.base;
      const fade = leaving ? clamp(1 - (time - leaving.t0) * 2, 0, 1) : 1;
      if (fade <= 0) return;

      // horizonte
      const g = ctx.createLinearGradient(0, 0, W, 0);
      g.addColorStop(0, rgba(PAL[0], 0));
      g.addColorStop(0.5, rgba(PAL[0], 0.55 * fade));
      g.addColorStop(1, rgba(PAL[0], 0));
      ctx.fillStyle = g;
      ctx.fillRect(0, base, W, 1);

      ctx.fillStyle = CSS[0];
      const rows = SEA.rows;
      for (let r = 0; r < rows; r++) {
        const depth = (r + 1) / rows;
        const y0 = base + Math.pow(depth, 1.5) * (H - base) * 0.96 + 4;
        const spacing = SEA.spacing * (0.55 + depth * 1.1);
        const amp = SEA.amplitude * (0.4 + depth * 1.6);
        const size = 0.8 + depth * 1.5;
        const baseA = (0.07 + depth * 0.22) * fade;
        const shift = (time * 14 * (0.4 + depth)) % spacing;
        for (let x = -spacing + shift; x < W + spacing; x += spacing) {
          let y = y0 + Math.sin(x * 0.011 / (0.5 + depth) + time * 1.1 + r * 0.9) * amp;
          let a = baseA;
          if (mouse.on && !leaving) {
            const dx = x - mouse.x, dy = y0 - mouse.y, d = Math.hypot(dx, dy);
            if (d < 240) {
              const w = 1 - d / 240;
              y += Math.sin(d * 0.07 - time * 6) * w * 9 * (0.5 + depth);
              a += w * 0.35;
            }
          }
          for (const rp of ripples) {
            const d = Math.hypot(x - rp.x, y0 - rp.y), dd = d - rp.r;
            if (Math.abs(dd) < 70) {
              const w = 1 - Math.abs(dd) / 70;
              y += Math.sin(dd * 0.12) * rp.s * 4 * w;
              a += w * 0.3 * Math.min(1, rp.s);
            }
          }
          ctx.globalAlpha = Math.min(1, a);
          ctx.fillRect(x - size / 2, y - size / 2, size, size);
        }
      }
      ctx.globalAlpha = 1;
    }

    function drawReflection() {
      if (!PORT.reflection || leaving) return;
      const base = L.base, span = H - base + 1;
      let cur = -1;
      for (let i = 0; i < N; i += 2) {
        if (kind[i] === 1) continue;
        const ry = base + (base - py[i]) * 0.55;
        if (ry <= base || ry > H) continue;
        if (col[i] !== cur) { cur = col[i]; ctx.fillStyle = CSS[cur]; }
        const rx = px[i] + Math.sin(ry * 0.08 + time * 2.2) * 3 * ((ry - base) / span + 0.3);
        ctx.globalAlpha = 0.13 * (1 - (ry - base) / span);
        ctx.fillRect(rx, ry, 1.4, 1.4);
      }
      ctx.globalAlpha = 1;
    }

    function scanX() {
      const I = PORT.scanInterval;
      const w = 1000 * L.s;
      return L.ox - 120 + ((time % I) / I) * (w + 240);
    }

    function drawScan(bx) {
      if (leaving || bx < L.ox || bx > L.ox + 1000 * L.s) return;
      const top = L.oy + 200 * L.s, bot = L.base;
      const g = ctx.createLinearGradient(bx - 70, 0, bx + 4, 0);
      g.addColorStop(0, rgba(PAL[0], 0));
      g.addColorStop(1, rgba(PAL[0], 0.07));
      ctx.fillStyle = g;
      ctx.fillRect(bx - 70, top, 74, bot - top);
      const v = ctx.createLinearGradient(0, top, 0, bot);
      v.addColorStop(0, rgba(PAL[0], 0));
      v.addColorStop(0.5, rgba(PAL[0], 0.5));
      v.addColorStop(1, rgba(PAL[0], 0.15));
      ctx.fillStyle = v;
      ctx.fillRect(bx, top, 1, bot - top);
    }

    function drawPort(bx) {
      const since = time - introT;
      let cur = -1;
      for (let i = 0; i < N; i++) {
        const x = px[i], y = py[i];
        const k = kind[i];
        if (k === 2) continue;
        if (col[i] !== cur) { cur = col[i]; ctx.fillStyle = CSS[cur]; }
        const db = Math.abs(x - bx);
        const boost = db < 70 ? 1 - db / 70 : 0;
        const disp = Math.min(1, Math.hypot(x - hx[i], y - hy[i]) / 45);
        const tw = 0.78 + 0.22 * Math.sin(time * 2 + i);
        let a = (k === 1 ? 0.32 : BASE_ALPHA[cur]) * tw + boost * 0.6 + disp * 0.35;
        if (since < delay[i]) a *= 0.35;
        const sz = (k === 1 ? 1.1 : 1.6) * (1 + boost * 0.9 + disp * 0.6);
        ctx.globalAlpha = Math.min(1, a);
        ctx.fillRect(x - sz / 2, y - sz / 2, sz, sz);
        if (boost > 0.75 && k === 0 && (i & 3) === 0) {
          ctx.globalAlpha = boost * 0.5;
          ctx.drawImage(sprites[cur], x - 7, y - 7, 14, 14);
        }
      }
      // luces de balizamiento
      for (let i = 0; i < N; i++) {
        if (kind[i] !== 2) continue;
        const pulse = 0.55 + 0.45 * Math.sin(time * 3 + i * 1.7);
        const sz = 22 * pulse + 8;
        ctx.globalAlpha = 0.9;
        ctx.drawImage(sprites[col[i]], px[i] - sz / 2, py[i] - sz / 2, sz, sz);
        ctx.fillStyle = '#fff';
        ctx.fillRect(px[i] - 1, py[i] - 1, 2, 2);
      }
      ctx.globalAlpha = 1;
    }

    function drawTurbine() {
      if (leaving) return;
      const [cx, cy] = toScreen(GEO.turbine.x, GEO.turbine.y);
      const len = GEO.turbine.len * L.s;
      const appear = clamp((time - introT - 0.4) * 1.2, 0, 1);
      const a0 = time * PORT.turbineSpeed;
      ctx.fillStyle = CSS[3];
      for (let b = 0; b < 3; b++) {
        const ang = a0 + (b * TAU) / 3;
        const n = Math.max(4, Math.round(len / L.gap));
        for (let i = 1; i <= n; i++) {
          const r = (i / n) * len;
          ctx.globalAlpha = (0.85 - (i / n) * 0.35) * appear;
          ctx.fillRect(cx + Math.cos(ang) * r - 0.8, cy + Math.sin(ang) * r - 0.8, 1.6, 1.6);
        }
      }
      ctx.globalAlpha = appear;
      ctx.drawImage(sprites[4], cx - 12, cy - 12, 24, 24);
      ctx.globalAlpha = 1;
    }

    function drawAmbient() {
      const LD = PA.linkDistance, LD2 = LD * LD;
      ctx.lineWidth = 0.7;
      if (!leaving) {
        for (let i = 0; i < amb.length; i++) {
          const a = amb[i];
          for (let j = i + 1; j < amb.length; j++) {
            const b = amb[j];
            const dx = a.x - b.x, dy = a.y - b.y, d2 = dx * dx + dy * dy;
            if (d2 < LD2) {
              ctx.strokeStyle = rgba(PAL[a.c], ((1 - Math.sqrt(d2) / LD) * PA.linkOpacity).toFixed(3));
              ctx.beginPath();
              ctx.moveTo(a.x, a.y);
              ctx.lineTo(b.x, b.y);
              ctx.stroke();
            }
          }
        }

        // haces de energía hacia el cursor o el CTA
        const focus = vortex || (mouse.on ? { x: mouse.x, y: mouse.y, c: 2 } : null);
        if (focus) {
          const R = vortex ? 260 : PA.mouseRadius;
          for (const p of amb) {
            const dx = p.x - focus.x, dy = p.y - focus.y, d = Math.hypot(dx, dy);
            if (d < R) {
              ctx.strokeStyle = rgba(PAL[focus.c], ((1 - d / R) * (vortex ? 0.55 : 0.4)).toFixed(3));
              ctx.beginPath();
              ctx.moveTo(p.x, p.y);
              ctx.lineTo(focus.x, focus.y);
              ctx.stroke();
            }
          }
        }
      }

      for (const p of amb) {
        const tw = 0.65 + Math.sin(p.ph) * 0.35;
        if (leaving) {
          ctx.strokeStyle = rgba(PAL[p.c], 0.8);
          ctx.lineWidth = p.s;
          ctx.beginPath();
          ctx.moveTo(p.x - p.vx * 0.05, p.y - p.vy * 0.05);
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
          continue;
        }
        if (p.s > 1.5) {
          ctx.globalAlpha = 0.5 * tw;
          ctx.drawImage(sprites[p.c], p.x - p.s * 5, p.y - p.s * 5, p.s * 10, p.s * 10);
        }
        ctx.globalAlpha = 0.9 * tw;
        ctx.fillStyle = CSS[p.c];
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.s, 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    function drawWarpStreaks() {
      // estelas del puerto en la salida, agrupadas por color
      const t = time - leaving.t0;
      ctx.lineWidth = 1.2;
      for (let c = 0; c < PAL.length; c++) {
        ctx.strokeStyle = rgba(PAL[c], clamp(0.9 - t * 0.6, 0, 0.9));
        ctx.beginPath();
        for (let i = 0; i < N; i++) {
          if (col[i] !== c) continue;
          ctx.moveTo(px[i] - vx[i] * 3, py[i] - vy[i] * 3);
          ctx.lineTo(px[i], py[i]);
        }
        ctx.stroke();
      }
    }

    function drawRipples() {
      for (const r of ripples) {
        ctx.strokeStyle = rgba(PAL[r.c], Math.min(0.5, r.s * 0.18).toFixed(3));
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.r, 0, TAU);
        ctx.stroke();
        if (r.r > 18) {
          ctx.strokeStyle = rgba(PAL[r.c], Math.min(0.25, r.s * 0.08).toFixed(3));
          ctx.beginPath();
          ctx.arc(r.x, r.y, r.r * 0.82, 0, TAU);
          ctx.stroke();
        }
      }
    }

    function render() {
      ctx.clearRect(0, 0, W, H);
      const bx = scanX();
      drawSea();
      drawReflection();
      drawScan(bx);
      if (leaving) drawWarpStreaks();
      else drawPort(bx);
      drawTurbine();
      drawAmbient();
      drawSparks();
      drawRipples();
    }

    /* ---- ciclo ---- */
    function frame(now) {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      time += dt;
      update(dt);
      render();
      requestAnimationFrame(frame);
    }

    function resize(first) {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = window.innerWidth;
      H = window.innerHeight;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      L = computeLayout();
      buildShape(first === true && PORT.intro && !reducedMotion);
      buildAmbient();
      if (vortex && vortex.el) setVortex(vortex.el, vortex.c);
    }

    /* ---- API pública ---- */
    function addRipple(x, y, c = 0, strength = RIP.strength) {
      ripples.push({ x, y, r: 0, s: strength, c });
      if (ripples.length > 8) ripples.shift();
    }

    function setVortex(el, c = 0) {
      if (!el) { vortex = null; return; }
      const r = el.getBoundingClientRect();
      vortex = {
        x: r.left + r.width / 2, y: r.top + r.height / 2,
        rx: r.width / 2 + 34, ry: r.height / 2 + 26, c, el
      };
    }

    function warp(x, y) {
      leaving = { x, y, t0: time };
      for (let i = 0; i < N; i++) { vx[i] *= 0.3; vy[i] *= 0.3; }
    }

    function reset() {
      leaving = null;
      vortex = null;
      introT = time;
      N = 0;
      buildShape(PORT.intro && !reducedMotion);
      amb.length = 0;
      buildAmbient();
    }

    window.addEventListener('pointermove', (e) => {
      mouse.x = e.clientX;
      mouse.y = e.clientY;
      mouse.on = true;
    }, { passive: true });
    document.documentElement.addEventListener('pointerleave', () => { mouse.on = false; });
    window.addEventListener('blur', () => { mouse.on = false; });

    let rt;
    window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(resize, 120); });

    resize(true);
    requestAnimationFrame(frame);

    return { addRipple, setVortex, warp, reset };
  }

  /* ---------------------------------------------------------------
     Navegación (pensada para ejecutarse dentro de un iframe de Hub)
     --------------------------------------------------------------- */
  function navigate(url, target) {
    try {
      if (target === '_blank') { window.open(url, '_blank', 'noopener'); return; }
      if (target === '_top' && window.top) { window.top.location.href = url; return; }
      if (target === '_parent' && window.parent) { window.parent.location.href = url; return; }
    } catch (e) {
      /* iframe sin permiso de navegación superior: se abre en este marco */
    }
    window.location.href = url;
  }

  /* ---------------------------------------------------------------
     Interacciones de interfaz
     --------------------------------------------------------------- */
  function initUI(scene, conf) {
    const main = $('#ctaMain');
    const apps = $('#ctaApps');
    const warpEl = $('#warp');
    const hint = $('#hint');
    let interacted = false;

    // efecto magnético en los CTA
    const magnets = $$('[data-magnetic]');
    window.addEventListener('pointermove', (e) => {
      for (const el of magnets) {
        const r = el.getBoundingClientRect();
        const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        const dx = e.clientX - cx, dy = e.clientY - cy;
        const reach = Math.max(r.width, r.height) * 0.75 + 60;
        const pull = el.dataset.magnetic === 'soft' ? 0.06 : 0.16;
        const near = Math.hypot(dx, dy) < reach;
        el.style.setProperty('--tx', near ? (dx * pull).toFixed(1) + 'px' : '0px');
        el.style.setProperty('--ty', near ? (dy * pull).toFixed(1) + 'px' : '0px');
      }
    }, { passive: true });

    // remolino de partículas al pasar por encima
    const bindVortex = (el, c) => {
      el.addEventListener('pointerenter', () => scene.setVortex(el, c));
      el.addEventListener('focus', () => scene.setVortex(el, c));
      el.addEventListener('pointerleave', () => scene.setVortex(null));
      el.addEventListener('blur', () => scene.setVortex(null));
    };
    bindVortex(main, 0);
    bindVortex(apps, 2);

    // ondas al hacer clic en cualquier punto libre
    window.addEventListener('pointerdown', (e) => {
      if (e.target.closest('a')) return;
      scene.addRipple(e.clientX, e.clientY, Math.random() < 0.75 ? 0 : 2);
      if (!interacted && hint) { interacted = true; hint.classList.add('is-faded'); }
    });

    // salida con transición warp
    let busy = false;
    const go = (el, color) => (e) => {
      if (e.button > 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
      const url = el.getAttribute('href');
      if (!url || url === '#') { e.preventDefault(); return; }
      if (!conf.transition.enabled || reducedMotion) return; // navegación nativa del enlace
      e.preventDefault();
      if (busy) return;
      busy = true;
      const target = el.getAttribute('target') || '_top';
      const r = (el.querySelector('.portal__core, .apps__orbit') || el).getBoundingClientRect();
      const x = r.left + r.width / 2, y = r.top + r.height / 2;
      warpEl.style.setProperty('--wx', x + 'px');
      warpEl.style.setProperty('--wy', y + 'px');
      scene.addRipple(x, y, color, 6);
      scene.warp(x, y);
      document.body.classList.add('is-leaving');
      setTimeout(() => {
        navigate(url, target);
        if (target === '_blank') setTimeout(restore, 400);
      }, conf.transition.duration);
    };
    main.addEventListener('click', go(main, 0));
    apps.addEventListener('click', go(apps, 2));

    function restore() {
      busy = false;
      document.body.classList.remove('is-leaving');
      scene.reset();
    }
    // al volver con el botón "atrás" (bfcache)
    window.addEventListener('pageshow', (e) => { if (e.persisted) restore(); });
  }

  /* ---------------------------------------------------------------
     Arranque
     --------------------------------------------------------------- */
  async function boot() {
    const conf = await loadConfig();
    window.SMART_PORT_CONFIG = conf;
    applyTheme(conf.theme);
    applyContent(conf);
    const scene = initScene($('#scene'), conf);
    initUI(scene, conf);
    requestAnimationFrame(() => document.body.classList.add('is-ready'));
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
