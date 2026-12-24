// Zero-G Interactive Antigravity Field Background
const canvas = document.getElementById('gravityCanvas');
const ctx = canvas?.getContext('2d');

const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
let isPaused = reducedMotionQuery.matches;
let rafId = 0;
let width = 0;
let height = 0;
let dpr = 1;

const pointer = { x: -9999, y: -9999, active: false };
let particles = [];

function createParticles() {
  const count = Math.min(82, Math.max(36, Math.floor((width * height) / 22000)));
  particles = Array.from({ length: count }, (_, idx) => {
    const depth = 0.35 + Math.random() * 0.9;
    return {
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.24 * depth,
      // Subtle upward antigravity drift
      vy: -(0.12 + Math.random() * 0.34) * depth,
      r: (0.8 + Math.random() * 1.7) * depth,
      alpha: 0.18 + Math.random() * 0.52,
      hue: idx % 7 === 0 ? '245, 185, 81' : idx % 3 === 0 ? '124, 147, 255' : '56, 232, 255',
      depth,
    };
  });
}

function resize() {
  if (!canvas || !ctx) return;
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  width = window.innerWidth;
  height = window.innerHeight;
  canvas.width = Math.floor(width * dpr);
  canvas.height = Math.floor(height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  createParticles();
  renderStaticFrame();
}

function drawGrid() {
  const step = 96;
  ctx.save();
  ctx.strokeStyle = 'rgba(170, 210, 255, 0.028)';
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
  ctx.restore();
}

function renderStaticFrame() {
  if (!ctx) return;
  ctx.clearRect(0, 0, width, height);
  drawGrid();
  for (const p of particles) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(${p.hue}, ${p.alpha})`;
    ctx.fill();
  }
}

function tick() {
  if (!ctx) return;
  ctx.clearRect(0, 0, width, height);
  drawGrid();

  // Soft antigravity field halo around pointer
  if (pointer.active) {
    const grad = ctx.createRadialGradient(pointer.x, pointer.y, 4, pointer.x, pointer.y, 175);
    grad.addColorStop(0, 'rgba(56, 232, 255, 0.08)');
    grad.addColorStop(0.55, 'rgba(124, 147, 255, 0.03)');
    grad.addColorStop(1, 'rgba(56, 232, 255, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(pointer.x, pointer.y, 175, 0, Math.PI * 2);
    ctx.fill();
  }

  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];

    // Gentle antigravity repulsion near pointer
    if (pointer.active) {
      const dx = p.x - pointer.x;
      const dy = p.y - pointer.y;
      const distSq = dx * dx + dy * dy;
      const radius = 155;
      if (distSq < radius * radius && distSq > 1) {
        const dist = Math.sqrt(distSq);
        const force = (1 - dist / radius) * 0.48;
        p.vx += (dx / dist) * force;
        p.vy += (dy / dist) * force;
      }
    }

    // Damping back to gentle zero-g upward drift
    p.vx *= 0.97;
    p.vy = p.vy * 0.96 - 0.011 * p.depth;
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
    ctx.fillStyle = `rgba(${p.hue}, ${p.alpha})`;
    ctx.fill();

    // Subtle constellation links among nearby particles
    for (let j = i + 1; j < particles.length; j++) {
      const q = particles[j];
      const dx = p.x - q.x;
      const dy = p.y - q.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < 12100) {
        const opacity = (1 - Math.sqrt(d2) / 110) * 0.11;
        ctx.strokeStyle = `rgba(110, 224, 255, ${opacity.toFixed(3)})`;
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(q.x, q.y);
        ctx.stroke();
      }
    }
  }

  if (!isPaused) {
    rafId = requestAnimationFrame(tick);
  }
}

export function setPhysicsPaused(paused) {
  isPaused = paused;
  cancelAnimationFrame(rafId);
  if (isPaused) {
    renderStaticFrame();
  } else {
    rafId = requestAnimationFrame(tick);
  }
}

export function isPhysicsPaused() {
  return isPaused;
}

if (canvas && ctx) {
  window.addEventListener('resize', resize, { passive: true });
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

  resize();
  if (!isPaused) {
    rafId = requestAnimationFrame(tick);
  }
}
