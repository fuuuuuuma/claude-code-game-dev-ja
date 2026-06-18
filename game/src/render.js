// =============================================================================
// 描画 — パララックス背景 / 左上光源の立体ブロック / 表情つきマリオ
//   光源は常に左上: ハイライト=上・左、シャドウ=下・右(ベベル)。
//   render.js を差し替えれば原作/自作スプライトに移行できる(描画の隔離)。
// =============================================================================

import { T } from './level.js';
import * as C from './constants.js';
import { Audio } from './audio.js';

const S = C.TILE;

function rect(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), w, h);
}
// 左上光源のベベル塗り
function bevel(ctx, x, y, w, h, base, light, dark) {
  rect(ctx, x, y, w, h, base);
  rect(ctx, x, y, w, 1, light);
  rect(ctx, x, y, 1, h, light);
  rect(ctx, x, y + h - 1, w, 1, dark);
  rect(ctx, x + w - 1, y, 1, h, dark);
}

export function render(ctx, game) {
  const cam = game.cameraX;
  const t = game.mario.animTime;
  const under = game.level.theme === 'underground';
  drawBackground(ctx, under);
  if (!under) drawParallax(ctx, cam);
  drawTiles(ctx, game.level, cam, t, under);
  if (game.level.flagX > 0) {
    drawCastle(ctx, cam, game.level.flagX);
    drawFlag(ctx, game, cam);
  }
  for (const c of game.floatCoins) drawCoin(ctx, c, cam, t);
  for (const fx of game.effects) drawEffect(ctx, fx, cam, t);
  for (const it of game.items) drawItem(ctx, it, cam, t);
  for (const e of game.enemies) if (e.active) drawEnemy(ctx, e, cam, t);
  for (const fb of game.fireballs) drawFireball(ctx, fb, cam, t);
  drawMario(ctx, game.mario, cam);
  drawHUD(ctx, game);
  drawOverlay(ctx, game);
}

function drawBackground(ctx, under) {
  if (under) {
    const g = ctx.createLinearGradient(0, 0, 0, C.VIEW_H);
    g.addColorStop(0, '#101034');
    g.addColorStop(1, '#000008');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, C.VIEW_W, C.VIEW_H);
    return;
  }
  drawSky(ctx);
}

// ---- 空(縦グラデ) ----
function drawSky(ctx) {
  const g = ctx.createLinearGradient(0, 0, 0, C.VIEW_H);
  g.addColorStop(0, '#5c94fc');
  g.addColorStop(1, '#8fb6ff');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, C.VIEW_W, C.VIEW_H);
}

// ---- パララックス(遠い層ほど遅い) ----
function drawParallax(ctx, cam) {
  cloudLayer(ctx, cam * 0.2);
  hillLayer(ctx, cam * 0.45);
  bushLayer(ctx, cam * 0.65);
}
function tiledBase(off, period) {
  return -(((off % period) + period) % period);
}
function cloudLayer(ctx, off) {
  const P = 240;
  for (let bx = tiledBase(off, P); bx < C.VIEW_W; bx += P) {
    cloud(ctx, bx + 30, 36, 1);
    cloud(ctx, bx + 150, 60, 0.8);
  }
}
function cloud(ctx, x, y, s) {
  const w = 16 * s;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(x, y, 7 * s, 0, 7);
  ctx.arc(x + w, y, 9 * s, 0, 7);
  ctx.arc(x + 2 * w, y, 7 * s, 0, 7);
  ctx.fill();
  rect(ctx, x - 7 * s, y, 2 * w + 14 * s, 7 * s, '#ffffff');
  rect(ctx, x - 7 * s, y + 6 * s, 2 * w + 14 * s, 1, '#cfe0ff'); // 下に薄影
}
// 地面ラインに接地する半円のドーム(丘/茂み共用)
function mound(ctx, cx, r, color) {
  const baseY = 13 * S;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(cx - r, baseY);
  ctx.quadraticCurveTo(cx, baseY - r * 1.05, cx + r, baseY);
  ctx.closePath();
  ctx.fill();
}
function hillLayer(ctx, off) {
  const P = 256;
  for (let bx = tiledBase(off, P); bx < C.VIEW_W; bx += P) {
    domeHill(ctx, bx + 50, 52);
    domeHill(ctx, bx + 176, 36);
  }
}
function domeHill(ctx, cx, r) {
  mound(ctx, cx, r, '#2ca81c'); // 本体
  mound(ctx, cx - r * 0.16, r * 0.62, '#54d038'); // 左上ハイライトの小ドーム
}
function bushLayer(ctx, off) {
  const P = 210;
  for (let bx = tiledBase(off, P); bx < C.VIEW_W; bx += P) {
    domeBush(ctx, bx + 70, 26);
    domeBush(ctx, bx + 150, 18);
  }
}
function domeBush(ctx, cx, r) {
  // 横に連なる低い茂み
  mound(ctx, cx - r * 0.6, r * 0.7, '#1c9a14');
  mound(ctx, cx + r * 0.6, r * 0.7, '#1c9a14');
  mound(ctx, cx, r, '#1c9a14');
  mound(ctx, cx - r * 0.15, r * 0.6, '#3cc424'); // ハイライト
}

// ---- タイル ----
function drawTiles(ctx, level, cam, t, under) {
  const startCol = Math.max(0, Math.floor(cam / S));
  const endCol = Math.min(level.W - 1, Math.floor((cam + C.VIEW_W) / S) + 1);
  for (let tx = startCol; tx <= endCol; tx++) {
    for (let ty = 0; ty < level.H; ty++) {
      const tt = level.grid[ty][tx];
      if (tt === T.EMPTY || tt === T.FLAGPOLE) continue;
      drawTile(ctx, tt, tx * S - cam, ty * S, t, under);
    }
  }
}
function drawTile(ctx, tt, x, y, t, under) {
  const GP = under ? ['#2842b0', '#5066e0', '#101860'] : ['#c85820', '#e89048', '#7a3208'];
  const BP = under ? ['#283ca0', '#4a60d0', '#101658'] : ['#b5471f', '#e07a45', '#6f2410'];
  const SP = under ? ['#3a52c8', '#5e76e8', '#18266c'] : ['#d89048', '#f0b878', '#8a521c'];
  switch (tt) {
    case T.GROUND:
    case T.CEIL:
      bevel(ctx, x, y, S, S, GP[0], GP[1], GP[2]);
      rect(ctx, x + 2, y + 6, 5, 4, under ? '#1c2e88' : '#a8440c');
      rect(ctx, x + 9, y + 6, 5, 4, under ? '#1c2e88' : '#a8440c');
      rect(ctx, x, y + 7, S, 1, GP[2]);
      break;
    case T.BRICK:
      bevel(ctx, x, y, S, S, BP[0], BP[1], BP[2]);
      ctx.fillStyle = BP[2];
      ctx.fillRect(x, y + 7, S, 1);
      ctx.fillRect(x + 7, y + 1, 1, 6);
      ctx.fillRect(x + 3, y + 9, 1, 6);
      ctx.fillRect(x + 11, y + 9, 1, 6);
      break;
    case T.QBLOCK:
    case T.QCOIN: {
      const sh = Math.floor(t / 12) % 3;
      const inner = ['#fbc02d', '#ffd44a', '#f6b21a'][sh];
      bevel(ctx, x, y, S, S, '#e08a00', '#ffe07a', '#9c5a00');
      rect(ctx, x + 2, y + 2, S - 4, S - 4, inner);
      for (const [rx, ry] of [[2, 2], [12, 2], [2, 12], [12, 12]]) rect(ctx, x + rx, y + ry, 2, 2, '#7a4b00');
      ctx.fillStyle = '#7a4b00';
      ctx.fillRect(x + 6, y + 4, 4, 2);
      ctx.fillRect(x + 9, y + 5, 1, 2);
      ctx.fillRect(x + 7, y + 7, 2, 2);
      ctx.fillRect(x + 7, y + 10, 2, 2);
      ctx.fillStyle = '#fff6c0';
      ctx.fillRect(x + 6, y + 4, 3, 1);
      break;
    }
    case T.USED:
      bevel(ctx, x, y, S, S, under ? '#26266a' : '#9c5a2c', under ? '#3a3a8a' : '#c07a44', '#101040');
      break;
    case T.SOLID:
      bevel(ctx, x, y, S, S, SP[0], SP[1], SP[2]);
      rect(ctx, x + 2, y + 2, S - 4, 1, SP[1]);
      break;
    case T.PIPE_TL: pipeBody(ctx, x, y, true); pipeRim(ctx, x, y, true); break;
    case T.PIPE_TR: pipeBody(ctx, x, y, false); pipeRim(ctx, x, y, false); break;
    case T.PIPE_BL: pipeBody(ctx, x, y, true); break;
    case T.PIPE_BR: pipeBody(ctx, x, y, false); break;
    case T.FLAGBASE: bevel(ctx, x, y, S, S, '#2c2c2c', '#5a5a5a', '#101010'); break;
    default: rect(ctx, x, y, S, S, '#888');
  }
}
function pipeBody(ctx, x, y, leftHalf) {
  rect(ctx, x, y, S, S, '#00a800');
  if (leftHalf) {
    rect(ctx, x, y, 2, S, '#86e886');
    rect(ctx, x + 2, y, 3, S, '#3cd23c');
  } else {
    rect(ctx, x + 11, y, 3, S, '#1c8a1c');
    rect(ctx, x + 14, y, 2, S, '#005000');
  }
}
function pipeRim(ctx, x, y, leftHalf) {
  // 上の縁(ひさし)。隣のタイル側へ1pxはみ出して2タイル幅の縁を作る
  const rx = leftHalf ? x - 1 : x;
  const rw = 17;
  rect(ctx, rx, y, rw, 6, '#00a800');
  rect(ctx, rx, y, rw, 2, '#3cd23c');
  if (leftHalf) rect(ctx, rx, y, 2, 6, '#86e886');
  else rect(ctx, rx + rw - 2, y, 2, 6, '#005000');
  rect(ctx, rx, y, rw, 1, '#063a06');
  rect(ctx, rx, y + 5, rw, 1, '#063a06');
}

// ---- 城(立体) ----
function drawCastle(ctx, cam, flagX) {
  const x = flagX + 4 * S - cam;
  const groundY = 13 * S;
  const w = 5 * S;
  const top = groundY - 5 * S;
  bevel(ctx, x, top, w, 5 * S, '#c45a26', '#e89048', '#7a3208');
  ctx.fillStyle = '#7a3208';
  for (let yy = top + 8; yy < groundY; yy += 8) ctx.fillRect(x, yy, w, 1);
  for (let xx = x + 8; xx < x + w; xx += 16) ctx.fillRect(xx, top + 8, 1, groundY - top - 8);
  // 胸壁
  for (let i = 0; i < 5; i++) bevel(ctx, x + i * 16, top - 6, 11, 6, '#c45a26', '#e89048', '#7a3208');
  // 中央の塔
  bevel(ctx, x + w / 2 - 12, top - 20, 24, 20, '#c45a26', '#e89048', '#7a3208');
  for (let i = 0; i < 3; i++) rect(ctx, x + w / 2 - 12 + i * 9, top - 26, 6, 6, '#c45a26');
  // ドア(黒アーチ)
  ctx.fillStyle = '#101010';
  ctx.fillRect(x + w / 2 - 8, groundY - 22, 16, 22);
  ctx.beginPath();
  ctx.arc(x + w / 2, groundY - 22, 8, Math.PI, 2 * Math.PI);
  ctx.fill();
  // 窓
  rect(ctx, x + 9, top + 12, 8, 10, '#101010');
  rect(ctx, x + w - 17, top + 12, 8, 10, '#101010');
}

// ---- 旗 ----
function drawFlag(ctx, game, cam) {
  const x = game.level.flagX - cam;
  rect(ctx, x + 7, 3 * S, 2, 9 * S, '#c8c8c8');
  rect(ctx, x + 7, 3 * S, 1, 9 * S, '#f0f0f0');
  rect(ctx, x + 5, 3 * S - 5, 6, 6, '#00a800');
  rect(ctx, x + 5, 3 * S - 5, 6, 2, '#54d038');
  // 旗(クリアで下りる) — game.flagBannerY が滑降に連動
  const fy = game.flagBannerY;
  ctx.fillStyle = '#1c8a0c';
  ctx.beginPath();
  ctx.moveTo(x + 7, fy);
  ctx.lineTo(x - 9, fy + 6);
  ctx.lineTo(x + 7, fy + 14);
  ctx.fill();
}

// ---- マリオ(表情つき) ----
const PAL = {
  red: '#e23000', redD: '#a01800', skin: '#f8b878', skinD: '#d07a34',
  brown: '#5a2c00', blue: '#1830d8', blueD: '#101e80', shoe: '#3a1e00',
  white: '#ffffff', black: '#101010', white2: '#f0f0f0', yellow: '#ffd000',
};
function drawMario(ctx, m, cam) {
  if (m.hidden) return; // 城に入った後
  if (m.invincible > 0 && !m.dead && Math.floor(m.invincible / 3) % 2 === 0) return;
  const baseX = Math.round(m.x - cam);
  const baseY = Math.round(m.y);
  // 接地影(立体感)
  if (!m.dead) {
    ctx.fillStyle = 'rgba(0,0,0,0.20)';
    ctx.beginPath();
    ctx.ellipse(baseX + m.w / 2, baseY + m.h + 1, m.w * 0.55, 2.5, 0, 0, 7);
    ctx.fill();
  }
  let sx = 1, sy = 1;
  if (m.stretch > 0) { sy = 1.12; sx = 0.9; }
  else if (m.squash > 0) { sy = 0.85; sx = 1.12; }
  const w = m.w, h = m.h;
  ctx.save();
  ctx.translate(baseX + w / 2, baseY + h);
  ctx.scale((m.facing < 0 ? -1 : 1) * sx, sy);
  ctx.translate(-w / 2, -h);
  if (m.dead) marioDead(ctx, w, h);
  else if (m.state === 'small') marioSmall(ctx, m);
  else marioBig(ctx, m);
  ctx.restore();
}
function marioDead(ctx, w, h) {
  rect(ctx, 1, 0, w - 2, 4, PAL.red);
  rect(ctx, 2, 4, w - 4, 6, PAL.skin);
  rect(ctx, 5, 6, 1, 1, PAL.black);
  rect(ctx, 8, 6, 1, 1, PAL.black);
  rect(ctx, 4, 8, w - 8, 1, PAL.brown); // しょんぼり口
  rect(ctx, 1, 10, w - 2, h - 10, PAL.blue);
}
function face(ctx, m, ox, oy) {
  // 目
  if (m.blink > 0) {
    rect(ctx, ox + 4, oy + 2, 2, 1, PAL.skinD);
  } else {
    rect(ctx, ox + 4, oy, 2, 3, PAL.white);
    rect(ctx, ox + 5, oy, 1, 3, PAL.black);
  }
  // 鼻
  rect(ctx, ox + 7, oy + 2, 2, 2, PAL.skin);
  rect(ctx, ox + 7, oy + 2, 2, 1, PAL.skinD);
  // 口ひげ
  rect(ctx, ox + 1, oy + 3, 7, 2, PAL.brown);
  rect(ctx, ox + 7, oy + 4, 2, 1, PAL.brown);
}
function marioSmall(ctx, m) {
  // 帽子(ベベルで立体)
  bevel(ctx, 1, 0, 9, 3, PAL.red, '#ff7a52', PAL.redD);
  rect(ctx, 6, 3, 6, 2, PAL.red); // つば(前)
  rect(ctx, 6, 3, 6, 1, '#ff7a52');
  // 顔(リムライト+右シェード)
  rect(ctx, 2, 3, 8, 6, PAL.skin);
  rect(ctx, 2, 3, 1, 6, '#ffd0a0');
  rect(ctx, 9, 4, 1, 5, PAL.skinD);
  rect(ctx, 2, 8, 8, 1, PAL.skinD);
  face(ctx, m, 3, 4);
  // 胴(赤い腕 + 青オーバーオール, ベベル)
  bevel(ctx, 0, 9, 12, 4, PAL.red, '#ff7a52', PAL.redD);
  bevel(ctx, 2, 9, 8, 6, PAL.blue, '#3a5cf0', PAL.blueD);
  rect(ctx, 4, 11, 1, 1, PAL.yellow);
  rect(ctx, 7, 11, 1, 1, PAL.yellow);
  legsSmall(ctx, m);
}
function legsSmall(ctx, m) {
  const sh = PAL.shoe;
  if (m.pose === 'jump') {
    rect(ctx, 0, 11, 4, 3, sh);
    rect(ctx, 8, 12, 4, 3, sh);
    rect(ctx, 10, 5, 2, 5, PAL.skin); // 上げた手
    return;
  }
  if (m.pose === 'skid') {
    rect(ctx, 7, 13, 5, 2, sh);
    rect(ctx, 0, 12, 4, 2, sh);
    rect(ctx, 10, 8, 2, 3, PAL.skin); // 伸ばした手
    return;
  }
  if (m.pose === 'walk') {
    const f = m.animFrame;
    const a = [[0, 8], [2, 7], [1, 8], [3, 6]][f];
    rect(ctx, a[0], 13, 4, 2, sh);
    rect(ctx, a[1], 13, 4, 2, sh);
    return;
  }
  rect(ctx, 1, 13, 4, 2, sh);
  rect(ctx, 7, 13, 4, 2, sh);
}
function marioBig(ctx, m) {
  const fire = m.state === 'fire';
  const cap = fire ? PAL.white2 : PAL.red;
  const capHi = fire ? '#ffffff' : '#ff7a52';
  const capDk = fire ? '#c8c8c8' : PAL.redD;
  const shirt = fire ? PAL.white2 : PAL.red;
  const ov = fire ? PAL.red : PAL.blue;
  const ovHi = fire ? '#ff7a52' : '#3a5cf0';
  const ovD = fire ? PAL.redD : PAL.blueD;
  // 帽子(ベベル)
  bevel(ctx, 2, 0, 10, 4, cap, capHi, capDk);
  rect(ctx, 8, 4, 5, 2, cap); // つば
  rect(ctx, 8, 4, 5, 1, capHi);
  // 顔(リムライト+右シェード)
  rect(ctx, 3, 4, 9, 7, PAL.skin);
  rect(ctx, 3, 4, 1, 7, '#ffd0a0');
  rect(ctx, 11, 5, 1, 6, PAL.skinD);
  rect(ctx, 3, 10, 9, 1, PAL.skinD);
  face(ctx, m, 4, 5);
  // 胴(ベベル)
  bevel(ctx, 1, 11, 11, 7, shirt, capHi, capDk); // シャツ/腕
  bevel(ctx, 3, 13, 7, 9, ov, ovHi, ovD); // オーバーオール
  rect(ctx, 5, 15, 1, 1, PAL.yellow);
  rect(ctx, 8, 15, 1, 1, PAL.yellow);
  // 手(白手袋・陰影)
  bevel(ctx, 0, 15, 2, 3, PAL.white2, '#ffffff', '#c8c8c8');
  bevel(ctx, 11, 15, 2, 3, PAL.white2, '#ffffff', '#c8c8c8');
  legsBig(ctx, m);
}
function legsBig(ctx, m) {
  const sh = PAL.shoe;
  const ov = m.state === 'fire' ? PAL.red : PAL.blue;
  if (m.pose === 'jump') {
    rect(ctx, 2, 22, 4, 6, ov);
    rect(ctx, 8, 22, 4, 6, ov);
    rect(ctx, 1, 26, 5, 2, sh);
    rect(ctx, 8, 26, 5, 2, sh);
    rect(ctx, 11, 12, 2, 4, PAL.white2); // 上げた手
    return;
  }
  if (m.pose === 'walk') {
    const f = m.animFrame;
    const a = [[1, 8], [3, 7], [2, 8], [4, 6]][f];
    rect(ctx, a[0], 22, 4, 6, ov);
    rect(ctx, a[1], 22, 4, 6, ov);
    rect(ctx, a[0], 26, 5, 2, sh);
    rect(ctx, a[1], 26, 5, 2, sh);
    return;
  }
  rect(ctx, 3, 22, 3, 6, ov);
  rect(ctx, 8, 22, 3, 6, ov);
  rect(ctx, 2, 26, 5, 2, sh);
  rect(ctx, 7, 26, 5, 2, sh);
}

// ---- 敵 ----
function drawEnemy(ctx, e, cam, t) {
  const x = e.x - cam;
  const y = e.y;
  if (e.type === 'goomba') {
    if (e.squashed > 0) {
      bevel(ctx, x, y + e.h - 5, e.w, 5, '#7a3a08', '#9c5010', '#4a2000');
      return;
    }
    // かさ
    bevel(ctx, x + 1, y, e.w - 2, 8, '#9c5010', '#c47020', '#6a3408');
    rect(ctx, x, y + 8, e.w, 5, '#7a3a08');
    // 目(白目+黒目+怒り眉)
    rect(ctx, x + 3, y + 4, 3, 3, '#fff');
    rect(ctx, x + 8, y + 4, 3, 3, '#fff');
    const dir = e.vx < 0 ? 0 : 1;
    rect(ctx, x + 4 + dir, y + 5, 1, 2, '#000');
    rect(ctx, x + 9 + dir, y + 5, 1, 2, '#000');
    rect(ctx, x + 3, y + 3, 3, 1, '#000');
    rect(ctx, x + 8, y + 3, 3, 1, '#000');
    // 足(交互)
    const sw = Math.floor(t / 6) % 2;
    rect(ctx, x + 1 + sw, y + 12, 4, 2, '#3a1e00');
    rect(ctx, x + 9 - sw, y + 12, 4, 2, '#3a1e00');
  } else if (e.type === 'koopa') {
    if (e.state === 'shell') {
      bevel(ctx, x, y, e.w, e.h, '#00a800', '#54d038', '#005000');
      rect(ctx, x + 2, y + 2, e.w - 4, e.h - 4, '#2ec02e');
      rect(ctx, x + 3, y + 3, e.w - 6, 1, '#86e886');
      // 甲羅の縁取り
      rect(ctx, x + 2, y + e.h / 2, e.w - 4, 1, '#005000');
      return;
    }
    // 頭
    rect(ctx, x + 2, y, e.w - 4, 8, '#f0d000');
    rect(ctx, x + 2, y, e.w - 4, 1, '#fff0a0');
    rect(ctx, x + e.w - 6, y + 3, 1, 2, '#000'); // 目
    // 甲羅
    bevel(ctx, x, y + 8, e.w, e.h - 8, '#00a800', '#54d038', '#005000');
    rect(ctx, x + 1, y + e.h - 2, e.w - 2, 2, '#e0c000'); // 足
  }
}

// ---- アイテム ----
function drawItem(ctx, it, cam, t) {
  const x = it.x - cam;
  const y = it.y;
  if (it.type === 'mushroom') {
    bevel(ctx, x + 1, y, it.w - 2, 7, '#e02000', '#ff5a3a', '#a01000');
    rect(ctx, x + 3, y + 1, 3, 3, '#fff');
    rect(ctx, x + 9, y + 1, 3, 3, '#fff');
    rect(ctx, x + 2, y + 7, it.w - 4, 7, '#f8e0b0'); // 軸
    rect(ctx, x + 4, y + 9, 2, 2, '#000'); // 目
    rect(ctx, x + 9, y + 9, 2, 2, '#000');
  } else if (it.type === 'flower') {
    rect(ctx, x + 5, y + 6, 4, 8, '#1c8a0c'); // 茎
    rect(ctx, x + 2, y, 10, 6, '#f83800'); // 花弁
    rect(ctx, x + 2, y, 10, 2, '#ff7a4a');
    rect(ctx, x + 5, y + 2, 4, 3, '#ffd800'); // 中心
    rect(ctx, x + 1, y + 6, 3, 3, '#39d839'); // 葉
  }
}
function drawCoinPop(ctx, fx, cam, t) {
  const x = fx.x - cam;
  const phase = Math.floor(t / 4) % 4;
  const w = [8, 5, 2, 5][phase]; // 回転
  rect(ctx, x + (8 - w) / 2, fx.y, w, fx.h, '#ffd000');
  rect(ctx, x + (8 - w) / 2, fx.y, Math.max(1, w / 3), fx.h, '#fff0a0');
}
// 効果(コインポップ / スコアポップ)振り分け
function drawEffect(ctx, fx, cam, t) {
  if (fx.type === 'score') {
    ctx.fillStyle = '#ffffff';
    ctx.font = '7px monospace';
    ctx.textBaseline = 'top';
    ctx.fillText(fx.text, Math.round(fx.x - cam), Math.round(fx.y));
  } else {
    drawCoinPop(ctx, fx, cam, t);
  }
}
// 浮遊コイン(回転)
function drawCoin(ctx, c, cam) {
  const x = c.x - cam;
  const ph = Math.floor(c.anim / 4) % 4;
  const w = [10, 6, 2, 6][ph];
  const ox = x + (10 - w) / 2;
  rect(ctx, ox, c.y, w, c.h, '#f0c000');
  rect(ctx, ox, c.y, Math.max(1, w / 3), c.h, '#fff0a0');
  rect(ctx, ox, c.y + c.h / 2 - 1, w, 2, '#c89000');
}
function drawFireball(ctx, fb, cam, t) {
  const x = fb.x - cam;
  rect(ctx, x, fb.y, fb.w, fb.h, '#f83800');
  rect(ctx, x + 2, fb.y + 2, 4, 4, '#ffd800');
  rect(ctx, x + (Math.floor(t / 3) % 2 ? 0 : 4), fb.y, 2, 2, '#ff9a4a');
}

// ---- HUD ----
function text(ctx, str, x, y, color) {
  ctx.fillStyle = '#3a2a10';
  ctx.font = '8px monospace';
  ctx.textBaseline = 'top';
  ctx.fillText(str, x + 1, y + 1); // 影
  ctx.fillStyle = color || '#fff';
  ctx.fillText(str, x, y);
}
function drawHUD(ctx, game) {
  const score = String(game.score).padStart(6, '0');
  const coins = String(game.coins).padStart(2, '0');
  const time = String(Math.max(0, game.time)).padStart(3, '0');
  const world = (game.stageName || '1-1').indexOf('1-2') === 0 ? '1-2' : '1-1';
  text(ctx, 'MARIO', 12, 8);
  text(ctx, score, 12, 18);
  rect(ctx, 78, 18, 5, 7, '#ffd000'); // コインアイコン
  rect(ctx, 80, 18, 1, 7, '#fff0a0');
  text(ctx, 'x' + coins, 84, 18);
  // 残機
  miniMario(ctx, 112, 8);
  text(ctx, 'x' + game.lives, 120, 8);
  text(ctx, 'WORLD', 150, 8);
  text(ctx, world, 158, 18);
  text(ctx, 'TIME', 214, 8);
  text(ctx, time, 220, 18);
  if (Audio.isMuted()) text(ctx, 'MUTE', 220, 30, '#ff8888');
}
function miniMario(ctx, x, y) {
  rect(ctx, x, y, 6, 2, '#e23000');
  rect(ctx, x + 1, y + 2, 4, 2, '#f8b878');
  rect(ctx, x, y + 4, 6, 3, '#1830d8');
}
function banner(ctx, txt) {
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.fillRect(0, 80, C.VIEW_W, 40);
  ctx.fillStyle = '#fff';
  ctx.font = '16px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(txt, C.VIEW_W / 2, 95);
  ctx.textAlign = 'left';
}
function drawOverlay(ctx, game) {
  if (game.state === 'won' && (game.winPhase === 'tally' || game.winPhase === 'done')) {
    banner(ctx, 'COURSE CLEAR!');
  } else if (game.state === 'worldclear') {
    banner(ctx, 'CONGRATULATIONS!');
    ctx.fillStyle = '#fff';
    ctx.font = '10px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('WORLD 1 CLEAR', C.VIEW_W / 2, 118);
    ctx.textAlign = 'left';
  } else if (game.state === 'gameover') {
    ctx.fillStyle = 'rgba(0,0,0,0.75)';
    ctx.fillRect(0, 0, C.VIEW_W, C.VIEW_H);
    ctx.fillStyle = '#fff';
    ctx.font = '16px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('GAME OVER', C.VIEW_W / 2, 100);
    ctx.font = '9px monospace';
    ctx.fillText('R でリスタート', C.VIEW_W / 2, 124);
    ctx.textAlign = 'left';
  }
}
