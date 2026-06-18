// =============================================================================
// レベル — 複数ステージ対応 (1-1 全長 / 1-2 地下 / 1-1b ボーナスコイン部屋)
//   出典の要素順(mariowiki/SMB資料)に沿った忠実版。原作の厳密タイル単位コピーではない。
//   各ステージ: grid / theme / music / spawns / coins(浮遊) / pipes(侵入メタ) / 出口
// =============================================================================

import { TILE } from './constants.js';

export const T = {
  EMPTY: 0, GROUND: 1, BRICK: 2, QBLOCK: 3, QCOIN: 4, SOLID: 5,
  PIPE_TL: 6, PIPE_TR: 7, PIPE_BL: 8, PIPE_BR: 9, USED: 10,
  FLAGPOLE: 11, FLAGBASE: 12, CEIL: 13,
};
const SOLID_TILES = new Set([
  T.GROUND, T.BRICK, T.QBLOCK, T.QCOIN, T.SOLID,
  T.PIPE_TL, T.PIPE_TR, T.PIPE_BL, T.PIPE_BR, T.USED, T.FLAGBASE, T.CEIL,
]);

export class Level {
  constructor(name) {
    this.name = name;
    this.H = 15;
    this.groundTop = 13;
    this.theme = 'overworld';
    this.music = 'ground';
    this.blockContents = {};
    this.spawns = [];
    this.coins = []; // {tx,ty} 浮遊コイン
    this.pipes = []; // {x0,x1,topY,dest,destX,destY}
    this.flagX = 0; // 0=旗なし(地下は出口土管)
    this.next = null; // クリア後の次ステージ
    this.startX = 2;
    if (name === '1-2') this._build12();
    else if (name === '1-1b') this._buildBonus();
    else this._build11();
    this.startY = this.groundTop - 1;
  }

  _alloc(w) {
    this.W = w;
    this.grid = [];
    for (let y = 0; y < this.H; y++) this.grid.push(new Array(w).fill(T.EMPTY));
  }
  key(tx, ty) { return tx + ',' + ty; }
  set(tx, ty, type) {
    if (tx >= 0 && tx < this.W && ty >= 0 && ty < this.H) this.grid[ty][tx] = type;
  }
  tile(tx, ty) {
    if (ty < 0 || ty >= this.H) return T.EMPTY;
    if (tx < 0) return T.GROUND;
    if (tx >= this.W) return T.EMPTY;
    return this.grid[ty][tx];
  }
  isSolid(tx, ty) {
    if (tx < 0) return true;
    if (ty >= this.H) return false;
    return SOLID_TILES.has(this.tile(tx, ty));
  }
  pixelWidth() { return this.W * TILE; }
  pixelHeight() { return this.H * TILE; }

  _ground(x0, x1, rows) {
    const top = rows || this.groundTop;
    for (let x = x0; x <= x1; x++)
      for (let y = top; y < this.H; y++) this.set(x, y, T.GROUND);
  }
  _pipe(x, topRow, opt) {
    this.set(x, topRow, T.PIPE_TL);
    this.set(x + 1, topRow, T.PIPE_TR);
    for (let y = topRow + 1; y < this.groundTop; y++) {
      this.set(x, y, T.PIPE_BL);
      this.set(x + 1, y, T.PIPE_BR);
    }
    if (opt && opt.dest) {
      this.pipes.push({
        x0: x * TILE, x1: (x + 2) * TILE, topY: topRow * TILE,
        dest: opt.dest, destX: opt.destX || 0, destY: opt.destY || 0,
      });
    }
  }
  _qblock(tx, ty, content) {
    this.set(tx, ty, content === 'coin' ? T.QCOIN : T.QBLOCK);
    this.blockContents[this.key(tx, ty)] = content;
  }
  _bricks(x0, x1, row) { for (let x = x0; x <= x1; x++) this.set(x, row, T.BRICK); }
  _coinRow(x0, x1, row) { for (let x = x0; x <= x1; x++) this.coins.push({ tx: x, ty: row }); }
  _stairUp(x0, n) { for (let s = 0; s < n; s++) for (let y = 0; y <= s; y++) this.set(x0 + s, 12 - y, T.SOLID); }

  // ===================== World 1-1 (全長 ~212タイル) =====================
  _build11() {
    this._alloc(212);
    this.theme = 'overworld';
    this.music = 'ground';
    this.flagX = 198 * TILE;
    this.next = '1-2';
    // 地面(穴2か所)
    this._ground(0, 68);
    this._ground(72, 85);
    this._ground(89, 211);
    // 最初の?コイン
    this._qblock(16, 9, 'coin');
    // 三角ブロック群(左にキノコ)
    this.set(20, 9, T.BRICK);
    this._qblock(21, 9, 'mushroom');
    this.set(22, 9, T.BRICK);
    this._qblock(23, 9, 'coin');
    this._qblock(22, 5, 'coin');
    // 土管(2,3,4,4)。3本目(col46)はボーナスへ侵入可
    this._pipe(28, 11);
    this._pipe(38, 10);
    this._pipe(46, 9, { dest: '1-1b', destX: 2 * TILE, destY: 11 * TILE });
    this._pipe(57, 9);
    // 穴を越えた先のレンガ/コイン
    this.set(77, 9, T.BRICK);
    this._qblock(78, 9, 'coin');
    this.set(79, 9, T.BRICK);
    this._bricks(80, 87, 5);
    this._coinRow(80, 87, 4);
    // 後半: ?群とコイン
    this._qblock(91, 9, 'coin');
    this.set(94, 9, T.BRICK);
    this._qblock(95, 9, 'coin');
    this.set(96, 9, T.BRICK);
    this.set(100, 9, T.BRICK);
    this._qblock(101, 9, 'mushroom');
    this.set(102, 9, T.BRICK);
    this._bricks(106, 106, 9); // 10コインレンガ(簡略)
    this.blockContents[this.key(106, 9)] = 'coin';
    this.set(106, 9, T.QCOIN);
    this._qblock(109, 5, 'coin');
    this._qblock(112, 5, 'coin');
    this._pipe(118, 11);
    // レンガ橋 + ?
    this._bricks(121, 122, 9);
    this.set(128, 5, T.BRICK);
    this._qblock(129, 5, 'coin');
    this.set(130, 5, T.BRICK);
    this._bricks(131, 132, 9);
    // スター入りレンガ + フラワー?三角
    this.set(134, 5, T.BRICK);
    this.set(135, 5, T.BRICK);
    this._coinRow(140, 144, 4);
    this.set(148, 9, T.BRICK);
    this._qblock(149, 9, 'mushroom');
    this.set(150, 9, T.BRICK);
    this._qblock(155, 9, 'coin');
    this._qblock(158, 9, 'coin');
    this._qblock(161, 9, 'coin');
    // ハードブロックのピラミッド×2(片方に穴)
    this._stairUp(166, 4);
    for (let s = 0; s < 4; s++) for (let y = 0; y <= 3 - s; y++) this.set(171 + s, 12 - y, T.SOLID);
    this._stairUp(178, 4);
    // 入れない土管
    this._pipe(185, 11);
    // 終盤の大階段(8段)
    this._stairUp(189, 8);
    // 旗ポール(col198) + 城
    const poleX = 198;
    for (let y = 3; y <= 12; y++) this.set(poleX, y, T.FLAGPOLE);
    this.set(poleX, 12, T.FLAGBASE);
    // 敵
    [25, 36, 42, 52, 53, 80, 82, 97, 124, 152, 168].forEach((tx) =>
      this.spawns.push({ type: 'goomba', tx, ty: 12 }));
    this.spawns.push({ type: 'koopa', tx: 62, ty: 11 });
    this.spawns.push({ type: 'koopa', tx: 145, ty: 11 });
  }

  // ===================== World 1-2 (地下) =====================
  _build12() {
    this._alloc(184);
    this.theme = 'underground';
    this.music = 'underground';
    this.flagX = 0;
    this.next = '1-1'; // 1周してループ
    // 床(全面) + 天井
    this._ground(0, 183);
    for (let x = 0; x <= 183; x++) { this.set(x, 0, T.CEIL); this.set(x, 1, T.CEIL); }
    // 序盤: ?群(キノコ1+コイン4) と コイン列
    this._qblock(8, 9, 'mushroom');
    this._qblock(9, 9, 'coin');
    this._qblock(10, 9, 'coin');
    this._qblock(11, 9, 'coin');
    this._qblock(12, 9, 'coin');
    this._coinRow(15, 20, 8);
    // ブロックの塔(階段状) + スター
    this.set(24, 11, T.BRICK); this.set(24, 10, T.BRICK);
    this.set(25, 11, T.BRICK); this.set(25, 10, T.BRICK); this.set(25, 9, T.BRICK);
    this.set(26, 11, T.BRICK); this.set(26, 10, T.BRICK); this.set(26, 9, T.BRICK); this.set(26, 8, T.BRICK);
    this._coinRow(30, 36, 7);
    // 高い天井沿いのレンガ路(上を走破)
    this._bricks(40, 58, 4);
    this._coinRow(40, 58, 5);
    this.set(46, 4, T.QCOIN); this.blockContents[this.key(46, 4)] = 'coin';
    // 中盤: 足場のギャップを跳ぶ(柱)
    for (let x = 64; x <= 65; x++) { this.set(x, 11, T.BRICK); this.set(x, 10, T.BRICK); }
    for (let x = 72; x <= 73; x++) { this.set(x, 11, T.BRICK); this.set(x, 10, T.BRICK); this.set(x, 9, T.BRICK); }
    this._coinRow(80, 92, 8);
    this._bricks(96, 104, 6);
    this._coinRow(96, 104, 7);
    // 後半: 段差と土管
    this._pipe(112, 10);
    this._coinRow(118, 126, 8);
    this._bricks(130, 138, 5);
    this._coinRow(130, 138, 6);
    // 終盤: 出口へ向かう段 + 出口土管(侵入でクリア)
    this._stairUp(150, 5);
    this._pipe(168, 9, { dest: 'win', destX: 0, destY: 0 });
    // 敵(クリボー多数 + ノコノコ)
    [6, 22, 35, 52, 68, 84, 100, 122, 140].forEach((tx) =>
      this.spawns.push({ type: 'goomba', tx, ty: 12 }));
    this.spawns.push({ type: 'koopa', tx: 44, ty: 3 });
    this.spawns.push({ type: 'koopa', tx: 132, ty: 4 });
  }

  // ===================== ボーナスコイン部屋 (1-1b) =====================
  _buildBonus() {
    this._alloc(22);
    this.theme = 'underground';
    this.music = 'underground';
    this.flagX = 0;
    this.next = null;
    this._ground(0, 21);
    for (let x = 0; x <= 21; x++) { this.set(x, 0, T.CEIL); this.set(x, 1, T.CEIL); }
    // 19枚のコイン(3列)
    this._coinRow(3, 9, 6);
    this._coinRow(3, 9, 8);
    this._coinRow(3, 7, 10);
    // 出口土管(侵入で 1-1 のボーナス土管直後へ戻る)
    this._pipe(18, 11, { dest: '1-1', destX: 49 * TILE, destY: (this.groundTop - 1) * TILE });
    this.startX = 2;
  }
}
