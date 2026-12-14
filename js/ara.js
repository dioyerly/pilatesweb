// Ara Trainer · interacciones de la portada
(function () {
  const root = document.documentElement;
  root.classList.add('js');
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const desktop = window.matchMedia('(min-width: 861px)');
  const finePointer = window.matchMedia('(pointer: fine)').matches;
  const tr = (k, fb) => (typeof t === 'function' ? t(k) : fb);
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => Array.from(c.querySelectorAll(s));
  const clamp = (v, a, b) => Math.min(Math.max(v, a), b);

  /* ── aparición (solo arriba) ── */
  const rvObs = new IntersectionObserver(entries => {
    entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); rvObs.unobserve(e.target); } });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });
  $$('.rv').forEach(el => {
    const sibs = $$(':scope > .rv', el.parentElement);
    const i = sibs.indexOf(el);
    if (i > 0) el.style.setProperty('--d', Math.min(i * 0.08, 0.5) + 's');
    rvObs.observe(el);
  });

  /* ── títulos: palabras que suben ── */
  function splitWords(el) {
    const walk = node => {
      Array.from(node.childNodes).forEach(n => {
        if (n.nodeType === 3) {
          const parts = n.textContent.split(/(\s+)/);
          const frag = document.createDocumentFragment();
          parts.forEach(p => {
            if (!p) return;
            if (/^\s+$/.test(p)) { frag.appendChild(document.createTextNode(p)); return; }
            const m = document.createElement('span'); m.className = 'wm';
            const w = document.createElement('span'); w.textContent = p; m.appendChild(w);
            frag.appendChild(m);
          });
          n.replaceWith(frag);
        } else if (n.nodeType === 1 && !n.classList.contains('wm')) walk(n);
      });
    };
    walk(el);
    $$('.wm', el).forEach((m, i) => m.style.setProperty('--i', i));
  }
  const wrObs = new IntersectionObserver(entries => {
    entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); wrObs.unobserve(e.target); } });
  }, { threshold: 0.3 });
  $$('.wr').forEach(el => { splitWords(el); wrObs.observe(el); });

  /* ── texto que se ilumina al leer ── */
  function splitLit(el) {
    const walk = node => {
      Array.from(node.childNodes).forEach(n => {
        if (n.nodeType === 3) {
          const frag = document.createDocumentFragment();
          n.textContent.split(/(\s+)/).forEach(p => {
            if (!p) return;
            if (/^\s+$/.test(p)) { frag.appendChild(document.createTextNode(p)); return; }
            const w = document.createElement('span'); w.className = 'w'; w.textContent = p; frag.appendChild(w);
          });
          n.replaceWith(frag);
        } else if (n.nodeType === 1 && !n.classList.contains('w')) walk(n);
      });
    };
    walk(el);
  }
  const lits = $$('.lit');
  lits.forEach(splitLit);

  // al cambiar de idioma se vuelve a preparar el texto
  if (typeof window.applyLang === 'function') {
    const orig = window.applyLang;
    window.applyLang = function (lang) {
      orig(lang);
      $$('.wr').forEach(el => splitWords(el));
      lits.forEach(splitLit);
      onScroll();
    };
  }

  /* ── scroll: nav, progreso, parallax, banda, credenciales, texto, franja ── */
  const nav = $('#nav');
  const hero = $('.hero');
  const band = $('.band');
  const cred = $('#credenciales');
  const sobre = $('#sobre');
  const marq = $('#marq');
  let lastY = window.scrollY, ticking = false;

  function onScroll() {
    const y = window.scrollY;
    const vh = window.innerHeight;
    const max = document.documentElement.scrollHeight - vh;
    root.style.setProperty('--sp', max > 0 ? (y / max).toFixed(4) : 0);
    nav.classList.toggle('scrolled', y > 30);
    const menuOpen = !$('#mmenu').hidden;
    nav.classList.toggle('hide', !menuOpen && y > lastY && y > vh * 0.8);
    lastY = y;

    if (!reduce) {
      hero.style.setProperty('--hp', clamp(y / (hero.offsetHeight || vh), 0, 1).toFixed(3));
      const r = band.getBoundingClientRect();
      band.style.setProperty('--bp', clamp(-r.top / ((band.offsetHeight - vh) * 0.75), 0, 1).toFixed(3));
    }

    // credenciales: la rueda gira con el scroll
    const cr = cred.getBoundingClientRect();
    const cp = clamp(-cr.top / (cred.offsetHeight - vh), 0, 1);
    layoutOrbit(cp);

    // texto que se ilumina
    const sr = sobre.getBoundingClientRect();
    const lp = clamp((vh * 0.85 - sr.top) / (sr.height * 0.75), 0, 1);
    lits.forEach(el => {
      const ws = $$('.w', el);
      const lim = reduce ? ws.length : Math.round(ws.length * lp * 1.15);
      ws.forEach((w, i) => w.classList.toggle('on', i < lim));
    });
    $$('.facts li').forEach((li, i) => li.classList.toggle('in', lp > 0.35 + i * 0.12));

    // franja: se desliza según el scroll
    if (marq && !reduce) {
      const mr = marq.getBoundingClientRect();
      marq.style.setProperty('--mx2', (-(vh - mr.top) * 0.45) + 'px');
    }
    ticking = false;
  }
  window.addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
  window.addEventListener('resize', () => { sizeOrbit(); onScroll(); });

  /* ── videos: cargar al acercarse, pausar fuera de pantalla ── */
  function loadVideo(v) {
    if (v.dataset.src && !v.src) {
      const m = v.dataset.srcM && window.innerWidth < 861;
      if (m && v.dataset.posterM) v.poster = v.dataset.posterM;
      v.src = m ? v.dataset.srcM : v.dataset.src; v.load();
    }
  }
  const play = v => { loadVideo(v); const p = v.play(); if (p) p.catch(() => {}); };
  const vidObs = new IntersectionObserver(entries => {
    entries.forEach(e => { if (e.isIntersecting) play(e.target); else e.target.pause(); });
  }, { rootMargin: '200px 0px', threshold: 0.01 });
  ['.band-video', '.arch-video'].forEach(s => { const v = $(s); if (v) vidObs.observe(v); });

  /* ── la clase: arcos ── */
  const arcs = $$('.arc');
  const copies = $$('.arc-copy');
  const bars = $$('.arc-bars i');
  const arcsBox = $('#arcs');
  let cur = 0, elapsed = 0, last = performance.now(), paused = false, inView = false;
  const DUR = 7000;

  function setArc(i, fromScroll) {
    cur = (i + arcs.length) % arcs.length;
    arcs.forEach((a, k) => {
      a.classList.toggle('is-on', k === cur);
      const v = $('video', a);
      if (k === cur && inView) play(v);
      else if (desktop.matches) v.pause();
    });
    copies.forEach((c, k) => c.classList.toggle('is-on', k === cur));
    bars.forEach((b, k) => { b.classList.toggle('done', k < cur); $('b', b).style.transform = k < cur ? 'scaleX(1)' : 'scaleX(0)'; });
    if (!desktop.matches && !fromScroll) {
      const a = arcs[cur];
      arcsBox.scrollTo({ left: a.offsetLeft - (arcsBox.clientWidth - a.offsetWidth) / 2, behavior: 'smooth' });
    }
    elapsed = 0;
  }
  function tick(now) {
    const dt = now - last; last = now;
    if (inView && !paused && !reduce && !document.hidden) {
      elapsed += dt;
      const k = clamp(elapsed / DUR, 0, 1);
      const b = bars[cur] && $('b', bars[cur]);
      if (b) b.style.transform = `scaleX(${k})`;
      if (k >= 1) setArc(cur + 1);
    }
    requestAnimationFrame(tick);
  }
  arcs.forEach((a, k) => a.addEventListener('click', () => setArc(k)));
  $('#arcPrev').addEventListener('click', () => setArc(cur - 1));
  $('#arcNext').addEventListener('click', () => setArc(cur + 1));
  const wrapArcs = $('.arcs-wrap');
  wrapArcs.addEventListener('mouseenter', () => { if (finePointer) paused = true; });
  wrapArcs.addEventListener('mouseleave', () => { paused = false; });
  new IntersectionObserver(es => es.forEach(e => {
    inView = e.isIntersecting;
    if (inView) play($('video', arcs[cur])); else arcs.forEach(a => $('video', a).pause());
  }), { threshold: 0.25 }).observe(wrapArcs);
  // en el celular: el arco centrado es el activo
  let scrollT;
  arcsBox.addEventListener('scroll', () => {
    if (desktop.matches) return;
    clearTimeout(scrollT);
    scrollT = setTimeout(() => {
      const mid = arcsBox.scrollLeft + arcsBox.clientWidth / 2;
      let best = 0, bd = 1e9;
      arcs.forEach((a, k) => { const d = Math.abs(a.offsetLeft + a.offsetWidth / 2 - mid); if (d < bd) { bd = d; best = k; } });
      if (best !== cur) setArc(best, true);
    }, 90);
  }, { passive: true });
  setArc(0, true);
  requestAnimationFrame(tick);

  /* ── credenciales: rueda en arco ── */
  const orbit = $('#orbit');
  const certs = $$('.cert', orbit);
  const cap = $('.orbit-cap', orbit);
  const credTitle = $('#credTitle'), credSub = $('#credSub');
  let O = { w: 200, h: 260, R: 860, step: 17, cx: 0, top: 10 };
  let topIdx = -1;
  function sizeOrbit() {
    const W = orbit.clientWidth || window.innerWidth;
    const H = orbit.clientHeight || 500;
    const mobile = W < 700;
    const h = clamp(H * (mobile ? 0.5 : 0.56), 170, 290);
    const w = Math.round(h * 0.77);
    const R = mobile ? Math.max(W * 1.15, 440) : clamp(W * 0.62, 620, 1000);
    const step = ((w + (mobile ? 26 : 46)) / R) * 57.3;
    O = { w, h: Math.round(h), R, step, cx: W / 2, top: Math.round(H * 0.05 + h * 0.15) };
    orbit.style.setProperty('--cw', w + 'px');
    orbit.style.setProperty('--ch', O.h + 'px');
    cap.style.top = (O.top + O.h * 1.13 + 18) + 'px';
  }
  function layoutOrbit(p) {
    const n = certs.length;
    const c = reduce ? 0 : p * (n - 1);
    let best = 0, bd = 1e9;
    certs.forEach((el, i) => {
      const d = i - c;
      const a = d * O.step;
      const near = Math.max(0, 1 - Math.abs(d));
      const s = 1 + 0.13 * near;
      const op = clamp(1 - Math.abs(a) / 70, 0, 1);
      el.style.left = (O.cx - O.w / 2) + 'px';
      el.style.top = O.top + 'px';
      el.style.transformOrigin = `50% ${O.h + O.R}px`;
      el.style.transform = `rotate(${a.toFixed(3)}deg)`;
      el.firstElementChild.style.transform = `scale(${s.toFixed(3)})`;
      el.style.opacity = op.toFixed(3);
      el.style.zIndex = String(100 - Math.round(Math.abs(d) * 10));
      el.style.pointerEvents = op > 0.15 ? 'auto' : 'none';
      if (Math.abs(d) < bd) { bd = Math.abs(d); best = i; }
    });
    if (best !== topIdx) {
      topIdx = best;
      certs.forEach((el, i) => el.classList.toggle('is-top', i === best));
      credTitle.textContent = certs[best].dataset.t;
      credSub.textContent = certs[best].dataset.s;
    }
  }
  sizeOrbit();
  onScroll();

  /* ── respiración del hero ── */
  const bw = $('#breathWord');
  if (bw && !reduce) {
    let inhale = true;
    setInterval(() => {
      inhale = !inhale;
      bw.style.transition = 'opacity .4s';
      bw.style.opacity = 0;
      setTimeout(() => {
        const key = inhale ? 'h.inhala' : 'h.exhala';
        bw.dataset.i18n = key;
        bw.textContent = tr(key, inhale ? 'Inhala' : 'Exhala');
        bw.style.opacity = 1;
      }, 400);
    }, 4000);
  }

  /* ── botones magnéticos y luz en los planes ── */
  if (finePointer && !reduce) {
    $$('.magnetic').forEach(b => {
      b.addEventListener('mousemove', e => {
        const r = b.getBoundingClientRect();
        b.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * 0.18}px, ${(e.clientY - r.top - r.height / 2) * 0.3}px)`;
      });
      b.addEventListener('mouseleave', () => { b.style.transform = ''; });
    });
    $$('.plan').forEach(pl => {
      pl.addEventListener('mousemove', e => {
        const r = pl.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
        pl.style.setProperty('--mx', (x * 100) + '%');
        pl.style.setProperty('--my', (y * 100) + '%');
        pl.style.transform = `perspective(900px) rotateX(${(0.5 - y) * 5}deg) rotateY(${(x - 0.5) * 6}deg) translateY(-6px)`;
      });
      pl.addEventListener('mouseleave', () => { pl.style.transform = ''; });
    });
  }
  $$('.plan').forEach((pl, i) => pl.style.setProperty('--pi', i));

  /* ── menú móvil ── */
  const burger = $('#burger');
  const mmenu = $('#mmenu');
  function setMenu(open) {
    mmenu.hidden = !open;
    burger.setAttribute('aria-expanded', open);
    document.body.style.overflow = open ? 'hidden' : '';
    if (open) nav.classList.remove('hide');
  }
  burger.addEventListener('click', () => setMenu(mmenu.hidden));
  $$('a', mmenu).forEach(a => a.addEventListener('click', () => setMenu(false)));

  /* ── abrir la consulta desde la nav ── */
  $$('.js-open-cart').forEach(b => b.addEventListener('click', () => {
    if (typeof window.openDrawer === 'function') window.openDrawer();
  }));

  /* ── contadores ── */
  const cntObs = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (!e.isIntersecting) return;
      const el = e.target, end = +el.dataset.count, start = end > 1000 ? end - 25 : 0;
      cntObs.unobserve(el);
      if (reduce) return;
      const s0 = performance.now(), dur = 1400;
      (function step(now) {
        const k = Math.min((now - s0) / dur, 1), ease = 1 - Math.pow(1 - k, 3);
        el.textContent = Math.round(start + (end - start) * ease);
        if (k < 1) requestAnimationFrame(step);
      })(s0);
    });
  }, { threshold: 0.6 });
  $$('[data-count]').forEach(el => cntObs.observe(el));

  /* ── visor de certificados ── */
  const OR = 'assets/img/originales/';
  const CERTS = [
    { t: 'Allenamento al Femminile', s: 'World Fitness Academy (WFA) & CSEN · Italia · 23 de marzo de 2025', f: 'assets/img/certificado-allenamento-femminile.jpg' },
    { t: 'Pilates profesional', s: 'European Sport & Wellness Alliance (ESWA) · EQF Nivel 3 · ESWA-IT-2026-00322', f: OR + 'Diploma_ESWA_ARANIRCA_MARCANO_PILATES.pdf' },
    { t: 'Nutrición profesional', s: 'European Sport & Wellness Alliance (ESWA) · EQF Nivel 3 · ESWA-IT-2026-00320', f: OR + 'Diploma_ESWA_ARANIRCA_MARCANO_NUTRITION.pdf' },
    { t: 'Entrenadora Personal', s: 'European Sport & Wellness Alliance (ESWA) · EQF Nivel 4 · 88 h · ESWA-IT-2026-00321', f: OR + 'Diploma_ESWA_ARANIRCA_MARCANO_PERSONAL_TRAINER.pdf' },
    { t: 'Personal Food Shopper', s: 'Carné oficial AIF · Italia · Registro 202270508', f: OR + 'aif_card.pdf' },
    { t: 'Instructora de Pilates Nivel II', s: 'Accademia Italiana Fitness (AIF) · Diploma nacional · 21 de abril de 2023', f: OR + 'Diploma Nazionale  Pilates ll livello (1).pdf' },
    { t: 'Entrenadora Personal Nivel II', s: 'Accademia Italiana Fitness (AIF) · Albo Nacional 202183404 · 21 de octubre de 2024', f: OR + 'certificate_aif_ Diploma Nazionale PT.pdf' },
    { t: 'Credencial técnica PT Nivel II', s: 'AIF · Italia · Registro 202183404 · 21 de octubre de 2024', f: OR + 'Tesserino PT livello 2 allenatore.pdf' },
    { t: 'Tesserino técnico Pilates Nivel II', s: 'Accademia Fitness · OPES Italia · Registro AF 15769 · 2023', f: OR + 'Tesserino tecnico pilates ll.pdf' },
    { t: 'Tesserino técnico 2025', s: 'Pilates y gimnasia para la salud · Instructora 2° nivel · Registro 202408749', f: OR + 'Tesserino técnico Ara 2025.pdf' },
    { t: 'Personal Food Shopper', s: 'Credencial profesional · Vigente hasta el 31 de diciembre de 2026', f: OR + 'DOC-20260331-WA0048..pdf' },
  ];
  const order = certs.map(b => +b.dataset.i);
  const viewer = $('#viewer');
  const vImg = $('#viewerImg'), vTitle = $('#viewerTitle'), vSub = $('#viewerSub'), vPdf = $('#viewerPdf');
  let vPos = 0, touchX = 0;
  function show(pos) {
    vPos = (pos + order.length) % order.length;
    const i = order[vPos], c = CERTS[i];
    vImg.src = 'assets/img/certificados/thumb/c' + i + '-full.webp';
    vImg.alt = c.t; vTitle.textContent = c.t; vSub.textContent = c.s; vPdf.href = encodeURI(c.f);
  }
  function openV(pos) { show(pos); viewer.hidden = false; document.body.style.overflow = 'hidden'; }
  function closeV() { viewer.hidden = true; document.body.style.overflow = ''; }
  certs.forEach((b, pos) => b.addEventListener('click', () => openV(pos)));
  viewer.addEventListener('click', e => {
    const a = e.target.closest('[data-v]')?.dataset.v;
    if (a === 'close') closeV();
    if (a === 'prev') show(vPos - 1);
    if (a === 'next') show(vPos + 1);
  });
  viewer.addEventListener('touchstart', e => { touchX = e.changedTouches[0].screenX; }, { passive: true });
  viewer.addEventListener('touchend', e => {
    const d = e.changedTouches[0].screenX - touchX;
    if (Math.abs(d) > 45) show(vPos + (d < 0 ? 1 : -1));
  }, { passive: true });
  document.addEventListener('keydown', e => {
    if (viewer.hidden) return;
    if (e.key === 'Escape') closeV();
    if (e.key === 'ArrowLeft') show(vPos - 1);
    if (e.key === 'ArrowRight') show(vPos + 1);
  });
})();

/* el carrito flotante aparece al pasar el hero (en el celular tapaba los botones) */
(() => {
  const h = document.querySelector('.hero'); if (!h || !('IntersectionObserver' in window)) { document.body.classList.add('past-hero'); return; }
  new IntersectionObserver(([e]) => document.body.classList.toggle('past-hero', !e.isIntersecting), { rootMargin: '0px 0px -30% 0px' }).observe(h);
})();

/* en el celular el hero usa el video completo (horizontal) para que no quede recortado */
(() => {
  const v = document.querySelector('.arch-video');
  if (!v || !matchMedia('(max-width:860px)').matches) return;
  v.poster = 'assets/video/hero.jpg';
  const src = v.querySelector('source'); if (src) src.src = 'assets/video/hero.mp4';
  v.load(); const pr = v.play(); if (pr) pr.catch(() => {});
})();
