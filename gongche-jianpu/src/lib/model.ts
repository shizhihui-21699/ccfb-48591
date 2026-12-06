/**
 * 数据模型：工尺谱解析 → 节奏排拍 → 简谱输出 三个阶段共用的类型。
 */

/** 板眼记号 */
export type Mark = 'ban' | 'yan' | 'yaoBan' | 'yaoYan' | null;

/** 解析出的一个工尺谱事件（音符或休止） */
export interface GongEvent {
  kind: 'note' | 'rest';
  /** 原始工尺字（含偏旁变体），休止为 '休' */
  char: string;
  /**
   * 绝对音高步数：以「上」为 0 的七声音阶步。
   * 尺=1 工=2 凡=3 六=4 五=5 乙=6；一=-1 四=-2 合=-3。
   * 高八度（亻旁或 ' 记号）+7，低八度（, 记号）-7。
   */
  step: number;
  /** 附着的板眼记号 */
  mark: Mark;
  /** 后续延长拍数（由 '-' 产生） */
  extend: number;
  /** 在原文中的序号，用于警告定位 */
  pos: number;
}

/** 板式 */
export type BanShi =
  | 'yiban-sanyan' // 一板三眼 → 4/4
  | 'yiban-yiyan' // 一板一眼 → 2/4
  | 'liushui' // 有板无眼（流水板）→ 1/4
  | 'sanban' // 散板 → 无拍号
  | 'zengban'; // 赠板（一板三眼放慢一倍）→ 8/4

/** 排拍后的一个音符（时值以十六分音符为单位） */
export interface TimedNote {
  kind: 'note' | 'rest';
  /** 简谱唱名 1-7，休止为 0 */
  degree: number;
  /** 八度偏移：0 中音，正高八度，负低八度 */
  octave: number;
  /** 时值（十六分音符数） */
  dur16: number;
  /** 是否由补板眼推断而来 */
  inferred: boolean;
}

/** 一拍：若干音符共享一条减时线 */
export interface Beat {
  notes: TimedNote[];
  /** 这一拍在一板循环中的位置（0 = 板） */
  beatInCycle: number;
  inferred: boolean;
}

export interface Measure {
  beats: Beat[];
}

/** 简谱渲染用：一个音符号 */
export interface JianpuNote {
  /** '1'..'7' 或 '0'（休止） */
  text: string;
  octaveUp: number;
  octaveDown: number;
  /** 减时线数：0 四分，1 八分，2 十六分 */
  underline: 0 | 1 | 2;
  /** 增时线（'-'）个数 */
  dashes: number;
  /** 附点 */
  dot: boolean;
  inferred: boolean;
}

export interface JianpuBeat {
  notes: JianpuNote[];
}

export interface JianpuScore {
  /** 拍号分子，散板为 0 */
  beatsPerMeasure: number;
  /** 拍号分母（以四分音符为单位 = 4） */
  beatUnit: number;
  isSanban: boolean;
  /** 调门说明，如「小工调（上 = 1）」 */
  keyLabel: string;
  measures: JianpuBeat[][];
  warnings: string[];
}
