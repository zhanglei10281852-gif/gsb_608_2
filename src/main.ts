import { Game } from "./game";
import type { UpgradeCard } from "./upgrades";

const canvas = document.getElementById("game") as HTMLCanvasElement;
const game = new Game(canvas);

// === 自适应缩放：保持 16:9 比例填满浏览器视口 ===
function resize(): void {
  const ratio = canvas.width / canvas.height;
  let w = window.innerWidth;
  let h = window.innerHeight;
  if (w / h > ratio) {
    w = h * ratio;
  } else {
    h = w / ratio;
  }
  canvas.style.width = w + "px";
  canvas.style.height = h + "px";
}
window.addEventListener("resize", resize);
resize();

// === UI 元素 ===
const levelupOverlay = document.getElementById(
  "levelup-overlay",
) as HTMLDivElement;
const cardsRoot = document.getElementById("cards") as HTMLDivElement;
const gameoverOverlay = document.getElementById(
  "gameover-overlay",
) as HTMLDivElement;
const gameoverStats = document.getElementById(
  "gameover-stats",
) as HTMLParagraphElement;
const restartBtn = document.getElementById("restart-btn") as HTMLButtonElement;

function showLevelUp(cards: UpgradeCard[]): void {
  cardsRoot.innerHTML = "";
  cards.forEach((c) => {
    const el = document.createElement("div");
    el.className = "card";
    el.innerHTML = `
      <div class="icon">${c.icon}</div>
      <div class="name">${c.name}</div>
      <div class="desc">${c.desc}</div>
    `;
    el.addEventListener("click", () => {
      game.applyUpgrade(c);
      hideLevelUp();
    });
    cardsRoot.appendChild(el);
  });
  levelupOverlay.classList.add("visible");
}
function hideLevelUp(): void {
  levelupOverlay.classList.remove("visible");
}

function showGameOver(stats: {
  time: number;
  kills: number;
  level: number;
}): void {
  const t = Math.floor(stats.time);
  const mm = String(Math.floor(t / 60)).padStart(2, "0");
  const ss = String(t % 60).padStart(2, "0");
  gameoverStats.innerHTML = `生存时长：<b>${mm}:${ss}</b><br/>击杀数：<b>${stats.kills}</b><br/>达到等级：<b>${stats.level}</b>`;
  gameoverOverlay.classList.add("visible");
}
function hideGameOver(): void {
  gameoverOverlay.classList.remove("visible");
}

restartBtn.addEventListener("click", () => {
  hideGameOver();
  game.reset();
});

game.onLevelUp = showLevelUp;
game.onGameOver = showGameOver;

// === 主循环：requestAnimationFrame + deltaTime ===
let lastT = performance.now();
function frame(now: number): void {
  // 限制 dt 上限，避免切换标签页后大跳变
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  game.update(dt);
  game.render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
