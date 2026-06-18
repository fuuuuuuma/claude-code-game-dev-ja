// =============================================================================
// 物理ヘルパー — タイルマップとの AABB 衝突解決
//   - 軸ごとに分離して解決 (X→Y)
//   - 速度上限が 2.5px/frame << 16px(1タイル) のためトンネリングは起きない
//   - entity は { x, y, w, h, vx, vy } を持つ
// =============================================================================

import { TILE, CORNER_PUSH } from './constants.js';

// 2つの AABB が重なるか
export function overlaps(a, b) {
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  );
}

// X方向に移動して固体タイルで止める
export function moveX(e, level) {
  e.x += e.vx;
  e.hitWall = 0; // -1: 左で停止, +1: 右で停止
  const top = Math.floor(e.y / TILE);
  const bottom = Math.floor((e.y + e.h - 1) / TILE);

  if (e.vx > 0) {
    const tx = Math.floor((e.x + e.w - 1) / TILE);
    for (let ty = top; ty <= bottom; ty++) {
      if (level.isSolid(tx, ty)) {
        e.x = tx * TILE - e.w;
        e.vx = 0;
        e.hitWall = 1;
        break;
      }
    }
  } else if (e.vx < 0) {
    const tx = Math.floor(e.x / TILE);
    for (let ty = top; ty <= bottom; ty++) {
      if (level.isSolid(tx, ty)) {
        e.x = (tx + 1) * TILE;
        e.vx = 0;
        e.hitWall = -1;
        break;
      }
    }
  }
}

// Y方向に移動して固体タイルで止める。接地/頭ぶつけ情報を返す
export function moveY(e, level) {
  e.y += e.vy;
  e.grounded = false;
  e.bump = null; // { tx, ty } 頭をぶつけたタイル
  const left = Math.floor(e.x / TILE);
  const right = Math.floor((e.x + e.w - 1) / TILE);

  if (e.vy > 0) {
    // 落下中: 足の接触エッジ(y+h)で判定。
    // y+h-1(最後の占有px)だと、足がタイル境界ちょうどの時に1つ上の空タイルを
    // 参照して接地を取りこぼし、重力で微小落下→スナップの振動になるため y+h を使う。
    const ty = Math.floor((e.y + e.h) / TILE);
    for (let tx = left; tx <= right; tx++) {
      if (level.isSolid(tx, ty)) {
        e.y = ty * TILE - e.h;
        e.vy = 0;
        e.grounded = true;
        break;
      }
    }
  } else if (e.vy < 0) {
    // 上昇中: 頭
    const ty = Math.floor(e.y / TILE);
    const blocked = [];
    for (let tx = left; tx <= right; tx++) {
      if (level.isSolid(tx, ty)) blocked.push(tx);
    }
    if (blocked.length > 0) {
      const centerTx = Math.floor((e.x + e.w / 2) / TILE);
      // コーナー補正: 中央列が空いていて端1列だけ当たる時は横へ逃がして上昇継続
      if (e.cornerCorrect && !level.isSolid(centerTx, ty)) {
        const onlyLeft = blocked.every((tx) => tx < centerTx);
        const onlyRight = blocked.every((tx) => tx > centerTx);
        if (onlyLeft) {
          const push = Math.max(...blocked.map((tx) => (tx + 1) * TILE)) - e.x;
          if (push > 0 && push <= CORNER_PUSH) {
            e.x += push;
            return; // vy維持で通す
          }
        } else if (onlyRight) {
          const push = e.x + e.w - Math.min(...blocked.map((tx) => tx * TILE));
          if (push > 0 && push <= CORNER_PUSH) {
            e.x -= push;
            return;
          }
        }
      }
      // 通常の頭ぶつけ: 中心に最も近いタイルを記録
      e.y = (ty + 1) * TILE;
      e.vy = 0;
      const cx = e.x + e.w / 2;
      for (const tx of blocked) {
        if (!e.bump) {
          e.bump = { tx, ty };
        } else if (
          Math.abs((tx + 0.5) * TILE - cx) <
          Math.abs((e.bump.tx + 0.5) * TILE - cx)
        ) {
          e.bump = { tx, ty };
        }
      }
    }
  }
}
