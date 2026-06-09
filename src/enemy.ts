/** 敌人定义与刷怪系统 */
export type EnemyKind = "grunt" | "fast" | "tank";

export interface EnemyType {
  kind: EnemyKind;
  baseHp: number;
  speed: number;
  radius: number;
  damage: number;
  color: string;
  expValue: number;
  /** 简单形状渲染：方块/三角/六边形等 */
  shape: "square" | "triangle" | "hexagon";
}

export const ENEMY_TYPES: Record<EnemyKind, EnemyType> = {
  grunt: {
    kind: "grunt",
    baseHp: 20,
    speed: 75,
    radius: 14,
    damage: 8,
    color: "#c45a5a",
    expValue: 1,
    shape: "square",
  },
  fast: {
    kind: "fast",
    baseHp: 12,
    speed: 140,
    radius: 11,
    damage: 6,
    color: "#5ac4a8",
    expValue: 2,
    shape: "triangle",
  },
  tank: {
    kind: "tank",
    baseHp: 90,
    speed: 50,
    radius: 22,
    damage: 16,
    color: "#a26ad6",
    expValue: 5,
    shape: "hexagon",
  },
};

let _enemyId = 1;
export function nextEnemyId(): number {
  return _enemyId++;
}

export interface Enemy {
  id: number;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  type: EnemyType;
  knockbackX: number;
  knockbackY: number;
  flash: number; // 受击闪白时间
}

export function createEnemy(
  kind: EnemyKind,
  x: number,
  y: number,
  hpMul: number,
  dmgMul: number,
): Enemy {
  const t = ENEMY_TYPES[kind];
  const hp = Math.round(t.baseHp * hpMul);
  return {
    id: nextEnemyId(),
    x,
    y,
    hp,
    maxHp: hp,
    type: { ...t, damage: t.damage * dmgMul },
    knockbackX: 0,
    knockbackY: 0,
    flash: 0,
  };
}
