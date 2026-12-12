// =========================================================
// 1. 定数・マスターデータ定義
// =========================================================
const BOARD_SIZE = 21;
const CENTER_POS = 10; // 0〜20のど真ん中 (10, 10)
const CELL_PX = 64;    // CSSの --cell-size と一致
const ROUTE_FLOORS = 5; // 0〜3層: 最大3分岐、4層: 最終ボス

// Firebase Realtime Database 設定（asia-southeast1 リージョン）
const FIREBASE_CONFIG = {
  apiKey: "AIzaSyA7pmdyHHsXp4k3JsLatvhNKncJGBCaim4",
  authDomain: "hack-and-tactics-5d43b.firebaseapp.com",
  databaseURL: "https://hack-and-tactics-5d43b-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "hack-and-tactics-5d43b",
  storageBucket: "hack-and-tactics-5d43b.firebasestorage.app",
  messagingSenderId: "268560727458",
  appId: "1:268560727458:web:43613913360294ca6a46fb"
};

// サウンドエフェクト（SE）定義（./se/ フォルダ）
const SE_PATHS = {
  enemyAttack: "./se/punch.mp3",
  allyAttack: "./se/Slash.mp3",
  enemyMove: "./se/enemy_footsteps.mp3",
  allyMove: "./se/footsteps.mp3",
  heal: "./se/Cure.mp3"
};

// BGM定義（./bgm/ フォルダ・音量50%）
const BGM_VOLUME = 0.5;
const MOB_BGM_PATH = "./bgm/mob.mp3";
const BOSS_BGM_PATHS = {
  titan: "./bgm/Boss1.mp3",
  reaper: "./bgm/Boss2.mp3",
  dragon: "./bgm/Boss3.mp3"
};

const seAudioCache = {};
let currentBgmAudio = null;
let pendingBgmSrc = null;

function initSeAudio() {
  Object.entries(SE_PATHS).forEach(([key, path]) => {
    const audio = new Audio(path);
    audio.preload = "auto";
    seAudioCache[key] = audio;
  });
}

function playSe(key, volume = 0.7) {
  const baseAudio = seAudioCache[key];
  if (!baseAudio) return;
  try {
    const instance = baseAudio.cloneNode();
    instance.volume = volume;
    const playPromise = instance.play();
    if (playPromise && typeof playPromise.catch === "function") {
      playPromise.catch(() => {});
    }
  } catch (_) {}
}

function playBgmTrack(src) {
  if (!src) return;
  if (currentBgmAudio && pendingBgmSrc === src && !currentBgmAudio.paused) {
    return;
  }
  stopBgm();
  const audio = new Audio(src);
  audio.loop = true;
  audio.volume = BGM_VOLUME;
  currentBgmAudio = audio;
  pendingBgmSrc = src;

  try {
    const playPromise = audio.play();
    if (playPromise && typeof playPromise.catch === "function") {
      playPromise.catch(() => {});
    }
  } catch (_) {}
}

function playBossBgm(bossId) {
  const src = BOSS_BGM_PATHS[bossId] || BOSS_BGM_PATHS.titan;
  playBgmTrack(src);
}

function playMobBgm() {
  playBgmTrack(MOB_BGM_PATH);
}

function resumePendingBgmIfNeeded() {
  if (!pendingBgmSrc || state.isGameOver) return;
  if (!currentBgmAudio) {
    playBgmTrack(pendingBgmSrc);
    return;
  }
  if (currentBgmAudio.paused) {
    currentBgmAudio.volume = BGM_VOLUME;
    const playPromise = currentBgmAudio.play();
    if (playPromise && typeof playPromise.catch === "function") {
      playPromise.catch(() => {});
    }
  }
}

function stopBgm() {
  pendingBgmSrc = null;
  if (currentBgmAudio) {
    try {
      currentBgmAudio.pause();
      currentBgmAudio.currentTime = 0;
    } catch (_) {}
    currentBgmAudio = null;
  }
}

// キャラクタータイプ定義（resource/ フォルダの画像を割り当て）
const CHARACTER_TYPES = [
  {
    id: "balance",
    name: "ヴァルキリー (バランス型)",
    role: "バランス型",
    hp: 100,
    atk: 15,
    def: 5,
    color: "#3b82f6",
    short: "バ",
    image: "./resource/01_valkyrie.png",
    passiveDesc: "移動カードの移動範囲を+1マス延長"
  },
  {
    id: "attacker",
    name: "ブレイド (攻撃型)",
    role: "攻撃型",
    hp: 75,
    atk: 24,
    def: 2,
    color: "#ef4444",
    short: "攻",
    image: "./resource/02_blade.png",
    passiveDesc: "攻撃力が高く、攻撃カードの射程+1マス延長"
  },
  {
    id: "defender",
    name: "イージス (防御型)",
    role: "防御型",
    hp: 140,
    atk: 10,
    def: 10,
    color: "#10b981",
    short: "防",
    image: "./resource/03_aegis.png",
    passiveDesc: "高耐久＆毎ターン終了時にHPを8自動回復"
  },
  {
    id: "special",
    name: "アルカナ (特殊型)",
    role: "特殊型",
    hp: 85,
    atk: 13,
    def: 4,
    color: "#8b5cf6",
    short: "特",
    image: "./resource/04_arcana.png",
    passiveDesc: "カード使用時にランダム効果(HP+5/攻+3/防+3/無)＆手札枚数分引直し"
  }
];

// ボス定義（5層目の最終ボス・3種類）
const BOSS_TYPES = [
  {
    id: "titan",
    name: "鉄壁の巨神兵ギガース",
    baseHp: 850,
    atk: 22,
    def: 6,
    aiType: "aggressive",
    doomInterval: 5,
    doomType: "global_quake",
    image: "./resource/01_gigas.png",
    desc: "近い獲物を徹底的に狙う。5ターン毎に全体地震攻撃。(道中: スライム / ロック)"
  },
  {
    id: "reaper",
    name: "影刈りの死神タナトス",
    baseHp: 740,
    atk: 26,
    def: 3,
    aiType: "finisher",
    doomInterval: 4,
    doomType: "seal_cells",
    image: "./resource/02_thanatos.png",
    desc: "弱ったプレイヤーを優先して狙う。4ターン毎に盤面マスを封印。(道中: スライム / ゴースト)"
  },
  {
    id: "dragon",
    name: "災厄の古竜バハムート",
    baseHp: 950,
    atk: 24,
    def: 5,
    aiType: "tactical",
    doomInterval: 5,
    doomType: "cross_blast",
    image: "./resource/03_bahamut.png",
    desc: "補充時に移動カードを必ず1枚手札に加え、広範囲ブレスを放つ。(道中: スライム / リザード)"
  }
];

function offsetsAll7x7(filterFn = () => true) {
  const list = [];
  for (let dy = -3; dy <= 3; dy++) {
    for (let dx = -3; dx <= 3; dx++) {
      if (filterFn(dx, dy)) list.push([dx, dy]);
    }
  }
  return list;
}

const isOutsideBoss3x3 = (dx, dy) => !(Math.abs(dx) <= 1 && Math.abs(dy) <= 1);
const isOuterRing3 = (dx, dy) => Math.abs(dx) === 3 || Math.abs(dy) === 3;
const isCorner3 = (dx, dy) => Math.abs(dx) === 3 && Math.abs(dy) === 3;

const ROAR_7X7 = offsetsAll7x7((dx, dy) => !(dx === 0 && dy === 0));
const OUTER_RING_NO_CORNERS_7X7 = offsetsAll7x7((dx, dy) => isOuterRing3(dx, dy) && !isCorner3(dx, dy));
const NOVA_CORNERS_7X7 = [[-3, -2], [-2, -3], [2, -3], [3, -2], [-3, 2], [-2, 3], [2, 3], [3, 2]];
const STORM_7X7 = [...NOVA_CORNERS_7X7, [-3, -3], [3, -3], [-3, 3], [3, 3]];
const QUAKE_OUTER_2 = offsetsAll7x7((dx, dy) => Math.max(Math.abs(dx), Math.abs(dy)) === 2);
const DIAG_BLADE_OUTER = offsetsAll7x7((dx, dy) => isOutsideBoss3x3(dx, dy) && Math.abs(dx) === Math.abs(dy));

// 雑魚・イベント用カードプール
const MINION_CARD_POOL = {
  mm_cross1: { id: "mm_cross1", name: "粘液四方跳ね", type: "move", power: 0, offsets: [[0, -1], [0, 1], [-1, 0], [1, 0]] },
  mm_diag1: { id: "mm_diag1", name: "ぷるん斜め跳ね", type: "move", power: 0, offsets: [[-1, -1], [1, -1], [-1, 1], [1, 1]] },
  mm_all1: { id: "mm_all1", name: "岩石ころがり", type: "move", power: 0, offsets: [[-1,-1],[0,-1],[1,-1],[-1,0],[1,0],[-1,1],[0,1],[1,1]] },
  mm_diag_all: { id: "mm_diag_all", name: "岩塊斜め突進", type: "move", power: 0, offsets: [[-1, -1], [-2, -2], [1, -1], [2, -2], [-1, 1], [-2, 2], [1, 1], [2, 2]] },
  mm_cross_dash: { id: "mm_cross_dash", name: "十字疾走", type: "move", power: 0, offsets: [[0, -1], [0, -2], [0, 1], [0, 2], [-1, 0], [-2, 0], [1, 0], [2, 0]] },
  mm_high_fb: { id: "mm_high_fb", name: "蜥蜴の縦駆け", type: "move", power: 0, offsets: [[0, -1], [0, -2], [0, 1], [0, 2]] },
  mm_high_lr: { id: "mm_high_lr", name: "蜥蜴の横駆け", type: "move", power: 0, offsets: [[-1, 0], [-2, 0], [1, 0], [2, 0]] },
  mm_warp: { id: "mm_warp", name: "霊体浮遊移動", type: "move", power: 0, offsets: ROAR_7X7 },
  mm_knight_all: { id: "mm_knight_all", name: "亡霊の奇襲跳び", type: "move", power: 0, offsets: [[-1, -2], [1, -2], [-1, 2], [1, 2], [-2, -1], [-2, 1], [2, -1], [2, 1]] },
  mm_blink: { id: "mm_blink", name: "怨念の八方瞬間移動", type: "move", power: 0, offsets: [[0,-2],[0,2],[-2,0],[2,0],[-2,-2],[2,-2],[-2,2],[2,2]] },
  mm_robot_scan: { id: "mm_robot_scan", name: "単眼サーボ移動", type: "move", power: 0, offsets: [[0,-2],[0,2],[-2,0],[2,0],[-1,-1],[1,-1],[-1,1],[1,1]] },

  ma_cross1: { id: "ma_cross1", name: "粘液十字アタック", type: "attack", power: 6, offsets: [[0, -2], [0, 2], [-2, 0], [2, 0]] },
  ma_diag1: { id: "ma_diag1", name: "ぷるんX斬り", type: "attack", power: 6, offsets: [[-2, -2], [2, -2], [-2, 2], [2, 2]] },
  ma_rock_cross: { id: "ma_rock_cross", name: "岩砕き十字撃", type: "attack", power: 8, offsets: [[0, -2], [0, 2], [-2, 0], [2, 0]] },
  ma_rock_diag: { id: "ma_rock_diag", name: "岩砕きX字撃", type: "attack", power: 8, offsets: [[-2, -2], [2, -2], [-2, 2], [2, 2]] },
  ma_dash_strike: { id: "ma_dash_strike", name: "落石突進撃", type: "attack", power: 9, offsets: [[0, -3], [0, 3], [-3, 0], [3, 0]] },
  ma_corner_bomb: { id: "ma_corner_bomb", name: "四隅礫弾", type: "attack", power: 8, offsets: [[-3, -3], [3, -3], [-3, 3], [3, 3]] },
  ma_ghost_cross: { id: "ma_ghost_cross", name: "鬼火十字撃", type: "attack", power: 7, offsets: [[0, -2], [0, 2], [-2, 0], [2, 0]] },
  ma_ghost_diag: { id: "ma_ghost_diag", name: "鬼火X字撃", type: "attack", power: 7, offsets: [[-2, -2], [2, -2], [-2, 2], [2, 2]] },
  ma_knight_hit: { id: "ma_knight_hit", name: "怪奇八方撃", type: "attack", power: 8, offsets: [[-2, -3], [2, -3], [-2, 3], [2, 3], [-3, -2], [-3, 2], [3, -2], [3, 2]] },
  ma_ring: { id: "ma_ring", name: "霊気外周波", type: "attack", power: 7, offsets: [[0, -3], [0, 3], [-3, 0], [3, 0], [-3, -3], [3, -3], [-3, 3], [3, 3]] },
  ma_lance: { id: "ma_lance", name: "蜥蜴の突槍", type: "attack", power: 7, offsets: [[0, -2], [0, -3], [0, 2], [0, 3], [-2, 0], [-3, 0], [2, 0], [3, 0]] },
  ma_x_long: { id: "ma_x_long", name: "蜥蜴の尾車輪", type: "attack", power: 8, offsets: [[-2, -2], [-3, -3], [2, -2], [3, -3], [-2, 2], [-3, 3], [2, 2], [3, 3]] },
  ma_lizard_cross: { id: "ma_lizard_cross", name: "牙十字斬り", type: "attack", power: 8, offsets: [[0, -2], [0, 2], [-2, 0], [2, 0]] },
  ma_lizard_diag: { id: "ma_lizard_diag", name: "牙X字斬り", type: "attack", power: 8, offsets: [[-2, -2], [2, -2], [-2, 2], [2, 2]] },
  ma_spin: { id: "ma_spin", name: "鱗粉周囲薙ぎ", type: "attack", power: 9, offsets: QUAKE_OUTER_2 },
  ma_robot_laser: { id: "ma_robot_laser", name: "単眼レーザー", type: "attack", power: 9, offsets: [[0, -2], [0, -3], [0, 2], [0, 3], [-2, 0], [-3, 0], [2, 0], [3, 0]] },
  ma_robot_shock: { id: "ma_robot_shock", name: "電磁パルス波", type: "attack", power: 8, offsets: QUAKE_OUTER_2 }
};

// 5層以外（1〜4層）に登場する雑魚・イベントモンスター定義
const MONSTER_TYPES = {
  slime: {
    id: "slime",
    name: "スライム",
    category: "minion",
    baseHp: 220,
    atk: 11,
    def: 1,
    aiType: "aggressive",
    doomInterval: 5,
    doomType: "none",
    image: "./resource/01_green_slime.png",
    desc: "四方/斜めステップと十字/X字攻撃を使う小型スライム。",
    deckSpec: [
      { cardId: "mm_cross1", count: 6 },
      { cardId: "mm_diag1", count: 6 },
      { cardId: "ma_cross1", count: 6 },
      { cardId: "ma_diag1", count: 6 }
    ]
  },
  rock: {
    id: "rock",
    name: "ロック",
    category: "minion",
    baseHp: 350,
    atk: 16,
    def: 4,
    aiType: "aggressive",
    doomInterval: 5,
    doomType: "none",
    image: "./resource/02_rock_monster.png",
    desc: "重厚な岩石モンスター。十字疾走や斜め疾走で迫る。",
    deckSpec: [
      { cardId: "mm_cross1", count: 4 },
      { cardId: "mm_diag1", count: 4 },
      { cardId: "mm_all1", count: 4 },
      { cardId: "mm_diag_all", count: 3 },
      { cardId: "mm_cross_dash", count: 3 },
      { cardId: "ma_rock_cross", count: 5 },
      { cardId: "ma_rock_diag", count: 5 },
      { cardId: "ma_dash_strike", count: 4 },
      { cardId: "ma_corner_bomb", count: 3 }
    ]
  },
  ghost: {
    id: "ghost",
    name: "ゴースト",
    category: "minion",
    baseHp: 260,
    atk: 14,
    def: 2,
    aiType: "finisher",
    doomInterval: 4,
    doomType: "none",
    image: "./resource/03_ghost.png",
    desc: "転移や桂馬跳び・八方跳躍で翻弄する霊体。",
    deckSpec: [
      { cardId: "mm_warp", count: 4 },
      { cardId: "mm_knight_all", count: 4 },
      { cardId: "mm_all1", count: 4 },
      { cardId: "mm_blink", count: 4 },
      { cardId: "ma_ghost_cross", count: 4 },
      { cardId: "ma_ghost_diag", count: 4 },
      { cardId: "ma_knight_hit", count: 4 },
      { cardId: "ma_ring", count: 4 }
    ]
  },
  lizard: {
    id: "lizard",
    name: "リザード",
    category: "minion",
    baseHp: 310,
    atk: 15,
    def: 3,
    aiType: "tactical",
    doomInterval: 5,
    doomType: "none",
    image: "./resource/04_spear_lizard.png",
    desc: "縦横駆け・十字/斜め疾走と長射程の槍・円舞攻撃を操る。",
    deckSpec: [
      { cardId: "mm_high_fb", count: 4 },
      { cardId: "mm_high_lr", count: 4 },
      { cardId: "mm_all1", count: 4 },
      { cardId: "mm_diag_all", count: 4 },
      { cardId: "mm_cross_dash", count: 4 },
      { cardId: "ma_lance", count: 4 },
      { cardId: "ma_x_long", count: 4 },
      { cardId: "ma_lizard_cross", count: 4 },
      { cardId: "ma_lizard_diag", count: 4 },
      { cardId: "ma_spin", count: 4 }
    ]
  },
  robot: {
    id: "robot",
    name: "ひとつめロボット",
    category: "event_enemy",
    baseHp: 280,
    atk: 13,
    def: 3,
    aiType: "aggressive",
    doomInterval: 5,
    doomType: "none",
    image: "./resource/05_one_eye_robot.png",
    desc: "？イベントで起動する単眼防衛ユニット。",
    deckSpec: [
      { cardId: "mm_robot_scan", count: 7 },
      { cardId: "mm_cross_dash", count: 5 },
      { cardId: "ma_robot_laser", count: 8 },
      { cardId: "ma_robot_shock", count: 8 }
    ]
  }
};

// 強敵戦（elite）専用の見た目・名称オーバーライド
const ELITE_MONSTER_VARIANTS = {
  slime: {
    name: "キングスライム",
    image: "./resource/01_slime_leader.png"
  },
  rock: {
    name: "マグマゴーレム",
    image: "./resource/02_rock_leader.png"
  },
  ghost: {
    name: "ファントムロード",
    image: "./resource/03_ghost_leader.png"
  },
  lizard: {
    name: "リザードジェネラル",
    image: "./resource/04_spear_lizard_leader.png"
  }
};

// ボスごとの雑魚出現テーブル（5層以外はここからのみ抽選）
const BOSS_MINION_POOL = {
  titan: ["slime", "rock"],
  reaper: ["slime", "ghost"],
  dragon: ["slime", "lizard"]
};

const NODE_META = {
  battle: { label: "戦闘", icon: "💀", sub: "雑魚戦" },
  elite: { label: "強敵戦", icon: "🔥", sub: "強化雑魚戦" },
  rest: { label: "休憩所", icon: "🏕️", sub: "生存者HP35%回復" },
  event: { label: "？イベント", icon: "❓", sub: "ひとつめロボット等" },
  boss: { label: "5層ボス", icon: "👹", sub: "最終ボス決戦" }
};

// プレイヤー用カードマスター（Nは能力なし / R・SRは手札干渉・バフデバフ・必殺の能力あり）
const PLAYER_CARD_TEMPLATES = [
  // --- 移動カード ---
  { id: "pm_cross1", name: "四方ステップ", type: "move", rarity: "N", power: 0, offsets: [[0, -1], [0, 1], [-1, 0], [1, 0]] },
  { id: "pm_diag1", name: "斜めステップ", type: "move", rarity: "N", power: 0, offsets: [[-1, -1], [1, -1], [-1, 1], [1, 1]] },
  { id: "pm_high_fb", name: "高速ステップ(縦)", type: "move", rarity: "N", power: 0, offsets: [[0, -1], [0, -2], [0, 1], [0, 2]] },
  { id: "pm_high_lr", name: "高速ステップ(横)", type: "move", rarity: "N", power: 0, offsets: [[-1, 0], [-2, 0], [1, 0], [2, 0]] },
  { id: "pm_all1", name: "全周囲フットワーク", type: "move", rarity: "N", power: 0, offsets: [[-1,-1],[0,-1],[1,-1],[-1,0],[1,0],[-1,1],[0,1],[1,1]] },

  { id: "pm_high_cross", name: "高速ステップ(十字)", type: "move", rarity: "R", power: 0, offsets: [[0, -1], [0, -2], [0, 1], [0, 2], [-1, 0], [-2, 0], [1, 0], [2, 0]], effectType: "move_draw1", desc: "移動後1枚ドロー" },
  { id: "pm_dash", name: "強襲ダッシュ", type: "move", rarity: "R", power: 0, offsets: [[0, -2], [0, 2], [-2, 0], [2, 0]], effectType: "move_draw1", desc: "移動後1枚ドロー" },
  { id: "pm_diag2", name: "斜め二段跳び", type: "move", rarity: "R", power: 0, offsets: [[-2, -2], [2, -2], [-2, 2], [2, 2]], effectType: "blood_charge", desc: "HP-5消費/攻撃+12" },
  { id: "pm_diag_all", name: "斜め疾走", type: "move", rarity: "R", power: 0, offsets: [[-1, -1], [-2, -2], [1, -1], [2, -2], [-1, 1], [-2, 2], [1, 1], [2, 2]], effectType: "move_def4", desc: "移動後、防御+4" },

  { id: "pm_knight_all", name: "桂馬跳び(前後左右)", type: "move", rarity: "SR", power: 0, offsets: [[-1, -2], [1, -2], [-1, 2], [1, 2], [-2, -1], [-2, 1], [2, -1], [2, 1]], effectType: "swap_one_card", desc: "移動後、味方と手札1枚交換" },
  { id: "pm_blink", name: "縮地・八方跳躍", type: "move", rarity: "SR", power: 0, offsets: [[0,-2],[0,2],[-2,0],[2,0],[-2,-2],[2,-2],[-2,2],[2,2]], effectType: "party_aura", desc: "移動後、味方全体攻防+4" },

  // --- 攻撃カード ---
  { id: "pa_spin", name: "旋風円舞(周囲)", type: "attack", rarity: "N", power: 32, offsets: [[-1,-1],[0,-1],[1,-1],[-1,0],[1,0],[-1,1],[0,1],[1,1]] },
  { id: "pa_cross1", name: "十字一閃", type: "attack", rarity: "N", power: 30, offsets: [[0, -1], [0, 1], [-1, 0], [1, 0]] },
  { id: "pa_diag1", name: "X字クロス斬り", type: "attack", rarity: "N", power: 28, offsets: [[-1, -1], [1, -1], [-1, 1], [1, 1]] },
  { id: "pa_lance", name: "四方ロングスピア", type: "attack", rarity: "N", power: 16, offsets: [[0, -1], [0, -2], [0, 1], [0, 2], [-1, 0], [-2, 0], [1, 0], [2, 0]] },
  { id: "pa_ring", name: "外周衝撃波", type: "attack", rarity: "N", power: 17, offsets: [[0, -2], [0, 2], [-2, 0], [2, 0], [-2, -2], [2, -2], [-2, 2], [2, 2]] },

  { id: "pa_x_long", name: "交差大車輪", type: "attack", rarity: "R", power: 25, offsets: [[-1, -1], [-2, -2], [1, -1], [2, -2], [-1, 1], [-2, 2], [1, 1], [2, 2]], effectType: "apply_poison", desc: "毒付与(3T継続ダメ)" },
  { id: "pa_knight_hit", name: "桂馬八方撃", type: "attack", rarity: "R", power: 22, offsets: [[-1, -2], [1, -2], [-1, 2], [1, 2], [-2, -1], [-2, 1], [2, -1], [2, 1]], effectType: "debuff_atk", desc: "敵攻撃力-5(2T)" },
  { id: "pa_dash_strike", name: "強襲ダッシュ撃", type: "attack", rarity: "R", power: 26, offsets: [[0, -2], [0, 2], [-2, 0], [2, 0]], effectType: "shred_def", desc: "敵防御力-2(永続)" },
  { id: "pr_rush_slash", name: "突進薙ぎ払い", type: "attack", rarity: "R", power: 23, offsets: [[-1, -2], [0, -2], [1, -2], [-1, 2], [0, 2], [1, 2], [-2, -1], [-2, 0], [-2, 1], [2, -1], [2, 0], [2, 1]], effectType: "hit_and_buff", desc: "命中時、自身攻撃+4" },

  { id: "pa_corner_bomb", name: "四隅極大魔弾", type: "attack", rarity: "SR", power: 30, offsets: [[-2, -2], [2, -2], [-2, 2], [2, 2]], effectType: "discard_all_burst", desc: "全手札破棄×10追加ダメ" },
  { id: "psr_flash_cross", name: "閃光十字斬", type: "attack", rarity: "SR", power: 38, offsets: [[0, -1], [0, -2], [0, 1], [0, 2], [-1, 0], [-2, 0], [1, 0], [2, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]], effectType: "grand_debuff", desc: "敵攻-6/防-3/毒付与" },
  { id: "psr_volt_leap", name: "次元跳躍・雷撃", type: "attack", rarity: "SR", power: 34, offsets: [[-2, -2], [2, -2], [-2, 2], [2, 2], [-1, -2], [1, -2], [-1, 2], [1, 2]], effectType: "strip_enemy_card", desc: "敵の手札1枚破棄" },
  { id: "psr_last_stand", name: "背水の滅殺剣", type: "attack", rarity: "SR", power: 35, offsets: [[0, -2], [0, 2], [-2, 0], [2, 0]], effectType: "half_hp_sacrifice", desc: "現在HP半減分を追加ダメ" },

  // --- 補助・回復カード（すべてR以上・固有能力あり） ---
  { id: "pr_rally_call", name: "戦術号令・気合", type: "heal", rarity: "R", power: 0, offsets: [], effectType: "rally_all", healAmount: 15, buffAtk: 3, desc: "全体HP+15/攻+3" },
  { id: "pr_iron_stance", name: "鉄壁の構え", type: "heal", rarity: "R", power: 0, offsets: [], effectType: "iron_stance", healAmount: 10, buffDef: 6, desc: "味方HP+10/防+6" },
  { id: "pr_hand_swap_all", name: "戦術共有シフト", type: "heal", rarity: "R", power: 0, offsets: [], effectType: "swap_full_hand", desc: "味方と全手札交換+1枚引" },
  { id: "psr_seal_enemy_atk", name: "封魔の呪縛陣", type: "heal", rarity: "SR", power: 0, offsets: [], effectType: "seal_enemy_hand", desc: "敵の攻撃札1枚封印+1引" },
  { id: "psr_forbidden_might", name: "禁断の剛力", type: "heal", rarity: "SR", power: 0, offsets: [], effectType: "forbidden_might", selfCostHp: 15, buffAtk: 12, desc: "HP-15/攻+12/攻撃札サーチ" },
  { id: "ph_full_heal", name: "完全治癒の秘薬", type: "heal", rarity: "SR", power: 0, offsets: [], effectType: "full_heal", desc: "対象味方のHP全回復" }
];

// 初期デッキ仕様（全32枚）
const STARTER_DECK_SPEC = [
  // 移動（15枚）
  { cardId: "pm_cross1", count: 4 },
  { cardId: "pm_diag1", count: 4 },
  { cardId: "pm_high_fb", count: 2 },
  { cardId: "pm_high_lr", count: 2 },
  { cardId: "pm_all1", count: 3 },
  // 攻撃（15枚）
  { cardId: "pa_cross1", count: 4 },
  { cardId: "pa_diag1", count: 4 },
  { cardId: "pa_spin", count: 3 },
  { cardId: "pa_lance", count: 2 },
  { cardId: "pa_ring", count: 2 },
  // 回復（2枚）
  { cardId: "ph_full_heal", count: 2 }
];

// ボス共通カードマスター（7x7グリッド・中央3x3基準、全20種）
const ENEMY_CARD_TEMPLATES = [
  { id: "em_step", name: "巨体の歩み", type: "move", power: 0, offsets: [[0, -1], [0, -2], [0, 1], [0, 2], [-1, 0], [-2, 0], [1, 0], [2, 0]] },
  { id: "em_dash", name: "強襲ダッシュ", type: "move", power: 0, offsets: [[0,-2],[0,2],[-2,0],[2,0],[-2,-2],[2,-2],[-2,2],[2,2]] },
  { id: "em_diag", name: "斜め跳躍", type: "move", power: 0, offsets: [[-1, -1], [-2, -2], [1, -1], [2, -2], [-1, 1], [-2, 2], [1, 1], [2, 2]] },
  { id: "em_warp", name: "空間転移", type: "move", power: 0, offsets: ROAR_7X7 },
  { id: "em_advance", name: "威圧前進", type: "move", power: 0, offsets: offsetsAll7x7((_, dy) => dy === 2) },
  { id: "em_retreat", name: "戦術後退", type: "move", power: 0, offsets: offsetsAll7x7((_, dy) => dy === -2) },

  { id: "ea_quake1", name: "周囲粉砕", type: "attack", power: 18, offsets: QUAKE_OUTER_2 },
  { id: "ea_row_h", name: "横薙ぎ衝撃波", type: "attack", power: 20, offsets: offsetsAll7x7((dx, dy) => Math.abs(dx) >= 2 && Math.abs(dy) <= 1) },
  { id: "ea_col_v", name: "縦裂きブレス", type: "attack", power: 20, offsets: offsetsAll7x7((dx, dy) => Math.abs(dy) >= 2 && Math.abs(dx) <= 1) },
  { id: "ea_cross", name: "十字殲滅砲", type: "attack", power: 22, offsets: OUTER_RING_NO_CORNERS_7X7 },
  { id: "ea_diag", name: "四隅の呪縛", type: "attack", power: 19, offsets: DIAG_BLADE_OUTER },
  { id: "ea_south", name: "前方薙ぎ払い", type: "attack", power: 21, offsets: offsetsAll7x7((dx, dy) => isOutsideBoss3x3(dx, dy) && dy >= 2) },
  { id: "ea_north", name: "後方迎撃尾", type: "attack", power: 21, offsets: offsetsAll7x7((dx, dy) => isOutsideBoss3x3(dx, dy) && dy <= -2) },
  { id: "ea_east", name: "右翼強襲", type: "attack", power: 21, offsets: offsetsAll7x7((dx, dy) => isOutsideBoss3x3(dx, dy) && dx >= 2) },
  { id: "ea_west", name: "左翼強襲", type: "attack", power: 21, offsets: offsetsAll7x7((dx, dy) => isOutsideBoss3x3(dx, dy) && dx <= -2) },
  { id: "ea_meteor", name: "メテオフォール", type: "attack", power: 24, offsets: [[-3, -3], [0, -3], [3, -3], [-3, 0], [3, 0], [-3, 3], [0, 3], [3, 3]] },
  { id: "ea_nova", name: "暗黒波動", type: "attack", power: 17, offsets: NOVA_CORNERS_7X7 },
  { id: "ea_crush", name: "重圧スタンプ", type: "attack", power: 23, offsets: offsetsAll7x7((dx, dy) => (Math.abs(dx) >= 2 && Math.abs(dy) <= 1) || (Math.abs(dy) >= 2 && Math.abs(dx) <= 1)) },
  { id: "ea_storm", name: "暴風域", type: "attack", power: 18, offsets: STORM_7X7 },
  { id: "ea_roar", name: "覇王の咆哮", type: "attack", power: 16, offsets: offsetsAll7x7((dx, dy) => isOutsideBoss3x3(dx, dy)) }
];

// ボス固有カード（各ボス2種・計6種）
const BOSS_EXCLUSIVE_CARDS = {
  titan: [
    {
      id: "eb_titan_fortress",
      name: "巨神の岩壁",
      type: "move",
      power: 0,
      offsets: [[0, -2], [0, 2], [-2, 0], [2, 0]],
      bossEffect: "titan_def_up",
      defBuff: 6,
      defBuffTurns: 2,
      desc: "移動+防御+6(2T)"
    },
    {
      id: "eb_titan_aegis_slam",
      name: "剛体粉砕撃",
      type: "attack",
      power: 20,
      offsets: QUAKE_OUTER_2,
      bossEffect: "titan_def_up",
      defBuff: 5,
      defBuffTurns: 2,
      desc: "防御+5(2T)"
    }
  ],
  reaper: [
    {
      id: "eb_reaper_curse",
      name: "死神の呪詛波動",
      type: "attack",
      power: 15,
      offsets: OUTER_RING_NO_CORNERS_7X7,
      bossEffect: "reaper_dot",
      dotRatio: 0.12,
      dotTurns: 3,
      dotLabel: "呪詛毒",
      desc: "呪詛毒(3T/最大HP12%)"
    },
    {
      id: "eb_reaper_soul_reap",
      name: "魂刈りの大鎌",
      type: "attack",
      power: 18,
      offsets: DIAG_BLADE_OUTER,
      bossEffect: "reaper_dot",
      dotRatio: 0.1,
      dotTurns: 2,
      dotLabel: "蝕魂",
      desc: "蝕魂(2T/最大HP10%)"
    }
  ],
  dragon: [
    {
      id: "eb_dragon_cataclysm",
      name: "滅竜の劫火",
      type: "attack",
      power: 34,
      offsets: [[0, -3], [0, 3], [-3, 0], [3, 0], [-3, -3], [3, -3], [-3, 3], [3, 3]],
      bossEffect: null,
      desc: "高威力ブレス"
    },
    {
      id: "eb_dragon_annihilate",
      name: "終末の業火撃",
      type: "attack",
      power: 38,
      offsets: QUAKE_OUTER_2,
      bossEffect: null,
      desc: "超重火炎撃"
    }
  ]
};

// ボスデッキ構成（各カード2〜3枚＋固有2〜3枚、合計53〜54枚・同一カード最大3枚）
const BOSS_COMMON_BALANCED_COUNTS = {
  em_step: 3,
  em_dash: 3,
  em_diag: 2,
  em_warp: 2,
  em_advance: 3,
  em_retreat: 2,
  ea_quake1: 3,
  ea_row_h: 2,
  ea_col_v: 2,
  ea_cross: 3,
  ea_diag: 2,
  ea_south: 2,
  ea_north: 2,
  ea_east: 2,
  ea_west: 2,
  ea_meteor: 3,
  ea_nova: 2,
  ea_crush: 3,
  ea_storm: 2,
  ea_roar: 3
};

const BOSS_DECK_PROFILES = {
  titan: {
    counts: {
      ...BOSS_COMMON_BALANCED_COUNTS,
      eb_titan_fortress: 3,
      eb_titan_aegis_slam: 3
    }
  },
  reaper: {
    counts: {
      ...BOSS_COMMON_BALANCED_COUNTS,
      eb_reaper_curse: 3,
      eb_reaper_soul_reap: 2
    }
  },
  dragon: {
    counts: {
      ...BOSS_COMMON_BALANCED_COUNTS,
      eb_dragon_cataclysm: 3,
      eb_dragon_annihilate: 3
    }
  }
};

const ALL_ENEMY_CARD_LOOKUP = {};
ENEMY_CARD_TEMPLATES.forEach(t => { ALL_ENEMY_CARD_LOOKUP[t.id] = t; });
Object.values(MINION_CARD_POOL).forEach(t => { ALL_ENEMY_CARD_LOOKUP[t.id] = t; });
Object.values(BOSS_EXCLUSIVE_CARDS).flat().forEach(t => { ALL_ENEMY_CARD_LOOKUP[t.id] = t; });

// =========================================================
// 2. ゲーム状態管理 & Firebase マルチプレイ状態
// =========================================================
const state = {
  mode: "solo", // "solo" or "multi"
  multiSeatIndex: 0, // 0: プレイヤー1(南), 1: プレイヤー2(東), 2: プレイヤー3(西)
  selectedBossId: "titan",
  selectedCharIds: [],
  screenMode: "map", // "map" or "battle"
  routeMap: [], // 各階層のノード配列 [{ id, floor, index, type, enemyId, nextIds }]
  currentFloor: -1, // -1: 0層選択前, 0..4: 現在位置の階層
  currentNodeId: null,
  visitedNodeIds: [],
  activeNodeType: "boss",

  turn: 1,
  phase: "player", // "player" or "boss"
  activePlayerIndex: 0,
  selectedCardIndex: null,
  hoveredBossCard: null,
  usedSpecialRedraw: false,
  isAnimating: false,
  isGameOver: false,

  players: [],
  boss: null,
  playerDeck: [],
  playerDiscard: [],
  bossDeck: [],
  bossDiscard: [],
  sealedCells: new Map(),
  lastAttackFlash: null,
  lastAppliedFlashId: null,
  rewardPacks: null,
  pendingLocalLogs: [],

  zoom: 0.6,
  panX: 0,
  panY: 0,
  isDragging: false,
  dragStartX: 0,
  dragStartY: 0
};

const mp = {
  online: false,
  roomId: null,
  isHost: false,
  clientId: "client_" + Math.random().toString(36).slice(2, 10),
  db: null,
  roomRef: null,
  processedActionIds: new Set(),
  isProcessingQueue: false,
  roomSeats: {},
  routePins: {} // { 1: "f2_n0", 2: "f3_n1" }
};

const rewardState = {
  active: false,
  packs: null
};

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

// 表記ゆれ防止用ヘルパー（seatIndex: 0..2）
function formatSeatLabel(seatIndex, style = "p") {
  const safeIdx = Math.max(0, Number(seatIndex) || 0);
  if (style === "player") return `プレイヤー${safeIdx + 1}`;
  return `P${safeIdx + 1}`;
}

// 報酬状態の保持を一元管理するヘルパー
function setRewardState(active, packs = null) {
  const normalizedPacks = normalizeRewardPacks(packs);
  rewardState.active = Boolean(active);
  rewardState.packs = normalizedPacks;
  state.rewardPacks = normalizedPacks;
}

function clearRewardState() {
  setRewardState(false, null);
}

function appendLogEntryToDom(message) {
  const targets = [
    document.getElementById("battle-log"),
    document.getElementById("route-battle-log")
  ];
  targets.forEach(logEl => {
    if (!logEl) return;
    const item = document.createElement("div");
    item.className = "log-entry";
    item.textContent = message;
    logEl.prepend(item);
    logEl.scrollTop = 0;
  });
}

function addLog(message, options = {}) {
  const { isLocalGuest = false } = options;
  appendLogEntryToDom(message);
  if (mp.online && !mp.isHost && isLocalGuest) {
    state.pendingLocalLogs.push(message);
  }
}

function renderMergedLogs(remoteLogs) {
  const baseLogs = Array.isArray(remoteLogs) ? remoteLogs.map(String) : [];
  const baseSet = new Set(baseLogs);
  state.pendingLocalLogs = (state.pendingLocalLogs || []).filter(msg => !baseSet.has(msg));
  const mergedChronological = [...baseLogs, ...state.pendingLocalLogs];

  const targets = [
    document.getElementById("battle-log"),
    document.getElementById("route-battle-log")
  ];
  targets.forEach(logEl => {
    if (!logEl) return;
    logEl.innerHTML = "";
    [...mergedChronological].reverse().forEach(msg => {
      const item = document.createElement("div");
      item.className = "log-entry";
      item.textContent = msg;
      logEl.appendChild(item);
    });
  });
}

// =========================================================
// 3. Firebase 同期ヘルパー
// =========================================================
function initFirebaseIfConfigured() {
  if (!window.firebase || !FIREBASE_CONFIG.databaseURL) {
    return false;
  }
  if (!firebase.apps.length) {
    firebase.initializeApp(FIREBASE_CONFIG);
  }
  mp.db = firebase.database();
  return true;
}

function detachFirebaseRoom() {
  if (mp.roomRef) {
    mp.roomRef.off();
    mp.roomRef = null;
  }
  mp.online = false;
  mp.roomId = null;
  mp.isHost = false;
  mp.roomSeats = {};
  mp.routePins = {};
  mp.processedActionIds.clear();
  mp.isProcessingQueue = false;
  state.pendingLocalLogs = [];
  clearRewardState();
}

function normalizeCardData(card) {
  if (!card || typeof card !== "object") return null;
  let offsets = Array.isArray(card.offsets) ? card.offsets : null;
  let tpl = null;

  if (card.id) {
    tpl =
      PLAYER_CARD_TEMPLATES.find(t => t.id === card.id) ||
      ALL_ENEMY_CARD_LOOKUP[card.id] ||
      null;
    if (!offsets && tpl) {
      offsets = tpl.offsets;
    }
  }

  const normalizedOffsets = Array.isArray(offsets)
    ? offsets
        .map(item => {
          if (Array.isArray(item) && item.length >= 2) {
            return [Number(item[0]), Number(item[1])];
          }
          if (item && typeof item === "object" && "0" in item && "1" in item) {
            return [Number(item["0"]), Number(item["1"])];
          }
          return null;
        })
        .filter(pair => Array.isArray(pair) && !Number.isNaN(pair[0]) && !Number.isNaN(pair[1]))
    : [];

  return {
    ...(tpl || {}),
    ...card,
    rarity: card.rarity || tpl?.rarity || "N",
    power: Number(card.power ?? tpl?.power ?? 0),
    offsets: normalizedOffsets
  };
}

function normalizeCardArray(cardsData) {
  if (!cardsData) return [];
  const arr = Array.isArray(cardsData) ? cardsData : Object.values(cardsData);
  return arr.map(normalizeCardData).filter(Boolean);
}

function normalizeRewardPacks(packsData) {
  if (!packsData) return null;
  const outer = Array.isArray(packsData) ? packsData : Object.values(packsData);
  const packs = outer
    .map(pair => normalizeCardArray(pair))
    .filter(pair => Array.isArray(pair) && pair.length > 0);
  return packs.length > 0 ? packs : null;
}

function normalizePlayersArray(playersData) {
  if (!playersData) return [];
  const arr = Array.isArray(playersData) ? playersData : Object.values(playersData);
  return arr.filter(Boolean).map(p => ({
    ...p,
    index: Number(p.index ?? 0),
    seatNumber: Number(p.seatNumber ?? 1),
    x: Number(p.x ?? 0),
    y: Number(p.y ?? 0),
    hp: Number(p.hp ?? 0),
    maxHp: Number(p.maxHp ?? 100),
    atk: Number(p.atk ?? 0),
    def: Number(p.def ?? 0),
    tempAtk: Number(p.tempAtk ?? 0),
    tempDef: Number(p.tempDef ?? 0),
    dotTurns: Number(p.dotTurns ?? 0),
    dotRatio: Number(p.dotRatio ?? 0),
    dotLabel: p.dotLabel || "",
    hand: normalizeCardArray(p.hand)
  }));
}

function normalizeRouteMap(routeData) {
  if (!Array.isArray(routeData)) return [];
  return routeData.map((floorNodes, fIdx) => {
    const nodes = Array.isArray(floorNodes) ? floorNodes : Object.values(floorNodes || {});
    return nodes.map((node, nIdx) => ({
      id: String(node.id ?? `f${fIdx}_n${nIdx}`),
      floor: Number(node.floor ?? fIdx),
      index: Number(node.index ?? nIdx),
      type: node.type || (fIdx === ROUTE_FLOORS - 1 ? "boss" : "battle"),
      enemyId: node.enemyId || "slime",
      nextIds: Array.isArray(node.nextIds) ? node.nextIds.map(String) : []
    }));
  });
}

function serializeGameState() {
  const sealedObj = {};
  state.sealedCells.forEach((v, k) => {
    sealedObj[k] = v;
  });

  const logs = Array.from(document.querySelectorAll("#battle-log .log-entry"))
    .map(el => el.textContent)
    .reverse();

  return {
    selectedBossId: state.selectedBossId,
    screenMode: state.screenMode,
    routeMap: state.routeMap,
    currentFloor: state.currentFloor,
    currentNodeId: state.currentNodeId,
    visitedNodeIds: state.visitedNodeIds,
    activeNodeType: state.activeNodeType,
    turn: state.turn,
    phase: state.phase,
    activePlayerIndex: state.activePlayerIndex,
    usedSpecialRedraw: state.usedSpecialRedraw,
    isGameOver: state.isGameOver,
    players: normalizePlayersArray(state.players),
    boss: state.boss,
    playerDeck: normalizeCardArray(state.playerDeck),
    playerDiscard: normalizeCardArray(state.playerDiscard),
    bossDeck: normalizeCardArray(state.bossDeck),
    bossDiscard: normalizeCardArray(state.bossDiscard),
    sealedCells: sealedObj,
    rewardActive: Boolean(rewardState.active),
    rewardPacks: rewardState.active ? rewardState.packs : (state.rewardPacks || null),
    lastAttackFlash: state.lastAttackFlash || null,
    logs,
    updatedAt: firebase.database.ServerValue.TIMESTAMP
  };
}

function playRemoteDiffSe(prevPlayers, prevBoss, nextPlayers, nextBoss) {
  if (!prevPlayers || !nextPlayers || !prevBoss || !nextBoss) return;

  nextPlayers.forEach((np, idx) => {
    const pp = prevPlayers[idx];
    if (!pp) return;
    if (np.x !== pp.x || np.y !== pp.y) {
      playSe("allyMove");
    }
    if (np.hp < pp.hp) {
      playSe("enemyAttack");
    } else if (np.hp > pp.hp) {
      playSe("heal");
    }
  });

  if (nextBoss.x !== prevBoss.x || nextBoss.y !== prevBoss.y) {
    playSe("enemyMove");
  }
  if (nextBoss.hp < prevBoss.hp) {
    playSe("allyAttack");
  }
}

function applyRemoteGameState(remote) {
  if (!remote) return;

  const prevPlayers = JSON.parse(JSON.stringify(state.players || []));
  const prevBoss = state.boss ? JSON.parse(JSON.stringify(state.boss)) : null;

  state.selectedBossId = remote.selectedBossId || state.selectedBossId;
  state.screenMode = remote.screenMode || (remote.boss ? "battle" : "map");
  state.routeMap = normalizeRouteMap(remote.routeMap);
  state.currentFloor = Number(remote.currentFloor ?? -1);
  state.currentNodeId = remote.currentNodeId || null;
  state.visitedNodeIds = Array.isArray(remote.visitedNodeIds) ? remote.visitedNodeIds.map(String) : [];
  state.activeNodeType = remote.activeNodeType || "boss";

  state.turn = Number(remote.turn ?? 1);
  state.phase = remote.phase || "player";
  state.activePlayerIndex = Number(remote.activePlayerIndex ?? 0);
  state.selectedCardIndex = null;
  state.usedSpecialRedraw = Boolean(remote.usedSpecialRedraw);
  state.isGameOver = Boolean(remote.isGameOver);
  state.rewardPacks = Array.isArray(remote.rewardPacks)
    ? remote.rewardPacks.map(pair => normalizeCardArray(pair))
    : null;
  state.players = normalizePlayersArray(remote.players);
  state.boss = remote.boss
    ? {
        ...remote.boss,
        x: Number(remote.boss.x ?? CENTER_POS),
        y: Number(remote.boss.y ?? CENTER_POS),
        hp: Number(remote.boss.hp ?? 0),
        maxHp: Number(remote.boss.maxHp ?? 100),
        atk: Number(remote.boss.atk ?? 0),
        def: Number(remote.boss.def ?? 0),
        tempDef: Number(remote.boss.tempDef ?? 0),
        tempDefTurns: Number(remote.boss.tempDefTurns ?? 0),
        doomInterval: Number(remote.boss.doomInterval ?? 5),
        poisonTurns: Number(remote.boss.poisonTurns ?? 0),
        debuffAtk: Number(remote.boss.debuffAtk ?? 0),
        debuffAtkTurns: Number(remote.boss.debuffAtkTurns ?? 0),
        sealedCardUid: remote.boss.sealedCardUid || null,
        hand: normalizeCardArray(remote.boss.hand)
      }
    : null;
  state.playerDeck = normalizeCardArray(remote.playerDeck);
  state.playerDiscard = normalizeCardArray(remote.playerDiscard);
  state.bossDeck = normalizeCardArray(remote.bossDeck);
  state.bossDiscard = normalizeCardArray(remote.bossDiscard);

  state.sealedCells.clear();
  if (remote.sealedCells && typeof remote.sealedCells === "object") {
    Object.entries(remote.sealedCells).forEach(([k, v]) => {
      state.sealedCells.set(k, v);
    });
  }

  if (remote.lastAttackFlash && Array.isArray(remote.lastAttackFlash.cells)) {
    const flashId = remote.lastAttackFlash.id;
    const seType = remote.lastAttackFlash.seType;
    state.lastAttackFlash = remote.lastAttackFlash;
    if (flashId && flashId !== state.lastAppliedFlashId) {
      state.lastAppliedFlashId = flashId;
      triggerAttackFlash(remote.lastAttackFlash.cells);
      if (!mp.isHost && seType) {
        playSe(seType);
      }
    }
  }

  if (!mp.isHost) {
    playRemoteDiffSe(prevPlayers, prevBoss, state.players, state.boss);
  }

  if (Array.isArray(remote.logs)) {
    renderMergedLogs(remote.logs);
  }
}

async function syncGameStateToFirebase() {
  if (!mp.online || !mp.roomRef || !mp.isHost) return;
  await mp.roomRef.child("gameState").set(serializeGameState());
}

async function createRoomInFirebase(roomId, hostCharId) {
  if (!initFirebaseIfConfigured()) return false;
  detachFirebaseRoom();

  mp.online = true;
  mp.roomId = roomId;
  mp.isHost = true;
  state.mode = "multi";
  state.multiSeatIndex = 0;

  mp.roomRef = mp.db.ref(`rooms/${roomId}`);
  mp.roomRef.child("seats/0").onDisconnect().remove();

  await mp.roomRef.set({
    status: "waiting",
    hostClientId: mp.clientId,
    bossId: state.selectedBossId,
    seats: {
      0: { clientId: mp.clientId, charId: hostCharId, name: `${formatSeatLabel(0)} (ホスト)` },
      1: null,
      2: null
    },
    routePins: null,
    gameState: null,
    actions: null
  });

  bindRoomSnapshotListener();
  return true;
}

async function joinRoomInFirebase(roomId, guestCharId) {
  if (!initFirebaseIfConfigured()) return false;
  detachFirebaseRoom();

  mp.online = true;
  mp.roomId = roomId;
  mp.isHost = false;
  state.mode = "multi";

  mp.roomRef = mp.db.ref(`rooms/${roomId}`);
  const snap = await mp.roomRef.get();
  if (!snap.exists()) {
    throw new Error(`ルーム「${roomId}」が見つかりません。`);
  }

  const data = snap.val();
  const seats = data.seats || {};
  let seatToTake = null;
  for (const s of [1, 2]) {
    if (!seats[s] || !seats[s].clientId) {
      seatToTake = s;
      break;
    }
  }
  if (seatToTake === null) {
    throw new Error("このルームはすでに満員（3人）です。");
  }

  state.multiSeatIndex = seatToTake;
  if (data.bossId) {
    state.selectedBossId = data.bossId;
  }

  const seatRef = mp.roomRef.child(`seats/${seatToTake}`);
  seatRef.onDisconnect().remove();
  await seatRef.set({
    clientId: mp.clientId,
    charId: guestCharId,
    name: formatSeatLabel(seatToTake)
  });

  bindRoomSnapshotListener();
  return true;
}

function bindRoomSnapshotListener() {
  if (!mp.roomRef) return;

  mp.roomRef.on("value", async (snap) => {
    const data = snap.val();
    if (!data) return;

    mp.roomSeats = data.seats || {};
    mp.routePins = data.routePins || {};
    let bossChangedOnGuest = false;
    if (data.bossId && !mp.isHost && state.selectedBossId !== data.bossId) {
      state.selectedBossId = data.bossId;
      bossChangedOnGuest = true;
    }
    if (document.getElementById("setup-screen")?.classList.contains("active")) {
      renderLobbySeatsPanel();
      if (
        bossChangedOnGuest &&
        !document.getElementById("char-select-section")?.classList.contains("hidden")
      ) {
        renderSetupOptions();
      }
    }

    if (data.status === "playing" && data.gameState) {
      const wasRewardActive = rewardState.active;
      applyRemoteGameState(data.gameState);
      syncActiveScreenWithState();
      if (state.screenMode === "battle" && state.boss) {
        renderAll();
      } else {
        renderRouteScreen();
      }
      // bindRoomSnapshotListener 内（data.status === "playing" && data.gameState ブロック）
      const remoteRewardActive = Boolean(data.gameState.rewardActive);
      const remoteRewardPacks = normalizeRewardPacks(data.gameState.rewardPacks);
      
      if (!mp.isHost && remoteRewardActive && !state.isGameOver) {
        if (remoteRewardPacks && remoteRewardPacks.length > 0) {
          const isModalAlreadyOpen =
            rewardState.active &&
            !document.getElementById("modal-overlay")?.classList.contains("hidden");
          setRewardState(true, remoteRewardPacks);
          if (!isModalAlreadyOpen) {
            openVictoryRewardFlow(true);
          }
        }
      } else if (wasRewardActive && !remoteRewardActive && !mp.isHost) {
        clearRewardState();
        const overlay = document.getElementById("modal-overlay");
        if (overlay) {
          overlay.dataset.modalType = "";
          overlay.classList.add("hidden");
        }
      }
      checkGameOver();
    }

    if (mp.isHost && data.status === "playing" && data.actions && !mp.isProcessingQueue) {
      await processActionQueueAsHost(data.actions);
    }
  });
}

async function sendActionToHost(actionObj) {
  if (!mp.online || !mp.roomRef) return false;
  await mp.roomRef.child("actions").push({
    ...actionObj,
    senderSeat: state.multiSeatIndex,
    senderClientId: mp.clientId,
    ts: firebase.database.ServerValue.TIMESTAMP
  });
  return true;
}

async function processActionQueueAsHost(actionsObj) {
  if (!mp.isHost || state.isAnimating || state.isGameOver) return;
  mp.isProcessingQueue = true;

  try {
    const entries = Object.entries(actionsObj)
      .filter(([key]) => !mp.processedActionIds.has(key))
      .sort((a, b) => (a[1].ts || 0) - (b[1].ts || 0));

    for (const [key, act] of entries) {
      mp.processedActionIds.add(key);

      if (state.screenMode !== "battle" || state.phase !== "player" || state.isGameOver) continue;
      if (act.senderSeat !== state.activePlayerIndex) continue;

      const player = state.players[state.activePlayerIndex];
      if (!player || player.hp <= 0) continue;

      if (act.type === "use_card") {
        const cardIdx = Number(act.cardIndex);
        const tx = Number(act.x);
        const ty = Number(act.y);
        const card = normalizeCardData(player.hand[cardIdx]);
        if (!card) continue;

        const isValidBoardTarget = (() => {
          if (
            Number.isNaN(tx) ||
            Number.isNaN(ty) ||
            tx < 0 ||
            tx >= BOARD_SIZE ||
            ty < 0 ||
            ty >= BOARD_SIZE
          ) {
            return false;
          }
          if (state.sealedCells.has(`${tx},${ty}`)) return false;

          if (card.type === "move") {
            if (tx === player.x && ty === player.y) return false;
            if (isBossCell(tx, ty)) return false;
            if (state.players.some(p => p.hp > 0 && p.x === tx && p.y === ty)) return false;
            return true;
          }

          if (card.type === "heal") {
            return state.players.some(p => p.hp > 0 && p.x === tx && p.y === ty);
          }

          return !state.players.some(p => p.hp > 0 && p.x === tx && p.y === ty);
        })();

        if (!isValidBoardTarget) continue;

        const healTarget =
          card.type === "heal"
            ? state.players.find(p => p.hp > 0 && p.x === tx && p.y === ty) || null
            : null;

        await executePlayerCard(player, cardIdx, tx, ty, healTarget, true);
        await syncGameStateToFirebase();
      } else if (act.type === "discard_card") {
        const rawDiscarded = player.hand[act.cardIndex];
        if (!rawDiscarded) continue;
        const discarded = normalizeCardData(player.hand.splice(act.cardIndex, 1)[0]);
        if (discarded) state.playerDiscard.push(discarded);
        state.selectedCardIndex = null;
        addLog(`${player.name} は「${discarded ? discarded.name : "カード"}」を捨てた。`);
        renderAll();
        await syncGameStateToFirebase();
      } else if (act.type === "end_turn") {
        endCurrentPlayerTurn(true);
        await syncGameStateToFirebase();
      } else if (act.type === "special_redraw") {
        if (player.id === "special" && !state.usedSpecialRedraw && player.hand.length > 0) {
          const count = player.hand.length;
          state.usedSpecialRedraw = true;
          state.playerDiscard.push(...normalizeCardArray(player.hand.splice(0, count)));
          player.hand = normalizeCardArray(drawCards(state.playerDeck, state.playerDiscard, count));
          state.selectedCardIndex = null;
          addLog(`${player.name} が特殊能力で手札 ${count} 枚を引き直した！`);
          renderAll();
          await syncGameStateToFirebase();
        }
      }
    }
  } finally {
    mp.isProcessingQueue = false;
  }
}

// =========================================================
// 4. 初期化 & UIイベント登録
// =========================================================
document.addEventListener("DOMContentLoaded", () => {
  initSeAudio();
  initBoardDOM();
  initYourTurnBannerDOM();
  bindEvents();
  window.addEventListener("resize", () => {
    if (state.screenMode === "map" && document.getElementById("route-screen")?.classList.contains("active")) {
      const selectableIds = new Set(getSelectableNodeIds());
      const visitedSet = new Set(state.visitedNodeIds || []);
      drawRouteConnectors(selectableIds, visitedSet);
    }
  });
});

function initYourTurnBannerDOM() {
  const viewport = document.getElementById("board-viewport");
  if (!viewport || document.getElementById("your-turn-banner")) return;

  const banner = document.createElement("div");
  banner.id = "your-turn-banner";
  banner.className = "your-turn-banner hidden";
  banner.textContent = "あなたのターン";
  viewport.appendChild(banner);
}

function initBoardDOM() {
  const board = document.getElementById("game-board");
  const fragment = document.createDocumentFragment();
  for (let y = 0; y < BOARD_SIZE; y++) {
    for (let x = 0; x < BOARD_SIZE; x++) {
      const cell = document.createElement("div");
      cell.className = "cell";
      cell.dataset.x = x;
      cell.dataset.y = y;
      cell.id = `cell-${x}-${y}`;
      fragment.appendChild(cell);
    }
  }
  board.appendChild(fragment);
}

function bindEvents() {
  document.addEventListener("pointerdown", resumePendingBgmIfNeeded, { passive: true });

  document.getElementById("btn-start").addEventListener("click", () => {
    switchScreen("setup-screen");
    if (state.mode === "solo" && document.getElementById("char-select-section").classList.contains("hidden")) {
      document.getElementById("char-select-section").classList.remove("hidden");
      renderSetupOptions();
    }
  });
  document.getElementById("btn-cards").addEventListener("click", showCardCatalogModal);
  document.getElementById("btn-howto").addEventListener("click", showHowToModal);
  document.getElementById("btn-back-title").addEventListener("click", () => {
    stopBgm();
    detachFirebaseRoom();
    switchScreen("title-screen");
  });

  document.getElementById("btn-route-log-toggle").addEventListener("click", () => {
    document.getElementById("route-battle-log").classList.toggle("hidden");
  });
  document.getElementById("btn-route-retire").addEventListener("click", returnToTitleScreen);

  document.getElementById("btn-mode-solo").addEventListener("click", () => {
    detachFirebaseRoom();
    state.mode = "solo";
    state.selectedCharIds = [];
    updateModeButtons();
    document.getElementById("multi-lobby").classList.add("hidden");
    document.getElementById("lobby-seats-panel").classList.add("hidden");
    document.getElementById("char-select-section").classList.remove("hidden");
    document.getElementById("char-select-heading").textContent = "2. 出撃キャラクターを選択 (3体選択)";
    renderSetupOptions();
  });

  document.getElementById("btn-mode-multi").addEventListener("click", () => {
    state.mode = "multi";
    state.selectedCharIds = [];
    updateModeButtons();
    document.getElementById("multi-lobby").classList.remove("hidden");
    document.getElementById("char-select-section").classList.add("hidden");
    renderLobbySeatsPanel();
  });

  document.getElementById("btn-host").addEventListener("click", async () => {
    state.mode = "multi";
    state.multiSeatIndex = 0;
    updateModeButtons();
    updateSeatButtons();
    const roomId = "ROOM-" + Math.floor(100 + Math.random() * 900);
    const status = document.getElementById("lobby-status");
    const chosenChar = state.selectedCharIds[0] || CHARACTER_TYPES[0].id;

    const created = await createRoomInFirebase(roomId, chosenChar);
    if (created) {
      status.textContent = `[オンライン] ルーム 【 ${roomId} 】 を作成しました！ゲストの参加を待っています。`;
    } else {
      status.textContent = `[ローカル] ロビーを作成しました！ ルームID: 【 ${roomId} 】 (プレイヤー1〜3が揃いました)`;
    }
    status.classList.remove("hidden");
    document.getElementById("seat-select-row").classList.remove("hidden");
    renderLobbySeatsPanel();
    openMultiCharSelect();
  });

  document.getElementById("btn-join").addEventListener("click", async () => {
    state.mode = "multi";
    updateModeButtons();
    const inputId = document.getElementById("room-id-input").value.trim() || "ROOM-777";
    const status = document.getElementById("lobby-status");
    const chosenChar = state.selectedCharIds[0] || CHARACTER_TYPES[1].id;

    try {
      const joined = await joinRoomInFirebase(inputId, chosenChar);
      if (joined) {
        status.textContent = `[オンライン] ルーム 【 ${inputId} 】 に座席${state.multiSeatIndex + 1}で参加しました！ホスト開始を待っています。`;
      } else {
        status.textContent = `[ローカル] ルーム 【 ${inputId} 】 に参加しました！確認したい視点座席も選べます。`;
      }
      status.classList.remove("hidden");
      document.getElementById("seat-select-row").classList.remove("hidden");
      renderLobbySeatsPanel();
      openMultiCharSelect();
    } catch (err) {
      status.textContent = err.message || "ルーム参加に失敗しました。";
      status.classList.remove("hidden");
    }
  });

  document.querySelectorAll(".seat-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      if (mp.online) return;
      state.multiSeatIndex = parseInt(btn.dataset.seat, 10);
      updateSeatButtons();
    });
  });

  document.getElementById("btn-launch-game").addEventListener("click", startRun);

  document.getElementById("btn-discard-card").addEventListener("click", discardSelectedCard);
  document.getElementById("btn-end-turn").addEventListener("click", () => {
    if (!state.isAnimating && !state.isGameOver) endCurrentPlayerTurn();
  });
  document.getElementById("btn-redraw").addEventListener("click", () => {
    if (!state.isAnimating && !state.isGameOver) useSpecialRedraw();
  });

  const viewport = document.getElementById("board-viewport");
  document.getElementById("btn-zoom-in").addEventListener("click", () => setZoom(state.zoom + 0.15));
  document.getElementById("btn-zoom-out").addEventListener("click", () => setZoom(state.zoom - 0.15));
  document.getElementById("btn-center-boss").addEventListener("click", () => centerCameraOn(CENTER_POS, CENTER_POS));
  document.getElementById("btn-center-active").addEventListener("click", () => {
    const p = state.players[state.activePlayerIndex];
    if (p) centerCameraOn(p.x, p.y);
  });

  viewport.addEventListener("wheel", (e) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.12 : -0.12;
    setZoom(state.zoom + delta);
  });

  viewport.addEventListener("mousedown", (e) => {
    if (e.target.closest(".board-controls, .north-ally-bar")) return;
    state.isDragging = true;
    state.dragStartX = e.clientX - state.panX;
    state.dragStartY = e.clientY - state.panY;
  });

  window.addEventListener("mousemove", (e) => {
    if (!state.isDragging) return;
    state.panX = e.clientX - state.dragStartX;
    state.panY = e.clientY - state.dragStartY;
    updateBoardTransform();
  });

  window.addEventListener("mouseup", () => {
    state.isDragging = false;
  });

  document.getElementById("game-board").addEventListener("click", (e) => {
    if (state.isAnimating || state.isGameOver) return;
    const cell = e.target.closest(".cell");
    if (!cell) return;
    const x = Number(cell.dataset.x);
    const y = Number(cell.dataset.y);
    if (Number.isNaN(x) || Number.isNaN(y)) return;
    handleCellClick(x, y);
  });

  document.getElementById("btn-close-modal").addEventListener("click", () => {
    const overlay = document.getElementById("modal-overlay");
    const modalType = overlay.dataset.modalType || "";
    overlay.dataset.modalType = "";

    if (rewardState.active && mp.online && !mp.isHost) return;
    overlay.classList.add("hidden");
    if (modalType === "boss-card-detail") {
      return;
    }
    if (rewardState.active) {
      finishRewardAndReturnToMap("【報酬確認終了】カードを追加せずマップへ戻りました。");
      return;
    }
    if (state.isGameOver) {
      returnToTitleScreen();
    }
  });

  updateModeButtons();
}

function updateSeatButtons() {
  document.querySelectorAll(".seat-btn").forEach(btn => {
    btn.classList.toggle("selected", parseInt(btn.dataset.seat, 10) === state.multiSeatIndex);
  });
}

function updateModeButtons() {
  const soloBtn = document.getElementById("btn-mode-solo");
  const multiBtn = document.getElementById("btn-mode-multi");
  if (!soloBtn || !multiBtn) return;

  soloBtn.classList.toggle("mode-selected", state.mode === "solo");
  multiBtn.classList.toggle("mode-selected", state.mode === "multi");
}

function renderLobbySeatsPanel() {
  const panel = document.getElementById("lobby-seats-panel");
  if (!panel) return;

  if (state.mode !== "multi") {
    panel.classList.add("hidden");
    panel.innerHTML = "";
    return;
  }

  panel.classList.remove("hidden");

  const dirLabels = ["南 (ホスト)", "東 (P2)", "西 (P3)"];
  panel.innerHTML = [0, 1, 2].map(seatIdx => {
    const seatData = mp.online ? mp.roomSeats?.[seatIdx] : null;
    const isJoined = mp.online
      ? Boolean(seatData && seatData.clientId)
      : true;
    const charId = isJoined
      ? (seatData?.charId || (seatIdx === state.multiSeatIndex ? state.selectedCharIds[0] : null))
      : null;
    const charTpl = charId ? CHARACTER_TYPES.find(c => c.id === charId) : null;
    const isSelf = seatIdx === state.multiSeatIndex;

    const statusText = isJoined
      ? (isSelf ? "参加中（あなた）" : "参加中")
      : "空き（待機中）";
    const charText = charTpl ? `キャラ: ${charTpl.name}` : "キャラ: 未選択";

    return `
      <div class="lobby-seat-card ${isJoined ? "joined" : "empty"}">
        <div class="lobby-seat-title">
          <span>${formatSeatLabel(seatIdx, "player")} (${dirLabels[seatIdx]})</span>
          <span class="lobby-seat-badge">${statusText}</span>
        </div>
        <div style="color:#cbd5e1;">${charText}</div>
      </div>
    `;
  }).join("");
}

function returnToTitleScreen() {
  stopBgm();
  detachFirebaseRoom();
  state.isGameOver = false;
  state.isAnimating = false;
  state.hoveredBossCard = null;
  document.getElementById("modal-overlay").classList.add("hidden");
  switchScreen("title-screen");
}

function openMultiCharSelect() {
  document.getElementById("char-select-section").classList.remove("hidden");
  document.getElementById("char-select-heading").textContent = "2. あなたの担当キャラクターを選択 (1体選択 / 残り2体は自動編成)";
  renderSetupOptions();
}

function switchScreen(screenId) {
  document.querySelectorAll(".screen").forEach(el => el.classList.remove("active"));
  document.getElementById(screenId).classList.add("active");
}

function syncActiveScreenWithState() {
  if (state.screenMode === "battle" && state.boss) {
    switchScreen("game-screen");
    if (state.boss.isFinalBoss) {
      playBossBgm(state.boss.id);
    } else {
      playMobBgm();
    }
    initSlidingTokens();
    state.zoom = 0.6;
    centerCameraOn(CENTER_POS, CENTER_POS);
  } else {
    stopBgm();
    switchScreen("route-screen");
    renderRouteScreen();
  }
}

// =========================================================
// 5. セットアップ画面レンダリング & 5階層ルートマップ生成
// =========================================================
function renderSetupOptions() {
  const bossList = document.getElementById("boss-select-list");
  bossList.innerHTML = BOSS_TYPES.map(b => `
    <div class="select-item ${state.selectedBossId === b.id ? "selected" : ""}" data-boss="${b.id}">
      <div class="select-char-header">
        <img src="${b.image}" alt="${b.name}" class="select-char-thumb" onerror="this.style.display='none'">
        <h4>${b.name}</h4>
      </div>
      <p>基本HP: ${b.baseHp} / 攻撃: ${b.atk}</p>
      <p>${b.desc}</p>
    </div>
  `).join("");

  bossList.querySelectorAll(".select-item").forEach(el => {
    el.addEventListener("click", async () => {
      if (mp.online && !mp.isHost) return;
      state.selectedBossId = el.dataset.boss;
      if (mp.online && mp.isHost && mp.roomRef) {
        await mp.roomRef.child("bossId").set(state.selectedBossId);
      }
      renderSetupOptions();
    });
  });

  const charList = document.getElementById("char-select-list");
  charList.innerHTML = CHARACTER_TYPES.map(c => {
    const isSelected = state.selectedCharIds.includes(c.id);
    return `
      <div class="select-item ${isSelected ? "selected" : ""}" data-char="${c.id}">
        <div class="select-char-header">
          <img src="${c.image}" alt="${c.name}" class="select-char-thumb" onerror="this.style.display='none'">
          <h4 style="color:${c.color}">${c.name}</h4>
        </div>
        <p>HP:${c.hp} / 攻撃:${c.atk} / 防御:${c.def}</p>
        <p>${c.passiveDesc}</p>
      </div>
    `;
  }).join("");

  const maxSelect = state.mode === "solo" ? 3 : 1;

  charList.querySelectorAll(".select-item").forEach(el => {
    el.addEventListener("click", async () => {
      const id = el.dataset.char;
      if (state.selectedCharIds.includes(id)) {
        state.selectedCharIds = state.selectedCharIds.filter(item => item !== id);
      } else {
        if (state.selectedCharIds.length >= maxSelect) {
          state.selectedCharIds.shift();
        }
        state.selectedCharIds.push(id);
      }

      if (mp.online && mp.roomRef && state.selectedCharIds[0]) {
        await mp.roomRef.child(`seats/${state.multiSeatIndex}/charId`).set(state.selectedCharIds[0]);
      }

      renderSetupOptions();
    });
  });

  const names = state.selectedCharIds.map(id => CHARACTER_TYPES.find(c => c.id === id).name);
  document.getElementById("selected-chars-display").textContent = names.length ? names.join(" / ") : "未選択";

  const launchBtn = document.getElementById("btn-launch-game");
  if (mp.online && !mp.isHost) {
    launchBtn.disabled = true;
    launchBtn.textContent = "ホストの開始待機中...";
  } else {
    launchBtn.disabled = state.selectedCharIds.length !== maxSelect;
    launchBtn.textContent = "ルート探索へ出発！";
  }
}

function pickNodeTypeForFloor(floorIdx) {
  if (floorIdx === ROUTE_FLOORS - 1) return "boss";
  if (floorIdx === 0) {
    const firstPool = ["battle", "battle", "event"];
    return firstPool[Math.floor(Math.random() * firstPool.length)];
  }
  if (floorIdx === ROUTE_FLOORS - 2) {
    const preBossPool = ["rest", "elite", "battle"];
    return preBossPool[Math.floor(Math.random() * preBossPool.length)];
  }
  const midPool = ["battle", "battle", "elite", "rest", "event"];
  return midPool[Math.floor(Math.random() * midPool.length)];
}

function pickMinionIdForBoss(finalBossId, nodeType) {
  const pool = BOSS_MINION_POOL[finalBossId] || ["slime", "rock"];
  if (nodeType === "elite" && pool.length > 1) {
    return pool[1];
  }
  return pool[Math.floor(Math.random() * pool.length)];
}

function generateFiveFloorRouteMap(finalBossId) {
  const floors = [];

  for (let f = 0; f < ROUTE_FLOORS; f++) {
    const count = f === ROUTE_FLOORS - 1
      ? 1
      : (f === 0 ? 3 : Math.floor(2 + Math.random() * 2));
    const row = [];
    for (let i = 0; i < count; i++) {
      const type = pickNodeTypeForFloor(f);
      const enemyId = type === "boss"
        ? finalBossId
        : (type === "event" ? "robot" : pickMinionIdForBoss(finalBossId, type));

      row.push({
        id: `f${f}_n${i}`,
        floor: f,
        index: i,
        type,
        enemyId,
        nextIds: []
      });
    }
    floors.push(row);
  }

  for (let f = 0; f < ROUTE_FLOORS - 1; f++) {
    const currRow = floors[f];
    const nextRow = floors[f + 1];

    currRow.forEach((node, idx) => {
      const ratio = currRow.length === 1 ? 0.5 : idx / (currRow.length - 1);
      const primaryIdx = Math.min(nextRow.length - 1, Math.round(ratio * (nextRow.length - 1)));
      const targets = new Set([nextRow[primaryIdx].id]);

      if (nextRow.length > 1 && Math.random() < 0.45) {
        const altIdx = primaryIdx + (Math.random() < 0.5 ? -1 : 1);
        if (altIdx >= 0 && altIdx < nextRow.length) {
          targets.add(nextRow[altIdx].id);
        }
      }
      node.nextIds = Array.from(targets);
    });

    nextRow.forEach((nextNode, nIdx) => {
      const hasIncoming = currRow.some(n => n.nextIds.includes(nextNode.id));
      if (!hasIncoming) {
        const ratio = nextRow.length === 1 ? 0.5 : nIdx / (nextRow.length - 1);
        const donorIdx = Math.min(currRow.length - 1, Math.round(ratio * (currRow.length - 1)));
        if (!currRow[donorIdx].nextIds.includes(nextNode.id)) {
          currRow[donorIdx].nextIds.push(nextNode.id);
        }
      }
    });
  }

  return floors;
}

function findRouteNodeById(nodeId) {
  for (const row of state.routeMap || []) {
    const found = row.find(n => n.id === nodeId);
    if (found) return found;
  }
  return null;
}

function getSelectableNodeIds() {
  if (!Array.isArray(state.routeMap) || state.routeMap.length === 0) return [];
  if (state.currentFloor < 0 || !state.currentNodeId) {
    return (state.routeMap[0] || []).map(n => String(n.id));
  }
  const currNode = findRouteNodeById(state.currentNodeId);
  return currNode && Array.isArray(currNode.nextIds)
    ? currNode.nextIds.map(String)
    : [];
}

function getEnemySpecById(enemyId) {
  const boss = BOSS_TYPES.find(b => b.id === enemyId);
  if (boss) return boss;
  return MONSTER_TYPES[enemyId] || MONSTER_TYPES.slime;
}

async function toggleGuestRoutePin(nodeId) {
  if (state.isGameOver || state.screenMode !== "map") return;
  if (state.mode !== "multi") return;
  if (mp.online && mp.isHost) return;
  if (!mp.online && state.multiSeatIndex === 0) return;

  const seatIdx = state.multiSeatIndex;
  const currentPin = mp.routePins?.[seatIdx] || null;
  const nextPin = currentPin === nodeId ? null : nodeId;
  const targetNode = findRouteNodeById(nodeId);
  const meta = targetNode ? (NODE_META[targetNode.type] || NODE_META.battle) : null;
  const nodeLabel = targetNode ? `第${targetNode.floor + 1}層「${meta.label}」` : nodeId;

  if (mp.online && mp.roomRef) {
    await mp.roomRef.child(`routePins/${seatIdx}`).set(nextPin);
  } else {
    if (nextPin) {
      mp.routePins[seatIdx] = nextPin;
    } else {
      delete mp.routePins[seatIdx];
    }
    renderRouteScreen();
  }

  const routeLogEl = document.getElementById("route-battle-log");
  if (routeLogEl) routeLogEl.classList.remove("hidden");
  if (nextPin) {
    addLog(`📌 ${formatSeatLabel(seatIdx)} が ${nodeLabel} に希望ピンを立てました。`);
  } else {
    addLog(`📌 ${formatSeatLabel(seatIdx)} が ${nodeLabel} のピンを外しました。`);
  }
}

function renderRouteScreen() {
  const isGuestViewer = state.mode === "multi" && (mp.online ? !mp.isHost : state.multiSeatIndex !== 0);
  const canHostPickRoute = !mp.online || mp.isHost;

  const badge = document.getElementById("route-sync-badge");
  if (badge) {
    const floorDisplay = state.currentFloor < 0 ? "第0層(入口)" : `第${state.currentFloor + 1}層 / 全5層`;
    const roleLabel = mp.online
      ? (mp.isHost ? "ホスト決定可（ピン表示中）" : "ゲスト参加中（マスをクリックで📌希望ピン）")
      : (isGuestViewer ? `${formatSeatLabel(state.multiSeatIndex)}視点（マスをクリックで📌希望ピン）` : "探索中");
    badge.textContent = `${floorDisplay} - ${roleLabel}`;
  }

  const partyEl = document.getElementById("route-party-summary");
  if (partyEl) {
    partyEl.innerHTML = (state.players || []).map(p => `
      <div class="route-party-chip">
        <span style="color:${p.color}; font-weight:bold;">${p.name}</span>
        <span>HP ${p.hp}/${p.maxHp}</span>
      </div>
    `).join("");
  }

  const tiersContainer = document.getElementById("route-tiers-container");
  const svgEl = document.getElementById("route-lines-svg");
  if (!tiersContainer || !svgEl) return;

  const selectableIds = new Set(getSelectableNodeIds());
  const visitedSet = new Set(state.visitedNodeIds || []);

  const pinsByNode = {};
  Object.entries(mp.routePins || {}).forEach(([seatStr, pinnedNodeId]) => {
    if (!pinnedNodeId) return;
    const seatNum = Number(seatStr);
    if (!pinsByNode[pinnedNodeId]) pinsByNode[pinnedNodeId] = [];
    pinsByNode[pinnedNodeId].push(seatNum);
  });

  tiersContainer.innerHTML = state.routeMap.map((row, fIdx) => {
    const nodesHtml = row.map(node => {
      const meta = NODE_META[node.type] || NODE_META.battle;
      const isSelectable = selectableIds.has(node.id) && !state.isGameOver;
      const isVisited = visitedSet.has(node.id) || node.id === state.currentNodeId;
      const nodePins = pinsByNode[node.id] || [];
      const canGuestPinThis = isGuestViewer && !isVisited && !state.isGameOver;
      const isClickable = (canHostPickRoute && isSelectable) || canGuestPinThis;

      const classes = [
        "route-node",
        node.type === "boss" ? "boss-node" : "",
        isVisited ? "visited" : "",
        isSelectable ? "selectable" : "",
        isSelectable && !canHostPickRoute ? "locked-guest" : "",
        canGuestPinThis ? "guest-pinnable" : "",
        nodePins.length > 0 ? "has-guest-pin" : ""
      ].filter(Boolean).join(" ");

      const enemySpec = getEnemySpecById(node.enemyId);
      const subLabel = (node.type === "battle" || node.type === "elite" || node.type === "boss")
        ? enemySpec.name
        : (node.type === "event" ? "？(ひとつめロボット等)" : meta.sub);

      const pinBadgesHtml = nodePins.length > 0
        ? `<div class="route-pin-badges">${nodePins
            .sort((a, b) => a - b)
            .map(s => `<span class="route-pin-badge seat-${s}">📌${formatSeatLabel(s)}</span>`)
            .join("")}</div>`
        : "";

      return `
        <button type="button" class="${classes}" data-node-id="${node.id}" ${isClickable ? "" : "disabled"}>
          ${pinBadgesHtml}
          <span class="route-node-icon">${meta.icon}</span>
          <span class="route-node-type">${meta.label}</span>
          <span class="route-node-sub">${subLabel}</span>
        </button>
      `;
    }).join("");

    return `
      <div class="route-tier-row" data-floor="${fIdx}">
        <span class="route-tier-label">${fIdx === ROUTE_FLOORS - 1 ? "最上階(5層)" : `${fIdx + 1}層`}</span>
        ${nodesHtml}
      </div>
    `;
  }).join("");

  tiersContainer.querySelectorAll(".route-node").forEach(btn => {
    btn.addEventListener("click", async () => {
      if (state.isGameOver) return;
      const nodeId = btn.dataset.nodeId;
      if (canHostPickRoute) {
        if (selectableIds.has(nodeId)) {
          await selectRouteNode(nodeId);
        }
      } else if (isGuestViewer) {
        await toggleGuestRoutePin(nodeId);
      }
    });
  });

  drawRouteConnectors(selectableIds, visitedSet);
}

function drawRouteConnectors(selectableIds, visitedSet) {
  const canvas = document.getElementById("route-map-canvas");
  const svg = document.getElementById("route-lines-svg");
  if (!canvas || !svg) return;

  svg.setAttribute("viewBox", `0 0 ${canvas.clientWidth} ${canvas.clientHeight}`);
  svg.innerHTML = "";

  const getCenter = (nodeId) => {
    const el = canvas.querySelector(`.route-node[data-node-id="${nodeId}"]`);
    if (!el) return null;
    return {
      x: el.offsetLeft + el.offsetWidth / 2,
      y: el.offsetTop + el.offsetHeight / 2
    };
  };

  state.routeMap.forEach(row => {
    row.forEach(node => {
      const from = getCenter(node.id);
      if (!from) return;
      (node.nextIds || []).forEach(nextId => {
        const to = getCenter(nextId);
        if (!to) return;

        const isActiveEdge = node.id === state.currentNodeId && selectableIds.has(nextId);
        const isPassedEdge = visitedSet.has(node.id) && (visitedSet.has(nextId) || nextId === state.currentNodeId);

        const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
        line.setAttribute("x1", from.x);
        line.setAttribute("y1", from.y);
        line.setAttribute("x2", to.x);
        line.setAttribute("y2", to.y);
        line.setAttribute("stroke", isActiveEdge ? "#fde047" : isPassedEdge ? "#60a5fa" : "#d6b88d");
        line.setAttribute("stroke-width", isActiveEdge ? "3.5" : "2.2");
        line.setAttribute("stroke-dasharray", isActiveEdge ? "none" : "6,6");
        line.setAttribute("opacity", isActiveEdge ? "0.95" : isPassedEdge ? "0.8" : "0.42");
        svg.appendChild(line);
      });
    });
  });
}

// =========================================================
// 6. ラン開始・ルート進行・戦闘セットアップ & デッキ構築
// =========================================================
function instantiatePlayerCard(cardOrId) {
  const tpl = typeof cardOrId === "string"
    ? PLAYER_CARD_TEMPLATES.find(t => t.id === cardOrId)
    : PLAYER_CARD_TEMPLATES.find(t => t.id === cardOrId?.id) || cardOrId;
  if (!tpl) return null;
  return normalizeCardData({
    ...tpl,
    rarity: tpl.rarity || "N",
    power: Number(tpl.power ?? 0),
    offsets: Array.isArray(tpl.offsets) ? tpl.offsets.map(([dx, dy]) => [dx, dy]) : [],
    uid: `${tpl.id}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
  });
}

function buildStarterDeck() {
  const deck = [];
  STARTER_DECK_SPEC.forEach(({ cardId, count }) => {
    for (let i = 0; i < count; i++) {
      const card = instantiatePlayerCard(cardId);
      if (card) deck.push(card);
    }
  });
  return shuffle(deck);
}

// 同一カード最大3枚まででボスデッキを構築（各カード2〜3枚＋固有2〜3枚）
function buildBossDeck(bossId) {
  const profile = BOSS_DECK_PROFILES[bossId] || BOSS_DECK_PROFILES.titan;
  const deck = [];
  Object.entries(profile.counts || {}).forEach(([cardId, rawCount]) => {
    const tpl = ALL_ENEMY_CARD_LOOKUP[cardId];
    if (!tpl) return;
    const safeCount = Math.max(0, Math.min(3, Number(rawCount) || 0));
    for (let i = 0; i < safeCount; i++) {
      deck.push(normalizeCardData({
        ...tpl,
        offsets: tpl.offsets.map(([dx, dy]) => [dx, dy]),
        uid: `${tpl.id}_${bossId}_${i}_${Math.random().toString(36).slice(2, 8)}`
      }));
    }
  });
  return shuffle(deck);
}

function buildMinionDeck(monsterSpec) {
  const deck = [];
  (monsterSpec.deckSpec || []).forEach(({ cardId, count }) => {
    const tpl = ALL_ENEMY_CARD_LOOKUP[cardId];
    if (!tpl) return;
    for (let i = 0; i < count; i++) {
      deck.push(normalizeCardData({
        ...tpl,
        offsets: tpl.offsets.map(([dx, dy]) => [dx, dy]),
        uid: `${tpl.id}_${monsterSpec.id}_${i}_${Math.random().toString(36).slice(2, 8)}`
      }));
    }
  });
  return shuffle(deck);
}

function shuffle(array) {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function drawCards(deck, discard, count) {
  const drawn = [];
  for (let i = 0; i < count; i++) {
    if (deck.length === 0) {
      if (discard.length === 0) break;
      deck.push(...shuffle(normalizeCardArray(discard.splice(0, discard.length))));
      addLog("山札が切れたため、捨札をシャッフルして山札を再構築しました。");
    }
    const card = normalizeCardData(deck.pop());
    if (card) drawn.push(card);
  }
  return drawn;
}

async function startRun() {
  if (mp.online && !mp.isHost) return;

  state.isGameOver = false;
  state.isAnimating = false;
  state.selectedCardIndex = null;
  state.hoveredBossCard = null;
  state.usedSpecialRedraw = false;
  clearRewardState();
  state.sealedCells.clear();
  document.getElementById("battle-log").innerHTML = "";
  document.getElementById("route-battle-log").innerHTML = "";
  document.getElementById("effect-layer").innerHTML = "";

  state.playerDeck = buildStarterDeck();
  state.playerDiscard = [];
  state.bossDeck = [];
  state.bossDiscard = [];

  const spawnPositions = [
    { x: CENTER_POS, y: BOARD_SIZE - 1, dirLabel: "南" },
    { x: BOARD_SIZE - 1, y: CENTER_POS, dirLabel: "東" },
    { x: 0, y: CENTER_POS, dirLabel: "西" }
  ];

  let chosenIds = [...state.selectedCharIds];
  if (state.mode === "multi") {
    const seatChars = [
      mp.roomSeats?.[0]?.charId || state.selectedCharIds[0] || CHARACTER_TYPES[0].id,
      mp.roomSeats?.[1]?.charId || null,
      mp.roomSeats?.[2]?.charId || null
    ];
    const used = new Set(seatChars.filter(Boolean));
    const fallbackPool = CHARACTER_TYPES.map(c => c.id).filter(id => !used.has(id));
    chosenIds = seatChars.map(id => id || fallbackPool.shift() || CHARACTER_TYPES[0].id);
  }

  state.players = chosenIds.map((charId, idx) => {
    const tpl = CHARACTER_TYPES.find(c => c.id === charId);
    const pos = spawnPositions[idx];
    const hasHumanInSeat = mp.online && Boolean(mp.roomSeats?.[idx]?.clientId);
    const isAllyCpu = state.mode === "multi" && (mp.online ? !hasHumanInSeat : idx !== state.multiSeatIndex);

    return {
      ...tpl,
      index: idx,
      seatNumber: idx + 1,
      dirLabel: pos.dirLabel,
      isAllyCpu,
      maxHp: tpl.hp,
      hp: tpl.hp,
      tempAtk: 0,
      tempDef: 0,
      x: pos.x,
      y: pos.y,
      hand: []
    };
  });

  state.routeMap = generateFiveFloorRouteMap(state.selectedBossId);
  state.currentFloor = -1;
  state.currentNodeId = null;
  state.visitedNodeIds = [];
  state.screenMode = "map";
  state.boss = null;

  switchScreen("route-screen");
  renderRouteScreen();
  const bossName = BOSS_TYPES.find(b => b.id === state.selectedBossId)?.name || "";
  addLog(`5階層のルート探索を開始しました（初期デッキ: ${state.playerDeck.length}枚 / 最終ボス: ${bossName}）。1層目の進路を選択してください！`);

  if (mp.online && mp.isHost && mp.roomRef) {
    await mp.roomRef.update({
      status: "playing",
      gameState: serializeGameState()
    });
  }
}

async function selectRouteNode(nodeId) {
  if (mp.online && !mp.isHost) return;
  state.routeMap = normalizeRouteMap(state.routeMap);
  const selectable = getSelectableNodeIds();
  if (!selectable.includes(nodeId)) return;

  let targetNode = null;
  for (const row of state.routeMap) {
    const found = row.find(n => n.id === nodeId);
    if (found) {
      targetNode = found;
      break;
    }
  }
  if (!targetNode) return;

  state.visitedNodeIds.push(targetNode.id);
  state.currentFloor = targetNode.floor;
  state.currentNodeId = targetNode.id;
  state.activeNodeType = targetNode.type;

  mp.routePins = {};
  if (mp.online && mp.isHost && mp.roomRef) {
    await mp.roomRef.child("routePins").remove();
  }

  const meta = NODE_META[targetNode.type] || NODE_META.battle;
  addLog(`第${targetNode.floor + 1}層「${meta.label}」へ進んだ！`);

  if (targetNode.type === "rest") {
    const healedSummary = [];
    state.players.forEach(p => {
      if (p.hp > 0) {
        const beforeHp = p.hp;
        const healAmt = Math.max(10, Math.round(p.maxHp * 0.35));
        p.hp = Math.min(p.maxHp, p.hp + healAmt);
        healedSummary.push(`${p.name}: HP ${beforeHp}→${p.hp}`);
      }
    });
    addLog(`【休憩所】生存者の体力を35%回復！（${healedSummary.join(" / ")}）`);
    state.screenMode = "map";
    state.boss = null;
    switchScreen("route-screen");
    renderRouteScreen();
    if (mp.online && mp.isHost) {
      await syncGameStateToFirebase();
    }
    return;
  }

  if (targetNode.type === "event") {
    const routeLogEl = document.getElementById("route-battle-log");
    if (routeLogEl) routeLogEl.classList.remove("hidden");

    const roll = Math.random();
    addLog(`【？イベント発生】未知の反応を検知...（抽選値: ${roll.toFixed(2)}）`);

    if (roll < 0.55) {
      addLog("【？イベント結果：戦闘】古代の防衛機構「ひとつめロボット」が起動！戦闘へ突入します。");
      await startEncounterBattle({ ...targetNode, enemyId: "robot", isEventRobot: true });
      return;
    } else if (roll < 0.8) {
      const results = [];
      state.players.forEach(p => {
        if (p.hp > 0) {
          const beforeHp = p.hp;
          p.hp = Math.min(p.maxHp, p.hp + 15);
          p.tempAtk = (p.tempAtk || 0) + 2;
          results.push(`${p.name}: HP ${beforeHp}→${p.hp}(+${p.hp - beforeHp}), 一時攻+${p.tempAtk}`);
        }
      });
      addLog(`【？イベント結果：古の泉】聖なる水が湧き出した！（${results.join(" / ")}）`);
    } else {
      const results = [];
      state.players.forEach(p => {
        if (p.hp > 0) {
          const beforeHp = p.hp;
          p.hp = Math.max(1, p.hp - 10);
          p.tempDef = (p.tempDef || 0) + 3;
          results.push(`${p.name}: HP ${beforeHp}→${p.hp}(${p.hp - beforeHp}), 一時防+${p.tempDef}`);
        }
      });
      addLog(`【？イベント結果：呪いの祭壇】闇の力が渦巻いた！（${results.join(" / ")}）`);
    }

    state.screenMode = "map";
    state.boss = null;
    switchScreen("route-screen");
    renderRouteScreen();
    if (mp.online && mp.isHost) {
      await syncGameStateToFirebase();
    }
    return;
  }

  await startEncounterBattle(targetNode);
}

async function startEncounterBattle(node) {
  state.screenMode = "battle";
  state.turn = 1;
  state.phase = "player";
  state.activePlayerIndex = Math.max(0, state.players.findIndex(p => p.hp > 0));
  state.selectedCardIndex = null;
  state.hoveredBossCard = null;
  state.usedSpecialRedraw = false;
  clearRewardState();
  state.isAnimating = false;
  state.sealedCells.clear();
  document.getElementById("effect-layer").innerHTML = "";

  const remainingHands = (state.players || []).flatMap(p => normalizeCardArray(p.hand));
  state.playerDeck = shuffle([
    ...normalizeCardArray(state.playerDeck),
    ...normalizeCardArray(state.playerDiscard),
    ...remainingHands
  ]);
  state.playerDiscard = [];
  state.bossDiscard = [];

  const spawnPositions = [
    { x: CENTER_POS, y: BOARD_SIZE - 1, dirLabel: "南" },
    { x: BOARD_SIZE - 1, y: CENTER_POS, dirLabel: "東" },
    { x: 0, y: CENTER_POS, dirLabel: "西" }
  ];

  state.players.forEach((p, idx) => {
    const pos = spawnPositions[idx] || spawnPositions[0];
    p.x = pos.x;
    p.y = pos.y;
    p.tempAtk = 0;
    p.tempDef = 0;
    p.hand = p.hp > 0 ? drawCards(state.playerDeck, state.playerDiscard, 5) : [];
  });

  const isFinalBoss = node.floor === ROUTE_FLOORS - 1 || node.type === "boss";
  const modeMult = state.mode === "solo" ? 1.0 : 1.15;

  if (isFinalBoss) {
    const bossTpl = BOSS_TYPES.find(b => b.id === state.selectedBossId) || BOSS_TYPES[0];
    const maxBossHp = Math.min(999, Math.round(bossTpl.baseHp * modeMult));
    state.bossDeck = buildBossDeck(bossTpl.id);
    state.boss = {
      ...bossTpl,
      isFinalBoss: true,
      maxHp: maxBossHp,
      hp: maxBossHp,
      x: CENTER_POS,
      y: CENTER_POS,
      tempDef: 0,
      tempDefTurns: 0,
      poisonTurns: 0,
      debuffAtk: 0,
      debuffAtkTurns: 0,
      sealedCardUid: null,
      hand: drawCards(state.bossDeck, state.bossDiscard, 5)
    };
    playBossBgm(state.boss.id);
  } else {
    const monsterSpec = MONSTER_TYPES[node.enemyId] || MONSTER_TYPES.slime;
    const isElite = node.type === "elite";
    const eliteVariant = isElite ? ELITE_MONSTER_VARIANTS[node.enemyId] : null;
    const floorScale = 1 + node.floor * 0.06 + (isElite ? 0.25 : 0);
    const maxEnemyHp = Math.min(400, Math.max(200, Math.round(monsterSpec.baseHp * modeMult * floorScale)));
    const scaledAtk = Math.min(20, Math.max(10, monsterSpec.atk + Math.floor(node.floor / 2) + (isElite ? 3 : 0)));

    state.bossDeck = buildMinionDeck(monsterSpec);
    state.boss = {
      ...monsterSpec,
      ...(eliteVariant || {}),
      isFinalBoss: false,
      atk: scaledAtk,
      maxHp: maxEnemyHp,
      hp: maxEnemyHp,
      x: CENTER_POS,
      y: CENTER_POS,
      tempDef: 0,
      tempDefTurns: 0,
      poisonTurns: 0,
      debuffAtk: 0,
      debuffAtkTurns: 0,
      sealedCardUid: null,
      hand: drawCards(state.bossDeck, state.bossDiscard, 5)
    };
    playMobBgm();
  }

  switchScreen("game-screen");
  initSlidingTokens();
  state.zoom = 0.6;
  renderAll();
  centerCameraOn(CENTER_POS, CENTER_POS);
  const rankLabel = node.type === "elite" ? "【強敵戦】" : `【第${node.floor + 1}層】`;
  addLog(`${rankLabel}「${state.boss.name}」(HP:${state.boss.maxHp} / 攻:${state.boss.atk} / 山札:${state.bossDeck.length}枚) が出現！`);

  if (mp.online && mp.isHost) {
    await syncGameStateToFirebase();
  }

  const firstP = state.players[state.activePlayerIndex];
  if (firstP && firstP.isAllyCpu) {
    setTimeout(() => runAllyCpuTurn(firstP), 650);
  }
}

function isMyTurnNow() {
  if (state.isGameOver || state.screenMode !== "battle" || state.phase !== "player") return false;
  const activeP = state.players[state.activePlayerIndex];
  if (!activeP || activeP.hp <= 0 || activeP.isAllyCpu) return false;
  if (mp.online) {
    return state.activePlayerIndex === state.multiSeatIndex;
  }
  return true;
}

function canLocalHumanAct() {
  if (state.isAnimating) return false;
  return isMyTurnNow();
}

function getMyLocalPlayer() {
  if (!Array.isArray(state.players) || state.players.length === 0) return null;
  if (state.mode === "multi") {
    return state.players[state.multiSeatIndex] || state.players[0];
  }
  const myCharId = state.selectedCharIds?.[0];
  if (myCharId) {
    const matched = state.players.find(p => p.id === myCharId);
    if (matched) return matched;
  }
  return state.players[0];
}

function getViewerSeatIndex() {
  if (state.mode === "solo") {
    return state.activePlayerIndex;
  }
  return state.multiSeatIndex;
}

function getBoardRotationDeg() {
  const viewer = getViewerSeatIndex();
  if (state.mode === "solo") return 0;
  if (viewer === 0) return 0;
  if (viewer === 1) return 90;
  if (viewer === 2) return -90;
  return 0;
}

function rotatePointCW(x, y, deg) {
  const norm = ((deg % 360) + 360) % 360;
  if (norm === 90) return [-y, x];
  if (norm === 270) return [y, -x];
  if (norm === 180) return [-x, -y];
  return [x, y];
}

function getRotatedCardOffsets(offsets, deg, limit = 3) {
  if (!Array.isArray(offsets)) return [];
  const norm = ((deg % 360) + 360) % 360;
  const result = [];
  offsets.forEach(([dx, dy]) => {
    const bx = Number(dx);
    const by = Number(dy);
    if (Number.isNaN(bx) || Number.isNaN(by)) return;
    const [sx, sy] = norm === 0 ? [bx, by] : rotatePointCW(bx, by, norm);
    if (Math.abs(sx) <= limit && Math.abs(sy) <= limit) {
      if (!result.some(([ox, oy]) => ox === sx && oy === sy)) {
        result.push([sx, sy]);
      }
    }
  });
  return result;
}

function getBoardAlignedOffsetsForBossCard(card) {
  const safeCard = normalizeCardData(card);
  if (!safeCard || !Array.isArray(safeCard.offsets)) return [];
  const viewerSeat = getViewerSeatIndex();
  if (state.mode !== "multi" || viewerSeat === 0) {
    return getCardDisplayOffsets(safeCard.offsets, true);
  }
  const rot = getBoardRotationDeg() - 90;
  return getRotatedCardOffsets(safeCard.offsets, rot, 3);
}

function getCardDisplayOffsets(offsets, isBossCard = false, maxRadius = null) {
  if (!Array.isArray(offsets)) return [];
  const limit = maxRadius !== null ? maxRadius : (isBossCard ? 3 : 2);
  const result = [];
  offsets.forEach(([dx, dy]) => {
    const x = Number(dx);
    const y = Number(dy);
    if (!Number.isNaN(x) && !Number.isNaN(y) && Math.abs(x) <= limit && Math.abs(y) <= limit) {
      if (!result.some(([ox, oy]) => ox === x && oy === y)) {
        result.push([x, y]);
      }
    }
  });
  return result;
}

function getBossCardDetailDescription(card) {
  const safeCard = normalizeCardData(card);
  if (!safeCard) return "";

  const lines = [];
  if (safeCard.type === "move") {
    lines.push("種別：移動カード");
  } else {
    lines.push(`種別：攻撃カード（基礎威力 +${safeCard.power}）`);
  }

  if (safeCard.bossEffect === "titan_def_up") {
    lines.push(`固有効果：使用後、${safeCard.defBuffTurns || 2}ターンの間、自身の防御力 +${safeCard.defBuff || 5}`);
  } else if (safeCard.bossEffect === "reaper_dot") {
    const pct = Math.round((safeCard.dotRatio || 0.1) * 100);
    lines.push(`固有効果：命中した対象に「${safeCard.dotLabel || "呪詛"}」を付与（${safeCard.dotTurns || 2}ターン、毎ターン最大HPの${pct}%ダメージ）`);
  } else if (safeCard.desc) {
    lines.push(`効果：${safeCard.desc}`);
  } else {
    lines.push("効果：範囲内の対象に移動または攻撃を行う");
  }

  return lines.join("<br>");
}

function showBossCardDetailModal(card) {
  const safeCard = normalizeCardData(card);
  if (!safeCard) return;

  const overlay = document.getElementById("modal-overlay");
  overlay.dataset.modalType = "boss-card-detail";
  const content = document.getElementById("modal-content");

  const sealedNote =
    state.boss && state.boss.sealedCardUid && safeCard.uid === state.boss.sealedCardUid
      ? `<div style="color:#fbbf24; font-weight:bold; font-size:13px;">※このカードは次の敵ターン封印（使用不可）中です</div>`
      : "";

  content.innerHTML = `
    <div class="boss-card-detail-modal">
      <h3 style="color:#f87171; margin:0;">敵手札の詳細</h3>
      <div id="boss-card-detail-preview"></div>
      ${sealedNote}
      <div class="boss-card-detail-desc">
        ${getBossCardDetailDescription(safeCard)}
      </div>
      <div style="font-size:12px; color:#94a3b8;">
        ※赤枠の3×3が敵本体、色付きマスが移動先／攻撃範囲です
      </div>
    </div>
  `;

  const previewHost = content.querySelector("#boss-card-detail-preview");
  const alignedOffsets = getBoardAlignedOffsetsForBossCard(safeCard);
  previewHost.appendChild(createCardElement(safeCard, alignedOffsets, false, true, { disableDetailClick: true }));

  overlay.classList.remove("hidden");
}

function screenOffsetToBoardOffset(sx, sy, deg) {
  return rotatePointCW(sx, sy, deg);
}

function getEffectiveAtk(player) {
  return player.atk + (player.tempAtk || 0);
}

function getEffectiveDef(player) {
  return player.def + (player.tempDef || 0);
}

function getEffectiveBossDef() {
  if (!state.boss) return 0;
  return Math.max(0, Number(state.boss.def || 0) + Number(state.boss.tempDef || 0));
}

function initSlidingTokens() {
  const layer = document.getElementById("effect-layer");
  layer.querySelectorAll(".sliding-boss, .sliding-player").forEach(el => el.remove());

  const bossEl = document.createElement("div");
  bossEl.id = "token-boss";
  bossEl.className = "sliding-boss";

  const bossImg = document.createElement("img");
  bossImg.src = state.boss.image;
  bossImg.alt = state.boss.name;
  bossImg.className = "boss-sprite";

  const bossFallback = document.createElement("span");
  bossFallback.className = "token-label";
  bossFallback.textContent = "ENEMY";
  bossFallback.style.display = "none";

  bossImg.addEventListener("error", () => {
    bossImg.style.display = "none";
    bossFallback.style.display = "inline-block";
  });

  bossEl.appendChild(bossImg);
  bossEl.appendChild(bossFallback);
  layer.appendChild(bossEl);

  state.players.forEach((p, idx) => {
    const pEl = document.createElement("div");
    pEl.id = `token-player-${idx}`;
    pEl.className = "sliding-player";
    pEl.style.backgroundColor = p.color;

    const img = document.createElement("img");
    img.src = p.image;
    img.alt = p.name;
    img.className = "token-sprite";

    const fallback = document.createElement("span");
    fallback.className = "token-label";
    fallback.textContent = p.short;
    fallback.style.display = "none";

    img.addEventListener("error", () => {
      img.style.display = "none";
      fallback.style.display = "inline-block";
    });

    pEl.appendChild(img);
    pEl.appendChild(fallback);
    layer.appendChild(pEl);
  });

  syncTokenPositions();
}

function syncTokenPositions() {
  const rot = getBoardRotationDeg();
  const bossEl = document.getElementById("token-boss");
  if (bossEl && state.boss) {
    const bx = (state.boss.x - 1) * CELL_PX;
    const by = (state.boss.y - 1) * CELL_PX;
    bossEl.style.transform = `translate3d(${bx}px, ${by}px, 0)`;
    const bossSprite = bossEl.querySelector(".boss-sprite");
    if (bossSprite) bossSprite.style.transform = `rotate(${-rot}deg)`;
    const bLabel = bossEl.querySelector(".token-label");
    if (bLabel) bLabel.style.transform = `rotate(${-rot}deg)`;
  }

  state.players.forEach((p, idx) => {
    const pEl = document.getElementById(`token-player-${idx}`);
    if (!pEl) return;
    if (p.hp <= 0) {
      pEl.style.display = "none";
      return;
    }
    pEl.style.display = "flex";
    const px = p.x * CELL_PX;
    const py = p.y * CELL_PX;
    const isActive = idx === state.activePlayerIndex && state.phase === "player";
    pEl.className = "sliding-player" + (isActive ? " active-turn" : "");
    pEl.style.transform = `translate3d(${px}px, ${py}px, 0)`;

    const sprite = pEl.querySelector(".token-sprite");
    if (sprite) sprite.style.transform = `rotate(${-rot}deg)`;
    const pLabel = pEl.querySelector(".token-label");
    if (pLabel) pLabel.style.transform = `rotate(${-rot}deg)`;
  });
}

function triggerAttackFlash(cells) {
  const layer = document.getElementById("effect-layer");
  if (!layer || !cells || cells.length === 0) return;

  cells.forEach(({ x, y }) => {
    if (x < 0 || x >= BOARD_SIZE || y < 0 || y >= BOARD_SIZE) return;
    const flash = document.createElement("div");
    flash.className = "attack-flash-cell";
    flash.style.left = `${x * CELL_PX}px`;
    flash.style.top = `${y * CELL_PX}px`;
    layer.appendChild(flash);
    setTimeout(() => flash.remove(), 680);
  });
}

// =========================================================
// 7. カード効果範囲の計算
// =========================================================
function getModifiedOffsets(player, card) {
  const safeCard = normalizeCardData(card);
  if (!player || !safeCard || !Array.isArray(safeCard.offsets)) {
    return [];
  }

  let offsets = safeCard.offsets.map(([dx, dy]) => [Number(dx), Number(dy)]);

  const extendOffsets = (srcOffsets) => {
    const result = srcOffsets.map(([dx, dy]) => [dx, dy]);
    srcOffsets.forEach(([dx, dy]) => {
      if (Number.isNaN(dx) || Number.isNaN(dy)) return;

      // すでに ±3 に達している場合はこれ以上外へ出さない
      if (Math.abs(dx) >= 3 || Math.abs(dy) >= 3) return;

      const nx = dx !== 0 ? dx + Math.sign(dx) : 0;
      const ny = dy !== 0 ? dy + Math.sign(dy) : 0;

      // 元の座標から変化しており、±3 以内に収まるマスを追加
      if ((nx !== dx || ny !== dy) && Math.abs(nx) <= 3 && Math.abs(ny) <= 3) {
        if (!result.some(([ox, oy]) => ox === nx && oy === ny)) {
          result.push([nx, ny]);
        }
      }
    });
    return result;
  };

  if (player.id === "balance" && safeCard.type === "move") {
    offsets = extendOffsets(offsets);
  }
  if (player.id === "attacker" && safeCard.type === "attack") {
    offsets = extendOffsets(offsets);
  }

  return offsets;
}

function getBoardAlignedOffsetsForPlayer(player, card) {
  const baseOffsets = getModifiedOffsets(player, card);
  const rot = getBoardRotationDeg();
  const norm = ((rot % 360) + 360) % 360;
  if (norm === 0) return baseOffsets;

  const converted = [];
  baseOffsets.forEach(([sx, sy]) => {
    const [bx, by] = screenOffsetToBoardOffset(sx, sy, norm);
    if (!converted.some(([ox, oy]) => ox === bx && oy === by)) {
      converted.push([bx, by]);
    }
  });
  return converted;
}

function getBlockedMoveCellsByPlayer(player, card) {
  if (!card || card.type !== "move") return [];
  const offsets = getBoardAlignedOffsetsForPlayer(player, card);
  const blocked = [];

  offsets.forEach(([dx, dy]) => {
    const tx = player.x + dx;
    const ty = player.y + dy;
    if (tx < 0 || tx >= BOARD_SIZE || ty < 0 || ty >= BOARD_SIZE) return;
    const hasAlivePlayer = state.players.some(p => p.hp > 0 && p.x === tx && p.y === ty);
    if (hasAlivePlayer && !blocked.some(c => c.x === tx && c.y === ty)) {
      blocked.push({ x: tx, y: ty });
    }
  });

  return blocked;
}

function getBossBlockedMoveCellsByPlayer(card) {
  const safeCard = normalizeCardData(card);
  if (!safeCard || safeCard.type !== "move" || !state.boss) return [];
  const blocked = [];

  safeCard.offsets.forEach(([dx, dy]) => {
    const nx = state.boss.x + dx;
    const ny = state.boss.y + dy;
    if (nx < 1 || nx > BOARD_SIZE - 2 || ny < 1 || ny > BOARD_SIZE - 2) return;
    const overlapsPlayer = state.players.some(p => p.hp > 0 && Math.abs(p.x - nx) <= 1 && Math.abs(p.y - ny) <= 1);
    if (overlapsPlayer && !blocked.some(c => c.x === nx && c.y === ny)) {
      blocked.push({ x: nx, y: ny });
    }
  });

  return blocked;
}

function getValidTargetCells(player, card) {
  const safeCard = normalizeCardData(card);
  if (!player || !safeCard) return [];

  if (safeCard.type === "heal") {
    return state.players
      .filter(p => p.hp > 0)
      .map(p => ({ x: p.x, y: p.y, targetPlayer: p }));
  }

  const offsets = getBoardAlignedOffsetsForPlayer(player, safeCard);
  const validCells = [];

  offsets.forEach(([dx, dy]) => {
    const tx = player.x + dx;
    const ty = player.y + dy;
    if (tx < 0 || tx >= BOARD_SIZE || ty < 0 || ty >= BOARD_SIZE) return;
    if (state.sealedCells.has(`${tx},${ty}`)) return;

    if (safeCard.type === "move") {
      if (tx === player.x && ty === player.y) return;
      if (isBossCell(tx, ty)) return;
      if (state.players.some(p => p.hp > 0 && p.x === tx && p.y === ty)) return;
      if (!validCells.some(c => c.x === tx && c.y === ty)) {
        validCells.push({ x: tx, y: ty });
      }
    } else if (safeCard.type === "attack") {
      if (state.players.some(p => p.hp > 0 && p.x === tx && p.y === ty)) return;
      if (!validCells.some(c => c.x === tx && c.y === ty)) {
        validCells.push({ x: tx, y: ty });
      }
    }
  });

  return validCells;
}

function isBossCell(x, y) {
  if (!state.boss) return false;
  return Math.abs(x - state.boss.x) <= 1 && Math.abs(y - state.boss.y) <= 1;
}

function applySpecialRandomEffect(player) {
  if (player.id !== "special" || player.hp <= 0) return;

  const roll = Math.floor(Math.random() * 4);
  if (roll === 0) {
    player.hp = Math.min(player.maxHp, player.hp + 5);
    addLog(`【特殊型ランダム効果】${player.name} のHPが5回復！`);
  } else if (roll === 1) {
    player.tempAtk = (player.tempAtk || 0) + 3;
    addLog(`【特殊型ランダム効果】次の自分のターンまで ${player.name} の攻撃力が3上昇！`);
  } else if (roll === 2) {
    player.tempDef = (player.tempDef || 0) + 3;
    addLog(`【特殊型ランダム効果】次の自分のターンまで ${player.name} の防御力が3上昇！`);
  } else {
    addLog(`【特殊型ランダム効果】${player.name} は何も起きなかった…。`);
  }
}

// =========================================================
// 8. プレイヤー行動・ターン進行処理
// =========================================================
function selectCard(cardIndex) {
  if (!canLocalHumanAct()) return;

  if (state.selectedCardIndex === cardIndex) {
    state.selectedCardIndex = null;
  } else {
    state.selectedCardIndex = cardIndex;
  }
  renderAll();
}

async function discardSelectedCard() {
  if (!canLocalHumanAct() || state.selectedCardIndex === null) return;

  if (mp.online && !mp.isHost) {
    await sendActionToHost({ type: "discard_card", cardIndex: state.selectedCardIndex });
    state.selectedCardIndex = null;
    renderAll();
    return;
  }

  const player = state.players[state.activePlayerIndex];
  const discarded = normalizeCardData(player.hand.splice(state.selectedCardIndex, 1)[0]);
  if (discarded) {
    state.playerDiscard.push(discarded);
    addLog(`${player.name} は「${discarded.name}」を捨てた。`);
  }
  state.selectedCardIndex = null;
  renderAll();

  if (mp.online && mp.isHost) {
    await syncGameStateToFirebase();
  }
}

async function handleCellClick(x, y) {
  if (state.isGameOver || state.screenMode !== "battle") return;
  if (state.isAnimating) return;
  if (!canLocalHumanAct() || state.selectedCardIndex === null) return;

  const player = state.players[state.activePlayerIndex];
  const cardIndex = Number(state.selectedCardIndex);
  const card = normalizeCardData(player?.hand?.[cardIndex]);
  if (!player || !card) return;

  const clickX = Number(x);
  const clickY = Number(y);
  const validTargets = getValidTargetCells(player, card);
  const matched = validTargets.find(
    c => Number(c.x) === clickX && Number(c.y) === clickY
  );

  if (!matched) return;

  if (mp.online && !mp.isHost) {
    state.selectedCardIndex = null;
    renderAll();
    addLog(`${player.name} が「${card.name}」(${clickX}, ${clickY}) をホストへ送信中...`);
    await sendActionToHost({
      type: "use_card",
      cardIndex: cardIndex,
      x: clickX,
      y: clickY
    });
    return;
  }

  await executePlayerCard(
    player,
    cardIndex,
    clickX,
    clickY,
    matched.targetPlayer || null
  );

  if (mp.online && mp.isHost) {
    await syncGameStateToFirebase();
  }
}

async function executePlayerCard(player, cardIndex, targetX, targetY, healTarget = null, skipGameOverModal = false) {
  if (!player || !Array.isArray(player.hand)) return;
  const rawCard = player.hand[cardIndex];
  const card = normalizeCardData(rawCard);
  if (!card) return;

  state.isAnimating = true;
  state.hoveredBossCard = null;
  player.hand.splice(cardIndex, 1);
  state.playerDiscard.push(card);
  state.selectedCardIndex = null;
  renderAll();

  try {
    if (card.type === "move") {
      const nextX = Number(targetX);
      const nextY = Number(targetY);
      player.x = nextX;
      player.y = nextY;
      playSe("allyMove");
      syncTokenPositions();
      addLog(`${player.name} が「${card.name}」で (${nextX}, ${nextY}) へ移動。`);

      // --- 移動カードの固有能力（R / SR） ---
      if (card.effectType === "move_draw1") {
        const drawn = drawCards(state.playerDeck, state.playerDiscard, 1);
        player.hand.push(...drawn);
        if (drawn.length) addLog(`【能力】山札から「${drawn[0].name}」を1枚ドロー！`);
      } else if (card.effectType === "swap_one_card") {
        const ally = state.players
          .filter(p => p.hp > 0 && p.index !== player.index && p.hand.length > 0)
          .sort((a, b) => dist(a, player) - dist(b, player))[0];
        if (ally && player.hand.length > 0) {
          const myIdx = Math.floor(Math.random() * player.hand.length);
          const allyIdx = Math.floor(Math.random() * ally.hand.length);
          const myCard = normalizeCardData(player.hand[myIdx]);
          player.hand[myIdx] = normalizeCardData(ally.hand[allyIdx]);
          ally.hand[allyIdx] = myCard;
          addLog(`【能力】${ally.name} と手札を1枚交換（「${myCard.name}」⇄「${player.hand[myIdx].name}」）！`);
        }
      } else if (card.effectType === "blood_charge") {
        player.hp = Math.max(1, player.hp - 5);
        player.tempAtk = (player.tempAtk || 0) + 12;
        addLog(`【能力】HPを5消費（残HP:${player.hp}）し、攻撃力+12！`);
      } else if (card.effectType === "move_def4") {
        player.tempDef = (player.tempDef || 0) + 4;
        addLog(`【能力】次の自分ターンまで防御力+4！`);
      } else if (card.effectType === "party_aura") {
        state.players.forEach(p => {
          if (p.hp > 0) {
            p.tempAtk = (p.tempAtk || 0) + 4;
            p.tempDef = (p.tempDef || 0) + 4;
          }
        });
        addLog(`【能力】生存味方全員の攻撃力+4・防御力+4！`);
      }
      await sleep(340);

    } else if (card.type === "attack") {
      const validTargets = getValidTargetCells(player, card);
      const flashCells = validTargets.map(c => ({ x: Number(c.x), y: Number(c.y) }));
      const flashId = `flash_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      state.lastAttackFlash = { id: flashId, seType: "allyAttack", cells: flashCells };
      state.lastAppliedFlashId = flashId;

      // 必殺系：使用時コスト
      let bonusFixedDmg = 0;
      if (card.effectType === "discard_all_burst") {
        const discardCnt = player.hand.length;
        if (discardCnt > 0) {
          state.playerDiscard.push(...normalizeCardArray(player.hand.splice(0, discardCnt)));
          bonusFixedDmg += discardCnt * 10;
          addLog(`【必殺】残り手札 ${discardCnt} 枚をすべて破棄！追加ダメージ +${bonusFixedDmg}！`);
        }
      } else if (card.effectType === "half_hp_sacrifice") {
        const sac = Math.floor(player.hp / 2);
        player.hp = Math.max(1, player.hp - sac);
        bonusFixedDmg += sac;
        addLog(`【必殺】HP ${sac} を犠牲にした（残HP:${player.hp}）！追加ダメージ +${bonusFixedDmg}！`);
      }

      playSe("allyAttack");
      triggerAttackFlash(flashCells);
      const hitBoss = validTargets.some(c => isBossCell(c.x, c.y));
      if (hitBoss && state.boss) {
        const rawDmg = Math.max(1, getEffectiveAtk(player) + card.power - getEffectiveBossDef());
        const dmg = Math.max(1, Math.round(rawDmg * (2 / 3))) + bonusFixedDmg;
        state.boss.hp = Math.max(0, state.boss.hp - dmg);
        addLog(`${player.name} の「${card.name}」！ ${state.boss.name} に ${dmg} ダメージ！`);

        // --- 攻撃ヒット時の固有能力（R / SR） ---
        if (card.effectType === "apply_poison") {
          state.boss.poisonTurns = Math.max(state.boss.poisonTurns || 0, 3);
          addLog(`【毒付与】${state.boss.name} を3ターン毒状態にした！`);
        } else if (card.effectType === "debuff_atk") {
          state.boss.debuffAtk = Math.max(state.boss.debuffAtk || 0, 5);
          state.boss.debuffAtkTurns = 2;
          addLog(`【弱体】${state.boss.name} の攻撃力を2ターン -5 低下！`);
        } else if (card.effectType === "shred_def") {
          state.boss.def = Math.max(0, state.boss.def - 2);
          addLog(`【破砕】${state.boss.name} の防御力を永続で -2 削った（残防御:${state.boss.def}）！`);
        } else if (card.effectType === "hit_and_buff") {
          player.tempAtk = (player.tempAtk || 0) + 4;
          addLog(`【連撃態勢】${player.name} の攻撃力+4！`);
        } else if (card.effectType === "grand_debuff") {
          state.boss.debuffAtk = Math.max(state.boss.debuffAtk || 0, 6);
          state.boss.debuffAtkTurns = 2;
          state.boss.def = Math.max(0, state.boss.def - 3);
          state.boss.poisonTurns = Math.max(state.boss.poisonTurns || 0, 3);
          addLog(`【閃光デバフ】敵の攻撃-6(2T)・防御-3・毒(3T)を同時に付与！`);
        } else if (card.effectType === "strip_enemy_card") {
          if (state.boss.hand && state.boss.hand.length > 0) {
            const rIdx = Math.floor(Math.random() * state.boss.hand.length);
            const stripped = normalizeCardData(state.boss.hand.splice(rIdx, 1)[0]);
            if (stripped) {
              state.bossDiscard.push(stripped);
              addLog(`【手札破壊】敵の公開手札「${stripped.name}」を強制破棄させた！`);
            }
          }
        }
      } else {
        addLog(`${player.name} は「${card.name}」を放ったが敵に届かなかった。`);
      }
      await sleep(520);

    } else if (card.type === "heal") {
      playSe("heal");
      if (card.effectType === "rally_all") {
        const healAmt = Number(card.healAmount ?? 15);
        const atkBuff = Number(card.buffAtk ?? 3);
        const summaries = [];
        state.players.forEach(p => {
          if (p.hp > 0) {
            const before = p.hp;
            p.hp = Math.min(p.maxHp, p.hp + healAmt);
            p.tempAtk = (p.tempAtk || 0) + atkBuff;
            summaries.push(`${p.name}: HP+${p.hp - before}/攻+${atkBuff}`);
          }
        });
        addLog(`${player.name} が「${card.name}」を発動！（${summaries.join(" / ")}）`);
      } else if (card.effectType === "iron_stance") {
        const target = healTarget || state.players.find(p => p.hp > 0 && p.x === targetX && p.y === targetY) || player;
        const healAmt = Number(card.healAmount ?? 10);
        const defBuff = Number(card.buffDef ?? 6);
        const before = target.hp;
        target.hp = Math.min(target.maxHp, target.hp + healAmt);
        target.tempDef = (target.tempDef || 0) + defBuff;
        addLog(`${player.name} が「${card.name}」を使用！ ${target.name} のHP+${target.hp - before}、防御+${defBuff}！`);
      } else if (card.effectType === "swap_full_hand") {
        const target = healTarget || state.players.find(p => p.hp > 0 && p.x === targetX && p.y === targetY);
        if (target && target.index !== player.index) {
          const temp = normalizeCardArray(player.hand);
          player.hand = normalizeCardArray(target.hand);
          target.hand = temp;
          player.hand.push(...drawCards(state.playerDeck, state.playerDiscard, 1));
          target.hand.push(...drawCards(state.playerDeck, state.playerDiscard, 1));
          addLog(`【戦術共有】${player.name} と ${target.name} が手札を総入れ替えし、互いに1枚ドロー！`);
        } else {
          player.hand.push(...drawCards(state.playerDeck, state.playerDiscard, 2));
          addLog(`【戦術共有】対象が自分自身のため、山札から2枚ドロー！`);
        }
      } else if (card.effectType === "seal_enemy_hand") {
        const enemyAtkCards = (state.boss?.hand || []).filter(c => c && c.type === "attack");
        if (enemyAtkCards.length > 0) {
          const sealed = enemyAtkCards[Math.floor(Math.random() * enemyAtkCards.length)];
          state.boss.sealedCardUid = sealed.uid;
          addLog(`【手札封印】敵の攻撃カード「${sealed.name}」を次の敵ターン使用不可にした！`);
        } else {
          addLog(`【手札封印】敵の手札に攻撃カードがなかった。`);
        }
        player.hand.push(...drawCards(state.playerDeck, state.playerDiscard, 1));
      } else if (card.effectType === "forbidden_might") {
        const costHp = Number(card.selfCostHp ?? 15);
        const atkBuff = Number(card.buffAtk ?? 12);
        player.hp = Math.max(1, player.hp - costHp);
        player.tempAtk = (player.tempAtk || 0) + atkBuff;
        const atkIdx = state.playerDeck.findIndex(c => c && c.type === "attack");
        if (atkIdx !== -1) {
          const [searched] = state.playerDeck.splice(atkIdx, 1);
          const normSearched = normalizeCardData(searched);
          if (normSearched) player.hand.push(normSearched);
          addLog(`${player.name} が「${card.name}」を発動！ HP-${costHp} / 攻+${atkBuff}＆「${normSearched ? normSearched.name : "攻撃カード"}」をサーチ！`);
        } else {
          addLog(`${player.name} が「${card.name}」を発動！ HP-${costHp} / 攻+${atkBuff}！`);
        }
      } else {
        const target = healTarget || state.players.find(p => p.hp > 0 && p.x === targetX && p.y === targetY) || player;
        target.hp = target.maxHp;
        addLog(`${player.name} が「${card.name}」を使用！ ${target.name} のHPが全回復 (${target.hp}/${target.maxHp})！`);
      }
      await sleep(420);
    }

    applySpecialRandomEffect(player);
  } catch (err) {
    console.error("executePlayerCard error:", err);
  } finally {
    state.isAnimating = false;
  }

  renderAll();
  if (!skipGameOverModal) {
    checkGameOver();
  } else if (state.boss && state.players.every(p => p.hp <= 0)) {
    state.isGameOver = true;
  }
}

async function useSpecialRedraw() {
  if (!canLocalHumanAct()) return;
  const player = state.players[state.activePlayerIndex];
  if (player.id !== "special" || state.usedSpecialRedraw) return;

  if (mp.online && !mp.isHost) {
    await sendActionToHost({ type: "special_redraw" });
    return;
  }

  const currentCount = player.hand.length;
  if (currentCount <= 0) {
    addLog(`${player.name} は手札が0枚のため引き直せなかった。`);
    return;
  }

  state.usedSpecialRedraw = true;
  state.playerDiscard.push(...normalizeCardArray(player.hand.splice(0, currentCount)));
  player.hand = normalizeCardArray(drawCards(state.playerDeck, state.playerDiscard, currentCount));
  state.selectedCardIndex = null;
  addLog(`${player.name} が特殊能力で手札 ${currentCount} 枚を引き直した！`);
  renderAll();

  if (mp.online && mp.isHost) {
    await syncGameStateToFirebase();
  }
}

async function endCurrentPlayerTurn(fromHostQueue = false) {
  if (state.isAnimating || state.isGameOver) return;
  if (!fromHostQueue && !canLocalHumanAct()) return;

  if (mp.online && !mp.isHost) {
    state.selectedCardIndex = null;
    await sendActionToHost({ type: "end_turn" });
    renderAll();
    return;
  }

  const player = state.players[state.activePlayerIndex];

  if (player.id === "defender" && player.hp > 0) {
    player.hp = Math.min(player.maxHp, player.hp + 8);
    addLog(`${player.name} の防御能力でHPが8回復。`);
  }

  const need = 5 - player.hand.length;
  if (need > 0) {
    player.hand.push(...drawCards(state.playerDeck, state.playerDiscard, need));
  }

  state.selectedCardIndex = null;
  state.usedSpecialRedraw = false;
  advanceToNextAlivePlayer();

  if (mp.online && mp.isHost) {
    await syncGameStateToFirebase();
  }
}

function preparePlayerTurnBuffs(player) {
  if (player.tempAtk || player.tempDef) {
    player.tempAtk = 0;
    player.tempDef = 0;
  }
}

function advanceToNextAlivePlayer() {
  let nextIdx = state.activePlayerIndex + 1;
  while (nextIdx < state.players.length && state.players[nextIdx].hp <= 0) {
    nextIdx++;
  }

  if (nextIdx < state.players.length) {
    state.activePlayerIndex = nextIdx;
    const nextPlayer = state.players[nextIdx];
    preparePlayerTurnBuffs(nextPlayer);
    renderAll();

    if (nextPlayer.isAllyCpu && (!mp.online || mp.isHost)) {
      setTimeout(() => runAllyCpuTurn(nextPlayer), 650);
    }
  } else {
    state.phase = "boss";
    renderAll();
    if (!mp.online || mp.isHost) {
      setTimeout(runBossTurn, 750);
    }
  }
}

async function runAllyCpuTurn(ally) {
  if (state.isGameOver || state.screenMode !== "battle") return;
  if (mp.online && !mp.isHost) return;

  const actor = state.players[state.activePlayerIndex] || ally;
  if (!actor || actor.hp <= 0) return;

  state.isAnimating = true;
  let acted = false;

  try {
    actor.hand = normalizeCardArray(actor.hand);

    const healIdx = actor.hand.findIndex(c => c && c.type === "heal");
    if (healIdx !== -1) {
      const injured = state.players.find(p => p.hp > 0 && p.hp <= p.maxHp * 0.4);
      if (injured) {
        await executePlayerCard(actor, healIdx, injured.x, injured.y, injured, true);
        acted = true;
      }
    }

    let cpuMoveCount = 0;
    while (cpuMoveCount < 2 && !state.isGameOver && state.boss && state.boss.hp > 0) {
      const currentActor = state.players[state.activePlayerIndex] || actor;
      const moveIdx = currentActor.hand.findIndex(c => c && c.type === "move");
      if (moveIdx === -1) break;

      const rawMoveCard = currentActor.hand[moveIdx];
      const targets = getValidTargetCells(currentActor, rawMoveCard).filter(
        t => Number.isFinite(Number(t.x)) && Number.isFinite(Number(t.y))
      );
      if (targets.length === 0) break;

      targets.sort((a, b) => dist(a, state.boss) - dist(b, state.boss));
      const moveCard = normalizeCardData(currentActor.hand.splice(moveIdx, 1)[0]);
      if (!moveCard) break;

      cpuMoveCount++;
      const nextX = Number(targets[0].x);
      const nextY = Number(targets[0].y);
      state.playerDiscard.push(moveCard);
      currentActor.x = nextX;
      currentActor.y = nextY;
      playSe("allyMove");
      syncTokenPositions();
      addLog(`${currentActor.name} が「${moveCard.name}」(${cpuMoveCount}/2回目)で (${currentActor.x}, ${currentActor.y}) へ移動。`);
      applySpecialRandomEffect(currentActor);
      acted = true;
      renderAll();
      if (mp.online && mp.isHost) {
        await syncGameStateToFirebase();
      }
      await sleep(450);
    }

    let cpuAttackCount = 0;
    while (cpuAttackCount < 2 && state.boss && state.boss.hp > 0 && !state.isGameOver) {
      const atkActor = state.players[state.activePlayerIndex] || actor;
      const atkIdx = atkActor.hand.findIndex(c => {
        if (!c || c.type !== "attack") return false;
        return getValidTargetCells(atkActor, c).some(cell => isBossCell(cell.x, cell.y));
      });
      if (atkIdx === -1) break;

      const atkCard = normalizeCardData(atkActor.hand.splice(atkIdx, 1)[0]);
      if (!atkCard) break;

      cpuAttackCount++;
      state.playerDiscard.push(atkCard);
      const validTargets = getValidTargetCells(atkActor, atkCard);
      const flashCells = validTargets.map(c => ({ x: Number(c.x), y: Number(c.y) }));
      const flashId = `flash_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      state.lastAttackFlash = { id: flashId, seType: "allyAttack", cells: flashCells };
      state.lastAppliedFlashId = flashId;

      playSe("allyAttack");
      triggerAttackFlash(flashCells);
      const rawDmg = Math.max(1, getEffectiveAtk(atkActor) + atkCard.power - getEffectiveBossDef());
      const dmg = Math.max(1, Math.round(rawDmg * (2 / 3)));
      state.boss.hp = Math.max(0, state.boss.hp - dmg);
      addLog(`${atkActor.name} の「${atkCard.name}」(${cpuAttackCount}/2回目)！ ${state.boss.name} に ${dmg} ダメージ！`);
      applySpecialRandomEffect(atkActor);
      acted = true;
      renderAll();
      if (mp.online && mp.isHost) {
        await syncGameStateToFirebase();
      }
      await sleep(600);
    }

    const cpu = state.players[state.activePlayerIndex] || actor;
    if (!acted && cpu && Array.isArray(cpu.hand) && cpu.hand.length > 0 && state.boss && state.boss.hp > 0 && !state.isGameOver) {
      const discardCount = Math.min(2, cpu.hand.length);
      for (let i = 0; i < discardCount; i++) {
        if (cpu.hand.length === 0) break;
        const randIdx = Math.floor(Math.random() * cpu.hand.length);
        const discarded = normalizeCardData(cpu.hand.splice(randIdx, 1)[0]);
        if (discarded) {
          state.playerDiscard.push(discarded);
          addLog(`${cpu.name} は行動できず「${discarded.name}」を捨てた。`);
        }
      }
      renderAll();
      await sleep(450);
    }
  } catch (err) {
    console.error("runAllyCpuTurn error:", err);
  } finally {
    state.isAnimating = false;
  }

  if (mp.online && mp.isHost) {
    await syncGameStateToFirebase();
  }
  if (!state.isGameOver && !checkGameOver()) {
    endCurrentPlayerTurn(true);
  }
}

// =========================================================
// 9. ボス/雑魚のAI行動 & 凶悪ギミック
// =========================================================
function updateExpiredSealedCells() {
  let releasedCount = 0;
  for (const [key, sealedTurn] of state.sealedCells.entries()) {
    if (state.turn - sealedTurn >= 8) {
      state.sealedCells.delete(key);
      releasedCount++;
    }
  }
  if (releasedCount > 0) {
    addLog(`封印から8ターン経過し、${releasedCount}マスの封印が解除された！`);
  }
}

function drawGuaranteedMoveCardForBoss(targetHandSize = 5) {
  const need = targetHandSize - state.boss.hand.length;
  if (need > 0) {
    state.boss.hand.push(...drawCards(state.bossDeck, state.bossDiscard, need));
  }

  const currentMoveCount = state.boss.hand.filter(c => c && c.type === "move").length;
  if (currentMoveCount === 0) {
    let moveIdx = state.bossDeck.findIndex(c => c && c.type === "move");
    if (moveIdx === -1 && state.bossDiscard.length > 0) {
      state.bossDeck.push(...shuffle(normalizeCardArray(state.bossDiscard.splice(0, state.bossDiscard.length))));
      addLog("山札が切れたため、捨札をシャッフルして山札を再構築しました。");
      moveIdx = state.bossDeck.findIndex(c => c && c.type === "move");
    }
    if (moveIdx !== -1) {
      const pickedMove = normalizeCardData(state.bossDeck.splice(moveIdx, 1)[0]);
      if (pickedMove) {
        if (state.boss.hand.length >= targetHandSize) {
          const replaceIdx = state.boss.hand.findIndex(c => c && c.type !== "move");
          if (replaceIdx !== -1) {
            const replaced = normalizeCardData(state.boss.hand.splice(replaceIdx, 1, pickedMove)[0]);
            if (replaced) state.bossDiscard.push(replaced);
          } else {
            const replaced = normalizeCardData(state.boss.hand.pop());
            if (replaced) state.bossDiscard.push(replaced);
            state.boss.hand.push(pickedMove);
          }
        } else {
          state.boss.hand.push(pickedMove);
        }
        addLog(`【バハムート能力】移動カード「${pickedMove.name}」を手札に加えた！`);
      }
    }
  }
}

async function runBossTurn() {
  if (!state.boss || state.boss.hp <= 0 || state.isGameOver) return;
  if (mp.online && !mp.isHost) return;

  state.isAnimating = true;
  state.hoveredBossCard = null;
  addLog(`--- 「${state.boss.name}」のターン ---`);

  const MAX_MOVES = 2;
  const MAX_ATTACKS = 2;
  let moveCount = 0;
  let attackCount = 0;
  let acted = false;

  const getAlivePlayers = () => state.players.filter(p => p.hp > 0);

  const pickTargetPlayer = (alivePlayers) => {
    if (!alivePlayers.length) return null;
    if (state.boss.aiType === "finisher") {
      return [...alivePlayers].sort((a, b) => a.hp - b.hp)[0];
    }
    return [...alivePlayers].sort((a, b) => dist(a, state.boss) - dist(b, state.boss))[0];
  };

  const canAttackNow = (alivePlayers) => {
    if (attackCount >= MAX_ATTACKS || !alivePlayers.length) return false;
    return state.boss.hand.some(card => {
      if (!card || card.type !== "attack") return false;
      if (state.boss.sealedCardUid && card.uid === state.boss.sealedCardUid) return false;
      return getBossCardCells(state.boss.x, state.boss.y, card).some(c =>
        alivePlayers.some(p => p.x === c.x && p.y === c.y)
      );
    });
  };

  const performAttacksWhilePossible = async (alivePlayers) => {
    while (attackCount < MAX_ATTACKS && getAlivePlayers().length > 0) {
      const currentAlive = getAlivePlayers();
      const atkIdx = state.boss.hand.findIndex(card => {
        if (!card || card.type !== "attack") return false;
        if (state.boss.sealedCardUid && card.uid === state.boss.sealedCardUid) return false;
        return getBossCardCells(state.boss.x, state.boss.y, card).some(c =>
          currentAlive.some(p => p.x === c.x && p.y === c.y)
        );
      });
      if (atkIdx === -1) break;

      const card = normalizeCardData(state.boss.hand.splice(atkIdx, 1)[0]);
      if (!card) break;

      attackCount++;
      acted = true;
      state.bossDiscard.push(card);

      const hitCells = getBossCardCells(state.boss.x, state.boss.y, card);
      const flashCells = hitCells.map(c => ({ x: Number(c.x), y: Number(c.y) }));
      const flashId = `flash_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      state.lastAttackFlash = { id: flashId, seType: "enemyAttack", cells: flashCells };
      state.lastAppliedFlashId = flashId;

      playSe("enemyAttack");
      triggerAttackFlash(flashCells);

      const effectiveBossAtk = Math.max(1, state.boss.atk - (state.boss.debuffAtk || 0));
      currentAlive.forEach(p => {
        if (hitCells.some(c => c.x === p.x && c.y === p.y)) {
          const dmg = Math.max(1, effectiveBossAtk + card.power - getEffectiveDef(p));
          p.hp = Math.max(0, p.hp - dmg);
          addLog(`${state.boss.name} の「${card.name}」(${attackCount}/${MAX_ATTACKS}回目)！ ${p.name} に ${dmg} ダメージ！`);
          if (card.bossEffect === "titan_def_up") {
            const bVal = Number(card.defBuff || 5);
            state.boss.tempDef = Math.max(state.boss.tempDef || 0, bVal);
            state.boss.tempDefTurns = Number(card.defBuffTurns || 2);
          } else if (card.bossEffect === "reaper_dot") {
            const turns = Number(card.dotTurns || 2);
            const ratio = Number(card.dotRatio || 0.1);
            p.dotTurns = Math.max(p.dotTurns || 0, turns);
            p.dotRatio = Math.max(p.dotRatio || 0, ratio);
            p.dotLabel = card.dotLabel || "呪詛";
            addLog(`【タナトス固有】${p.name} に「${p.dotLabel}」(${turns}ターン継続ダメージ)を付与！`);
          }
        }
      });

      renderAll();
      if (mp.online && mp.isHost) {
        await syncGameStateToFirebase();
      }
      await sleep(680);
    }
  };

  const performSingleMoveTowardTarget = async (targetPlayer) => {
    if (moveCount >= MAX_MOVES || !targetPlayer) return false;

    const moveIndices = [];
    state.boss.hand.forEach((c, idx) => {
      if (c && c.type === "move") moveIndices.push(idx);
    });

    for (const mIdx of moveIndices) {
      const card = normalizeCardData(state.boss.hand[mIdx]);
      if (!card) continue;
      const candidates = getBossMoveCandidates(card);
      if (candidates.length > 0) {
        state.boss.hand.splice(mIdx, 1);
        moveCount++;
        acted = true;
        candidates.sort((a, b) => dist(a, targetPlayer) - dist(b, targetPlayer));
        state.boss.x = candidates[0].x;
        state.boss.y = candidates[0].y;
        state.bossDiscard.push(card);

        playSe("enemyMove");
        syncTokenPositions();
        addLog(`${state.boss.name} が「${card.name}」(${moveCount}/${MAX_MOVES}回目)で (${state.boss.x}, ${state.boss.y}) へ移動。`);
        renderAll();

        if (card.bossEffect === "titan_def_up") {
          const bVal = Number(card.defBuff || 6);
          state.boss.tempDef = Math.max(state.boss.tempDef || 0, bVal);
          state.boss.tempDefTurns = Number(card.defBuffTurns || 2);
          addLog(`【ギガース固有】防御力が ${card.defBuffTurns || 2} ターン +${bVal} 上昇！`);
        }

        if (mp.online && mp.isHost) {
          await syncGameStateToFirebase();
        }
        await sleep(550);
        return true;
      }
    }

    return false;
  };

  try {
    const initialAlive = getAlivePlayers();
    if (initialAlive.length === 0) return;

    if (canAttackNow(initialAlive)) {
      await performAttacksWhilePossible(getAlivePlayers());
    }

    while (moveCount < MAX_MOVES && getAlivePlayers().length > 0) {
      const aliveNow = getAlivePlayers();
      const targetPlayer = pickTargetPlayer(aliveNow);
      const moved = await performSingleMoveTowardTarget(targetPlayer);

      if (!moved) break;

      if (canAttackNow(getAlivePlayers())) {
        await performAttacksWhilePossible(getAlivePlayers());
        break;
      }
    }

    if (!acted && state.boss.hand.length > 0) {
      const discardCount = Math.min(2, state.boss.hand.length);
      for (let i = 0; i < discardCount; i++) {
        const randIdx = Math.floor(Math.random() * state.boss.hand.length);
        const discarded = normalizeCardData(state.boss.hand.splice(randIdx, 1)[0]);
        if (discarded) {
          state.bossDiscard.push(discarded);
          addLog(`${state.boss.name} は行動できず「${discarded.name}」を破棄した。`);
        }
      }
      renderAll();
      await sleep(450);
    }

    if (state.boss.isFinalBoss && state.boss.doomType !== "none" && state.turn % state.boss.doomInterval === 0) {
      await triggerBossDoomSkill(getAlivePlayers());
    }

    if (state.boss.poisonTurns > 0 && state.boss.hp > 0) {
      const poisonDmg = Math.min(25, Math.max(8, Math.round(state.boss.maxHp * 0.04)));
      state.boss.hp = Math.max(0, state.boss.hp - poisonDmg);
      state.boss.poisonTurns--;
      addLog(`【毒ダメージ】${state.boss.name} に ${poisonDmg} の継続ダメージ！（残り${state.boss.poisonTurns}ターン）`);
    }
    // プレイヤーへの継続ダメージ（タナトス固有）
    state.players.forEach(p => {
      if (p.hp > 0 && (p.dotTurns || 0) > 0) {
        const dotDmg = Math.max(5, Math.round(p.maxHp * (p.dotRatio || 0.1)));
        p.hp = Math.max(0, p.hp - dotDmg);
        p.dotTurns--;
        addLog(`【${p.dotLabel || "継続ダメ"}】${p.name} に ${dotDmg} ダメージ！（残り${p.dotTurns}ターン）`);
        if (p.dotTurns === 0) {
          p.dotRatio = 0;
          p.dotLabel = "";
        }
      }
    });

    // ボス一時防御バフの経過
    if ((state.boss.tempDefTurns || 0) > 0) {
      state.boss.tempDefTurns--;
      if (state.boss.tempDefTurns === 0) {
        state.boss.tempDef = 0;
        addLog(`${state.boss.name} の一時防御上昇が解除された。`);
      }
    }
    if (state.boss.debuffAtkTurns > 0) {
      state.boss.debuffAtkTurns--;
      if (state.boss.debuffAtkTurns === 0) {
        state.boss.debuffAtk = 0;
        addLog(`${state.boss.name} の攻撃力低下が解除された。`);
      }
    }
    state.boss.sealedCardUid = null;

    if (state.boss.id === "dragon") {
      drawGuaranteedMoveCardForBoss(5);
    } else {
      const need = 5 - state.boss.hand.length;
      if (need > 0) {
        state.boss.hand.push(...drawCards(state.bossDeck, state.bossDiscard, need));
      }
    }
  } finally {
    state.isAnimating = false;
  }

  renderAll();

  if (state.players.every(p => p.hp <= 0)) {
    state.isGameOver = true;
    if (mp.online && mp.isHost) {
      await syncGameStateToFirebase();
    }
    checkGameOver();
    return;
  }

  if (state.boss && state.boss.hp <= 0) {
    if (mp.online && mp.isHost) {
      await syncGameStateToFirebase();
    }
    checkGameOver();
    return;
  }

  state.turn++;
  updateExpiredSealedCells();
  state.phase = "player";
  state.activePlayerIndex = state.players.findIndex(p => p.hp > 0);
  const nextP = state.players[state.activePlayerIndex];
  if (nextP) {
    preparePlayerTurnBuffs(nextP);
  }
  renderAll();

  if (mp.online && mp.isHost) {
    await syncGameStateToFirebase();
  }

  if (nextP && nextP.isAllyCpu) {
    setTimeout(() => runAllyCpuTurn(nextP), 650);
  }
}

function getBossCardCells(bx, by, card) {
  const safeCard = normalizeCardData(card);
  if (!safeCard) return [];
  const cells = [];
  safeCard.offsets.forEach(([dx, dy]) => {
    const tx = bx + dx;
    const ty = by + dy;
    if (tx >= 0 && tx < BOARD_SIZE && ty >= 0 && ty < BOARD_SIZE) {
      cells.push({ x: tx, y: ty });
    }
  });
  return cells;
}

function getBossMoveCandidates(card) {
  const safeCard = normalizeCardData(card);
  if (!safeCard || !state.boss) return [];
  const candidates = [];
  safeCard.offsets.forEach(([dx, dy]) => {
    const nx = state.boss.x + dx;
    const ny = state.boss.y + dy;
    if (nx < 1 || nx > BOARD_SIZE - 2 || ny < 1 || ny > BOARD_SIZE - 2) return;
    const overlapsPlayer = state.players.some(p => p.hp > 0 && Math.abs(p.x - nx) <= 1 && Math.abs(p.y - ny) <= 1);
    if (!overlapsPlayer) {
      candidates.push({ x: nx, y: ny });
    }
  });
  return candidates;
}

async function triggerBossDoomSkill(alivePlayers) {
  if (state.boss.doomType === "global_quake") {
    addLog("【凶悪大技】大地震発生！全プレイヤーに10の固定ダメージ！");
    const allCells = [];
    for (let y = 0; y < BOARD_SIZE; y++) {
      for (let x = 0; x < BOARD_SIZE; x++) {
        allCells.push({ x, y });
      }
    }
    const flashId = `flash_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    state.lastAttackFlash = { id: flashId, seType: "enemyAttack", cells: allCells };
    state.lastAppliedFlashId = flashId;
    playSe("enemyAttack");
    triggerAttackFlash(allCells);
    alivePlayers.forEach(p => {
      p.hp = Math.max(0, p.hp - 10);
    });
    if (mp.online && mp.isHost) {
      await syncGameStateToFirebase();
    }
    await sleep(650);
  } else if (state.boss.doomType === "seal_cells") {
    let sealedCount = 0;
    for (let i = 0; i < 15; i++) {
      const rx = Math.floor(Math.random() * BOARD_SIZE);
      const ry = Math.floor(Math.random() * BOARD_SIZE);
      const key = `${rx},${ry}`;
      if (
        !isBossCell(rx, ry) &&
        !state.players.some(p => p.hp > 0 && p.x === rx && p.y === ry) &&
        !state.sealedCells.has(key)
      ) {
        state.sealedCells.set(key, state.turn);
        sealedCount++;
      }
    }
    addLog(`【凶悪大技】死の領域展開！${sealedCount}マスが8ターン封印された！`);
    renderBoard();
    if (mp.online && mp.isHost) {
      await syncGameStateToFirebase();
    }
    await sleep(550);
  } else if (state.boss.doomType === "cross_blast") {
    addLog("【凶悪大技】終焉の十字ブレス！ボスの縦横3列に20ダメージ！");
    const crossCells = [];
    const seen = new Set();
    for (let i = 0; i < BOARD_SIZE; i++) {
      for (let offset = -1; offset <= 1; offset++) {
        const hx = i;
        const hy = state.boss.y + offset;
        if (hy >= 0 && hy < BOARD_SIZE) {
          const hKey = `${hx},${hy}`;
          if (!seen.has(hKey)) {
            seen.add(hKey);
            crossCells.push({ x: hx, y: hy });
          }
        }
        const vx = state.boss.x + offset;
        const vy = i;
        if (vx >= 0 && vx < BOARD_SIZE) {
          const vKey = `${vx},${vy}`;
          if (!seen.has(vKey)) {
            seen.add(vKey);
            crossCells.push({ x: vx, y: vy });
          }
        }
      }
    }
    const flashId = `flash_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    state.lastAttackFlash = { id: flashId, seType: "enemyAttack", cells: crossCells };
    state.lastAppliedFlashId = flashId;
    playSe("enemyAttack");
    triggerAttackFlash(crossCells);
    alivePlayers.forEach(p => {
      if (crossCells.some(c => c.x === p.x && c.y === p.y)) {
        p.hp = Math.max(0, p.hp - 20);
        addLog(`${p.name} がブレスに巻き込まれた！`);
      }
    });
    if (mp.online && mp.isHost) {
      await syncGameStateToFirebase();
    }
    await sleep(650);
  }
}

function dist(a, b) {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

// =========================================================
// 9.5 勝利後報酬モーダル（3択 × 各枠2枚セット・重複あり・スキップで攻撃威力+1）
// =========================================================
function pickWeightedRewardTemplate(isEliteOrEvent) {
  const roll = Math.random();
  let targetRarity = "N";
  if (isEliteOrEvent) {
    targetRarity = roll < 0.35 ? "SR" : (roll < 0.85 ? "R" : "N");
  } else {
    targetRarity = roll < 0.12 ? "SR" : (roll < 0.45 ? "R" : "N");
  }

  let pool = PLAYER_CARD_TEMPLATES.filter(c => (c.rarity || "N") === targetRarity);
  if (!pool.length) pool = PLAYER_CARD_TEMPLATES;
  return pool[Math.floor(Math.random() * pool.length)];
}

function generateThreeRewardPacks(isEliteOrEvent) {
  const packs = [];
  for (let p = 0; p < 3; p++) {
    const c1 = instantiatePlayerCard(pickWeightedRewardTemplate(isEliteOrEvent));
    const c2 = instantiatePlayerCard(pickWeightedRewardTemplate(isEliteOrEvent));
    packs.push([c1, c2].filter(Boolean));
  }
  return packs;
}

function boostAllPlayerAttackCardsPower(delta = 1) {
  let count = 0;
  const bump = (c) => {
    if (c && c.type === "attack") {
      c.power = Number(c.power || 0) + delta;
      count++;
    }
  };
  (state.playerDeck || []).forEach(bump);
  (state.playerDiscard || []).forEach(bump);
  (state.players || []).forEach(p => (p.hand || []).forEach(bump));
  return count;
}

function reviveFallenPlayersForNextFloor() {
  const revived = [];
  (state.players || []).forEach(p => {
    if (p && p.hp <= 0) {
      const reviveHp = Math.max(1, Math.round(p.maxHp / 3));
      p.hp = reviveHp;
      p.tempAtk = 0;
      p.tempDef = 0;
      revived.push(`${p.name} (HP:${reviveHp}/${p.maxHp})`);
    }
  });
  if (revived.length > 0) {
    addLog(`【層クリア復活】倒れていた仲間がHP 1/3で戦線復帰！ → ${revived.join(" / ")}`);
  }
}

async function finishRewardAndReturnToMap(logMessage) {
  clearRewardState();
  document.getElementById("modal-overlay").classList.add("hidden");

  if (logMessage) addLog(logMessage);
  reviveFallenPlayersForNextFloor();

  state.screenMode = "map";
  state.boss = null;
  switchScreen("route-screen");
  renderRouteScreen();

  if (mp.online && mp.isHost) {
    await syncGameStateToFirebase();
  }
}

// openVictoryRewardFlow()
function openVictoryRewardFlow(forceRender = false) {
  if (rewardState.active && !forceRender) return;
  const isEliteOrEvent = state.activeNodeType === "elite" || state.activeNodeType === "event";
  const syncedPacks = normalizeRewardPacks(state.rewardPacks);

  let packs = null;
  if (mp.online && !mp.isHost) {
    if (!syncedPacks || syncedPacks.length === 0) return;
    packs = syncedPacks;
    setRewardState(true, packs);
  } else {
    packs = normalizeRewardPacks(rewardState.packs) || syncedPacks || generateThreeRewardPacks(isEliteOrEvent);
    setRewardState(true, packs);
  }

  if (!packs || packs.length === 0) return;

  const canHostDecide = !mp.online || mp.isHost;
  const overlay = document.getElementById("modal-overlay");
  overlay.dataset.modalType = "victory-reward";
  const content = document.getElementById("modal-content");

  content.innerHTML = `
    <div class="reward-modal-header">
      <div>
        <h2>戦闘勝利！報酬を選択</h2>
        <p style="font-size:13px; color:#cbd5e1; margin-top:4px;">
          3つの枠から1つ選ぶと、枠内の<strong>2枚のカード</strong>がデッキに追加されます（同じ種類が選ばれることもあります）。
        </p>
      </div>
      <span style="font-size:12px; color:#fde047;">
        ${mp.online ? (mp.isHost ? "ホストが選択します" : "ホストの報酬選択を待機中...") : "報酬ピック"}
      </span>
    </div>

    <div class="reward-packs-grid">
      ${packs.map((pair, packIdx) => `
        <button type="button" class="reward-pack-btn" data-pack-index="${packIdx}" ${canHostDecide ? "" : "disabled"}>
          <div class="reward-pack-title">
            <span>報酬枠 ${packIdx + 1}（2枚獲得）</span>
            <span>選択する ▶</span>
          </div>
          <div class="reward-pack-cards" id="reward-pack-cards-${packIdx}"></div>
        </button>
      `).join("")}
    </div>

    <div class="reward-actions-bar">
      <div style="font-size:13px; color:#93c5fd;">
        スキップ特典：デッキ（山札・手札・捨札）の全攻撃カードの威力 <strong>+1</strong>
      </div>
      <button type="button" id="btn-skip-reward" class="btn secondary" ${canHostDecide ? "" : "disabled"}>
        スキップして全攻撃カード威力 +1
      </button>
    </div>
  `;

  packs.forEach((pair, packIdx) => {
    const cardsContainer = content.querySelector(`#reward-pack-cards-${packIdx}`);
    pair.forEach(card => {
      const cardEl = createCardElement(card, card.offsets, false, false);
      cardsContainer.appendChild(cardEl);
    });
  });

  content.querySelectorAll(".reward-pack-btn").forEach(btn => {
    btn.addEventListener("click", async () => {
      if (!canHostDecide) return;
      const idx = Number(btn.dataset.packIndex);
      const chosenPair = packs[idx] || [];
      const addedNames = [];
      chosenPair.forEach(c => {
        const inst = instantiatePlayerCard(c);
        if (inst) {
          state.playerDeck.push(inst);
          addedNames.push(`【${inst.rarity || "N"}】${inst.name}`);
        }
      });
      state.playerDeck = shuffle(state.playerDeck);
      await finishRewardAndReturnToMap(
        `【報酬獲得】枠${idx + 1}から「${addedNames.join("」と「")}」をデッキに追加しました！`
      );
    });
  });

  content.querySelector("#btn-skip-reward").addEventListener("click", async () => {
    if (!canHostDecide) return;
    const boostedCount = boostAllPlayerAttackCardsPower(1);
    await finishRewardAndReturnToMap(
      `【報酬スキップ】カードを追加せず、全攻撃カード(${boostedCount}枚)の威力を +1 しました！`
    );
  });

  document.getElementById("modal-overlay").classList.remove("hidden");
}

function checkGameOver() {
  const modalVisible = !document.getElementById("modal-overlay")?.classList.contains("hidden");
  if (modalVisible) return true;

  if (state.players.every(p => p.hp <= 0)) {
    state.isGameOver = true;
    state.hoveredBossCard = null;
    stopBgm();
    showResultModal(false);
    return true;
  }

  if (state.boss && state.boss.hp <= 0) {
    state.hoveredBossCard = null;
    stopBgm();

    if (state.boss.isFinalBoss || state.currentFloor >= ROUTE_FLOORS - 1) {
      state.isGameOver = true;
      showResultModal(true);
      return true;
    }

    addLog(`第${state.currentFloor + 1}層の「${state.boss.name}」を撃破！`);
    openVictoryRewardFlow();
    if (mp.online && mp.isHost) {
      (async () => {
        await syncGameStateToFirebase();
      })();
    }
    return true;
  }

  return false;
}

// =========================================================
// 10. 描画（盤面・手札・ステータス・視点レイアウト・カメラ）
// =========================================================
function renderAll() {
  if (!state.boss) return;
  renderHeader();
  renderBoard();
  syncTokenPositions();
  renderPerspectiveLayout();
  renderFooterActivePlayer();
  updateBoardTransform();
}

function renderHeader() {
  document.getElementById("boss-name").textContent = state.boss.name;
  const hpPct = (state.boss.hp / state.boss.maxHp) * 100;
  document.getElementById("boss-hp-bar").style.width = `${hpPct}%`;
  document.getElementById("boss-hp-text").textContent = `${state.boss.hp} / ${state.boss.maxHp}`;

  const activeP = state.players[state.activePlayerIndex];
  const viewerSeat = getViewerSeatIndex();
  const onlineTag = mp.online ? ` [オンライン:${mp.roomId}]` : "";
  const seatLabel = state.mode === "multi" ? ` [視点: ${formatSeatLabel(viewerSeat, "player")}]${onlineTag}` : "";
  const floorLabel = `[第${state.currentFloor + 1}/5層]`;
  const myTurnNow = isMyTurnNow();
  const yourTurnPrefix = myTurnNow ? "【あなたのターン】 " : "";
  const turnText = state.phase === "player"
    ? `${yourTurnPrefix}${floorLabel} TURN ${state.turn} - ${activeP ? activeP.name : ""}のターン${seatLabel}`
    : `${floorLabel} TURN ${state.turn} - ${state.boss.name}のターン${seatLabel}`;
  document.getElementById("turn-indicator").textContent = turnText;

  const banner = document.getElementById("your-turn-banner");
  if (banner) {
    banner.classList.toggle("hidden", !myTurnNow);
  }

  const doomEl = document.getElementById("boss-doom-counter");
  if (state.boss.isFinalBoss && state.boss.doomInterval > 0) {
    doomEl.classList.remove("hidden");
    const mod = state.turn % state.boss.doomInterval;
    const remain = mod === 0 ? 0 : state.boss.doomInterval - mod;
    doomEl.textContent = remain === 0 ? "大技発動ターン！" : `大技まで: ${remain}ターン`;
  } else {
    doomEl.classList.add("hidden");
  }
}

function renderEnemyHandInto(container) {
  container.innerHTML = "";
  const wrap = document.createElement("div");
  wrap.className = "side-enemy-box";
  const lbl = document.createElement("span");
  lbl.className = "area-label";
  lbl.textContent = "敵の手札 (公開中)";
  const hand = document.createElement("div");
  hand.className = "hand-container vertical mini";
  (state.boss.hand || []).filter(Boolean).forEach(card => {
    const safeCard = normalizeCardData(card);
    if (safeCard) {
      hand.appendChild(createCardElement(safeCard, getBoardAlignedOffsetsForBossCard(safeCard), false, true));
    }
  });
  wrap.appendChild(lbl);
  wrap.appendChild(hand);
  container.appendChild(wrap);
}

function renderAllyBlockInto(container, ally, headingPrefix = "") {
  if (!ally) return;
  const block = document.createElement("div");
  block.className = "side-ally-block";

  const card = document.createElement("div");
  card.className = "unit-status-card" + (ally.hp <= 0 ? " dead" : "");
  card.innerHTML = `
    <div class="status-card-top">
      <img src="${ally.image}" alt="${ally.name}" class="status-avatar" onerror="this.style.display='none'">
      <strong style="color:${ally.color}">${headingPrefix}${ally.name}</strong>
    </div>
    <div>HP: ${ally.hp} / ${ally.maxHp}</div>
    <div>位置: (${ally.x}, ${ally.y})</div>
  `;
  block.appendChild(card);

  const lbl = document.createElement("div");
  lbl.className = "area-label";
  lbl.textContent = "手札 (公開)";
  block.appendChild(lbl);

  const hand = document.createElement("div");
  hand.className = "hand-container vertical";
  (ally.hand || []).filter(Boolean).forEach(c => {
    const safeCard = normalizeCardData(c);
    if (safeCard) {
      hand.appendChild(createCardElement(safeCard, getModifiedOffsets(ally, safeCard), false, false));
    }
  });
  block.appendChild(hand);
  container.appendChild(block);
}

function renderHeaderTopHand(labelText, cards, ownerPlayer = null, isBossCard = false) {
  const headerEnemyArea = document.getElementById("header-enemy-hand-area");
  const headerEnemyHand = document.getElementById("enemy-hand");
  const labelEl = headerEnemyArea.querySelector(".area-label");

  headerEnemyArea.classList.remove("hidden");
  if (labelEl) {
    labelEl.textContent = labelText;
  }

  let statusEl = headerEnemyArea.querySelector(".header-top-unit-status");
  if (ownerPlayer) {
    if (!statusEl) {
      statusEl = document.createElement("div");
      statusEl.className = "header-top-unit-status";
      headerEnemyArea.insertBefore(statusEl, headerEnemyHand);
    }
    statusEl.classList.remove("hidden");
    statusEl.innerHTML = `
      <img src="${ownerPlayer.image}" alt="${ownerPlayer.name}" class="status-avatar" onerror="this.style.display='none'">
      <div class="header-top-unit-meta">
        <strong style="color:${ownerPlayer.color}">${ownerPlayer.name}</strong>
        <div>HP: ${ownerPlayer.hp} / ${ownerPlayer.maxHp}</div>
        <div>位置: (${ownerPlayer.x}, ${ownerPlayer.y})</div>
      </div>
    `;
  } else if (statusEl) {
    statusEl.classList.add("hidden");
    statusEl.innerHTML = "";
  }

  headerEnemyHand.innerHTML = "";

  (cards || []).filter(Boolean).forEach(c => {
    const safeCard = normalizeCardData(c);
    if (safeCard) {
      const offsets = isBossCard
        ? getBoardAlignedOffsetsForBossCard(safeCard)
        : (ownerPlayer ? getModifiedOffsets(ownerPlayer, safeCard) : safeCard.offsets);
      headerEnemyHand.appendChild(createCardElement(safeCard, offsets, false, isBossCard));
    }
  });
}

function renderPerspectiveLayout() {
  const headerEnemyArea = document.getElementById("header-enemy-hand-area");
  const headerEnemyHand = document.getElementById("enemy-hand");
  const leftPanel = document.getElementById("left-panel-content");
  const rightPanel = document.getElementById("right-panel-content");
  const northBar = document.getElementById("north-ally-bar");

  leftPanel.innerHTML = "";
  rightPanel.innerHTML = "";
  northBar.innerHTML = "";
  northBar.classList.add("hidden");

  const p1 = state.players[0];
  const p2 = state.players[1];
  const p3 = state.players[2];

  if (state.mode === "solo") {
    renderHeaderTopHand(`${state.boss.name}の手札 (公開中):`, state.boss.hand, null, true);

    const others = state.players.filter((_, idx) => idx !== state.activePlayerIndex);
    renderAllyBlockInto(leftPanel, others[0]);
    renderAllyBlockInto(rightPanel, others[1]);
    return;
  }

  if (state.multiSeatIndex === 0) {
    renderHeaderTopHand(`${state.boss.name}の手札 (公開中):`, state.boss.hand, null, true);
    renderAllyBlockInto(leftPanel, p3, `${formatSeatLabel(2)}: `);
    renderAllyBlockInto(rightPanel, p2, `${formatSeatLabel(1)}: `);
  } else if (state.multiSeatIndex === 1) {
    if (p3) {
      renderHeaderTopHand(`対面 (${p3.name}) の手札 (公開中):`, p3.hand, p3, false);
    } else {
      headerEnemyArea.classList.add("hidden");
      headerEnemyHand.innerHTML = "";
    }
    renderAllyBlockInto(leftPanel, p1, `${formatSeatLabel(0)}(西): `);
    renderEnemyHandInto(rightPanel);
  } else {
    if (p2) {
      renderHeaderTopHand(`対面 (${p2.name}) の手札 (公開中):`, p2.hand, p2, false);
    } else {
      headerEnemyArea.classList.add("hidden");
      headerEnemyHand.innerHTML = "";
    }
    renderEnemyHandInto(leftPanel);
    renderAllyBlockInto(rightPanel, p1, `${formatSeatLabel(0)}(東): `);
  }
}

function renderBoard() {
  document.querySelectorAll(".cell").forEach(cell => {
    cell.className = "cell";
    cell.innerHTML = "";
  });

  state.sealedCells.forEach((_, key) => {
    const [sx, sy] = key.split(",");
    const cell = document.getElementById(`cell-${sx}-${sy}`);
    if (cell) cell.classList.add("sealed");
  });

  if (state.isGameOver || state.isAnimating) return;

  if (state.hoveredBossCard && state.boss) {
    const bossCard = normalizeCardData(state.hoveredBossCard);
    if (!bossCard) return;
    const targets = bossCard.type === "move"
      ? getBossMoveCandidates(bossCard)
      : getBossCardCells(state.boss.x, state.boss.y, bossCard);

    const cls = bossCard.type === "move" ? "highlight-move" : "highlight-attack";
    targets.forEach(({ x, y }) => {
      const cell = document.getElementById(`cell-${x}-${y}`);
      if (cell) cell.classList.add(cls);
    });

    if (bossCard.type === "move") {
      const blockedCells = getBossBlockedMoveCellsByPlayer(bossCard);
      blockedCells.forEach(({ x, y }) => {
        const cell = document.getElementById(`cell-${x}-${y}`);
        if (cell) cell.classList.add("blocked-move");
      });
    }
    return;
  }

  if (state.phase === "player" && state.selectedCardIndex !== null && canLocalHumanAct()) {
    const activeP = state.players[state.activePlayerIndex];
    const card = normalizeCardData(activeP?.hand?.[state.selectedCardIndex]);
    if (card) {
      const targets = getValidTargetCells(activeP, card);
      targets.forEach(({ x, y }) => {
        const cell = document.getElementById(`cell-${x}-${y}`);
        if (cell) {
          let cls = "highlight-attack";
          if (card.type === "move") cls = "highlight-move";
          else if (card.type === "heal") cls = "highlight-heal";
          cell.classList.add(cls);
        }
      });

      if (card.type === "move") {
        const blockedCells = getBlockedMoveCellsByPlayer(activeP, card);
        blockedCells.forEach(({ x, y }) => {
          const cell = document.getElementById(`cell-${x}-${y}`);
          if (cell) cell.classList.add("blocked-move");
        });
      }
    }
  }
}

function renderFooterActivePlayer() {
  const myPlayer = getMyLocalPlayer();
  const activeIdx = state.activePlayerIndex;
  const activeP = state.players[activeIdx] || state.players[0];
  const footerP = state.mode === "solo" ? activeP : (myPlayer || activeP);
  if (!footerP) return;

  const effAtk = getEffectiveAtk(footerP);
  const effDef = getEffectiveDef(footerP);
  const atkLabel = footerP.tempAtk ? `${effAtk}(+${footerP.tempAtk})` : `${effAtk}`;
  const defLabel = footerP.tempDef ? `${effDef}(+${footerP.tempDef})` : `${effDef}`;
  const isThisFooterPlayersTurn = isMyTurnNow() && activeP && activeP.index === footerP.index;
  const turnBadge = isThisFooterPlayersTurn
    ? `<span class="my-turn-pill">あなたのターン</span>`
    : "";

  document.getElementById("active-player-info").innerHTML = `
    <div class="footer-player-top">
      <img src="${footerP.image}" alt="${footerP.name}" class="footer-avatar" onerror="this.style.display='none'">
      <strong style="color:${footerP.color}">${footerP.name}</strong>
      ${turnBadge}
    </div>
    <div class="hp-bar-wrapper" style="margin:6px 0;">
      <div class="hp-bar-fill player-hp" style="width:${(footerP.hp / footerP.maxHp) * 100}%"></div>
      <span class="hp-text">HP ${footerP.hp} / ${footerP.maxHp}</span>
    </div>
    <div>攻撃: ${atkLabel} / 防御: ${defLabel}</div>
    <div style="font-size:11px; color:#94a3b8; margin-top:4px;">初期:${footerP.dirLabel} / 位置:(${footerP.x}, ${footerP.y})</div>
  `;

  const discardBtn = document.getElementById("btn-discard-card");
  const canOperate = canLocalHumanAct();
  discardBtn.disabled = !(canOperate && state.selectedCardIndex !== null);
  document.getElementById("btn-end-turn").disabled = !canOperate;

  const redrawBtn = document.getElementById("btn-redraw");
  if (activeP && activeP.id === "special" && !state.usedSpecialRedraw && canOperate) {
    redrawBtn.classList.remove("hidden");
  } else {
    redrawBtn.classList.add("hidden");
  }

  const mainHandEl = document.getElementById("player-hand");
  mainHandEl.innerHTML = "";
  (footerP.hand || []).forEach((rawCard, idx) => {
    const card = normalizeCardData(rawCard);
    if (!card) return;
    const modOffsets = getModifiedOffsets(footerP, card);
    const cardEl = createCardElement(card, modOffsets, idx === state.selectedCardIndex, false);
    if (canOperate) {
      cardEl.addEventListener("click", () => selectCard(idx));
    } else {
      cardEl.style.opacity = "0.75";
    }
    mainHandEl.appendChild(cardEl);
  });

  document.getElementById("player-deck-count").textContent = state.playerDeck.length;
  document.getElementById("player-discard-count").textContent = state.playerDiscard.length;
}

function getCardEffectSummaryText(card) {
  if (!card) return "";
  if (card.desc) {
    return card.type === "attack" ? `威力+${card.power} / ${card.desc}` : card.desc;
  }
  if (card.type === "move") return "移動";
  if (card.type === "heal") return "HP全回復";
  return `威力 +${card.power}`;
}

function createCardElement(card, offsets, isSelected, isBossCard = false, options = {}) {
  const safeCard = normalizeCardData(card) || { name: "不明なカード", type: "move", rarity: "N", power: 0, offsets: [] };
  const baseOffsets = getCardDisplayOffsets(safeCard.offsets || [], isBossCard, isBossCard ? 3 : 2);
  const rawOffsets = Array.isArray(offsets)
    ? offsets
    : (isBossCard ? getBoardAlignedOffsetsForBossCard(safeCard) : safeCard.offsets);

  // パッシブ延長（ヴァルキリー／ブレイド）で±3マスに伸びた場合は7x7グリッドに自動拡張
  const needs7x7ForPlayer = !isBossCard && rawOffsets.some(([dx, dy]) => Math.abs(Number(dx)) === 3 || Math.abs(Number(dy)) === 3);
  const maxRadius = (isBossCard || needs7x7ForPlayer) ? 3 : 2;
  const displayOffsets = getCardDisplayOffsets(rawOffsets, isBossCard, maxRadius);

  const typeClass = safeCard.type === "move" ? "move-card" : safeCard.type === "heal" ? "heal-card" : "attack-card";
  const el = document.createElement("div");
  el.className = `game-card ${typeClass} ${isSelected ? "selected" : ""} ${isBossCard && !options.disableDetailClick ? "boss-hand-card" : ""}`;

  if (isBossCard) {
    el.addEventListener("mouseenter", () => {
      if (!state.boss || state.isGameOver || state.isAnimating) return;
      state.hoveredBossCard = safeCard;
      renderBoard();
    });

    el.addEventListener("mouseleave", () => {
      if (!state.hoveredBossCard) return;
      state.hoveredBossCard = null;
      renderBoard();
    });

    if (!options.disableDetailClick) {
      el.title = "クリックでカード能力の詳細を表示";
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        showBossCardDetailModal(safeCard);
      });
    }
  }

  const topRow = document.createElement("div");
  topRow.className = "card-top-row";

  if (!isBossCard && safeCard.rarity) {
    const badge = document.createElement("span");
    badge.className = `rarity-badge rarity-${safeCard.rarity}`;
    badge.textContent = safeCard.rarity;
    topRow.appendChild(badge);
  }

  const title = document.createElement("div");
  title.className = "card-title";
  title.textContent = safeCard.name;
  topRow.appendChild(title);
  el.appendChild(topRow);

  const grid = document.createElement("div");

  if (isBossCard) {
    grid.className = "mini-grid-7x7";
    for (let dy = -3; dy <= 3; dy++) {
      for (let dx = -3; dx <= 3; dx++) {
        const cell = document.createElement("div");
        cell.className = "mini-cell";
        const isBossBody = Math.abs(dx) <= 1 && Math.abs(dy) <= 1;
        if (displayOffsets.some(([ox, oy]) => ox === dx && oy === dy)) {
          cell.classList.add(safeCard.type === "move" ? "range-move" : "range-attack");
        } else if (isBossBody) {
          cell.classList.add("boss-center");
        }
        grid.appendChild(cell);
      }
    }
  } else {
    grid.className = needs7x7ForPlayer ? "mini-grid-7x7" : "mini-grid-5x5";
    for (let dy = -maxRadius; dy <= maxRadius; dy++) {
      for (let dx = -maxRadius; dx <= maxRadius; dx++) {
        const cell = document.createElement("div");
        cell.className = "mini-cell";
        if (dx === 0 && dy === 0) {
          cell.classList.add(safeCard.type === "heal" ? "range-heal" : "center");
        } else if (displayOffsets.some(([ox, oy]) => ox === dx && oy === dy)) {
          const isBaseCell = baseOffsets.some(([bx, by]) => bx === dx && by === dy);
          if (isBaseCell) {
            cell.classList.add(safeCard.type === "move" ? "range-move" : "range-attack");
          } else {
            // パッシブで延長されたマスを薄い黄色で表示
            cell.classList.add("range-extended");
          }
        }
        grid.appendChild(cell);
      }
    }
  }

  el.appendChild(grid);

  const power = document.createElement("div");
  power.className = "card-power";
  power.textContent = getCardEffectSummaryText(safeCard);
  el.appendChild(power);

  return el;
}

function setZoom(newZoom) {
  state.zoom = Math.max(0.4, Math.min(2.2, newZoom));
  updateBoardTransform();
}

function centerCameraOn(x, y) {
  const viewport = document.getElementById("board-viewport");
  const rect = viewport.getBoundingClientRect();
  const cellPx = CELL_PX * state.zoom;
  state.panX = rect.width / 2 - (x + 0.5) * cellPx;
  state.panY = rect.height / 2 - (y + 0.5) * cellPx;
  updateBoardTransform();
}

function updateBoardTransform() {
  const wrapper = document.getElementById("board-canvas-wrapper");
  const rotator = document.getElementById("board-rotator");
  wrapper.style.transform = `translate(${state.panX}px, ${state.panY}px) scale(${state.zoom})`;
  if (rotator) {
    rotator.style.transform = `rotate(${getBoardRotationDeg()}deg)`;
  }
}

// =========================================================
// 11. モーダル（カード一覧・遊び方・リザルト）
// =========================================================
function showCardCatalogModal() {
  const bossLabelMap = {
    titan: "ギガース固有",
    reaper: "タナトス固有",
    dragon: "バハムート固有"
  };

  const exclusiveEntries = Object.entries(BOSS_EXCLUSIVE_CARDS || {}).flatMap(([bossId, list]) =>
    (Array.isArray(list) ? list : []).map(card => ({
      bossId,
      bossLabel: bossLabelMap[bossId] || bossId,
      card
    }))
  );

  const minionCardsAll = Object.values(MINION_CARD_POOL || {});
  const starterTotal = STARTER_DECK_SPEC.reduce((s, x) => s + x.count, 0);

  const content = document.getElementById("modal-content");
  content.innerHTML = `
    <h2>実装カード一覧</h2>
    <p style="font-size:12px; color:#cbd5e1; margin-top:6px;">
      ※5層ボスデッキは共通カード各2〜3枚＋固有カード各2〜3枚（合計53〜54枚・同一カード最大3枚）で調整されています。
    </p>
    <h3 style="margin-top:16px; color:#60a5fa;">プレイヤー用カード (全${PLAYER_CARD_TEMPLATES.length}種 / 初期デッキ${starterTotal}枚 / 5x5)</h3>
    <div id="catalog-player" class="card-catalog-grid"></div>
    <h3 style="margin-top:24px; color:#f87171;">ボス共通カード (全${ENEMY_CARD_TEMPLATES.length}種 / 各2〜3枚 / 7x7・中央3x3基準)</h3>
    <div id="catalog-enemy" class="card-catalog-grid"></div>
    <h3 style="margin-top:24px; color:#fb7185;">ボス固有カード (全${exclusiveEntries.length}種 / 各ボス2種・各2〜3枚 / 7x7・中央3x3基準)</h3>
    <div id="catalog-boss-exclusive" class="card-catalog-grid"></div>
    <h3 style="margin-top:24px; color:#fbbf24;">雑魚・イベント用カード (全${minionCardsAll.length}種 / 各雑魚専用デッキ24〜40枚)</h3>
    <div id="catalog-minion" class="card-catalog-grid"></div>
  `;

  const pGrid = content.querySelector("#catalog-player");
  PLAYER_CARD_TEMPLATES.forEach(c => pGrid.appendChild(createCardElement(c, c.offsets, false, false)));

  const eGrid = content.querySelector("#catalog-enemy");
  ENEMY_CARD_TEMPLATES.forEach(c => eGrid.appendChild(createCardElement(c, c.offsets, false, true)));

  const exGrid = content.querySelector("#catalog-boss-exclusive");
  exclusiveEntries.forEach(({ bossLabel, card }) => {
    const displayCard = {
      ...card,
      name: `【${bossLabel}】${card.name}`
    };
    exGrid.appendChild(createCardElement(displayCard, displayCard.offsets, false, true));
  });

  const mGrid = content.querySelector("#catalog-minion");
  minionCardsAll.forEach(c => mGrid.appendChild(createCardElement(c, c.offsets, false, true)));

  document.getElementById("modal-overlay").classList.remove("hidden");
}

function showHowToModal() {
  const content = document.getElementById("modal-content");
  content.innerHTML = `
    <h2>遊び方・ゲームルール</h2>
    <ul style="margin:16px 0 0 20px; line-height:1.8; font-size:14px;">
      <li><strong>ルート探索（全5階層）：</strong>1〜4層では雑魚戦・強敵戦・休憩・？イベントを進み、5層目で選択した最終ボスに挑みます。</li>
      <li><strong>層クリア復活＆勝利後報酬：</strong>各層をクリアすると倒れていた仲間が最大HPの1/3で復活し、3つの「2枚セット枠」から1つ選んでデッキに追加するか、スキップして全攻撃カードの威力を+1できます。</li>
      <li><strong>カード方針（N / R / SR）：</strong>Nは能力なし、R・SRには「手札干渉」「バフ・デバフ」「必殺」などの独自能力が付いています。</li>
      <li><strong>出現モンスター制限：</strong>ギガース選時は「スライム・ロック」、タナトスは「スライム・ゴースト」、バハムートは「スライム・リザード」が登場し、？イベントで「ひとつめロボット」に遭遇することがあります。</li>
      <li><strong>勝利条件：</strong>21×21マスの盤面中央にいる3×3サイズの敵・ボスのHPを0にすると突破・勝利です。</li>
      <li><strong>初期配置：</strong>プレイヤー1は南（手前）、プレイヤー2は東（右）、プレイヤー3は西（左）に配置されます。</li>
      <li><strong>完全公開手札：</strong>味方・敵ともに5枚の手札が常に公開されます。7×7範囲図（中央3×3が敵本体）を見て立ち回りましょう。</li>
    </ul>
  `;
  document.getElementById("modal-overlay").classList.remove("hidden");
}

function showResultModal(isVictory) {
  const content = document.getElementById("modal-content");
  const outcomeLabel = isVictory ? "WIN" : "LOOSE";
  const outcomeSub = isVictory ? "5階層ルート踏破・ボス討伐成功！" : "パーティ全滅...";
  const reachedFloor = Math.max(1, state.currentFloor + 1);
  content.innerHTML = `
    <div style="text-align:center; padding:24px;">
      <div style="font-size:52px; font-weight:900; letter-spacing:4px; color:${isVictory ? "#34d399" : "#f87171"};">
        ${outcomeLabel}
      </div>
      <h2 style="font-size:22px; margin-top:8px;">${outcomeSub}</h2>
      <p style="margin:16px 0; color:#cbd5e1;">到達階層: 第${reachedFloor}層 / 全5層</p>
      <button id="btn-result-title" class="btn primary large">タイトルへ戻る</button>
    </div>
  `;
  content.querySelector("#btn-result-title").addEventListener("click", returnToTitleScreen);
  document.getElementById("modal-overlay").classList.remove("hidden");
}