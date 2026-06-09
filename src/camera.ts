/** 跟随玩家的 2D 相机 */
export class Camera {
  x: number = 0;
  y: number = 0;

  constructor(
    public viewW: number,
    public viewH: number,
  ) {}

  follow(targetX: number, targetY: number): void {
    // 直接居中跟随，简洁稳定
    this.x = targetX - this.viewW / 2;
    this.y = targetY - this.viewH / 2;
  }

  worldToScreen(wx: number, wy: number): { x: number; y: number } {
    return { x: wx - this.x, y: wy - this.y };
  }

  /** 判断世界坐标圆是否在视口内（带 margin 以便剔除） */
  isVisible(wx: number, wy: number, r: number, margin = 0): boolean {
    return (
      wx + r >= this.x - margin &&
      wx - r <= this.x + this.viewW + margin &&
      wy + r >= this.y - margin &&
      wy - r <= this.y + this.viewH + margin
    );
  }
}
