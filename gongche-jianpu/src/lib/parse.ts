/**
 * 文字转录的工尺谱 → 事件流。
 *
 * 输入格式（全角半角均可，空格/换行分词）：
 *   曲牌：某某           —— 可选标题
 *   调门：小工调         —— 可选，缺省用界面选择
 *   板式：一板三眼       —— 可选，缺省用界面选择
 *   上、 尺。 工 凡∠ 六 - 仕、 | 休。 …
 *
 * 记号约定：
 *   、  板（强拍）        。  眼（弱拍）
 *   ∠ 或 ~  腰眼（后半拍起）   △  腰板
 *   -   延长一拍           0 或 休  休止符
 *   |   小节线（散板用；有板眼的曲子里忽略并提示）
 *   '   高八度后缀         ,   低八度后缀
 *   高八度也可直接写亻旁字：仕 仜 伬 仮 伍 亿 仛
 *   # 或 // 开头为注释行
 */

import { charToStep } from './gongche';
import type { BanShi, GongEvent, Mark } from './model';
import type { DiaomenKey } from './gongche';

export type ParsedItem = GongEvent | { kind: 'bar'; pos: number };

export interface ParseResult {
  items: ParsedItem[];
  title?: string;
  diaomen?: DiaomenKey;
  banshi?: BanShi;
  warnings: string[];
}

const MARK_CHARS: Record<string, Mark> = {
  '、': 'ban',
  '。': 'yan',
  '∠': 'yaoYan',
  '~': 'yaoYan',
  '△': 'yaoBan',
};

const DIAOMEN_NAMES: Record<string, DiaomenKey> = {
  小工调: 'xiaogong',
  尺字调: 'chezi',
  六字调: 'liuzi',
  凡字调: 'fanzi',
  五字调: 'wuzi',
  正宫调: 'wuzi',
  正工调: 'wuzi',
  乙字调: 'yizi',
  一字调: 'yizi2',
};

function parseBanshi(text: string): BanShi | undefined {
  if (text.includes('赠板')) return 'zengban';
  if (text.includes('散')) return 'sanban';
  if (text.includes('流水') || text.includes('有板无眼')) return 'liushui';
  if (text.includes('一板三眼') || text.includes('三眼')) return 'yiban-sanyan';
  if (text.includes('一板一眼') || text.includes('一眼')) return 'yiban-yiyan';
  return undefined;
}

export function parseGongcheText(input: string): ParseResult {
  const warnings: string[] = [];
  const items: ParsedItem[] = [];
  const result: ParseResult = { items, warnings };
  let pos = 0;

  const lines = input.split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#') || line.startsWith('//')) continue;

    const header = line.match(/^(曲牌|调门|板式)\s*[:：]\s*(.+)$/);
    if (header) {
      const [, key, value] = header;
      if (key === '曲牌') result.title = value.trim();
      else if (key === '调门') {
        const dk = DIAOMEN_NAMES[value.trim()];
        if (dk) result.diaomen = dk;
        else warnings.push(`未识别的调门「${value.trim()}」，请检查或用界面选择`);
      } else if (key === '板式') {
        const bs = parseBanshi(value);
        if (bs) result.banshi = bs;
        else warnings.push(`未识别的板式「${value.trim()}」，请检查或用界面选择`);
      }
      continue;
    }

    for (const token of line.split(/\s+/)) {
      if (!token) continue;
      pos++;
      if (token === '|') {
        items.push({ kind: 'bar', pos });
        continue;
      }
      if (token === '-' || token === '—' || token === '－') {
        // 延长前一音一拍
        for (let i = items.length - 1; i >= 0; i--) {
          const it = items[i];
          if (it.kind === 'note' || it.kind === 'rest') {
            it.extend++;
            break;
          }
        }
        continue;
      }

      // 逐字解析：工尺字 + 八度后缀 + 板眼记号
      let i = 0;
      const ch = token[i];
      let kind: 'note' | 'rest' = 'note';
      let step: number | null = null;
      if (ch === '休' || ch === '0') {
        kind = 'rest';
        step = 0;
        i++;
      } else {
        // 字可能带八度后缀，先尽量多取（字 + ' / ,）
        let j = i + 1;
        while (
          j < token.length &&
          ["'", '′', '’', ',', '，'].includes(token[j])
        ) {
          j++;
        }
        step = charToStep(token.slice(i, j));
        i = j;
      }
      if (step === null) {
        warnings.push(`第 ${pos} 个词「${token}」：不识别的工尺字「${ch}」，已跳过`);
        continue;
      }

      let mark: Mark = null;
      while (i < token.length && token[i] in MARK_CHARS) {
        const m = MARK_CHARS[token[i]];
        // 板/眼优先于腰；同词多记号取最强（板 > 眼 > 腰）
        if (m === 'ban' || mark === null || (m === 'yan' && mark !== 'ban')) {
          if (mark === null || m === 'ban' || (m === 'yan' && (mark === 'yaoBan' || mark === 'yaoYan'))) {
            mark = m;
          }
        }
        i++;
      }
      if (i < token.length) {
        warnings.push(`第 ${pos} 个词「${token}」：忽略无法识别的部分「${token.slice(i)}」`);
      }
      items.push({ kind, char: kind === 'rest' ? '休' : token, step, mark, extend: 0, pos });
    }
  }

  if (items.length === 0) warnings.push('没有解析到任何工尺字');
  return result;
}
