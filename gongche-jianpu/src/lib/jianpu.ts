/**
 * 排拍结果 → 简谱符号模型。
 * 时值换算以「四分音符 = 一拍」为基准：
 *   常板一拍 = 4 个十六分；赠板一拍 = 8 个十六分（唱名相同，时值翻倍）。
 */

import { diaomenLabel, type DiaomenKey } from './gongche';
import type { JianpuNote, JianpuScore } from './model';
import type { RhythmResult } from './rhythm';

interface DurSpec {
  underline: 0 | 1 | 2;
  dashes: number;
  dot: boolean;
}

/** 把「一拍 = unit16 个十六分」下的时值换算成减时线/增时线/附点 */
export function durToSpec(dur16: number, unit16: number): DurSpec | null {
  // 以四分音符的十六分数为基准归一
  const q = dur16 / unit16; // 单位：拍（四分音符）
  const table: Record<string, DurSpec> = {
    '0.25': { underline: 2, dashes: 0, dot: false },
    '0.5': { underline: 1, dashes: 0, dot: false },
    '0.75': { underline: 1, dashes: 0, dot: true },
    '1': { underline: 0, dashes: 0, dot: false },
    '1.5': { underline: 0, dashes: 0, dot: true },
    '2': { underline: 0, dashes: 1, dot: false },
    '3': { underline: 0, dashes: 2, dot: false },
    '4': { underline: 0, dashes: 3, dot: false },
  };
  const key = String(q);
  if (table[key]) return table[key];
  // 更长的音：超出全音符的部分以增时线尽量表示
  if (q > 4 && Number.isInteger(q)) {
    return { underline: 0, dashes: Math.min(q - 1, 7), dot: false };
  }
  return null;
}

export function toJianpuScore(
  rhythm: RhythmResult,
  diaomen: DiaomenKey,
): JianpuScore {
  const warnings = [...rhythm.warnings];
  // 归一基准：四分音符恒为 4 个十六分。赠板排拍时一「眼」占 8 个十六分，
  // 即两个四分音符，故同一工尺字在赠板里自然唱成二分音符（放慢一倍）。
  const unit16 = 4;

  const measures = rhythm.measures.map((m) =>
    m.beats.map((beat) => ({
      notes: beat.notes.map((n): JianpuNote => {
        const spec = durToSpec(n.dur16, unit16);
        if (!spec) {
          warnings.push(
            `时值 ${n.dur16}/16 无法规范记写，已按最近似值处理`,
          );
        }
        const s = spec ?? { underline: 0 as const, dashes: 0, dot: false };
        return {
          text: n.kind === 'rest' ? '0' : String(n.degree),
          octaveUp: n.octave > 0 ? n.octave : 0,
          octaveDown: n.octave < 0 ? -n.octave : 0,
          underline: s.underline,
          dashes: s.dashes,
          dot: s.dot,
          inferred: n.inferred,
        };
      }),
    })),
  );

  return {
    beatsPerMeasure: rhythm.beatsPerMeasure,
    beatUnit: rhythm.beatUnit,
    isSanban: rhythm.isSanban,
    keyLabel: diaomenLabel(diaomen),
    measures,
    warnings,
  };
}
