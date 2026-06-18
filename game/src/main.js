// =============================================================================
// エントリ — Canvas準備・固定タイムステップループ・Playwright検証フック
// =============================================================================

import { Game } from './game.js';
import { Input } from './input.js';
import { render } from './render.js';
import { Audio } from './audio.js';
import * as C from './constants.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
ctx.imageSmoothingEnabled = false;

Input.init();
Audio.init();
const game = new Game();

// 最初のユーザー操作で音をunlockしBGM開始(自動再生ポリシー対応)
function kickAudio() {
  Audio._unlock();
  Audio.startBGM();
}
window.addEventListener('keydown', kickAudio, { once: true });
window.addEventListener('pointerdown', kickAudio, { once: true });
// M でミュート切替
window.addEventListener('keydown', (e) => {
  if (e.key === 'm' || e.key === 'M') Audio.toggleMute();
});

const STEP = 1000 / C.FPS; // 1論理フレームのms
let acc = 0;
let last = performance.now();
let frameCount = 0;

// 1論理フレーム進める
function tick() {
  game.update();
  Input.endFrame();
  frameCount++;
  window.__frameCount = frameCount;
}

function draw() {
  ctx.setTransform(C.SCALE, 0, 0, C.SCALE, 0, 0);
  render(ctx, game);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

function frame(now) {
  let dt = now - last;
  last = now;
  if (dt > 250) dt = 250; // タブ復帰時の暴走防止
  if (!window.__paused) {
    acc += dt;
    let steps = 0;
    while (acc >= STEP && steps < 5) {
      tick();
      acc -= STEP;
      steps++;
    }
  }
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ---- 検証用グローバルフック ----
window.__game = game;
window.__paused = false;
// 決定論的に n フレーム進める(ポーズ状態でも動く)
window.__step = (n = 1) => {
  for (let i = 0; i < n; i++) tick();
};
// マリオの主要状態を取り出す
window.__marioState = () => {
  const m = game.mario;
  return {
    x: m.x,
    y: m.y,
    vx: m.vx,
    vy: m.vy,
    state: m.state,
    grounded: m.grounded,
    dead: m.dead,
    won: m.won,
    frame: frameCount,
    gameState: game.state,
    enemies: game.enemies.length,
    cameraX: game.cameraX,
  };
};
