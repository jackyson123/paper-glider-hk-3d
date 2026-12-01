/** Static design data: the three folded planes, three modes, and the harbour codex. */

export type PlaneId = "classic" | "dart" | "wide";

export type PlaneSpec = {
  id: PlaneId;
  name: string;
  en: string;
  tagline: string;
  /** Cruise speed in world units per second. */
  baseSpeed: number;
  /** 1 = the classic fold. Higher keeps height and rides thermals better. */
  lift: number;
  /** 1 = the classic fold. Higher turns and pitches faster. */
  agility: number;
  /** Below this speed the paper stalls. */
  stallSpeed: number;
  accent: string;
  ink: string;
  /** Display-only stat bars, 1-5. */
  stats: { lift: number; speed: number; agility: number };
};

export const PLANES: readonly PlaneSpec[] = [
  {
    id: "classic",
    name: "經典平飛摺機",
    en: "Classic Fold",
    tagline: "四平八穩，新手之選",
    baseSpeed: 18,
    lift: 1,
    agility: 1,
    stallSpeed: 8,
    accent: "#F3E7CE",
    ink: "#7A5A3A",
    stats: { lift: 3, speed: 3, agility: 3 },
  },
  {
    id: "dart",
    name: "尖頭極速機",
    en: "Dart Jet",
    tagline: "一飛衝天，快到收唔切",
    baseSpeed: 24,
    lift: 0.78,
    agility: 0.82,
    stallSpeed: 11,
    accent: "#F6D9C6",
    ink: "#9C3B2C",
    stats: { lift: 1, speed: 5, agility: 2 },
  },
  {
    id: "wide",
    name: "寬翼滑翔機",
    en: "Wide Glider",
    tagline: "大翼慢慢飄，食盡氣流",
    baseSpeed: 15,
    lift: 1.32,
    agility: 1.18,
    stallSpeed: 7,
    accent: "#DCEBE4",
    ink: "#2F6A5C",
    stats: { lift: 5, speed: 2, agility: 4 },
  },
] as const;

export function planeById(id: PlaneId): PlaneSpec {
  return PLANES.find((plane) => plane.id === id) ?? PLANES[0];
}

export type Mode = "endless" | "rush" | "daily";

export type ModeSpec = {
  id: Mode;
  name: string;
  en: string;
  blurb: string;
  glyph: string;
  duration: number | null;
};

export const MODES: readonly ModeSpec[] = [
  {
    id: "endless",
    name: "維港無盡巡航",
    en: "Endless Harbour Glide",
    blurb: "一直飛，撞到就散。睇你飛得幾遠。",
    glyph: "∞",
    duration: null,
  },
  {
    id: "rush",
    name: "60 秒穿環衝刺",
    en: "60s Ring Rush",
    blurb: "一分鐘內穿最多環，連 combo 最緊要。",
    glyph: "60",
    duration: 60,
  },
  {
    id: "daily",
    name: "每日順風挑戰",
    en: "Daily Wind Seed",
    blurb: "全港同一條風路，一日一次，同人鬥高分。",
    glyph: "日",
    duration: null,
  },
] as const;

export function modeById(id: Mode): ModeSpec {
  return MODES.find((mode) => mode.id === id) ?? MODES[0];
}

export type LandmarkId =
  | "clocktower"
  | "ifc"
  | "boc"
  | "hkcec"
  | "ferry"
  | "junk"
  | "peaktower"
  | "xiqu"
  | "bridge"
  | "wheel"
  | "peaktram"
  | "coliseum";

export type LandmarkSpec = {
  id: LandmarkId;
  name: string;
  en: string;
  blurb: string;
  accent: string;
  ink: string;
};

export const LANDMARKS: readonly LandmarkSpec[] = [
  {
    id: "clocktower",
    name: "尖沙咀鐘樓",
    en: "Tsim Sha Tsui Clock Tower",
    blurb: "1915 年落成嘅紅磚鐘樓，前身係九廣鐵路總站，鐘聲陪住維港一百年。",
    accent: "#E7C9A5",
    ink: "#8A4B33",
  },
  {
    id: "ifc",
    name: "中環 IFC",
    en: "Two IFC",
    blurb: "415 米、88 層，2003 年落成，係中環海旁最高嗰支「鉛筆」。",
    accent: "#DCE6EA",
    ink: "#4A6272",
  },
  {
    id: "boc",
    name: "中銀大廈",
    en: "Bank of China Tower",
    blurb: "貝聿銘設計，369 米，1990 年落成，竹節形玻璃幕牆越夜越靚。",
    accent: "#CFE0E6",
    ink: "#2F4E60",
  },
  {
    id: "hkcec",
    name: "香港會展中心",
    en: "HKCEC",
    blurb: "1997 年落成嘅翼形屋頂，回歸典禮場地，隻翼一直伸向維港。",
    accent: "#E9E3D3",
    ink: "#6B6350",
  },
  {
    id: "ferry",
    name: "天星小輪",
    en: "Star Ferry",
    blurb: "1888 年開始載人過海，綠白雙色小船，係全世界最平嘅維港遊。",
    accent: "#D8E8DC",
    ink: "#2F6A50",
  },
  {
    id: "junk",
    name: "張保仔帆船",
    en: "Cheung Po Tsai Junk",
    blurb: "紅帆木船，名字嚟自清朝海盜張保仔，而家載遊客睇幻彩詠香江。",
    accent: "#D9583C",
    ink: "#7A2A1C",
  },
  {
    id: "peaktower",
    name: "山頂凌霄閣",
    en: "The Peak Tower",
    blurb: "1997 年重建嘅碗形建築，山頂纜車總站，望落維港好似一盤模型。",
    accent: "#E4D3B8",
    ink: "#6B4E33",
  },
  {
    id: "xiqu",
    name: "西九戲曲中心",
    en: "Xiqu Centre",
    blurb: "2019 年開幕，外表似一個揭開咗嘅燈籠，入面做粵劇。",
    accent: "#E7CFC2",
    ink: "#7C3B33",
  },
  {
    id: "bridge",
    name: "昂船洲大橋",
    en: "Stonecutters Bridge",
    blurb: "2009 年通車，主跨 1,018 米，兩支獨塔拉住條橋跨過貨櫃碼頭。",
    accent: "#DDE4E8",
    ink: "#455C68",
  },
  {
    id: "wheel",
    name: "中環摩天輪",
    en: "HK Observation Wheel",
    blurb: "60 米高、42 個車廂，2014 年開始轉，轉一圈大約十五分鐘。",
    accent: "#E9DDC6",
    ink: "#8A6A3A",
  },
  {
    id: "peaktram",
    name: "山頂纜車",
    en: "Peak Tram",
    blurb: "1888 年通車，亞洲第一條纜索鐵路，最斜嗰段去到 48 度。",
    accent: "#C9533C",
    ink: "#6E2A1E",
  },
  {
    id: "coliseum",
    name: "紅磡體育館",
    en: "Hong Kong Coliseum",
    blurb: "1983 年啟用嘅倒金字塔，四面台演唱會聖地，紅館一開 show 全城哄動。",
    accent: "#E3D7C6",
    ink: "#6B4A38",
  },
] as const;

export function landmarkById(id: LandmarkId): LandmarkSpec {
  return LANDMARKS.find((item) => item.id === id) ?? LANDMARKS[0];
}

/** Everything the flight model and the course generator share. */
export const TUNING = {
  maxPitch: 0.56,
  pitchRate: 3.1,
  steerRate: 19,
  laneHalf: 30,
  minY: 2.4,
  maxY: 46,
  gravity: 17,
  sink: 1.35,
  thermalLift: 6.2,
  thermalSpeed: 4.5,
  thermalRadius: 7.2,
  boostAccel: 11,
  boostDrain: 34,
  boostRegen: 5,
  boostPerGate: 22,
  speedMin: 7,
  speedMax: 48,
  gateRadius: 3.6,
  gatePoints: 100,
  perfectFactor: 0.34,
  perfectBonus: 60,
  maxMultiplier: 8,
  segmentLength: 32,
  viewAhead: 320,
  worldAhead: 420,
  crashSpeed: 0,
} as const;

export const GATE_COLOR = "#F0BE63";
export const GATE_INK = "#9C6318";
