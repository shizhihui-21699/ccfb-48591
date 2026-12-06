/**
 * 排拍：把事件流按板式组织成拍与小节，推出每拍内部的时值（含切分），
 * 板眼缺漏时按规则补全并给出提示。
 *
 * 补全规则（抄本缺漏时的处理，全部会列入提示）：
 *  1. 首音无板眼记号 → 视为板上起（首拍）。
 *  2. 一拍内积满 4 个字仍未见板眼 → 自动另起一拍（补眼），
 *     新拍的第一字标为推断。
 *  3. 板记号与按时值推算的小节首不符 → 以记号为准，仅提示不改动时值。
 *  4. 末尾一板循环板眼不全 → 按实际排出并提示。
 *  5. 一拍超过 4 个字（一板三眼）→ 每字按十六分计，提示手抄本可能漏了分拍。
 */

import { stepToDegree, type DiaomenKey } from './gongche';
import type { BanShi, Beat, Measure, TimedNote } from './model';
import type { ParsedItem } from './parse';

export interface RhythmResult {
  measures: Measure[];
  beatsPerMeasure: number; // 拍号分子（散板为 0）
  beatUnit: number; // 拍号分母
  /** 一排拍中的一「拍」合多少十六分（常板 4，赠板 8） */
  beatUnit16: number;
  isSanban: boolean;
  warnings: string[];
}

interface BanshiSpec {
  beatsPerCycle: number;
  /** 一拍的十六分音符数：常板 4（四分音符），赠板 8（放慢一倍） */
  beatUnit16: number;
  beatsPerMeasure: number;
  beatUnit: number;
}

export const BANSHI_SPECS: Record<Exclude<BanShi, 'sanban'>, BanshiSpec> = {
  'yiban-sanyan': { beatsPerCycle: 4, beatUnit16: 4, beatsPerMeasure: 4, beatUnit: 4 },
  'yiban-yiyan': { beatsPerCycle: 2, beatUnit16: 4, beatsPerMeasure: 2, beatUnit: 4 },
  liushui: { beatsPerCycle: 1, beatUnit16: 4, beatsPerMeasure: 1, beatUnit: 4 },
  // 赠板：谱面仍是一板三眼（一循环 4 拍），每拍放慢一倍唱作两拍，
  // 故一拍合 8 个十六分，一小节 8 拍，拍号 8/4
  zengban: { beatsPerCycle: 4, beatUnit16: 8, beatsPerMeasure: 8, beatUnit: 4 },
};

export const BANSHI_LABELS: Record<BanShi, string> = {
  'yiban-sanyan': '一板三眼（4/4）',
  'yiban-yiyan': '一板一眼（2/4）',
  liushui: '有板无眼·流水板（1/4）',
  sanban: '散板',
  zengban: '赠板·一板三眼放慢一倍（8/4）',
};

/** 一拍之内各字的时值分配（单位：十六分；返回数组长度 = 字数，总和 = beatUnit16） */
export function subdivideBeat(
  noteCount: number,
  yaoFlags: boolean[],
  beatUnit16: number,
): number[] {
  const U = beatUnit16; // 常板 4，赠板 8
  if (noteCount <= 0) return [];
  if (noteCount === 1) return [U];
  if (noteCount === 2) return [U / 2, U / 2];
  if (noteCount === 3) {
    // 腰记号决定切分位置：腰在中字 → 十六·八·十六（切分）；
    // 腰在末字 → 前十六后八；无腰 → 前八后十六（昆曲中最常见）
    if (yaoFlags[1]) return [U / 4, U / 2, U / 4];
    if (yaoFlags[2]) return [U / 4, U / 4, U / 2];
    return [U / 2, U / 4, U / 4];
  }
  if (noteCount === 4) return [U / 4, U / 4, U / 4, U / 4];
  // 更多字：均分，余数并给首字；字多于一拍容量时每字至少一个十六分（会溢出，由上层提示）
  const base = Math.max(1, Math.floor(U / noteCount));
  const durs = new Array(noteCount).fill(base);
  durs[0] += U - base * noteCount;
  if (durs[0] < 1) durs[0] = 1;
  return durs;
}

interface PendingNote {
  step: number;
  kind: 'note' | 'rest';
  yao: boolean;
  extend: number;
  pos: number;
  inferred: boolean;
}

export function buildRhythm(
  items: ParsedItem[],
  banshi: BanShi,
  diaomen: DiaomenKey,
): RhythmResult {
  const warnings: string[] = [];

  if (banshi === 'sanban') {
    return buildSanban(items, diaomen, warnings);
  }

  const spec = BANSHI_SPECS[banshi];
  // 第一步：把字分成拍
  const rawBeats: PendingNote[][] = [];
  const beatInferred: boolean[] = [];
  const beatIsBan: boolean[] = [];
  let current: PendingNote[] = [];
  let currentInferred = false;
  let cyclePos = 0; // 当前拍在板眼循环中的位置
  let sawAnyMark = false;

  const closeBeat = () => {
    if (current.length > 0) {
      rawBeats.push(current);
      beatInferred.push(currentInferred);
      current = [];
    }
  };

  for (const item of items) {
    if (item.kind === 'bar') {
      warnings.push(`第 ${item.pos} 个词：有板眼的曲子里的小节线「|」已忽略（板眼自定小节）`);
      continue;
    }
    const isBeatMark = item.mark === 'ban' || item.mark === 'yan';
    if (isBeatMark) {
      sawAnyMark = true;
      closeBeat();
      if (item.mark === 'ban') {
        if (rawBeats.length > 0 && cyclePos !== 0) {
          warnings.push(
            `第 ${item.pos} 字「${item.char}」：板的位置与推算的第 ${cyclePos + 1} 拍不符，已按记号对齐为新一板`,
          );
        }
        cyclePos = 0;
        beatIsBan[rawBeats.length] = true;
      } else {
        cyclePos = (cyclePos + 1) % spec.beatsPerCycle;
      }
      currentInferred = false;
    } else if (current.length >= spec.beatUnit16) {
      // 规则 2：一拍积满仍未见板眼 → 补一拍
      closeBeat();
      cyclePos = (cyclePos + 1) % spec.beatsPerCycle;
      currentInferred = true;
      warnings.push(
        `第 ${item.pos} 字「${item.char}」前板眼缺漏，已补${cyclePos === 0 ? '板' : '眼'}另起一拍`,
      );
    }
    current.push({
      step: item.step,
      kind: item.kind,
      yao: item.mark === 'yaoBan' || item.mark === 'yaoYan',
      extend: item.extend,
      pos: item.pos,
      inferred: currentInferred,
    });
  }
  closeBeat();

  if (rawBeats.length === 0) {
    return { measures: [], beatsPerMeasure: spec.beatsPerMeasure, beatUnit: spec.beatUnit, beatUnit16: spec.beatUnit16, isSanban: false, warnings };
  }
  if (!sawAnyMark) {
    warnings.push(`通篇无板眼记号：已按每 ${spec.beatUnit16} 字一拍补全，请对照抄本核对`);
  } else if (rawBeats[0] && !beatIsBan[0]) {
    warnings.push('首音无板记号，按板上起处理（规则 1）');
  }
  const remainder = rawBeats.length % spec.beatsPerCycle;
  if (remainder !== 0) {
    warnings.push(
      `末尾一板循环只有 ${remainder} 拍（应为 ${spec.beatsPerCycle} 拍），板眼不全，已按实际排出`,
    );
  }

  // 第二步：拍内分时值，换算唱名
  const beats: Beat[] = rawBeats.map((notes, i) => {
    const durs = subdivideBeat(
      notes.length,
      notes.map((n) => n.yao),
      spec.beatUnit16,
    );
    if (notes.length > spec.beatUnit16) {
      warnings.push(
        `第 ${i + 1} 拍有 ${notes.length} 字，超过一拍容量，已按十六分均分（可能漏点板眼）`,
      );
    }
    const timed: TimedNote[] = notes.map((n, j) => {
      const { degree, octave } =
        n.kind === 'rest'
          ? { degree: 0, octave: 0 }
          : stepToDegree(n.step, diaomen);
      return {
        kind: n.kind,
        degree,
        octave,
        dur16: durs[j] + n.extend * spec.beatUnit16,
        inferred: n.inferred,
      };
    });
    return {
      notes: timed,
      beatInCycle: i % spec.beatsPerCycle,
      inferred: beatInferred[i],
    };
  });

  // 第三步：按累计时值分小节
  const measureCap = spec.beatsPerCycle * spec.beatUnit16;
  const measures: Measure[] = [];
  let acc = 0;
  let cur: Beat[] = [];
  for (const beat of beats) {
    const beatDur = beat.notes.reduce((s, n) => s + n.dur16, 0);
    if (acc >= measureCap) {
      measures.push({ beats: cur });
      cur = [];
      acc = 0;
    }
    cur.push(beat);
    acc += beatDur;
  }
  if (cur.length > 0) measures.push({ beats: cur });

  return {
    measures,
    beatsPerMeasure: spec.beatsPerMeasure,
    beatUnit: spec.beatUnit,
    beatUnit16: spec.beatUnit16,
    isSanban: false,
    warnings,
  };
}

/** 散板：无固定节拍，每字作八分，'-' 延长，'|' 分句 */
function buildSanban(
  items: ParsedItem[],
  diaomen: DiaomenKey,
  warnings: string[],
): RhythmResult {
  const measures: Measure[] = [];
  let cur: Beat[] = [];
  let sawBar = false;
  for (const item of items) {
    if (item.kind === 'bar') {
      sawBar = true;
      if (cur.length > 0) {
        measures.push({ beats: cur });
        cur = [];
      }
      continue;
    }
    if (item.mark) {
      warnings.push(`第 ${item.pos} 字「${item.char}」：散板不点板眼，记号已忽略`);
    }
    const { degree, octave } =
      item.kind === 'rest'
        ? { degree: 0, octave: 0 }
        : stepToDegree(item.step, diaomen);
    cur.push({
      notes: [
        {
          kind: item.kind,
          degree,
          octave,
          dur16: 2 + item.extend * 4, // 基本作八分，每 '-' 加一拍（四分）
          inferred: false,
        },
      ],
      beatInCycle: 0,
      inferred: false,
    });
  }
  if (cur.length > 0) measures.push({ beats: cur });
  if (!sawBar && measures.length > 1) {
    // 不会触发（无 | 时只有一句），保留以策安全
  }
  if (measures.length > 0 && !sawBar) {
    warnings.push('散板未用「|」分句，全曲作一句排出');
  }
  return {
    measures,
    beatsPerMeasure: 0,
    beatUnit: 4,
    beatUnit16: 4,
    isSanban: true,
    warnings,
  };
}
