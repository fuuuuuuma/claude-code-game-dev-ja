// =============================================================================
// ゲーム — ステージ管理 / 遷移 / 土管侵入 / 残機・GameOver / 演出
//   ステージ: 1-1(全長) → 1-2(地下) → ループ。1-1の土管でボーナス(1-1b)へ侵入可。
// =============================================================================

import { Level, T } from './level.js';
import {
  Mario, Goomba, Koopa, Mushroom, FireFlower, CoinPop, Fireball, Coin, ScorePopup,
} from './entities.js';
import { Input } from './input.js';
import * as Phys from './physics.js';
import * as C from './constants.js';
import { Audio } from './audio.js';

export class Game {
  constructor() {
    this.score = 0;
    this.coins = 0;
    this.lives = C.START_LIVES;
    this.loadStage('1-1');
  }

  reset() {
    // 完全リスタート(GameOver/Rキー)
    this.score = 0;
    this.coins = 0;
    this.lives = C.START_LIVES;
    this.loadStage('1-1');
  }

  loadStage(name, opts = {}) {
    this.stageName = name;
    this.level = new Level(name);
    this.mario = new Mario(this.level);
    if (opts.x != null) this.mario.x = opts.x;
    if (opts.y != null) this.mario.y = opts.y;
    this.enemies = [];
    this.items = [];
    this.effects = [];
    this.fireballs = [];
    this.floatCoins = [];
    for (const s of this.level.spawns) {
      if (s.type === 'goomba') this.enemies.push(new Goomba(s.tx, s.ty));
      else if (s.type === 'koopa') this.enemies.push(new Koopa(s.tx, s.ty));
    }
    for (const c of this.level.coins) this.floatCoins.push(new Coin(c.tx, c.ty));
    this.cameraX = 0;
    this.time = C.LEVEL_TIME;
    this.timeAcc = 0;
    this.state = 'playing';
    this.stateTimer = 0;
    this.winPhase = null;
    this.flagBannerY = 3 * C.TILE + 2;
    this.castleDoorX = this.level.flagX + 6 * C.TILE;
    this.enterPipe = null;
    this.enterTimer = 0;
    this.deathHandled = false;
    Audio.startBGM(this.level.music);
    Audio.levelStart();
  }

  update() {
    if (Input.pressed('restart')) {
      this.reset();
      return;
    }
    const m = this.mario;

    if (this.state === 'gameover') { this.stateTimer++; return; }
    if (this.state === 'worldclear') {
      this.stateTimer++;
      if (this.stateTimer > 200) this.loadStage('1-1');
      return;
    }
    if (this.state === 'dead') {
      m.update(this);
      this.stateTimer++;
      if (!this.deathHandled && m.y > this.level.pixelHeight() + 48) {
        this.deathHandled = true;
        this._afterDeath();
      }
      return;
    }
    if (this.state === 'won') {
      this._updateWin();
      this.stateTimer++;
      if (this.winPhase === 'done' && this.stateTimer > 80) {
        this.loadStage(this.level.next || '1-1');
      }
      return;
    }
    if (this.state === 'entering') { this._updateEntering(); return; }

    // ---- playing ----
    if (++this.timeAcc >= 24) {
      this.timeAcc = 0;
      this.time--;
      if (this.time < 0) { this.time = 0; m.die(this); }
    }
    for (const e of this.enemies)
      if (!e.active && e.x < this.cameraX + C.VIEW_W + 16) e.active = true;

    m.update(this);
    for (const e of this.enemies) if (e.active) e.update(this);
    for (const it of this.items) it.update(this);
    for (const fx of this.effects) fx.update(this);
    for (const fb of this.fireballs) fb.update(this);
    for (const c of this.floatCoins) c.update(this);

    this._handleCollisions();
    this._checkPipeEnter();

    this.enemies = this.enemies.filter((e) => !e.dead);
    this.items = this.items.filter((e) => !e.dead);
    this.effects = this.effects.filter((e) => !e.dead);
    this.fireballs = this.fireballs.filter((e) => !e.dead);
    this.floatCoins = this.floatCoins.filter((e) => !e.dead);

    const target = Math.max(0, Math.min(m.x - 96, this.level.pixelWidth() - C.VIEW_W));
    if (target > this.cameraX) this.cameraX = target;
  }

  _handleCollisions() {
    const m = this.mario;
    if (m.dead || m.won) return;

    for (const e of this.enemies) {
      if (e.dead || !e.active) continue;
      if (e.type === 'goomba') {
        if (e.squashed > 0) continue;
        if (Phys.overlaps(m, e)) {
          if (m.vy > 0 && m.y + m.h - e.y < 12) {
            e.stomp(); m.vy = C.STOMP_BOUNCE; this.addScore(100);
            this.effects.push(new ScorePopup(e.x, e.y - 4, '100')); Audio.stomp();
          } else m.damage(this);
        }
      } else if (e.type === 'koopa') {
        if (!Phys.overlaps(m, e)) continue;
        const stompable = m.vy > 0 && m.y + m.h - e.y < 14;
        if (e.state === 'shell') {
          if (stompable) m.vy = C.STOMP_BOUNCE;
          else { const dir = m.x + m.w / 2 < e.x + e.w / 2 ? 1 : -1; e.kick(dir); e.x += dir * 10; Audio.kick(); }
        } else if (e.state === 'sliding') {
          if (stompable) { e.state = 'shell'; e.vx = 0; m.vy = C.STOMP_BOUNCE; Audio.stomp(); }
          else m.damage(this);
        } else {
          if (stompable) { e.stomp(); m.vy = C.STOMP_BOUNCE; this.addScore(100); this.effects.push(new ScorePopup(e.x, e.y - 4, '100')); Audio.stomp(); }
          else m.damage(this);
        }
      }
    }

    for (const e of this.enemies) {
      if (e.type !== 'koopa' || e.state !== 'sliding' || e.dead) continue;
      for (const g of this.enemies) {
        if (g === e || g.dead || g.squashed > 0) continue;
        if (Phys.overlaps(e, g)) {
          if (g.type === 'goomba') { g.stomp(); this.addScore(100); }
          else if (g.type === 'koopa' && g.state === 'walk') { g.dead = true; this.addScore(100); }
        }
      }
    }

    for (const it of this.items) {
      if (it.dead) continue;
      if (Phys.overlaps(m, it)) {
        if (it.type === 'mushroom' || it.type === 'flower') {
          m.grow(); this.addScore(1000); it.dead = true;
          this.effects.push(new ScorePopup(it.x, it.y - 4, '1000')); Audio.powerup();
        }
      }
    }

    for (const fb of this.fireballs) {
      if (fb.dead) continue;
      for (const e of this.enemies) {
        if (e.dead || !e.active || e.squashed > 0) continue;
        if (Phys.overlaps(fb, e)) { e.dead = true; fb.dead = true; this.addScore(100); Audio.stomp(); break; }
      }
    }

    // 浮遊コイン取得(回転コイン + スコアポップ)
    for (const c of this.floatCoins) {
      if (c.dead) continue;
      if (Phys.overlaps(m, c)) {
        c.dead = true;
        this.collectCoin();
        this.effects.push(new ScorePopup(c.x - 2, c.y - 4, '200'));
      }
    }
  }

  _checkPipeEnter() {
    if (!Input.held('down')) return;
    const m = this.mario;
    if (!m.grounded) return;
    const feet = m.y + m.h;
    const cx = m.x + m.w / 2;
    for (const p of this.level.pipes) {
      if (Math.abs(feet - p.topY) <= 3 && cx >= p.x0 && cx <= p.x1) {
        this._beginEnter(p);
        return;
      }
    }
  }
  _beginEnter(p) {
    this.state = 'entering';
    this.enterPipe = p;
    this.enterTimer = C.PIPE_ENTER_FRAMES;
    this.mario.entering = true;
    this.mario.vx = 0;
    this.mario.vy = 0;
    this.mario.pose = 'stand';
    Audio.pipe();
  }
  _updateEntering() {
    this.mario.y += 1; // 土管に沈む
    this.enterTimer--;
    if (this.enterTimer <= 0) {
      const p = this.enterPipe;
      this.mario.entering = false;
      if (p.dest === 'win') this._worldClear();
      else this.loadStage(p.dest, { x: p.destX, y: p.destY });
    }
  }
  _worldClear() {
    this.state = 'worldclear';
    this.stateTimer = 0;
    Audio.stopBGM();
    Audio.clear();
  }
  _afterDeath() {
    this.lives--;
    if (this.lives > 0) this.loadStage(this.stageName);
    else { this.state = 'gameover'; this.stateTimer = 0; Audio.gameover(); }
  }

  onMarioBump(m, bump) {
    const lvl = this.level;
    const ttype = lvl.tile(bump.tx, bump.ty);
    if (ttype === T.QBLOCK || ttype === T.QCOIN) {
      const content = lvl.blockContents[lvl.key(bump.tx, bump.ty)] || 'coin';
      lvl.set(bump.tx, bump.ty, T.USED);
      Audio.bump();
      if (content === 'coin') {
        this.collectCoin();
        this.effects.push(new CoinPop(bump.tx * C.TILE + 4, bump.ty * C.TILE - 12));
        this.effects.push(new ScorePopup(bump.tx * C.TILE, bump.ty * C.TILE - 14, '200'));
      } else if (content === 'mushroom') {
        const x = bump.tx * C.TILE + 1, y = bump.ty * C.TILE;
        if (m.state === 'small') this.items.push(new Mushroom(x, y));
        else this.items.push(new FireFlower(x, y));
        Audio.powerupAppear();
      }
    } else if (ttype === T.BRICK) {
      if (m.state !== 'small') { lvl.set(bump.tx, bump.ty, T.EMPTY); this.addScore(50); Audio.brick(); }
      else Audio.bump();
    }
  }

  spawnFireball(m) {
    const x = m.facing > 0 ? m.x + m.w : m.x - 8;
    this.fireballs.push(new Fireball(x, m.y + 8, m.facing));
    Audio.fireball();
  }

  collectCoin() {
    this.coins++;
    this.addScore(200);
    Audio.coin();
    if (this.coins >= 100) { this.coins = 0; this.lives++; Audio.oneup(); }
  }
  addScore(n) { this.score += n; }

  onWin() {
    this.state = 'won';
    this.stateTimer = 0;
    this.winPhase = 'slide';
    const m = this.mario;
    m.won = true;
    m.vx = 0; m.vy = 0;
    m.x = this.level.flagX - m.w + 8;
    m.y = 3 * C.TILE + 6;
    Audio.stopBGM();
    Audio.flag();
  }

  _updateWin() {
    const m = this.mario;
    const lvl = this.level;
    m.animTime++;
    const baseY = lvl.groundTop * C.TILE - m.h;
    if (this.winPhase === 'slide') {
      m.pose = 'stand';
      if (m.y < baseY) {
        m.y = Math.min(baseY, m.y + 2.5);
        this.flagBannerY = Math.min(11 * C.TILE, this.flagBannerY + 2.5);
      } else {
        m.y = baseY; this.winPhase = 'walk'; m.x = lvl.flagX + 8; m.facing = 1; Audio.clear();
      }
    } else if (this.winPhase === 'walk') {
      m.x += 1.3;
      m.pose = 'walk';
      m.animFrame = Math.floor(m.animTime / 4) % 4;
      if (m.x >= this.castleDoorX) { m.hidden = true; this.winPhase = 'tally'; }
    } else if (this.winPhase === 'tally') {
      if (this.time > 0) {
        const dec = Math.min(this.time, 2);
        this.time -= dec; this.score += dec * 50;
        if (this.stateTimer % 3 === 0) Audio.tally();
      } else this.winPhase = 'done';
    }
  }

  onMarioDeath() {
    this.state = 'dead';
    this.stateTimer = 0;
    Audio.stopBGM();
    Audio.die();
  }
}
