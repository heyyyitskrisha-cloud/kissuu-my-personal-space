import React from 'react';

function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  const tokens: React.ReactNode[] = [];
  const pattern = /(\*\*[^*]+\*\*|__[^_]+__|\*[^*]+\*|`[^`]+`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let i = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(text.slice(lastIndex, match.index));
    }
    const raw = match[0];
    if (raw.startsWith('**') && raw.endsWith('**')) {
      tokens.push(
        <strong key={`${keyPrefix}-b-${i}`} className="font-semibold text-[var(--text-primary)]">
          {raw.slice(2, -2)}
        </strong>
      );
    } else if (raw.startsWith('__') && raw.endsWith('__')) {
      tokens.push(
        <u key={`${keyPrefix}-u-${i}`} className="underline underline-offset-2 decoration-[var(--accent)]/60">
          {raw.slice(2, -2)}
        </u>
      );
    } else if (raw.startsWith('*') && raw.endsWith('*')) {
      tokens.push(
        <em key={`${keyPrefix}-i-${i}`} className="italic">
          {raw.slice(1, -1)}
        </em>
      );
    } else if (raw.startsWith('`') && raw.endsWith('`')) {
      tokens.push(
        <code key={`${keyPrefix}-c-${i}`} className="font-mono-data text-[0.88em] px-1.5 py-0.5 rounded bg-[var(--bg-subtle)] text-[var(--text-primary)]">
          {raw.slice(1, -1)}
        </code>
      );
    }
    lastIndex = match.index + raw.length;
    i++;
  }
  if (lastIndex < text.length) {
    tokens.push(text.slice(lastIndex));
  }
  return tokens;
}

export function RichText({ content, className = '' }: { content: string; className?: string }) {
  const lines = content.split('\n');
  const blocks: React.ReactNode[] = [];
  let listItems: string[] = [];
  let listType: 'ul' | 'ol' | null = null;

  const flushList = (idx: number) => {
    if (!listType || listItems.length === 0) return;
    if (listType === 'ul') {
      blocks.push(
        <ul key={`ul-${idx}`} className="list-disc pl-5 space-y-1 my-2 text-[var(--text-secondary)]">
          {listItems.map((item, i) => (
            <li key={i}>{renderInline(item, `ul-${idx}-${i}`)}</li>
          ))}
        </ul>
      );
    } else {
      blocks.push(
        <ol key={`ol-${idx}`} className="list-decimal pl-5 space-y-1 my-2 text-[var(--text-secondary)]">
          {listItems.map((item, i) => (
            <li key={i}>{renderInline(item, `ol-${idx}-${i}`)}</li>
          ))}
        </ol>
      );
    }
    listItems = [];
    listType = null;
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trimEnd();
    if (/^[-*]\s+/.test(line.trim())) {
      if (listType !== 'ul') flushList(idx);
      listType = 'ul';
      listItems.push(line.trim().replace(/^[-*]\s+/, ''));
      return;
    }
    if (/^\d+\.\s+/.test(line.trim())) {
      if (listType !== 'ol') flushList(idx);
      listType = 'ol';
      listItems.push(line.trim().replace(/^\d+\.\s+/, ''));
      return;
    }
    flushList(idx);

    if (!line.trim()) {
      blocks.push(<div key={`sp-${idx}`} className="h-2" />);
    } else if (line.startsWith('### ')) {
      blocks.push(
        <h4 key={idx} className="font-display text-lg font-semibold text-[var(--text-primary)] mt-3 mb-1">
          {renderInline(line.slice(4), `h3-${idx}`)}
        </h4>
      );
    } else if (line.startsWith('## ')) {
      blocks.push(
        <h3 key={idx} className="font-display text-xl font-semibold text-[var(--text-primary)] mt-3 mb-1">
          {renderInline(line.slice(3), `h2-${idx}`)}
        </h3>
      );
    } else if (line.startsWith('> ')) {
      blocks.push(
        <blockquote
          key={idx}
          className="font-display italic text-lg text-[var(--text-secondary)] px-4 py-2 my-2 rounded-lg bg-[var(--bg-subtle)]"
        >
          {renderInline(line.slice(2), `q-${idx}`)}
        </blockquote>
      );
    } else {
      blocks.push(
        <p key={idx} className="leading-relaxed text-[var(--text-secondary)]">
          {renderInline(line, `p-${idx}`)}
        </p>
      );
    }
  });
  flushList(lines.length);

  return <div className={`space-y-1 text-[15px] ${className}`}>{blocks}</div>;
}
