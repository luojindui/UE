import { chromium } from 'playwright';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 960, height: 576 } });
await page.goto('http://127.0.0.1:8720', { waitUntil: 'networkidle' });
await page.waitForTimeout(1500);
const results = [];

await page.mouse.move(480, 220); await page.waitForTimeout(100);
await page.mouse.click(480, 220); await page.waitForTimeout(300);
results.push(['点新游戏', (await page.evaluate(() => introShown)) ? 'PASS' : 'FAIL']);

await page.evaluate(() => { player.gold = 100; });
await page.mouse.click(624, 144); await page.waitForTimeout(200);  // 商店
// 4 项菜单：第0项药水中心 y≈241
await page.mouse.move(480, 241); await page.waitForTimeout(100);
const hover = await page.evaluate(() => menuHover);
await page.mouse.click(480, 241); await page.waitForTimeout(200);
let st = await page.evaluate(() => ({ gold: player.gold, potions: player.potions, openMenu }));
results.push(['hover 检测', hover === 0 ? 'PASS' : 'FAIL: hover=' + hover]);
results.push(['买药水+关菜单', (st.gold === 85 && st.potions === 1 && st.openMenu === null) ? 'PASS' : 'FAIL: ' + JSON.stringify(st)]);

await page.mouse.click(216, 264); await page.waitForTimeout(200);
st = await page.evaluate(() => farmTiles[0][0].state);
results.push(['点农田锄地', st === 1 ? 'PASS' : 'FAIL: ' + st]);

// 敌人追击：等 3 秒
await page.evaluate(() => { scene = 'dungeon'; depth = 1; genFloor(); });
await page.waitForTimeout(100);
await page.evaluate(() => {
  player.x = 5 * TILE + 9; player.y = 5 * TILE + 9;
  enemies = [{ x: 15 * TILE + 9, y: 5 * TILE + 9, size: 30, gid: 109, speed: 1.5, hp: 30, maxHp: 30, atk: 8, hitCd: 0, hurtT: 0 }];
});
const e0 = await page.evaluate(() => Math.round(enemies[0].x));
await page.waitForTimeout(3000);
const e1 = await page.evaluate(() => Math.round(enemies[0].x));
results.push(['敌人追击', e1 < e0 ? 'PASS' : 'FAIL: ' + e0 + '->' + e1]);

await browser.close();
for (const [n, r] of results) console.log(r, n);
