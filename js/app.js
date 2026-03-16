'use strict';

/* ============================================
   CONFIG
   ============================================ */
const FRAME_COUNT  = 300;
const FRAME_SPEED  = 2.0;   // 1.8–2.2: higher = animation completes sooner
const IMAGE_SCALE  = 0.86;  // padded-cover scale (avoids clipping into header)
const FRAMES_DIR   = 'frames/';

/* ============================================
   STATE
   ============================================ */
const frames = new Array(FRAME_COUNT).fill(null);
let framesLoaded = 0;
let currentFrame  = 0;
let bgColor       = '#000000';

/* ============================================
   DOM REFS
   ============================================ */
const canvas          = document.getElementById('canvas');
const ctx             = canvas.getContext('2d');
const canvasWrap      = document.getElementById('canvas-wrap');
const heroSection     = document.getElementById('hero');
const scrollContainer = document.getElementById('scroll-container');
const loader          = document.getElementById('loader');
const loaderBar       = document.getElementById('loader-bar');
const loaderPercent   = document.getElementById('loader-percent');
const darkOverlay     = document.getElementById('dark-overlay');
const marqueeEl       = document.getElementById('marquee');

/* ============================================
   CANVAS — resize & draw
   ============================================ */
function resizeCanvas() {
  const dpr = window.devicePixelRatio || 1;
  canvas.width  = window.innerWidth  * dpr;
  canvas.height = window.innerHeight * dpr;
  // Reset scale after resize
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawFrame(currentFrame);
}

function drawFrame(index) {
  const img = frames[index];
  if (!img || !img.complete) return;

  const dpr = window.devicePixelRatio || 1;
  const cw  = canvas.width  / dpr;
  const ch  = canvas.height / dpr;
  const iw  = img.naturalWidth;
  const ih  = img.naturalHeight;

  const scale = Math.max(cw / iw, ch / ih) * IMAGE_SCALE;
  const dw = iw * scale;
  const dh = ih * scale;
  const dx = (cw - dw) / 2;
  const dy = (ch - dh) / 2;

  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, cw, ch);
  ctx.drawImage(img, dx, dy, dw, dh);
}

function sampleBgColor(img) {
  try {
    const off    = document.createElement('canvas');
    off.width    = 4;
    off.height   = 4;
    const offCtx = off.getContext('2d');
    offCtx.drawImage(img, 0, 0, 4, 4);
    const p = offCtx.getImageData(0, 0, 1, 1).data;
    bgColor = `rgb(${p[0]},${p[1]},${p[2]})`;
  } catch (_) { /* tainted canvas on file:// — ignore */ }
}

window.addEventListener('resize', resizeCanvas);
resizeCanvas();

/* ============================================
   FRAME PRELOADER — two-phase
   ============================================ */
function padNum(n, digits) {
  return String(n).padStart(digits, '0');
}

function loadFrame(index) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      frames[index] = img;
      framesLoaded++;
      const pct = Math.round((framesLoaded / FRAME_COUNT) * 100);
      loaderBar.style.width  = pct + '%';
      loaderPercent.textContent = pct + '%';
      if (index % 20 === 0) sampleBgColor(img);
      resolve(img);
    };
    img.onerror = () => { framesLoaded++; resolve(null); };
    img.src = FRAMES_DIR + 'frame_' + padNum(index + 1, 4) + '.webp';
  });
}

async function preloadFrames() {
  // Phase 1: first 10 frames — fast first paint
  const firstBatch = [];
  for (let i = 0; i < Math.min(10, FRAME_COUNT); i++) {
    firstBatch.push(loadFrame(i));
  }
  await Promise.all(firstBatch);

  // Phase 2: rest in background
  const rest = [];
  for (let i = 10; i < FRAME_COUNT; i++) {
    rest.push(loadFrame(i));
  }
  await Promise.all(rest);

  // All done — hide loader, start experience
  gsap.to(loader, {
    opacity: 0,
    duration: 0.9,
    ease: 'power2.inOut',
    onComplete: () => {
      loader.style.display = 'none';
      initExperience();
    }
  });
}

/* ============================================
   HERO ENTRANCE (text reveal on load)
   ============================================ */
function initHeroEntrance() {
  const label    = heroSection.querySelector('.section-label');
  const words    = heroSection.querySelectorAll('.hero-heading .word, .hero-heading em');
  const tagline  = heroSection.querySelector('.hero-tagline');
  const scrollInd = heroSection.querySelector('.scroll-indicator');

  const tl = gsap.timeline({ delay: 0.4 });
  tl.to(label,    { opacity: 1, y: 0, duration: 0.7, ease: 'power3.out' })
    .to(words,    { opacity: 1, y: 0, duration: 1.0, ease: 'power3.out', stagger: 0.18 }, '-=0.3')
    .to(tagline,  { opacity: 1, y: 0, duration: 0.8, ease: 'power3.out' }, '-=0.4')
    .to(scrollInd,{ opacity: 1,        duration: 0.6, ease: 'power2.out' }, '-=0.2');
}

/* ============================================
   HERO TRANSITION — circle-wipe as hero scrolls
   ============================================ */
function initHeroTransition() {
  ScrollTrigger.create({
    trigger: heroSection,
    start:   'top top',
    end:     'bottom top',
    scrub:   true,
    onUpdate: (self) => {
      // Fade hero text out as it scrolls off
      heroSection.style.opacity = Math.max(0, 1 - self.progress * 2.5);
    }
  });
}

/* ============================================
   SECTION ENTRANCE TIMELINES
   ============================================ */
function buildEntranceTl(section) {
  const type = section.dataset.animation;

  // Stats section: target .stat blocks; others: target text children
  const isStats = section.classList.contains('section-stats');
  const childSel = isStats
    ? '.stat'
    : '.section-label, .section-heading, .section-body, .cta-button';

  const children = section.querySelectorAll(childSel);
  const tl = gsap.timeline({ paused: true });

  switch (type) {
    case 'fade-up':
      tl.from(children, { y: 50, opacity: 0, stagger: 0.12, duration: 0.9, ease: 'power3.out' });
      break;

    case 'slide-left':
      tl.from(children, { x: -80, opacity: 0, stagger: 0.14, duration: 0.9, ease: 'power3.out' });
      break;

    case 'slide-right':
      tl.from(children, { x: 80, opacity: 0, stagger: 0.14, duration: 0.9, ease: 'power3.out' });
      break;

    case 'scale-up':
      tl.from(children, { scale: 0.85, opacity: 0, stagger: 0.12, duration: 1.0, ease: 'power2.out' });
      break;

    case 'rotate-in':
      tl.from(children, { y: 40, rotation: 3, opacity: 0, stagger: 0.10, duration: 0.9, ease: 'power3.out' });
      break;

    case 'stagger-up':
      tl.from(children, { y: 60, opacity: 0, stagger: 0.15, duration: 0.8, ease: 'power3.out' });
      break;

    case 'clip-reveal':
      tl.fromTo(children,
        { clipPath: 'inset(100% 0 0 0)', opacity: 0 },
        { clipPath: 'inset(0% 0 0 0)',   opacity: 1, stagger: 0.15, duration: 1.2, ease: 'power4.inOut' }
      );
      break;

    default:
      tl.from(children, { opacity: 0, stagger: 0.12, duration: 0.8 });
  }

  return tl;
}

/* ============================================
   COUNTER ANIMATIONS
   ============================================ */
function animateCounters(section) {
  section.querySelectorAll('.stat-number').forEach((el) => {
    const target   = parseFloat(el.dataset.value);
    const decimals = parseInt(el.dataset.decimals || '0', 10);
    const obj = { value: 0 };
    gsap.to(obj, {
      value:    target,
      duration: 2.2,
      ease:     'power1.out',
      onUpdate: () => {
        el.textContent = decimals === 0
          ? Math.round(obj.value).toString()
          : obj.value.toFixed(decimals);
      }
    });
  });
}

/* ============================================
   MAIN SCROLL SYSTEM
   ============================================ */
function initScrollAnimations() {
  const sections = Array.from(document.querySelectorAll('.scroll-section'));

  // Prepare each section
  sections.forEach((section) => {
    section._tl             = buildEntranceTl(section);
    section._entered        = false;
    section._exited         = false;
    section._countersRun    = false;
    gsap.set(section, { opacity: 0, pointerEvents: 'none' });
  });

  // ── Dark overlay config (stats: 62–78 + buffer)
  const OV_ENTER = 0.60;
  const OV_LEAVE = 0.80;
  const OV_FADE  = 0.04;

  // ── Marquee config (visible 30–72%)
  const MQ_ENTER = 0.28;
  const MQ_LEAVE = 0.72;
  const MQ_FADE  = 0.05;

  // Marquee horizontal drift via ScrollTrigger scrub
  gsap.fromTo(
    marqueeEl.querySelector('.marquee-text'),
    { xPercent: 5 },
    {
      xPercent: -28,
      ease: 'none',
      scrollTrigger: {
        trigger: scrollContainer,
        start:   'top top',
        end:     'bottom bottom',
        scrub:   true
      }
    }
  );

  // Main scrubbed driver
  ScrollTrigger.create({
    trigger: scrollContainer,
    start:   'top top',
    end:     'bottom bottom',
    scrub:   true,
    onUpdate: (self) => {
      const p = self.progress;

      /* ---- Frame playback ---- */
      const accel = Math.min(p * FRAME_SPEED, 1);
      const idx   = Math.min(Math.floor(accel * FRAME_COUNT), FRAME_COUNT - 1);
      if (idx !== currentFrame) {
        currentFrame = idx;
        requestAnimationFrame(() => drawFrame(currentFrame));
      }

      /* ---- Dark overlay ---- */
      let ov = 0;
      if      (p >= OV_ENTER - OV_FADE && p < OV_ENTER) ov = (p - (OV_ENTER - OV_FADE)) / OV_FADE;
      else if (p >= OV_ENTER           && p < OV_LEAVE)  ov = 1;
      else if (p >= OV_LEAVE           && p < OV_LEAVE + OV_FADE) ov = 1 - (p - OV_LEAVE) / OV_FADE;
      darkOverlay.style.opacity = ov * 0.91;

      /* ---- Marquee ---- */
      let mq = 0;
      if (p >= MQ_ENTER && p < MQ_LEAVE) {
        const fadeIn  = Math.min((p - MQ_ENTER) / MQ_FADE, 1);
        const fadeOut = Math.min((MQ_LEAVE - p) / MQ_FADE, 1);
        mq = Math.min(fadeIn, fadeOut);
      }
      marqueeEl.style.opacity = mq;

      /* ---- Sections ---- */
      sections.forEach((section) => {
        const enter  = parseFloat(section.dataset.enter) / 100;
        const leave  = parseFloat(section.dataset.leave) / 100;
        const persist = section.dataset.persist === 'true';

        const inRange     = p >= enter && (persist || p < leave);
        const pastLeave   = !persist && p >= leave;
        const beforeEnter = p < enter;

        if (inRange) {
          if (!section._entered) {
            section._entered = true;
            section._exited  = false;
            gsap.set(section, { opacity: 1, pointerEvents: 'auto' });
            section._tl.restart();

            // Counters: fire once
            if (section.classList.contains('section-stats') && !section._countersRun) {
              section._countersRun = true;
              animateCounters(section);
            }
          }
        } else if (pastLeave) {
          if (!section._exited) {
            section._exited  = true;
            section._entered = false;
            gsap.to(section, {
              opacity: 0, duration: 0.35,
              onComplete: () => gsap.set(section, { pointerEvents: 'none' })
            });
          }
        } else if (beforeEnter && section._entered) {
          // User scrolled back — reset
          section._entered     = false;
          section._exited      = false;
          section._countersRun = false;
          gsap.set(section, { opacity: 0, pointerEvents: 'none' });
          section._tl.pause(0);
        }
      });
    }
  });
}

/* ============================================
   BOOT
   ============================================ */
function initExperience() {
  gsap.registerPlugin(ScrollTrigger);

  // Lenis smooth scroll
  const lenis = new Lenis({
    duration:    1.2,
    easing:      (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
    smoothWheel: true
  });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((time) => lenis.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);

  // Draw first frame
  drawFrame(0);

  initHeroEntrance();
  initHeroTransition();
  initScrollAnimations();
}

// Kick off frame loading immediately
preloadFrames();
