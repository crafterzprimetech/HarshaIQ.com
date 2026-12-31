import React, { lazy, Suspense, useEffect, useState } from 'react';
import { ArrowLeft, Loader2, MessageSquare } from 'lucide-react';
import { api, getStoredTheme } from '../services/api';

const MarkdownRenderer = lazy(() => import('./MarkdownRenderer'));

export default function SharedChatView({ slug }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const theme = getStoredTheme();

  useEffect(() => {
    document.documentElement.classList.toggle('theme-light', theme === 'light');
    document.documentElement.classList.toggle('theme-dark', theme === 'dark');
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', theme === 'light' ? '#f7f7f8' : '#000000');
    }
  }, [theme]);

  useEffect(() => {
    let cancelled = false;
    api
      .getSharedChat(slug)
      .then((res) => {
        if (!cancelled) {
          setData(res);
          if (res?.title) {
            document.title = `${res.title} – Shared Chat | HarshaIQ`;
          }
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || 'Shared chat not found.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  return (
    <div
      className={`chat-app min-h-screen bg-[var(--bg-main)] text-[var(--text-primary)] ${
        theme === 'light' ? 'theme-light' : ''
      }`}
    >
      <header className="sticky top-0 z-10 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-3 sm:px-6">
        <div className="mx-auto flex max-w-[780px] items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <MessageSquare size={17} className="shrink-0" />
            <div className="min-w-0">
              <h1 className="truncate text-sm font-semibold">
                {data?.title || 'Shared Conversation'}
              </h1>
              {data?.created_at && (
                <p className="text-[11px] text-[var(--text-muted)]">
                  Read-only snapshot • {new Date(data.created_at).toLocaleString()}
                </p>
              )}
            </div>
          </div>
          <a
            href="/"
            className="flex shrink-0 items-center gap-1.5 rounded-xl bg-[var(--accent-btn-bg)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-btn-fg)] transition hover:opacity-90"
          >
            <ArrowLeft size={13} /> Open HarshaIQ
          </a>
        </div>
      </header>

      <main className="mx-auto max-w-[780px] px-4 py-6 sm:px-6">
        {loading && (
          <div className="flex items-center justify-center gap-2 py-20 text-xs text-[var(--text-secondary)]">
            <Loader2 size={16} className="animate-spin" />
            <span>Loading shared conversation…</span>
          </div>
        )}

        {error && !loading && (
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-6 text-center text-sm text-[var(--text-secondary)]">
            {error}
          </div>
        )}

        {data && !loading && (
          <div className="space-y-5 pb-10">
            {data.messages.map((msg, idx) =>
              msg.role === 'user' ? (
                <div key={idx} className="flex flex-col items-end gap-1.5">
                  {Array.isArray(msg.images) && msg.images.length > 0 && (
                    <div className="flex flex-wrap justify-end gap-2">
                      {msg.images.map((src, i) => (
                        <img
                          key={i}
                          src={src}
                          alt="Shared conversation attachment"
                          loading="lazy"
                          className="max-h-40 rounded-xl border border-[var(--border-subtle)] object-contain"
                        />
                      ))}
                    </div>
                  )}
                  <div className="max-w-[85%] whitespace-pre-wrap rounded-[18px] bg-[var(--bg-user-bubble)] px-4 py-2.5 text-[14px] leading-[1.6]">
                    {msg.text}
                  </div>
                </div>
              ) : (
                <div key={idx} className="max-w-full text-[14px] leading-[1.6]">
                  <Suspense fallback={<div className="whitespace-pre-wrap">{msg.text}</div>}>
                    <MarkdownRenderer content={msg.text} />
                  </Suspense>
                </div>
              )
            )}
          </div>
        )}
      </main>
    </div>
  );
}
