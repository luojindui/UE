// 小镇 × 矿洞
'use strict';

// ============ 常量 ============
const SRC_TILE = 16, SRC_SP = 1;
const TILE = 48;                    // 屏幕 tile（3x 缩放）
const COLS = 20, ROWS = 12;
const W = COLS * TILE, H = ROWS * TILE;

// 地牢 tile
const T = {
  WALL: 15, FLOOR: 49,
  PLAYER: 97,   // 骑士
  STAIRS: 22,   // 下楼出口（开门框）
  CHEST: 64,    // 宝箱
  POTION: 115,  // 药水
};

// 小镇 tile（已用透明度+颜色分析校正）
const TOWN = {
  GRASS: 1,     // 草地
  TREE: 7,      // 树
  FENCE: 11,    // 栅栏
  ROOF: 40,     // 红瓦屋顶（橙棕）
  DOOR: 95,     // 门（棕色木门）
  FARM: 23,     // 农田土壤（棕）
};

// 敌人类型：gid=贴图编号，minDepth=出现的最低层数
const ENEMY_TYPES = [
  { gid: 109, speed: 1.0, hp: 16, atk: 6,  minDepth: 1 },  // 史莱姆
  { gid: 121, speed: 1.8, hp: 10, atk: 4,  minDepth: 1 },  // 蝙蝠
  { gid: 123, speed: 1.3, hp: 20, atk: 8,  minDepth: 2 },  // 蜘蛛
  { gid: 122, speed: 1.2, hp: 24, atk: 10, minDepth: 3 },  // 幽灵
  { gid: 110, speed: 0.8, hp: 40, atk: 14, minDepth: 4 },  // 木乃伊
];

// ============ 画布 ============
const canvas = document.getElementById('game');
canvas.width = W;
canvas.height = H;
const ctx = canvas.getContext('2d');
ctx.imageSmoothingEnabled = false;

// ============ 资源 ============
const dungeonSheet = new Image();
dungeonSheet.src = 'assets/tiny-dungeon/Tilemap/tilemap.png';
const townSheet = new Image();
townSheet.src = 'assets/tiny-town/Tilemap/tilemap.png';
const characterSheet = new Image();   // 角色行走动画（rpg-urban-pack）
characterSheet.src = 'assets/rpg-urban-pack/Tilemap/tilemap.png';

// rpg-urban-pack 角色行走帧（gid 映射，4 方向 × 3 帧）
// 第1个角色（橙发绿衣）：列1=左(24/51/78)、列2=下(25/52/79)、列3=上(26/53/80)、列4=右(27/54/81)
const CHAR_FRAMES = {
  down: [25, 52, 79],
  left: [24, 51, 78],
  right: [27, 54, 81],
  up: [26, 53, 80],
};
const CHAR_SHEET_COLS = 27;   // rpg-urban-pack tilemap 列数

// ============ 玩家 ============
const player = {
  x: 0, y: 0, size: 30, speed: 3,
  hp: 100, maxHp: 100, atk: 14,
  energy: 100, maxEnergy: 100,
  fx: 0, fy: 1,          // 朝向单位向量
  moving: false,         // 是否正在移动
  gold: 0, potions: 0, seeds: 3, food: 0,
  cropType: 0,           // 当前选中的作物（CROPS 索引）
  attackT: 0, attackCd: 0, invuln: 0,
  equips: { atk: 0, speed: 0, lifesteal: 0 },   // 本次下矿装备加成
  equipN: { sword: 0, boots: 0, charm: 0 },       // 各装备等级（0-3）
  lastDepth: 1,                                    // 上次到达的矿洞深度（电梯保存点）
  sprinkler: false,                                // 洒水器（农田自动浇水）
  copperHoe: false,                                // 铜锄头（锄地体力减半）
  kills: 0,                                        // 累计击杀怪数
  cropsGrown: 0,                                   // 累计收获作物数
  quest: null,                                     // 当前 NPC 委托任务
  collected: 0,                                    // 累计采集次数
  achievements: [],                                // 已解锁成就名列表
  chickens: 0,                                     // 养的鸡数量
  eggs: 0,                                         // 鸡蛋库存
  meals: 0,                                        // 料理库存（回 40 体力）
};

// 装备类型：gains 为递减收益（第1件最强，第3件最弱），每类最多 3 级
const EQUIP_TYPES = [
  { type: 'sword', name: '剑', color: '#ff6b6b', gains: [6, 3, 2] },
  { type: 'boots', name: '疾风靴', color: '#6bc5ff', gains: [1.5, 1, 0.5] },
  { type: 'charm', name: '吸血符', color: '#7fe3a0', gains: [3, 2, 1] },
];

// 作物类型：成熟天数越长，售价越高；seasons 为可种植季节（0春1夏2秋3冬）
const CROPS = [
  { id: 'radish', name: '萝卜', days: 1, price: 15, color: '#ff9e6b', seasons: [0, 2] },
  { id: 'potato', name: '土豆', days: 3, price: 50, color: '#c9a86a', seasons: [0, 2] },
  { id: 'strawberry', name: '草莓', days: 5, price: 90, color: '#ff5b6b', seasons: [1] },
  { id: 'watermelon', name: '西瓜', days: 3, price: 54, color: '#3aa655', seasons: [1] },
  { id: 'winterwheat', name: '冬小麦', days: 4, price: 60, color: '#e8d8a8', seasons: [3] },
  { id: 'snowberry', name: '雪莓', days: 2, price: 30, color: '#7ec8ff', seasons: [3] },
];
const SEASONS = ['春', '夏', '秋', '冬'];
function currentSeason() { return Math.floor((gameDay - 1) / 7) % 4; }

// 成就定义：累计型目标
const ACHIEVEMENTS = [
  { id: 'gold100', name: '第一桶金', desc: '累计金币达到 100', check: () => player.gold >= 100 },
  { id: 'gold1000', name: '小富翁', desc: '累计金币达到 1000', check: () => player.gold >= 1000 },
  { id: 'grow10', name: '农夫', desc: '收获 10 个作物', check: () => player.cropsGrown >= 10 },
  { id: 'grow50', name: '老农', desc: '收获 50 个作物', check: () => player.cropsGrown >= 50 },
  { id: 'kill10', name: '猎人', desc: '击杀 10 只怪物', check: () => player.kills >= 10 },
  { id: 'kill50', name: '屠魔者', desc: '击杀 50 只怪物', check: () => player.kills >= 50 },
  { id: 'depth10', name: '探险家', desc: '到达矿洞第 10 层', check: () => player.lastDepth >= 10 },
  { id: 'collect10', name: '采集者', desc: '采集 10 次', check: () => player.collected >= 10 },
];

// 检查并解锁成就
function checkAchievements() {
  for (const a of ACHIEVEMENTS) {
    if (!player.achievements.includes(a.id) && a.check()) {
      player.achievements.push(a.id);
      playSound('levelup');
      toast(`🏆 成就解锁：${a.name}（${a.desc}）`);
      saveGame();
    }
  }
}

// 小镇 NPC（静态装饰，用 rpg-urban-pack 其他角色站立帧）
const NPCS = [
  { c: 14, r: 7, gid: 106, name: '村民阿婆' },   // 角色2 正面站立
  { c: 12, r: 8, gid: 187, name: '矿工大叔' },   // 角色3 正面站立
];

// ============ 状态 ============
let scene = 'town';          // 'town' | 'dungeon'
let map = [];                // 地牢地图：0=墙 1=地板
let townGrid = [];           // 小镇格子：{walk, gid}
let townBuildings = [];      // 小镇建筑：{type, c, r, w, h}
let entrance = { c: 9, r: 9 };
let enemies = [];
let chests = [];
let potions = [];
let drops = [];              // 装备掉落
let forageables = [];        // 野外采集物（野莓/草药/石头）
let stairs = { x: 0, y: 0, size: 30 };
let depth = 1;
let keys = {};
let gameDay = 1;
let gameTime = 360;   // 分钟，6:00 起
let lastTime = 0;
let farmTiles = [];
let toastMsg = '';
let toastT = 0;
let particles = [];        // 漂浮文字/粒子 {x,y,vy,life,maxLife,text,color}
let hitStop = 0;           // 命中顿帧计数器
let townBgm = null;        // 小镇 BGM（Pizzicato jingle）
let dungeonBgm = null;     // 矿洞 BGM（8-Bit jingle）
let walkTick = 0;          // 行走动画帧计数器
let eHoldCd = 0;           // E 键按住批量操作冷却
let eDownTime = 0;         // E 键按下时刻（用于区分短按/长按）
let eHandled = false;      // E 键是否已进入长按批量模式
let lastSleptDay = 0;      // 上次主动睡觉的天数（限制每天主动睡一次）
let gamePaused = false;    // 暂停状态
let openMenu = null;       // 打开的菜单：'shop' | 'smith' | 'crop' | null
let menuIndex = 0;         // 主菜单选中项索引
let musicMuted = true;     // 音乐默认静音（jingle 循环机械，用户按 M 再开）
let menuHover = -1;        // 菜单项 hover 索引（-1 = 无 hover）
let mouseX = 0, mouseY = 0;   // 鼠标位置（canvas 坐标）
let mouseDown = false;        // 鼠标是否按住（用于连续攻击）
let introShown = false;    // 引导是否已显示
let deathOverlay = 0;      // 死亡结算剩余帧
let deathInfo = '';        // 死亡结算文本

function toast(m) { toastMsg = m; toastT = 120; }

function floatText(x, y, text, color = '#fff') {
  particles.push({ x, y, vy: -1, life: 50, maxLife: 50, text, color });
}

// ============ 音效 ============
const SOUNDS = {
  attack: 'assets/rpg-audio/Audio/knifeSlice.ogg',
  hurt: 'assets/interface-sounds/Audio/drop_001.ogg',
  coin: 'assets/rpg-audio/Audio/handleCoins.ogg',
  pickup: 'assets/interface-sounds/Audio/confirmation_001.ogg',
  door: 'assets/rpg-audio/Audio/doorOpen_1.ogg',
  click: 'assets/interface-sounds/Audio/click_001.ogg',
  error: 'assets/interface-sounds/Audio/error_001.ogg',
  levelup: 'assets/interface-sounds/Audio/bong_001.ogg',
};
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
const soundCache = {};
function playSound(name) {
  try {
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const file = SOUNDS[name];
    if (!file) return;
    if (!soundCache[file]) {
      soundCache[file] = new Audio(file);
    }
    const a = soundCache[file];
    a.currentTime = 0;
    a.play().catch(() => {});
  } catch (e) {}
}

// 环境背景音（Web Audio 生成：低频 drone + 缓慢旋律）
function startBGM() {
  try {
    if (audioCtx.state === 'suspended') audioCtx.resume();
    // 小镇 BGM：Pizzicato jingle 循环（舒缓）
    townBgm = new Audio('assets/music-jingles/Audio/Pizzicato%20jingles/jingles_PIZZI00.ogg');
    townBgm.loop = true;
    townBgm.volume = 0.22;
    // 矿洞 BGM：8-Bit jingle 循环（紧张）
    dungeonBgm = new Audio('assets/music-jingles/Audio/8-Bit%20jingles/jingles_NES00.ogg');
    dungeonBgm.loop = true;
    dungeonBgm.volume = 0.22;
  } catch (e) {}
}

// 根据场景切换 BGM（只在场景变化时切换一次，避免每帧重复 play 导致音频重叠）
let currentBgm = null;
function switchBGM() {
  try {
    const want = scene === 'dungeon' ? 'dungeon' : 'town';
    if (want === currentBgm) return;   // 没变化，不操作
    currentBgm = want;
    if (want === 'dungeon') {
      if (townBgm) townBgm.pause();
      if (dungeonBgm && !musicMuted) dungeonBgm.play().catch(() => {});
    } else {
      if (dungeonBgm) dungeonBgm.pause();
      if (townBgm && !musicMuted) townBgm.play().catch(() => {});
    }
  } catch (e) {}
}

// 应用音乐静音状态
function applyMusicMute() {
  if (townBgm) townBgm.muted = musicMuted;
  if (dungeonBgm) dungeonBgm.muted = musicMuted;
  if (!musicMuted) {
    // 取消静音时，按当前场景播放
    currentBgm = null;
    switchBGM();
  }
}

// ============ 存档 ============
function saveGame() {
  const s = {
    gold: player.gold, atk: player.atk, maxHp: player.maxHp, energy: player.energy,
    potions: player.potions, seeds: player.seeds, food: player.food, cropType: player.cropType,
    day: gameDay, time: gameTime, farmTiles: farmTiles, lastDepth: player.lastDepth, sprinkler: player.sprinkler, copperHoe: player.copperHoe,
    kills: player.kills, cropsGrown: player.cropsGrown, quest: player.quest,
    collected: player.collected, achievements: player.achievements, chickens: player.chickens, meals: player.meals,
  };
  try { localStorage.setItem('townMine_save', JSON.stringify(s)); } catch (e) {}
}
function loadGame() {
  try {
    const s = JSON.parse(localStorage.getItem('townMine_save') || 'null');
    if (s) {
      player.gold = s.gold ?? 0; player.atk = s.atk ?? 14; player.maxHp = s.maxHp ?? 100;
      player.energy = s.energy ?? 100;
      player.potions = s.potions ?? 0; player.seeds = s.seeds ?? 3; player.food = s.food ?? 0;
      player.cropType = s.cropType ?? 0;
      gameDay = s.day ?? 1;
      gameTime = s.time ?? 360;
      if (s.farmTiles) farmTiles = s.farmTiles;
      player.lastDepth = s.lastDepth ?? 1;
      player.sprinkler = s.sprinkler ?? false;
      player.copperHoe = s.copperHoe ?? false;
      player.kills = s.kills ?? 0;
      player.cropsGrown = s.cropsGrown ?? 0;
      player.quest = s.quest ?? null;
      player.collected = s.collected ?? 0;
      player.achievements = s.achievements ?? [];
      player.chickens = s.chickens ?? 0;
      player.meals = s.meals ?? 0;
    }
  } catch (e) {}
}

// 重置为新游戏（清存档 + 重置所有状态）
function resetGame() {
  try { localStorage.removeItem('townMine_save'); } catch (e) {}
  player.gold = 0; player.atk = 14; player.maxHp = 100; player.hp = 100;
  player.energy = 100; player.potions = 0; player.seeds = 3; player.food = 0;
  player.cropType = 0; player.equips = { atk: 0, speed: 0, lifesteal: 0 };
  player.equipN = { sword: 0, boots: 0, charm: 0 };
  player.lastDepth = 1; player.sprinkler = false; player.copperHoe = false;
  gameDay = 1; gameTime = 360; depth = 1;
  farmTiles = [];
  lastSleptDay = 0;
}

// ============ 工具 ============
function dist(ax, ay, bx, by) { return Math.hypot(bx - ax, by - ay); }

function aabb(a, b) {
  return a.x < b.x + b.size && a.x + a.size > b.x &&
         a.y < b.y + b.size && a.y + a.size > b.y;
}

function solidAt(px, py) {
  const c = Math.floor(px / TILE), r = Math.floor(py / TILE);
  if (r < 0 || c < 0 || r >= ROWS || c >= COLS) return true;
  if (scene === 'town') return !townGrid[r][c].walk;
  return map[r][c] === 0;
}

function canStand(x, y, size) {
  return !solidAt(x, y) && !solidAt(x + size - 1, y) &&
         !solidAt(x, y + size - 1) && !solidAt(x + size - 1, y + size - 1);
}

function randomOpenSpot(minDist) {
  let x, y, c, r;
  do {
    c = 1 + Math.floor(Math.random() * (COLS - 2));
    r = 1 + Math.floor(Math.random() * (ROWS - 2));
    x = c * TILE + (TILE - 30) / 2;
    y = r * TILE + (TILE - 30) / 2;
  } while (!canStand(x, y, 30) || dist(x, y, player.x, player.y) < minDist);
  return { x, y };
}

function curSheet() { return scene === 'town' ? townSheet : dungeonSheet; }

// ============ 移动 ============
function movePlayer(dt) {
  let dx = 0, dy = 0;
  if (keys['arrowleft'] || keys['a']) dx -= 1;
  if (keys['arrowright'] || keys['d']) dx += 1;
  if (keys['arrowup'] || keys['w']) dy -= 1;
  if (keys['arrowdown'] || keys['s']) dy += 1;
  player.moving = !!(dx || dy);
  if (dx || dy) {
    const l = Math.hypot(dx, dy);
    player.fx = dx / l; player.fy = dy / l;
  }
  if (dx && dy) { dx *= 0.7071; dy *= 0.7071; }
  const sp = (player.speed + player.equips.speed) * (dt ? dt * 60 : 1);   // 帧率归一 + 装备移速
  const nx = player.x + dx * sp;
  const ny = player.y + dy * sp;
  // 玩家移动时不能和敌人重叠（矿洞里）
  const overlapsEnemy = (x, y) => {
    if (scene !== 'dungeon') return false;
    return enemies.some(e => e.hp > 0 &&
      x < e.x + e.size && x + player.size > e.x &&
      y < e.y + e.size && y + player.size > e.y);
  };
  if (canStand(nx, player.y, player.size) && !overlapsEnemy(nx, player.y)) player.x = nx;
  if (canStand(player.x, ny, player.size) && !overlapsEnemy(player.x, ny)) player.y = ny;
}

// ============ 小镇 ============
function genTown(respawn = false) {
  townGrid = [];
  townBuildings = [
    { type: 'smith', c: 3, r: 2, w: 2, h: 2 },    // 铁匠铺
    { type: 'shop',  c: 12, r: 2, w: 2, h: 2 },   // 商店
    { type: 'farm',  c: 4, r: 5, w: 4, h: 3 },    // 农田
    { type: 'house', c: 9, r: 5, w: 2, h: 2 },    // 住宅（紧邻农田右侧）
  ];
  entrance = { c: 9, r: 9 };

  // 农田状态（仅首次初始化，死亡后保留进度）
  const farm = townBuildings.find(b => b.type === 'farm');
  if (farm && farmTiles.length === 0) {
    for (let r = 0; r < farm.h; r++) {
      farmTiles[r] = [];
      for (let c = 0; c < farm.w; c++) farmTiles[r][c] = { state: 0, watered: false, cropType: 0, days: 0 };
    }
  }

  for (let r = 0; r < ROWS; r++) {
    townGrid[r] = [];
    for (let c = 0; c < COLS; c++) {
      townGrid[r][c] = { walk: true, gid: TOWN.GRASS };
    }
  }
  // 四周树
  for (let c = 0; c < COLS; c++) {
    townGrid[0][c] = { walk: false, gid: TOWN.TREE };
    townGrid[ROWS - 1][c] = { walk: false, gid: TOWN.TREE };
  }
  for (let r = 0; r < ROWS; r++) {
    townGrid[r][0] = { walk: false, gid: TOWN.TREE };
    townGrid[r][COLS - 1] = { walk: false, gid: TOWN.TREE };
  }
  // 建筑（不可走，代码绘制，底为草地）
  for (const b of townBuildings) {
    for (let r = b.r; r < b.r + b.h; r++)
      for (let c = b.c; c < b.c + b.w; c++)
        townGrid[r][c] = { walk: b.type === 'farm', gid: TOWN.GRASS };
  }
  // 地牢入口（门，可走）
  townGrid[entrance.r][entrance.c] = { walk: true, gid: TOWN.GRASS };

  // 池塘（钓鱼点，右下角水体，不可走）
  const pond = { c: 15, r: 6, w: 3, h: 2 };
  for (let r = pond.r; r < pond.r + pond.h; r++)
    for (let c = pond.c; c < pond.c + pond.w; c++)
      townGrid[r][c] = { walk: false, gid: 'pond' };

  // 野外采集物：随机撒在空地（避开建筑/农田/入口/池塘）
  if (!respawn || forageables.length === 0) {
    forageables = [];
    const taken = new Set();
    for (const b of townBuildings) {
      for (let r = b.r; r < b.r + b.h; r++)
        for (let c = b.c; c < b.c + b.w; c++) taken.add(c + ',' + r);
    }
    taken.add(entrance.c + ',' + entrance.r);
    for (let r = 6; r < 8; r++) for (let c = 15; c < 18; c++) taken.add(c + ',' + r);  // 池塘
    const types = [
      { type: 'berry', name: '野莓', color: '#ff4d6b', give: 'food' },    // 野莓：+食物
      { type: 'herb', name: '草药', color: '#7ec850', give: 'gold' },     // 草药：+金币
      { type: 'ore', name: '矿石', color: '#9aa0a8', give: 'gold' },      // 矿石：+金币（多）
    ];
    for (let i = 0; i < 5; i++) {
      let c, r, tries = 0;
      do {
        c = 1 + Math.floor(Math.random() * (COLS - 2));
        r = 1 + Math.floor(Math.random() * (ROWS - 2));
        tries++;
      } while (taken.has(c + ',' + r) && tries < 60);
      if (taken.has(c + ',' + r)) continue;
      taken.add(c + ',' + r);
      const t = types[Math.floor(Math.random() * types.length)];
      forageables.push({ c, r, ...t });
    }
  }

  if (respawn) {
    player.x = entrance.c * TILE + (TILE - player.size) / 2;
    player.y = (entrance.r + 1) * TILE + (TILE - player.size) / 2;
  } else if (scene === 'town') {
    player.x = 3 * TILE + (TILE - player.size) / 2;   // 左下空地，避开所有建筑和农田
    player.y = 8 * TILE + (TILE - player.size) / 2;
  }
  player.hp = player.maxHp;
  player.attackT = 0; player.attackCd = 0; player.invuln = 0;
}

function updateTown(dt) {
  movePlayer(dt);
  gameTime += dt * 4;                    // 1 现实秒 = 4 游戏分钟（白天约3现实分钟，兼顾经营+下矿）
  if (gameTime >= 24 * 60) sleep();     // 深夜强制睡觉

  // 按住 E 批量操作（只作用于农田，需按住超过 250ms 才进入，避免与短按冲突）
  if (eHoldCd > 0) eHoldCd--;
  if (keys['e'] && eHoldCd <= 0 && performance.now() - eDownTime > 250) {
    eHandled = true;
    interactTown('farm');
    eHoldCd = 12;
  }

  const ec = entrance.c * TILE, er = entrance.r * TILE;
  if (aabb(player, { x: ec + (TILE - 40) / 2, y: er + (TILE - 40) / 2, size: 40 })) {
    scene = 'dungeon';
    depth = Math.max(1, player.lastDepth);   // 从上次深度继续（电梯保存点）
    genFloor();
  }
}

function interactTown(mode = 'all') {
  const pc = { x: player.x + player.size / 2, y: player.y + player.size / 2 };
  // 农田：站在格子上按 E 推进 锄地 → 播种 → 浇水 → 收获
  const farm = townBuildings.find(b => b.type === 'farm');
  if (farm && mode !== 'building') {
    const cc = Math.floor(pc.x / TILE), rr = Math.floor(pc.y / TILE);
    if (cc >= farm.c && cc < farm.c + farm.w && rr >= farm.r && rr < farm.r + farm.h) {
      const t = farmTiles[rr - farm.r][cc - farm.c];
      if (t.state === 0) { t.state = 1; const hoeCost = player.copperHoe ? 1 : 2; player.energy = Math.max(0, player.energy - hoeCost); saveGame(); playSound('click'); toast(`已锄地（-${hoeCost}体力），再按 E 播种`); }
      else if (t.state === 1 && player.seeds > 0) {
        // 按住数字键（1-6）可选该格特定作物，否则用全局 cropType（支持批量混种）
        let cropIdx = player.cropType;
        for (let i = 1; i <= 6; i++) {
          if (keys[String(i)]) { cropIdx = i - 1; break; }
        }
        const crop = CROPS[cropIdx];
        if (!crop.seasons.includes(currentSeason())) {
          playSound('error');
          toast(`当前是${SEASONS[currentSeason()]}季，不能种 ${crop.name}`);
          return;
        }
        player.seeds--; t.state = 2; t.cropType = cropIdx; t.days = 0; t.watered = false;
        player.energy = Math.max(0, player.energy - 3); saveGame(); playSound('click');
        toast(`已播种 ${crop.name}，记得每天浇水才会生长`);
      }
      else if (t.state === 1) { playSound('error'); toast('没有种子了（去商店买）'); }
      else if (t.state === 2 && !t.watered) { t.watered = true; player.energy = Math.max(0, player.energy - 2); saveGame(); playSound('click'); toast('已浇水（-2体力）'); }
      else if (t.state === 2) { playSound('error'); toast(`已浇过水，明天继续浇水，还需 ${CROPS[t.cropType].days - t.days} 天成熟`); }
      else if (t.state === 3) {
        const crop = CROPS[t.cropType];
        t.state = 0; t.watered = false;
        player.gold += crop.price; player.food++; player.seeds += 2;
        saveGame(); playSound('pickup');
        toast(`收获 ${crop.name} +${crop.price}金币 +2种子 +食物`);
      }
      return;
    }
  }
  if (mode === 'farm') { return; }   // 批量模式：只处理农田，不碰建筑
  for (const b of townBuildings) {
    const bx = b.c * TILE, by = b.r * TILE, bw = b.w * TILE, bh = b.h * TILE;
    if (pc.x >= bx - 24 && pc.x <= bx + bw + 24 && pc.y >= by - 24 && pc.y <= by + bh + 24) {
      if (b.type === 'smith') {
        openMenu = 'smith';   // 打开铁匠铺菜单
      } else if (b.type === 'shop') {
        openMenu = 'shop';    // 打开商店菜单
      } else if (b.type === 'house') {
        openMenu = 'house';   // 打开住宅菜单（睡觉/烹饪）
      }
      return;
    }
  }
  // 空地按 E 也给反馈
  playSound('error');
  toast('附近无可交互物');
}

// 商店旁按 B 买洒水器
function buySprinkler() {
  const shop = townBuildings.find(b => b.type === 'shop');
  if (!shop) return;
  const pc = { x: player.x + player.size / 2, y: player.y + player.size / 2 };
  const bx = shop.c * TILE, by = shop.r * TILE, bw = shop.w * TILE, bh = shop.h * TILE;
  if (pc.x >= bx - 24 && pc.x <= bx + bw + 24 && pc.y >= by - 24 && pc.y <= by + bh + 24) {
    if (player.sprinkler) { playSound('error'); toast('已有洒水器'); return; }
    if (player.gold >= 100) {
      player.gold -= 100; player.sprinkler = true; saveGame(); playSound('levelup');
      toast('购买洒水器（100金），睡觉时农田自动浇水');
    } else { playSound('error'); toast(`金币不足（需 100，当前 ${player.gold}）`); }
  } else { playSound('error'); toast('请站在商店旁按 B 买洒水器'); }
}

// 商店旁按 H 买铜锄头（锄地体力减半）
function buyCopperHoe() {
  const shop = townBuildings.find(b => b.type === 'shop');
  if (!shop) return;
  const pc = { x: player.x + player.size / 2, y: player.y + player.size / 2 };
  const bx = shop.c * TILE, by = shop.r * TILE, bw = shop.w * TILE, bh = shop.h * TILE;
  if (pc.x >= bx - 24 && pc.x <= bx + bw + 24 && pc.y >= by - 24 && pc.y <= by + bh + 24) {
    if (player.copperHoe) { playSound('error'); toast('已有铜锄头'); return; }
    if (player.gold >= 80) {
      player.gold -= 80; player.copperHoe = true; saveGame(); playSound('levelup');
      toast('购买铜锄头（80金），锄地体力消耗减半');
    } else { playSound('error'); toast(`金币不足（需 80，当前 ${player.gold}）`); }
  } else { playSound('error'); toast('请站在商店旁按 H 买铜锄头'); }
}

// 出货箱：按 G 一键收获所有成熟作物
function harvestAll() {
  const farm = townBuildings.find(b => b.type === 'farm');
  if (!farm) return;
  let count = 0, gold = 0;
  for (const row of farmTiles) for (const t of row) {
    if (t.state === 3) {
      const crop = CROPS[t.cropType];
      gold += crop.price; player.food++; player.seeds += 2;
      t.state = 0; t.watered = false;
      count++;
    }
  }
  if (count === 0) { playSound('error'); toast('没有成熟作物可收获'); return; }
  player.gold += gold;
  saveGame();
  playSound('coin');
  floatText(player.x + player.size / 2, player.y - 10, `+${gold}金币`, '#ffd75e');
  toast(`出货箱收获 ${count} 株作物 +${gold}金币 +${count}食物 +${count * 2}种子`);
}

function sleep() {
  const prevSeason = currentSeason();
  gameDay++;
  gameTime = 360;                        // 次日 6:00
  player.energy = player.maxEnergy;
  player.hp = player.maxHp;
  // 鸡产蛋：每只鸡每天产 1 蛋（蛋=食物）
  if (player.chickens > 0) {
    player.food += player.chickens;
    toast(`🐔 鸡舍产出 ${player.chickens} 个鸡蛋`);
  }
  // 洒水器：睡觉时自动浇所有苗
  if (player.sprinkler) {
    for (const row of farmTiles) for (const t of row) {
      if (t.state === 2) t.watered = true;
    }
  }
  // 浇过水的苗 → 生长一天
  for (const row of farmTiles) for (const t of row) {
    if (t.state === 2 && t.watered) {
      t.days++;
      t.watered = false;
      if (t.days >= CROPS[t.cropType].days) t.state = 3;
    }
  }
  // 跨季 → 非本季作物枯萎
  const newSeason = currentSeason();
  if (newSeason !== prevSeason) {
    for (const row of farmTiles) for (const t of row) {
      if (t.state >= 1 && !CROPS[t.cropType].seasons.includes(newSeason)) {
        t.state = 0; t.watered = false;
      }
    }
    return { changed: true, season: newSeason };
  }
  return { changed: false };
}

function returnToTown() {
  scene = 'town';
  player.x = entrance.c * TILE + (TILE - player.size) / 2;
  player.y = (entrance.r + 1) * TILE + (TILE - player.size) / 2;
  player.equips = { atk: 0, speed: 0, lifesteal: 0 };   // 撤退丢装备（避免规避死亡惩罚）
  player.equipN = { sword: 0, boots: 0, charm: 0 };
  player.lastDepth = Math.max(1, depth);   // 保存电梯深度
  saveGame();
  toast(`已返回小镇（装备已卸下，下次从第 ${player.lastDepth} 层继续）`);
}

function timeStr() {
  const h = Math.floor(gameTime / 60) % 24;
  const m = Math.floor(gameTime % 60);
  return `${h}:${String(m).padStart(2, '0')}`;
}

function renderTown() {
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);
  const farm = townBuildings.find(b => b.type === 'farm');

  // 1. 草地按季节直接变色（春绿/夏深绿/秋枯黄/冬雪白），树边框用 tileset
  const GRASS_COLORS = ['#84c669', '#4e8a36', '#c9a24a', '#e6ebf2'];   // 春夏秋冬
  const grassColor = GRASS_COLORS[currentSeason()];
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++) {
      if (townGrid[r][c].gid === TOWN.GRASS) {
        ctx.fillStyle = grassColor;
        ctx.fillRect(c * TILE, r * TILE, TILE, TILE);
        // 轻微噪点纹理
        ctx.fillStyle = 'rgba(0,0,0,0.05)';
        ctx.fillRect(c * TILE + 8, r * TILE + 12, 3, 3);
        ctx.fillRect(c * TILE + 30, r * TILE + 28, 3, 3);
      } else if (townGrid[r][c].gid === 'pond') {
        // 池塘水体
        ctx.fillStyle = '#4a8fc8';
        ctx.fillRect(c * TILE, r * TILE, TILE, TILE);
        ctx.fillStyle = 'rgba(255,255,255,0.25)';
        ctx.fillRect(c * TILE + 6, r * TILE + 8, 6, 3);
        ctx.fillRect(c * TILE + 24, r * TILE + 20, 8, 3);
        ctx.fillRect(c * TILE + 14, r * TILE + 34, 6, 3);
      } else {
        drawTile(townGrid[r][c].gid, c * TILE, r * TILE);
        // 冬天：树/边框叠雪
        if (currentSeason() === 3) {
          ctx.fillStyle = 'rgba(235, 240, 248, 0.72)';
          ctx.fillRect(c * TILE, r * TILE, TILE, TILE);
        }
      }
    }

  // 2. 建筑（整体绘制成一栋完整房子，不再平铺重复 tile）
  const BUILDING_STYLE = {
    smith: { roof: '#4a5a72', roofDark: '#39485c', wall: '#8a8f98', wallDark: '#737882' },   // 铁匠铺：灰蓝石房
    shop:  { roof: '#b8860b', roofDark: '#93690a', wall: '#d8c8a0', wallDark: '#b8a880' },   // 商店：金黄木屋
    house: { roof: '#a0522d', roofDark: '#7a3a1e', wall: '#e8dcc8', wallDark: '#c8bca8' },   // 住宅：砖红白墙
  };
  for (const b of townBuildings) {
    if (b.type === 'farm') continue;
    const st = BUILDING_STYLE[b.type] || BUILDING_STYLE.house;
    const x = b.c * TILE, y = b.r * TILE, bw = b.w * TILE, bh = b.h * TILE;
    const rh = bh * 0.4;   // 屋顶高度

    // 屋顶（梯形，上窄下宽，有立体感）
    ctx.fillStyle = st.roof;
    ctx.beginPath();
    ctx.moveTo(x + 8, y);
    ctx.lineTo(x + bw - 8, y);
    ctx.lineTo(x + bw, y + rh);
    ctx.lineTo(x, y + rh);
    ctx.closePath();
    ctx.fill();
    // 瓦片纹理（横向波浪线 + 纵向错缝）
    ctx.strokeStyle = st.roofDark;
    ctx.lineWidth = 1.5;
    for (let ry = y + 8; ry < y + rh; ry += 9) {
      ctx.beginPath(); ctx.moveTo(x + 4, ry); ctx.lineTo(x + bw - 4, ry); ctx.stroke();
    }
    for (let cx = x + 12; cx < x + bw; cx += 16) {
      ctx.beginPath(); ctx.moveTo(cx, y + 4); ctx.lineTo(cx, y + rh); ctx.stroke();
    }
    // 屋檐（屋顶下沿深色条）
    ctx.fillStyle = st.roofDark;
    ctx.fillRect(x, y + rh - 3, bw, 5);

    // 墙体（整面，纯色 + 砖缝纹理）
    ctx.fillStyle = st.wall;
    ctx.fillRect(x, y + rh, bw, bh - rh);
    ctx.strokeStyle = st.wallDark;
    ctx.lineWidth = 1.5;
    for (let wy = y + rh + 10; wy < y + bh; wy += 13) {
      ctx.beginPath(); ctx.moveTo(x, wy); ctx.lineTo(x + bw, wy); ctx.stroke();
    }
    // 墙脚线
    ctx.fillStyle = st.wallDark;
    ctx.fillRect(x, y + bh - 5, bw, 5);

    // 窗户（两侧，带十字窗框）
    for (const wx of [x + 8, x + bw - 26]) {
      ctx.fillStyle = '#7ec8e8';
      ctx.fillRect(wx, y + rh + 12, 18, 16);
      ctx.strokeStyle = '#4a3020';
      ctx.lineWidth = 2;
      ctx.strokeRect(wx, y + rh + 12, 18, 16);
      ctx.beginPath();
      ctx.moveTo(wx + 9, y + rh + 12); ctx.lineTo(wx + 9, y + rh + 28);
      ctx.moveTo(wx, y + rh + 20); ctx.lineTo(wx + 18, y + rh + 20);
      ctx.stroke();
    }

    // 门（中央，带门框和把手）
    const doorX = x + bw / 2 - 11, doorY = y + rh + 16, doorW = 22, doorH = bh - rh - 22;
    ctx.fillStyle = '#4a3020';
    ctx.fillRect(doorX - 2, doorY - 2, doorW + 4, doorH + 4);   // 门框
    ctx.fillStyle = '#7a5230';
    ctx.fillRect(doorX, doorY, doorW, doorH);                    // 门板
    ctx.fillStyle = '#ffd75e';
    ctx.beginPath(); ctx.arc(doorX + doorW - 5, doorY + doorH / 2, 2.5, 0, Math.PI * 2); ctx.fill();  // 门把手

    // 铁匠铺专属：熔炉 + 烟囱
    if (b.type === 'smith') {
      ctx.fillStyle = '#3a2a1a';
      ctx.fillRect(x + 10, y + bh - 26, 20, 18);
      ctx.fillStyle = '#ff8c00';
      ctx.fillRect(x + 14, y + bh - 20, 12, 7);
      ctx.fillStyle = '#555';
      ctx.fillRect(x + bw - 18, y - 12, 12, 16);
      ctx.fillStyle = 'rgba(210,210,210,0.75)';
      ctx.beginPath(); ctx.arc(x + bw - 12, y - 18, 6, 0, Math.PI * 2); ctx.fill();
    }
    // 商店专属：招牌
    if (b.type === 'shop') {
      ctx.fillStyle = '#ffd75e';
      ctx.fillRect(x + bw / 2 - 16, y + rh + 2, 32, 12);
      ctx.strokeStyle = '#7a5230';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + bw / 2 - 16, y + rh + 2, 32, 12);
      ctx.fillStyle = '#7a5230';
      ctx.font = 'bold 9px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('商店', x + bw / 2, y + rh + 11);
      ctx.textAlign = 'left';
    }
    ctx.textAlign = 'left';
  }

  // 3. 农田（代码绘制：深棕土 + 四态 荒/锄好/苗/熟）
  if (farm) {
    for (let r = 0; r < farm.h; r++) {
      for (let c = 0; c < farm.w; c++) {
        const t = farmTiles[r][c];
        const x = (farm.c + c) * TILE, y = (farm.r + r) * TILE;
        const crop = CROPS[t.cropType];
        // 土壤底：荒=浅棕+杂草，锄好=深棕，湿润=更深
        ctx.fillStyle = t.state === 0 ? '#8a6a48' : (t.watered ? '#3d2a1a' : '#4a3220');
        ctx.fillRect(x, y, TILE, TILE);
        // 田埂边框（深色描边，明显）
        ctx.strokeStyle = 'rgba(0,0,0,0.55)';
        ctx.lineWidth = 3;
        ctx.strokeRect(x + 1.5, y + 1.5, TILE - 3, TILE - 3);
        // 土壤颗粒纹理（更大更明显）
        ctx.fillStyle = 'rgba(0,0,0,0.18)';
        for (let g = 0; g < 6; g++) {
          const gx = x + 5 + ((g * 17) % (TILE - 14));
          const gy = y + 5 + ((g * 11) % (TILE - 14));
          ctx.fillRect(gx, gy, 3, 3);
        }
        // 垄线（所有状态都有，荒地更浅）
        const lineAlpha = t.state >= 1 ? 0.45 : 0.2;
        ctx.strokeStyle = `rgba(0,0,0,${lineAlpha})`;
        ctx.lineWidth = 2;
        for (let i = 1; i < 4; i++) {
          ctx.beginPath(); ctx.moveTo(x, y + i * TILE / 4); ctx.lineTo(x + TILE, y + i * TILE / 4); ctx.stroke();
        }
        // 作物（偏移到格子上半部，避免被玩家遮挡）
        const cy = y + TILE * 0.35;
        if (t.state === 2) {
          // 幼苗：按生长进度渐进变大，冬季作物苗带浅蓝
          const progress = Math.min(1, t.days / crop.days);
          const h = 6 + Math.round(progress * 10);   // 6~16，越长越高
          const w = 3 + Math.round(progress * 3);    // 3~6，越长越宽
          const isWinter = crop.id === 'winterwheat' || crop.id === 'snowberry';
          ctx.fillStyle = isWinter ? '#a8c8e8' : '#4caf50';
          ctx.fillRect(x + TILE / 2 - w - 1, cy + 4, w, h);   // 左叶
          ctx.fillRect(x + TILE / 2 + 1, cy + 4, w, h);       // 右叶
          ctx.fillRect(x + TILE / 2 - 1, cy - 2, 2, h + 4);   // 茎
        } else if (t.state === 3) {
          // 成熟：大果实 + 茎叶 + 高光
          const fy = y + TILE * 0.4;
          ctx.fillStyle = '#4caf50';
          ctx.fillRect(x + TILE / 2 - 1, fy - 8, 2, 6);       // 茎
          ctx.fillStyle = crop.color;
          ctx.beginPath();
          ctx.arc(x + TILE / 2, fy, 14, 0, Math.PI * 2);      // 大果实
          ctx.fill();
          ctx.strokeStyle = 'rgba(0,0,0,0.35)';
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.fillStyle = 'rgba(255,255,255,0.5)';
          ctx.beginPath();
          ctx.arc(x + TILE / 2 - 4, fy - 4, 3.5, 0, Math.PI * 2);   // 高光
          ctx.fill();
        }
      }
    }
  }

  // 4. 地牢入口（代码绘制：深色门洞 + 箭头）
  const ex = entrance.c * TILE, ey = entrance.r * TILE;
  ctx.fillStyle = '#1a1a20';
  ctx.fillRect(ex, ey, TILE, TILE);
  ctx.fillStyle = '#2a2a35';
  ctx.fillRect(ex + 6, ey + 4, TILE - 12, TILE - 8);
  ctx.fillStyle = '#ffd75e';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('▼', ex + TILE / 2, ey + TILE / 2 + 8);

  // 5. 建筑名称标注（所有建筑标签统一放建筑上方，不叠在建筑上）
  for (const b of townBuildings) {
    const label = b.type === 'smith' ? '铁匠铺' : b.type === 'shop' ? '商店' : b.type === 'house' ? '住宅' : '农田';
    const cx = (b.c + b.w / 2) * TILE;
    const cy = b.r * TILE - 8;   // 建筑顶部上方
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(0,0,0,0.65)';
    const tw = ctx.measureText(label).width;
    ctx.fillRect(cx - tw / 2 - 6, cy - 10, tw + 12, 20);
    ctx.fillStyle = '#fff';
    ctx.fillText(label, cx, cy);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
  }
  // 矿洞入口标注
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd75e';
  ctx.fillText('矿洞入口', ex + TILE / 2, ey - 8);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  // 小镇 NPC（静态装饰人物）
  for (const npc of NPCS) {
    drawCharTile(npc.gid, npc.c * TILE, npc.r * TILE, TILE);
  }

  // 野外采集物
  for (const f of forageables) {
    const fx = f.c * TILE, fy = f.r * TILE;
    ctx.fillStyle = f.color;
    ctx.beginPath(); ctx.arc(fx + TILE / 2, fy + TILE / 2, 9, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath(); ctx.arc(fx + TILE / 2 - 3, fy + TILE / 2 - 3, 2.5, 0, Math.PI * 2); ctx.fill();
  }

  drawPlayerSprite();
  drawParticles();
  applyDayNightTint();
  drawHUD();
  drawQuestBar();
  if (!introShown) drawIntro();
  if (deathOverlay > 0) drawDeath();
}

// 季节色调遮罩（秋金黄/冬雪白/夏深绿，大幅加强到肉眼可辨）
// 昼夜色调遮罩（游戏世界之上、HUD 之下）
function applyDayNightTint() {
  const h = gameTime / 60;
  let fill = null;
  if (h >= 20 || h < 5) {
    // 夜晚：深蓝，越深夜越暗（明显可见）
    const a = h >= 20 ? Math.min(0.65, 0.25 + (h - 20) / 4 * 0.4) : Math.min(0.65, 0.25 + (5 - h) / 5 * 0.4);
    fill = `rgba(10, 18, 55, ${a})`;
  } else if (h >= 18) {
    // 黄昏：暖橙，明显（18点起 0.22）
    fill = `rgba(255, 140, 30, ${0.22 + (h - 18) / 2 * 0.18})`;
  }
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, W, H);
  }
}

// ============ 地牢 ============
function genFloor() {
  map = [];
  for (let r = 0; r < ROWS; r++) { map[r] = new Array(COLS).fill(0); }

  const rooms = [];
  const MAX_ROOMS = 7;
  for (let i = 0; i < MAX_ROOMS * 30 && rooms.length < MAX_ROOMS; i++) {
    const w = 4 + Math.floor(Math.random() * 5);
    const h = 3 + Math.floor(Math.random() * 4);
    const x = 1 + Math.floor(Math.random() * (COLS - w - 2));
    const y = 1 + Math.floor(Math.random() * (ROWS - h - 2));
    const room = { x, y, w, h };
    let overlap = false;
    for (const r0 of rooms) {
      if (x < r0.x + r0.w + 1 && x + w + 1 > r0.x &&
          y < r0.y + r0.h + 1 && y + h + 1 > r0.y) { overlap = true; break; }
    }
    if (!overlap) {
      rooms.push(room);
      for (let rr = y; rr < y + h; rr++)
        for (let cc = x; cc < x + w; cc++) map[rr][cc] = 1;
    }
  }

  for (let i = 1; i < rooms.length; i++) {
    const a = center(rooms[i - 1]);
    const b = center(rooms[i]);
    if (Math.random() < 0.5) {
      carveH(a.c, b.c, a.r); carveV(a.r, b.r, b.c);
    } else {
      carveV(a.r, b.r, a.c); carveH(a.c, b.c, b.r);
    }
  }

  function center(rm) { return { c: rm.x + (rm.w >> 1), r: rm.y + (rm.h >> 1) }; }
  function carveH(c1, c2, r) { for (let c = Math.min(c1, c2); c <= Math.max(c1, c2); c++) map[r][c] = 1; }
  function carveV(r1, r2, c) { for (let r = Math.min(r1, r2); r <= Math.max(r1, r2); r++) map[r][c] = 1; }

  if (rooms.length === 0) {
    rooms.push({ x: 5, y: 5, w: 6, h: 4 });
    for (let r = 5; r < 9; r++) for (let c = 5; c < 11; c++) map[r][c] = 1;
  }

  const start = center(rooms[0]);
  player.x = start.c * TILE + (TILE - player.size) / 2;
  player.y = start.r * TILE + (TILE - player.size) / 2;
  player.hp = player.maxHp;
  player.fx = 0; player.fy = 1;
  player.attackT = 0; player.attackCd = 0; player.invuln = 0;

  enemies = [];
  chests = [];
  potions = [];
  drops = [];
  const occupied = new Set();   // 已占用的格子（避免实体重叠）

  // 生成一个不重叠的空格
  function findFreeSpot(rm) {
    for (let tries = 0; tries < 30; tries++) {
      const c = rm.x + 1 + Math.floor(Math.random() * (rm.w - 2));
      const r = rm.y + 1 + Math.floor(Math.random() * (rm.h - 2));
      const key = c + ',' + r;
      if (!occupied.has(key)) { occupied.add(key); return { c, r }; }
    }
    return null;
  }

  // 敌人：放在非起始房间，且互相不重叠
  const n = Math.min(2 + depth, 14);
  const pool = ENEMY_TYPES.filter(t => t.minDepth <= depth);
  for (let i = 0; i < n; i++) {
    const rm = rooms[1 + Math.floor(Math.random() * (rooms.length - 1))] || rooms[0];
    const spot = findFreeSpot(rm);
    if (!spot) continue;
    const t = pool[Math.floor(Math.random() * pool.length)];
    const hpScale = 1 + depth * 0.2 + depth * depth * 0.04;   // 非线性血量（跟上金币平方收益）
    const atkScale = 1 + depth * 0.22;  // 攻击成长更慢（避免玩家被秒）
    enemies.push({
      x: spot.c * TILE + (TILE - 30) / 2, y: spot.r * TILE + (TILE - 30) / 2, size: 30,
      gid: t.gid,
      speed: t.speed * (0.8 + Math.random() * 0.4),
      hp: Math.round(t.hp * hpScale * (0.8 + Math.random() * 0.4)), maxHp: 0,
      atk: Math.round(t.atk * atkScale), hitCd: 0, hurtT: 0,
    });
    enemies[enemies.length - 1].maxHp = enemies[enemies.length - 1].hp;
  }

  // Boss：每 10 层一个（大血量、大攻击、体型大、必掉装备）
  if (depth % 10 === 0) {
    const rm = rooms[rooms.length - 1];
    const spot = findFreeSpot(rm);
    if (spot) {
      enemies.push({
        x: spot.c * TILE + (TILE - 48) / 2, y: spot.r * TILE + (TILE - 48) / 2, size: 48,
        gid: 110, boss: true,   // 木乃伊作为 Boss
        speed: 0.6,
        hp: Math.round((30 + depth * 10) * (1 + depth * 0.3)), maxHp: 0,
        atk: Math.round((15 + depth * 3) * (1 + depth * 0.15)), hitCd: 0, hurtT: 0,
      });
      enemies[enemies.length - 1].maxHp = enemies[enemies.length - 1].hp;
      toast(`⚠️ 第 ${depth} 层 Boss 出现了！`);
    }
  }

  // 箱子/药水：分散到各房间，不重叠
  for (let i = 1; i < rooms.length; i++) {
    const rm = rooms[i];
    const spot = findFreeSpot(rm);
    if (!spot) continue;
    const px = spot.c * TILE + (TILE - 30) / 2, py = spot.r * TILE + (TILE - 30) / 2;
    const roll = Math.random();
    if (roll < 0.4) chests.push({ x: px, y: py, size: 30 });
    else if (roll < 0.7) potions.push({ x: px, y: py, size: 30 });
  }

  // 楼梯：最后一个房间的空格
  const lastRoom = rooms[rooms.length - 1];
  const stairSpot = findFreeSpot(lastRoom) || { c: lastRoom.x + (lastRoom.w >> 1), r: lastRoom.y + (lastRoom.h >> 1) };
  stairs = { x: stairSpot.c * TILE + (TILE - 30) / 2, y: stairSpot.r * TILE + (TILE - 30) / 2, size: 30 };
}

function updateDungeon(dt) {
  movePlayer(dt);
  gameTime += dt * 4;                    // 矿洞也走时间（同样加速）
  if (gameTime >= 24 * 60) {             // 矿洞内越过午夜 → 强制入睡
    const r = sleep();
    returnToTown();
    toast(`太晚了，被送回家 · 睡到第 ${gameDay} 天`);
    return;
  }

  if (player.attackCd > 0) player.attackCd--;
  if (player.attackT > 0) player.attackT--;
  if (keys[' '] && player.attackCd <= 0 && player.energy > 0) {
    player.attackCd = 20;
    player.attackT = 10;
    player.energy = Math.max(0, player.energy - 1);
    const cx = player.x + player.size / 2;
    const cy = player.y + player.size / 2;
    const ax = cx + player.fx * (player.size / 2 + 24);
    const ay = cy + player.fy * (player.size / 2 + 24);
    const hit = { x: ax - 26, y: ay - 26, size: 52 };
    let hitAny = false;
    for (const e of enemies) {
      if (e.hp > 0 && aabb(hit, e)) {
        e.hp -= player.atk + player.equips.atk;
        e.hurtT = 12;
        hitAny = true;
        floatText(e.x + e.size / 2, e.y, '-' + (player.atk + player.equips.atk), '#ff6b6b');
        const kx = e.x + e.size / 2 - cx, ky = e.y + e.size / 2 - cy;
        const kl = Math.hypot(kx, ky) || 1;
        const bx = kx / kl * 24, by = ky / kl * 24;
        if (canStand(e.x + bx, e.y, e.size)) e.x += bx;
        if (canStand(e.x, e.y + by, e.size)) e.y += by;
      }
    }
    if (hitAny) { playSound('attack'); hitStop = 6; }   // 命中顿帧（约100ms）
  }

  for (const e of enemies) {
    if (e.hp <= 0) continue;
    if (e.hurtT > 0) e.hurtT--;
    if (e.hitCd > 0) e.hitCd--;
    const ecx = e.x + e.size / 2, ecy = e.y + e.size / 2;
    const pcx = player.x + player.size / 2, pcy = player.y + player.size / 2;
    const d = Math.hypot(pcx - ecx, pcy - ecy) || 1;
    if (e.hurtT <= 0 && d > 40) {
      // 距离 > 40px 才追，靠近了停下（不用贴脸重叠）
      const ex = (pcx - ecx) / d * e.speed;
      const ey = (pcy - ecy) / d * e.speed;
      // 移动后不能和其他敌人重叠（避免多怪堆叠）
      const overlapsOther = (x, y) => {
        return enemies.some(o => o !== e && o.hp > 0 &&
          x < o.x + o.size && x + e.size > o.x &&
          y < o.y + o.size && y + e.size > o.y);
      };
      // 分轴移动：某轴被墙挡时，另一轴继续滑移（顺墙绕过）
      let moved = false;
      if (canStand(e.x + ex, e.y, e.size) && !overlapsOther(e.x + ex, e.y)) { e.x += ex; moved = true; }
      else if (canStand(e.x, e.y + ey, e.size) && !overlapsOther(e.x, e.y + ey)) { e.y += ey; moved = true; }
      // 贴墙卡死：连续多帧动不了就随机转向绕行
      if (!moved) {
        e.stuckFrames = (e.stuckFrames || 0) + 1;
        if (e.stuckFrames > 15) {
          const dirs = [[e.speed, 0], [-e.speed, 0], [0, e.speed], [0, -e.speed]];
          const [dx, dy] = dirs[Math.floor(Math.random() * 4)];
          if (canStand(e.x + dx, e.y + dy, e.size) && !overlapsOther(e.x + dx, e.y + dy)) {
            e.x += dx; e.y += dy;
          }
          e.stuckFrames = 0;
        }
      } else {
        e.stuckFrames = 0;
      }
    }
    // 攻击判定：距离 <= 42px 就攻击（不用贴脸重叠）
    if (d <= 42 && e.hitCd <= 0 && player.invuln <= 0) {
      player.hp -= e.atk;
      player.invuln = 30;
      e.hitCd = 40;
      playSound('hurt');
      floatText(player.x + player.size / 2, player.y, '-' + e.atk, '#ff4444');
    }
  }
  if (player.invuln > 0) player.invuln--;

  enemies = enemies.filter(e => {
    if (e.hp <= 0) {
      const g = e.boss ? (50 + depth * 20) : (5 + depth * 6);   // Boss 掉更多金币
      player.gold += g;
      player.kills++;
      checkAchievements();
      floatText(e.x + e.size / 2, e.y, '+' + g + '金币', '#ffd75e');
      playSound('coin');
      // 吸血符生效
      if (player.equips.lifesteal > 0) {
        player.hp = Math.min(player.maxHp, player.hp + player.equips.lifesteal);
      }
      // Boss 必掉装备，普通怪 25% 概率
      if (e.boss || Math.random() < 0.25) {
        const eq = EQUIP_TYPES[Math.floor(Math.random() * EQUIP_TYPES.length)];
        drops.push({ x: e.x, y: e.y, size: 30, ...eq });
        floatText(e.x, e.y + 14, eq.name, eq.color);
      }
      if (e.boss) toast('💀 Boss 被击败了！');
      saveGame();
      return false;
    }
    return true;
  });

  // 装备拾取（递减收益 + 每类上限 3 级 + 互斥槽位：最多同时持有 2 类）
  drops = drops.filter(d => {
    if (aabb(d, player)) {
      const n = player.equipN[d.type];
      if (n >= 3) {
        const g = 20;
        player.gold += g;
        saveGame();
        playSound('coin');
        floatText(d.x + d.size / 2, d.y, '+' + g + '金币', '#ffd75e');
        toast(`${d.name} 已满级，转为 ${g} 金币`);
        return false;
      }
      // 互斥：若已持有 2 类且新类型不在其中，卸下收益最低的那类
      if (n === 0) {
        const active = ['sword', 'boots', 'charm'].filter(t => player.equipN[t] > 0);
        if (active.length >= 2) {
          let weakest = active[0];
          for (const t of active) if (player.equipN[t] < player.equipN[weakest]) weakest = t;
          const wEquip = EQUIP_TYPES.find(e => e.type === weakest);
          let wTotal = 0;
          for (let i = 0; i < player.equipN[weakest]; i++) wTotal += wEquip.gains[i];
          if (weakest === 'sword') player.equips.atk -= wTotal;
          else if (weakest === 'boots') player.equips.speed -= wTotal;
          else player.equips.lifesteal -= wTotal;
          player.equipN[weakest] = 0;
          toast(`卸下 ${wEquip.name}，为 ${d.name} 腾出槽位`);
        }
      }
      const gain = d.gains[n];
      if (d.type === 'sword') player.equips.atk += gain;
      else if (d.type === 'boots') player.equips.speed += gain;
      else player.equips.lifesteal += gain;
      player.equipN[d.type] = n + 1;
      playSound('pickup');
      const attr = d.type === 'sword' ? '攻击' : d.type === 'boots' ? '移速' : '吸血';
      toast(`拾取 ${d.name} Lv${n + 1}（${attr}+${gain}）`);
      return false;
    }
    return true;
  });

  chests = chests.filter(c => {
    if (aabb(c, player)) { const g = 12 + depth * 12; player.gold += g; floatText(c.x + c.size / 2, c.y, '+' + g + '金币', '#ffd75e'); playSound('coin'); saveGame(); return false; }
    return true;
  });

  potions = potions.filter(p => {
    if (aabb(p, player)) { player.hp = Math.min(player.maxHp, player.hp + Math.round(player.maxHp * 0.5)); playSound('pickup'); floatText(p.x + p.size / 2, p.y, '+药水', '#7fe3a0'); return false; }
    return true;
  });

  if (aabb(stairs, player)) { depth++; playSound('door'); genFloor(); }

  // 死亡 → 回小镇（扣 20% 金币，丢当层进度）
  if (player.hp <= 0) {
    const lost = Math.floor(player.gold * 0.2);
    player.gold -= lost;
    player.equips = { atk: 0, speed: 0, lifesteal: 0 };   // 死亡丢装备
    player.equipN = { sword: 0, boots: 0, charm: 0 };
    player.lastDepth = Math.max(1, Math.floor(depth / 2));   // 死亡电梯回退一半深度
    saveGame();
    deathOverlay = 120;
    deathInfo = `你死了 · 损失 ${lost} 金币 · 装备丢失 · 下次从第 ${player.lastDepth} 层继续`;
    playSound('error');
    scene = 'town';
    genTown(true);
  }
}

function renderDungeon() {
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++)
      drawTile(map[r][c] === 0 ? T.WALL : T.FLOOR, c * TILE, r * TILE);

  drawEntity(T.STAIRS, stairs);
  for (const c of chests) drawEntity(T.CHEST, c);
  for (const p of potions) drawEntity(T.POTION, p);
  // 装备掉落（彩色方块）
  for (const d of drops) {
    const off = (TILE - d.size) / 2;
    ctx.fillStyle = d.color;
    ctx.fillRect(d.x - off + 8, d.y - off + 8, TILE - 16, TILE - 16);
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(d.x - off + 8, d.y - off + 8, TILE - 16, TILE - 16);
  }

  for (const e of enemies) {
    if (e.hp <= 0) continue;
    drawEntity(e.gid, e);
    // 敌人血条 + HP 数字
    const off = (TILE - e.size) / 2;
    const bx = e.x - off, by = e.y - off;
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(bx + 4, by - 8, TILE - 8, 4);
    ctx.fillStyle = '#e33';
    ctx.fillRect(bx + 4, by - 8, (TILE - 8) * Math.max(0, e.hp) / e.maxHp, 4);
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(0,0,0,0.85)';
    ctx.lineWidth = 2;
    const hpText = Math.max(0, Math.ceil(e.hp));
    ctx.strokeText(hpText, bx + TILE / 2, by - 10);
    ctx.fillStyle = '#fff';
    ctx.fillText(hpText, bx + TILE / 2, by - 10);
    ctx.textAlign = 'left';
    if (e.hurtT > 0) {
      ctx.fillStyle = 'rgba(255,0,0,0.4)';
      ctx.fillRect(bx, by, TILE, TILE);
    }
  }

  if (player.invuln > 0 && Math.floor(player.invuln / 4) % 2 === 0) {
    // 受伤闪烁
  } else {
    drawPlayerSprite();
  }
  if (player.attackT > 0) {
    const cx = player.x + player.size / 2;
    const cy = player.y + player.size / 2;
    const angle = Math.atan2(player.fy, player.fx);
    const alpha = player.attackT / 10;
    // 扇形刀光（半径扩大到 62px，与实际命中范围一致）
    ctx.save();
    ctx.globalAlpha = alpha * 0.75;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, 62, angle - 0.7, angle + 0.7);
    ctx.closePath();
    ctx.fill();
    // 内层亮光
    ctx.globalAlpha = alpha * 0.9;
    ctx.fillStyle = '#ffe08a';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, 44, angle - 0.5, angle + 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  drawParticles();
  applyDayNightTint();
  drawHUD();
  drawQuestBar();
}

// ============ 渲染基础 ============
function drawTile(gid, px, py, size = TILE, sheet) {
  const idx = gid - 1;
  const sx = (idx % 12) * (SRC_TILE + SRC_SP);
  const sy = Math.floor(idx / 12) * (SRC_TILE + SRC_SP);
  ctx.drawImage(sheet || curSheet(), sx, sy, SRC_TILE, SRC_TILE, px, py, size, size);
}

function drawEntity(gid, e, sheet) {
  const off = (TILE - e.size) / 2;
  drawTile(gid, e.x - off, e.y - off, TILE, sheet);
}

// 玩家永远用 dungeon 的骑士贴图，按朝向左右翻转，并在前方画朝向剑尖指示
function drawCharTile(gid, px, py, size = TILE) {
  const idx = gid - 1;
  const sx = (idx % CHAR_SHEET_COLS) * (SRC_TILE + SRC_SP);
  const sy = Math.floor(idx / CHAR_SHEET_COLS) * (SRC_TILE + SRC_SP);
  ctx.drawImage(characterSheet, sx, sy, SRC_TILE, SRC_TILE, px, py, size, size);
}

function drawPlayerSprite() {
  const off = (TILE - player.size) / 2;
  const px = player.x - off, py = player.y - off;
  // 确定朝向（下/左/右/上）
  let dir;
  if (player.fy < -0.5) dir = 'up';
  else if (player.fy > 0.5) dir = 'down';
  else if (player.fx < -0.5) dir = 'left';
  else if (player.fx > 0.5) dir = 'right';
  else dir = 'down';
  // 确定帧：攻击时用前倾帧（挥砍），移动时交替迈步，静止用站立帧
  let frameIdx = 0;
  if (player.attackT > 0) frameIdx = 2;   // 攻击挥砍帧（迈步2=前倾姿势）
  else if (player.moving) frameIdx = 1 + (Math.floor(walkTick / 8) % 2);
  const gid = CHAR_FRAMES[dir][frameIdx];
  drawCharTile(gid, px, py, TILE);
  // 朝向指示：仅矿洞战斗时显示（小镇里角色朝向已可辨，黄线冗余）
  if (scene === 'dungeon') {
    const cx = player.x + player.size / 2;
    const cy = player.y + player.size / 2;
    ctx.strokeStyle = '#ffd75e';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx + player.fx * 10, cy + player.fy * 10);
    ctx.lineTo(cx + player.fx * 27, cy + player.fy * 27);
    ctx.stroke();
  }
}

function drawParticles() {
  particles = particles.filter(p => p.life > 0);
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (const p of particles) {
    p.life--;
    p.y += p.vy;
    const a = Math.max(0, p.life / p.maxLife);
    ctx.globalAlpha = a;
    ctx.fillStyle = p.color;
    ctx.fillText(p.text, p.x, p.y);
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'left';
}

function drawIntro() {
  ctx.fillStyle = 'rgba(0,0,0,0.85)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  // 标题
  ctx.fillStyle = '#ffd75e';
  ctx.font = 'bold 46px system-ui, sans-serif';
  ctx.fillText('小镇 × 矿洞', W / 2, 130);
  ctx.fillStyle = '#9fd6ff';
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText('星露谷式 种田经营 + 矿洞冒险', W / 2, 165);

  // 存档信息（如果有）
  let hasSave = false;
  let saveInfo = '';
  try {
    const s = JSON.parse(localStorage.getItem('townMine_save') || 'null');
    if (s) {
      hasSave = true;
      saveInfo = `第 ${s.day ?? 1} 天 · 金币 ${s.gold ?? 0} · 种子 ${s.seeds ?? 0}`;
    }
  } catch (e) {}

  // 菜单选项
  const options = [];
  if (hasSave) options.push({ label: '继续游戏', sub: saveInfo });
  options.push({ label: '新游戏', sub: '清空进度重新开始' });
  options.push({ label: '音乐：' + (musicMuted ? '关' : '开'), sub: '按 M 切换' });

  const optStartY = 220;
  const optH = 58;
  options.forEach((opt, i) => {
    const oy = optStartY + i * optH;
    const selected = i === menuIndex;
    // 高亮背景
    ctx.fillStyle = selected ? 'rgba(255,215,94,0.22)' : 'rgba(255,255,255,0.04)';
    ctx.fillRect(W / 2 - 180, oy - 30, 360, optH - 8);
    if (selected) {
      ctx.strokeStyle = '#ffd75e';
      ctx.lineWidth = 2;
      ctx.strokeRect(W / 2 - 180, oy - 30, 360, optH - 8);
    }
    // 主选项文字
    ctx.fillStyle = selected ? '#ffd75e' : '#e0e0e0';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText(opt.label, W / 2, oy);
    // 副标题
    ctx.fillStyle = '#8b93a3';
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText(opt.sub, W / 2, oy + 20);
  });

  // 底部提示
  ctx.fillStyle = '#8b93a3';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText('↑↓ / W S 选择 · 回车 确认', W / 2, optStartY + options.length * optH + 20);
  ctx.fillText('WASD 移动 · E 交互 · 空格攻击 · Q 药水 · F 食物 · G 出货 · R 返回', W / 2, optStartY + options.length * optH + 42);

  ctx.textAlign = 'left';
}

function drawDeath() {
  deathOverlay--;
  ctx.fillStyle = 'rgba(0,0,0,0.8)';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#ff6b6b';
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('你死了', W / 2, H / 2 - 40);
  ctx.fillStyle = '#fff';
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillText(deathInfo, W / 2, H / 2);
  ctx.fillStyle = '#ffd75e';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('按 R 再下矿洞 · 按任意键回小镇', W / 2, H / 2 + 50);
  ctx.textAlign = 'left';
}

function drawPauseOverlay() {
  ctx.fillStyle = 'rgba(0,0,0,0.7)';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#ffd75e';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('暂停中', W / 2, H / 2 - 10);
  ctx.fillStyle = '#fff';
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText('按 ESC 继续游戏', W / 2, H / 2 + 24);
  ctx.textAlign = 'left';
}

// ============ 菜单系统 ============
function drawMenu() {
  if (!openMenu) return;
  ctx.fillStyle = 'rgba(0,0,0,0.7)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  const panelW = 460, panelH = 0;
  let items = [];

  if (openMenu === 'shop') {
    items = [
      { label: `药水 ×1 + 种子 ×3`, cost: 15, action: () => { player.potions++; player.seeds += 3; }, ok: player.gold >= 15 },
      { label: player.sprinkler ? '洒水器（已拥有）' : '洒水器（自动浇水）', cost: player.sprinkler ? null : 100, action: () => { player.sprinkler = true; }, ok: !player.sprinkler && player.gold >= 100 },
      { label: player.copperHoe ? '铜锄头（已拥有）' : '铜锄头（锄地省体力）', cost: player.copperHoe ? null : 80, action: () => { player.copperHoe = true; }, ok: !player.copperHoe && player.gold >= 80 },
      { label: `小鸡（每天产蛋，当前 ${player.chickens} 只）`, cost: 50, action: () => { player.chickens++; }, ok: player.gold >= 50 },
    ];
    drawMenuPanel('商店', items);
  } else if (openMenu === 'smith') {
    const cost = 20 + (player.atk - 14);
    items = [
      { label: `强化武器（攻击+4 · 生命上限+10）`, cost, action: () => { player.atk += 4; player.maxHp += 10; player.hp = Math.min(player.maxHp, player.hp + 10); }, ok: player.gold >= cost },
    ];
    drawMenuPanel('铁匠铺', items);
  } else if (openMenu === 'house') {
    items = [
      { label: gameTime >= 18 * 60 ? '睡觉（回满体力·推进一天）' : '睡觉（需 18:00 后）', cost: null, action: () => { interactHouse(); }, ok: gameTime >= 18 * 60 && lastSleptDay !== gameDay },
      { label: `烹饪（3 食物 → 1 料理，回 40 体力）`, cost: null, action: () => { if (player.food >= 3) { player.food -= 3; player.meals++; toast('做出一道料理 +1'); } else toast('食物不足（需 3）'); }, ok: player.food >= 3 },
    ];
    drawMenuPanel('住宅', items);
  } else if (openMenu === 'crop') {
    // 作物选择菜单：6 种作物 + 季节 + 价格，高亮当前
    drawCropMenu();
  }
  ctx.textAlign = 'left';
}

function drawMenuPanel(title, items) {
  const panelW = 460;
  const itemH = 52;
  const panelH = 90 + items.length * itemH;
  const px = W / 2 - panelW / 2, py = H / 2 - panelH / 2;
  ctx.fillStyle = 'rgba(30,32,40,0.95)';
  ctx.fillRect(px, py, panelW, panelH);
  ctx.strokeStyle = '#ffd75e';
  ctx.lineWidth = 2;
  ctx.strokeRect(px, py, panelW, panelH);
  // 标题
  ctx.fillStyle = '#ffd75e';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText(title, W / 2, py + 36);
  // 金币
  ctx.fillStyle = '#ffd75e';
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText(`金币 ${player.gold}`, W / 2, py + 62);
  // 菜单项
  items.forEach((it, i) => {
    const iy = py + 80 + i * itemH;
    // hover 高亮（鼠标悬停项）
    const hovered = i === menuHover;
    ctx.fillStyle = hovered ? 'rgba(255,215,94,0.18)' : (it.ok ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.03)');
    ctx.fillRect(px + 12, iy, panelW - 24, itemH - 8);
    if (hovered) { ctx.strokeStyle = '#ffd75e'; ctx.lineWidth = 1.5; ctx.strokeRect(px + 12, iy, panelW - 24, itemH - 8); }
    ctx.textAlign = 'left';
    ctx.fillStyle = it.ok ? '#fff' : '#666';
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText(`${i + 1}. ${it.label}`, px + 28, iy + 26);
    ctx.textAlign = 'right';
    ctx.fillStyle = it.cost === null ? '#888' : (it.ok ? '#7fe3a0' : '#ff6b6b');
    ctx.fillText(it.cost === null ? '已拥有' : `${it.cost} 金`, px + panelW - 28, iy + 26);
    ctx.textAlign = 'center';
  });
  ctx.fillStyle = '#8b93a3';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText('按数字键购买 · ESC 关闭', W / 2, py + panelH - 16);
}

function drawCropMenu() {
  const panelW = 500;
  const panelH = 200;
  const px = W / 2 - panelW / 2, py = H / 2 - panelH / 2;
  ctx.fillStyle = 'rgba(30,32,40,0.95)';
  ctx.fillRect(px, py, panelW, panelH);
  ctx.strokeStyle = '#7fe3a0';
  ctx.lineWidth = 2;
  ctx.strokeRect(px, py, panelW, panelH);
  ctx.fillStyle = '#7fe3a0';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText('选择作物（1-6）', W / 2, py + 32);
  const cols = 3, cellW = 150, cellH = 70;
  CROPS.forEach((crop, i) => {
    const col = i % cols, row = Math.floor(i / cols);
    const cx = px + 25 + col * cellW, cy = py + 50 + row * cellH;
    const selected = i === player.cropType;
    ctx.fillStyle = selected ? 'rgba(255,215,94,0.25)' : 'rgba(255,255,255,0.05)';
    ctx.fillRect(cx, cy, cellW - 10, cellH - 8);
    if (selected) { ctx.strokeStyle = '#ffd75e'; ctx.lineWidth = 2; ctx.strokeRect(cx, cy, cellW - 10, cellH - 8); }
    ctx.fillStyle = crop.color;
    ctx.beginPath(); ctx.arc(cx + 14, cy + 16, 8, 0, Math.PI * 2); ctx.fill();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText(`${i + 1}. ${crop.name}`, cx + 28, cy + 18);
    ctx.fillStyle = '#8b93a3';
    ctx.font = '12px system-ui, sans-serif';
    const seasonStr = crop.seasons.map(s => SEASONS[s]).join('/');
    ctx.fillText(`${seasonStr}季 · ${crop.days}天 · ${crop.price}金`, cx + 28, cy + 36);
    ctx.textAlign = 'center';
  });
  ctx.fillStyle = '#8b93a3';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText('ESC 关闭 · 选中的作物将用于播种', W / 2, py + panelH - 14);
}

// 任务栏（右上角常驻显示当前任务进度）
function drawQuestBar() {
  if (!player.quest) return;
  const q = player.quest;
  const progress = q.type === 'kill' ? player.kills - q.startKills : player.cropsGrown - q.startCrops;
  const pct = Math.min(1, Math.max(0, progress / q.target));
  const qw = 240, qh = 64, qx = W - qw - 10, qy = 56;

  // 面板
  ctx.fillStyle = 'rgba(20,22,30,0.9)';
  ctx.fillRect(qx, qy, qw, qh);
  ctx.strokeStyle = '#ffd75e';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(qx, qy, qw, qh);

  // 标题
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#ffd75e';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText('📋 任务', qx + 10, qy + 20);

  // 任务描述 + 进度
  ctx.fillStyle = '#fff';
  ctx.font = '12px system-ui, sans-serif';
  const desc = q.type === 'kill'
    ? `${q.giver}：打 ${q.target} 只怪`
    : `${q.giver}：种 ${q.target} 个作物`;
  ctx.fillText(desc, qx + 10, qy + 38);

  ctx.fillStyle = '#9fd6ff';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.fillText(`${Math.min(progress, q.target)} / ${q.target}`, qx + 10, qy + 56);

  // 进度条
  ctx.fillStyle = '#3a3d4a';
  ctx.fillRect(qx + 90, qy + 46, 140, 10);
  ctx.fillStyle = '#7fe3a0';
  ctx.fillRect(qx + 90, qy + 46, 140 * pct, 10);

  // 奖励
  ctx.fillStyle = '#ffd75e';
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillText(`报酬 ${q.reward} 金`, qx + qw - 70, qy + 20);
}

function drawHUD() {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(0, 0, W, 46);
  ctx.font = '13px system-ui, sans-serif';
  ctx.textBaseline = 'middle';

  // 血条
  ctx.fillStyle = '#ff8a8a';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.fillText('血量', 10, 13);
  ctx.fillStyle = '#5a1212';
  ctx.fillRect(40, 8, 110, 11);
  ctx.fillStyle = player.hp > 0 ? '#d63a3a' : '#444';
  ctx.fillRect(40, 8, 110 * Math.max(0, player.hp) / player.maxHp, 11);
  ctx.fillStyle = '#fff';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText(`${Math.max(0, Math.round(player.hp))}/${player.maxHp}`, 156, 14);

  // 体力条
  ctx.fillStyle = '#8affa0';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.fillText('体力', 10, 28);
  ctx.fillStyle = '#12351a';
  ctx.fillRect(40, 23, 110, 11);
  ctx.fillStyle = '#4caf50';
  ctx.fillRect(40, 23, 110 * Math.max(0, player.energy) / player.maxEnergy, 11);
  ctx.fillStyle = '#fff';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText(`${Math.max(0, Math.round(player.energy))}/${player.maxEnergy}`, 156, 29);

  // 金币
  ctx.fillStyle = '#ffd75e';
  ctx.fillText(`金币 ${player.gold}`, 280, 14);
  // 药水
  ctx.fillStyle = '#7fe3a0';
  ctx.fillText(`药水 ${player.potions}`, 280, 29);

  if (scene === 'dungeon') {
    ctx.fillStyle = '#9fd6ff';
    ctx.fillText(`第 ${depth} 层`, 380, 14);
    // 装备加成 + 槽位说明
    const eq = player.equips;
    const slots = ['sword', 'boots', 'charm'].filter(t => player.equipN[t] > 0);
    const slotNames = { sword: '剑', boots: '靴', charm: '符' };
    const eqText = `槽位${slots.length}/2 ${slots.map(s => slotNames[s] + player.equipN[s] + '级').join('·') || '空'}`;
    ctx.fillStyle = '#ffb86b';
    ctx.fillText(eqText, 380, 29);
    ctx.fillStyle = '#8b93a3';
    ctx.fillText('WASD 移动 · 空格攻击 · Q 药水 · R 返回', W - 250, 14);
  } else {
    ctx.fillStyle = '#9fd6ff';
    ctx.fillText(`第 ${gameDay} 天 ${SEASONS[currentSeason()]}季 ${timeStr()}`, 380, 14);
    ctx.fillStyle = '#c9a86a';
    ctx.fillText(`种子 ${player.seeds} · 食物 ${player.food}${player.sprinkler ? ' · 洒水器✓' : ''}${player.copperHoe ? ' · 铜锄✓' : ''}`, 380, 29);
    ctx.fillStyle = '#ffb86b';
    ctx.fillText(`作物: ${CROPS[player.cropType].name} (1-6 切换)`, 560, 14);
    ctx.fillStyle = '#8b93a3';
    ctx.fillText('E 交互 · C 作物 · G 出货', W - 190, 29);
  }

  if (toastT > 0) {
    toastT--;
    ctx.fillStyle = 'rgba(0,0,0,0.75)';
    const tw = ctx.measureText(toastMsg).width;
    ctx.fillRect(W / 2 - tw / 2 - 10, H - 46, tw + 20, 26);
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.fillText(toastMsg, W / 2, H - 33);
    ctx.textAlign = 'left';
  }
  ctx.textBaseline = 'alphabetic';   // 恢复，避免泄漏到主菜单/其他绘制
}

// ============ 主循环 ============
function loop(now) {
  const dt = lastTime ? (now - lastTime) / 1000 : 0;
  lastTime = now;
  walkTick++;   // 行走动画帧计数
  // BGM 场景切换
  switchBGM();
  if (gamePaused) {
    if (scene === 'town') renderTown(); else renderDungeon();
    drawPauseOverlay();
    requestAnimationFrame(loop);
    return;
  }
  if (openMenu) {
    // 菜单打开：暂停游戏更新，只渲染 + 菜单
    if (scene === 'town') renderTown(); else renderDungeon();
    drawMenu();
    requestAnimationFrame(loop);
    return;
  }
  if (hitStop > 0) {
    hitStop--;   // 命中顿帧：跳过更新，只渲染
    if (scene === 'town') renderTown(); else renderDungeon();
  } else if (introShown) {
    if (scene === 'town') { updateTown(dt); renderTown(); }
    else { if (mouseDown && scene === 'dungeon') attackToward(mouseX, mouseY); updateDungeon(dt); renderDungeon(); }
  } else {
    // 引导未关闭：冻结游戏更新，只渲染
    if (scene === 'town') renderTown(); else renderDungeon();
  }
  requestAnimationFrame(loop);
}

window.addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (audioCtx.state === 'suspended') audioCtx.resume();   // 首次按键恢复音频
  if (openMenu) {
    // 菜单打开时：ESC 关闭，数字键购买/选择
    if (k === 'escape') { openMenu = null; return; }
    if (openMenu === 'shop') {
      if (k === '1' && player.gold >= 15) { player.gold -= 15; player.potions++; player.seeds += 3; saveGame(); playSound('pickup'); toast('+1 药水 +3 种子'); openMenu = null; }
      else if (k === '2' && !player.sprinkler && player.gold >= 100) { player.gold -= 100; player.sprinkler = true; saveGame(); playSound('levelup'); toast('购买洒水器'); openMenu = null; }
      else if (k === '3' && !player.copperHoe && player.gold >= 80) { player.gold -= 80; player.copperHoe = true; saveGame(); playSound('levelup'); toast('购买铜锄头'); openMenu = null; }
      else if (k === '4' && player.gold >= 50) { player.gold -= 50; player.chickens++; saveGame(); playSound('pickup'); toast(`购买小鸡，当前 ${player.chickens} 只`); openMenu = null; }
      else if (k === '1' || k === '2' || k === '3' || k === '4') { playSound('error'); toast('金币不足'); }
      else { playSound('error'); }
    } else if (openMenu === 'smith') {
      const cost = 20 + (player.atk - 14);
      if (k === '1' && player.gold >= cost) { player.gold -= cost; player.atk += 4; player.maxHp += 10; player.hp = Math.min(player.maxHp, player.hp + 10); saveGame(); playSound('levelup'); toast(`攻击 +4 · 生命上限 +10`); }
      else { playSound('error'); }
    } else if (openMenu === 'crop') {
      if (k >= '1' && k <= '6') { player.cropType = Number(k) - 1; playSound('click'); toast(`选中 ${CROPS[player.cropType].name}`); openMenu = null; }
      else { playSound('error'); }
    } else if (openMenu === 'house') {
      if (k === '1') { interactHouse(); }
      else if (k === '2') { if (player.food >= 3) { player.food -= 3; player.meals++; saveGame(); playSound('pickup'); toast('做出一道料理 +1'); } else { playSound('error'); toast('食物不足（需 3）'); } }
      else { playSound('error'); }
    }
    return;
  }
  if (k === 'escape') { gamePaused = !gamePaused; return; }   // ESC 暂停/继续
  if (deathOverlay > 0 && scene === 'town') {
    // 死亡结算：R 再下矿，其他任意键关闭
    if (k === 'r') {
      deathOverlay = 0;
      scene = 'dungeon';
      depth = Math.max(1, player.lastDepth);
      genFloor();
    } else {
      deathOverlay = 0;
    }
    return;
  }
  if (!introShown && scene === 'town') {
    // 主菜单：上下键切换，回车确认，M 切换音乐
    const hasSave = !!localStorage.getItem('townMine_save');
    const optCount = hasSave ? 3 : 2;   // 继续/新游戏/音乐 或 新游戏/音乐
    if (k === 'arrowup' || k === 'w') { menuIndex = (menuIndex - 1 + optCount) % optCount; playSound('click'); return; }
    if (k === 'arrowdown' || k === 's') { menuIndex = (menuIndex + 1) % optCount; playSound('click'); return; }
    if (k === 'm') { musicMuted = !musicMuted; applyMusicMute(); playSound('click'); return; }
    if (k === 'enter') {
      const opt = hasSave ? menuIndex : menuIndex + 1;   // 无存档时跳过"继续"
      if (opt === 0) {        // 继续游戏
        introShown = true;
        loadGame();
        genTown();
      } else if (opt === 1) { // 新游戏
        resetGame();
        introShown = true;
        genTown();
      } else {                // 音乐开关（回车确认）
        musicMuted = !musicMuted; applyMusicMute();
      }
      return;
    }
    return;
  }
  keys[k] = true;
  if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) e.preventDefault();
  if (k === 'm') { musicMuted = !musicMuted; applyMusicMute(); playSound('click'); toast(musicMuted ? '音乐已关闭' : '音乐已开启'); return; }   // M 静音开关
  if (k === 'e' && scene === 'town') { eDownTime = performance.now(); }   // 记录按下时刻，由 keyup 判定短按/长按
  if (k === 'c' && scene === 'town') { openMenu = 'crop'; return; }   // C 打开作物选择菜单
  if (k === '1' && scene === 'town') { player.cropType = 0; playSound('click'); toast('选中 萝卜（春秋季·1天·15金）'); }
  if (k === '2' && scene === 'town') { player.cropType = 1; playSound('click'); toast('选中 土豆（春秋季·3天·50金）'); }
  if (k === '3' && scene === 'town') { player.cropType = 2; playSound('click'); toast('选中 草莓（夏季·5天·90金）'); }
  if (k === '4' && scene === 'town') { player.cropType = 3; playSound('click'); toast('选中 西瓜（夏季·3天·54金）'); }
  if (k === '5' && scene === 'town') { player.cropType = 4; playSound('click'); toast('选中 冬小麦（冬季·4天·60金）'); }
  if (k === '6' && scene === 'town') { player.cropType = 5; playSound('click'); toast('选中 雪莓（冬季·2天·30金）'); }
  if (k === 'b' && scene === 'town') { buySprinkler(); }   // 商店旁买洒水器
  if (k === 'h' && scene === 'town') { buyCopperHoe(); }   // 商店旁买铜锄头
  if (k === 'g' && scene === 'town') { harvestAll(); }     // 出货箱一键收获
  if (k === 'q') {
    if (player.potions > 0 && player.hp < player.maxHp) {
      player.potions--;
      player.hp = Math.min(player.maxHp, player.hp + Math.round(player.maxHp * 0.5));
      player.energy = Math.min(player.maxEnergy, player.energy + 10);
      playSound('pickup');
      saveGame();
    } else if (player.potions <= 0) { playSound('error'); toast('没有药水了'); }
    else { playSound('error'); toast('血量已满'); }
  }
  if (k === 'f') {
    if (player.meals > 0) {
      // 优先吃料理（回 40 体力 + 30 血）
      player.meals--;
      player.energy = Math.min(player.maxEnergy, player.energy + 40);
      player.hp = Math.min(player.maxHp, player.hp + 30);
      playSound('pickup');
      saveGame();
      toast(`吃料理（回 40 体力 · 30 血），剩 ${player.meals} 个`);
    } else if (player.food > 0) {
      player.food--;
      player.energy = Math.min(player.maxEnergy, player.energy + 12);
      player.hp = Math.min(player.maxHp, player.hp + 20);
      playSound('pickup');
      saveGame();
    } else { playSound('error'); toast('没有食物了'); }
  }
  if (k === 'r' && scene === 'dungeon') { returnToTown(); playSound('door'); }
});
window.addEventListener('keyup', e => {
  const k = e.key.toLowerCase();
  keys[k] = false;
  // E 键：短按（未进入批量）触发全功能；长按（已批量处理农田）松开静默
  if (k === 'e' && scene === 'town' && introShown && !openMenu) {
    if (!eHandled) interactTown();
    eHandled = false;
    eDownTime = 0;
  }
});

// ============ 鼠标交互 ============
canvas.addEventListener('mousemove', e => {
  const rect = canvas.getBoundingClientRect();
  mouseX = e.clientX - rect.left - canvas.clientLeft;
  mouseY = e.clientY - rect.top - canvas.clientTop;

  // 主菜单 hover：鼠标移到选项上，高亮跟随（menuIndex 更新为 hover 的项）
  if (!introShown && scene === 'town') {
    const hasSave = !!localStorage.getItem('townMine_save');
    const optCount = hasSave ? 3 : 2;
    const optStartY = 220, optH = 58;
    for (let i = 0; i < optCount; i++) {
      const oy = optStartY + i * optH;
      if (mouseX >= W / 2 - 180 && mouseX <= W / 2 + 180 && mouseY >= oy - 30 && mouseY <= oy - 30 + optH - 8) {
        menuIndex = i;
        break;
      }
    }
  }

  // 菜单项 hover（商店/铁匠铺/住宅菜单）
  if (openMenu === 'shop' || openMenu === 'smith' || openMenu === 'house') {
    const itemCount = openMenu === 'shop' ? 4 : openMenu === 'smith' ? 1 : 2;
    const panelW = 460, itemH = 52, panelH = 90 + itemCount * itemH;
    const px = W / 2 - panelW / 2, py = H / 2 - panelH / 2;
    menuHover = -1;
    for (let i = 0; i < itemCount; i++) {
      const iy = py + 80 + i * itemH;
      if (mouseX >= px + 12 && mouseX <= px + panelW - 12 && mouseY >= iy && mouseY <= iy + itemH - 8) {
        menuHover = i;
        break;
      }
    }
  }
});

canvas.addEventListener('contextmenu', e => e.preventDefault());   // 阻止右键菜单

canvas.addEventListener('mouseup', e => {
  mouseDown = false;
});

canvas.addEventListener('mousedown', e => {
  e.preventDefault();
  const rect = canvas.getBoundingClientRect();
  mouseX = e.clientX - rect.left - canvas.clientLeft;
  mouseY = e.clientY - rect.top - canvas.clientTop;

  // 矿洞：按住左键连续攻击
  if (scene === 'dungeon' && (e.button === 0 || e.button === 2)) {
    mouseDown = true;
  }

  // 主菜单：点击选项
  if (!introShown && scene === 'town') {
    handleMainMenuClick(mouseX, mouseY);
    return;
  }

  // 菜单打开：点击菜单项
  if (openMenu) {
    handleMenuClick(mouseX, mouseY, e.button);
    return;
  }

  // 游戏内
  if (scene === 'dungeon') {
    // 矿洞：左键/右键攻击（朝鼠标方向）
    if (e.button === 0 || e.button === 2) {
      attackToward(mouseX, mouseY);
    }
  } else if (scene === 'town' && introShown) {
    // 小镇：左键点击建筑打开菜单
    if (e.button === 0) {
      const pc = { x: player.x + player.size / 2, y: player.y + player.size / 2 };
      // 检查点击是否在建筑（跳过农田，农田走后面的格子点击逻辑）
      for (const b of townBuildings) {
        if (b.type === 'farm') continue;
        const bx = b.c * TILE, by = b.r * TILE, bw = b.w * TILE, bh = b.h * TILE;
        if (mouseX >= bx - 8 && mouseX <= bx + bw + 8 && mouseY >= by - 8 && mouseY <= by + bh + 8) {
          if (b.type === 'smith') openMenu = 'smith';
          else if (b.type === 'shop') openMenu = 'shop';
          else if (b.type === 'house') openMenu = 'house';
          return;
        }
      }
      // 点击 NPC 对话
      for (const npc of NPCS) {
        const nx = npc.c * TILE, ny = npc.r * TILE;
        if (mouseX >= nx && mouseX <= nx + TILE && mouseY >= ny && mouseY <= ny + TILE) {
          npcInteract(npc);
          return;
        }
      }
      // 点击农田格子：直接对该格执行 锄地/播种/浇水/收获
      const farm = townBuildings.find(b => b.type === 'farm');
      if (farm) {
        const cc = Math.floor(mouseX / TILE), rr = Math.floor(mouseY / TILE);
        if (cc >= farm.c && cc < farm.c + farm.w && rr >= farm.r && rr < farm.r + farm.h) {
          interactFarmTile(rr - farm.r, cc - farm.c);
          return;
        }
      }
      // 点击采集物：采集
      for (let i = forageables.length - 1; i >= 0; i--) {
        const f = forageables[i];
        const fx = f.c * TILE, fy = f.r * TILE;
        if (mouseX >= fx && mouseX <= fx + TILE && mouseY >= fy && mouseY <= fy + TILE) {
          if (f.give === 'food') { player.food++; toast(`采集 ${f.name} +1 食物`); }
          else if (f.type === 'ore') { player.gold += 12; toast(`采集 ${f.name} +12 金币`); }
          else { player.gold += 6; toast(`采集 ${f.name} +6 金币`); }
          player.collected++;
          checkAchievements();
          forageables.splice(i, 1);
          saveGame(); playSound('pickup');
          return;
        }
      }
      // 点击池塘：钓鱼
      const cc2 = Math.floor(mouseX / TILE), rr2 = Math.floor(mouseY / TILE);
      if (townGrid[rr2] && townGrid[rr2][cc2] && townGrid[rr2][cc2].gid === 'pond') {
        fish();
        return;
      }
    }
  }
});

// 钓鱼
function fish() {
  playSound('click');
  if (Math.random() < 0.6) {
    player.food++;
    toast('🎣 钓到一条鱼！+1 食物');
    checkAchievements();
  } else {
    toast('🎣 什么也没钓到，再试试');
  }
  saveGame();
}

// NPC 委托任务交互
function npcInteract(npc) {
  playSound('click');
  const isGranny = npc.name.includes('阿婆');
  // 有进行中的任务
  if (player.quest) {
    const q = player.quest;
    const progress = q.type === 'kill' ? player.kills - q.startKills : player.cropsGrown - q.startCrops;
    if (progress >= q.target) {
      // 完成
      player.gold += q.reward;
      toast(`完成委托！${npc.name} 奖励你 ${q.reward} 金币`);
      saveGame();
      player.quest = null;
    } else {
      toast(`${npc.name}：还差 ${q.target - progress} 个（${progress}/${q.target}）`);
    }
    return;
  }
  // 给新任务
  if (isGranny) {
    const target = 2 + Math.floor(player.cropsGrown / 3);
    player.quest = { giver: npc.name, type: 'grow', target, reward: 30 + target * 5, startCrops: player.cropsGrown };
    toast(`村民阿婆：帮我种 ${target} 个作物，报酬 ${player.quest.reward} 金币`);
  } else {
    const target = 3 + Math.floor(player.kills / 5);
    player.quest = { giver: npc.name, type: 'kill', target, reward: 40 + target * 5, startKills: player.kills };
    toast(`矿工大叔：帮我打 ${target} 只怪，报酬 ${player.quest.reward} 金币`);
  }
}

// 农田格子交互（鼠标点击或键盘共用）
function interactFarmTile(r, c) {
  const t = farmTiles[r][c];
  if (t.state === 0) {
    const hoeCost = player.copperHoe ? 1 : 2;
    t.state = 1; player.energy = Math.max(0, player.energy - hoeCost);
    saveGame(); playSound('click'); toast(`已锄地（-${hoeCost}体力）`);
  } else if (t.state === 1 && player.seeds > 0) {
    const crop = CROPS[player.cropType];
    if (!crop.seasons.includes(currentSeason())) { playSound('error'); toast(`当前是${SEASONS[currentSeason()]}季，不能种 ${crop.name}`); return; }
    player.seeds--; t.state = 2; t.cropType = player.cropType; t.days = 0; t.watered = false;
    player.energy = Math.max(0, player.energy - 3); saveGame(); playSound('click');
    toast(`已播种 ${crop.name}`);
  } else if (t.state === 1) { playSound('error'); toast('没有种子了'); }
  else if (t.state === 2 && !t.watered) { t.watered = true; player.energy = Math.max(0, player.energy - 2); saveGame(); playSound('click'); toast('已浇水'); }
  else if (t.state === 2) { playSound('error'); toast('已浇过水，等明天继续'); }
  else if (t.state === 3) {
    const crop = CROPS[t.cropType];
    t.state = 0; t.watered = false;
    player.gold += crop.price; player.food++; player.seeds += 2;
    player.cropsGrown++;
    checkAchievements();
    saveGame(); playSound('pickup'); toast(`收获 ${crop.name} +${crop.price}金币`);
  }
}

// 主菜单鼠标点击
function handleMainMenuClick(mx, my) {
  const hasSave = !!localStorage.getItem('townMine_save');
  const optCount = hasSave ? 3 : 2;
  const optStartY = 220, optH = 58;
  for (let i = 0; i < optCount; i++) {
    const oy = optStartY + i * optH;
    if (mx >= W / 2 - 180 && mx <= W / 2 + 180 && my >= oy - 30 && my <= oy - 30 + optH - 8) {
      menuIndex = i;
      const opt = hasSave ? i : i + 1;
      if (opt === 0) { introShown = true; loadGame(); genTown(); }
      else if (opt === 1) { resetGame(); introShown = true; genTown(); }
      else { musicMuted = !musicMuted; applyMusicMute(); }
      return;
    }
  }
}

// 菜单鼠标点击（shop/smith/crop）
function handleMenuClick(mx, my, button) {
  if (button !== 0) return;   // 只处理左键
  if (openMenu === 'shop') {
    const panelW = 460, itemH = 52, panelH = 90 + 4 * itemH;
    const px = W / 2 - panelW / 2, py = H / 2 - panelH / 2;
    for (let i = 0; i < 4; i++) {
      const iy = py + 80 + i * itemH;
      if (mx >= px + 12 && mx <= px + panelW - 12 && my >= iy && my <= iy + itemH - 8) {
        if (i === 0 && player.gold >= 15) { player.gold -= 15; player.potions++; player.seeds += 3; saveGame(); playSound('pickup'); toast('+1 药水 +3 种子'); openMenu = null; }
        else if (i === 1 && !player.sprinkler && player.gold >= 100) { player.gold -= 100; player.sprinkler = true; saveGame(); playSound('levelup'); toast('购买洒水器'); openMenu = null; }
        else if (i === 2 && !player.copperHoe && player.gold >= 80) { player.gold -= 80; player.copperHoe = true; saveGame(); playSound('levelup'); toast('购买铜锄头'); openMenu = null; }
        else if (i === 3 && player.gold >= 50) { player.gold -= 50; player.chickens++; saveGame(); playSound('pickup'); toast(`购买小鸡，当前 ${player.chickens} 只`); openMenu = null; }
        else { playSound('error'); toast('金币不足'); }
        return;
      }
    }
  } else if (openMenu === 'smith') {
    const panelW = 460, itemH = 52, panelH = 90 + 1 * itemH;
    const px = W / 2 - panelW / 2, py = H / 2 - panelH / 2;
    const iy = py + 80;
    if (mx >= px + 12 && mx <= px + panelW - 12 && my >= iy && my <= iy + itemH - 8) {
      const cost = 20 + (player.atk - 14);
      if (player.gold >= cost) { player.gold -= cost; player.atk += 4; player.maxHp += 10; player.hp = Math.min(player.maxHp, player.hp + 10); saveGame(); playSound('levelup'); toast(`攻击 +4 · 生命上限 +10`); }
      else playSound('error');
    }
  } else if (openMenu === 'house') {
    const panelW = 460, itemH = 52, panelH = 90 + 2 * itemH;
    const px = W / 2 - panelW / 2, py = H / 2 - panelH / 2;
    for (let i = 0; i < 2; i++) {
      const iy = py + 80 + i * itemH;
      if (mx >= px + 12 && mx <= px + panelW - 12 && my >= iy && my <= iy + itemH - 8) {
        if (i === 0) { interactHouse(); }
        else if (i === 1) { if (player.food >= 3) { player.food -= 3; player.meals++; saveGame(); playSound('pickup'); toast('做出一道料理 +1'); } else playSound('error'); }
        return;
      }
    }
  } else if (openMenu === 'crop') {
    const panelW = 500, panelH = 200;
    const px = W / 2 - panelW / 2, py = H / 2 - panelH / 2;
    const cols = 3, cellW = 150, cellH = 70;
    for (let i = 0; i < 6; i++) {
      const col = i % cols, row = Math.floor(i / cols);
      const cx = px + 25 + col * cellW, cy = py + 50 + row * cellH;
      if (mx >= cx && mx <= cx + cellW - 10 && my >= cy && my <= cy + cellH - 8) {
        player.cropType = i; playSound('click'); toast(`选中 ${CROPS[i].name}`); openMenu = null;
        return;
      }
    }
  }
}

// 住宅交互（睡觉，独立函数供鼠标点击调用）
function interactHouse() {
  if (lastSleptDay === gameDay) { playSound('error'); toast('今天已经睡过了'); return; }
  if (gameTime < 18 * 60) { playSound('error'); toast('还没到晚上（18:00后），白天去种田或下矿吧'); return; }
  lastSleptDay = gameDay;
  const r = sleep();
  saveGame();
  playSound('door');
  toast(r.changed ? `睡到第 ${gameDay} 天 · 换${SEASONS[r.season]}季 · 非本季作物已枯萎` : `睡到第 ${gameDay} 天，体力回满`);
}

// 朝鼠标方向攻击
function attackToward(mx, my) {
  const cx = player.x + player.size / 2;
  const cy = player.y + player.size / 2;
  const dx = mx - cx, dy = my - cy;
  const d = Math.hypot(dx, dy);
  if (d > 0) { player.fx = dx / d; player.fy = dy / d; }
  if (player.attackCd > 0) return;
  player.attackCd = 20;
  player.attackT = 10;
  if (player.energy <= 0) { playSound('error'); return; }
  player.energy = Math.max(0, player.energy - 1);
  const ax = cx + player.fx * (player.size / 2 + 24);
  const ay = cy + player.fy * (player.size / 2 + 24);
  const hit = { x: ax - 26, y: ay - 26, size: 52 };
  let hitAny = false;
  for (const e of enemies) {
    if (e.hp > 0 && aabb(hit, e)) {
      e.hp -= player.atk + player.equips.atk;
      e.hurtT = 12;
      hitAny = true;
      floatText(e.x + e.size / 2, e.y, '-' + (player.atk + player.equips.atk), '#ff6b6b');
      const kx = e.x + e.size / 2 - cx, ky = e.y + e.size / 2 - cy;
      const kl = Math.hypot(kx, ky) || 1;
      const bx = kx / kl * 24, by = ky / kl * 24;
      if (canStand(e.x + bx, e.y, e.size)) e.x += bx;
      if (canStand(e.x, e.y + by, e.size)) e.y += by;
    }
  }
  if (hitAny) { playSound('attack'); hitStop = 4; }
}

// ============ 启动 ============
let loaded = 0;
function onSheetLoad() { if (++loaded === 3) { genTown(); startBGM(); loop(); } }
dungeonSheet.onload = onSheetLoad;
townSheet.onload = onSheetLoad;
characterSheet.onload = onSheetLoad;
