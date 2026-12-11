/* 自动滚动规则 + 边缘按钮 —— 设置页逻辑  v1.7.0 */

const AS_DEFAULTS = { asEnabled: true, asRules: [] };

const DEFAULT_COLORS = {
  up: '#2f6bff',
  down: '#f59e0b',
  left: '#a855f7',
  right: '#10b981',
  jump: '#f43f5e',
  zoomIn: '#06b6d4',
  zoomOut: '#64748b'
};

const DEFAULT_POS = {
  up: { right: 68, bottom: 120 },
  down: { right: 68, bottom: 16 },
  right: { right: 16, bottom: 68 },
  left: { right: 120, bottom: 68 },
  jump: { right: 68, bottom: 68 },
  zoomIn: { right: 172, bottom: 94 },
  zoomOut: { right: 172, bottom: 42 }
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
  edgeOpacity: 0.7,
  edgeColors: DEFAULT_COLORS,
  edgePos: DEFAULT_POS,
  edgeShow: DEFAULT_SHOW
};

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
  clearBtn: document.getElementById('clearBtn')
};

let state = {
  asEnabled: true,
  asRules: [],
  edgeEnabled: true,
  edgeOnAll: true,
  edgeOpacity: 0.7,
  edgeColors: Object.assign({}, DEFAULT_COLORS),
  edgePos: JSON.parse(JSON.stringify(DEFAULT_POS)),
  edgeShow: Object.assign({}, DEFAULT_SHOW)
};

/* ---------- 读写 ---------- */

async function load() {
  const stored = await chrome.storage.sync.get(Object.assign({}, AS_DEFAULTS, EDGE_DEFAULTS));
  state.asEnabled = stored.asEnabled !== false;
  state.asRules = Array.isArray(stored.asRules) ? stored.asRules : [];
  state.edgeEnabled = stored.edgeEnabled !== false;
  state.edgeOnAll = stored.edgeOnAll === true;
  state.edgeOpacity = typeof stored.edgeOpacity === 'number' ? stored.edgeOpacity : 0.7;
  state.edgeColors = Object.assign({}, DEFAULT_COLORS, stored.edgeColors || {});
  state.edgePos = Object.assign({}, DEFAULT_POS, stored.edgePos || {});
  state.edgeShow = Object.assign({}, DEFAULT_SHOW, stored.edgeShow || {});
  render();
}

function persist() {
  chrome.storage.sync.set({
    asEnabled: state.asEnabled,
    asRules: state.asRules,
    edgeEnabled: state.edgeEnabled,
    edgeOnAll: state.edgeOnAll,
    edgeOpacity: state.edgeOpacity,
    edgeColors: state.edgeColors,
    edgePos: state.edgePos,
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

  el.edgeOpacity.value = Math.round(state.edgeOpacity * 100);
  paintRange();

  el.count.textContent = state.asRules.length + ' 条';

  el.ruleList.innerHTML = '';
  state.asRules.forEach((rule, index) => {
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
      state.asRules[index].on = cb.checked;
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
      state.asRules.splice(index, 1);
      persist();
      render();
      message('已删除', true);
    });

    li.append(pattern, sw, del);
    el.ruleList.appendChild(li);
  });

  el.emptyBox.classList.toggle('hide', state.asRules.length > 0);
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

el.edgeOpacity.addEventListener('input', () => {
  paintRange();
  state.edgeOpacity = Number(el.edgeOpacity.value) / 100;
  persist();
});

el.resetColors.addEventListener('click', () => {
  state.edgeColors = Object.assign({}, DEFAULT_COLORS);
  state.edgeOpacity = 0.7;
  persist();
  render();
  message('已恢复默认颜色与透明度', true);
});

el.resetPos.addEventListener('click', () => {
  state.edgePos = JSON.parse(JSON.stringify(DEFAULT_POS));
  persist();
  message('箭头已回到右下角默认位置', true);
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

load();