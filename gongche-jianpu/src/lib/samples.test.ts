import { describe, expect, it } from 'vitest';
import { SAMPLES } from '../samples';
import { parseGongcheText } from './parse';
import { buildRhythm } from './rhythm';
import { toJianpuScore } from './jianpu';

describe('样曲冒烟：五支自编曲全部走通', () => {
  for (const s of SAMPLES) {
    it(s.name, () => {
      const parsed = parseGongcheText(s.text);
      expect(parsed.diaomen).toBeDefined();
      expect(parsed.banshi).toBeDefined();
      const rhythm = buildRhythm(parsed.items, parsed.banshi!, parsed.diaomen!);
      expect(rhythm.measures.length).toBeGreaterThan(0);
      const score = toJianpuScore(rhythm, parsed.diaomen!);
      const noteCount = score.measures
        .flatMap((m) => m.flatMap((b) => b.notes))
        .filter((n) => n.text !== '0').length;
      expect(noteCount).toBeGreaterThan(4);
    });
  }

  it('赠板样曲排出 8/4', () => {
    const s = SAMPLES.find((x) => x.name.includes('赠板'))!;
    const parsed = parseGongcheText(s.text);
    const rhythm = buildRhythm(parsed.items, parsed.banshi!, parsed.diaomen!);
    expect(rhythm.beatsPerMeasure).toBe(8);
    expect(rhythm.measures).toHaveLength(2);
  });

  it('缺漏样曲触发补全提示', () => {
    const s = SAMPLES.find((x) => x.name.includes('补阙'))!;
    const parsed = parseGongcheText(s.text);
    const rhythm = buildRhythm(parsed.items, parsed.banshi!, parsed.diaomen!);
    expect(rhythm.warnings.some((w) => w.includes('板眼缺漏'))).toBe(true);
  });
});
