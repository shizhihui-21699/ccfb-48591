/**
 * 工尺字表与调门（调高）换算。
 *
 * 核心思路：给每个工尺字一个「绝对音高步数」（以「上」为 0 的七声步），
 * 调门只是声明哪个字当 do（1）。唱名 = (字步数 - 调门步数) 对 7 取模，
 * 八度由整除得到。这样小工调、尺字调等各调门共用一张表。
 */

/** 基本字 → 绝对步数（上 = 0） */
export const BASE_STEPS: Record<string, number> = {
  合: -3,
  四: -2,
  一: -1,
  上: 0,
  尺: 1,
  工: 2,
  凡: 3,
  六: 4,
  五: 5,
  乙: 6,
};

/**
 * 高八度变体（左加「亻」旁，抄本常见写法）→ 对应基本字。
 * 六的高音抄本多直接借「六」加撇或写作「仛」，流传不一，
 * 这里收常见的几个，其余可用 ' 后缀显式标高八度。
 */
export const HIGH_VARIANTS: Record<string, string> = {
  仕: '上',
  仜: '尺',
  伬: '工',
  仮: '凡',
  伍: '五',
  亿: '乙',
  仛: '六',
};

/** 调门 → 作为 do(1) 的工尺字 */
export const DIAOMEN: Record<string, { tonic: string; label: string }> = {
  xiaogong: { tonic: '上', label: '小工调' },
  chezi: { tonic: '尺', label: '尺字调' },
  liuzi: { tonic: '六', label: '六字调' },
  fanzi: { tonic: '凡', label: '凡字调' },
  wuzi: { tonic: '五', label: '五字调（正宫）' },
  yizi: { tonic: '乙', label: '乙字调' },
  yizi2: { tonic: '一', label: '一字调' },
};

export type DiaomenKey = keyof typeof DIAOMEN;

/** 由工尺字（含变体与八度后缀）求绝对步数；不认识的字返回 null */
export function charToStep(raw: string): number | null {
  let ch = raw;
  let octaveShift = 0;
  // 后缀：' 或 ′ 高八度；, 或 、低八度中的 , 为低八度
  while (ch.endsWith("'") || ch.endsWith('′') || ch.endsWith('’')) {
    octaveShift += 7;
    ch = ch.slice(0, -1);
  }
  while (ch.endsWith(',') || ch.endsWith('，')) {
    octaveShift -= 7;
    ch = ch.slice(0, -1);
  }
  if (ch in HIGH_VARIANTS) {
    const base = HIGH_VARIANTS[ch];
    return BASE_STEPS[base] + 7 + octaveShift;
  }
  if (ch in BASE_STEPS) return BASE_STEPS[ch] + octaveShift;
  return null;
}

/** 所有可识别的工尺字（用于输入法提示与校验） */
export const ALL_CHARS = [
  ...Object.keys(BASE_STEPS),
  ...Object.keys(HIGH_VARIANTS),
];

function floorDiv(a: number, b: number): number {
  return Math.floor(a / b);
}

/** 绝对步数 → 某调门下的唱名与八度 */
export function stepToDegree(
  step: number,
  diaomen: DiaomenKey,
): { degree: number; octave: number } {
  const tonicStep = BASE_STEPS[DIAOMEN[diaomen].tonic];
  const rel = step - tonicStep;
  const degree = ((rel % 7) + 7) % 7; // 0..6
  const octave = floorDiv(rel - degree, 7);
  return { degree: degree + 1, octave };
}

export function diaomenLabel(key: DiaomenKey): string {
  const d = DIAOMEN[key];
  return `${d.label}（${d.tonic} = 1）`;
}
