/** 玩家与武器系统数据类型 */
export interface PlayerStats {
  maxHp: number;
  hp: number;
  speed: number; // 每秒像素数
  damageMul: number; // 攻击力倍率
  attackSpeedMul: number; // 攻击速度倍率（>1 表示更快）
  pickupRadius: number; // 经验球吸取半径
}

export interface Weapon {
  id: string;
  name: string;
  cooldown: number; // 基础冷却时间（秒）
  timer: number; // 剩余冷却
  baseDamage: number;
  projectileSpeed: number;
  level: number; // 武器等级
  projectileCount: number; // 每次发射数量
}

export class Player {
  x: number;
  y: number;
  radius: number = 16;
  stats: PlayerStats;
  weapons: Weapon[] = [];
  invuln: number = 0; // 受击无敌时间

  constructor(x: number, y: number) {
    this.x = x;
    this.y = y;
    this.stats = {
      maxHp: 100,
      hp: 100,
      speed: 200,
      damageMul: 1,
      attackSpeedMul: 1,
      pickupRadius: 60,
    };
    // 初始武器：朝最近敌人发射的飞弹
    this.weapons.push({
      id: "missile",
      name: "魔法飞弹",
      cooldown: 0.9,
      timer: 0,
      baseDamage: 12,
      projectileSpeed: 480,
      level: 1,
      projectileCount: 1,
    });
  }

  takeDamage(dmg: number): void {
    if (this.invuln > 0) return;
    this.stats.hp -= dmg;
    this.invuln = 0.5;
    if (this.stats.hp < 0) this.stats.hp = 0;
  }

  heal(amount: number): void {
    this.stats.hp = Math.min(this.stats.maxHp, this.stats.hp + amount);
  }
}
