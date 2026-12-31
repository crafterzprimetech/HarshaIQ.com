import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import { Check, Code2, Copy, Eye } from 'lucide-react';
import ChartBlock from './ChartBlock';
import MermaidDiagram from './MermaidDiagram';

const TOKEN_REGEX =
  /(\/\/[^\n]*|#[^\n]*|\/\*[\s\S]*?\*\/|"""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b(?:async|await|break|case|catch|class|const|continue|def|default|delete|elif|else|enum|export|extends|false|finally|for|from|function|if|import|in|interface|let|new|None|null|pass|return|select|struct|switch|throw|true|True|False|try|type|typeof|undefined|var|while|with|yield|SELECT|FROM|WHERE|INSERT|UPDATE|DELETE|JOIN|GROUP|ORDER|BY|CREATE|TABLE)\b|\b\d+(?:\.\d+)?\b|\b[A-Z][A-Za-z0-9_]*\b)/g;

const KEYWORDS = new Set([
  'async', 'await', 'break', 'case', 'catch', 'class', 'const', 'continue', 'def',
  'default', 'delete', 'elif', 'else', 'enum', 'export', 'extends', 'false', 'finally',
  'for', 'from', 'function', 'if', 'import', 'in', 'interface', 'let', 'new', 'None',
  'null', 'pass', 'return', 'select', 'struct', 'switch', 'throw', 'true', 'True',
  'False', 'try', 'type', 'typeof', 'undefined', 'var', 'while', 'with', 'yield',
  'SELECT', 'FROM', 'WHERE', 'INSERT', 'UPDATE', 'DELETE', 'JOIN', 'GROUP', 'ORDER',
  'BY', 'CREATE', 'TABLE',
]);

function detectLanguage(code) {
  if (/^\s*(import|from)\s+\w+.*:\s*$|def\s+\w+\(.*\):/m.test(code)) return 'python';
  if (/^\s*(const|let|export|import)\s+|=>/.test(code)) return 'javascript';
  if (/^\s*\{[\s\S]*"[\w-]+"\s*:/.test(code)) return 'json';
  if (/^\s*<(!DOCTYPE|html|div|section|script)/i.test(code)) return 'html';
  if (/^\s*(SELECT|INSERT|UPDATE|CREATE TABLE)\b/i.test(code)) return 'sql';
  return 'code';
}

function highlightCode(code) {
  const parts = [];
  let lastIndex = 0;
  TOKEN_REGEX.lastIndex = 0;
  let match;
  let key = 0;

  while ((match = TOKEN_REGEX.exec(code)) !== null) {
    if (match.index > lastIndex) {
      parts.push(code.slice(lastIndex, match.index));
    }
    const token = match[0];
    let cls = '';
    if (token.startsWith('//') || token.startsWith('#') || token.startsWith('/*')) {
      cls = 'tok-comment';
    } else if (
      token.startsWith('"')
      || token.startsWith("'")
      || token.startsWith('`')
    ) {
      cls = 'tok-string';
    } else if (KEYWORDS.has(token)) {
      cls = 'tok-keyword';
    } else if (/^\d/.test(token)) {
      cls = 'tok-number';
    } else if (/^[A-Z]/.test(token)) {
      cls = 'tok-type';
    }
    parts.push(
      cls ? <span key={key++} className={cls}>{token}</span> : token
    );
    lastIndex = TOKEN_REGEX.lastIndex;
  }

  if (lastIndex < code.length) {
    parts.push(code.slice(lastIndex));
  }
  return parts;
}

function CodeBlock({ className, children }) {
  const [copied, setCopied] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const raw = String(children).replace(/\n$/, '');
  const match = /language-([a-zA-Z0-9_+-]+)/.exec(className || '');
  const language = match ? match[1] : detectLanguage(raw);
  const canPreviewHtml =
    /^(html|htm|svg)$/i.test(language)
    || (language === 'code' && /^\s*<(!DOCTYPE|html|div|section|svg|main|style)/i.test(raw));

  const previewDoc = /^\s*<(!DOCTYPE|html)/i.test(raw)
    ? raw
    : `<!doctype html><html><head><meta charset="utf-8"><style>body{font-family:system-ui,sans-serif;margin:16px;color:#111;background:#fff;}</style></head><body>${raw}</body></html>`;

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(raw);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Ignore clipboard failure silently.
    }
  };

  return (
    <div className="my-2.5 overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-code)]">
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-3 py-1.5 text-[11px] text-[var(--text-secondary)]">
        <span className="font-mono uppercase tracking-wide">{language}</span>
        <div className="flex items-center gap-2">
          {canPreviewHtml && (
            <button
              type="button"
              onClick={() => setPreviewOpen((v) => !v)}
              className="flex items-center gap-1 rounded px-2 py-0.5 transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              aria-label={previewOpen ? 'View code' : 'Preview HTML'}
            >
              {previewOpen ? <Code2 size={12} /> : <Eye size={12} />}
              <span>{previewOpen ? 'Code' : 'Preview'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleCopyCode}
            className="flex items-center gap-1 rounded px-2 py-0.5 transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            aria-label="Copy code block"
          >
            {copied ? <Check size={12} /> : <Copy size={12} />}
            <span>{copied ? 'Copied' : 'Copy code'}</span>
          </button>
        </div>
      </div>
      {previewOpen ? (
        <iframe
          title="HTML UI Live Preview"
          sandbox="allow-scripts"
          srcDoc={previewDoc}
          className="h-72 w-full border-0 bg-white"
        />
      ) : (
        <pre className="overflow-x-auto p-3">
          <code>{highlightCode(raw)}</code>
        </pre>
      )}
    </div>
  );
}

export default function MarkdownRenderer({ content }) {
  return (
    <div className="prose-chat min-w-0 max-w-full">
      <ReactMarkdown
        components={{
          table({ children, ...props }) {
            return (
              <div className="my-3 w-full overflow-x-auto">
                <table {...props}>{children}</table>
              </div>
            );
          },
          code({ className, children, ...props }) {
            const text = String(children);
            const isBlock = Boolean(className) || text.includes('\n');
            if (!isBlock) {
              return <code className={className} {...props}>{children}</code>;
            }
            if (/language-mermaid\b/i.test(className || '')) {
              return <MermaidDiagram code={text.replace(/\n$/, '')} />;
            }
            if (/language-chart\b/i.test(className || '')) {
              return <ChartBlock code={text.replace(/\n$/, '')} />;
            }
            return <CodeBlock className={className}>{children}</CodeBlock>;
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
