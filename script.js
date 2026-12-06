// =========================================================
// 1. 定数・マスターデータ定義
// =========================================================
const BOARD_SIZE = 21;
const CENTER_POS = 10; // 0〜20のど真ん中 (10, 10)
const CELL_PX = 64;    // CSSの --cell-size と一致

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

// ボス戦BGM定義（./bgm/ フォルダ・音量50%）
const BGM_VOLUME = 0.5;
const BOSS_BGM_PATHS = {
  titan: "./bgm/Boss1.mp3",
  reaper: "./bgm/Boss2.mp3",
  dragon: "./bgm/Boss3.mp3"
};

const seAudioCache = {};
let currentBgmAudio = null;
let pendingBgmBossId = null;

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

function playBossBgm(bossId) {
  stopBgm();
  const src = BOSS_BGM_PATHS[bossId] || BOSS_BGM_PATHS.titan;
  const audio = new Audio(src);
  audio.loop = true;
  audio.volume = BGM_VOLUME;
  currentBgmAudio = audio;
  pendingBgmBossId = bossId;

  try {
    const playPromise = audio.play();
    if (playPromise && typeof playPromise.catch === "function") {
      playPromise.catch(() => {});
    }
  } catch (_) {}
}

function resumePendingBgmIfNeeded() {
  if (!pendingBgmBossId || state.isGameOver) return;
  if (!currentBgmAudio) {
    playBossBgm(pendingBgmBossId);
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
  pendingBgmBossId = null;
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

// ボス定義（3種類・resource/ フォルダの画像を割り当て）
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
    desc: "近い獲物を徹底的に狙う。5ターン毎に全体地震攻撃。"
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
    desc: "弱ったプレイヤーを優先して狙う。4ターン毎に盤面マスを封印。"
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
    desc: "補充時に移動カードを必ず1枚手札に加え、広範囲ブレスを放つ。"
  }
];

// プレイヤー用カードマスター（移動10種 : 攻撃9種 : 回復1種 = 20種×各5枚で計100枚）
const PLAYER_CARD_TEMPLATES = [
  { id: "pm_cross1", name: "四方ステップ", type: "move", power: 0, offsets: [[0, -1], [0, 1], [-1, 0], [1, 0]] },
  { id: "pm_diag1", name: "斜めステップ", type: "move", power: 0, offsets: [[-1, -1], [1, -1], [-1, 1], [1, 1]] },
  { id: "pm_high_fb", name: "高速ステップ(縦)", type: "move", power: 0, offsets: [[0, -1], [0, -2], [0, 1], [0, 2]] },
  { id: "pm_high_lr", name: "高速ステップ(横)", type: "move", power: 0, offsets: [[-1, 0], [-2, 0], [1, 0], [2, 0]] },
  { id: "pm_dash", name: "強襲ダッシュ", type: "move", power: 0, offsets: [[0, -2], [0, 2], [-2, 0], [2, 0]] },
  { id: "pm_knight_all", name: "桂馬跳び(前後左右)", type: "move", power: 0, offsets: [[-1, -2], [1, -2], [-1, 2], [1, 2], [-2, -1], [-2, 1], [2, -1], [2, 1]] },
  { id: "pm_diag2", name: "斜め二段跳び", type: "move", power: 0, offsets: [[-2, -2], [2, -2], [-2, 2], [2, 2]] },
  { id: "pm_diag_all", name: "斜め疾走", type: "move", power: 0, offsets: [[-1, -1], [-2, -2], [1, -1], [2, -2], [-1, 1], [-2, 2], [1, 1], [2, 2]] },
  { id: "pm_all1", name: "全周囲フットワーク", type: "move", power: 0, offsets: [[-1,-1],[0,-1],[1,-1],[-1,0],[1,0],[-1,1],[0,1],[1,1]] },
  { id: "pm_blink", name: "縮地・八方跳躍", type: "move", power: 0, offsets: [[0,-2],[0,2],[-2,0],[2,0],[-2,-2],[2,-2],[-2,2],[2,2]] },

  { id: "pa_spin", name: "旋風円舞(周囲)", type: "attack", power: 34, offsets: [[-1,-1],[0,-1],[1,-1],[-1,0],[1,0],[-1,1],[0,1],[1,1]] },
  { id: "pa_cross1", name: "十字一閃", type: "attack", power: 30, offsets: [[0, -1], [0, 1], [-1, 0], [1, 0]] },
  { id: "pa_diag1", name: "X字クロス斬り", type: "attack", power: 28, offsets: [[-1, -1], [1, -1], [-1, 1], [1, 1]] },
  { id: "pa_lance", name: "四方ロングスピア", type: "attack", power: 15, offsets: [[0, -1], [0, -2], [0, 1], [0, 2], [-1, 0], [-2, 0], [1, 0], [2, 0]] },
  { id: "pa_x_long", name: "交差大車輪", type: "attack", power: 22, offsets: [[-1, -1], [-2, -2], [1, -1], [2, -2], [-1, 1], [-2, 2], [1, 1], [2, 2]] },
  { id: "pa_ring", name: "外周衝撃波", type: "attack", power: 15, offsets: [[0, -2], [0, 2], [-2, 0], [2, 0], [-2, -2], [2, -2], [-2, 2], [2, 2]] },
  { id: "pa_knight_hit", name: "桂馬八方撃", type: "attack", power: 16, offsets: [[-1, -2], [1, -2], [-1, 2], [1, 2], [-2, -1], [-2, 1], [2, -1], [2, 1]] },
  { id: "pa_corner_bomb", name: "四隅極大魔弾", type: "attack", power: 18, offsets: [[-2, -2], [2, -2], [-2, 2], [2, 2]] },
  { id: "pa_dash_strike", name: "強襲ダッシュ撃", type: "attack", power: 24, offsets: [[0, -2], [0, 2], [-2, 0], [2, 0]] },

  { id: "ph_full_heal", name: "完全治癒の秘薬", type: "heal", power: 0, offsets: [] }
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

// ボス用カードマスター（7x7グリッド・中央3x3基準、各5枚で計100枚）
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

// =========================================================
// 2. ゲーム状態管理 & Firebase マルチプレイ状態
// =========================================================
const state = {
  mode: "solo", // "solo" or "multi"
  multiSeatIndex: 0, // 0: プレイヤー1(南), 1: プレイヤー2(東), 2: プレイヤー3(西)
  selectedBossId: "titan",
  selectedCharIds: [],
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
  roomSeats: {}
};

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

function addLog(message) {
  const logEl = document.getElementById("battle-log");
  if (!logEl) return;
  const item = document.createElement("div");
  item.className = "log-entry";
  item.textContent = message;
  logEl.prepend(item);
  logEl.scrollTop = 0;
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
  mp.processedActionIds.clear();
  mp.isProcessingQueue = false;
}

function normalizeCardData(card) {
  if (!card || typeof card !== "object") return null;
  let offsets = Array.isArray(card.offsets) ? card.offsets : null;

  if (!offsets && card.id) {
    const tpl =
      PLAYER_CARD_TEMPLATES.find(t => t.id === card.id) ||
      ENEMY_CARD_TEMPLATES.find(t => t.id === card.id);
    if (tpl) {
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
    ...card,
    power: Number(card.power ?? 0),
    offsets: normalizedOffsets
  };
}

function normalizeCardArray(cardsData) {
  if (!cardsData) return [];
  const arr = Array.isArray(cardsData) ? cardsData : Object.values(cardsData);
  return arr.map(normalizeCardData).filter(Boolean);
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
    hand: normalizeCardArray(p.hand)
  }));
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
    turn: state.turn,
    phase: state.phase,
    activePlayerIndex: state.activePlayerIndex,
    usedSpecialRedraw: state.usedSpecialRedraw,
    isGameOver: state.isGameOver,
    players: state.players,
    boss: state.boss,
    playerDeck: state.playerDeck,
    playerDiscard: state.playerDiscard,
    bossDeck: state.bossDeck,
    bossDiscard: state.bossDiscard,
    sealedCells: sealedObj,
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
  state.turn = Number(remote.turn ?? 1);
  state.phase = remote.phase || "player";
  state.activePlayerIndex = Number(remote.activePlayerIndex ?? 0);
  state.selectedCardIndex = null;
  state.usedSpecialRedraw = Boolean(remote.usedSpecialRedraw);
  state.isGameOver = Boolean(remote.isGameOver);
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
        doomInterval: Number(remote.boss.doomInterval ?? 5),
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
    const logEl = document.getElementById("battle-log");
    if (logEl) {
      logEl.innerHTML = "";
      [...remote.logs].reverse().forEach(msg => {
        const item = document.createElement("div");
        item.className = "log-entry";
        item.textContent = msg;
        logEl.appendChild(item);
      });
    }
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
      0: { clientId: mp.clientId, charId: hostCharId, name: "P1 (ホスト)" },
      1: null,
      2: null
    },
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
    name: `P${seatToTake + 1}`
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
    if (data.bossId && !mp.isHost) {
      state.selectedBossId = data.bossId;
    }

    if (data.status === "playing" && data.gameState) {
      const isGameScreenOpen = document.getElementById("game-screen")?.classList.contains("active");
      applyRemoteGameState(data.gameState);

      if (!isGameScreenOpen) {
        switchScreen("game-screen");
        playBossBgm(state.boss.id);
        initSlidingTokens();
        state.zoom = 0.6;
        centerCameraOn(CENTER_POS, CENTER_POS);
      }
      renderAll();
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

      if (state.phase !== "player" || state.isGameOver) continue;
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

        if (!isValidBoardTarget) {
          console.warn("Host rejected remote use_card:", {
            act,
            playerPos: { x: player.x, y: player.y }
          });
          continue;
        }

        const healTarget =
          card.type === "heal"
            ? state.players.find(p => p.hp > 0 && p.x === tx && p.y === ty) || null
            : null;

        await executePlayerCard(player, cardIdx, tx, ty, healTarget, true);
        await syncGameStateToFirebase();
      } else if (act.type === "discard_card") {
        const card = player.hand[act.cardIndex];
        if (!card) continue;
        const discarded = player.hand.splice(act.cardIndex, 1)[0];
        state.playerDiscard.push(discarded);
        state.selectedCardIndex = null;
        addLog(`${player.name} は「${discarded.name}」を捨てた。`);
        renderAll();
        await syncGameStateToFirebase();
      } else if (act.type === "end_turn") {
        endCurrentPlayerTurn(true);
        await syncGameStateToFirebase();
      } else if (act.type === "special_redraw") {
        if (player.id === "special" && !state.usedSpecialRedraw && player.hand.length > 0) {
          const count = player.hand.length;
          state.usedSpecialRedraw = true;
          state.playerDiscard.push(...player.hand.splice(0, count));
          player.hand = drawCards(state.playerDeck, state.playerDiscard, count);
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
});

function initYourTurnBannerDOM() {
  const viewport = document.getElementById("board-viewport");
  if (!viewport || document.getElementById("your-turn-banner")) return;

  const banner = document.createElement("div");
  banner.id = "your-turn-banner";
  banner.className = "your-turn-banner hidden";
  banner.textContent = "あなたのターン";
  banner.style.cssText = [
    "position:absolute",
    "top:14px",
    "left:50%",
    "transform:translateX(-50%)",
    "z-index:35",
    "padding:8px 24px",
    "border-radius:999px",
    "background:linear-gradient(135deg,#2563eb,#1d4ed8)",
    "color:#ffffff",
    "font-size:16px",
    "font-weight:800",
    "letter-spacing:0.08em",
    "box-shadow:0 6px 20px rgba(37,99,235,0.45)",
    "border:2px solid rgba(191,219,254,0.8)",
    "pointer-events:none"
  ].join(";");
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

  document.getElementById("btn-mode-solo").addEventListener("click", () => {
    detachFirebaseRoom();
    state.mode = "solo";
    state.selectedCharIds = [];
    document.getElementById("multi-lobby").classList.add("hidden");
    document.getElementById("char-select-section").classList.remove("hidden");
    document.getElementById("char-select-heading").textContent = "2. 出撃キャラクターを選択 (3体選択)";
    renderSetupOptions();
  });

  document.getElementById("btn-mode-multi").addEventListener("click", () => {
    state.mode = "multi";
    state.selectedCharIds = [];
    document.getElementById("multi-lobby").classList.remove("hidden");
    document.getElementById("char-select-section").classList.add("hidden");
  });

  document.getElementById("btn-host").addEventListener("click", async () => {
    state.multiSeatIndex = 0;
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
    openMultiCharSelect();
  });

  document.getElementById("btn-join").addEventListener("click", async () => {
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

  document.getElementById("btn-launch-game").addEventListener("click", startGame);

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
    document.getElementById("modal-overlay").classList.add("hidden");
    if (state.isGameOver) {
      returnToTitleScreen();
    }
  });
}

function updateSeatButtons() {
  document.querySelectorAll(".seat-btn").forEach(btn => {
    btn.classList.toggle("selected", parseInt(btn.dataset.seat, 10) === state.multiSeatIndex);
  });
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

// =========================================================
// 5. セットアップ画面レンダリング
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
    launchBtn.textContent = "討伐開始";
  }
}

// =========================================================
// 6. ゲーム開始 & デッキ構築
// =========================================================
function buildDeck(templates) {
  const deck = [];
  templates.forEach(tpl => {
    for (let i = 0; i < 5; i++) {
      deck.push({ ...tpl, offsets: tpl.offsets.map(([dx, dy]) => [dx, dy]), uid: `${tpl.id}_${i}_${Math.random()}` });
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
      deck.push(...shuffle(discard.splice(0, discard.length)));
      addLog("山札が切れたため、捨札をシャッフルして山札を再構築しました。");
    }
    drawn.push(deck.pop());
  }
  return drawn;
}

async function startGame() {
  if (mp.online && !mp.isHost) return;

  state.turn = 1;
  state.phase = "player";
  state.activePlayerIndex = 0;
  state.selectedCardIndex = null;
  state.hoveredBossCard = null;
  state.usedSpecialRedraw = false;
  state.isAnimating = false;
  state.isGameOver = false;
  state.sealedCells.clear();
  document.getElementById("battle-log").innerHTML = "";
  document.getElementById("effect-layer").innerHTML = "";

  state.playerDeck = buildDeck(PLAYER_CARD_TEMPLATES);
  state.playerDiscard = [];
  state.bossDeck = buildDeck(ENEMY_CARD_TEMPLATES);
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
      hand: drawCards(state.playerDeck, state.playerDiscard, 5)
    };
  });

  const bossTpl = BOSS_TYPES.find(b => b.id === state.selectedBossId);
  const hpMultiplier = state.mode === "solo" ? 1.0 : 1.25;
  const maxBossHp = Math.min(999, Math.round(bossTpl.baseHp * hpMultiplier));
  state.boss = {
    ...bossTpl,
    maxHp: maxBossHp,
    hp: maxBossHp,
    x: CENTER_POS,
    y: CENTER_POS,
    hand: drawCards(state.bossDeck, state.bossDiscard, 5)
  };

  switchScreen("game-screen");
  playBossBgm(state.boss.id);
  initSlidingTokens();
  state.zoom = 0.6;
  renderAll();
  centerCameraOn(CENTER_POS, CENTER_POS);
  addLog(`討伐開始！ボス「${state.boss.name}」(HP:${state.boss.maxHp})が中央に出現した！`);

  if (mp.online && mp.isHost && mp.roomRef) {
    await mp.roomRef.update({
      status: "playing",
      gameState: serializeGameState()
    });
  }
}

function isMyTurnNow() {
  if (state.isGameOver || state.phase !== "player") return false;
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

// マルチプレイ時のプレイヤー2・3（座席1・2）から見るボス手札を反時計回りに90度（-90度）回転させる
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

function getCardDisplayOffsets(offsets, isBossCard = false) {
  if (!Array.isArray(offsets)) return [];
  const limit = isBossCard ? 3 : 2;
  const result = [];
  offsets.forEach(([dx, dy]) => {
    const x = Number(dx);
    const y = Number(dy);
    if (Math.abs(x) <= limit && Math.abs(y) <= limit) {
      if (!result.some(([ox, oy]) => ox === x && oy === y)) {
        result.push([x, y]);
      }
    }
  });
  return result;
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
  bossFallback.textContent = "BOSS";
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

  let offsets = safeCard.offsets.map(([dx, dy]) => [dx, dy]);

  if (player.id === "balance" && safeCard.type === "move") {
    const extended = [];
    offsets.forEach(([dx, dy]) => {
      extended.push([dx, dy]);
      const nx = dx + Math.sign(dx);
      const ny = dy + Math.sign(dy);
      if (Math.abs(nx) <= 3 && Math.abs(ny) <= 3) {
        if (!extended.some(([ox, oy]) => ox === nx && oy === ny)) {
          extended.push([nx, ny]);
        }
      }
    });
    offsets = extended;
  }

  // ブレイド（攻撃型）: 各攻撃マスから外側（放射方向）へ1マス延長
  if (player.id === "attacker" && safeCard.type === "attack") {
    const extended = [];
    offsets.forEach(([dx, dy]) => {
      extended.push([dx, dy]);
      const nx = dx + Math.sign(dx);
      const ny = dy + Math.sign(dy);
      if (Math.abs(nx) <= 3 && Math.abs(ny) <= 3) {
        if (!extended.some(([ox, oy]) => ox === nx && oy === ny)) {
          extended.push([nx, ny]);
        }
      }
    });
    offsets = extended;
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
  const discarded = player.hand.splice(state.selectedCardIndex, 1)[0];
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
  if (state.isGameOver) return;
  if (state.isAnimating) {
    console.warn("handleCellClick blocked: isAnimating is true");
    return;
  }
  if (!canLocalHumanAct() || state.selectedCardIndex === null) {
    return;
  }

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

  if (!matched) {
    console.log("未一致クリック:", {
      cardName: card.name,
      playerPos: { x: player.x, y: player.y },
      click: { x: clickX, y: clickY },
      validTargets
    });
    return;
  }

  if (mp.online && !mp.isHost) {
    state.selectedCardIndex = null;
    renderAll();
    addLog(`${player.name} が「${card.name}」(${clickX}, ${clickY}) をホストへ送信中...`);
    const sent = await sendActionToHost({
      type: "use_card",
      cardIndex: cardIndex,
      x: clickX,
      y: clickY
    });
    if (!sent) {
      addLog("ホストへの行動送信に失敗しました。通信状態を確認してください。");
    }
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
      await sleep(340);
    } else if (card.type === "attack") {
      const validTargets = getValidTargetCells(player, card);
      const flashCells = validTargets.map(c => ({ x: Number(c.x), y: Number(c.y) }));
      const flashId = `flash_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      state.lastAttackFlash = { id: flashId, seType: "allyAttack", cells: flashCells };
      state.lastAppliedFlashId = flashId;

      playSe("allyAttack");
      triggerAttackFlash(flashCells);
      const hitBoss = validTargets.some(c => isBossCell(c.x, c.y));
      if (hitBoss && state.boss) {
        const rawDmg = Math.max(1, getEffectiveAtk(player) + card.power - state.boss.def);
        const dmg = Math.max(1, Math.round(rawDmg * (2 / 3)));
        state.boss.hp = Math.max(0, state.boss.hp - dmg);
        addLog(`${player.name} の「${card.name}」！ ボスに ${dmg} ダメージ！`);
      } else {
        addLog(`${player.name} は「${card.name}」を放ったがボスに届かなかった。`);
      }
      await sleep(520);
    } else if (card.type === "heal") {
      const target = healTarget || state.players.find(p => p.hp > 0 && p.x === targetX && p.y === targetY) || player;
      target.hp = target.maxHp;
      playSe("heal");
      addLog(`${player.name} が「${card.name}」を使用！ ${target.name} のHPが全回復 (${target.hp}/${target.maxHp})！`);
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
  } else if (state.boss && (state.boss.hp <= 0 || state.players.every(p => p.hp <= 0))) {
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
  state.playerDiscard.push(...player.hand.splice(0, currentCount));
  player.hand = drawCards(state.playerDeck, state.playerDiscard, currentCount);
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
  if (state.isGameOver) return;
  if (mp.online && !mp.isHost) return;

  const actor = state.players[state.activePlayerIndex] || ally;
  if (!actor || actor.hp <= 0) return;

  state.isAnimating = true;
  let acted = false;

  try {
    actor.hand = normalizeCardArray(actor.hand);

    // 1. 回復
    const healIdx = actor.hand.findIndex(c => c && c.type === "heal");
    if (healIdx !== -1) {
      const injured = state.players.find(p => p.hp > 0 && p.hp <= p.maxHp * 0.4);
      if (injured) {
        await executePlayerCard(actor, healIdx, injured.x, injured.y, injured, true);
        acted = true;
      }
    }

    // 2. 移動（最大2回まで）
    let cpuMoveCount = 0;
    while (cpuMoveCount < 2 && !state.isGameOver) {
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

    // 3. 攻撃行動（最大2回まで）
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
      const rawDmg = Math.max(1, getEffectiveAtk(atkActor) + atkCard.power - state.boss.def);
      const dmg = Math.max(1, Math.round(rawDmg * (2 / 3)));
      state.boss.hp = Math.max(0, state.boss.hp - dmg);
      addLog(`${atkActor.name} の「${atkCard.name}」(${cpuAttackCount}/2回目)！ ボスに ${dmg} ダメージ！`);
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
// 9. ボスのAI行動 & 凶悪ギミック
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
  const currentMoveCount = state.boss.hand.filter(c => c && c.type === "move").length;
  if (currentMoveCount === 0 && state.boss.hand.length < targetHandSize) {
    let moveIdx = state.bossDeck.findIndex(c => c && c.type === "move");
    if (moveIdx === -1 && state.bossDiscard.length > 0) {
      state.bossDeck.push(...shuffle(state.bossDiscard.splice(0, state.bossDiscard.length)));
      addLog("山札が切れたため、捨札をシャッフルして山札を再構築しました。");
      moveIdx = state.bossDeck.findIndex(c => c && c.type === "move");
    }
    if (moveIdx !== -1) {
      const [pickedMove] = state.bossDeck.splice(moveIdx, 1);
      state.boss.hand.push(pickedMove);
      addLog(`【バハムート能力】移動カード「${pickedMove.name}」を手札に加えた！`);
    }
  }

  const need = targetHandSize - state.boss.hand.length;
  if (need > 0) {
    state.boss.hand.push(...drawCards(state.bossDeck, state.bossDiscard, need));
  }
}

async function runBossTurn() {
  if (state.boss.hp <= 0 || state.isGameOver) return;
  if (mp.online && !mp.isHost) return;

  state.isAnimating = true;
  state.hoveredBossCard = null;
  addLog(`--- ボス「${state.boss.name}」のターン ---`);

  try {
    const alivePlayers = state.players.filter(p => p.hp > 0);
    if (alivePlayers.length === 0) {
      return;
    }

    let targetPlayer = alivePlayers[0];
    if (state.boss.aiType === "finisher") {
      targetPlayer = [...alivePlayers].sort((a, b) => a.hp - b.hp)[0];
    } else {
      targetPlayer = [...alivePlayers].sort((a, b) => dist(a, state.boss) - dist(b, state.boss))[0];
    }

    let bossActed = false;

    // ボスの移動行動（最大2回まで）
    let bossMoveCount = 0;
    while (bossMoveCount < 2) {
      const moveIdx = state.boss.hand.findIndex(c => c && c.type === "move");
      if (moveIdx === -1) break;

      const card = normalizeCardData(state.boss.hand.splice(moveIdx, 1)[0]);
      if (!card) break;

      const candidates = getBossMoveCandidates(card);
      if (candidates.length > 0) {
        bossMoveCount++;
        candidates.sort((a, b) => dist(a, targetPlayer) - dist(b, targetPlayer));
        state.boss.x = candidates[0].x;
        state.boss.y = candidates[0].y;
        state.bossDiscard.push(card);
        playSe("enemyMove");
        syncTokenPositions();
        bossActed = true;
        addLog(`ボスが「${card.name}」(${bossMoveCount}/2回目)で (${state.boss.x}, ${state.boss.y}) へ移動。`);
        renderAll();
        if (mp.online && mp.isHost) {
          await syncGameStateToFirebase();
        }
        await sleep(550);
      } else {
        state.bossDiscard.push(card);
        bossActed = true;
        addLog(`ボスは「${card.name}」を破棄して体勢を立て直した。`);
        renderAll();
        break;
      }
    }

    // ボスの攻撃行動（最大2回まで）
    let bossAttackCount = 0;
    while (bossAttackCount < 2) {
      const atkIdx = state.boss.hand.findIndex(card => {
        if (!card || card.type !== "attack") return false;
        return getBossCardCells(state.boss.x, state.boss.y, card).some(c =>
          alivePlayers.some(p => p.x === c.x && p.y === c.y)
        );
      });
      if (atkIdx === -1) break;

      const card = normalizeCardData(state.boss.hand.splice(atkIdx, 1)[0]);
      if (!card) break;

      bossAttackCount++;
      state.bossDiscard.push(card);
      bossActed = true;
      const hitCells = getBossCardCells(state.boss.x, state.boss.y, card);
      const flashCells = hitCells.map(c => ({ x: Number(c.x), y: Number(c.y) }));
      const flashId = `flash_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      state.lastAttackFlash = { id: flashId, seType: "enemyAttack", cells: flashCells };
      state.lastAppliedFlashId = flashId;

      playSe("enemyAttack");
      triggerAttackFlash(flashCells);

      alivePlayers.forEach(p => {
        if (hitCells.some(c => c.x === p.x && c.y === p.y)) {
          const dmg = Math.max(1, state.boss.atk + card.power - getEffectiveDef(p));
          p.hp = Math.max(0, p.hp - dmg);
          addLog(`ボスの「${card.name}」(${bossAttackCount}/2回目)！ ${p.name} に ${dmg} ダメージ！`);
        }
      });
      renderAll();
      if (mp.online && mp.isHost) {
        await syncGameStateToFirebase();
      }
      await sleep(680);
    }

    if (!bossActed && state.boss.hand.length > 0) {
      const discardCount = Math.min(2, state.boss.hand.length);
      for (let i = 0; i < discardCount; i++) {
        const randIdx = Math.floor(Math.random() * state.boss.hand.length);
        const discarded = state.boss.hand.splice(randIdx, 1)[0];
        if (discarded) {
          state.bossDiscard.push(discarded);
          addLog(`ボスは射程内に獲物がいないため「${discarded.name}」を破棄した。`);
        }
      }
      renderAll();
      await sleep(450);
    }

    if (state.turn % state.boss.doomInterval === 0) {
      await triggerBossDoomSkill(alivePlayers);
    }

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

  if (state.boss.hp <= 0 || state.players.every(p => p.hp <= 0)) {
    state.isGameOver = true;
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
    addLog("【凶悪大技】死の領域展開！ランダムな15マスが8ターン封印された！");
    for (let i = 0; i < 15; i++) {
      const rx = Math.floor(Math.random() * BOARD_SIZE);
      const ry = Math.floor(Math.random() * BOARD_SIZE);
      if (!isBossCell(rx, ry) && !state.players.some(p => p.x === rx && p.y === ry)) {
        state.sealedCells.set(`${rx},${ry}`, state.turn);
      }
    }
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

function checkGameOver() {
  const modalVisible = !document.getElementById("modal-overlay")?.classList.contains("hidden");
  if (modalVisible) return true;

  if (state.boss.hp <= 0) {
    state.isGameOver = true;
    state.hoveredBossCard = null;
    stopBgm();
    showResultModal(true);
    return true;
  }
  if (state.players.every(p => p.hp <= 0)) {
    state.isGameOver = true;
    state.hoveredBossCard = null;
    stopBgm();
    showResultModal(false);
    return true;
  }
  return false;
}

// =========================================================
// 10. 描画（盤面・手札・ステータス・視点レイアウト・カメラ）
// =========================================================
function renderAll() {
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
  const seatLabel = state.mode === "multi" ? ` [視点: プレイヤー${viewerSeat + 1}]${onlineTag}` : "";
  const myTurnNow = isMyTurnNow();
  const yourTurnPrefix = myTurnNow ? "【あなたのターン】 " : "";
  const turnText = state.phase === "player"
    ? `${yourTurnPrefix}TURN ${state.turn} - ${activeP ? activeP.name : ""}のターン${seatLabel}`
    : `TURN ${state.turn} - ボスのターン${seatLabel}`;
  document.getElementById("turn-indicator").textContent = turnText;

  const banner = document.getElementById("your-turn-banner");
  if (banner) {
    banner.classList.toggle("hidden", !myTurnNow);
  }

  const mod = state.turn % state.boss.doomInterval;
  const remain = mod === 0 ? 0 : state.boss.doomInterval - mod;
  document.getElementById("boss-doom-counter").textContent =
    remain === 0 ? "大技発動ターン！" : `大技まで: ${remain}ターン`;
}

function renderEnemyHandInto(container) {
  container.innerHTML = "";
  const wrap = document.createElement("div");
  wrap.className = "side-enemy-box";
  const lbl = document.createElement("span");
  lbl.className = "area-label";
  lbl.textContent = "ボスの手札 (公開中)";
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
    renderHeaderTopHand("ボスの手札 (公開中):", state.boss.hand, null, true);

    const others = state.players.filter((_, idx) => idx !== state.activePlayerIndex);
    renderAllyBlockInto(leftPanel, others[0]);
    renderAllyBlockInto(rightPanel, others[1]);
    return;
  }

  if (state.multiSeatIndex === 0) {
    renderHeaderTopHand("ボスの手札 (公開中):", state.boss.hand, null, true);
    renderAllyBlockInto(leftPanel, p3, "P3: ");
    renderAllyBlockInto(rightPanel, p2, "P2: ");
  } else if (state.multiSeatIndex === 1) {
    if (p3) {
      renderHeaderTopHand(`対面 (${p3.name}) の手札 (公開中):`, p3.hand, p3, false);
    } else {
      headerEnemyArea.classList.add("hidden");
      headerEnemyHand.innerHTML = "";
    }
    renderAllyBlockInto(leftPanel, p1, "P1(西): ");
    renderEnemyHandInto(rightPanel);
  } else {
    if (p2) {
      renderHeaderTopHand(`対面 (${p2.name}) の手札 (公開中):`, p2.hand, p2, false);
    } else {
      headerEnemyArea.classList.add("hidden");
      headerEnemyHand.innerHTML = "";
    }
    renderEnemyHandInto(leftPanel);
    renderAllyBlockInto(rightPanel, p1, "P1(東): ");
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

function createCardElement(card, offsets, isSelected, isBossCard = false) {
  const safeCard = normalizeCardData(card) || { name: "不明なカード", type: "move", power: 0, offsets: [] };
  const rawOffsets = Array.isArray(offsets)
    ? offsets
    : (isBossCard ? getBoardAlignedOffsetsForBossCard(safeCard) : safeCard.offsets);
  const displayOffsets = getCardDisplayOffsets(rawOffsets, isBossCard);
  const typeClass = safeCard.type === "move" ? "move-card" : safeCard.type === "heal" ? "heal-card" : "attack-card";
  const el = document.createElement("div");
  el.className = `game-card ${typeClass} ${isSelected ? "selected" : ""}`;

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
  }

  const title = document.createElement("div");
  title.className = "card-title";
  title.textContent = safeCard.name;
  el.appendChild(title);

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
    grid.className = "mini-grid-5x5";
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const cell = document.createElement("div");
        cell.className = "mini-cell";
        if (dx === 0 && dy === 0) {
          cell.classList.add(safeCard.type === "heal" ? "range-heal" : "center");
        } else if (displayOffsets.some(([ox, oy]) => ox === dx && oy === dy)) {
          cell.classList.add(safeCard.type === "move" ? "range-move" : "range-attack");
        }
        grid.appendChild(cell);
      }
    }
  }

  el.appendChild(grid);

  const power = document.createElement("div");
  power.className = "card-power";
  if (safeCard.type === "move") power.textContent = "移動";
  else if (safeCard.type === "heal") power.textContent = "HP全回復";
  else power.textContent = `威力 +${safeCard.power}`;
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
  const content = document.getElementById("modal-content");
  content.innerHTML = `
    <h2>実装カード一覧 (各5枚・計100枚デッキ)</h2>
    <h3 style="margin-top:16px; color:#60a5fa;">プレイヤー用カード (20種×各5枚 = 100枚 / 5x5)</h3>
    <div id="catalog-player" class="card-catalog-grid"></div>
    <h3 style="margin-top:24px; color:#f87171;">ボス用カード (20種×各5枚 = 100枚 / 7x7・中央3x3基準)</h3>
    <div id="catalog-enemy" class="card-catalog-grid"></div>
  `;

  const pGrid = content.querySelector("#catalog-player");
  PLAYER_CARD_TEMPLATES.forEach(c => pGrid.appendChild(createCardElement(c, c.offsets, false, false)));

  const eGrid = content.querySelector("#catalog-enemy");
  ENEMY_CARD_TEMPLATES.forEach(c => eGrid.appendChild(createCardElement(c, c.offsets, false, true)));

  document.getElementById("modal-overlay").classList.remove("hidden");
}

function showHowToModal() {
  const content = document.getElementById("modal-content");
  content.innerHTML = `
    <h2>遊び方・ゲームルール</h2>
    <ul style="margin:16px 0 0 20px; line-height:1.8; font-size:14px;">
      <li><strong>勝利条件：</strong>21×21マスの盤面中央にいる3×3サイズのボスモンスターのHPを0にすれば勝利です。</li>
      <li><strong>初期配置：</strong>プレイヤー1は南（手前）、プレイヤー2は東（右）、プレイヤー3は西（左）に配置されます。</li>
      <li><strong>完全公開手札：</strong>味方・ボスともに5枚の手札が常に公開されます。ボスの7×7範囲図（中央3×3がボス）を見て立ち回りましょう。</li>
      <li><strong>カードの使い方・破棄：</strong>手札のカードをクリックすると対象マスが光ります。回復カードは自身または味方を選択してHPを全回復できます。</li>
      <li><strong>ボスの大技：</strong>一定ターンが経過するごとに、ボスはカードとは別の凶悪な大技（全体地震や8ターン封印など）を放ちます。</li>
    </ul>
  `;
  document.getElementById("modal-overlay").classList.remove("hidden");
}

function showResultModal(isVictory) {
  const content = document.getElementById("modal-content");
  const outcomeLabel = isVictory ? "WIN" : "LOOSE";
  const outcomeSub = isVictory ? "ボス討伐成功！" : "パーティ全滅...";
  content.innerHTML = `
    <div style="text-align:center; padding:24px;">
      <div style="font-size:52px; font-weight:900; letter-spacing:4px; color:${isVictory ? "#34d399" : "#f87171"};">
        ${outcomeLabel}
      </div>
      <h2 style="font-size:22px; margin-top:8px;">${outcomeSub}</h2>
      <p style="margin:16px 0; color:#cbd5e1;">経過ターン数: ${state.turn}ターン</p>
      <button id="btn-result-title" class="btn primary large">タイトルへ戻る</button>
    </div>
  `;
  content.querySelector("#btn-result-title").addEventListener("click", returnToTitleScreen);
  document.getElementById("modal-overlay").classList.remove("hidden");
}