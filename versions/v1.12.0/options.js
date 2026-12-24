/* 自动滚动规则 + 边缘按钮 —— 设置页逻辑  v1.12.0 */

const AS_DEFAULTS = { asEnabled: true, asRules: [] };

const EDGE_MARGIN = 54;   // 与右下角的距离（16px 基础 + 约 1cm ≈ 38px）
const EDGE_GAP = 10;      // 按钮之间的间隙

const DEFAULT_COLORS = {
  up: '#2f6bff',
  down: '#f59e0b',
  left: '#a855f7',
  right: '#10b981',
  jump: '#f43f5e',
  zoomIn: '#06b6d4',
  zoomOut: '#64748b',
  close: '#94a3b8'
};

const DEFAULT_SHOW = {
  up: true,
  down: true,
  left: true,
  right: true,
  jump: true,
  zoomIn: true,
  zoomOut: true
};

const EDGE_DEFAULTS = {
  edgeEnabled: true,
  edgeOnAll: true,
  exRules: [],
  edgeOpacity: 0.7,
  edgeSize: 42,
  edgeSnap: true,
  edgeColors: DEFAULT_COLORS,
  edgePos: {},
  edgePreset: null,
  edgeShow: DEFAULT_SHOW
};

/* 默认布局：右下角 3 列网格（col 1 = 最左列，row 1 = 最下一排）
   上      → 右上
   左 右 下  → 中间一排，从左到右
   缩小 放大 立即到底 → 最下一排，从左到右 */
function cell(col, row, size) {
  const u = size + EDGE_GAP;
  return {
    right: EDGE_MARGIN + (3 - col) * u,
    bottom: EDGE_MARGIN + (row - 1) * u
  };
}

function sizeDefaults(size) {
  const s = Number(size) || 42;
  return {
    up: cell(3, 3, s),
    left: cell(1, 2, s),
    right: cell(2, 2, s),
    down: cell(3, 2, s),
    zoomOut: cell(1, 1, s),
    zoomIn: cell(2, 1, s),
    jump: cell(3, 1, s),
    close: cell(1, 3, s)
  };
}

const el = {
  asEnabled: document.getElementById('asEnabled'),
  edgeEnabled: document.getElementById('edgeEnabled'),
  edgeOnAll: document.getElementById('edgeOnAll'),
  colorUp: document.getElementById('colorUp'),
  colorDown: document.getElementById('colorDown'),
  colorLeft: document.getElementById('colorLeft'),
  colorRight: document.getElementById('colorRight'),
  colorJump: document.getElementById('colorJump'),
  colorZoomIn: document.getElementById('colorZoomIn'),
  colorZoomOut: document.getElementById('colorZoomOut'),
  edgeSize: document.getElementById('edgeSize'),
  sizeVal: document.getElementById('sizeVal'),
  edgeSnap: document.getElementById('edgeSnap'),
  savePreset: document.getElementById('savePreset'),
  edgeOpacity: document.getElementById('edgeOpacity'),
  opVal: document.getElementById('opVal'),
  resetColors: document.getElementById('resetColors'),
  resetPos: document.getElementById('resetPos'),
  resetShow: document.getElementById('resetShow'),
  showUp: document.getElementById('showUp'),
  showDown: document.getElementById('showDown'),
  showLeft: document.getElementById('showLeft'),
  showRight: document.getElementById('showRight'),
  showJump: document.getElementById('showJump'),
  showZoomIn: document.getElementById('showZoomIn'),
  showZoomOut: document.getElementById('showZoomOut'),
  patternInput: document.getElementById('patternInput'),
  addBtn: document.getElementById('addBtn'),
  errorBox: document.getElementById('errorBox'),
  ruleList: document.getElementById('ruleList'),
  emptyBox: document.getElementById('emptyBox'),
  count: document.getElementById('count'),
  clearBtn: document.getElementById('clearBtn'),
  exList: document.getElementById('exList'),
  exEmpty: document.getElementById('exEmpty'),
  exCount: document.getElementById('exCount'),
  exClearBtn: document.getElementById('exClearBtn')
};

let state = {
  asEnabled: true,
  asRules: [],
  edgeEnabled: true,
  edgeOnAll: true,
  exRules: [],
  edgeOpacity: 0.7,
  edgeSize: 42,
  edgeSnap: true,
  edgeColors: Object.assign({}, DEFAULT_COLORS),
  edgePos: {},
  edgePreset: null,
  edgeShow: Object.assign({}, DEFAULT_SHOW)
};

/* ---------- 读写 ---------- */

async function load() {
  const stored = await chrome.storage.sync.get(Object.assign({}, AS_DEFAULTS, EDGE_DEFAULTS));
  state.asEnabled = stored.asEnabled !== false;
  state.asRules = Array.isArray(stored.asRules) ? stored.asRules : [];
  state.edgeEnabled = stored.edgeEnabled !== false;
  state.edgeOnAll = stored.edgeOnAll === true;
  state.exRules = Array.isArray(stored.exRules) ? stored.exRules : [];
  state.edgeOpacity = typeof stored.edgeOpacity === 'number' ? stored.edgeOpacity : 0.7;
  state.edgeColors = Object.assign({}, DEFAULT_COLORS, stored.edgeColors || {});
  state.edgeSize = typeof stored.edgeSize === 'number' ? stored.edgeSize : 42;
  state.edgeSnap = stored.edgeSnap !== false;
  state.edgePos = Object.assign({}, stored.edgePos || {});
  state.edgePreset = stored.edgePreset && typeof stored.edgePreset === 'object' ? stored.edgePreset : null;
  state.edgeShow = Object.assign({}, DEFAULT_SHOW, stored.edgeShow || {});
  render();
}

/* 外观类设置统一写回；位置(edgePos)与自定义默认(edgePreset)只由专用按钮写，
   避免这个页面照着自己内存里的旧值把它们覆盖掉（这就是“刷新后位置回默认”的元凶） */
function persist() {
  chrome.storage.sync.set({
    asEnabled: state.asEnabled,
    asRules: state.asRules,
    edgeEnabled: state.edgeEnabled,
    edgeOnAll: state.edgeOnAll,
    exRules: state.exRules,
    edgeOpacity: state.edgeOpacity,
    edgeSize: state.edgeSize,
    edgeSnap: state.edgeSnap,
    edgeColors: state.edgeColors,
    edgeShow: state.edgeShow
  });
}

/* ---------- 渲染 ---------- */

function message(text, ok) {
  el.errorBox.textContent = text || '';
  el.errorBox.style.color = ok ? '#2f8f5b' : '#d64545';
}

function paintRange() {
  const min = Number(el.edgeOpacity.min);
  const max = Number(el.edgeOpacity.max);
  const val = Number(el.edgeOpacity.value);
  const pct = ((val - min) / (max - min)) * 100;
  el.edgeOpacity.style.background =
    `linear-gradient(90deg, #2f6bff 0%, #2f6bff ${pct}%, #e2e5ec ${pct}%, #e2e5ec 100%)`;
  el.opVal.textContent = val + '%';
}

function paintSize() {
  const min = Number(el.edgeSize.min);
  const max = Number(el.edgeSize.max);
  const val = Number(el.edgeSize.value);
  const pct = ((val - min) / (max - min)) * 100;
  el.edgeSize.style.background =
    `linear-gradient(90deg, #2f6bff 0%, #2f6bff ${pct}%, #e2e5ec ${pct}%, #e2e5ec 100%)`;
  el.sizeVal.textContent = val + 'px';
}

function render() {
  el.asEnabled.checked = state.asEnabled;
  el.edgeEnabled.checked = state.edgeEnabled;
  el.edgeOnAll.checked = state.edgeOnAll;

  el.colorUp.value = state.edgeColors.up;
  el.colorDown.value = state.edgeColors.down;
  el.colorLeft.value = state.edgeColors.left;
  el.colorRight.value = state.edgeColors.right;
  el.colorJump.value = state.edgeColors.jump;
  el.colorZoomIn.value = state.edgeColors.zoomIn;
  el.colorZoomOut.value = state.edgeColors.zoomOut;

  el.showUp.checked = state.edgeShow.up !== false;
  el.showDown.checked = state.edgeShow.down !== false;
  el.showLeft.checked = state.edgeShow.left !== false;
  el.showRight.checked = state.edgeShow.right !== false;
  el.showJump.checked = state.edgeShow.jump !== false;
  el.showZoomIn.checked = state.edgeShow.zoomIn !== false;
  el.showZoomOut.checked = state.edgeShow.zoomOut !== false;

  el.edgeSize.value = state.edgeSize;
  paintSize();

  el.edgeSnap.checked = state.edgeSnap !== false;

  el.edgeOpacity.value = Math.round(state.edgeOpacity * 100);
  paintRange();

  renderRuleList(el.ruleList, el.emptyBox, el.count, state.asRules, 'asRules');
  renderRuleList(el.exList, el.exEmpty, el.exCount, state.exRules, 'exRules');
}

/* 通用规则列表：通配 / 删除 / 开关，自动滚动规则与箭头排除名单共用 */
function renderRuleList(container, empty, count, rules, key) {
  count.textContent = rules.length + ' 条';
  container.innerHTML = '';
  rules.forEach((rule, index) => {
    const li = document.createElement('li');
    li.className = 'rule-item' + (rule.on === false ? ' off' : '');

    const pattern = document.createElement('span');
    pattern.className = 'pattern';
    pattern.textContent = rule.p;

    const sw = document.createElement('label');
    sw.className = 'switch';
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = rule.on !== false;
    cb.addEventListener('change', () => {
      state[key][index].on = cb.checked;
      persist();
      render();
    });
    const swi = document.createElement('i');
    sw.append(cb, swi);

    const del = document.createElement('button');
    del.className = 'icon-btn';
    del.type = 'button';
    del.textContent = '删除';
    del.addEventListener('click', () => {
      state[key].splice(index, 1);
      persist();
      render();
      message('已删除', true);
    });

    li.append(pattern, sw, del);
    container.appendChild(li);
  });

  empty.classList.toggle('hide', rules.length > 0);
}

/* ---------- 添加规则 ---------- */

function normalize(input) {
  let p = String(input || '').trim();
  if (!p) return '';
  p = p.replace(/\s+/g, '');
  if (p.indexOf('*') === -1) {
    if (!/\/$/.test(p)) p += '*';
  }
  return p;
}

function looksValid(p) {
  if (!p) return false;
  if (!/[*.\/]/.test(p)) return false;
  if (p.length < 3) return false;
  if (/\s/.test(p)) return false;
  return true;
}

function addRule() {
  const p = normalize(el.patternInput.value);
  if (!looksValid(p)) {
    message('请输入有效的网址或域名，可用 * 通配，例如 example.com/*');
    return;
  }
  if (state.asRules.some((r) => r.p === p)) {
    message('这条规则已经存在', true);
    return;
  }
  state.asRules.push({ p, on: true });
  persist();
  render();
  el.patternInput.value = '';
  message('已添加：' + p, true);
}

/* ---------- 事件 ---------- */

el.addBtn.addEventListener('click', addRule);

el.patternInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') addRule();
});

el.asEnabled.addEventListener('change', () => {
  state.asEnabled = el.asEnabled.checked;
  persist();
});

el.edgeEnabled.addEventListener('change', () => {
  state.edgeEnabled = el.edgeEnabled.checked;
  persist();
  message(state.edgeEnabled ? '已开启边缘箭头' : '已关闭边缘箭头', true);
});

el.edgeOnAll.addEventListener('change', () => {
  state.edgeOnAll = el.edgeOnAll.checked;
  persist();
  message(state.edgeOnAll ? '所有网页都会显示箭头（刷新后生效）' : '仅规则命中的页面显示箭头', true);
});

[
  ['colorUp', 'up'],
  ['colorDown', 'down'],
  ['colorLeft', 'left'],
  ['colorRight', 'right'],
  ['colorJump', 'jump'],
  ['colorZoomIn', 'zoomIn'],
  ['colorZoomOut', 'zoomOut']
].forEach((pair) => {
  const input = el[pair[0]];
  const key = pair[1];
  input.addEventListener('input', () => {
    state.edgeColors[key] = input.value;
    persist();
  });
});

el.edgeSize.addEventListener('input', () => {
  paintSize();
  state.edgeSize = Number(el.edgeSize.value);
  persist();
});

el.edgeOpacity.addEventListener('input', () => {
  paintRange();
  state.edgeOpacity = Number(el.edgeOpacity.value) / 100;
  persist();
});

el.edgeSnap.addEventListener('change', () => {
  state.edgeSnap = el.edgeSnap.checked;
  persist();
  message(state.edgeSnap ? '拖动后会自动对齐网格' : '拖动后停在放手的位置', true);
});

/* 把「现在网页上的样子」存成自己的默认：位置 + 大小 + 颜色 + 透明度 + 显隐 */
el.savePreset.addEventListener('click', () => {
  const size = Number(state.edgeSize) || 42;
  const pos = sizeDefaults(size);

  // 已有自定义默认且尺寸一致 → 以它为基础
  const old = state.edgePreset;
  if (old && old.pos && Number(old.size) === size) {
    Object.keys(pos).forEach((k) => {
      const p = old.pos[k];
      if (p && isFinite(p.right) && isFinite(p.bottom)) pos[k] = { right: p.right, bottom: p.bottom };
    });
  }
  // 再叠加手工拖动过的按钮位置
  Object.keys(state.edgePos || {}).forEach((k) => {
    const p = state.edgePos[k];
    if (p && isFinite(p.right) && isFinite(p.bottom)) pos[k] = { right: p.right, bottom: p.bottom };
  });

  const preset = {
    pos,
    size,
    colors: Object.assign({}, state.edgeColors),
    opacity: Number(state.edgeOpacity) || 0.7,
    show: Object.assign({}, state.edgeShow),
    snap: state.edgeSnap !== false,
    savedAt: Date.now()
  };

  state.edgePreset = preset;
  state.edgePos = {};            // 已并入默认，清掉逐按钮的临时记录，之后统一按默认走
  chrome.storage.sync.set({ edgePreset: preset, edgePos: {} });
  message('已保存为你的默认设置（位置 / 大小 / 颜色 / 透明度 / 显隐），刷新网页生效', true);
});

el.resetColors.addEventListener('click', () => {
  const p = state.edgePreset;
  if (p) {
    state.edgeColors = Object.assign({}, DEFAULT_COLORS, p.colors || {});
    state.edgeOpacity = typeof p.opacity === 'number' ? p.opacity : 0.7;
    state.edgeSize = typeof p.size === 'number' ? p.size : 42;
    state.edgeShow = Object.assign({}, DEFAULT_SHOW, p.show || {});
    state.edgeSnap = p.snap !== false;
    persist();
    render();
    message('已还原到你保存的默认外观', true);
    return;
  }
  state.edgeColors = Object.assign({}, DEFAULT_COLORS);
  state.edgeOpacity = 0.7;
  state.edgeSize = 42;
  state.edgeShow = Object.assign({}, DEFAULT_SHOW);
  state.edgeSnap = true;
  persist();
  render();
  message('已恢复出厂外观（颜色、大小、透明度、显隐）', true);
});

el.resetPos.addEventListener('click', () => {
  state.edgePos = {};            // 清空拖动记录，回到「自定义默认」或内置网格
  chrome.storage.sync.set({ edgePos: {} });
  message(state.edgePreset ? '按钮已回到你保存的默认位置' : '按钮已回到右下角默认网格', true);
});

/* 按钮显隐 */
[
  ['showUp', 'up'],
  ['showDown', 'down'],
  ['showLeft', 'left'],
  ['showRight', 'right'],
  ['showJump', 'jump'],
  ['showZoomIn', 'zoomIn'],
  ['showZoomOut', 'zoomOut']
].forEach((pair) => {
  const input = el[pair[0]];
  const key = pair[1];
  input.addEventListener('change', () => {
    state.edgeShow[key] = input.checked;
    persist();
    message(input.checked ? '已显示该按钮' : '已隐藏该按钮', true);
  });
});

el.resetShow.addEventListener('click', () => {
  state.edgeShow = Object.assign({}, DEFAULT_SHOW);
  persist();
  render();
  message('所有按钮已恢复显示', true);
});

el.clearBtn.addEventListener('click', () => {
  if (!state.asRules.length) {
    message('列表已经是空的', true);
    return;
  }
  if (!confirm('确定清空全部 ' + state.asRules.length + ' 条规则？')) return;
  state.asRules = [];
  persist();
  render();
  message('已清空', true);
});

el.exClearBtn.addEventListener('click', () => {
  if (!state.exRules.length) {
    message('排除名单已经是空的', true);
    return;
  }
  if (!confirm('确定清空全部 ' + state.exRules.length + ' 个排除站点？')) return;
  state.exRules = [];
  persist();
  render();
  message('排除名单已清空', true);
});

load();



