import React, { useState } from 'react';
import { BookOpen, Brain, Download, Globe, Plus, Shield, Sparkles, Trash2, X } from 'lucide-react';
import { PERSONAS } from '../data/prompts';
import { LANGUAGES } from '../data/translations';
import { api } from '../services/api';

export default function PersonalizationModal({
  open,
  onClose,
  personalization,
  onUpdatePersonalization,
  memories,
  onAddMemory,
  onDeleteMemory,
  onClearMemories,
  onOpenStudyModal,
  onAccountDeleted,
}) {
  const [memoryInput, setMemoryInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [showDeleteAccount, setShowDeleteAccount] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [exportingBackup, setExportingBackup] = useState(false);
  const [localError, setLocalError] = useState('');

  if (!open) return null;

  const handlePatch = async (patch) => {
    setSaving(true);
    setLocalError('');
    try {
      await onUpdatePersonalization(patch);
    } catch (err) {
      setLocalError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleAddMemory = async (event) => {
    event.preventDefault();
    const content = memoryInput.trim();
    if (content.length < 2) return;
    setSaving(true);
    setLocalError('');
    try {
      await onAddMemory(content);
      setMemoryInput('');
    } catch (err) {
      setLocalError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleExportBackup = async () => {
    setExportingBackup(true);
    setLocalError('');
    try {
      const blob = await api.exportAccountData();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'harsha-ai-account-backup.json';
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setLocalError(err.message);
    } finally {
      setExportingBackup(false);
    }
  };

  const handleDeleteAccount = async (event) => {
    event.preventDefault();
    if (!deletePassword) return;
    setSaving(true);
    setLocalError('');
    try {
      await api.deleteAccount(deletePassword);
      onClose();
      onAccountDeleted();
    } catch (err) {
      setLocalError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-2.5 sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Personalization and Memory"
        className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-4">
          <div className="flex items-center gap-2">
            <Sparkles size={18} />
            <h2 className="text-base font-semibold">Personalization, Language &amp; Account</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close personalization"
            className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto p-5">
          {localError && (
            <div className="rounded-xl bg-red-500/15 px-3 py-2 text-xs text-[var(--text-error)]">
              {localError}
            </div>
          )}

          {/* Language Switcher */}
          <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-main)] p-3.5">
            <div className="flex items-center gap-2.5">
              <Globe size={17} />
              <div>
                <p className="text-sm font-medium">Interface &amp; AI Language</p>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  Switches UI labels and default Gemini reply language.
                </p>
              </div>
            </div>
            <select
              aria-label="Select language"
              value={personalization.language || 'en'}
              onChange={(event) => handlePatch({ language: event.target.value })}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs text-[var(--text-primary)] outline-none"
            >
              {LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.name} ({lang.native})
                </option>
              ))}
            </select>
          </section>

          {/* AI Personas */}
          <section>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              AI Persona
            </h3>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {PERSONAS.map((persona) => {
                const active = personalization.persona === persona.id;
                return (
                  <button
                    key={persona.id}
                    type="button"
                    disabled={saving}
                    onClick={() => handlePatch({ persona: persona.id })}
                    className={`rounded-xl border p-3 text-left transition ${
                      active
                        ? 'border-[var(--text-primary)] bg-[var(--bg-active)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-main)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    <p className="text-xs font-semibold">{persona.label}</p>
                    <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                      {persona.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Study Mode & Interactive Flashcards/Quiz */}
          <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-main)] p-3.5">
            <div className="flex items-start gap-2.5">
              <BookOpen size={18} className="mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-medium">AI Study Mode</p>
                <p className="text-xs text-[var(--text-secondary)]">
                  Step-by-step guided explanations with analogies and comprehension checks.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenStudyModal();
                }}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--bg-hover)]"
              >
                Flashcards &amp; Quiz
              </button>
              <button
                type="button"
                role="switch"
                aria-checked={personalization.study_mode}
                onClick={() => handlePatch({ study_mode: !personalization.study_mode })}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                  personalization.study_mode
                    ? 'bg-[var(--accent-btn-bg)] text-[var(--accent-btn-fg)]'
                    : 'bg-[var(--bg-hover)] text-[var(--text-secondary)]'
                }`}
              >
                {personalization.study_mode ? 'ON' : 'OFF'}
              </button>
            </div>
          </section>

          {/* Custom Instructions & Preferences */}
          <section className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Custom AI Instructions &amp; Preferences
            </h3>
            <textarea
              rows={3}
              maxLength={2000}
              value={personalization.custom_instructions}
              onChange={(event) =>
                onUpdatePersonalization({ custom_instructions: event.target.value }, { localOnly: true })
              }
              onBlur={(event) =>
                handlePatch({ custom_instructions: event.target.value })
              }
              placeholder="e.g., Always include Python type hints, explain concisely first, avoid jargon..."
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-main)] p-3 text-xs leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block text-xs">
                <span className="mb-1 block text-[var(--text-secondary)]">Response Style</span>
                <select
                  value={personalization.response_tone}
                  onChange={(event) => handlePatch({ response_tone: event.target.value })}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-main)] px-3 py-2 text-xs text-[var(--text-primary)] outline-none"
                >
                  <option value="balanced">Balanced</option>
                  <option value="concise">Concise</option>
                  <option value="detailed">Detailed</option>
                </select>
              </label>
              <label className="block text-xs">
                <span className="mb-1 block text-[var(--text-secondary)]">
                  Context Window Depth
                </span>
                <select
                  value={personalization.context_messages}
                  onChange={(event) =>
                    handlePatch({ context_messages: Number(event.target.value) })
                  }
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-main)] px-3 py-2 text-xs text-[var(--text-primary)] outline-none"
                >
                  <option value={10}>Last 10 messages</option>
                  <option value={20}>Last 20 messages</option>
                  <option value={30}>Last 30 messages</option>
                </select>
              </label>
            </div>
          </section>

          {/* AI Memory Controls */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Brain size={16} />
                <div>
                  <p className="text-sm font-medium">AI Memory</p>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    Used only in normal chats; automatically disabled in Temporary Chat.
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={personalization.ai_memory_enabled}
                onClick={() =>
                  handlePatch({ ai_memory_enabled: !personalization.ai_memory_enabled })
                }
                className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                  personalization.ai_memory_enabled
                    ? 'bg-[var(--accent-btn-bg)] text-[var(--accent-btn-fg)]'
                    : 'bg-[var(--bg-hover)] text-[var(--text-secondary)]'
                }`}
              >
                {personalization.ai_memory_enabled ? 'ON' : 'OFF'}
              </button>
            </div>

            <form onSubmit={handleAddMemory} className="flex gap-2">
              <input
                value={memoryInput}
                onChange={(event) => setMemoryInput(event.target.value)}
                placeholder="Add a memory (e.g., I use FastAPI and React)"
                maxLength={500}
                className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-main)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
              />
              <button
                type="submit"
                disabled={saving || memoryInput.trim().length < 2}
                className="flex items-center gap-1 rounded-xl bg-[var(--accent-btn-bg)] px-3 py-2 text-xs font-semibold text-[var(--accent-btn-fg)] disabled:opacity-40"
              >
                <Plus size={14} /> Add
              </button>
            </form>

            <div className="max-h-40 space-y-1.5 overflow-y-auto">
              {memories.map((memory) => (
                <div
                  key={memory.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-main)] px-3 py-2 text-xs"
                >
                  <span className="flex-1 break-words">{memory.content}</span>
                  <button
                    type="button"
                    onClick={() => onDeleteMemory(memory.id)}
                    aria-label="Delete memory"
                    className="p-1 text-[var(--text-muted)] hover:text-red-400"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
              {memories.length === 0 && (
                <p className="py-2 text-xs text-[var(--text-muted)]">
                  No saved memories yet. Say &ldquo;Remember that...&rdquo; in normal chat or add one above.
                </p>
              )}
            </div>

            {memories.length > 0 && (
              <div className="flex justify-end">
                {confirmClear ? (
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-[var(--text-secondary)]">Clear all memories?</span>
                    <button
                      type="button"
                      onClick={() => {
                        onClearMemories();
                        setConfirmClear(false);
                      }}
                      className="rounded-lg bg-red-500/20 px-2.5 py-1 font-medium text-[var(--text-error)]"
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClear(false)}
                      className="rounded-lg px-2 py-1 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmClear(true)}
                    className="text-xs text-[var(--text-error)] hover:underline"
                  >
                    Clear all memories
                  </button>
                )}
              </div>
            )}
          </section>

          {/* Account Backup & Permanent Deletion */}
          <section className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
            <div className="flex items-center gap-2">
              <Shield size={16} />
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Account Data &amp; Privacy
              </h3>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                disabled={exportingBackup}
                onClick={handleExportBackup}
                className="flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-main)] px-3.5 py-2 text-xs font-medium hover:bg-[var(--bg-hover)] disabled:opacity-40"
              >
                <Download size={13} />
                <span>{exportingBackup ? 'Exporting…' : 'Export My Data (JSON)'}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowDeleteAccount((v) => !v)}
                className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2 text-xs font-medium text-[var(--text-error)] hover:bg-red-500/20"
              >
                Delete Account
              </button>
            </div>
            {showDeleteAccount && (
              <form
                onSubmit={handleDeleteAccount}
                className="space-y-2 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs"
              >
                <p className="text-[var(--text-error)]">
                  Enter your password to permanently delete your account, chats, documents, and memories.
                </p>
                <div className="flex gap-2">
                  <input
                    type="password"
                    value={deletePassword}
                    onChange={(event) => setDeletePassword(event.target.value)}
                    placeholder="Confirm password"
                    required
                    className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-main)] px-3 py-1.5 text-xs outline-none"
                  />
                  <button
                    type="submit"
                    disabled={saving || !deletePassword}
                    className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-40"
                  >
                    Confirm Delete
                  </button>
                </div>
              </form>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
