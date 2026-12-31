import React, { lazy, Suspense, useEffect, useState } from 'react';
import { Check, Columns2, Copy, X } from 'lucide-react';
import { api } from '../services/api';

const MarkdownRenderer = lazy(() => import('./MarkdownRenderer'));

export default function CompareModal({ open, onClose, prompt, language = 'en' }) {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [copiedSide, setCopiedSide] = useState(null);

  useEffect(() => {
    if (!open || !prompt) return undefined;
    let cancelled = false;
    setLoading(true);
    setError('');
    setResult(null);
    api.compareChat({
      prompt,
      language,
      left_label: 'Concise (General)',
      left_persona: 'general',
      left_tone: 'concise',
      right_label: 'Detailed (Developer)',
      right_persona: 'developer',
      right_tone: 'detailed',
    })
      .then((res) => {
        if (!cancelled) setResult(res);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, prompt, language]);

  if (!open) return null;

  const copySide = async (side, text) => {
    await navigator.clipboard.writeText(text);
    setCopiedSide(side);
    window.setTimeout(() => setCopiedSide(null), 1500);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-2.5 sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Compare Answers"
        className="flex max-h-[92dvh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Columns2 size={18} />
            <h2 className="text-base font-semibold">Compare Answers (Split View)</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close comparison"
            className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          <p className="mb-4 rounded-xl bg-[var(--bg-main)] px-3.5 py-2.5 text-xs text-[var(--text-secondary)]">
            <span className="font-semibold text-[var(--text-primary)]">Prompt:</span> {prompt}
          </p>
          {error && (
            <div className="rounded-xl bg-red-500/15 px-3 py-2 text-xs text-[var(--text-error)]">
              {error}
            </div>
          )}
          {loading && (
            <div className="py-12 text-center text-xs text-[var(--text-muted)]">
              Generating side-by-side comparison…
            </div>
          )}
          {result && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {[
                { key: 'left', label: result.left_label, text: result.left_text },
                { key: 'right', label: result.right_label, text: result.right_text },
              ].map((col) => (
                <div
                  key={col.key}
                  className="flex flex-col rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-main)] p-4"
                >
                  <div className="mb-3 flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
                    <span className="text-xs font-semibold">{col.label}</span>
                    <button
                      type="button"
                      onClick={() => copySide(col.key, col.text)}
                      className="flex items-center gap-1 rounded-lg bg-[var(--bg-hover)] px-2 py-1 text-[11px]"
                    >
                      {copiedSide === col.key ? <Check size={12} /> : <Copy size={12} />}
                      {copiedSide === col.key ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                  <Suspense fallback={<div className="whitespace-pre-wrap">{col.text}</div>}>
                    <MarkdownRenderer content={col.text} />
                  </Suspense>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
