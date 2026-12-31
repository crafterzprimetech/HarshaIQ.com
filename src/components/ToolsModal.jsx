import React, { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { BookOpen, Check, Code2, Copy, Download, Play, Square, Wrench, X } from 'lucide-react';
import { PROMPT_LIBRARY } from '../data/prompts';
import { api } from '../services/api';
import { generatePdfBlob } from '../utils/pdfExporter';

const MarkdownRenderer = lazy(() => import('./MarkdownRenderer'));

const TOOLS = [
  { id: 'code_explain', label: 'Code Explanation', placeholder: 'Paste code you want explained…' },
  { id: 'code_debug', label: 'Code Debugging', placeholder: 'Paste buggy code or stack trace…' },
  { id: 'code_format', label: 'Code Formatting', placeholder: 'Paste messy code to format cleanly…' },
  { id: 'detect_language', label: 'Language Detection', placeholder: 'Paste any code snippet to detect its language…' },
  { id: 'summarize_text', label: 'Text Summarization', placeholder: 'Paste an article, notes, or text to summarize…' },
  { id: 'translate', label: 'Translation', placeholder: 'Paste text to translate…' },
  { id: 'grammar', label: 'Grammar Correction', placeholder: 'Paste text to fix grammar and clarity…' },
  { id: 'quiz', label: 'Quiz Generator', placeholder: 'Enter a topic or paste study notes…' },
];

export default function ToolsModal({ open, onClose, initialTab = 'tools', initialTool = 'code_explain', onInsertPrompt }) {
  const [tab, setTab] = useState(initialTab);
  const [tool, setTool] = useState(initialTool);
  const [inputText, setInputText] = useState('');
  const [targetLanguage, setTargetLanguage] = useState('Tamil');
  const [difficulty, setDifficulty] = useState('intermediate');
  const [questionCount, setQuestionCount] = useState(5);
  const [output, setOutput] = useState('');
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [promptFilter, setPromptFilter] = useState('');
  const abortRef = useRef(null);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setTool(initialTool);
      setError('');
    }
  }, [open, initialTab, initialTool]);

  if (!open) return null;

  const currentToolMeta = TOOLS.find((item) => item.id === tool) || TOOLS[0];

  const handleRun = async (event) => {
    event.preventDefault();
    if (!inputText.trim() || running) return;
    setError('');
    setOutput('');
    setRunning(true);
    const controller = new AbortController();
    abortRef.current = controller;
    let text = '';
    try {
      await api.streamTool({
        tool,
        inputText: inputText.trim(),
        targetLanguage,
        difficulty,
        questionCount,
        signal: controller.signal,
        onToken: (token) => {
          text += token;
          setOutput(text);
        },
      });
    } catch (err) {
      if (err.name !== 'AbortError') setError(err.message);
    } finally {
      abortRef.current = null;
      setRunning(false);
    }
  };

  const handleDownloadOutput = async (ext) => {
    if (!output) return;
    try {
      let blob;
      if (ext === 'pdf') {
        blob = await generatePdfBlob(currentToolMeta.label, output);
      } else if (ext === 'docx') {
        blob = await api.exportDocx(currentToolMeta.label, output);
      } else {
        blob = new Blob([output], {
          type: ext === 'md' ? 'text/markdown;charset=utf-8' : 'text/plain;charset=utf-8',
        });
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `harsha-ai-${tool}.${ext}`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.message);
    }
  };

  const filteredPrompts = PROMPT_LIBRARY.filter((item) => {
    const q = promptFilter.trim().toLowerCase();
    return (
      !q
      || item.title.toLowerCase().includes(q)
      || item.category.toLowerCase().includes(q)
      || item.prompt.toLowerCase().includes(q)
    );
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-2.5 sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Developer Tools and Prompt Library"
        className="flex max-h-[92dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-2xl"
      >
        <h2 className="sr-only">Developer Tools and Prompt Library</h2>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('tools')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                tab === 'tools' ? 'bg-[var(--bg-active)] text-[var(--text-primary)]' : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              <Wrench size={14} /> Developer &amp; Study Tools
            </button>
            <button
              type="button"
              onClick={() => setTab('prompts')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                tab === 'prompts' ? 'bg-[var(--bg-active)] text-[var(--text-primary)]' : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              <BookOpen size={14} /> Prompt Library
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              abortRef.current?.abort();
              onClose();
            }}
            aria-label="Close workbench"
            className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <X size={18} />
          </button>
        </div>

        {tab === 'tools' ? (
          <div className="flex-1 space-y-4 overflow-y-auto p-5">
            <div className="flex flex-wrap gap-1.5">
              {TOOLS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  disabled={running}
                  onClick={() => {
                    setTool(item.id);
                    setError('');
                  }}
                  className={`rounded-lg border px-2.5 py-1.5 text-xs transition ${
                    tool === item.id
                      ? 'border-[var(--text-primary)] bg-[var(--bg-active)] font-medium'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-main)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {tool === 'translate' && (
              <label className="flex items-center gap-2 text-xs">
                <span className="text-[var(--text-secondary)]">Target language:</span>
                <input
                  value={targetLanguage}
                  onChange={(event) => setTargetLanguage(event.target.value)}
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-main)] px-2.5 py-1.5 text-xs outline-none"
                />
              </label>
            )}

            {tool === 'quiz' && (
              <div className="flex flex-wrap items-center gap-4 text-xs">
                <label className="flex items-center gap-2">
                  <span className="text-[var(--text-secondary)]">Difficulty:</span>
                  <select
                    value={difficulty}
                    onChange={(event) => setDifficulty(event.target.value)}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-main)] px-2.5 py-1.5 text-xs outline-none"
                  >
                    <option value="beginner">Beginner</option>
                    <option value="intermediate">Intermediate</option>
                    <option value="advanced">Advanced</option>
                  </select>
                </label>
                <label className="flex items-center gap-2">
                  <span className="text-[var(--text-secondary)]">Questions:</span>
                  <select
                    value={questionCount}
                    onChange={(event) => setQuestionCount(Number(event.target.value))}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-main)] px-2.5 py-1.5 text-xs outline-none"
                  >
                    <option value={3}>3</option>
                    <option value={5}>5</option>
                    <option value={10}>10</option>
                  </select>
                </label>
              </div>
            )}

            <form onSubmit={handleRun} className="space-y-3">
              <textarea
                rows={6}
                value={inputText}
                onChange={(event) => setInputText(event.target.value)}
                placeholder={currentToolMeta.placeholder}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-main)] p-3 font-mono text-xs leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
              />
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-[var(--text-muted)]">
                  Powered by your existing free-tier Gemini configuration.
                </span>
                {running ? (
                  <button
                    type="button"
                    onClick={() => abortRef.current?.abort()}
                    className="flex items-center gap-1.5 rounded-xl bg-[var(--bg-hover)] px-4 py-2 text-xs font-medium"
                  >
                    <Square size={12} fill="currentColor" /> Stop
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={!inputText.trim()}
                    className="flex items-center gap-1.5 rounded-xl bg-[var(--accent-btn-bg)] px-4 py-2 text-xs font-semibold text-[var(--accent-btn-fg)] disabled:opacity-40"
                  >
                    <Play size={13} /> Run {currentToolMeta.label}
                  </button>
                )}
              </div>
            </form>

            {error && (
              <div className="rounded-xl bg-red-500/15 px-3 py-2 text-xs text-[var(--text-error)]">
                {error}
              </div>
            )}

            {output && (
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-main)] p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2">
                  <span className="flex items-center gap-1.5 text-xs font-semibold">
                    <Code2 size={14} /> Result
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        await navigator.clipboard.writeText(output);
                        setCopied(true);
                        window.setTimeout(() => setCopied(false), 1500);
                      }}
                      className="flex items-center gap-1 rounded-lg bg-[var(--bg-hover)] px-2.5 py-1 text-[11px]"
                    >
                      {copied ? <Check size={12} /> : <Copy size={12} />} {copied ? 'Copied' : 'Copy'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadOutput('pdf')}
                      className="flex items-center gap-1 rounded-lg bg-[var(--bg-hover)] px-2.5 py-1 text-[11px]"
                    >
                      <Download size={12} /> PDF
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadOutput('docx')}
                      className="flex items-center gap-1 rounded-lg bg-[var(--bg-hover)] px-2.5 py-1 text-[11px]"
                    >
                      <Download size={12} /> DOCX
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadOutput('txt')}
                      className="flex items-center gap-1 rounded-lg bg-[var(--bg-hover)] px-2.5 py-1 text-[11px]"
                    >
                      <Download size={12} /> TXT
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadOutput('md')}
                      className="flex items-center gap-1 rounded-lg bg-[var(--bg-hover)] px-2.5 py-1 text-[11px]"
                    >
                      <Download size={12} /> MD
                    </button>
                  </div>
                </div>
                <div className="text-sm leading-relaxed">
                  <Suspense fallback={<div className="whitespace-pre-wrap">{output}</div>}>
                    <MarkdownRenderer content={output} />
                  </Suspense>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="flex-1 space-y-4 overflow-y-auto p-5">
            <input
              value={promptFilter}
              onChange={(event) => setPromptFilter(event.target.value)}
              placeholder="Search prompts by category or keyword…"
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-main)] px-3 py-2.5 text-xs outline-none"
            />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {filteredPrompts.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-main)] p-3.5"
                >
                  <div>
                    <span className="inline-block rounded bg-[var(--bg-hover)] px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-[var(--text-secondary)]">
                      {item.category}
                    </span>
                    <h3 className="mt-1.5 text-sm font-semibold">{item.title}</h3>
                    <p className="mt-1 line-clamp-3 text-xs text-[var(--text-secondary)]">
                      {item.prompt}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onInsertPrompt(item.prompt);
                      onClose();
                    }}
                    className="mt-3 self-start rounded-lg bg-[var(--accent-btn-bg)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-btn-fg)]"
                  >
                    Use Prompt
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
