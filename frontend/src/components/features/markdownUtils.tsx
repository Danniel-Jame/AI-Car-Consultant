/**
 * High-performance, zero-dependency Markdown & rich entity renderer for ViVi Copilot.
 * Formats bolding, headings, bullet lists, numbered lists, prices and spec tags.
 */
import React, { type ReactNode } from 'react';

export function formatInlineText(text: string): ReactNode[] {
  const boldParts = text.split(/(\*\*[^*]+?\*\*)/g);
  return boldParts.map((part, pIdx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      const boldContent = part.slice(2, -2);
      return (
        <strong key={`b-${pIdx}`} className="vf-msg__bold">
          {formatSubInline(boldContent)}
        </strong>
      );
    }
    return <React.Fragment key={`t-${pIdx}`}>{formatSubInline(part)}</React.Fragment>;
  });
}

function formatSubInline(text: string): ReactNode[] {
  const tokens: ReactNode[] = [];
  const combinedRegex = /(\b\d+(?:[.,]\d+)?\s*(?:triệu|tỷ|nghìn)\s*(?:đồng|đ|VNĐ)?\b|\b\d{1,3}(?:\.\d{3})+\s*(?:VNĐ|đ|đồng)\b|\b\d+\s*(?:km|chỗ|kW|kWh|hp|mã lực)\b)/gi;
  let lastIdx = 0;
  let match: RegExpExecArray | null;

  while ((match = combinedRegex.exec(text)) !== null) {
    if (match.index > lastIdx) {
      tokens.push(text.substring(lastIdx, match.index));
    }
    const val = match[0];
    if (val.match(/triệu|tỷ|nghìn|VNĐ|đ|đồng/i)) {
      tokens.push(
        <span key={`p-${match.index}`} className="vf-msg__price-badge">
          {val}
        </span>
      );
    } else {
      tokens.push(
        <span key={`s-${match.index}`} className="vf-msg__spec-badge">
          {val}
        </span>
      );
    }
    lastIdx = match.index + val.length;
  }
  if (lastIdx < text.length) {
    tokens.push(text.substring(lastIdx));
  }
  return tokens;
}

export function renderRichMarkdown(content: string): ReactNode {
  if (!content) return null;
  const lines = content.split('\n');
  const elements: ReactNode[] = [];
  let currentList: { type: 'ul' | 'ol'; items: string[] } | null = null;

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
              <span className="vf-msg__num-badge">{idx + 1}</span>
              <span className="vf-msg__item-text">{formatInlineText(item)}</span>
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

    // Section Headers (### or ## or #)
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

    // Bullet items
    const bulletMatch = trimmed.match(/^[-*•]\s+(.*)$/);
    if (bulletMatch) {
      if (currentList && currentList.type !== 'ul') {
        flushList(`flush-pre-ul-${i}`);
      }
      if (!currentList) {
        currentList = { type: 'ul', items: [] };
      }
      currentList.items.push(bulletMatch[1]);
      continue;
    }

    // Numbered items
    const numMatch = trimmed.match(/^(\d+)[.)]\s+(.*)$/);
    if (numMatch) {
      if (currentList && currentList.type !== 'ol') {
        flushList(`flush-pre-ol-${i}`);
      }
      if (!currentList) {
        currentList = { type: 'ol', items: [] };
      }
      currentList.items.push(numMatch[2]);
      continue;
    }

    // Regular paragraph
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
