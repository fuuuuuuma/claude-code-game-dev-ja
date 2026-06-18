// =============================================================================
// 物理定数 — Super Mario Bros (NES, 1985)
// 出典:
//   SMBpedia (doppelganger 逆アセンブル): 速度上限・サブピクセル
//     https://simplistic6502.github.io/smb1_tll/smbpedia_movement.html
//   davetech gamedevplatformer: 跳躍 0.8s/約5キャラ身長/上り31f・下り20fの非対称重力
//   celeste.ink / Maddy Thorson: コヨーテタイム・ジャンプバッファ・可変ジャンプ
//
// 原作はサブピクセル整数で動く: 1ピクセル = 16サブピクセル。
// ここでは px/frame (60fps) に換算。跳躍は「最大約5タイル(80px)」を満たすよう較正し、
// 4タイル(64px)の土管を確実に越えられる(=完走可能)ことを保証する。
// =============================================================================

export const FPS = 60;
export const TILE = 16;
export const SUBPIXELS_PER_PIXEL = 16;

export const VIEW_W = 256;
export const VIEW_H = 240;
export const SCALE = 3; // 768x720

// --- 水平速度 (px/frame) ---
export const MAX_WALK_SPEED = 24 / 16; // 1.5 (ソフト上限)
export const MAX_RUN_SPEED = 40 / 16; // 2.5 (B保持, ハード上限)

// 加速 / 摩擦 / スキッド (px/frame^2) — 即応性のため気持ち強め
export const WALK_ACCEL = 0.11;
export const RUN_ACCEL = 0.14;
export const FRICTION = 0.1;
export const SKID_DECEL = 0.22;

// --- 垂直 / ジャンプ (px/frame) ---
// 最大跳躍: walk≈75px(4.7タイル), run≈87px(5.4タイル) → 4タイル土管(64px)を確実に越える
// 非対称重力: 上昇中A保持=弱(浮遊), 離す/下降=強(きびきび落下)
export const JUMP_VELOCITY_WALK = -5.5;
export const JUMP_VELOCITY_RUN = -5.9;
export const GRAVITY_HOLD = 0.2; // A保持・上昇中(弱)
export const GRAVITY_FALL = 0.55; // 離した/下降中(強)
export const MAX_FALL_SPEED = 5.0;

// 操作性(game feel)
export const COYOTE_FRAMES = 7; // 足場を離れた直後の猶予
export const JUMP_BUFFER_FRAMES = 7; // 着地直前入力の先行受付
export const CORNER_PUSH = 4; // 頭ぶつけ時の横逃がし(px)

// 敵
export const GOOMBA_SPEED = 0.4;
export const KOOPA_SPEED = 0.4;
export const SHELL_SPEED = 3.0;
export const STOMP_BOUNCE = -3.6;

// アイテム
export const MUSHROOM_SPEED = 0.6;
export const FIREBALL_SPEED = 3.0;
export const FIREBALL_GRAVITY = 0.35;
export const FIREBALL_BOUNCE = -2.8;

// マリオ当たり判定 (px)
export const MARIO_SMALL_W = 12;
export const MARIO_SMALL_H = 15;
export const MARIO_BIG_W = 13;
export const MARIO_BIG_H = 28;

export const DAMAGE_INVINCIBLE_FRAMES = 120;
export const LEVEL_TIME = 400;

// 残機 / 死亡演出 / 土管侵入
export const START_LIVES = 3;
export const DEATH_POP = -5.6; // 死亡時に上へ跳ねる初速
export const DEATH_FREEZE = 28; // 死亡直後の静止フレーム
export const PIPE_ENTER_FRAMES = 36; // 土管に沈む演出フレーム
