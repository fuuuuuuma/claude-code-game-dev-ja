// =============================================================================
// 入力 — キー → 抽象ボタン(left/right/jump/run/restart)
// held(): 押されている  pressed(): このフレームで押された瞬間(エッジ)
// =============================================================================

const KEYMAP = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'jump',
  ArrowDown: 'down',
  s: 'down',
  S: 'down',
  ' ': 'jump',
  z: 'jump',
  Z: 'jump',
  x: 'run',
  X: 'run',
  Shift: 'run',
  r: 'restart',
  R: 'restart',
};

const down = new Set();
const justPressed = new Set();

function onKeyDown(e) {
  const action = KEYMAP[e.key];
  if (!action) return;
  if (!down.has(action)) justPressed.add(action);
  down.add(action);
  // ゲーム操作キーはページスクロール等を抑止
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', ' '].includes(e.key)) {
    e.preventDefault();
  }
}

function onKeyUp(e) {
  const action = KEYMAP[e.key];
  if (!action) return;
  down.delete(action);
}

export const Input = {
  init() {
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
  },
  held(action) {
    return down.has(action);
  },
  pressed(action) {
    return justPressed.has(action);
  },
  // 1フレームの終わりにエッジをクリア
  endFrame() {
    justPressed.clear();
  },
  // テスト/外部から疑似入力を注入(Playwright検証用)
  _press(action) {
    if (!down.has(action)) justPressed.add(action);
    down.add(action);
  },
  _release(action) {
    down.delete(action);
  },
};

// Playwright からの疑似操作用にグローバル公開
if (typeof window !== 'undefined') {
  window.__input = Input;
}
