/** 经验球（敌人死亡掉落） */
export interface ExpOrb {
  x: number;
  y: number;
  value: number;
  /** 飞向玩家时的当前速度（被吸取后逐帧增大） */
  vx: number;
  vy: number;
  attracted: boolean;
}

export function createExpOrb(x: number, y: number, value: number): ExpOrb {
  return { x, y, value, vx: 0, vy: 0, attracted: false };
}
