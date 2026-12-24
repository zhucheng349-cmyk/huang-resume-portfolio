import { showToast } from './app.js?v=9';

// ============================================================================
// CAMPAIGN DATA CASES — DISCREET UPLOAD & LOCAL PERSISTENT STORAGE
// ============================================================================

const RESERVED_BLUEPRINTS = [
  {
    slotCode: '01',
    category: '酒店优惠券',
    platform: '巨量引擎 / 飞猪推广',
    title: '酒店优惠券投放数据案例',
    desc: '预留位置，可导入飞猪酒店推广的消耗曲线、转化数据或单条跑量素材后台截图。',
    metrics: ['消耗金额', 'ROI / 转化', '点击率'],
    chartPath: 'M4 88 C32 82, 54 64, 88 58 C122 52, 152 24, 198 18 C222 14, 240 8, 256 6',
  },
  {
    slotCode: '02',
    category: '淘宝闪购外卖',
    platform: '巨量星图 / 千川',
    title: '淘宝闪购外卖大促数据案例',
    desc: '预留位置，可导入外卖优惠、星图任务单条消耗与互动转化复盘截图。',
    metrics: ['曝光 / 播放', '互动转化', '投放时间'],
    chartPath: 'M4 86 C36 86, 62 46, 98 52 C136 58, 166 22, 206 26 C228 28, 244 12, 256 10',
  },
  {
    slotCode: '03',
    category: 'AI自然流',
    platform: '抖音自然流',
    title: 'AI 工作流与自然流投放案例',
    desc: '预留位置，可导入 AI 制作素材的自然流播放数据与团队提效成果截图。',
    metrics: ['单日曝光', '完播表现', '效率对比'],
    chartPath: 'M4 90 C44 82, 74 72, 114 48 C154 24, 186 30, 220 14 C236 8, 248 6, 256 4',
  },
];

const state = {
  items: [],
  filter: 'all',
  useServer: false,
  pendingImageDataUrl: '',
  editingId: '',
};

const IDB_NAME = 'huang_campaign_cases';
const IDB_STORE = 'cases';

function openIDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(IDB_STORE)) {
        req.result.createObjectStore(IDB_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGetAll() {
  const db = await openIDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readonly');
    const req = tx.objectStore(IDB_STORE).getAll();
    req.onsuccess = () => {
      const list = req.result || [];
      list.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      resolve(list);
    };
    req.onerror = () => reject(req.error);
  });
}

async function idbPut(item) {
  const db = await openIDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(item);
    tx.oncomplete = () => resolve(item);
    tx.onerror = () => reject(tx.error);
  });
}

async function idbDelete(id) {
  const db = await openIDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('读取图片失败'));
    reader.readAsDataURL(file);
  });
}

async function detectStorageBackend() {
  const isLocalHost = ['127.0.0.1', 'localhost'].includes(window.location.hostname);
  if (isLocalHost) {
    try {
      const res = await fetch('/api/health', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json().catch(() => null);
        if (data && data.ok) {
          state.useServer = true;
          return;
        }
      }
    } catch {
      // Fall through to static read-only mode
    }
  }
  state.useServer = false;
  const uploadBtn = document.getElementById('openUploadModalBtn');
  if (uploadBtn) uploadBtn.hidden = true;
}

function resolveCampaignImage(url) {
  if (!url) return '';
  if (url.startsWith('data:') || url.startsWith('http') || url.startsWith('./')) return url;
  if (!state.useServer && url.startsWith('/')) return '.' + url;
  return url;
}

async function loadCampaigns() {
  if (state.useServer) {
    try {
      const res = await fetch('/api/campaigns', { cache: 'no-store' });
      const data = await res.json();
      state.items = Array.isArray(data.items) ? data.items : [];
    } catch {
      state.items = [];
    }
  } else {
    try {
      const res = await fetch('./data/campaigns.json', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        state.items = Array.isArray(data.items) ? data.items : [];
      } else {
        state.items = [];
      }
    } catch {
      state.items = [];
    }
  }
  renderCampaigns();
}

async function createCampaign(payload) {
  if (state.useServer) {
    const res = await fetch('/api/campaigns', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || '上传失败');
    state.items.unshift(data.item);
    return data.item;
  } else {
    const item = {
      id: `camp-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
      ...payload,
      imageUrl: payload.imageDataUrl,
      createdAt: new Date().toISOString(),
    };
    delete item.imageDataUrl;
    await idbPut(item);
    state.items.unshift(item);
    return item;
  }
}

async function updateCampaign(id, payload) {
  if (state.useServer) {
    const res = await fetch(`/api/campaigns/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || '更新失败');
    const idx = state.items.findIndex((i) => i.id === id);
    if (idx !== -1) state.items[idx] = data.item;
    return data.item;
  } else {
    const idx = state.items.findIndex((i) => i.id === id);
    if (idx === -1) throw new Error('案例不存在');
    const next = {
      ...state.items[idx],
      ...payload,
      updatedAt: new Date().toISOString(),
    };
    if (payload.imageDataUrl) {
      next.imageUrl = payload.imageDataUrl;
      delete next.imageDataUrl;
    }
    await idbPut(next);
    state.items[idx] = next;
    return next;
  }
}

async function removeCampaign(id) {
  if (state.useServer) {
    const res = await fetch(`/api/campaigns/${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (!res.ok) throw new Error('删除失败');
  } else {
    await idbDelete(id);
  }
  state.items = state.items.filter((i) => i.id !== id);
}

// ============================================================================
// RENDERING
// ============================================================================
function renderCampaigns() {
  const grid = document.getElementById('campaignGrid');
  if (!grid) return;

  const visible =
    state.filter === 'all'
      ? state.items
      : state.items.filter((item) => item.category === state.filter);

  if (state.items.length === 0) {
    if (state.useServer) {
      grid.innerHTML = RESERVED_BLUEPRINTS.map(
        (bp) => `
        <button type="button" class="blueprint-slot" data-blueprint-cat="${escapeHtml(bp.category)}" data-blueprint-platform="${escapeHtml(bp.platform)}">
          <div class="blueprint-head">
            <span class="blueprint-badge">${escapeHtml(bp.category)}</span>
            <span class="blueprint-slot-id">预留位 ${bp.slotCode}</span>
          </div>
          <div class="blueprint-chart" aria-hidden="true">
            <svg viewBox="0 0 260 96" preserveAspectRatio="none">
              <defs>
                <linearGradient id="grad-${bp.slotCode}" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="rgba(14,165,233,0.28)" />
                  <stop offset="100%" stop-color="rgba(14,165,233,0)" />
                </linearGradient>
              </defs>
              <path d="${bp.chartPath} L256 96 L4 96 Z" fill="url(#grad-${bp.slotCode})" />
              <path d="${bp.chartPath}" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linecap="round" />
            </svg>
            <span class="blueprint-overlay-cta">导入数据截图</span>
          </div>
          <div class="blueprint-body">
            <h3>${escapeHtml(bp.title)}</h3>
            <p>${escapeHtml(bp.desc)}</p>
          </div>
          <div class="blueprint-placeholders">
            ${bp.metrics.map((m) => `<span>${escapeHtml(m)}</span>`).join('')}
          </div>
        </button>
      `
      ).join('');
    } else {
      // Public read-only showcase cards when no screenshots have been published yet
      grid.innerHTML = RESERVED_BLUEPRINTS.map(
        (bp) => `
        <article class="blueprint-slot is-readonly">
          <div class="blueprint-head">
            <span class="blueprint-badge">${escapeHtml(bp.category)}</span>
            <span class="blueprint-slot-id">数据脱敏归档中</span>
          </div>
          <div class="blueprint-chart" aria-hidden="true">
            <svg viewBox="0 0 260 96" preserveAspectRatio="none">
              <defs>
                <linearGradient id="grad-${bp.slotCode}" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="rgba(14,165,233,0.28)" />
                  <stop offset="100%" stop-color="rgba(14,165,233,0)" />
                </linearGradient>
              </defs>
              <path d="${bp.chartPath} L256 96 L4 96 Z" fill="url(#grad-${bp.slotCode})" />
              <path d="${bp.chartPath}" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linecap="round" />
            </svg>
          </div>
          <div class="blueprint-body">
            <h3>${escapeHtml(bp.title)}</h3>
            <p>历史投放后台数据与消耗明细整理中，现场面试可直接查阅完整数据复盘与账户表现。</p>
          </div>
          <div class="blueprint-placeholders">
            ${bp.metrics.map((m) => `<span>${escapeHtml(m)}</span>`).join('')}
          </div>
        </article>
      `
      ).join('');
    }
    return;
  }

  if (visible.length === 0) {
    grid.innerHTML = `
      <div class="glass-panel" style="grid-column:1/-1;padding:38px;text-align:center;color:var(--text-secondary);">
        当前「${escapeHtml(state.filter)}」类目下暂无已公开展示的案例。
      </div>
    `;
    return;
  }

  grid.innerHTML = visible
    .map((item) => {
      const metrics = [
        item.spend ? { k: '消耗金额', v: item.spend } : null,
        item.roi ? { k: 'ROI / 转化', v: item.roi } : null,
        item.ctr ? { k: '点击率', v: item.ctr } : null,
        item.impressions ? { k: '曝光 / 播放', v: item.impressions } : null,
      ].filter(Boolean);

      return `
      <article class="campaign-card" data-camp-id="${item.id}">
        <div class="campaign-thumb-wrap" data-inspect-camp="${item.id}" role="button" tabindex="0" aria-label="放大查看：${escapeHtml(item.title)}">
          <img src="${resolveCampaignImage(item.imageUrl)}" alt="${escapeHtml(item.title)}" loading="lazy" decoding="async" />
          <div class="campaign-thumb-badges">
            <span class="camp-badge">${escapeHtml(item.category)}</span>
            ${item.platform ? `<span class="camp-badge camp-badge-platform">${escapeHtml(item.platform)}</span>` : ''}
          </div>
        </div>
        <div class="campaign-card-body">
          <div class="campaign-card-head">
            <h3>${escapeHtml(item.title)}</h3>
            ${item.period ? `<span class="campaign-period">${escapeHtml(item.period)}</span>` : ''}
          </div>
          ${
            metrics.length
              ? `<div class="campaign-metrics">
                  ${metrics.map((m) => `<div class="metric-chip"><span>${m.k}</span><strong>${escapeHtml(m.v)}</strong></div>`).join('')}
                </div>`
              : ''
          }
          ${item.notes ? `<p class="campaign-notes">${escapeHtml(item.notes)}</p>` : ''}
          <div class="campaign-card-actions">
            <button type="button" class="card-mini-btn" data-inspect-camp="${item.id}">查看大图</button>
            ${
              state.useServer
                ? `<div class="card-action-group">
                    <button type="button" class="card-mini-btn" data-edit-camp="${item.id}">编辑</button>
                    <button type="button" class="card-mini-btn danger" data-delete-camp="${item.id}">删除</button>
                  </div>`
                : ''
            }
          </div>
        </div>
      </article>
    `;
    })
    .join('');
}

// ============================================================================
// FORM MODAL & IMAGE HANDLING
// ============================================================================
const formDialog = document.getElementById('campaignFormDialog');
const form = document.getElementById('campaignForm');
const previewImg = document.getElementById('campImagePreview');
const emptyState = document.getElementById('campImageEmpty');
const fileHint = document.getElementById('campFileHint');

function setFormPreview(dataUrl, label = '') {
  state.pendingImageDataUrl = dataUrl;
  if (dataUrl) {
    previewImg.src = dataUrl;
    previewImg.hidden = false;
    emptyState.hidden = true;
    fileHint.textContent = label || '已选择图片 · 点击可更换';
  } else {
    previewImg.removeAttribute('src');
    previewImg.hidden = true;
    emptyState.hidden = false;
    fileHint.textContent = '尚未选择图片';
  }
}

function openCreateModal({ presetCategory = '酒店优惠券', presetPlatform = '巨量引擎', file = null } = {}) {
  state.editingId = '';
  form.reset();
  document.getElementById('campaignFormTitle').textContent = '添加投放数据案例';
  document.getElementById('submitCampaignFormBtn').textContent = '保存案例';
  document.getElementById('campEditId').value = '';
  document.getElementById('campCategory').value = presetCategory;
  document.getElementById('campPlatform').value = presetPlatform;
  setFormPreview('');

  if (file) {
    loadFileIntoModal(file);
  }
  formDialog.showModal();
}

function openEditModal(item) {
  state.editingId = item.id;
  document.getElementById('campaignFormTitle').textContent = '编辑投放数据案例';
  document.getElementById('submitCampaignFormBtn').textContent = '保存修改';
  document.getElementById('campEditId').value = item.id;
  document.getElementById('campTitle').value = item.title || '';
  document.getElementById('campCategory').value = item.category || '信息流投放';
  document.getElementById('campPlatform').value = item.platform || '';
  document.getElementById('campSpend').value = item.spend || '';
  document.getElementById('campRoi').value = item.roi || '';
  document.getElementById('campCtr').value = item.ctr || '';
  document.getElementById('campImpressions').value = item.impressions || '';
  document.getElementById('campPeriod').value = item.period || '';
  document.getElementById('campNotes').value = item.notes || '';

  state.pendingImageDataUrl = '';
  previewImg.src = item.imageUrl;
  previewImg.hidden = false;
  emptyState.hidden = true;
  fileHint.textContent = '保留当前图片 · 点击可更换';
  formDialog.showModal();
}

async function loadFileIntoModal(file) {
  if (!file || !file.type.startsWith('image/')) {
    showToast('请选择有效的图片格式（PNG / JPG / WebP / GIF）', 'error');
    return;
  }
  const dataUrl = await fileToDataUrl(file);
  setFormPreview(dataUrl, `${file.name} (${(file.size / 1024).toFixed(0)} KB)`);
  const titleInput = document.getElementById('campTitle');
  if (titleInput && !titleInput.value.trim()) {
    titleInput.value = file.name.replace(/\.[^.]+$/, '');
  }
}

async function handleIncomingFiles(fileList) {
  const images = Array.from(fileList || []).filter((f) => f.type.startsWith('image/'));
  if (!images.length) {
    showToast('未检测到图片文件', 'error');
    return;
  }
  if (images.length === 1) {
    openCreateModal({ file: images[0] });
    return;
  }
  let uploaded = 0;
  for (const file of images) {
    try {
      const dataUrl = await fileToDataUrl(file);
      await createCampaign({
        title: file.name.replace(/\.[^.]+$/, ''),
        category: state.filter === 'all' ? '信息流投放' : state.filter,
        platform: '巨量引擎',
        imageDataUrl: dataUrl,
      });
      uploaded++;
    } catch (err) {
      console.error(err);
    }
  }
  if (formDialog?.open) formDialog.close();
  renderCampaigns();
  showToast(`已批量导入 ${uploaded} 张投放数据图片`);
}

// ============================================================================
// ZOOMABLE IMAGE LIGHTBOX
// ============================================================================
const lightboxDialog = document.getElementById('imageLightboxDialog');
const lightboxImg = document.getElementById('lightboxImg');

function setLightboxZoom(zoom) {
  if (lightboxImg) {
    lightboxImg.style.transform = `scale(${zoom})`;
  }
  document.querySelectorAll('[data-zoom]').forEach((btn) => {
    btn.classList.toggle('is-active', Number(btn.dataset.zoom) === zoom);
  });
}

function openImageLightbox(item) {
  document.getElementById('lightboxCat').textContent = item.category || '投放案例';
  document.getElementById('lightboxTitle').textContent = item.title || '投放数据案例';
  document.getElementById('lightboxPlatform').textContent = [item.platform, item.period].filter(Boolean).join(' · ');
  lightboxImg.src = resolveCampaignImage(item.imageUrl);
  lightboxImg.alt = item.title;

  const metricsEl = document.getElementById('lightboxMetrics');
  const tags = [
    item.spend ? `消耗 ${item.spend}` : '',
    item.roi ? `ROI ${item.roi}` : '',
    item.ctr ? `点击率 ${item.ctr}` : '',
    item.impressions ? `曝光 ${item.impressions}` : '',
  ].filter(Boolean);
  metricsEl.innerHTML = tags.map((t) => `<span>${escapeHtml(t)}</span>`).join('');
  document.getElementById('lightboxNotes').textContent = item.notes || '';

  setLightboxZoom(1);
  lightboxDialog.showModal();
}

// ============================================================================
// EVENT WIRING
// ============================================================================
function initCampaignEvents() {
  const dropRegion = document.getElementById('campaignDropRegion');
  const quickInput = document.getElementById('quickFileInput');
  const openBtn = document.getElementById('openUploadModalBtn');
  const batchBtn = document.getElementById('batchUploadTrigger');
  const filterBar = document.getElementById('campaignFilterBar');
  const grid = document.getElementById('campaignGrid');
  const formFileInput = document.getElementById('campFileInput');
  const formImageBox = document.getElementById('formImageBox');

  openBtn?.addEventListener('click', () => openCreateModal());
  batchBtn?.addEventListener('click', () => quickInput?.click());
  document.getElementById('closeCampaignFormBtn')?.addEventListener('click', () => formDialog.close());
  document.getElementById('cancelCampaignFormBtn')?.addEventListener('click', () => formDialog.close());
  document.getElementById('lightboxCloseBtn')?.addEventListener('click', () => lightboxDialog.close());

  quickInput?.addEventListener('change', (e) => {
    if (e.target.files?.length) handleIncomingFiles(e.target.files);
    e.target.value = '';
  });

  // Discreet drag-and-drop directly onto the campaigns section grid (local editor mode only)
  ['dragenter', 'dragover'].forEach((evt) => {
    dropRegion?.addEventListener(evt, (e) => {
      if (!state.useServer) return;
      e.preventDefault();
      dropRegion.classList.add('is-dragover');
    });
  });
  ['dragleave', 'drop'].forEach((evt) => {
    dropRegion?.addEventListener(evt, (e) => {
      if (!state.useServer) return;
      e.preventDefault();
      dropRegion.classList.remove('is-dragover');
    });
  });
  dropRegion?.addEventListener('drop', (e) => {
    if (!state.useServer) return;
    if (e.dataTransfer?.files?.length) handleIncomingFiles(e.dataTransfer.files);
  });

  // Modal image picker & drag-and-drop
  formFileInput?.addEventListener('change', (e) => {
    if (e.target.files?.[0]) loadFileIntoModal(e.target.files[0]);
    e.target.value = '';
  });
  ['dragenter', 'dragover'].forEach((evt) => {
    formImageBox?.addEventListener(evt, (e) => {
      e.preventDefault();
      formImageBox.classList.add('is-dragover');
    });
  });
  ['dragleave', 'drop'].forEach((evt) => {
    formImageBox?.addEventListener(evt, (e) => {
      e.preventDefault();
      formImageBox.classList.remove('is-dragover');
    });
  });
  formImageBox?.addEventListener('drop', (e) => {
    if (e.dataTransfer?.files?.[0]) loadFileIntoModal(e.dataTransfer.files[0]);
  });

  // Ctrl+V screenshot paste (local editor mode only)
  window.addEventListener('paste', (e) => {
    if (!state.useServer) return;
    const items = e.clipboardData?.items;
    if (!items) return;
    const section = document.getElementById('campaigns');
    const inView = section
      ? section.getBoundingClientRect().top < window.innerHeight && section.getBoundingClientRect().bottom > 0
      : false;
    if (!formDialog?.open && !inView) return;

    for (const it of items) {
      if (it.type.startsWith('image/')) {
        const file = it.getAsFile();
        if (!file) continue;
        if (formDialog?.open) {
          loadFileIntoModal(file);
        } else {
          openCreateModal({ file });
        }
        showToast('已从剪贴板导入图片');
        break;
      }
    }
  });

  // Submit form
  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const isEdit = Boolean(state.editingId);
    if (!isEdit && !state.pendingImageDataUrl) {
      showToast('请先选择或粘贴一张投放数据图片', 'error');
      return;
    }

    const submitBtn = document.getElementById('submitCampaignFormBtn');
    const prevText = submitBtn.textContent;
    submitBtn.disabled = true;
    submitBtn.textContent = '保存中…';

    const payload = {
      title: document.getElementById('campTitle').value.trim(),
      category: document.getElementById('campCategory').value,
      platform: document.getElementById('campPlatform').value.trim(),
      spend: document.getElementById('campSpend').value.trim(),
      roi: document.getElementById('campRoi').value.trim(),
      ctr: document.getElementById('campCtr').value.trim(),
      impressions: document.getElementById('campImpressions').value.trim(),
      period: document.getElementById('campPeriod').value.trim(),
      notes: document.getElementById('campNotes').value.trim(),
    };
    if (state.pendingImageDataUrl) {
      payload.imageDataUrl = state.pendingImageDataUrl;
    }

    try {
      if (isEdit) {
        await updateCampaign(state.editingId, payload);
        showToast('投放案例已更新');
      } else {
        await createCampaign(payload);
        showToast('投放案例已保存');
      }
      renderCampaigns();
      formDialog.close();
    } catch (err) {
      showToast(err.message || '保存失败', 'error');
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = prevText;
    }
  });

  // Filter buttons
  filterBar?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-camp-cat]');
    if (!btn) return;
    state.filter = btn.dataset.campCat;
    filterBar.querySelectorAll('.mini-filter').forEach((b) => b.classList.toggle('is-active', b === btn));
    renderCampaigns();
  });

  // Grid actions
  grid?.addEventListener('click', async (e) => {
    const bp = e.target.closest('[data-blueprint-cat]');
    if (bp) {
      openCreateModal({
        presetCategory: bp.dataset.blueprintCat,
        presetPlatform: bp.dataset.blueprintPlatform,
      });
      return;
    }

    const inspectEl = e.target.closest('[data-inspect-camp]');
    if (inspectEl) {
      const item = state.items.find((x) => x.id === inspectEl.dataset.inspectCamp);
      if (item) openImageLightbox(item);
      return;
    }

    const editEl = e.target.closest('[data-edit-camp]');
    if (editEl) {
      const item = state.items.find((x) => x.id === editEl.dataset.editCamp);
      if (item) openEditModal(item);
      return;
    }

    const delEl = e.target.closest('[data-delete-camp]');
    if (delEl) {
      const id = delEl.dataset.deleteCamp;
      const item = state.items.find((x) => x.id === id);
      if (!item) return;
      if (!window.confirm(`确定删除案例「${item.title}」吗？`)) return;
      try {
        await removeCampaign(id);
        renderCampaigns();
        showToast('已删除该案例');
      } catch (err) {
        showToast(err.message || '删除失败', 'error');
      }
    }
  });

  document.querySelectorAll('[data-zoom]').forEach((btn) => {
    btn.addEventListener('click', () => setLightboxZoom(Number(btn.dataset.zoom)));
  });
}

(async function initVault() {
  initCampaignEvents();
  await detectStorageBackend();
  await loadCampaigns();
})();
