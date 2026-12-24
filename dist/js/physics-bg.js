// High-Performance Adaptive Antigravity Background (Light & Dark Theme Aware)
const canvas = document.getElementById('gravityCanvas');
const ctx = canvas?.getContext('2d', { alpha: true });

const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
const isCoarsePointer = window.matchMedia('(pointer: coarse)').matches;

let isUserPaused = reducedMotionQuery.matches;
let isTabHidden = document.hidden;
let isModalOpen = false;
let rafId = 0;
let width = 0;
let height = 0;
let dpr = 1;
let isMobile = false;

const pointer = { x: -9999, y: -9999, active: false };
let particles = [];

function isLightTheme() {
  return document.documentElement.dataset.theme !== 'dark';
}

function getPalette() {
  if (isLightTheme()) {
    return {
      grid: 'rgba(15, 23, 42, 0.032)',
      hues: ['2, 132, 199', '79, 70, 229', '217, 119, 6'],
      link: '2, 132, 199',
      haloA: 'rgba(14, 165, 233, 0.075)',
      haloB: 'rgba(99, 102, 241, 0.025)',
      alphaScale: 0.72,
    };
  }
  return {
    grid: 'rgba(170, 210, 255, 0.026)',
    hues: ['56, 232, 255', '124, 147, 255', '245, 185, 81'],
    link: '110, 224, 255',
    haloA: 'rgba(56, 232, 255, 0.075)',
    haloB: 'rgba(124, 147, 255, 0.025)',
    alphaScale: 1,
  };
}

function createParticles() {
  isMobile = width <= 780 || isCoarsePointer;
  // Keep mobile particle count super light for locked 60fps scrolling
  const count = isMobile
    ? 20
    : Math.min(54, Math.max(28, Math.floor((width * height) / 28000)));

  particles = Array.from({ length: count }, (_, idx) => {
    const depth = 0.4 + Math.random() * 0.8;
    return {
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.2 * depth,
      vy: -(0.11 + Math.random() * 0.28) * depth,
      r: (0.9 + Math.random() * 1.6) * depth,
      alpha: 0.2 + Math.random() * 0.45,
      hueIdx: idx % 7 === 0 ? 2 : idx % 3 === 0 ? 1 : 0,
      depth,
    };
  });
}

function resize() {
  if (!canvas || !ctx) return;
  dpr = Math.min(window.devicePixelRatio || 1, isCoarsePointer ? 1.5 : 2);
  width = window.innerWidth;
  height = window.innerHeight;
  canvas.width = Math.floor(width * dpr);
  canvas.height = Math.floor(height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  createParticles();
  renderStaticFrame();
}

function drawGrid(gridColor) {
  const step = isMobile ? 72 : 96;
  ctx.strokeStyle = gridColor;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = (width % step) / 2; x < width; x += step) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
  }
  for (let y = (height % step) / 2; y < height; y += step) {
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
  }
  ctx.stroke();
}

export function renderStaticFrame() {
  if (!ctx) return;
  const pal = getPalette();
  ctx.clearRect(0, 0, width, height);
  drawGrid(pal.grid);
  for (const p of particles) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(${pal.hues[p.hueIdx]}, ${(p.alpha * pal.alphaScale).toFixed(3)})`;
    ctx.fill();
  }
}

function shouldRun() {
  return !isUserPaused && !isTabHidden && !isModalOpen;
}

function syncLoop() {
  cancelAnimationFrame(rafId);
  if (shouldRun()) {
    rafId = requestAnimationFrame(tick);
  } else {
    renderStaticFrame();
  }
}

function tick() {
  if (!ctx || !shouldRun()) return;
  const pal = getPalette();
  ctx.clearRect(0, 0, width, height);
  drawGrid(pal.grid);

  if (!isMobile && pointer.active) {
    const grad = ctx.createRadialGradient(pointer.x, pointer.y, 4, pointer.x, pointer.y, 165);
    grad.addColorStop(0, pal.haloA);
    grad.addColorStop(0.55, pal.haloB);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(pointer.x, pointer.y, 165, 0, Math.PI * 2);
    ctx.fill();
  }

  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];

    if (!isMobile && pointer.active) {
      const dx = p.x - pointer.x;
      const dy = p.y - pointer.y;
      const distSq = dx * dx + dy * dy;
      const radius = 145;
      if (distSq < radius * radius && distSq > 1) {
        const dist = Math.sqrt(distSq);
        const force = (1 - dist / radius) * 0.42;
        p.vx += (dx / dist) * force;
        p.vy += (dy / dist) * force;
      }
    }

    p.vx *= 0.97;
    p.vy = p.vy * 0.96 - 0.01 * p.depth;
    p.x += p.vx;
    p.y += p.vy;

    if (p.y < -12) {
      p.y = height + 12;
      p.x = Math.random() * width;
    } else if (p.y > height + 16) {
      p.y = -10;
    }
    if (p.x < -12) p.x = width + 12;
    if (p.x > width + 12) p.x = -12;

    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(${pal.hues[p.hueIdx]}, ${(p.alpha * pal.alphaScale).toFixed(3)})`;
    ctx.fill();

    // Skip O(N^2) link lines on mobile for peak scroll framerate
    if (!isMobile) {
      for (let j = i + 1; j < particles.length; j++) {
        const q = particles[j];
        const dx = p.x - q.x;
        const dy = p.y - q.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < 11000) {
          const opacity = (1 - Math.sqrt(d2) / 105) * 0.1;
          ctx.strokeStyle = `rgba(${pal.link}, ${opacity.toFixed(3)})`;
          ctx.lineWidth = 0.7;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(q.x, q.y);
          ctx.stroke();
        }
      }
    }
  }

  rafId = requestAnimationFrame(tick);
}

export function setPhysicsPaused(paused) {
  isUserPaused = paused;
  syncLoop();
}

export function setPhysicsModalLock(locked) {
  isModalOpen = locked;
  syncLoop();
}

export function isPhysicsPaused() {
  return isUserPaused;
}

if (canvas && ctx) {
  let resizeTimer = 0;
  window.addEventListener(
    'resize',
    () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(resize, 120);
    },
    { passive: true }
  );

  if (!isCoarsePointer) {
    window.addEventListener(
      'pointermove',
      (e) => {
        pointer.x = e.clientX;
        pointer.y = e.clientY;
        pointer.active = true;
      },
      { passive: true }
    );
    window.addEventListener('pointerleave', () => {
      pointer.active = false;
    });
  }

  document.addEventListener('visibilitychange', () => {
    isTabHidden = document.hidden;
    syncLoop();
  });

  resize();
  syncLoop();
}
