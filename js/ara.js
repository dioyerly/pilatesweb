// Ara Trainer · interacciones de la portada nueva
(function () {
  const root = document.documentElement;
  root.classList.add('js');
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const desktop = window.matchMedia('(min-width: 861px)');
  const finePointer = window.matchMedia('(pointer: fine)').matches;
  const tr = (k, fb) => (typeof t === 'function' ? t(k) : fb);
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => Array.from(c.querySelectorAll(s));

  /* ── aparición al hacer scroll ── */
  const rvObs = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add('in'); rvObs.unobserve(e.target); }
    });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });
  $$('.rv').forEach(el => {
    const sibs = $$(':scope > .rv', el.parentElement);
    const i = sibs.indexOf(el);
    if (i > 0) el.style.setProperty('--d', Math.min(i * 0.08, 0.5) + 's');
    rvObs.observe(el);
  });

  /* ── nav, barra de progreso y parallax ── */
  const nav = $('#nav');
  const hero = $('.hero');
  const band = $('.band');
  const bandVideo = $('.band-video');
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
      const hp = Math.min(Math.max(y / (hero.offsetHeight || vh), 0), 1);
      hero.style.setProperty('--hp', hp.toFixed(3));
      const r = band.getBoundingClientRect();
      const total = band.offsetHeight - vh;
      const bp = Math.min(Math.max(-r.top / (total * 0.75), 0), 1);
      band.style.setProperty('--bp', bp.toFixed(3));
    }
    ticking = false;
  }
  window.addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
  window.addEventListener('resize', onScroll);
  onScroll();

  /* ── videos: cargar cuando se acercan y pausar fuera de pantalla ── */
  function loadVideo(v) {
    if (v.dataset.src && !v.src) { v.src = v.dataset.src; v.load(); }
  }
  const vidObs = new IntersectionObserver(entries => {
    entries.forEach(e => {
      const v = e.target;
      if (e.isIntersecting) { loadVideo(v); const p = v.play(); if (p) p.catch(() => {}); }
      else { v.pause(); }
    });
  }, { rootMargin: '200px 0px', threshold: 0.01 });
  if (bandVideo) vidObs.observe(bandVideo);
  const heroVideo = $('.arch-video');
  if (heroVideo) vidObs.observe(heroVideo);

  /* ── la clase: el video cambia con cada ejercicio ── */
  const steps = $$('.step');
  const stageVs = $$('.stage-v');
  const stageNum = $('#stageNum');
  const stageOrig = $('#stageOrig');
  const stageRail = $('#stageRail');
  let current = -1, front = 0;

  function setStep(i) {
    if (i === current) return;
    current = i;
    steps.forEach((s, k) => s.classList.toggle('is-active', k === i));
    const step = steps[i];
    stageNum.textContent = String(i + 1).padStart(2, '0');
    stageOrig.textContent = step.dataset.orig;
    stageRail.style.width = ((i + 1) / steps.length * 100) + '%';
    const src = 'assets/video/' + step.dataset.clip + '.mp4';
    const next = stageVs[1 - front];
    const prev = stageVs[front];
    next.poster = 'assets/video/' + step.dataset.clip + '.jpg';
    if (next.getAttribute('src') !== src) { next.src = src; next.load(); }
    const p = next.play(); if (p) p.catch(() => {});
    next.classList.add('is-on');
    prev.classList.remove('is-on');
    setTimeout(() => { if (!prev.classList.contains('is-on')) prev.pause(); }, 900);
    front = 1 - front;
    // precargar el siguiente
    const nx = steps[i + 1];
    if (nx) { const l = document.createElement('link'); l.rel = 'prefetch'; l.href = 'assets/video/' + nx.dataset.clip + '.mp4'; document.head.appendChild(l); }
  }

  const stepObs = new IntersectionObserver(entries => {
    if (!desktop.matches) return;
    entries.forEach(e => { if (e.isIntersecting) setStep(steps.indexOf(e.target)); });
  }, { rootMargin: '-45% 0px -45% 0px', threshold: 0 });
  steps.forEach(s => stepObs.observe(s));

  const stage = $('.clase-stage');
  const stageObs = new IntersectionObserver(entries => {
    entries.forEach(e => {
      const on = stageVs.find(v => v.classList.contains('is-on'));
      if (!e.isIntersecting) { stageVs.forEach(v => v.pause()); }
      else if (on && on.src) { const p = on.play(); if (p) p.catch(() => {}); }
    });
  });
  if (stage) stageObs.observe(stage);

  function setupMode() {
    if (desktop.matches) {
      $$('.step-v').forEach(v => { vidObs.unobserve(v); v.pause(); });
      if (current < 0) setStep(0);
    } else {
      $$('.step-v').forEach(v => vidObs.observe(v));
      stageVs.forEach(v => v.pause());
    }
  }
  desktop.addEventListener ? desktop.addEventListener('change', setupMode) : desktop.addListener(setupMode);
  setupMode();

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

  /* ── botones magnéticos ── */
  if (finePointer && !reduce) {
    $$('.magnetic').forEach(b => {
      b.addEventListener('mousemove', e => {
        const r = b.getBoundingClientRect();
        const x = e.clientX - r.left - r.width / 2;
        const y = e.clientY - r.top - r.height / 2;
        b.style.transform = `translate(${x * 0.18}px, ${y * 0.3}px)`;
      });
      b.addEventListener('mouseleave', () => { b.style.transform = ''; });
    });
  }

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
      const t0 = performance.now(), dur = 1400;
      (function tick(now) {
        const k = Math.min((now - t0) / dur, 1), ease = 1 - Math.pow(1 - k, 3);
        el.textContent = Math.round(start + (end - start) * ease);
        if (k < 1) requestAnimationFrame(tick);
      })(t0);
    });
  }, { threshold: 0.6 });
  $$('[data-count]').forEach(el => cntObs.observe(el));

  /* ── estante de certificados ── */
  const shelf = $('#shelf');
  const step = () => (shelf.querySelector('.cert')?.offsetWidth || 220) * 2 + 44;
  $('#shelfPrev').addEventListener('click', () => shelf.scrollBy({ left: -step(), behavior: 'smooth' }));
  $('#shelfNext').addEventListener('click', () => shelf.scrollBy({ left: step(), behavior: 'smooth' }));
  let dragX = null, dragScroll = 0, moved = false;
  shelf.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'mouse') return;
    dragX = e.clientX; dragScroll = shelf.scrollLeft; moved = false;
  });
  window.addEventListener('pointermove', e => {
    if (dragX === null) return;
    const dx = e.clientX - dragX;
    if (Math.abs(dx) > 5) { moved = true; shelf.classList.add('drag'); }
    shelf.scrollLeft = dragScroll - dx;
  });
  window.addEventListener('pointerup', () => { dragX = null; shelf.classList.remove('drag'); });

  /* ── visor de certificados ── */
  const O = 'assets/img/originales/';
  const CERTS = [
    { t: 'Allenamento al Femminile', s: 'World Fitness Academy (WFA) & CSEN · Italia · 23 de marzo de 2025', f: 'assets/img/certificado-allenamento-femminile.jpg' },
    { t: 'Pilates profesional', s: 'European Sport & Wellness Alliance (ESWA) · EQF Nivel 3 · ESWA-IT-2026-00322', f: O + 'Diploma_ESWA_ARANIRCA_MARCANO_PILATES.pdf' },
    { t: 'Nutrición profesional', s: 'European Sport & Wellness Alliance (ESWA) · EQF Nivel 3 · ESWA-IT-2026-00320', f: O + 'Diploma_ESWA_ARANIRCA_MARCANO_NUTRITION.pdf' },
    { t: 'Entrenadora Personal', s: 'European Sport & Wellness Alliance (ESWA) · EQF Nivel 4 · 88 h · ESWA-IT-2026-00321', f: O + 'Diploma_ESWA_ARANIRCA_MARCANO_PERSONAL_TRAINER.pdf' },
    { t: 'Personal Food Shopper', s: 'Carné oficial AIF · Italia · Registro 202270508', f: O + 'aif_card.pdf' },
    { t: 'Instructora de Pilates Nivel II', s: 'Accademia Italiana Fitness (AIF) · Diploma nacional · 21 de abril de 2023', f: O + 'Diploma Nazionale  Pilates ll livello (1).pdf' },
    { t: 'Entrenadora Personal Nivel II', s: 'Accademia Italiana Fitness (AIF) · Albo Nacional 202183404 · 21 de octubre de 2024', f: O + 'certificate_aif_ Diploma Nazionale PT.pdf' },
    { t: 'Credencial técnica PT Nivel II', s: 'AIF · Italia · Registro 202183404 · 21 de octubre de 2024', f: O + 'Tesserino PT livello 2 allenatore.pdf' },
    { t: 'Tesserino técnico Pilates Nivel II', s: 'Accademia Fitness · OPES Italia · Registro AF 15769 · 2023', f: O + 'Tesserino tecnico pilates ll.pdf' },
    { t: 'Tesserino técnico 2025', s: 'Pilates y gimnasia para la salud · Instructora 2° nivel · Registro 202408749', f: O + 'Tesserino técnico Ara 2025.pdf' },
    { t: 'Personal Food Shopper', s: 'Credencial profesional · Vigente hasta el 31 de diciembre de 2026', f: O + 'DOC-20260331-WA0048..pdf' },
  ];
  const order = $$('.cert', shelf).map(b => +b.dataset.i);
  const viewer = $('#viewer');
  const vImg = $('#viewerImg'), vTitle = $('#viewerTitle'), vSub = $('#viewerSub'), vPdf = $('#viewerPdf');
  let vPos = 0, touchX = 0;

  function show(pos) {
    vPos = (pos + order.length) % order.length;
    const i = order[vPos], c = CERTS[i];
    vImg.src = 'assets/img/certificados/thumb/c' + i + '-full.webp';
    vImg.alt = c.t;
    vTitle.textContent = c.t;
    vSub.textContent = c.s;
    vPdf.href = encodeURI(c.f);
  }
  function openV(pos) { show(pos); viewer.hidden = false; document.body.style.overflow = 'hidden'; }
  function closeV() { viewer.hidden = true; document.body.style.overflow = ''; }

  $$('.cert', shelf).forEach((b, pos) => b.addEventListener('click', e => {
    if (moved) { e.preventDefault(); moved = false; return; }
    openV(pos);
  }));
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
