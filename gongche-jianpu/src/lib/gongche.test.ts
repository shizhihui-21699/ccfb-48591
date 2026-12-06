import { describe, expect, it } from 'vitest';
import { charToStep, stepToDegree } from './gongche';
import { parseGongcheText } from './parse';
import { buildRhythm, subdivideBeat } from './rhythm';
import { durToSpec, toJianpuScore } from './jianpu';

describe('工尺字与调门', () => {
  it('基本字的绝对步数', () => {
    expect(charToStep('上')).toBe(0);
    expect(charToStep('尺')).toBe(1);
    expect(charToStep('乙')).toBe(6);
    expect(charToStep('一')).toBe(-1);
    expect(charToStep('合')).toBe(-3);
  });

  it('高八度变体与后缀', () => {
    expect(charToStep('仕')).toBe(7); // 上的高八度
    expect(charToStep('伍')).toBe(12); // 五的高八度
    expect(charToStep("上'")).toBe(7);
    expect(charToStep('六,')).toBe(-3); // 低八度六 = 合同音
  });

  it('小工调：上=1', () => {
    expect(stepToDegree(0, 'xiaogong')).toEqual({ degree: 1, octave: 0 });
    expect(stepToDegree(4, 'xiaogong')).toEqual({ degree: 5, octave: 0 }); // 六
    expect(stepToDegree(-3, 'xiaogong')).toEqual({ degree: 5, octave: -1 }); // 合
    expect(stepToDegree(7, 'xiaogong')).toEqual({ degree: 1, octave: 1 }); // 仕
  });

  it('尺字调：尺=1，同一工尺字唱名不同', () => {
    expect(stepToDegree(1, 'chezi')).toEqual({ degree: 1, octave: 0 }); // 尺
    expect(stepToDegree(0, 'chezi')).toEqual({ degree: 7, octave: -1 }); // 上 → 低 7
    expect(stepToDegree(7, 'chezi')).toEqual({ degree: 7, octave: 0 }); // 仕
    expect(stepToDegree(5, 'chezi')).toEqual({ degree: 5, octave: 0 }); // 五
  });

  it('六字调与凡字调', () => {
    expect(stepToDegree(4, 'liuzi')).toEqual({ degree: 1, octave: 0 }); // 六
    expect(stepToDegree(3, 'fanzi')).toEqual({ degree: 1, octave: 0 }); // 凡
    expect(stepToDegree(0, 'fanzi')).toEqual({ degree: 5, octave: -1 }); // 上 → 低 5
  });
});

describe('拍内细分（切分）', () => {
  it('一字一拍为四分', () => {
    expect(subdivideBeat(1, [false], 4)).toEqual([4]);
  });
  it('两字均分', () => {
    expect(subdivideBeat(2, [false, false], 4)).toEqual([2, 2]);
  });
  it('三字：无腰前八后十六，腰在中字为切分', () => {
    expect(subdivideBeat(3, [false, false, false], 4)).toEqual([2, 1, 1]);
    expect(subdivideBeat(3, [false, true, false], 4)).toEqual([1, 2, 1]);
    expect(subdivideBeat(3, [false, false, true], 4)).toEqual([1, 1, 2]);
  });
  it('赠板一拍时值翻倍', () => {
    expect(subdivideBeat(1, [false], 8)).toEqual([8]);
    expect(subdivideBeat(3, [false, true, false], 8)).toEqual([2, 4, 2]);
  });
});

describe('解析', () => {
  it('识别曲牌/调门/板式与板眼记号', () => {
    const r = parseGongcheText(`曲牌：试
调门：尺字调
板式：一板一眼
尺、 工。 凡∠ 休。`);
    expect(r.title).toBe('试');
    expect(r.diaomen).toBe('chezi');
    expect(r.banshi).toBe('yiban-yiyan');
    const notes = r.items.filter((i) => i.kind !== 'bar');
    expect(notes).toHaveLength(4);
    expect(notes[0]).toMatchObject({ mark: 'ban' });
    expect(notes[1]).toMatchObject({ mark: 'yan' });
    expect(notes[2]).toMatchObject({ mark: 'yaoYan' });
    expect(notes[3]).toMatchObject({ kind: 'rest', mark: 'yan' });
  });

  it('延长记号累加到前一音', () => {
    const r = parseGongcheText('上、 - - 尺。');
    const notes = r.items.filter((i) => i.kind !== 'bar');
    expect(notes[0]).toMatchObject({ extend: 2 });
  });
});

describe('排拍', () => {
  it('一板三眼：板眼分拍、按 4/4 分小节', () => {
    const r = parseGongcheText('上、 尺。 工。 凡。 六、 五。 乙。 仕。');
    const rhythm = buildRhythm(r.items, 'yiban-sanyan', 'xiaogong');
    expect(rhythm.beatsPerMeasure).toBe(4);
    expect(rhythm.measures).toHaveLength(2);
    expect(rhythm.measures[0].beats).toHaveLength(4);
    expect(rhythm.measures[0].beats[0].notes[0]).toMatchObject({
      degree: 1,
      dur16: 4,
    });
  });

  it('赠板：8/4，每拍时值翻倍', () => {
    const r = parseGongcheText('上、 尺。 工。 凡。');
    const rhythm = buildRhythm(r.items, 'zengban', 'xiaogong');
    expect(rhythm.beatsPerMeasure).toBe(8);
    expect(rhythm.measures).toHaveLength(1);
    expect(rhythm.measures[0].beats[0].notes[0].dur16).toBe(8);
    const score = toJianpuScore(rhythm, 'xiaogong');
    // 赠板中一音一拍 = 二分音符（一条增时线）
    expect(score.measures[0][0].notes[0]).toMatchObject({
      text: '1',
      dashes: 1,
    });
  });

  it('板眼缺漏：积满四字自动补拍并提示', () => {
    const r = parseGongcheText('上、 尺 工 凡 六 五 乙 仕 五');
    const rhythm = buildRhythm(r.items, 'yiban-sanyan', 'xiaogong');
    // 上 + 尺工凡 → 第一拍满；六五乙仕 → 补一拍；五 → 末拍
    expect(rhythm.measures[0].beats).toHaveLength(3);
    expect(rhythm.warnings.some((w) => w.includes('板眼缺漏'))).toBe(true);
    expect(rhythm.warnings.some((w) => w.includes('板眼不全'))).toBe(true);
  });

  it('通篇无板眼也给出提示', () => {
    const r = parseGongcheText('上 尺 工 凡');
    const rhythm = buildRhythm(r.items, 'yiban-sanyan', 'xiaogong');
    expect(rhythm.warnings.some((w) => w.includes('通篇无板眼'))).toBe(true);
  });

  it('散板：| 分句，板眼记号忽略并提示', () => {
    const r = parseGongcheText('仕 五 六 | 五 工 尺');
    const rhythm = buildRhythm(r.items, 'sanban', 'xiaogong');
    expect(rhythm.isSanban).toBe(true);
    expect(rhythm.measures).toHaveLength(2);
    expect(rhythm.measures[0].beats).toHaveLength(3);
  });

  it('流水板：有板无眼，1/4', () => {
    const r = parseGongcheText('上、 尺、 工、 凡、');
    const rhythm = buildRhythm(r.items, 'liushui', 'xiaogong');
    expect(rhythm.beatsPerMeasure).toBe(1);
    expect(rhythm.measures).toHaveLength(4);
  });
});

describe('简谱时值记号', () => {
  it('常板（一拍=4 个十六分）', () => {
    expect(durToSpec(4, 4)).toEqual({ underline: 0, dashes: 0, dot: false });
    expect(durToSpec(2, 4)).toEqual({ underline: 1, dashes: 0, dot: false });
    expect(durToSpec(1, 4)).toEqual({ underline: 2, dashes: 0, dot: false });
    expect(durToSpec(8, 4)).toEqual({ underline: 0, dashes: 1, dot: false });
    expect(durToSpec(16, 4)).toEqual({ underline: 0, dashes: 3, dot: false });
    expect(durToSpec(6, 4)).toEqual({ underline: 0, dashes: 0, dot: true });
  });
  it('赠板：一「眼」= 两个四分，唱成二分音符', () => {
    // 排拍后赠板一眼占 8 个十六分，按四分音符归一即二分音符
    expect(durToSpec(8, 4)).toEqual({ underline: 0, dashes: 1, dot: false });
    expect(durToSpec(4, 4)).toEqual({ underline: 0, dashes: 0, dot: false });
    expect(durToSpec(2, 4)).toEqual({ underline: 1, dashes: 0, dot: false });
  });
});

describe('完整样曲', () => {
  it('小工调样曲转出带八度点的唱名', () => {
    const r = parseGongcheText('合、 四。 一。 上。 仕、');
    const rhythm = buildRhythm(r.items, 'yiban-sanyan', 'xiaogong');
    const score = toJianpuScore(rhythm, 'xiaogong');
    const texts = score.measures.flatMap((m) => m.flatMap((b) => b.notes));
    expect(texts.map((t) => t.text)).toEqual(['5', '6', '7', '1', '1']);
    expect(texts[0].octaveDown).toBe(1);
    expect(texts[4].octaveUp).toBe(1);
  });
});
