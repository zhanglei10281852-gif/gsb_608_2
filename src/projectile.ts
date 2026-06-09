/** 投射物（玩家武器发射） */
export interface Projectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  life: number; // 剩余生存时间（秒）
  pierce: number; // 可穿透敌人数
  hitIds: Set<number>; // 已命中过的敌人 id（防止重复结算）
  weaponId: string;
}

export function updateProjectile(p: Projectile, dt: number): void {
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.life -= dt;
}
