import { setPhysicsPaused, isPhysicsPaused, setPhysicsModalLock, renderStaticFrame } from './physics-bg.js?v=9';

// ============================================================================
// SHARED TOAST HELPER
// ============================================================================
export function showToast(message, type = 'info') {
  const stack = document.getElementById('toastStack');
  if (!stack) return;
  const el = document.createElement('div');
  el.className = `toast-item${type === 'error' ? ' is-error' : ''}`;
  el.textContent = message;
  stack.appendChild(el);
  setTimeout(() => {
    el.style.transition = 'opacity 0.25s ease, transform 0.25s ease';
    el.style.opacity = '0';
    el.style.transform = 'translateY(8px)';
    setTimeout(() => el.remove(), 260);
  }, 2600);
}

// ============================================================================
// DIALOG BACKDROP CLICK-TO-CLOSE & MODAL PERFORMANCE LOCK
// ============================================================================
function installDialogHelpers() {
  for (const dialog of document.querySelectorAll('dialog[closedby="any"]')) {
    dialog.addEventListener('click', (e) => {
      if (e.target === dialog) dialog.close();
    });
    dialog.addEventListener('close', () => setPhysicsModalLock(false));
  }
}

// ============================================================================
// THEME TOGGLE (LIGHT / DARK)
// ============================================================================
function initThemeToggle() {
  const btn = document.getElementById('themeToggleBtn');
  const label = document.getElementById('themeToggleLabel');
  const metaScheme = document.querySelector('meta[name="color-scheme"]');
  const metaThemeColor = document.getElementById('metaThemeColor');

  const applyTheme = (theme, persist = false) => {
    document.documentElement.dataset.theme = theme;
    if (metaScheme) metaScheme.content = theme;
    if (metaThemeColor) metaThemeColor.content = theme === 'dark' ? '#04060b' : '#f4f7fc';
    if (label) label.textContent = theme === 'dark' ? '亮色' : '暗色';
    if (persist) {
      try {
        localStorage.setItem('site-theme', theme);
      } catch {}
    }
    renderStaticFrame();
  };

  const current = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
  applyTheme(current, false);

  btn?.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    applyTheme(next, true);
    showToast(next === 'light' ? '已切换为亮色主题' : '已切换为深空暗色主题');
  });

  window.addEventListener('storage', (e) => {
    if (e.key === 'site-theme' && (e.newValue === 'light' || e.newValue === 'dark')) {
      applyTheme(e.newValue, false);
    }
  });
}

// ============================================================================
// ZERO-G PRELOADER SEQUENCE
// ============================================================================
function initPreloader() {
  const preloader = document.getElementById('preloader');
  const fillEl = document.getElementById('preloaderFill');
  const skipBtn = document.getElementById('skipPreloader');
  if (!preloader) return;

  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finish = () => {
    if (preloader.classList.contains('is-done')) return;
    preloader.classList.add('is-done');
    document.body.classList.remove('is-entering');
    document.body.classList.add('is-entered');
    setTimeout(() => preloader.remove(), 700);
  };

  if (prefersReduced) {
    finish();
    return;
  }

  document.body.classList.add('is-entering');
  skipBtn?.addEventListener('click', finish);

  const duration = 680;
  const start = performance.now();

  function step(now) {
    const progress = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - progress, 3);
    if (fillEl) {
      fillEl.style.width = `${(eased * 100).toFixed(1)}%`;
    }
    if (progress < 1) {
      requestAnimationFrame(step);
    } else {
      setTimeout(finish, 120);
    }
  }
  requestAnimationFrame(step);
}

// ============================================================================
// HEADER TELEMETRY, SCROLL PROGRESS, NAV ACTIVE & GRAVITY TOGGLE
// ============================================================================
function initChromeAndMotion() {
  const header = document.getElementById('orbitalHeader');
  const progressBar = document.getElementById('scrollProgressBar');
  const motionBtn = document.getElementById('motionToggleBtn');
  const motionLabel = document.getElementById('motionToggleLabel');
  const navLinks = Array.from(document.querySelectorAll('.nav-link, .mobile-nav-link'));
  const sections = Array.from(document.querySelectorAll('main > section[data-section-id]'));

  const syncMotionUI = () => {
    const paused = isPhysicsPaused();
    document.body.classList.toggle('zerog-active', !paused);
    motionBtn?.classList.toggle('is-paused', paused);
    if (motionLabel) {
      motionLabel.textContent = paused ? '动效已暂停' : '悬浮动效';
    }
  };
  syncMotionUI();

  motionBtn?.addEventListener('click', () => {
    setPhysicsPaused(!isPhysicsPaused());
    syncMotionUI();
    showToast(isPhysicsPaused() ? '已暂停背景与悬浮动效' : '已开启悬浮动效');
  });

  let scrollTicking = false;
  const updateScroll = () => {
    scrollTicking = false;
    const scrollY = window.scrollY;
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const pct = Math.min(1, Math.max(0, scrollY / maxScroll));
    header?.classList.toggle('is-scrolled', scrollY > 36);
    if (progressBar) {
      progressBar.style.transform = `scaleX(${pct.toFixed(4)})`;
    }
  };
  window.addEventListener(
    'scroll',
    () => {
      if (!scrollTicking) {
        scrollTicking = true;
        requestAnimationFrame(updateScroll);
      }
    },
    { passive: true }
  );
  updateScroll();

  // Active navigation link observer
  const secObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          const id = entry.target.dataset.sectionId;
          navLinks.forEach((a) => a.classList.toggle('is-active', a.dataset.section === id));
        }
      }
    },
    { rootMargin: '-38% 0px -48% 0px' }
  );
  sections.forEach((s) => secObserver.observe(s));

  // Hero 3D Mouse Parallax
  const heroStage = document.getElementById('heroStage');
  if (heroStage && window.matchMedia('(pointer: fine)').matches) {
    const floatCards = heroStage.querySelectorAll('.float-card');
    heroStage.addEventListener('pointermove', (e) => {
      if (isPhysicsPaused()) return;
      const rect = heroStage.getBoundingClientRect();
      const nx = (e.clientX - rect.left) / rect.width - 0.5;
      const ny = (e.clientY - rect.top) / rect.height - 0.5;
      floatCards.forEach((card) => {
        const depth = Number(card.dataset.depth || 20);
        card.style.transform = `translate3d(${(nx * depth).toFixed(1)}px, ${(ny * depth).toFixed(1)}px, 0) rotateY(${(nx * 7).toFixed(2)}deg) rotateX(${(-ny * 6).toFixed(2)}deg)`;
      });
    });
    heroStage.addEventListener('pointerleave', () => {
      floatCards.forEach((card) => {
        card.style.transform = '';
      });
    });
  }

  // Copy email chips
  document.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-copy]');
    if (!btn) return;
    const text = btn.getAttribute('data-copy');
    try {
      await navigator.clipboard.writeText(text);
      showToast(`已复制邮箱：${text}`);
    } catch {
      showToast(`邮箱地址：${text}`);
    }
  });

  // Contact dialog
  const contactBtn = document.getElementById('contactBtn');
  const contactDialog = document.getElementById('contactDialog');
  const closeContactBtn = document.getElementById('closeContactBtn');
  contactBtn?.addEventListener('click', () => contactDialog?.showModal());
  closeContactBtn?.addEventListener('click', () => contactDialog?.close());
}

// ============================================================================
// PORTFOLIO ORBITAL CAROUSEL GALLERY & CINEMA PLAYER
// ============================================================================
const portfolioState = {
  categories: [],
  allItems: [],
  filtered: [],
  activeCategory: 'all',
  viewMode: 'carousel', // 'carousel' | 'grid'
  currentIndex: 0,
  autoPlay: false,
  autoTimer: null,
  dialogIndex: 0,
};

function resolveMediaSrc(item) {
  if (item.videoUrl) return item.videoUrl;
  return '/media/portfolio/' + item.relPath.split('/').map(encodeURIComponent).join('/');
}

function resolvePosterSrc(item) {
  if (!item.poster) return '';
  if (item.poster.startsWith('./') || item.poster.startsWith('http')) return item.poster;
  return '.' + item.poster;
}

function getCategoryAccent(catId) {
  const found = portfolioState.categories.find((c) => c.id === catId);
  return found ? found.accent : '#38E8FF';
}

function buildWorkCardMarkup(item, indexInList) {
  const accent = getCategoryAccent(item.categoryId);
  const isLand = item.orientation === 'landscape';
  const subText = item.subtitle || `${item.width}×${item.height}`;
  return `
    <article class="work-card ${isLand ? 'is-landscape' : ''}" style="--card-accent: ${accent}" data-work-id="${item.id}" data-list-index="${indexInList}">
      <div class="work-media">
        <img class="work-poster" src="${resolvePosterSrc(item)}" alt="${escapeHtml(item.title)}" loading="lazy" decoding="async" />
        <video class="work-preview-video" muted loop playsinline preload="none" data-src="${resolveMediaSrc(item)}"></video>
        <div class="work-media-top">
          <span class="work-cat-chip">${escapeHtml(item.categoryName)}</span>
          <span class="work-dur-chip">${item.durationLabel}</span>
        </div>
        <button type="button" class="work-play-btn" data-open-work="${indexInList}" aria-label="播放作品：${escapeHtml(item.title)}">
          <span class="work-play-orb" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="22" height="22"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>
          </span>
        </button>
      </div>
      <div class="work-body">
        <div class="work-title-line">
          <h3 class="work-title" title="${escapeHtml(item.title)}">${escapeHtml(item.title)}</h3>
          <span class="work-idx">#${String(indexInList + 1).padStart(2, '0')}</span>
        </div>
        <div class="work-meta-foot">
          <span class="work-sub" title="${escapeHtml(subText)}">${escapeHtml(subText)}</span>
          <span>${item.width}×${item.height}</span>
        </div>
      </div>
    </article>
  `;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderCategoryTabs() {
  const wrap = document.getElementById('categoryTabs');
  if (!wrap) return;

  const tabs = [
    { id: 'all', name: '全部作品', count: portfolioState.allItems.length, accent: '#38E8FF' },
    ...portfolioState.categories,
  ];

  wrap.innerHTML = tabs
    .map(
      (cat) => `
      <button
        type="button"
        role="tab"
        aria-selected="${portfolioState.activeCategory === cat.id}"
        class="cat-tab${portfolioState.activeCategory === cat.id ? ' is-active' : ''}"
        style="--tab-accent: ${cat.accent}"
        data-cat-id="${cat.id}"
      >
        <span class="cat-dot" aria-hidden="true"></span>
        <span>${escapeHtml(cat.name)}</span>
        <span class="cat-count">${cat.count}</span>
      </button>
    `
    )
    .join('');
}

function updateCategoryBrief() {
  const dot = document.getElementById('briefAccentDot');
  const nameEl = document.getElementById('briefName');
  const tagline = document.getElementById('briefTagline');

  if (portfolioState.activeCategory === 'all') {
    if (dot) {
      dot.style.background = '#38E8FF';
      dot.style.boxShadow = '0 0 12px #38E8FF';
    }
    if (nameEl) nameEl.textContent = '全部作品';
    if (tagline) tagline.textContent = `共收录 ${portfolioState.allItems.length} 部精选视频，覆盖生活服务、游戏买量、AI 自然流与动漫二创`;
  } else {
    const cat = portfolioState.categories.find((c) => c.id === portfolioState.activeCategory);
    if (cat) {
      if (dot) {
        dot.style.background = cat.accent;
        dot.style.boxShadow = `0 0 12px ${cat.accent}`;
      }
      if (nameEl) nameEl.textContent = cat.name;
      if (tagline) tagline.textContent = cat.tagline;
    }
  }
}

function renderPortfolioItems() {
  const track = document.getElementById('portfolioTrack');
  const grid = document.getElementById('portfolioGrid');
  if (!track || !grid) return;

  portfolioState.filtered =
    portfolioState.activeCategory === 'all'
      ? portfolioState.allItems
      : portfolioState.allItems.filter((it) => it.categoryId === portfolioState.activeCategory);

  portfolioState.currentIndex = 0;

  // Render Carousel Slides
  track.innerHTML = portfolioState.filtered
    .map(
      (item, idx) => `
      <li class="carousel-slide${item.orientation === 'landscape' ? ' is-landscape' : ''}${idx === 0 ? ' is-centered' : ''}" data-slide-idx="${idx}">
        ${buildWorkCardMarkup(item, idx)}
      </li>
    `
    )
    .join('');

  // Render Grid View
  grid.innerHTML = portfolioState.filtered.map((item, idx) => buildWorkCardMarkup(item, idx)).join('');

  // Reset scroll to start
  track.scrollTo({ left: 0, behavior: 'auto' });
  updateCategoryBrief();
  syncCarouselFocus();
  attachHoverPreviews(track);
  attachHoverPreviews(grid);
}

function attachHoverPreviews(container) {
  if (window.matchMedia('(pointer: coarse)').matches) return;
  let hoverTimer = null;
  const stopVideo = (video) => {
    if (!video) return;
    video.classList.remove('is-playing');
    video.pause();
    if (video.getAttribute('src')) {
      video.removeAttribute('src');
      video.load();
    }
  };

  container.querySelectorAll('.work-card').forEach((card) => {
    const video = card.querySelector('.work-preview-video');
    if (!video) return;

    card.addEventListener('pointerenter', (e) => {
      if (e.pointerType !== 'mouse' || isPhysicsPaused()) return;
      clearTimeout(hoverTimer);
      hoverTimer = setTimeout(() => {
        const src = video.dataset.src;
        if (!src) return;
        video.src = src;
        video.currentTime = 0.5;
        video
          .play()
          .then(() => video.classList.add('is-playing'))
          .catch(() => {});
      }, 360);
    });

    card.addEventListener('pointerleave', () => {
      clearTimeout(hoverTimer);
      stopVideo(video);
    });
  });
}

function syncCarouselFocus() {
  const track = document.getElementById('portfolioTrack');
  const counter = document.getElementById('carouselCounter');
  const thumb = document.getElementById('scrubberThumb');
  if (!track) return;

  const slides = Array.from(track.querySelectorAll('.carousel-slide'));
  if (!slides.length) return;

  const trackRect = track.getBoundingClientRect();
  const centerX = trackRect.left + trackRect.width / 2;

  let closestIdx = 0;
  let closestDist = Infinity;

  const supportsViewTimeline = CSS.supports('(animation-timeline: view()) and (animation-range: entry)');
  const allowMotion = window.matchMedia('(prefers-reduced-motion: no-preference)').matches;
  const isCoarse = window.matchMedia('(pointer: coarse)').matches;

  slides.forEach((slide, idx) => {
    const rect = slide.getBoundingClientRect();
    const slideCenter = rect.left + rect.width / 2;
    const dist = Math.abs(slideCenter - centerX);
    if (dist < closestDist) {
      closestDist = dist;
      closestIdx = idx;
    }
    // JS fallback scaling only for desktop fine pointers when native view-timeline is missing
    if (!supportsViewTimeline && allowMotion && !isCoarse) {
      const norm = Math.min(1, dist / (trackRect.width * 0.55));
      slide.style.transform = `scale(${(1.03 - norm * 0.16).toFixed(3)})`;
      slide.style.opacity = (1 - norm * 0.42).toFixed(3);
    }
  });

  slides.forEach((s, i) => s.classList.toggle('is-centered', i === closestIdx));
  portfolioState.currentIndex = closestIdx;

  if (counter) {
    counter.textContent = `${String(closestIdx + 1).padStart(2, '0')} / ${String(slides.length).padStart(2, '0')}`;
  }

  if (thumb) {
    const maxScroll = Math.max(1, track.scrollWidth - track.clientWidth);
    const ratio = track.scrollLeft / maxScroll;
    const thumbW = Math.max(12, Math.min(35, 100 / Math.max(1, slides.length / 2.2)));
    thumb.style.width = `${thumbW}%`;
    thumb.style.transform = `translateX(${((100 - thumbW) / thumbW * 100 * ratio).toFixed(2)}%)`;
  }
}

function scrollToSlide(index) {
  const track = document.getElementById('portfolioTrack');
  if (!track) return;
  const slides = track.querySelectorAll('.carousel-slide');
  if (!slides.length) return;
  const clamped = (index + slides.length) % slides.length;
  const target = slides[clamped];
  const left = target.offsetLeft - (track.clientWidth - target.clientWidth) / 2;
  track.scrollTo({ left, behavior: 'smooth' });
}

function setCarouselAutoPlay(enabled) {
  const btn = document.getElementById('carouselAutoBtn');
  const label = document.getElementById('carouselAutoLabel');
  const icon = document.getElementById('autoPlayIconPath');
  portfolioState.autoPlay = enabled;
  clearInterval(portfolioState.autoTimer);

  if (btn) btn.classList.toggle('is-active', enabled);
  if (label) label.textContent = enabled ? '暂停轮播' : '自动轮播';
  if (icon) {
    icon.setAttribute('d', enabled ? 'M5 4h3v10H5zm5 0h3v10h-3z' : 'M5 4v10l9-5z');
  }

  if (enabled) {
    portfolioState.autoTimer = setInterval(() => {
      if (portfolioState.viewMode !== 'carousel') return;
      scrollToSlide(portfolioState.currentIndex + 1);
    }, 3600);
  }
}

function initHeroMonitorRotator() {
  const img = document.getElementById('heroMonitorImg');
  const catEl = document.getElementById('heroMonitorCat');
  const titleEl = document.getElementById('heroMonitorTitle');
  const metaEl = document.getElementById('heroMonitorMeta');
  const trigger = document.getElementById('heroMonitorTrigger');
  if (!img || !portfolioState.allItems.length) return;

  // Pick 1 representative portrait work per category (plus top picks)
  const picks = [];
  for (const cat of portfolioState.categories) {
    const first = portfolioState.allItems.find((i) => i.categoryId === cat.id && i.orientation === 'portrait')
      || portfolioState.allItems.find((i) => i.categoryId === cat.id);
    if (first) picks.push(first);
  }
  if (!picks.length) return;

  let idx = 0;
  const renderPick = (item) => {
    img.style.opacity = '0.25';
    setTimeout(() => {
      img.src = resolvePosterSrc(item);
      img.alt = item.title;
      img.style.opacity = '1';
    }, 160);
    if (catEl) catEl.textContent = item.categoryName;
    if (titleEl) titleEl.textContent = item.title;
    if (metaEl) metaEl.textContent = `${item.width}×${item.height} · ${item.durationLabel}`;
  };

  renderPick(picks[0]);

  trigger?.addEventListener('click', () => {
    const currentItem = picks[idx];
    // Open directly in cinema dialog using allItems index
    portfolioState.activeCategory = 'all';
    renderCategoryTabs();
    renderPortfolioItems();
    const fullIdx = portfolioState.filtered.findIndex((x) => x.id === currentItem.id);
    openVideoDialog(fullIdx >= 0 ? fullIdx : 0);
  });

  setInterval(() => {
    if (isPhysicsPaused()) return;
    idx = (idx + 1) % picks.length;
    renderPick(picks[idx]);
  }, 4200);
}

// Cinema Video Dialog
const videoDialog = document.getElementById('videoDialog');
const cinemaPlayer = document.getElementById('cinemaPlayer');

function loadDialogVideo(index) {
  const list = portfolioState.filtered;
  if (!list.length) return;
  const clamped = (index + list.length) % list.length;
  portfolioState.dialogIndex = clamped;
  const item = list[clamped];

  document.getElementById('videoDialogCat').textContent = item.categoryName;
  document.getElementById('videoDialogTitle').textContent = item.title;
  document.getElementById('videoDialogSub').textContent = item.subtitle || '';
  document.getElementById('videoDialogIndex').textContent = `${String(clamped + 1).padStart(2, '0')} / ${String(list.length).padStart(2, '0')}`;
  document.getElementById('videoSpecRes').textContent = `分辨率: ${item.width} × ${item.height}`;
  document.getElementById('videoSpecDur').textContent = `时长: ${item.durationLabel}`;
  document.getElementById('videoSpecSize').textContent = `体积: ${item.sizeMB} MB`;
  document.getElementById('videoSpecFile').textContent = `文件: ${item.filename}`;

  if (cinemaPlayer) {
    // Lock exact aspect-ratio BEFORE loading metadata so video never jumps position on mobile/WebView
    if (item.width && item.height) {
      cinemaPlayer.style.aspectRatio = `${item.width} / ${item.height}`;
    } else {
      cinemaPlayer.style.aspectRatio = '';
    }
    cinemaPlayer.poster = resolvePosterSrc(item);
    cinemaPlayer.src = resolveMediaSrc(item);
    cinemaPlayer.play().catch(() => {});
  }
}

function openVideoDialog(listIndex) {
  if (!videoDialog) return;
  setCarouselAutoPlay(false);
  setPhysicsModalLock(true);
  loadDialogVideo(listIndex);
  if (!videoDialog.open) {
    videoDialog.showModal();
  }
}

function initPortfolioEvents() {
  const tabsWrap = document.getElementById('categoryTabs');
  const track = document.getElementById('portfolioTrack');
  const grid = document.getElementById('portfolioGrid');
  const prevBtn = document.getElementById('carouselPrev');
  const nextBtn = document.getElementById('carouselNext');
  const autoBtn = document.getElementById('carouselAutoBtn');
  const modeCarouselBtn = document.getElementById('viewModeCarousel');
  const modeGridBtn = document.getElementById('viewModeGrid');
  const carouselWrapper = document.getElementById('carouselWrapper');
  const scrubberWrap = document.getElementById('carouselScrubberWrap');
  const scrubberTrack = document.getElementById('scrubberTrack');

  tabsWrap?.addEventListener('click', (e) => {
    const tab = e.target.closest('[data-cat-id]');
    if (!tab) return;
    portfolioState.activeCategory = tab.dataset.catId;
    renderCategoryTabs();
    renderPortfolioItems();
  });

  prevBtn?.addEventListener('click', () => scrollToSlide(portfolioState.currentIndex - 1));
  nextBtn?.addEventListener('click', () => scrollToSlide(portfolioState.currentIndex + 1));
  autoBtn?.addEventListener('click', () => setCarouselAutoPlay(!portfolioState.autoPlay));

  const switchView = (mode) => {
    portfolioState.viewMode = mode;
    const isCarousel = mode === 'carousel';
    modeCarouselBtn?.classList.toggle('is-active', isCarousel);
    modeCarouselBtn?.setAttribute('aria-pressed', String(isCarousel));
    modeGridBtn?.classList.toggle('is-active', !isCarousel);
    modeGridBtn?.setAttribute('aria-pressed', String(!isCarousel));
    if (carouselWrapper) carouselWrapper.hidden = !isCarousel;
    if (scrubberWrap) scrubberWrap.hidden = !isCarousel;
    if (grid) grid.hidden = isCarousel;
    if (!isCarousel) setCarouselAutoPlay(false);
  };

  modeCarouselBtn?.addEventListener('click', () => switchView('carousel'));
  modeGridBtn?.addEventListener('click', () => switchView('grid'));

  // Scroll & Drag on Carousel Track
  if (track) {
    let rafScroll = 0;
    track.addEventListener(
      'scroll',
      () => {
        cancelAnimationFrame(rafScroll);
        rafScroll = requestAnimationFrame(syncCarouselFocus);
      },
      { passive: true }
    );

    // Mouse drag scrolling
    let isDown = false;
    let startX = 0;
    let startLeft = 0;
    let dragged = false;

    track.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      isDown = true;
      dragged = false;
      startX = e.clientX;
      startLeft = track.scrollLeft;
      track.classList.add('is-dragging');
    });

    window.addEventListener('pointermove', (e) => {
      if (!isDown) return;
      const dx = e.clientX - startX;
      if (Math.abs(dx) > 6) dragged = true;
      track.scrollLeft = startLeft - dx * 1.25;
    });

    window.addEventListener('pointerup', () => {
      if (!isDown) return;
      isDown = false;
      track.classList.remove('is-dragging');
    });

    track.addEventListener('click', (e) => {
      if (dragged) {
        e.preventDefault();
        e.stopPropagation();
        dragged = false;
        return;
      }
      const btn = e.target.closest('[data-open-work]');
      if (btn) openVideoDialog(Number(btn.dataset.openWork));
    });

    // Keyboard navigation when carousel is focused
    track.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        scrollToSlide(portfolioState.currentIndex + 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        scrollToSlide(portfolioState.currentIndex - 1);
      }
    });
  }

  grid?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-open-work]');
    if (btn) openVideoDialog(Number(btn.dataset.openWork));
  });

  // Scrubber click-to-jump
  scrubberTrack?.addEventListener('click', (e) => {
    if (!track) return;
    const rect = scrubberTrack.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const maxScroll = Math.max(0, track.scrollWidth - track.clientWidth);
    track.scrollTo({ left: ratio * maxScroll, behavior: 'smooth' });
  });

  // Cinema Dialog Controls
  document.getElementById('videoCloseBtn')?.addEventListener('click', () => videoDialog?.close());
  document.getElementById('videoPrevBtn')?.addEventListener('click', () => loadDialogVideo(portfolioState.dialogIndex - 1));
  document.getElementById('videoNextBtn')?.addEventListener('click', () => loadDialogVideo(portfolioState.dialogIndex + 1));

  videoDialog?.addEventListener('close', () => {
    if (cinemaPlayer) {
      cinemaPlayer.pause();
      cinemaPlayer.removeAttribute('src');
      cinemaPlayer.load();
    }
  });

  videoDialog?.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') loadDialogVideo(portfolioState.dialogIndex - 1);
    if (e.key === 'ArrowRight') loadDialogVideo(portfolioState.dialogIndex + 1);
  });
}

async function loadPortfolio() {
  try {
    const isLocalHost = ['127.0.0.1', 'localhost'].includes(window.location.hostname);
    let res = isLocalHost ? await fetch('/api/portfolio').catch(() => null) : null;
    if (!res || !res.ok) {
      res = await fetch('./data/portfolio.json');
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    portfolioState.categories = data.categories || [];
    portfolioState.allItems = data.items || [];
    renderCategoryTabs();
    renderPortfolioItems();
    initHeroMonitorRotator();
  } catch (err) {
    console.error('Failed to load portfolio:', err);
    const track = document.getElementById('portfolioTrack');
    if (track) {
      track.innerHTML = `<li style="padding:36px;color:var(--text-secondary);">作品集清单加载失败，请刷新重试。</li>`;
    }
  }
}

// ============================================================================
// BOOTSTRAP
// ============================================================================
installDialogHelpers();
initThemeToggle();
initPreloader();
initChromeAndMotion();
initPortfolioEvents();
loadPortfolio();
