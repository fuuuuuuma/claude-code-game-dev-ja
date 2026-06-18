// =============================================================================
// エンティティ — Mario / Goomba / Koopa / Mushroom / FireFlower / CoinPop / Fireball
//   各 update(game) は固定タイムステップ(1フレーム=1単位)で呼ばれる
// =============================================================================

import { Input } from './input.js';
import * as Phys from './physics.js';
import * as C from './constants.js';
import { Audio } from './audio.js';

// --------------------------------------------------------------------------
// マリオ
// --------------------------------------------------------------------------
export class Mario {
  constructor(level) {
    this.type = 'mario';
    this.state = 'small'; // small | super | fire
    this.w = C.MARIO_SMALL_W;
    this.h = C.MARIO_SMALL_H;
    this.x = level.startX * C.TILE;
    this.y = level.groundTop * C.TILE - this.h;
    this.vx = 0;
    this.vy = 0;
    this.facing = 1;
    this.grounded = false;
    this.jumping = false;
    this.dead = false;
    this.won = false;
    this.invincible = 0;
    this.fireCooldown = 0;
    this.animTime = 0;
    // 操作性 & アニメ
    this.coyote = 0;
    this.jumpBuffer = 0;
    this.pose = 'stand'; // stand | walk | jump | skid
    this.animFrame = 0;
    this.blink = 0;
    this.stretch = 0; // ジャンプ直後の伸び
    this.squash = 0; // 着地時の潰れ
    this.prevVy = 0;
    this.cornerCorrect = true; // physics のコーナー補正対象
    this.deathFreeze = 0; // 死亡演出: 静止フレーム
    this.entering = false; // 土管侵入中(game が制御)
    this.hidden = false;
  }

  update(game) {
    const lvl = game.level;
    this.animTime++;

    if (this.dead) {
      // 死亡演出: 静止 → 上に跳ねる → 画面外へ落下
      if (this.deathFreeze > 0) {
        this.deathFreeze--;
        if (this.deathFreeze === 0) this.vy = C.DEATH_POP;
        return;
      }
      this.vy += C.GRAVITY_FALL;
      this.y += this.vy;
      return;
    }
    if (this.won) return; // クリア演出中は game._updateWin が位置を制御
    if (this.entering) return; // 土管侵入中は game が位置を制御

    if (this.invincible > 0) this.invincible--;
    if (this.fireCooldown > 0) this.fireCooldown--;

    // コヨーテタイム & ジャンプバッファ(grounded は前フレームの moveY 結果)
    if (this.grounded) this.coyote = C.COYOTE_FRAMES;
    else if (this.coyote > 0) this.coyote--;
    if (Input.pressed('jump')) this.jumpBuffer = C.JUMP_BUFFER_FRAMES;
    else if (this.jumpBuffer > 0) this.jumpBuffer--;

    const left = Input.held('left');
    const right = Input.held('right');
    const run = Input.held('run');
    const maxSpeed = run ? C.MAX_RUN_SPEED : C.MAX_WALK_SPEED;
    const accel = run ? C.RUN_ACCEL : C.WALK_ACCEL;

    if (left && !right) {
      this.facing = -1;
      if (this.vx > 0) {
        this.vx -= C.SKID_DECEL; // 逆向き入力(スキッド)
      } else if (this.vx >= -maxSpeed) {
        this.vx = Math.max(-maxSpeed, this.vx - accel); // 加速(上限でハードクランプ)
      } else {
        this.vx = Math.min(-maxSpeed, this.vx + C.FRICTION); // 上限超過(B離し直後)は減衰
      }
    } else if (right && !left) {
      this.facing = 1;
      if (this.vx < 0) {
        this.vx += C.SKID_DECEL;
      } else if (this.vx <= maxSpeed) {
        this.vx = Math.min(maxSpeed, this.vx + accel);
      } else {
        this.vx = Math.max(maxSpeed, this.vx - C.FRICTION);
      }
    } else {
      if (this.vx > 0) this.vx = Math.max(0, this.vx - C.FRICTION);
      else if (this.vx < 0) this.vx = Math.min(0, this.vx + C.FRICTION);
    }

    // ジャンプ: バッファ入力があり (接地 or コヨーテ中) なら発動。走り速度で高く跳ぶ
    if (this.jumpBuffer > 0 && (this.grounded || this.coyote > 0)) {
      this.vy =
        Math.abs(this.vx) > C.MAX_WALK_SPEED
          ? C.JUMP_VELOCITY_RUN
          : C.JUMP_VELOCITY_WALK;
      this.grounded = false;
      this.jumping = true;
      this.coyote = 0;
      this.jumpBuffer = 0;
      this.stretch = 6;
      Audio.jump();
    }

    // 重力(2テーブル方式): 上昇中にA保持なら弱い重力、離す/下降で強い重力
    const holding = Input.held('jump');
    const g = this.vy < 0 && holding && this.jumping ? C.GRAVITY_HOLD : C.GRAVITY_FALL;
    this.vy += g;
    if (this.vy > C.MAX_FALL_SPEED) this.vy = C.MAX_FALL_SPEED;
    if (this.vy >= 0) this.jumping = false;

    // ファイア: X(run)押下エッジで発射
    if (this.state === 'fire' && Input.pressed('run') && this.fireCooldown === 0) {
      game.spawnFireball(this);
      this.fireCooldown = 24;
    }

    // 移動・衝突 (X→Y)
    Phys.moveX(this, lvl);
    const fallSpeed = this.vy;
    Phys.moveY(this, lvl);

    if (this.bump) game.onMarioBump(this, this.bump);

    // juice: 着地でsquash, ジャンプでstretch(発動済)
    if (this.grounded && fallSpeed > 2.5) this.squash = 6;
    if (this.stretch > 0) this.stretch--;
    if (this.squash > 0) this.squash--;

    // 描画ポーズ
    if (!this.grounded) this.pose = 'jump';
    else if (
      (this.facing > 0 && this.vx < -0.4) ||
      (this.facing < 0 && this.vx > 0.4)
    )
      this.pose = 'skid';
    else if (Math.abs(this.vx) > 0.2) this.pose = 'walk';
    else this.pose = 'stand';
    if (this.pose === 'walk') this.animFrame = Math.floor(this.animTime / 4) % 4;
    if (this.blink > 0) this.blink--;
    else if (this.animTime % 220 === 0) this.blink = 8;

    // 落下死
    if (this.y > lvl.pixelHeight() + 32) this.die(game);

    // ゴール (旗ポール接触) — 旗のあるステージ(flagX>0)のみ
    if (!this.won && lvl.flagX > 0 && this.x + this.w >= lvl.flagX) {
      this.won = true;
      game.onWin();
    }
  }

  damage(game) {
    if (this.dead || this.invincible > 0 || this.won) return;
    if (this.state === 'small') {
      this.die(game);
    } else {
      this.state = 'small';
      const oldH = this.h;
      this.h = C.MARIO_SMALL_H;
      this.w = C.MARIO_SMALL_W;
      this.y += oldH - this.h; // 足元を維持
      this.invincible = C.DAMAGE_INVINCIBLE_FRAMES;
    }
  }

  grow() {
    if (this.state === 'small') {
      this.state = 'super';
      const oldH = this.h;
      this.h = C.MARIO_BIG_H;
      this.w = C.MARIO_BIG_W;
      this.y -= this.h - oldH; // 上に伸びる
    } else {
      this.state = 'fire';
    }
  }

  die(game) {
    if (this.dead) return;
    this.dead = true;
    this.deathFreeze = C.DEATH_FREEZE;
    this.vx = 0;
    this.vy = 0;
    this.invincible = 99999;
    game.onMarioDeath();
  }
}

// --------------------------------------------------------------------------
// 浮遊コイン (回転アニメ・取得で消える)
// --------------------------------------------------------------------------
export class Coin {
  constructor(tx, ty) {
    this.type = 'coin';
    this.w = 10;
    this.h = 14;
    this.x = tx * C.TILE + 3;
    this.y = ty * C.TILE + 1;
    this.dead = false;
    this.anim = (tx + ty) % 4;
  }
  update() {
    this.anim = (this.anim + 1) % 16;
  }
}

// --------------------------------------------------------------------------
// スコアポップ ("+200" が浮き上がる)
// --------------------------------------------------------------------------
export class ScorePopup {
  constructor(x, y, text) {
    this.type = 'score';
    this.x = x;
    this.y = y;
    this.text = text;
    this.life = 40;
    this.dead = false;
  }
  update() {
    this.y -= 0.7;
    this.life--;
    if (this.life <= 0) this.dead = true;
  }
}

// --------------------------------------------------------------------------
// クリボー
// --------------------------------------------------------------------------
export class Goomba {
  constructor(tx, ty) {
    this.type = 'goomba';
    this.w = 14;
    this.h = 14;
    this.x = tx * C.TILE + 1;
    this.y = ty * C.TILE + 2;
    this.dir = -1;
    this.vx = -C.GOOMBA_SPEED;
    this.vy = 0;
    this.dead = false;
    this.squashed = 0;
    this.active = false;
  }
  update(game) {
    if (this.dead) return;
    if (this.squashed > 0) {
      this.squashed--;
      if (this.squashed === 0) this.dead = true;
      return;
    }
    this.vx = this.dir * C.GOOMBA_SPEED; // 毎フレーム方向から再設定(壁で0のまま止まらない)
    this.vy += C.GRAVITY_FALL;
    if (this.vy > C.MAX_FALL_SPEED) this.vy = C.MAX_FALL_SPEED;
    Phys.moveX(this, game.level);
    if (this.hitWall !== 0) this.dir = -this.dir; // 壁で反転
    Phys.moveY(this, game.level);
    if (this.y > game.level.pixelHeight() + 32) this.dead = true;
  }
  stomp() {
    this.squashed = 28;
    this.vx = 0;
  }
}

// --------------------------------------------------------------------------
// ノコノコ
// --------------------------------------------------------------------------
export class Koopa {
  constructor(tx, ty) {
    this.type = 'koopa';
    this.w = 14;
    this.h = 22;
    this.x = tx * C.TILE + 1;
    this.y = ty * C.TILE;
    this.dir = -1;
    this.vx = -C.KOOPA_SPEED;
    this.vy = 0;
    this.state = 'walk'; // walk | shell | sliding
    this.dead = false;
    this.active = false;
  }
  update(game) {
    if (this.dead) return;
    if (this.state === 'walk') this.vx = this.dir * C.KOOPA_SPEED;
    this.vy += C.GRAVITY_FALL;
    if (this.vy > C.MAX_FALL_SPEED) this.vy = C.MAX_FALL_SPEED;
    Phys.moveX(this, game.level);
    if (this.hitWall !== 0) {
      if (this.state === 'walk') this.dir = -this.dir; // 歩行は反転
      else if (this.state === 'sliding') this.vx = -this.hitWall * C.SHELL_SPEED; // 甲羅は壁で反射
    }
    Phys.moveY(this, game.level);
    if (this.y > game.level.pixelHeight() + 32) this.dead = true;
  }
  stomp() {
    if (this.state === 'walk') {
      this.state = 'shell';
      this.vx = 0;
      const oldH = this.h;
      this.h = 14;
      this.y += oldH - this.h;
    } else if (this.state === 'sliding') {
      this.state = 'shell';
      this.vx = 0;
    }
  }
  kick(dir) {
    this.state = 'sliding';
    this.vx = C.SHELL_SPEED * dir;
  }
}

// --------------------------------------------------------------------------
// キノコ
// --------------------------------------------------------------------------
export class Mushroom {
  constructor(x, y) {
    this.type = 'mushroom';
    this.w = 14;
    this.h = 14;
    this.x = x;
    this.y = y;
    this.dir = 1;
    this.vx = C.MUSHROOM_SPEED;
    this.vy = 0;
    this.emerge = 16; // ブロックから せり上がる
    this.dead = false;
  }
  update(game) {
    if (this.emerge > 0) {
      this.y -= 1;
      this.emerge--;
      return;
    }
    this.vx = this.dir * C.MUSHROOM_SPEED;
    this.vy += C.GRAVITY_FALL;
    if (this.vy > C.MAX_FALL_SPEED) this.vy = C.MAX_FALL_SPEED;
    Phys.moveX(this, game.level);
    if (this.hitWall !== 0) this.dir = -this.dir;
    Phys.moveY(this, game.level);
    if (this.y > game.level.pixelHeight() + 32) this.dead = true;
  }
}

// --------------------------------------------------------------------------
// ファイアフラワー (静止)
// --------------------------------------------------------------------------
export class FireFlower {
  constructor(x, y) {
    this.type = 'flower';
    this.w = 14;
    this.h = 14;
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.emerge = 16;
    this.dead = false;
  }
  update() {
    if (this.emerge > 0) {
      this.y -= 1;
      this.emerge--;
    }
  }
}

// --------------------------------------------------------------------------
// コイン演出 (ブロックから飛び出す)
// --------------------------------------------------------------------------
export class CoinPop {
  constructor(x, y) {
    this.type = 'coinpop';
    this.w = 8;
    this.h = 12;
    this.x = x;
    this.y = y;
    this.vy = -4.5;
    this.life = 22;
    this.dead = false;
  }
  update() {
    this.y += this.vy;
    this.vy += 0.3;
    this.life--;
    if (this.life <= 0) this.dead = true;
  }
}

// --------------------------------------------------------------------------
// ファイアボール
// --------------------------------------------------------------------------
export class Fireball {
  constructor(x, y, dir) {
    this.type = 'fireball';
    this.w = 8;
    this.h = 8;
    this.x = x;
    this.y = y;
    this.vx = C.FIREBALL_SPEED * dir;
    this.vy = 2;
    this.dead = false;
    this.life = 180;
  }
  update(game) {
    this.vy += C.FIREBALL_GRAVITY;
    if (this.vy > 4) this.vy = 4;
    Phys.moveX(this, game.level);
    if (this.hitWall !== 0) this.dead = true;
    Phys.moveY(this, game.level);
    if (this.grounded) this.vy = C.FIREBALL_BOUNCE;
    this.life--;
    if (this.life <= 0) this.dead = true;
    if (this.x > game.level.pixelWidth() + 32 || this.x < -32) this.dead = true;
  }
}
