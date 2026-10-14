/**
 * High-performance, zero-dependency Markdown & rich entity renderer for ViVi Copilot.
 * Formats:
 * - Markdown tables (| Tiêu chí | Xe A | Xe B |) with alignment and luxury styling
 * - Callout blocks (> or 💡/📌/⚠️/🚗)
 * - Section headings (###, ##, #)
 * - Numbered sections with nested bullet sub-items (preserves original item numbers 1, 2, 3...)
 * - Bullet lists (- or * or •)
 * - Bolding (**text**), inline code (`code`)
 * - Prices and spec badges (triệu, tỷ, km, chỗ, kW, kWh, mm, v.v.)
 */
import React, { type ReactNode } from 'react';

function isTableRow(line: string): boolean {
  const trimmed = line.trim();
  return trimmed.includes('|') && trimmed.length > 2;
}

function parseTableRow(line: string): string[] {
  let trimmed = line.trim();
  if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
  if (trimmed.endsWith('|')) trimmed = trimmed.slice(0, -1);
  return trimmed.split('|').map((c) => c.trim());
}

function isTableSeparator(line: string): boolean {
  if (!line.includes('|') || !line.includes('-')) return false;
  const cells = parseTableRow(line);
  if (cells.length === 0) return false;
  return cells.every((c) => /^:?-+:?$/.test(c));
}

function parseAlignments(line: string): ('left' | 'center' | 'right')[] {
  const cells = parseTableRow(line);
  return cells.map((c) => {
    const leftColon = c.startsWith(':');
    const rightColon = c.endsWith(':');
    if (leftColon && rightColon) return 'center';
    if (rightColon) return 'right';
    return 'left';
  });
}

export function formatInlineText(text: string): ReactNode[] {
  if (!text) return [];
  // Split by code backticks: `code`
  const codeParts = text.split(/(`[^`]+?`)/g);
  return codeParts.map((part, cIdx) => {
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code key={`code-${cIdx}`} className="vf-msg__code">
          {part.slice(1, -1)}
        </code>
      );
    }
    // Split by bold: **bold**
    const boldParts = part.split(/(\*\*[^*]+?\*\*)/g);
    return boldParts.map((bPart, pIdx) => {
      if (bPart.startsWith('**') && bPart.endsWith('**')) {
        const boldContent = bPart.slice(2, -2);
        return (
          <strong key={`b-${cIdx}-${pIdx}`} className="vf-msg__bold">
            {boldContent}
          </strong>
        );
      }
      return <React.Fragment key={`t-${cIdx}-${pIdx}`}>{bPart}</React.Fragment>;
    });
  });
}

interface NumberedItem {
  num: string;
  text: string;
  subItems: string[];
}

type ListState =
  | { type: 'ul'; items: string[] }
  | { type: 'ol'; items: NumberedItem[] };

export function renderRichMarkdown(content: string): ReactNode {
  if (!content) return null;
  const lines = content.split('\n');
  const elements: ReactNode[] = [];
  let currentList: ListState | null = null;

  const flushList = (key: string) => {
    if (!currentList) return;
    if (currentList.type === 'ul') {
      elements.push(
        <ul key={key} className="vf-msg__list">
          {currentList.items.map((item, idx) => (
            <li key={idx} className="vf-msg__list-item">
              <span className="vf-msg__bullet" aria-hidden="true">✦</span>
              <span className="vf-msg__item-text">{formatInlineText(item)}</span>
            </li>
          ))}
        </ul>
      );
    } else {
      elements.push(
        <ol key={key} className="vf-msg__numbered-list">
          {currentList.items.map((item, idx) => (
            <li key={idx} className="vf-msg__num-item">
              <div className="vf-msg__num-header">
                <span className="vf-msg__num-badge">{item.num}</span>
                <span className="vf-msg__item-text">{formatInlineText(item.text)}</span>
              </div>
              {item.subItems.length > 0 && (
                <ul className="vf-msg__sublist">
                  {item.subItems.map((sub, sIdx) => (
                    <li key={sIdx} className="vf-msg__sublist-item">
                      <span className="vf-msg__bullet" aria-hidden="true">✦</span>
                      <span className="vf-msg__item-text">{formatInlineText(sub)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ol>
      );
    }
    currentList = null;
  };

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (!trimmed) {
      flushList(`flush-${i}`);
      continue;
    }

    // 1. Markdown Table detection (Header row + Separator row)
    if (i + 1 < lines.length && isTableRow(trimmed) && isTableSeparator(lines[i + 1])) {
      flushList(`flush-tbl-${i}`);
      const headers = parseTableRow(trimmed);
      const alignments = parseAlignments(lines[i + 1]);
      const rows: string[][] = [];
      i += 2; // skip header and separator row

      while (i < lines.length) {
        const rowLine = lines[i].trim();
        if (!rowLine || !isTableRow(rowLine) || isTableSeparator(rowLine)) {
          i--; // backtrack one line so next iteration parses it
          break;
        }
        const cells = parseTableRow(rowLine);
        const normalized = headers.map((_, hIdx) => cells[hIdx] ?? '');
        rows.push(normalized);
        i++;
      }

      elements.push(
        <div key={`tbl-${i}`} className="vf-msg__table-wrap">
          <table className="vf-msg__table">
            <thead>
              <tr>
                {headers.map((h, hIdx) => (
                  <th key={hIdx} style={{ textAlign: alignments[hIdx] || 'left' }}>
                    {formatInlineText(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, rIdx) => (
                <tr key={rIdx} className={rIdx % 2 === 1 ? 'vf-msg__tr--alt' : undefined}>
                  {row.map((cell, cIdx) => (
                    <td key={cIdx} style={{ textAlign: alignments[cIdx] || 'left' }}>
                      {formatInlineText(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // 2. Callout box / Senior Advisor Note (> quote or 💡/📌/⚠️/🚗 prefix)
    const calloutMatch = trimmed.match(/^(?:>\s+|([💡📌⚠️🚗])\s+)(.*)$/);
    if (calloutMatch) {
      flushList(`flush-callout-${i}`);
      const icon = calloutMatch[1] || '💡';
      const text = calloutMatch[2];
      elements.push(
        <div key={`callout-${i}`} className="vf-msg__callout">
          <span className="vf-msg__callout-icon" aria-hidden="true">{icon}</span>
          <div className="vf-msg__callout-body">{formatInlineText(text)}</div>
        </div>
      );
      continue;
    }

    // 3. Section Headers (### or ## or #)
    if (trimmed.startsWith('### ') || trimmed.startsWith('## ') || trimmed.startsWith('# ')) {
      flushList(`flush-h-${i}`);
      const headingText = trimmed.replace(/^#+\s*/, '');
      elements.push(
        <div key={`h-${i}`} className="vf-msg__heading">
          <span className="vf-msg__heading-icon">✦</span>
          <span>{formatInlineText(headingText)}</span>
        </div>
      );
      continue;
    }

    // 4. Numbered items
    const numMatch = trimmed.match(/^(\d+)[.)]\s+(.*)$/);
    if (numMatch) {
      if (currentList && currentList.type !== 'ol') {
        flushList(`flush-pre-ol-${i}`);
      }
      if (!currentList || currentList.type !== 'ol') {
        currentList = { type: 'ol', items: [] };
      }
      currentList.items.push({ num: numMatch[1], text: numMatch[2], subItems: [] });
      continue;
    }

    // 5. Bullet items
    const bulletMatch = trimmed.match(/^[-*•]\s+(.*)$/);
    if (bulletMatch) {
      // If we are currently inside an active numbered item, nest as sub-bullet
      if (currentList && currentList.type === 'ol' && currentList.items.length > 0) {
        currentList.items[currentList.items.length - 1].subItems.push(bulletMatch[1]);
        continue;
      }
      if (currentList && currentList.type !== 'ul') {
        flushList(`flush-pre-ul-${i}`);
      }
      if (!currentList || currentList.type !== 'ul') {
        currentList = { type: 'ul', items: [] };
      }
      currentList.items.push(bulletMatch[1]);
      continue;
    }

    // 6. Regular paragraph
    flushList(`flush-p-${i}`);
    elements.push(
      <p key={`p-${i}`} className="vf-msg__p">
        {formatInlineText(trimmed)}
      </p>
    );
  }

  flushList('flush-final');
  return <div className="vf-msg__content">{elements}</div>;
}
