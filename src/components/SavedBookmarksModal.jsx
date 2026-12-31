import React, { useEffect, useState } from 'react';
import { Check, Copy, ExternalLink, Star, Trash2, X } from 'lucide-react';
import { api } from '../services/api';

export default function SavedBookmarksModal({ open, onClose, onJumpToConversation, onUnbookmark }) {
  const [bookmarks, setBookmarks] = useState([]);
  const [loading, setLoading] = useState(false);
  const [copiedKey, setCopiedKey] = useState(null);

  useEffect(() => {
    if (!open) return undefined;
    let cancelled = false;
    setLoading(true);
    api.listBookmarks()
      .then((items) => {
        if (!cancelled) setBookmarks(items);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-2.5 sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Saved Answers"
        className="flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-4">
          <div className="flex items-center gap-2">
            <Star size={18} />
            <h2 className="text-base font-semibold">Saved Answers</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close saved answers"
            className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-5">
          {loading && <p className="text-xs text-[var(--text-muted)]">Loading saved answers…</p>}
          {bookmarks.map((item) => {
            const key = `${item.conversation_id}-${item.message_index}`;
            return (
              <div
                key={key}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-main)] p-3.5 text-xs"
              >
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="truncate font-semibold">{item.conversation_title}</span>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        await navigator.clipboard.writeText(item.text);
                        setCopiedKey(key);
                        window.setTimeout(() => setCopiedKey(null), 1500);
                      }}
                      className="rounded bg-[var(--bg-hover)] p-1.5"
                      title="Copy"
                    >
                      {copiedKey === key ? <Check size={12} /> : <Copy size={12} />}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onJumpToConversation(item.conversation_id);
                        onClose();
                      }}
                      className="flex items-center gap-1 rounded bg-[var(--bg-hover)] px-2 py-1 text-[11px]"
                    >
                      <ExternalLink size={11} /> Open
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await onUnbookmark(item.conversation_id, item.message_index);
                        setBookmarks((prev) =>
                          prev.filter(
                            (b) =>
                              !(
                                b.conversation_id === item.conversation_id
                                && b.message_index === item.message_index
                              )
                          )
                        );
                      }}
                      className="rounded p-1.5 text-[var(--text-muted)] hover:text-red-400"
                      title="Remove bookmark"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
                <p className="line-clamp-4 whitespace-pre-wrap text-[var(--text-secondary)]">
                  {item.text}
                </p>
              </div>
            );
          })}
          {!loading && bookmarks.length === 0 && (
            <p className="py-8 text-center text-xs text-[var(--text-muted)]">
              No saved answers yet. Click the star icon below any AI message to bookmark it here.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
