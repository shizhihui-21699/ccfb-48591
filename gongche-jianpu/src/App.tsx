import { useMemo, useState } from 'react';
import { DIAOMEN, type DiaomenKey } from './lib/gongche';
import { parseGongcheText } from './lib/parse';
import { BANSHI_LABELS, buildRhythm } from './lib/rhythm';
import { toJianpuScore } from './lib/jianpu';
import type { BanShi } from './lib/model';
import { SAMPLES } from './samples';
import { ScoreView } from './components/ScoreView';

const BANSHI_ORDER: BanShi[] = [
  'yiban-sanyan',
  'yiban-yiyan',
  'liushui',
  'zengban',
  'sanban',
];

export default function App() {
  const [text, setText] = useState(SAMPLES[0].text);
  const [diaomenUI, setDiaomenUI] = useState<DiaomenKey>('xiaogong');
  const [banshiUI, setBanshiUI] = useState<BanShi>('yiban-sanyan');

  const { score, title, parseWarnings, usedDiaomen, usedBanshi } = useMemo(() => {
    const parsed = parseGongcheText(text);
    const diaomen = parsed.diaomen ?? diaomenUI;
    const banshi = parsed.banshi ?? banshiUI;
    const rhythm = buildRhythm(parsed.items, banshi, diaomen);
    const score = toJianpuScore(rhythm, diaomen);
    return {
      score,
      title: parsed.title,
      parseWarnings: parsed.warnings,
      usedDiaomen: diaomen,
      usedBanshi: banshi,
    };
  }, [text, diaomenUI, banshiUI]);

  return (
    <div className="app">
      <header>
        <h1>工尺谱 → 简谱</h1>
        <p className="subtitle">
          录入抄本上的工尺字与板眼记号，自动按调门翻唱名、按板式排拍
        </p>
      </header>

      <main>
        <section className="panel input-panel">
          <div className="controls">
            <label>
              样曲
              <select
                onChange={(e) => {
                  const s = SAMPLES[Number(e.target.value)];
                  if (s) setText(s.text);
                }}
              >
                {SAMPLES.map((s, i) => (
                  <option key={s.name} value={i}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              调门
              <select
                value={usedDiaomen}
                onChange={(e) => setDiaomenUI(e.target.value as DiaomenKey)}
              >
                {Object.entries(DIAOMEN).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}（{v.tonic} = 1）
                  </option>
                ))}
              </select>
            </label>
            <label>
              板式
              <select
                value={usedBanshi}
                onChange={(e) => setBanshiUI(e.target.value as BanShi)}
              >
                {BANSHI_ORDER.map((b) => (
                  <option key={b} value={b}>
                    {BANSHI_LABELS[b]}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            spellCheck={false}
            rows={14}
            placeholder="上、 尺。 工 凡。 …"
          />
          <details className="help">
            <summary>录入记号说明</summary>
            <ul>
              <li>
                工尺字：<code>合 四 一 上 尺 工 凡 六 五 乙</code>；高八度写亻旁
                <code>仕 仜 伬 仮 伍 亿 仛</code>，或在字后加 <code>'</code>；低八度在字后加 <code>,</code>
              </li>
              <li>
                板眼：<code>、</code> 板（强拍），<code>。</code> 眼（弱拍），
                <code>∠</code> 或 <code>~</code> 腰眼（后半拍起，用于切分），<code>△</code> 腰板
              </li>
              <li>
                其他：<code>-</code> 延长一拍，<code>0</code> 或 <code>休</code> 休止，
                <code>|</code> 散板分句，<code>#</code> 注释行
              </li>
              <li>
                曲首可写 <code>曲牌：…</code> <code>调门：…</code> <code>板式：…</code>
                ，写了就覆盖上方选择
              </li>
              <li>
                板眼缺漏由程序补全：首拍默认板上起；一拍积满四字未见板眼则自动另起一拍；
                补出的音以灰色标出，并在下方列出提示
              </li>
            </ul>
          </details>
        </section>

        <section className="panel output-panel">
          <ScoreView score={score} title={title} />
          {(score.warnings.length > 0 || parseWarnings.length > 0) && (
            <div className="warnings">
              <h3>补全与提示（{parseWarnings.length + score.warnings.length}）</h3>
              <ul>
                {[...parseWarnings, ...score.warnings].map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
