// 鼠标会话脚本：在一个持续的游戏会话里按操作序列执行（模拟真人连续玩）
// 用法：node mouse_session.mjs <script.json>
// script.json 是操作序列数组：
//   {"op":"click","x":480,"y":265}   左键点击
//   {"op":"rclick","x":530,"y":300}  右键点击
//   {"op":"move","x":100,"y":200}    移动鼠标
//   {"op":"press","key":"Enter"}     按键
//   {"op":"hold","key":"w","ms":500} 按住键一段时间
//   {"op":"wait","ms":300}           等待
//   {"op":"shot","path":"a.png"}     截图
//   {"op":"state"}                   打印游戏状态
//   {"op":"eval","code":"..."}       执行任意 JS（读/改游戏内部状态）
import { chromium } from 'playwright';
import fs from 'node:fs';

const scriptPath = process.argv[2];
const script = JSON.parse(fs.readFileSync(scriptPath, 'utf8'));

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 960, height: 576 } });
await page.goto('http://127.0.0.1:8720', { waitUntil: 'networkidle' });
await page.waitForTimeout(1500);

async function readState() {
  return page.evaluate(() => ({
    scene, depth, day: gameDay, time: Math.floor(gameTime),
    hp: Math.round(player.hp), energy: Math.round(player.energy), gold: player.gold,
    seeds: player.seeds, food: player.food, potions: player.potions,
    cropType: player.cropType, openMenu, introShown, gamePaused,
    playerX: Math.round(player.x), playerY: Math.round(player.y),
    enemyCount: (typeof enemies !== 'undefined') ? enemies.length : 0,
    chestCount: (typeof chests !== 'undefined') ? chests.length : 0,
    farmState: (typeof farmTiles !== 'undefined') ? farmTiles.map(r => r.map(t => t.state)) : null,
  }));
}

for (const step of script) {
  try {
    if (step.op === 'click') { await page.mouse.click(step.x, step.y); console.log(`[click ${step.x},${step.y}]`); }
    else if (step.op === 'rclick') { await page.mouse.click(step.x, step.y, { button: 'right' }); console.log(`[rclick ${step.x},${step.y}]`); }
    else if (step.op === 'move') { await page.mouse.move(step.x, step.y); console.log(`[move ${step.x},${step.y}]`); }
    else if (step.op === 'press') { await page.keyboard.press(step.key); console.log(`[press ${step.key}]`); }
    else if (step.op === 'hold') { await page.keyboard.down(step.key); await page.waitForTimeout(step.ms || 300); await page.keyboard.up(step.key); console.log(`[hold ${step.key} ${step.ms}ms]`); }
    else if (step.op === 'wait') { await page.waitForTimeout(step.ms); }
    else if (step.op === 'shot') { await page.screenshot({ path: step.path }); console.log(`[shot ${step.path}]`); }
    else if (step.op === 'state') { console.log('[state]', JSON.stringify(await readState())); }
    else if (step.op === 'eval') { const r = await page.evaluate(step.code); console.log('[eval]', JSON.stringify(r)); }
    else { console.log('[unknown op]', step.op); }
  } catch (err) {
    console.log(`[error @ ${JSON.stringify(step)}]`, err.message);
  }
}

console.log('[FINAL]', JSON.stringify(await readState()));
await browser.close();
