/* 媒体自适应缩放 —— 设置面板逻辑  v1.12.0 */

const DEFAULTS = {
  enabled: true,
  scale: 0.95,
  background: false,
  dblclick: true
};

const AS_DEFAULTS = {
  asEnabled: true,
  asRules: []
};

const EDGE_DEFAULTS = {
  edgeEnabled: true,
  edgeOnAll: true,
  exRules: []
};

const el = {
  enabled: document.getElementById('enabled'),
  scale: document.getElementById('scale'),
  scaleVal: document.getElementById('scaleVal'),
  background: document.getElementById('background'),
  dblclick: document.getElementById('dblclick'),
  asEnabled: document.getElementById('asEnabled'),
  asDesc: document.getElementById('asDesc'),
  addSite: document.getElementById('addSite'),
  openOptions: document.getElementById('openOptions'),
  scrollNow: document.getElementById('scrollNow'),
  jumpBottom: document.getElementById('jumpBottom'),
  edgeEnabled: document.getElementById('edgeEnabled'),
  edgeDesc: document.getElementById('edgeDesc'),
  edgeShow: document.getElementById('edgeShow'),
  edgeHide: document.getElementById('edgeHide'),
  excludeSite: document.getElementById('excludeSite'),
  edgeStyle: document.getElementById('edgeStyle'),
  reset: document.getElementById('reset'),
  statusText: document.getElementById('statusText'),
  tip: document.getElementById('tip'),
  toast: document.getElementById('toast')
};

let settings = Object.assign({}, DEFAULTS);
let as = Object.assign({}, AS_DEFAULTS);
let edge = Object.assign({}, EDGE_DEFAULTS);
let activeTab = null;
let injectable = true;
let toastTimer = null;

/* ---------- 工具 ---------- */

function paintSlider() {
  const min = Number(el.scale.min);
  const max = Number(el.scale.max);
  const val = Number(el.scale.value);
  const pct = ((val - min) / (max - min)) * 100;
  el.scale.style.background =
    `linear-gradient(90deg, #2f6bff 0%, #2f6bff ${pct}%, #e2e5ec ${pct}%, #e2e5ec 100%)`;
  el.scaleVal.textContent = val + '%';
}

function render() {
  el.enabled.checked = !!settings.enabled;
  el.background.checked = !!settings.background;
  el.dblclick.checked = !!settings.dblclick;
  el.scale.value = Math.round((Number(settings.scale) || 0.95) * 100);
  paintSlider();

  el.asEnabled.checked = as.asEnabled !== false;
  const n = (as.asRules || []).length;
  el.asDesc.textContent = n === 0 ? '暂无规则，点下方按钮添加' : `已保存 ${n} 条规则`;

  el.edgeEnabled.checked = edge.edgeEnabled !== false;
  const nEx = (edge.exRules || []).length;
  el.edgeDesc.textContent = (edge.edgeOnAll ? '所有网页' : '仅规则页') + ' · 右下角网格，Alt 拖动可移位' + (nEx ? ` · 已排除 ${nEx} 个站点` : '');
}

function toast(msg) {
  el.toast.textContent = msg;
  el.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.toast.classList.remove('show'), 2000);
}

async function getActiveTab() {
  try {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    return tabs && tabs[0] ? tabs[0] : null;
  } catch (e) {
    return null;
  }
}

/* 页面打开早于安装/更新时，按需注入一次 */
async function ensureInjected(tabId) {
  try {
    await chrome.tabs.sendMessage(tabId, { type: 'maf-ping' });
    return true;
  } catch (e) {
    // 没有内容脚本，尝试注入
  }
  try {
    await chrome.scripting.insertCSS({ target: { tabId, allFrames: true }, files: ['content.css'] });
    await chrome.scripting.executeScript({ target: { tabId, allFrames: true }, files: ['content.js'] });
    return true;
  } catch (e) {
    return false;
  }
}

async function send(msg) {
  if (!activeTab || activeTab.id == null || !injectable) return null;
  try {
    return await chrome.tabs.sendMessage(activeTab.id, msg);
  } catch (e) {
    return null;
  }
}

async function pushToPage() {
  await send({ type: 'maf-apply', settings });
}

function save(patch) {
  Object.assign(settings, patch);
  chrome.storage.sync.set(patch);
  render();
  pushToPage();
}

function saveAs(patch) {
  Object.assign(as, patch);
  chrome.storage.sync.set(patch);
  render();
}

function saveEdge(patch) {
  Object.assign(edge, patch);
  chrome.storage.sync.set(patch);
  render();
}

/* ---------- 规则 ---------- */

function sitePatternOf(url) {
  try {
    const u = new URL(url);
    if (!/^https?:$/.test(u.protocol)) return null;
    const host = u.hostname.replace(/^www\./, '');
    if (!host) return null;
    return `*${host}/*`;
  } catch (e) {
    return null;
  }
}

function addRule(pattern) {
  const rules = (as.asRules || []).slice();
  if (rules.some((r) => r && r.p === pattern)) return false;
  rules.push({ p: pattern, on: true });
  saveAs({ asRules: rules });
  return true;
}

/* ---------- 初始化 ---------- */

async function init() {
  const stored = await chrome.storage.sync.get(
    Object.assign({}, DEFAULTS, AS_DEFAULTS, EDGE_DEFAULTS)
  );
  settings = Object.assign({}, DEFAULTS, stored || {});
  as.asEnabled = stored.asEnabled !== false;
  as.asRules = Array.isArray(stored.asRules) ? stored.asRules : [];
  edge.edgeEnabled = stored.edgeEnabled !== false;
  edge.edgeOnAll = stored.edgeOnAll !== false;
  edge.exRules = Array.isArray(stored.exRules) ? stored.exRules : [];
  render();

  activeTab = await getActiveTab();
  if (!activeTab || activeTab.id == null) {
    el.statusText.textContent = '未获取到当前标签页';
    injectable = false;
    return;
  }

  injectable = await ensureInjected(activeTab.id);

  if (!injectable) {
    el.statusText.textContent = '此页面不支持（如浏览器内置页）';
    el.tip.textContent = '请切换到普通网页后再试';
    return;
  }

  el.statusText.textContent = settings.enabled ? '正在生效' : '已暂停';
  await pushToPage();

  const state = await send({ type: 'maf-ping' });
  if (state && state.edge) el.edgeDesc.textContent += ' · 当前页已显示';
}

/* ---------- 事件 ---------- */

el.enabled.addEventListener('change', () => {
  save({ enabled: el.enabled.checked });
  el.statusText.textContent = el.enabled.checked ? '正在生效' : '已暂停';
});

el.background.addEventListener('change', () => save({ background: el.background.checked }));
el.dblclick.addEventListener('change', () => save({ dblclick: el.dblclick.checked }));

el.scale.addEventListener('input', () => {
  paintSlider();
  settings.scale = Number(el.scale.value) / 100;
  pushToPage();
});

el.scale.addEventListener('change', () => {
  chrome.storage.sync.set({ scale: Number(el.scale.value) / 100 });
});

el.asEnabled.addEventListener('change', () => {
  saveAs({ asEnabled: el.asEnabled.checked });
  if (!el.asEnabled.checked) send({ type: 'maf-scroll-stop' });
  toast(el.asEnabled.checked ? '已开启自动滚动' : '已关闭自动滚动');
});

el.addSite.addEventListener('click', () => {
  const url = activeTab && activeTab.url;
  const pattern = url ? sitePatternOf(url) : null;
  if (!pattern) {
    toast('当前页面无法添加（仅支持 http/https 网站）');
    return;
  }
  const added = addRule(pattern);
  toast(added ? `已添加：${pattern}` : '该网站已在规则列表中');
  if (added) send({ type: 'maf-edge-show' });
});

el.openOptions.addEventListener('click', () => {
  if (chrome.runtime.openOptionsPage) chrome.runtime.openOptionsPage();
  else window.open(chrome.runtime.getURL('options.html'));
});

el.scrollNow.addEventListener('click', async () => {
  const r = await send({ type: 'maf-scroll-now' });
  toast(r ? '开始滚动到底部，手动滚动即停止' : '页面脚本未就绪，请刷新后再试');
});

el.jumpBottom.addEventListener('click', async () => {
  const r = await send({ type: 'maf-jump-bottom' });
  toast(r ? '已直达底部' : '页面脚本未就绪，请刷新后再试');
});

el.edgeEnabled.addEventListener('change', () => {
  saveEdge({ edgeEnabled: el.edgeEnabled.checked });
  if (el.edgeEnabled.checked) send({ type: 'maf-edge-show' });
  else send({ type: 'maf-edge-hide' });
  toast(el.edgeEnabled.checked ? '已开启边缘箭头' : '已关闭边缘箭头');
});

el.edgeShow.addEventListener('click', async () => {
  const r = await send({ type: 'maf-edge-show' });
  toast(r && r.ok ? '已在当前页显示箭头' : '当前页面无法显示');
});

el.edgeHide.addEventListener('click', async () => {
  await send({ type: 'maf-edge-hide' });
  toast('已移除当前页箭头');
});

el.excludeSite.addEventListener('click', () => {
  const url = activeTab && activeTab.url;
  const pattern = url ? sitePatternOf(url) : null;
  if (!pattern) {
    toast('当前页面无法排除（仅支持 http/https 网站）');
    return;
  }
  const rules = (edge.exRules || []).slice();
  if (rules.some((r) => r && r.p === pattern)) {
    toast('该站点已在排除名单中');
    return;
  }
  rules.push({ p: pattern, on: true });
  saveEdge({ exRules: rules });
  send({ type: 'maf-edge-hide' });
  toast('已排除此站点，箭头不再显示（自动滚到底不受影响）');
});

el.edgeStyle.addEventListener('click', () => {
  if (chrome.runtime.openOptionsPage) chrome.runtime.openOptionsPage();
  else window.open(chrome.runtime.getURL('options.html'));
});

el.reset.addEventListener('click', () => {
  settings = Object.assign({}, DEFAULTS);
  chrome.storage.sync.set(DEFAULTS);
  render();
  pushToPage();
  el.statusText.textContent = settings.enabled ? '正在生效' : '已暂停';
  toast('已恢复默认（滚动规则保留）');
});

init();