// 无头浏览器操作游戏「小镇×矿洞」
// 用法：
//   node play.mjs screenshot <out.png>      截图
//   node play.mjs state                     读取游戏状态（JSON）
//   node play.mjs press <key> <ms> <out.png> 按一个键一段时间并截图
//   node play.mjs walk <dir> <ms> <out.png>  朝一个方向移动一段时间并截图
//   node play.mjs click <x> <y> <out.png>    鼠标左键点击坐标并截图
//   node play.mjs rclick <x> <y> <out.png>   鼠标右键点击坐标并截图
//   node play.mjs move <x> <y>              移动鼠标到坐标
import { chromium } from 'playwright';

const URL = 'http://127.0.0.1:8720';
const cmd = process.argv[2];

async function launch() {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 960, height: 576 } });
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);   // 等游戏资源加载
  return { browser, page };
}

async function readState(page) {
  return page.evaluate(() => ({
    scene: typeof scene !== 'undefined' ? scene : null,
    depth: typeof depth !== 'undefined' ? depth : null,
    day: typeof gameDay !== 'undefined' ? gameDay : null,
    time: typeof gameTime !== 'undefined' ? Math.floor(gameTime) : null,
    hp: typeof player !== 'undefined' ? Math.round(player.hp) : null,
    maxHp: typeof player !== 'undefined' ? player.maxHp : null,
    energy: typeof player !== 'undefined' ? Math.round(player.energy) : null,
    atk: typeof player !== 'undefined' ? player.atk : null,
    gold: typeof player !== 'undefined' ? player.gold : null,
    potions: typeof player !== 'undefined' ? player.potions : null,
    seeds: typeof player !== 'undefined' ? player.seeds : null,
    food: typeof player !== 'undefined' ? player.food : null,
    enemyCount: typeof enemies !== 'undefined' ? enemies.length : null,
    chestCount: typeof chests !== 'undefined' ? chests.length : null,
  }));
}

const DIR_KEYS = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' };

if (cmd === 'screenshot') {
  const { browser, page } = await launch();
  const out = process.argv[3] || 'shot.png';
  await page.screenshot({ path: out });
  console.log('SAVED', out);
  await browser.close();
} else if (cmd === 'state') {
  const { browser, page } = await launch();
  console.log(JSON.stringify(await readState(page)));
  await browser.close();
} else if (cmd === 'press') {
  const { browser, page } = await launch();
  const key = process.argv[3];
  const ms = Number(process.argv[4] || 300);
  const out = process.argv[5] || 'shot.png';
  await page.keyboard.down(key);
  await page.waitForTimeout(ms);
  await page.keyboard.up(key);
  await page.waitForTimeout(200);
  await page.screenshot({ path: out });
  console.log('PRESSED', key, ms + 'ms');
  console.log('STATE', JSON.stringify(await readState(page)));
  console.log('SAVED', out);
  await browser.close();
} else if (cmd === 'walk') {
  const { browser, page } = await launch();
  const dir = process.argv[3] || 'right';
  const ms = Number(process.argv[4] || 1000);
  const out = process.argv[5] || 'shot.png';
  const key = DIR_KEYS[dir] || dir;
  await page.keyboard.down(key);
  await page.waitForTimeout(ms);
  await page.keyboard.up(key);
  await page.waitForTimeout(200);
  await page.screenshot({ path: out });
  console.log('WALKED', dir, ms + 'ms');
  console.log('STATE', JSON.stringify(await readState(page)));
  console.log('SAVED', out);
  await browser.close();
} else if (cmd === 'click') {
  const { browser, page } = await launch();
  const x = Number(process.argv[3]);
  const y = Number(process.argv[4]);
  const out = process.argv[5] || 'shot.png';
  await page.mouse.click(x, y);
  await page.waitForTimeout(300);
  await page.screenshot({ path: out });
  console.log('CLICKED', x, y);
  console.log('STATE', JSON.stringify(await readState(page)));
  console.log('SAVED', out);
  await browser.close();
} else if (cmd === 'rclick') {
  const { browser, page } = await launch();
  const x = Number(process.argv[3]);
  const y = Number(process.argv[4]);
  const out = process.argv[5] || 'shot.png';
  await page.mouse.click(x, y, { button: 'right' });
  await page.waitForTimeout(300);
  await page.screenshot({ path: out });
  console.log('RCLICKED', x, y);
  console.log('STATE', JSON.stringify(await readState(page)));
  console.log('SAVED', out);
  await browser.close();
} else {
  console.log('usage: node play.mjs <screenshot|state|press|walk|click|rclick> [...]');
  process.exit(1);
}
