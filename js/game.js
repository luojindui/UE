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
  { id: 'potato', name: '土豆', days: 3, price: 50, color: '#e8d0a0', seasons: [0, 2] },
  { id: 'strawberry', name: '草莓', days: 5, price: 90, color: '#ff5b6b', seasons: [1] },
  { id: 'watermelon', name: '西瓜', days: 3, price: 54, color: '#3aa655', seasons: [1] },
  { id: 'winterwheat', name: '冬小麦', days: 4, price: 60, color: '#e8d8a8', seasons: [3] },
  { id: 'snowberry', name: '雪莓', days: 2, price: 30, color: '#7ec8ff', seasons: [3] },
];
const SEASONS = ['春', '夏', '秋', '冬'];
function currentSeason() { return Math.floor((gameDay - 1) / 14) % 4; }
// 本季剩余天数（用于播种前的成熟期预警）
function daysLeftInSeason() { return 14 - ((gameDay - 1) % 14); }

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
let pendingAct = null;     // 当前执行中的点击寻路动作：{kind,tx,ty,data,label}
let actQueue = [];         // 动作队列（连点不丢：依次执行）
let bossRef = null;        // 当前层 Boss 引用（顶部血条用）
let confirmNewGame = false; // 新游戏二次确认弹窗
let attackBuffer = 0;      // 攻击输入缓冲（冷却期间点击记录，冷却结束补发）
let menuHover = -1;        // 菜单项 hover 索引（-1 = 无 hover）
let mouseX = 0, mouseY = 0;   // 鼠标位置（canvas 坐标）
let mouseDown = false;        // 鼠标是否按住（用于连续攻击）
let introShown = false;    // 引导是否已显示
let deathOverlay = 0;      // 死亡结算剩余帧
let deathInfo = '';        // 死亡结算文本
let daySummary = null;     // 日终结算（收获数量/金币）

// toast：最新消息立即显示（不再排队，避免念旧台词）
let toastQueue = [];
function toast(m) {
  if (toastMsg === m && toastT > 0) return;   // 同一条不重复
  toastMsg = m;
  toastT = 110;
  toastQueue = [];   // 丢弃旧排队，永远显示最新
}
function updateToast() {
  if (toastT > 0) toastT--;
}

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
    day: gameDay, time: gameTime, hp: player.hp, farmTiles: farmTiles, lastDepth: player.lastDepth, sprinkler: player.sprinkler, copperHoe: player.copperHoe,
    kills: player.kills, cropsGrown: player.cropsGrown, quest: player.quest,
    collected: player.collected, achievements: player.achievements, chickens: player.chickens, meals: player.meals,
    smithN: player.smithN || 0,
    equips: player.equips, equipN: player.equipN,
  };
  try { localStorage.setItem('townMine_save', JSON.stringify(s)); } catch (e) {}
}
function loadGame() {
  try {
    const s = JSON.parse(localStorage.getItem('townMine_save') || 'null');
    if (s) {
      player.gold = s.gold ?? 0; player.atk = s.atk ?? 14; player.maxHp = s.maxHp ?? 100;
      player.energy = s.energy ?? 100;
      player.hp = Math.max(1, Math.min(player.maxHp, s.hp ?? player.maxHp));   // 钳制：不允许负血/超上限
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
      player.smithN = s.smithN ?? 0;
      if (s.equips) player.equips = s.equips;
      if (s.equipN) player.equipN = s.equipN;
    }
  } catch (e) {}
}

// 重置为新游戏（清存档 + 重置所有状态）
function resetGame() {
  try { localStorage.removeItem('townMine_save'); } catch (e) {}
  player.gold = 20; player.atk = 14; player.maxHp = 100; player.hp = 100;
  player.energy = 100; player.potions = 1; player.seeds = 3; player.food = 2;
  player.cropType = 0; player.equips = { atk: 0, speed: 0, lifesteal: 0 };
  player.equipN = { sword: 0, boots: 0, charm: 0 };
  player.lastDepth = 1; player.sprinkler = false; player.copperHoe = false;
  gameDay = 1; gameTime = 13 * 60; depth = 1;   // 新游戏从 13:00 开始（不用干等太久就能睡觉）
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
  // 注意：不在这里回满血（否则读档/F5 会覆盖存档血量）
  player.attackT = 0; player.attackCd = 0; player.invuln = 0;
}

function updateTown(dt) {
  // 有"点击寻路"目标时优先自动移动（玩家按 WASD 会取消）
  if (pendingAct) {
    const wasd = keys['w'] || keys['a'] || keys['s'] || keys['d'] ||
                 keys['arrowup'] || keys['arrowdown'] || keys['arrowleft'] || keys['arrowright'];
    if (wasd) pendingAct = null;   // 手动操作取消自动寻路
    else updateWalkToTarget(dt);
  } else {
    movePlayer(dt);
  }
  gameTime += dt * 4;                    // 1 现实秒 = 4 游戏分钟（白天约3现实分钟，兼顾经营+下矿）
  if (gameTime >= 24 * 60) sleep();     // 深夜强制睡觉

  // 按住 E 批量操作（只作用于农田，需按住超过 250ms 才进入，避免与短按冲突）
  if (eHoldCd > 0) eHoldCd--;
  if (keys['e'] && eHoldCd <= 0 && performance.now() - eDownTime > 250) {
    eHandled = true;
    interactTown('farm');
    eHoldCd = 12;
  }

  // 矿洞入口自动触发：仅在"手动移动"或"点击目标就是入口"时生效
  // 避免点击寻路路过入口时被吞进矿洞
  const ec = entrance.c * TILE, er = entrance.r * TILE;
  const passingBy = pendingAct && pendingAct.kind !== 'entrance';
  if (!passingBy && aabb(player, { x: ec + (TILE - 40) / 2, y: er + (TILE - 40) / 2, size: 40 })) {
    enterDungeon();
  }
}

// 进入矿洞（统一入口，清理寻路状态）
function enterDungeon() {
  pendingAct = null;
  toastT = 0;
  scene = 'dungeon';
  depth = Math.max(1, player.lastDepth);
  const hpBefore = player.hp;
  genFloor();
  player.hp = hpBefore;   // 进洞不回血（避免白嫖）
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
        player.gold += crop.price; player.food++; if (Math.random() < 0.35) player.seeds++;
        player.cropsGrown++;   // 计入任务/成就（与鼠标、G键一致）
        checkAchievements();
        saveGame(); playSound('pickup');
        toast(`收获 ${crop.name} +${crop.price}金币 +食物`);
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

// 一键收获：必须站在农田附近，且每株消耗 1 体力
function harvestAll() {
  const farm = townBuildings.find(b => b.type === 'farm');
  if (!farm) return;
  // 距离检查：必须在农田 1.5 格内
  const pcx = player.x + player.size / 2, pcy = player.y + player.size / 2;
  const fx0 = farm.c * TILE, fy0 = farm.r * TILE;
  const fx1 = (farm.c + farm.w) * TILE, fy1 = (farm.r + farm.h) * TILE;
  const dx = Math.max(fx0 - pcx, 0, pcx - fx1);
  const dy = Math.max(fy0 - pcy, 0, pcy - fy1);
  if (Math.hypot(dx, dy) > TILE * 1.5) {
    playSound('error'); toast('走近农田（或点农田）再收获'); return;
  }
  let count = 0, gold = 0;
  for (const row of farmTiles) for (const t of row) {
    if (t.state === 3) {
      const crop = CROPS[t.cropType];
      gold += crop.price; player.food++; if (Math.random() < 0.35) player.seeds++;
      t.state = 0; t.watered = false;
      count++;
    }
  }
  if (count === 0) { playSound('error'); toast('没有成熟作物可收获'); return; }
  // 体力成本：每株 1 点（体力不足只能收部分）
  const maxByEnergy = Math.min(count, player.energy);
  if (maxByEnergy <= 0) { playSound('error'); toast('体力不足，无法收获'); return; }
  player.energy = Math.max(0, player.energy - maxByEnergy);
  if (maxByEnergy < count) toast(`体力只够收 ${maxByEnergy} 株`);
  player.gold += gold;
  player.cropsGrown += count;   // 计入任务/成就（与逐格收获一致）
  checkAchievements();
  saveGame();
  playSound('coin');
  floatText(player.x + player.size / 2, player.y - 10, `+${gold}金币`, '#ffd75e');
  toast(`一键收获 ${count} 株作物 +${gold}金币 +${count}食物`);
  // 日终结算数据（供后续结算面板使用）
  daySummary = { crops: count, gold };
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
      if (t.state >= 1 && t.state !== 3 && !CROPS[t.cropType].seasons.includes(newSeason)) {
        t.state = 0; t.watered = false;
      }
    }
    return { changed: true, season: newSeason };
  }
  return { changed: false };
}

function returnToTown() {
  scene = 'town';
  toastT = 0;
  pendingAct = null;   // 清空寻路，避免被残留路径带回矿洞
  player.x = entrance.c * TILE + (TILE - player.size) / 2;
  player.y = (entrance.r + 1) * TILE + (TILE - player.size) / 2;
  // 主动撤退保留装备（死亡才惩罚），并回复 25% 血（见好就收的奖励）
  player.lastDepth = Math.max(1, depth);
  saveGame();
  const hadEq = player.equipN.sword + player.equipN.boots + player.equipN.charm > 0;
  toast(`已返回小镇${hadEq ? '（装备保留' + '·回血25%）' : '（回血25%）'}，下次从第 ${player.lastDepth} 层继续`);
}

function timeStr() {
  const h = Math.floor(gameTime / 60) % 24;
  const m = Math.floor(gameTime % 60);
  return `${h}:${String(m).padStart(2, '0')}`;
}

function renderTown() {
  // 底色用深森林绿（不再纯黑，避免树 tile 透明处露黑底）
  const BG = ['#6fae55', '#43752e', '#ac8940', '#d6dce6'];   // 春夏秋冬深一档
  ctx.fillStyle = BG[currentSeason()];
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
        // 噪点纹理（按格子位置随机，避免整片一模一样）
        const seed = (c * 73 + r * 131) % 97;
        ctx.fillStyle = 'rgba(0,0,0,0.055)';
        ctx.fillRect(c * TILE + (seed % 30), r * TILE + (seed % 24), 3, 3);
        ctx.fillRect(c * TILE + ((seed * 7) % 36), r * TILE + ((seed * 11) % 30), 2, 2);
        ctx.fillStyle = 'rgba(255,255,255,0.06)';
        ctx.fillRect(c * TILE + ((seed * 3) % 34), r * TILE + ((seed * 5) % 26), 2, 2);
      } else if (townGrid[r][c].gid === 'pond') {
        // 池塘：整块通铺的深水色（渐变由下方的整体渐变叠加完成，避免逐格接缝）
        ctx.fillStyle = '#4a8fc8';
        ctx.fillRect(c * TILE, r * TILE, TILE, TILE);
      } else {
        drawTile(townGrid[r][c].gid, c * TILE, r * TILE);
        // 冬天：树/边框叠雪
        if (currentSeason() === 3) {
          ctx.fillStyle = 'rgba(235, 240, 248, 0.72)';
          ctx.fillRect(c * TILE, r * TILE, TILE, TILE);
        }
      }
    }

  // 1.5 池塘：整体跨格渐变 + 波纹 + 岸线（不再逐格接缝）
  {
    const pond = { c: 15, r: 6, w: 3, h: 2 };
    const px0 = pond.c * TILE, py0 = pond.r * TILE;
    const pw = pond.w * TILE, ph = pond.h * TILE;
    // 1) 湿土/浅滩过渡圈（打破直角，让水边有参差）
    ctx.fillStyle = '#9c8055';
    const sand = [];
    for (let i = 0; i < 26; i++) {
      const side = i % 4;
      let sx, sy;
      if (side === 0) { sx = px0 + ((i * 31) % pw); sy = py0 - 4; }
      else if (side === 1) { sx = px0 + ((i * 43) % pw); sy = py0 + ph - 2; }
      else if (side === 2) { sx = px0 - 4; sy = py0 + ((i * 37) % ph); }
      else { sx = px0 + pw - 2; sy = py0 + ((i * 29) % ph); }
      const w = 6 + (i % 3) * 5;
      sand.push([sx, sy, w]);
    }
    for (const [sx, sy, w] of sand) ctx.fillRect(sx, sy, w, 6);
    // 浅滩亮边（湿沙靠水一侧更亮）
    ctx.fillStyle = '#c2a878';
    for (const [sx, sy, w] of sand) ctx.fillRect(sx + 1, sy + 1, w - 2, 3);
    // 2) 水体：跨格渐变
    const g = ctx.createLinearGradient(0, py0, 0, py0 + ph);
    g.addColorStop(0, '#2f6b9e');
    g.addColorStop(0.45, '#4a8fc8');
    g.addColorStop(1, '#2a6294');
    ctx.fillStyle = g;
    ctx.fillRect(px0 + 3, py0 + 3, pw - 6, ph - 6);
    // 3) 浅水边：只在上下内侧画几段浅色（不做整圈描边）
    ctx.fillStyle = 'rgba(140,200,230,0.4)';
    for (let i = 0; i < 6; i++) ctx.fillRect(px0 + 8 + i * 22, py0 + 5, 12, 2);
    // 4) 波纹（按位置确定）
    for (let i = 0; i < 14; i++) {
      const wx = px0 + 10 + ((i * 37) % (pw - 30));
      const wy = py0 + 9 + ((i * 53) % (ph - 20));
      ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.30)' : 'rgba(255,255,255,0.16)';
      ctx.fillRect(wx, wy, 8 + (i % 3) * 3, 2);
    }
    // 5) 岸边草丛/石头（遮挡直角）
    for (const [sx, sy, w] of sand) {
      if (w > 9) {
        ctx.fillStyle = '#3f7a35';
        ctx.fillRect(sx + 2, sy - 2, 4, 6);
        ctx.fillRect(sx + 7, sy - 1, 3, 5);
      }
    }
    ctx.fillStyle = '#8a8a92';
    ctx.fillRect(px0 + pw - 26, py0 + 6, 8, 6);
    ctx.fillRect(px0 + 8, py0 + ph - 12, 7, 5);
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

  // 3. 农田（整块土地 + 连续垄线，不再是逐格栅栏）
  if (farm) {
    const fx = farm.c * TILE, fy0 = farm.r * TILE;
    const fw = farm.w * TILE, fh = farm.h * TILE;
    // 整块底土
    ctx.fillStyle = '#5a4028';
    ctx.fillRect(fx, fy0, fw, fh);
    // 格子铺土色（不描边）
    for (let r = 0; r < farm.h; r++) {
      for (let c = 0; c < farm.w; c++) {
        const t = farmTiles[r][c];
        const x = (farm.c + c) * TILE, y = (farm.r + r) * TILE;
        if (t.state === 0) continue;   // 荒地露出底土
        ctx.fillStyle = t.watered ? '#3d2a1a' : '#4a3220';
        ctx.fillRect(x, y, TILE, TILE);
      }
    }
    // 随机土壤颗粒（整块田连续，按格随机）
    for (let r = 0; r < farm.h; r++) {
      for (let c = 0; c < farm.w; c++) {
        const t = farmTiles[r][c];
        const x = (farm.c + c) * TILE, y = (farm.r + r) * TILE;
        if (t.state === 0) continue;
        const seed = (r * 37 + c * 61);
        ctx.fillStyle = 'rgba(0,0,0,0.16)';
        for (let g = 0; g < 5; g++) {
          ctx.fillRect(x + 4 + ((seed + g * 23) % (TILE - 10)), y + 4 + ((seed + g * 31) % (TILE - 10)), 2, 2);
        }
        ctx.fillStyle = 'rgba(255,255,255,0.05)';
        ctx.fillRect(x + ((seed * 3) % 40), y + ((seed * 7) % 40), 3, 2);
      }
    }
    // 连续垄线（跨格贯通，不再逐格描边）
    ctx.strokeStyle = 'rgba(0,0,0,0.28)';
    ctx.lineWidth = 2;
    for (let r = 0; r < farm.h; r++) {
      for (let i = 1; i < 3; i++) {
        const ly = fy0 + r * TILE + i * TILE / 3;
        ctx.beginPath(); ctx.moveTo(fx, ly); ctx.lineTo(fx + fw, ly); ctx.stroke();
      }
    }
    // 外框（只描一次整体边界）
    ctx.strokeStyle = 'rgba(50,32,16,0.85)';
    ctx.lineWidth = 4;
    ctx.strokeRect(fx + 2, fy0 + 2, fw - 4, fh - 4);

    // 作物
    for (let r = 0; r < farm.h; r++) {
      for (let c = 0; c < farm.w; c++) {
        const t = farmTiles[r][c];
        const x = (farm.c + c) * TILE, y = (farm.r + r) * TILE;
        const crop = CROPS[t.cropType];
        const cy = y + TILE * 0.35;
        if (t.state === 2) {
          const progress = Math.min(1, t.days / crop.days);
          const h = 6 + Math.round(progress * 10);
          const w = 3 + Math.round(progress * 3);
          const isWinter = crop.id === 'winterwheat' || crop.id === 'snowberry';
          ctx.fillStyle = isWinter ? '#a8c8e8' : '#4caf50';
          ctx.fillRect(x + TILE / 2 - w - 1, cy + 4, w, h);
          ctx.fillRect(x + TILE / 2 + 1, cy + 4, w, h);
          ctx.fillStyle = isWinter ? '#88a8c8' : '#2e7d32';
          ctx.fillRect(x + TILE / 2 - 1, cy - 2, 2, h + 4);
        } else if (t.state === 3) {
          const fy = y + TILE * 0.4;
          // 叶子
          ctx.fillStyle = '#3f9e43';
          ctx.beginPath(); ctx.ellipse(x + TILE / 2 - 8, fy + 2, 9, 5, -0.4, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.ellipse(x + TILE / 2 + 8, fy + 2, 9, 5, 0.4, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#2e7d32';
          ctx.fillRect(x + TILE / 2 - 1, fy - 10, 2, 8);
          // 果实（深色描边 + 主体 + 高光）
          ctx.fillStyle = 'rgba(0,0,0,0.4)';
          ctx.beginPath(); ctx.arc(x + TILE / 2, fy, 15.5, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = crop.color;
          ctx.beginPath(); ctx.arc(x + TILE / 2, fy, 13.5, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = 'rgba(0,0,0,0.22)';
          ctx.beginPath(); ctx.arc(x + TILE / 2 + 3, fy + 3, 9, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.6)';
          ctx.beginPath(); ctx.arc(x + TILE / 2 - 4, fy - 4, 3.5, 0, Math.PI * 2); ctx.fill();
        }
      }
    }

    // 洒水器：田块对角两个（购买后可见，放在田埂外不压作物）
    if (player.sprinkler) {
      const spots = [
        [farm.c * TILE - 24, farm.r * TILE - 24],
        [(farm.c + farm.w) * TILE + 4, (farm.r + farm.h) * TILE + 4],
      ];
      for (const [sx, sy] of spots) {
        // 土色阴影
        ctx.fillStyle = 'rgba(40,26,12,0.4)';
        ctx.fillRect(sx + 2, sy + 2, 20, 20);
        // 底座（深色金属）
        ctx.fillStyle = '#5a6068';
        ctx.fillRect(sx, sy, 20, 20);
        ctx.fillStyle = '#7d858f';
        ctx.fillRect(sx + 2, sy + 2, 16, 5);
        // 中央喷柱
        ctx.fillStyle = '#363c43';
        ctx.fillRect(sx + 8, sy + 5, 4, 10);
        // 左右喷嘴（伸出底座）
        ctx.fillStyle = '#9aa3ad';
        ctx.fillRect(sx - 3, sy + 10, 5, 3);
        ctx.fillRect(sx + 18, sy + 10, 5, 3);
        // 水弧（高对比亮蓝）
        ctx.fillStyle = '#8fdcf5';
        ctx.fillRect(sx - 4, sy + 6, 3, 3);
        ctx.fillRect(sx + 21, sy + 6, 3, 3);
        ctx.fillRect(sx + 9, sy + 1, 2, 3);
        ctx.fillStyle = 'rgba(210,245,255,0.85)';
        ctx.fillRect(sx - 1, sy + 8, 2, 2);
        ctx.fillRect(sx + 19, sy + 8, 2, 2);
      }
    }
  }

  // 3.5 鸡舍 + 鸡（购买后出现在农田右侧空地）
  if (player.chickens > 0 && farm) {
    const coopX = (farm.c + farm.w) * TILE + TILE * 0.4;
    const coopY = (farm.r + farm.h - 1) * TILE;
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.fillRect(coopX + 3, coopY + 3, 52, 40);
    ctx.fillStyle = '#8a5a30';
    ctx.fillRect(coopX, coopY, 52, 40);
    ctx.fillStyle = '#a0522d';
    ctx.beginPath();
    ctx.moveTo(coopX - 4, coopY);
    ctx.lineTo(coopX + 26, coopY - 18);
    ctx.lineTo(coopX + 56, coopY);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#5a3a20';
    ctx.fillRect(coopX + 18, coopY + 18, 16, 22);
    const n = Math.min(5, player.chickens);
    for (let i = 0; i < n; i++) {
      const gx = coopX + 4 + (i % 3) * 16;
      const gy = coopY + 44 + Math.floor(i / 3) * 12;
      ctx.fillStyle = '#fff8e8';
      ctx.beginPath(); ctx.arc(gx + 5, gy + 5, 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e8a33a';
      ctx.fillRect(gx + 9, gy + 3, 3, 2);
      ctx.fillStyle = '#d63a3a';
      ctx.fillRect(gx + 4, gy - 1, 3, 3);
      ctx.fillStyle = '#333';
      ctx.fillRect(gx + 7, gy + 3, 1, 1);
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
    if (b.type === 'shop') continue;   // 商店有墙面招牌，不再重复屋顶标签
    const label = b.type === 'smith' ? '铁匠铺' : b.type === 'house' ? '住宅' : '农田';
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
    // 夜晚：更暗的深蓝紫（22点后接近全暗）
    const a = h >= 20 ? Math.min(0.82, 0.45 + (h - 20) / 3 * 0.37) : Math.min(0.82, 0.45 + (5 - h) / 5 * 0.37);
    fill = `rgba(8, 12, 42, ${a})`;
  } else if (h >= 18) {
    // 黄昏：暖橙→深紫红过渡
    const t = (h - 18) / 2;
    fill = `rgba(${Math.round(255 - t * 90)}, ${Math.round(140 - t * 60)}, ${Math.round(30 + t * 70)}, ${0.24 + t * 0.20})`;
  }
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, W, H);
  }
  // 夜晚：建筑窗户/熔炉暖光（在暗色之上叠加）
  if (h >= 19 || h < 5) {
    if (scene === 'town') {
      for (const b of townBuildings) {
        if (b.type === 'farm') continue;
        const bx = (b.c + b.w / 2) * TILE, by = (b.r + b.h * 0.72) * TILE;
        const rg = ctx.createRadialGradient(bx, by, 2, bx, by, 42);
        rg.addColorStop(0, 'rgba(255,214,120,0.42)');
        rg.addColorStop(1, 'rgba(255,214,120,0)');
        ctx.fillStyle = rg;
        ctx.fillRect(bx - 42, by - 42, 84, 84);
      }
      // 玩家周围一圈微光，避免全黑看不清
      const pcx = player.x + player.size / 2, pcy = player.y + player.size / 2;
      const pg = ctx.createRadialGradient(pcx, pcy, 8, pcx, pcy, 90);
      pg.addColorStop(0, 'rgba(180,200,255,0.16)');
      pg.addColorStop(1, 'rgba(180,200,255,0)');
      ctx.fillStyle = pg;
      ctx.fillRect(pcx - 90, pcy - 90, 180, 180);
    }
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
  // 换层只回 25% 血（不再满血重置，让药品/走位有意义）
  player.hp = Math.min(player.maxHp, player.hp + Math.round(player.maxHp * 0.25));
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
    const hpScale = 1 + depth * 0.3;    // 近线性血量（避免深层变"血海绵"）
    const atkScale = 1 + depth * 0.16;  // 攻击成长更慢（避免玩家被秒）
    enemies.push({
      x: spot.c * TILE + (TILE - 30) / 2, y: spot.r * TILE + (TILE - 30) / 2, size: 30,
      gid: t.gid,
      speed: t.speed * (0.8 + Math.random() * 0.4),
      hp: Math.round(t.hp * hpScale * (0.8 + Math.random() * 0.4)), maxHp: 0,
      atk: Math.round(t.atk * atkScale), hitCd: 0, hurtT: 0,
    });
    enemies[enemies.length - 1].maxHp = enemies[enemies.length - 1].hp;
  }

  // Boss：每 10 层一个（保底生成，血量高、攻击受玩家生存上限约束）
  if (depth % 10 === 0) {
    const rm = rooms[rooms.length - 1];
    // 保底：findFreeSpot 失败时直接用房间中心
    const spot = findFreeSpot(rm) || { c: rm.x + (rm.w >> 1), r: rm.y + (rm.h >> 1) };
    // 攻击上限：不再卡死为玩家55%血，改为随深度成长（有威胁但可躲）
    const atk = Math.round(8 + depth * 2.2);
    enemies.push({
      x: spot.c * TILE + (TILE - 48) / 2, y: spot.r * TILE + (TILE - 48) / 2, size: 48,
      gid: 110, boss: true,   // 木乃伊作为 Boss
      speed: 3.2,   // 比玩家基础速度 3 更快，无法风筝
      hp: Math.round((60 + depth * 11) * 3), maxHp: 0,   // 约为同层杂兵 3 倍血
      atk, hitCd: 0, hurtT: 0,
    });
    enemies[enemies.length - 1].maxHp = enemies[enemies.length - 1].hp;
    bossRef = enemies[enemies.length - 1];
    toast(`⚠️ 第 ${depth} 层 Boss 出现了！`);
  } else {
    bossRef = null;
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

// 实体分离器：只处理「敌人 vs 玩家」——敌人之间允许重叠（用户要求）
function separateEntities() {
  const alive = enemies.filter(e => e.hp > 0);

  // 敌人 vs 玩家：敌人不能压在玩家身上，推出去（优先远离玩家方向，被墙挡则尝试其他方向）
  for (const e of alive) {
    const ox = Math.min(e.x + e.size, player.x + player.size) - Math.max(e.x, player.x);
    const oy = Math.min(e.y + e.size, player.y + player.size) - Math.max(e.y, player.y);
    if (ox <= 0 || oy <= 0) continue;   // 不重叠
    const ecx = e.x + e.size / 2, ecy = e.y + e.size / 2;
    const pcx = player.x + player.size / 2, pcy = player.y + player.size / 2;
    const dx = ecx - pcx, dy = ecy - pcy;
    const dist = Math.hypot(dx, dy) || 1;
    const need = Math.max(ox, oy) + 2;
    // 候选方向：远离玩家 → 四个正交方向
    const cands = [
      [dx / dist * need, dy / dist * need],
      [need, 0], [-need, 0], [0, need], [0, -need],
    ];
    let done = false;
    for (const [ex, ey] of cands) {
      const nx = e.x + ex, ny = e.y + ey;
      if (!canStand(nx, e.y, e.size) || !canStand(e.x, ny, e.size)) continue;
      // 确认推出去后不再与玩家重叠
      const nox = Math.min(nx + e.size, player.x + player.size) - Math.max(nx, player.x);
      const noy = Math.min(ny + e.size, player.y + player.size) - Math.max(ny, player.y);
      if (nox > 0 && noy > 0) continue;
      e.x = nx; e.y = ny; done = true; break;
    }
    // 完全被墙困住时的兜底：直接贴到玩家外面（忽略墙）
    if (!done) {
      e.x = e.x + (dx / dist) * need;
      e.y = e.y + (dy / dist) * need;
    }
  }
}

function updateDungeon(dt) {
  // 点击寻路（矿洞内也可点击移动/接近敌人）
  if (pendingAct) {
    const wasd = keys['w'] || keys['a'] || keys['s'] || keys['d'] ||
                 keys['arrowup'] || keys['arrowdown'] || keys['arrowleft'] || keys['arrowright'];
    if (wasd) pendingAct = null;
    else updateWalkToTarget(dt);
  } else {
    movePlayer(dt);
  }
  gameTime += dt * 4;                    // 矿洞也走时间（同样加速）
  if (gameTime >= 24 * 60) {             // 矿洞内越过午夜 → 强制入睡
    const r = sleep();
    returnToTown();
    toast(`太晚了，被送回家 · 睡到第 ${gameDay} 天`);
    return;
  }

  if (player.attackCd > 0) player.attackCd--;
  if (player.attackT > 0) player.attackT--;
  // 攻击输入缓冲：冷却结束后必定补发被吞掉的点击
  if (attackBuffer > 0 && player.attackCd <= 0 && player.energy > 0) {
    attackBuffer = 0;
    attackToward(mouseX, mouseY);
  } 
  if (keys[' '] && player.attackCd <= 0) {
    player.attackCd = 12;
    player.attackT = 10;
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
        const bx = kx / kl * 12, by = ky / kl * 12;
        if (canStand(e.x + bx, e.y, e.size)) e.x += bx;
        if (canStand(e.x, e.y + by, e.size)) e.y += by;
      }
    }
    if (hitAny) { playSound('attack'); hitStop = 6; }
    else { playSound('attack'); }   // 挥空也出声，避免"点了没反应"
  }

  for (const e of enemies) {
    if (e.hp <= 0) continue;
    if (e.hurtT > 0) e.hurtT--;
    if (e.hitCd > 0) e.hitCd--;
    const ecx = e.x + e.size / 2, ecy = e.y + e.size / 2;
    const pcx = player.x + player.size / 2, pcy = player.y + player.size / 2;
    const d = Math.hypot(pcx - ecx, pcy - ecy) || 1;
    if (e.hurtT <= 0 && d > 40) {
      // 距离 > 40px 才追，靠近了停下（保证不与玩家重叠）
      const spd = e.speed * (dt ? dt * 60 : 1);   // 帧率归一
      const ex = (pcx - ecx) / d * spd;
      const ey = (pcy - ecy) / d * spd;
      // 敌人之间允许重叠（不做相互避让）
      let moved = false;
      if (canStand(e.x + ex, e.y, e.size)) { e.x += ex; moved = true; }
      else if (canStand(e.x, e.y + ey, e.size)) { e.y += ey; moved = true; }
      // 贴墙卡死：连续多帧动不了就随机转向绕行
      if (!moved) {
        e.stuckFrames = (e.stuckFrames || 0) + 1;
        if (e.stuckFrames > 10) {
          // 先尝试绕行
          const dirs = [[e.speed, 0], [-e.speed, 0], [0, e.speed], [0, -e.speed]];
          const [dx, dy] = dirs[Math.floor(Math.random() * 4)];
          if (canStand(e.x + dx, e.y + dy, e.size)) {
            e.x += dx; e.y += dy;
          }
          e.stuckFrames = 0;
          e.stuckTotal = (e.stuckTotal || 0) + 1;
          // 卡太久（约3秒）→ 重定位到玩家附近的空地，避免玩家满地图找怪
          if (e.stuckTotal > 18) {
            for (let tries = 0; tries < 20; tries++) {
              const ang = Math.random() * Math.PI * 2;
              const rad = 90 + Math.random() * 120;
              const nx = pcx + Math.cos(ang) * rad - e.size / 2;
              const ny = pcy + Math.sin(ang) * rad - e.size / 2;
              if (canStand(nx, ny, e.size)) { e.x = nx; e.y = ny; break; }
            }
            e.stuckTotal = 0;
          }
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

  // 实体分离器：把重叠的敌人推开，且敌人不能压在玩家身上
  // （无论重叠由生成/击退/追击造成，都在这统一修正）
  separateEntities();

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

  // 楼梯：寻路移动时不自动下潜（避免点商店路过楼梯掉层），需手动走或点击
  if (!pendingAct && aabb(stairs, player)) {
    if (bossRef && bossRef.hp > 0) { playSound('error'); toast('Boss 未击败，楼梯被封印！'); player.x -= 20; }
    else { depth++; playSound('door'); genFloor(); }
  }

  // 死亡 → 回小镇（惩罚已减轻：扣 10% 金币、装备等级各降 1 级、深度回退一半）
  if (player.hp <= 0) {
    const lost = Math.floor(player.gold * 0.1);
    player.gold -= lost;
    // 装备等级各降 1（不清空，避免一次翻车全吞）
    let downgraded = 0;
    for (const slot of ['sword', 'boots', 'charm']) {
      if (player.equipN[slot] > 0) { player.equipN[slot]--; downgraded++; }
    }
    // 按剩余等级重算装备加成
    player.equips = { atk: 0, speed: 0, lifesteal: 0 };
    if (player.equipN.sword > 0) player.equips.atk = [0, 6, 9, 11][player.equipN.sword] || 0;
    if (player.equipN.boots > 0) player.equips.speed = [0, 1.5, 2.5, 3][player.equipN.boots] || 0;
    if (player.equipN.charm > 0) player.equips.lifesteal = [0, 3, 5, 6][player.equipN.charm] || 0;
    player.lastDepth = Math.max(1, Math.floor(depth / 2));   // 死亡电梯回退一半深度
    playSound('error');
    scene = 'town';
    genTown(true);
    // 先回血到 50%，再存档（避免把负血写进存档）
    player.hp = Math.round(player.maxHp * 0.5);
    saveGame();
    deathOverlay = 600;
    deathInfo = `损失 ${lost} 金币${downgraded > 0 ? ' · 装备等级各-1' : ''} · 深度回退到 ${player.lastDepth} · 复活 50% 血`;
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
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (const p of particles) {
    p.life--;
    p.y += p.vy;
    const a = Math.max(0, p.life / p.maxLife);
    ctx.globalAlpha = a;
    // 黑色描边（保证在任何底色上都看得清）
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(0,0,0,0.85)';
    ctx.strokeText(p.text, p.x, p.y);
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

  const optStartY = 224;
  const optH = 66;
  options.forEach((opt, i) => {
    const oy = optStartY + i * optH;
    const selected = i === menuIndex;
    // 高亮背景（框内留足上下内边距，副标题不压框线）
    ctx.fillStyle = selected ? 'rgba(255,215,94,0.22)' : 'rgba(255,255,255,0.05)';
    ctx.fillRect(W / 2 - 180, oy - 30, 360, 58);
    if (selected) {
      ctx.strokeStyle = '#ffd75e';
      ctx.lineWidth = 2;
      ctx.strokeRect(W / 2 - 180, oy - 30, 360, 58);
    }
    // 主选项文字
    ctx.fillStyle = selected ? '#ffd75e' : '#e0e0e0';
    ctx.font = 'bold 21px system-ui, sans-serif';
    ctx.fillText(opt.label, W / 2, oy);
    // 副标题（在主文字下方 18px，仍在框内）
    ctx.fillStyle = selected ? '#d8c98a' : '#b9c1cf';
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText(opt.sub, W / 2, oy + 18);
  });

  // 底部提示
  ctx.fillStyle = '#b9c1cf';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText('鼠标点击选择 · 或 ↑↓ 选择 + 回车确认', W / 2, optStartY + options.length * optH + 20);
  ctx.fillText('游戏内纯鼠标可玩：点地面走路 / 点建筑开会话 / 点农田种地', W / 2, optStartY + options.length * optH + 42);

  // 新游戏二次确认弹窗
  if (confirmNewGame) {
    ctx.fillStyle = 'rgba(0,0,0,0.82)';
    ctx.fillRect(0, 0, W, H);
    const cw = 440, ch = 150, cx0 = W / 2 - cw / 2, cy0 = 250;
    ctx.fillStyle = '#1e2028';
    ctx.fillRect(cx0, cy0, cw, ch);
    ctx.strokeStyle = '#ff6b6b'; ctx.lineWidth = 2;
    ctx.strokeRect(cx0, cy0, cw, ch);
    ctx.fillStyle = '#ff6b6b';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('新游戏会清空当前存档', W / 2, cy0 + 44);
    ctx.fillStyle = '#c0c6d0';
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillText('确定要重新开始吗？', W / 2, cy0 + 72);
    // 按钮
    ctx.fillStyle = 'rgba(214,58,58,0.85)';
    ctx.fillRect(W / 2 - 180, 320, 160, 46);
    ctx.fillStyle = 'rgba(70,80,100,0.85)';
    ctx.fillRect(W / 2 + 20, 320, 160, 46);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.fillText('确定重开', W / 2 - 100, 348);
    ctx.fillText('取消', W / 2 + 100, 348);
    ctx.textAlign = 'left';
  }

  ctx.textAlign = 'left';
}

function drawDeath() {
  deathOverlay--;
  ctx.fillStyle = 'rgba(0,0,0,0.85)';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#ff6b6b';
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('你死了', W / 2, H / 2 - 70);
  ctx.fillStyle = '#fff';
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillText(deathInfo, W / 2, H / 2 - 26);

  // 可点击按钮：重新下矿 / 回小镇
  const bw = 170, bh = 50, by = H / 2 + 20;
  ctx.fillStyle = 'rgba(214,58,58,0.9)';
  ctx.fillRect(W / 2 - bw - 12, by, bw, bh);
  ctx.strokeStyle = '#ff9b9b'; ctx.lineWidth = 2;
  ctx.strokeRect(W / 2 - bw - 12, by, bw, bh);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.fillText('再下矿洞 (R)', W / 2 - bw / 2 - 12, by + 32);

  ctx.fillStyle = 'rgba(70,80,100,0.9)';
  ctx.fillRect(W / 2 + 12, by, bw, bh);
  ctx.strokeStyle = '#aab2c0'; ctx.lineWidth = 2;
  ctx.strokeRect(W / 2 + 12, by, bw, bh);
  ctx.fillStyle = '#fff';
  ctx.fillText('回小镇', W / 2 + bw / 2 + 12, by + 32);

  ctx.fillStyle = '#9aa3b2';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText('点击按钮选择 · 点空白处回小镇', W / 2, H / 2 + 96);
  ctx.textAlign = 'left';
}

// 死亡结算面板的鼠标点击
function handleDeathClick(mx, my) {
  const bw = 170, bh = 50, by = H / 2 + 20;
  if (my >= by && my <= by + bh) {
    if (mx >= W / 2 - bw - 12 && mx <= W / 2 - 12) {
      // 再下矿洞
      deathOverlay = 0;
      scene = 'dungeon';
      depth = Math.max(1, player.lastDepth);
      genFloor();
      return;
    }
    if (mx >= W / 2 + 12 && mx <= W / 2 + bw + 12) {
      deathOverlay = 0;   // 回小镇
      return;
    }
  }
  deathOverlay = 0;   // 点其他位置也关闭
}

function drawPauseOverlay() {
  ctx.fillStyle = 'rgba(0,0,0,0.7)';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#ffd75e';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('暂停中', W / 2, H / 2 - 50);
  ctx.fillStyle = '#fff';
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText('点击下方按钮继续（或按 ESC）', W / 2, H / 2 - 14);
  // 可点击的继续按钮
  const bw = 200, bh = 50, bx = W / 2 - bw / 2, by = H / 2 + 16;
  ctx.fillStyle = 'rgba(70,140,90,0.92)';
  ctx.fillRect(bx, by, bw, bh);
  ctx.strokeStyle = '#7fe3a0'; ctx.lineWidth = 2;
  ctx.strokeRect(bx, by, bw, bh);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.fillText('继续游戏', W / 2, by + 32);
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
    const cost = Math.round(20 * Math.pow(1.35, player.smithN || 0));
    items = [
      { label: `强化武器（攻击+4 · 生命上限+10）`, cost, action: () => { player.atk += 4; player.maxHp += 10; player.hp = Math.min(player.maxHp, player.hp + 10); player.smithN = (player.smithN || 0) + 1; }, ok: player.gold >= cost },
    ];
    drawMenuPanel('铁匠铺', items);
  } else if (openMenu === 'house') {
    items = [
      { label: gameTime >= 16 * 60 ? '睡觉（回满体力·推进一天）' : '睡觉（需 16:00 后）', cost: null, action: () => { interactHouse(); }, ok: gameTime >= 16 * 60 && lastSleptDay !== gameDay },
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
  const panelH = 90 + items.length * itemH + 28;   // 额外留 footer 空间，避免压住最后一项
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
    ctx.fillStyle = it.ok ? '#fff' : '#9aa3b2';
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText(`${i + 1}. ${it.label}`, px + 28, iy + 26);
    ctx.textAlign = 'right';
    ctx.fillStyle = it.cost === null ? '#888' : (it.ok ? '#7fe3a0' : '#ff6b6b');
    ctx.fillText(it.cost === null ? (it.label.includes('已拥有') ? '已拥有' : '—') : `${it.cost} 金`, px + panelW - 28, iy + 26);
    ctx.textAlign = 'center';
  });
  ctx.fillStyle = '#b9c1cf';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText(title === '住宅' ? '点击选项使用 · 点面板外关闭' : '点击选项购买 · 点面板外关闭', W / 2, py + panelH - 14);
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
    ctx.fillStyle = '#b9c1cf';
    ctx.font = '12px system-ui, sans-serif';
    const seasonStr = crop.seasons.map(s => SEASONS[s]).join('/');
    ctx.fillText(`${seasonStr}季 · ${crop.days}天 · ${crop.price}金`, cx + 28, cy + 36);
    ctx.textAlign = 'center';
  });
  ctx.fillStyle = '#b9c1cf';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText('点击作物选择 · 点面板外或 ESC 关闭', W / 2, py + panelH - 14);
}

// 任务栏（右上角常驻显示当前任务进度）
function drawQuestBar() {
  // 新手引导：没有任务时显示常驻目标条（含浇水步骤，不再是 1.8 秒 toast）
  if (!player.quest) {
    if (!introShown || scene !== 'town') return;
    if (player.cropsGrown > 0) return;   // 收过作物就不再提示
    const planted = farmTiles.reduce((n, row) => n + row.filter(t => t.state >= 2).length, 0);
    const watered = farmTiles.reduce((n, row) => n + row.filter(t => t.state === 2 && t.watered).length, 0);
    const qw = 250, qh = 86, qx = W - qw - 10, qy = 56;
    ctx.fillStyle = 'rgba(20,22,30,0.92)';
    ctx.fillRect(qx, qy, qw, qh);
    ctx.strokeStyle = planted >= 3 && watered >= 3 ? '#7fe3a0' : '#ffd75e';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(qx, qy, qw, qh);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#ffd75e';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText(planted >= 3 && watered >= 3 ? '✅ 该睡觉了' : '开始游戏', qx + 10, qy + 19);
    const done1 = (n) => n >= 3 ? '✓' : '';
    ctx.fillStyle = planted >= 3 ? '#7fe3a0' : '#fff';
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText(`① 拿种子种下 3 格  ${planted}/3 ${done1(planted)}`, qx + 10, qy + 37);
    ctx.fillStyle = watered >= 3 ? '#7fe3a0' : (planted >= 3 ? '#ffd75e' : '#9aa3b2');
    ctx.fillText(`② 每格再点一下浇水 ${watered}/3 ${done1(watered)}`, qx + 10, qy + 55);
    ctx.fillStyle = gameTime >= 16 * 60 ? '#ffd75e' : '#9aa3b2';
    ctx.fillText(`③ 16 点后回住宅睡觉${gameTime >= 16 * 60 ? ' ← 现在可以' : ''}`, qx + 10, qy + 73);
    return;
  }
  const q = player.quest;
  // 矿洞里只显示"打怪"类任务；种田任务在矿洞里收起（避免误导玩家）
  if (scene === 'dungeon' && q.type !== 'kill') return;
  const progress = q.type === 'kill' ? player.kills - q.startKills : player.cropsGrown - q.startCrops;
  const pct = Math.min(1, Math.max(0, progress / q.target));
  const qw = 240, qh = 64, qx = W - qw - 10;
  // 矿洞里任务栏下移，避免盖住"返回小镇"按钮（y 52..76）
  const qy = scene === 'dungeon' ? 86 : 56;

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
    : `${q.giver}：收获 ${q.target} 个作物`;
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
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText(`金币 ${player.gold}`, 280, 14);
  // 药水按钮（可点击使用，第二行）
  ctx.fillStyle = 'rgba(127,227,160,0.18)';
  ctx.fillRect(280, 21, 68, 19);
  ctx.strokeStyle = 'rgba(127,227,160,0.7)'; ctx.lineWidth = 1;
  ctx.strokeRect(280, 21, 68, 19);
  ctx.fillStyle = '#7fe3a0';
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText(`药水 ${player.potions}`, 287, 34);
  // 食物按钮（第二行）
  ctx.fillStyle = 'rgba(255,184,107,0.18)';
  ctx.fillRect(354, 21, 76, 19);
  ctx.strokeStyle = 'rgba(255,184,107,0.7)'; ctx.lineWidth = 1;
  ctx.strokeRect(354, 21, 76, 19);
  ctx.fillStyle = '#ffb86b';
  ctx.fillText(player.meals > 0 ? `料理 ${player.meals}` : `食物 ${player.food}`, 361, 34);

  if (scene === 'dungeon') {
    ctx.fillStyle = '#9fd6ff';
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText(`第 ${depth} 层`, 380, 14);
    // 装备加成 + 槽位说明（第二行右侧区域，不与按钮重叠）
    const slots = ['sword', 'boots', 'charm'].filter(t => player.equipN[t] > 0);
    const slotNames = { sword: '剑', boots: '靴', charm: '符' };
    const eqText = `槽位${slots.length}/2 ${slots.map(s => slotNames[s] + player.equipN[s] + '级').join('·') || '空'}`;
    ctx.fillStyle = '#ffb86b';
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText(eqText, 440, 34);
    // 可点击的"返回小镇"按钮
    ctx.fillStyle = 'rgba(20,22,30,0.9)';
    ctx.fillRect(W - 112, 50, 100, 32);
    ctx.strokeStyle = '#ffd75e';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(W - 112, 50, 100, 32);
    ctx.fillStyle = '#ffd75e';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('← 返回小镇', W - 62, 70);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#b9c1cf';
    ctx.fillText('点击移动/攻击 · 右键攻击', W - 250, 14);
    // Boss 顶部血条
    if (bossRef && bossRef.hp > 0) {
      const bw = 400, bx = W / 2 - bw / 2, by = 92;
      ctx.fillStyle = 'rgba(20,10,10,0.85)';
      ctx.fillRect(bx - 4, by - 4, bw + 8, 26);
      ctx.strokeStyle = '#ff6b6b'; ctx.lineWidth = 2;
      ctx.strokeRect(bx - 4, by - 4, bw + 8, 26);
      ctx.fillStyle = '#4a1414';
      ctx.fillRect(bx, by, bw, 18);
      ctx.fillStyle = '#d63a3a';
      ctx.fillRect(bx, by, bw * Math.max(0, bossRef.hp / bossRef.maxHp), 18);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`第 ${depth} 层 BOSS  ${Math.max(0, Math.round(bossRef.hp))} / ${bossRef.maxHp}`, W / 2, by + 13);
      ctx.textAlign = 'left';
    }
  } else {
    ctx.fillStyle = '#9fd6ff';
    ctx.font = '13px system-ui, sans-serif';
    const seasonLeft = daysLeftInSeason();
    ctx.fillText(`第 ${gameDay} 天 · ${SEASONS[currentSeason()]}季 · 剩 ${seasonLeft} 天 · ${timeStr()}`, 372, 14);
    // 资源行（第二行，从 440 起，避开药水/食物按钮）
    ctx.fillStyle = '#e8d0a0';
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText(`种子 ${player.seeds}${player.chickens > 0 ? ' · 鸡' + player.chickens : ''}${player.sprinkler ? ' · 洒水器✓' : ''}${player.copperHoe ? ' · 铜锄✓' : ''}`, 440, 34);
    // 作物选择按钮（可点击，视觉上像按钮）
    ctx.fillStyle = 'rgba(255,215,94,0.18)';
    ctx.fillRect(700, 3, 120, 22);
    ctx.strokeStyle = 'rgba(255,215,94,0.7)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(700, 3, 120, 22);
    ctx.fillStyle = '#ffd75e';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillText(`作物: ${CROPS[player.cropType].name} ▾`, 707, 18);

  }

  // 处理 toast 队列
  updateToast();
  if (toastT > 0) {
    ctx.fillStyle = 'rgba(0,0,0,0.82)';
    const tw = ctx.measureText(toastMsg).width;
    ctx.fillRect(W / 2 - tw / 2 - 10, H - 52, tw + 20, 26);
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.fillText(toastMsg, W / 2, H - 39);
    // 队列中还有几条的指示
    if (toastQueue.length > 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.font = '11px system-ui, sans-serif';
      ctx.fillText(`+${toastQueue.length}`, W / 2 + tw / 2 + 22, H - 39);
      ctx.font = '13px system-ui, sans-serif';
    }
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
  updateHintText();
  updateHintText();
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
    hitStop--;   // 命中顿帧：只冻结移动/敌人，攻击冷却照常推进
    if (player.attackCd > 0) player.attackCd--;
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
    if (k === 'escape') { openMenu = null; playSound('click'); return; }
    if (openMenu === 'shop') {
      if (k === '1' && player.gold >= 15) { player.gold -= 15; player.potions++; player.seeds += 3; saveGame(); playSound('pickup'); toast('+1 药水 +3 种子'); }
      else if (k === '2' && !player.sprinkler && player.gold >= 100) { player.gold -= 100; player.sprinkler = true; saveGame(); playSound('levelup'); toast('购买洒水器'); }
      else if (k === '3' && !player.copperHoe && player.gold >= 80) { player.gold -= 80; player.copperHoe = true; saveGame(); playSound('levelup'); toast('购买铜锄头'); }
      else if (k === '4' && player.gold >= 50) { player.gold -= 50; player.chickens++; saveGame(); playSound('pickup'); toast(`购买小鸡，当前 ${player.chickens} 只`); openMenu = null; }
      else if (k === '1' || k === '2' || k === '3' || k === '4') { playSound('error'); toast('金币不足'); }
      else { playSound('error'); }
    } else if (openMenu === 'smith') {
      const cost = Math.round(20 * Math.pow(1.35, player.smithN || 0));
      if (k === '1' && player.gold >= cost) { player.gold -= cost; player.atk += 4; player.maxHp += 10; player.hp = Math.min(player.maxHp, player.hp + 10); player.smithN = (player.smithN || 0) + 1; saveGame(); playSound('levelup'); toast(`攻击 +4 · 生命上限 +10`); }
      else { playSound('error'); }
    } else if (openMenu === 'crop') {
      if (k >= '1' && k <= '6') { player.cropType = Number(k) - 1; playSound('click'); toast(`选中 ${CROPS[player.cropType].name}`); openMenu = null; }
      else { playSound('error'); }
    } else if (openMenu === 'house') {
      if (k === '1') { interactHouse(); openMenu = null; }
      else if (k === '2') { if (player.food >= 3) { player.food -= 3; player.meals++; saveGame(); playSound('pickup'); toast('做出一道料理 +1'); openMenu = null; } else { playSound('error'); toast('食物不足（需 3）'); } }
      else { playSound('error'); }
    }
    return;
  }
  if (k === 'escape') { gamePaused = !gamePaused; playSound('click'); return; }   // ESC 暂停/继续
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
  if (k === 'r' && scene === 'dungeon') { if (bossRef && bossRef.hp > 0) { toast('Boss 未击败，无法撤离！'); } else { returnToTown(); playSound('door'); } }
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
    const optStartY = 224, optH = 66;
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

  // 死亡结算层：拦截所有点击（只走死亡面板逻辑）
  if (deathOverlay > 0) { handleDeathClick(mouseX, mouseY); return; }

  // 暂停层：点击"继续游戏"按钮恢复
  if (gamePaused) {
    const bw = 200, bh = 50, bx = W / 2 - bw / 2, by = H / 2 + 16;
    if (mouseX >= bx && mouseX <= bx + bw && mouseY >= by && mouseY <= by + bh) {
      gamePaused = false; playSound('click');
    }
    return;
  }

  // 矿洞：右键按住连续攻击（左键是点击移动/点怪攻击）
  if (scene === 'dungeon' && e.button === 2) {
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

  // 死亡结算面板：鼠标可点按钮
  if (deathOverlay > 0 && scene === 'town') {
    handleDeathClick(mouseX, mouseY);
    return;
  }

  // HUD 顶栏：药水/食物按钮（城镇与矿洞通用，战斗中也能点）
  if (mouseY <= 46) {
    if (e.button === 0 && mouseX >= 280 && mouseX <= 348) {
      if (player.potions <= 0) { playSound('error'); toast('没有药水'); return; }
      if (player.hp >= player.maxHp) { playSound('error'); toast('血量已满，先留着'); return; }
      player.potions--; player.hp = Math.min(player.maxHp, player.hp + Math.round(player.maxHp * 0.4));
      playSound('pickup'); toast('喝下药水，恢复生命'); saveGame();
      return;
    }
    if (e.button === 0 && mouseX >= 354 && mouseX <= 430) {
      if (player.energy >= player.maxEnergy && player.hp >= player.maxHp) { playSound('error'); toast('体力和血量都满了，先留着'); return; }
      if (player.meals > 0) {
        player.meals--; player.energy = Math.min(player.maxEnergy, player.energy + 40); player.hp = Math.min(player.maxHp, player.hp + 30);
        playSound('pickup'); toast('吃料理（+40体力 +30血）'); saveGame();
      } else if (player.food > 0) {
        player.food--; player.energy = Math.min(player.maxEnergy, player.energy + 12); player.hp = Math.min(player.maxHp, player.hp + 20);
        playSound('pickup'); toast('吃食物（+12体力 +20血）'); saveGame();
      } else { playSound('error'); toast('没有食物了'); }
      return;
    }
    // 城镇的作物按钮
    if (e.button === 0 && scene === 'town' && mouseX >= 700 && mouseX <= 820) {
      openMenu = 'crop'; playSound('click'); return;
    }
    return;   // 其他 HUD 区域吞掉，不当成点地面
  }

  // 游戏内
  if (scene === 'dungeon') {
    if (e.button === 0 || e.button === 2) {
      // 点右上角"返回小镇"按钮
      if (e.button === 0 && mouseX >= W - 112 && mouseX <= W - 12 && mouseY >= 50 && mouseY <= 82) {
        if (bossRef && bossRef.hp > 0) { playSound('error'); toast('Boss 未击败，无法撤离！'); return; }
        returnToTown(); playSound('door'); return;
      }
      // 左键点敌人 → 攻击（太远则自动贴近后攻击）；左键点空地 → 走过去；右键 → 朝鼠标攻击
      if (e.button === 0) {
        // 点怪判定：扩大热区 16px，且取最近的怪（避免点偏就变走路）
        let hitE = null, hitDist = 1e9;
        for (const en of enemies) {
          if (en.hp <= 0) continue;
          const pad = 16;
          if (mouseX >= en.x - pad && mouseX <= en.x + en.size + pad &&
              mouseY >= en.y - pad && mouseY <= en.y + en.size + pad) {
            const d = Math.hypot((en.x + en.size / 2) - mouseX, (en.y + en.size / 2) - mouseY);
            if (d < hitDist) { hitDist = d; hitE = en; }
          }
        }
        const pcx = player.x + player.size / 2, pcy = player.y + player.size / 2;
        if (hitE) {
          const d = Math.hypot((hitE.x + hitE.size / 2) - pcx, (hitE.y + hitE.size / 2) - pcy);
          if (d <= 70) { attackToward(hitE.x + hitE.size / 2, hitE.y + hitE.size / 2); }
          else {
            // 自动贴近后攻击（不静默变成走路）
            pendingAct = { kind: 'attackEnemy', tx: hitE.x + hitE.size / 2, ty: hitE.y + hitE.size / 2, data: { ref: hitE }, label: '敌人' };
            toast('前往敌人…');
          }
          return;
        }
        // 点楼梯 → 走过去下楼（目标取楼梯中心，到达半径放宽）
        if (Math.hypot(mouseX - (stairs.x + stairs.size / 2), mouseY - (stairs.y + stairs.size / 2)) <= 34) {
          walkToAndAct('stairs', stairs.x + stairs.size / 2, stairs.y + stairs.size / 2, {}, '楼梯');
          return;
        }
        // 点空地/岩壁：吸附到最近可走格再走过去
        let tx = mouseX, ty = mouseY;
        const tc = Math.floor(mouseX / TILE), tr = Math.floor(mouseY / TILE);
        if (!map[tr] || map[tr][tc] !== 1) {
          let best = null, bestD = 1e9;
          for (let rr = Math.max(0, tr - 3); rr <= Math.min(ROWS - 1, tr + 3); rr++) {
            for (let cc = Math.max(0, tc - 3); cc <= Math.min(COLS - 1, tc + 3); cc++) {
              if (map[rr][cc] !== 1) continue;
              const dd = Math.hypot(cc - tc, rr - tr);
              if (dd < bestD) { bestD = dd; best = { c: cc, r: rr }; }
            }
          }
          if (best) { tx = best.c * TILE + TILE / 2; ty = best.r * TILE + TILE / 2; }
        }
        pendingAct = { kind: 'move', tx, ty, data: {}, label: '' };
        return;
      }
      attackToward(mouseX, mouseY);   // 右键：朝鼠标攻击
    }
  } else if (scene === 'town' && introShown) {
    if (e.button === 0) handleTownClick(mouseX, mouseY);
  }
});

// ============ 点击寻路：点击目标 → 自动走过去 → 到达后执行动作 ============
// pendingAct = { kind, tx, ty, data }  tx/ty 是目标点（格子中心）
function handleTownClick(mx, my) {
  const cc = Math.floor(mx / TILE), rr = Math.floor(my / TILE);
  // HUD 顶栏点击已在 mousedown 里统一处理，这里直接忽略顶栏区域
  if (my <= 46) return;

  // 1) 建筑
  for (const b of townBuildings) {
    if (b.type === 'farm') continue;
    const bx = b.c * TILE, by = b.r * TILE, bw = b.w * TILE, bh = b.h * TILE;
    if (mx >= bx - 8 && mx <= bx + bw + 8 && my >= by - 8 && my <= by + bh + 8) {
      walkToAndAct('building', (b.c + b.w / 2) * TILE, (b.r + b.h) * TILE + TILE * 0.6, { type: b.type }, b.type === 'smith' ? '铁匠铺' : b.type === 'shop' ? '商店' : '住宅');
      return;
    }
  }
  // 2) NPC
  for (const npc of NPCS) {
    const nx = npc.c * TILE, ny = npc.r * TILE;
    if (mx >= nx && mx <= nx + TILE && my >= ny && my <= ny + TILE) {
      walkToAndAct('npc', nx + TILE / 2, ny + TILE, { npc }, npc.name);
      return;
    }
  }
  // 3) 农田格子
  const farm = townBuildings.find(b => b.type === 'farm');
  if (farm && cc >= farm.c && cc < farm.c + farm.w && rr >= farm.r && rr < farm.r + farm.h) {
    walkToAndAct('farm', cc * TILE + TILE / 2, rr * TILE + TILE / 2, { r: rr - farm.r, c: cc - farm.c }, '农田');
    return;
  }
  // 4) 采集物
  for (let i = forageables.length - 1; i >= 0; i--) {
    const f = forageables[i];
    const fx = f.c * TILE, fy = f.r * TILE;
    if (mx >= fx && mx <= fx + TILE && my >= fy && my <= fy + TILE) {
      walkToAndAct('forage', fx + TILE / 2, fy + TILE / 2, { index: i }, f.name);
      return;
    }
  }
  // 5) 池塘（钓鱼）
  if (townGrid[rr] && townGrid[rr][cc] && townGrid[rr][cc].gid === 'pond') {
    // 站到池塘相邻的可走格
    const spot = findAdjacentWalkable(cc, rr);
    if (spot) walkToAndAct('fish', spot.x, spot.y, {}, '池塘');
    return;
  }
  // 6) 矿洞入口
  const ex = entrance.c * TILE, ey = entrance.r * TILE;
  if (mx >= ex - 8 && mx <= ex + TILE + 8 && my >= ey - 8 && my <= ey + TILE + 8) {
    walkToAndAct('entrance', ex + TILE / 2, ey + TILE / 2, {}, '矿洞入口');
    return;
  }
  // 7) 点空地：走过去（纯移动，不执行动作）
  const spot = findNearestWalkable(cc, rr);
  if (spot) {
    pendingAct = { kind: 'move', tx: spot.x, ty: spot.y, data: {}, label: '' };
  }
}

// 找可走的相邻格（用于池塘这种不可走目标）
function findAdjacentWalkable(c, r) {
  const dirs = [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]];
  for (const [dc, dr] of dirs) {
    const nc = c + dc, nr = r + dr;
    if (nc < 0 || nr < 0 || nc >= COLS || nr >= ROWS) continue;
    if (!townGrid[nr][nc].walk) continue;
    return { x: nc * TILE + TILE / 2, y: nr * TILE + TILE / 2 };
  }
  return null;
}

// 找最近的可行走点（点空地/不可走点时用）
function findNearestWalkable(c, r) {
  if (c >= 0 && r >= 0 && c < COLS && r < ROWS && townGrid[r][c].walk) {
    return { x: c * TILE + TILE / 2, y: r * TILE + TILE / 2 };
  }
  for (let rad = 1; rad <= 4; rad++) {
    for (let dr = -rad; dr <= rad; dr++) {
      for (let dc = -rad; dc <= rad; dc++) {
        const nc = c + dc, nr = r + dr;
        if (nc < 0 || nr < 0 || nc >= COLS || nr >= ROWS) continue;
        if (townGrid[nr][nc].walk) return { x: nc * TILE + TILE / 2, y: nr * TILE + TILE / 2 };
      }
    }
  }
  return null;
}

// 设定"走到目标后执行"的动作
function walkToAndAct(kind, tx, ty, data, label) {
  const act = { kind, tx, ty, data, label };
  // 同一目标重复点击 → 直接入队（连击/连点场景）
  const sameTarget = pendingAct &&
    Math.hypot(pendingAct.tx - tx, pendingAct.ty - ty) < TILE * 0.6;
  if (sameTarget && actQueue.length < 4) { actQueue.push(act); return; }

  // 不同目标：清空旧队列，立即以新目标为准（避免被旧动作卡住）
  actQueue = [];
  pendingAct = null;

  const pcx = player.x + player.size / 2, pcy = player.y + player.size / 2;
  const dist = Math.hypot(tx - pcx, ty - pcy);
  // 已经在范围内（1.2 格）→ 立即执行
  if (dist <= TILE * 1.2) {
    executeAct(act);
    return;
  }
  pendingAct = act;
  toast(`前往${label}…`);
}

// 动作完成后启动队列里的下一个（连续执行，直到需要走路为止）
function startNextAct() {
  while (actQueue.length > 0) {
    const next = actQueue.shift();
    const pcx = player.x + player.size / 2, pcy = player.y + player.size / 2;
    if (Math.hypot(next.tx - pcx, next.ty - pcy) <= TILE * 1.2) {
      executeAct(next);      // 已在范围内 → 立即执行，继续处理队列
      continue;
    }
    pendingAct = next;       // 需要走过去
    return;
  }
}

// 执行动作
function executeAct(act) {
  const { kind, data } = act;
  if (kind === 'building') {
    if (data.type === 'smith') openMenu = 'smith';
    else if (data.type === 'shop') openMenu = 'shop';
    else if (data.type === 'house') openMenu = 'house';
    playSound('click');   // 开菜单有音效
  } else if (kind === 'npc') {
    npcInteract(data.npc);
  } else if (kind === 'farm') {
    interactFarmTile(data.r, data.c);
  } else if (kind === 'forage') {
    const f = forageables[data.index];
    if (!f) return;
    if (f.give === 'food') { player.food++; toast(`采集 ${f.name} +1 食物`); }
    else if (f.type === 'ore') { player.gold += 12; toast(`采集 ${f.name} +12 金币`); }
    else { player.gold += 6; toast(`采集 ${f.name} +6 金币`); }
    player.collected++;
    checkAchievements();
    forageables.splice(data.index, 1);
    saveGame(); playSound('pickup');
  } else if (kind === 'fish') {
    fish();
  } else if (kind === 'entrance') {
    playSound('door');
    enterDungeon();
  } else if (kind === 'stairs') {
    if (bossRef && bossRef.hp > 0) { playSound('error'); toast('Boss 未击败，楼梯被封印！'); }
    else { depth++; playSound('door'); genFloor(); }
  } else if (kind === 'attackEnemy') {
    const en = data.ref;
    if (en && en.hp > 0) {
      attackToward(en.x + en.size / 2, en.y + en.size / 2);
      // 自动连击：目标还活着且仍有攻击缓冲就继续追击攻击
      const pcx = player.x + player.size / 2, pcy = player.y + player.size / 2;
      const d = Math.hypot((en.x + en.size / 2) - pcx, (en.y + en.size / 2) - pcy);
      if (d > 70) pendingAct = { kind: 'attackEnemy', tx: en.x + en.size / 2, ty: en.y + en.size / 2, data: { ref: en }, label: '敌人' };
    }
  }
}

// 每帧处理"走向目标"（小镇内）
// ============ BFS 寻路（小镇与矿洞共用）============
// 返回格子路径 [{c,r},...]（不含起点），无路则 null
function findPath(sc, sr, tc, tr) {
  const walkable = (c, r) => {
    if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return false;
    if (scene === 'town') return townGrid[r][c].walk;
    return map[r][c] === 1;
  };
  if (!walkable(tc, tr)) return null;
  if (sc === tc && sr === tr) return [];
  const key = (c, r) => c + ',' + r;
  const prev = new Map();
  const seen = new Set([key(sc, sr)]);
  const queue = [[sc, sr]];
  const dirs = [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  let found = false;
  while (queue.length) {
    const [c, r] = queue.shift();
    if (c === tc && r === tr) { found = true; break; }
    for (const [dc, dr] of dirs) {
      const nc = c + dc, nr = r + dr;
      if (!walkable(nc, nr) || seen.has(key(nc, nr))) continue;
      // 斜向必须两侧都可走，避免穿墙角
      if (dc && dr && (!walkable(c + dc, r) || !walkable(c, r + dr))) continue;
      seen.add(key(nc, nr));
      prev.set(key(nc, nr), [c, r]);
      queue.push([nc, nr]);
    }
  }
  if (!found) return null;
  const path = [];
  let cur = [tc, tr];
  while (!(cur[0] === sc && cur[1] === sr)) {
    path.push({ c: cur[0], r: cur[1] });
    cur = prev.get(key(cur[0], cur[1]));
    if (!cur) return null;
  }
  return path.reverse();
}

function updateWalkToTarget(dt) {
  if (!pendingAct) return;
  const pcx = player.x + player.size / 2, pcy = player.y + player.size / 2;
  const sc = Math.floor(pcx / TILE), sr = Math.floor(pcy / TILE);

  // 首次：用 BFS 算路径
  if (!pendingAct.path) {
    const tc = Math.floor(pendingAct.tx / TILE), tr = Math.floor(pendingAct.ty / TILE);
    const path = findPath(sc, sr, tc, tr);
    if (path === null) {
      // 无路：直接尝试直线靠近一点，再给提示
      pendingAct = null;
      toast('过不去，点近一点的地方走');
      startNextAct();
      return;
    }
    pendingAct.path = path;
    pendingAct.pathIdx = 0;
  }

  // 沿路径走
  const path = pendingAct.path;
  let target;
  if (pendingAct.pathIdx < path.length) {
    const node = path[pendingAct.pathIdx];
    target = { x: node.c * TILE + TILE / 2, y: node.r * TILE + TILE / 2 };
    // 到当前节点附近就前进到下一个
    if (Math.hypot(target.x - pcx, target.y - pcy) < TILE * 0.55) {
      pendingAct.pathIdx++;
      return;
    }
  } else {
    target = { x: pendingAct.tx, y: pendingAct.ty };
    if (Math.hypot(target.x - pcx, target.y - pcy) <= TILE * 1.0) {
      const act = pendingAct;
      pendingAct = null;
      if (act.kind !== 'move') executeAct(act);
      startNextAct();   // 队列里还有动作就继续
      return;
    }
  }

  const dx = target.x - pcx, dy = target.y - pcy;
  const dist = Math.hypot(dx, dy) || 1;
  const sp = (player.speed + player.equips.speed) * (dt ? dt * 60 : 1);   // 与 WASD 同源速度
  const nx = player.x + (dx / dist) * sp;
  const ny = player.y + (dy / dist) * sp;
  let movedAny = false;
  if (canStand(nx, player.y, player.size)) { player.x = nx; movedAny = true; }
  if (canStand(player.x, ny, player.size)) { player.y = ny; movedAny = true; }
  if (!movedAny) { pendingAct = null; toast('被挡住了，点旁边绕一下'); startNextAct(); }
}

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
      // 完成：先清空任务再存档（否则存档里仍是已完成任务，可重复领奖）
      player.gold += q.reward;
      player.quest = null;
      saveGame();
      toast(`完成委托！${npc.name} 奖励你 ${q.reward} 金币`);
    } else {
      toast(`${npc.name}：还差 ${q.target - progress} 个（${progress}/${q.target}）`);
    }
    return;
  }
  // 给新任务
  if (isGranny) {
    const target = 2 + Math.floor(player.cropsGrown / 3);
    player.quest = { giver: npc.name, type: 'grow', target, reward: 30 + target * 5, startCrops: player.cropsGrown };
    toast(`村民阿婆：帮我收获 ${target} 个作物，报酬 ${player.quest.reward} 金币`);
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
    saveGame(); playSound('click'); toast(`已锄地（-${hoeCost}体力）→ 再点一次播种`);
  } else if (t.state === 1 && player.seeds > 0) {
    const crop = CROPS[player.cropType];
    if (!crop.seasons.includes(currentSeason())) { playSound('error'); toast(`当前是${SEASONS[currentSeason()]}季，不能种 ${crop.name}（点HUD作物按钮换种）`); return; }
    // 成熟期预警：本季剩余天数不足以成熟
    if (daysLeftInSeason() <= crop.days) {
      playSound('error');
      toast(`本季只剩 ${daysLeftInSeason()} 天，${crop.name} 需 ${crop.days} 天才能成熟，会枯萎！`);
      return;
    }
    player.seeds--; t.state = 2; t.cropType = player.cropType; t.days = 0; t.watered = false;
    player.energy = Math.max(0, player.energy - 3); saveGame(); playSound('click');
    toast(`已播种 ${crop.name}（${crop.days}天成熟）→ 再点一次浇水`);
  } else if (t.state === 1) { playSound('error'); toast('没有种子了（去商店买）'); }
  else if (t.state === 2 && !t.watered) { t.watered = true; player.energy = Math.max(0, player.energy - 2); saveGame(); playSound('click'); toast('已浇水（-2体力），睡觉后生长'); }
  else if (t.state === 2) { playSound('error'); toast('已浇过水，等明天继续'); }
  else if (t.state === 3) {
    const crop = CROPS[t.cropType];
    t.state = 0; t.watered = false;
    player.gold += crop.price; player.food++; if (Math.random() < 0.35) player.seeds++;
    player.cropsGrown++;
    checkAchievements();
    saveGame(); playSound('pickup'); toast(`收获 ${crop.name} +${crop.price}金币`);
  }
}

// 主菜单鼠标点击
function handleMainMenuClick(mx, my) {
  // 二次确认弹窗：新游戏会清档
  if (confirmNewGame) {
    // 确定（左）/ 取消（右）
    if (my >= 320 && my <= 366) {
      if (mx >= W / 2 - 180 && mx <= W / 2 - 20) { confirmNewGame = false; resetGame(); introShown = true; genTown(); }
      else if (mx >= W / 2 + 20 && mx <= W / 2 + 180) { confirmNewGame = false; }
    }
    return;
  }
  const hasSave = !!localStorage.getItem('townMine_save');
  const optCount = hasSave ? 3 : 2;
  const optStartY = 224, optH = 66;
  for (let i = 0; i < optCount; i++) {
    const oy = optStartY + i * optH;
    if (mx >= W / 2 - 180 && mx <= W / 2 + 180 && my >= oy - 30 && my <= oy - 30 + optH - 8) {
      menuIndex = i;
      const opt = hasSave ? i : i + 1;
      playSound('click'); if (opt === 0) { introShown = true; loadGame(); genTown(); toast('欢迎回来！点农田继续经营，或点矿洞入口下矿'); }
      else if (opt === 1) {
        // 有存档 → 弹确认；没存档 → 直接开始
        if (hasSave) { confirmNewGame = true; playSound('click'); }
        else { resetGame(); introShown = true; genTown(); toast('先种下 3 格种子并浇水，16 点后回住宅睡觉推进一天'); }
      }
      else { musicMuted = !musicMuted; applyMusicMute(); playSound('click'); }
      return;
    }
  }
}

// 菜单鼠标点击（shop/smith/crop）
function handleMenuClick(mx, my, button) {
  if (button !== 0) return;   // 只处理左键
  if (openMenu === 'shop') {
    const panelW = 460, itemH = 52, panelH = 90 + 4 * itemH + 28;
    const px = W / 2 - panelW / 2, py = H / 2 - panelH / 2;
    for (let i = 0; i < 4; i++) {
      const iy = py + 80 + i * itemH;
      if (mx >= px + 12 && mx <= px + panelW - 12 && my >= iy && my <= iy + itemH - 8) {
        if (i === 0 && player.gold >= 15) { player.gold -= 15; player.potions++; player.seeds += 3; saveGame(); playSound('pickup'); toast('+1 药水 +3 种子'); }
        else if (i === 1 && !player.sprinkler && player.gold >= 100) { player.gold -= 100; player.sprinkler = true; saveGame(); playSound('levelup'); toast('购买洒水器'); }
        else if (i === 2 && !player.copperHoe && player.gold >= 80) { player.gold -= 80; player.copperHoe = true; saveGame(); playSound('levelup'); toast('购买铜锄头'); }
        else if (i === 3 && player.gold >= 50) { player.gold -= 50; player.chickens++; saveGame(); playSound('pickup'); toast(`购买小鸡，当前 ${player.chickens} 只`); }
        else { playSound('error'); toast('金币不足'); }
        return;
      }
    }
    if (mx < px || mx > px + panelW || my < py || my > py + panelH) { openMenu = null; playSound('click'); return; }
  } else if (openMenu === 'smith') {
    const panelW = 460, itemH = 52, panelH = 90 + 1 * itemH + 28;
    const px = W / 2 - panelW / 2, py = H / 2 - panelH / 2;
    const iy = py + 80;
    if (mx >= px + 12 && mx <= px + panelW - 12 && my >= iy && my <= iy + itemH - 8) {
      const cost = Math.round(20 * Math.pow(1.35, player.smithN || 0));
      if (player.gold >= cost) { player.gold -= cost; player.atk += 4; player.maxHp += 10; player.hp = Math.min(player.maxHp, player.hp + 10); player.smithN = (player.smithN || 0) + 1; saveGame(); playSound('levelup'); toast(`攻击 +4 · 生命上限 +10`); openMenu = null; }
      else { playSound('error'); toast('金币不足'); }
    } else if (mx < px || mx > px + panelW || my < py || my > py + panelH) {
      openMenu = null; return;   // 点面板外关闭
    }
  } else if (openMenu === 'house') {
    const panelW = 460, itemH = 52, panelH = 90 + 2 * itemH + 28;
    const px = W / 2 - panelW / 2, py = H / 2 - panelH / 2;
    for (let i = 0; i < 2; i++) {
      const iy = py + 80 + i * itemH;
      if (mx >= px + 12 && mx <= px + panelW - 12 && my >= iy && my <= iy + itemH - 8) {
        if (i === 0) { interactHouse(); openMenu = null; }
        else if (i === 1) { if (player.food >= 3) { player.food -= 3; player.meals++; saveGame(); playSound('pickup'); toast('做出一道料理 +1'); openMenu = null; } else { playSound('error'); toast('食物不足（需 3）'); } }
        return;
      }
    }
    // 点击面板外关闭菜单
    if (mx < px || mx > px + panelW || my < py || my > py + panelH) { openMenu = null; playSound('click'); return; }
  } else if (openMenu === 'crop') {
    const panelW = 500, panelH = 228;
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
    if (mx < px || mx > px + panelW || my < py || my > py + panelH) { openMenu = null; playSound('click'); return; }
  }
}

// 住宅交互（睡觉，独立函数供鼠标点击调用）
function interactHouse() {
  if (lastSleptDay === gameDay) { playSound('error'); toast('今天已经睡过了'); return; }
  if (gameTime < 16 * 60) { playSound('error'); toast('还没到傍晚（16:00后），先去种田或下矿吧'); return; }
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
  if (player.attackCd > 0) {
    // 冷却中：排队下一次攻击（最多缓冲 3 次，连点不丢）
    if (attackBuffer < 3) attackBuffer++;
    return;
  }
  player.attackCd = 12;   // 攻击间隔缩短到 12 帧（约 200ms），连点更跟手
  player.attackT = 10;
  // 攻击不耗体力，也不受体力限制（体力只用于农活）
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
      const bx = kx / kl * 12, by = ky / kl * 12;
      if (canStand(e.x + bx, e.y, e.size)) e.x += bx;
      if (canStand(e.x, e.y + by, e.size)) e.y += by;
    }
  }
  // 无论命中与否都有挥刀音效（避免"点了没反应"）
  playSound('attack');
  if (hitAny) hitStop = 4;
}

// 底部提示条按场景切换
function updateHintText() {
  const el = document.getElementById('hint');
  if (!el) return;
  el.textContent = scene === 'dungeon'
    ? '点击地面移动 · 点击怪物攻击 · 右键朝鼠标攻击 · 右上角返回小镇'
    : '点击：地面走路 · 建筑开菜单 · 农田锄地/播种/浇水 · 采集物 · 池塘钓鱼 · NPC 对话 · 矿洞入口';
}

// ============ 启动 ============
let loaded = 0;
function onSheetLoad() { if (++loaded === 3) { genTown(); startBGM(); loop(); } }
dungeonSheet.onload = onSheetLoad;
townSheet.onload = onSheetLoad;
characterSheet.onload = onSheetLoad;
