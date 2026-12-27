import type { ReactNode } from 'react';

const TOKEN_REGEX = /(`[^`]+`|\*[^*\n]+\*|_[^_\n]+_|~[^~\n]+~|@[a-zA-Z0-9_]{2,32}|https?:\/\/[^\s]+)/g;

export function RichMessageText({ text, isOwn }: { text: string; isOwn: boolean }) {
  const parts: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  TOKEN_REGEX.lastIndex = 0;
  while ((match = TOKEN_REGEX.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code
          key={keyIdx++}
          className={`px-1 py-0.5 rounded font-mono text-[12px] ${
            isOwn ? 'bg-white/15 text-teal-50' : 'bg-slate-100 dark:bg-slate-800 text-teal-800 dark:text-teal-300'
          }`}
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      parts.push(<strong key={keyIdx++} className="font-semibold">{token.slice(1, -1)}</strong>);
    } else if (token.startsWith('_') && token.endsWith('_')) {
      parts.push(<em key={keyIdx++} className="italic">{token.slice(1, -1)}</em>);
    } else if (token.startsWith('~') && token.endsWith('~')) {
      parts.push(<del key={keyIdx++} className="line-through opacity-80">{token.slice(1, -1)}</del>);
    } else if (token.startsWith('@')) {
      parts.push(
        <span
          key={keyIdx++}
          className={`font-semibold rounded px-0.5 ${
            isOwn ? 'text-amber-200' : 'text-teal-700 dark:text-teal-400 bg-teal-50 dark:bg-teal-950/50'
          }`}
        >
          {token}
        </span>
      );
    } else if (token.startsWith('http://') || token.startsWith('https://')) {
      parts.push(
        <a
          key={keyIdx++}
          href={token}
          target="_blank"
          rel="noopener noreferrer"
          className={`underline break-all ${isOwn ? 'text-teal-100' : 'text-teal-700 dark:text-teal-400'}`}
        >
          {token}
        </a>
      );
    } else {
      parts.push(token);
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }

  return <>{parts}</>;
}
