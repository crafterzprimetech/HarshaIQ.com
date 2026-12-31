import React, { useEffect, useState } from 'react';
import { Award, BookOpen, CheckCircle2, ChevronLeft, ChevronRight, Clock, Layers, Pause, Play, RotateCcw, RotateCw, X } from 'lucide-react';
import { api } from '../services/api';

function playFocusChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.setValueAtTime(880, ctx.currentTime + 0.15);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.5);
  } catch {
    // Ignore audio context restriction errors.
  }
}

export default function StudyModal({ open, onClose, documents = [], language = 'en' }) {
  const [mode, setMode] = useState('flashcards'); // flashcards | quiz | scores
  const [topic, setTopic] = useState('');
  const [difficulty, setDifficulty] = useState('intermediate');
  const [count, setCount] = useState(5);
  const [selectedDocIds, setSelectedDocIds] = useState([]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [cards, setCards] = useState([]);
  const [cardIdx, setCardIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);

  const [questions, setQuestions] = useState([]);
  const [answers, setAnswers] = useState({});
  const [submittedScore, setSubmittedScore] = useState(null);
  const [scores, setScores] = useState([]);

  // Pomodoro timer & persistent study notes
  const [focusPreset, setFocusPreset] = useState('focus'); // focus (25m) | break (5m)
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [timerRunning, setTimerRunning] = useState(false);
  const [studyNotes, setStudyNotes] = useState(() => {
    try {
      return localStorage.getItem('harsha_ai_study_notes') || '';
    } catch {
      return '';
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('harsha_ai_study_notes', studyNotes);
    } catch {
      // ignore storage errors
    }
  }, [studyNotes]);

  useEffect(() => {
    if (!timerRunning) return undefined;
    const interval = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          playFocusChime();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [timerRunning]);

  useEffect(() => {
    if (!open) return;
    api.listStudyScores().then(setScores).catch(() => {});
  }, [open]);

  if (!open) return null;

  const toggleDoc = (id) => {
    setSelectedDocIds((prev) =>
      prev.includes(id)
        ? prev.filter((item) => item !== id)
        : prev.length < 3
          ? [...prev, id]
          : prev
    );
  };

  const handleGenerate = async (event) => {
    event.preventDefault();
    if ((!topic.trim() && selectedDocIds.length === 0) || loading) return;
    setLoading(true);
    setError('');
    setSubmittedScore(null);
    setAnswers({});
    try {
      const effectiveTopic = topic.trim() || 'Attached study documents';
      const result = await api.generateStudyDeck({
        mode: mode === 'scores' ? 'quiz' : mode,
        topic: effectiveTopic,
        difficulty,
        count,
        document_ids: selectedDocIds,
        language,
      });
      if (result.mode === 'flashcards') {
        setCards(result.items || []);
        setCardIdx(0);
        setFlipped(false);
      } else {
        setQuestions(result.items || []);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitQuiz = async () => {
    if (!questions.length) return;
    let correct = 0;
    questions.forEach((q, idx) => {
      if (answers[idx] === q.answer_index) correct += 1;
    });
    setSubmittedScore({ score: correct, total: questions.length });
    try {
      const saved = await api.saveStudyScore({
        topic: (topic.trim() || 'Document Quiz').slice(0, 120),
        score: correct,
        total: questions.length,
        difficulty,
      });
      setScores((prev) => [saved, ...prev]);
    } catch {
      // Score display still works even if persistence fails.
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-2.5 sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Interactive Study and Quiz Mode"
        className="flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-2xl"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-3.5 py-3 sm:px-5 sm:py-3.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setMode('flashcards')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium ${
                mode === 'flashcards' ? 'bg-[var(--bg-active)]' : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              <Layers size={14} /> Flashcards
            </button>
            <button
              type="button"
              onClick={() => setMode('quiz')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium ${
                mode === 'quiz' ? 'bg-[var(--bg-active)]' : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              <BookOpen size={14} /> Graded Quiz
            </button>
            <button
              type="button"
              onClick={() => setMode('scores')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium ${
                mode === 'scores' ? 'bg-[var(--bg-active)]' : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              <Award size={14} /> Scores ({scores.length})
            </button>
            <button
              type="button"
              onClick={() => setMode('focus')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium ${
                mode === 'focus' ? 'bg-[var(--bg-active)]' : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              <Clock size={14} /> Focus Timer
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close study mode"
            className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-3.5 sm:p-5">
          {error && (
            <div className="rounded-xl bg-red-500/15 px-3 py-2 text-xs text-[var(--text-error)]">
              {error}
            </div>
          )}

          {mode !== 'scores' && mode !== 'focus' && (
            <form onSubmit={handleGenerate} className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-main)] p-4">
              <input
                value={topic}
                onChange={(event) => setTopic(event.target.value)}
                placeholder="Enter a topic or paste study notes (or select uploaded docs below)…"
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs outline-none"
              />
              {documents.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-[var(--text-muted)]">Source docs (max 3):</span>
                  {documents.map((doc) => (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => toggleDoc(doc.id)}
                      className={`rounded-lg border px-2 py-1 text-[11px] ${
                        selectedDocIds.includes(doc.id)
                          ? 'border-[var(--text-primary)] bg-[var(--bg-active)] font-medium'
                          : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {doc.filename}
                    </button>
                  ))}
                </div>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs">
                  <select
                    value={difficulty}
                    onChange={(event) => setDifficulty(event.target.value)}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs outline-none"
                  >
                    <option value="beginner">Beginner</option>
                    <option value="intermediate">Intermediate</option>
                    <option value="advanced">Advanced</option>
                  </select>
                  <select
                    value={count}
                    onChange={(event) => setCount(Number(event.target.value))}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs outline-none"
                  >
                    <option value={3}>3 items</option>
                    <option value={5}>5 items</option>
                    <option value={8}>8 items</option>
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={loading || (!topic.trim() && selectedDocIds.length === 0)}
                  className="rounded-xl bg-[var(--accent-btn-bg)] px-4 py-2 text-xs font-semibold text-[var(--accent-btn-fg)] disabled:opacity-40"
                >
                  {loading
                    ? 'Generating…'
                    : mode === 'flashcards'
                      ? 'Generate Flashcards'
                      : 'Generate Quiz'}
                </button>
              </div>
            </form>
          )}

          {mode === 'flashcards' && cards.length > 0 && (
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => setFlipped((v) => !v)}
                className="flex min-h-[190px] w-full flex-col items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-main)] p-6 text-center transition hover:bg-[var(--bg-hover)]"
              >
                <span className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  {flipped ? 'Answer (click to flip)' : `Card ${cardIdx + 1} of ${cards.length} (click to flip)`}
                </span>
                <p className="text-base font-medium leading-relaxed">
                  {flipped ? cards[cardIdx]?.back : cards[cardIdx]?.front}
                </p>
              </button>
              <div className="flex items-center justify-between text-xs">
                <button
                  type="button"
                  disabled={cardIdx === 0}
                  onClick={() => {
                    setCardIdx((i) => i - 1);
                    setFlipped(false);
                  }}
                  className="flex items-center gap-1 rounded-lg bg-[var(--bg-main)] px-3 py-1.5 disabled:opacity-40"
                >
                  <ChevronLeft size={14} /> Prev
                </button>
                <button
                  type="button"
                  onClick={() => setFlipped((v) => !v)}
                  className="flex items-center gap-1 rounded-lg bg-[var(--bg-hover)] px-3 py-1.5"
                >
                  <RotateCw size={13} /> Flip
                </button>
                <button
                  type="button"
                  disabled={cardIdx >= cards.length - 1}
                  onClick={() => {
                    setCardIdx((i) => i + 1);
                    setFlipped(false);
                  }}
                  className="flex items-center gap-1 rounded-lg bg-[var(--bg-main)] px-3 py-1.5 disabled:opacity-40"
                >
                  Next <ChevronRight size={14} />
                </button>
              </div>
            </div>
          )}

          {mode === 'quiz' && questions.length > 0 && (
            <div className="space-y-4">
              {submittedScore && (
                <div className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-active)] px-4 py-3 text-sm font-semibold">
                  <span className="flex items-center gap-2">
                    <CheckCircle2 size={16} />
                    Score: {submittedScore.score} / {submittedScore.total}
                  </span>
                  <span className="text-xs font-normal text-[var(--text-secondary)]">
                    Saved to quiz history
                  </span>
                </div>
              )}
              {questions.map((q, qIdx) => (
                <div
                  key={qIdx}
                  className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-main)] p-4 text-xs"
                >
                  <p className="text-sm font-medium">
                    {qIdx + 1}. {q.question}
                  </p>
                  <div className="space-y-1.5">
                    {(q.options || []).map((opt, optIdx) => {
                      const selected = answers[qIdx] === optIdx;
                      const isCorrect = q.answer_index === optIdx;
                      let stateCls = 'border-[var(--border-subtle)] hover:bg-[var(--bg-hover)]';
                      if (submittedScore) {
                        if (isCorrect) stateCls = 'border-green-500/60 bg-green-500/15';
                        else if (selected) stateCls = 'border-red-500/60 bg-red-500/15';
                      } else if (selected) {
                        stateCls = 'border-[var(--text-primary)] bg-[var(--bg-active)]';
                      }
                      return (
                        <button
                          key={optIdx}
                          type="button"
                          disabled={Boolean(submittedScore)}
                          onClick={() => setAnswers((prev) => ({ ...prev, [qIdx]: optIdx }))}
                          className={`block w-full rounded-lg border px-3 py-2 text-left transition ${stateCls}`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                  {submittedScore && q.explanation && (
                    <p className="pt-1 text-[11px] text-[var(--text-secondary)]">
                      {q.explanation}
                    </p>
                  )}
                </div>
              ))}
              {!submittedScore && (
                <button
                  type="button"
                  onClick={handleSubmitQuiz}
                  className="rounded-xl bg-[var(--accent-btn-bg)] px-4 py-2 text-xs font-semibold text-[var(--accent-btn-fg)]"
                >
                  Grade Quiz &amp; Save Score
                </button>
              )}
            </div>
          )}

          {mode === 'scores' && (
            <div className="space-y-2">
              {scores.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-main)] px-4 py-3 text-xs"
                >
                  <div>
                    <p className="font-semibold">{item.topic}</p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {item.difficulty} • {new Date(item.created_at).toLocaleDateString()}
                    </p>
                  </div>
                  <span className="rounded-lg bg-[var(--bg-hover)] px-2.5 py-1 font-semibold">
                    {item.score} / {item.total}
                  </span>
                </div>
              ))}
              {scores.length === 0 && (
                <p className="py-6 text-center text-xs text-[var(--text-muted)]">
                  No quiz scores recorded yet. Complete a graded quiz to track your progress!
                </p>
              )}
            </div>
          )}

          {mode === 'focus' && (
            <div className="space-y-4">
              <div className="flex flex-col items-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-main)] p-6 text-center">
                <div className="mb-3 flex gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setTimerRunning(false);
                      setFocusPreset('focus');
                      setSecondsLeft(25 * 60);
                    }}
                    className={`rounded-lg px-3 py-1 font-medium ${
                      focusPreset === 'focus'
                        ? 'bg-[var(--accent-btn-bg)] text-[var(--accent-btn-fg)]'
                        : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                    }`}
                  >
                    25m Focus
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTimerRunning(false);
                      setFocusPreset('break');
                      setSecondsLeft(5 * 60);
                    }}
                    className={`rounded-lg px-3 py-1 font-medium ${
                      focusPreset === 'break'
                        ? 'bg-[var(--accent-btn-bg)] text-[var(--accent-btn-fg)]'
                        : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                    }`}
                  >
                    5m Break
                  </button>
                </div>
                <p className="font-mono text-4xl font-bold tracking-tight">
                  {String(Math.floor(secondsLeft / 60)).padStart(2, '0')}:
                  {String(secondsLeft % 60).padStart(2, '0')}
                </p>
                <div className="mt-4 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setTimerRunning((r) => !r)}
                    className="flex items-center gap-1.5 rounded-xl bg-[var(--accent-btn-bg)] px-4 py-2 text-xs font-semibold text-[var(--accent-btn-fg)]"
                  >
                    {timerRunning ? <Pause size={14} /> : <Play size={14} />}
                    {timerRunning ? 'Pause' : 'Start Timer'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTimerRunning(false);
                      setSecondsLeft(focusPreset === 'focus' ? 25 * 60 : 5 * 60);
                    }}
                    className="flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    <RotateCcw size={13} /> Reset
                  </button>
                </div>
              </div>

              <div className="space-y-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-main)] p-4">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold">Study Notes Scratchpad</label>
                  <button
                    type="button"
                    disabled={!studyNotes.trim()}
                    onClick={() => {
                      setTopic(studyNotes.trim().slice(0, 4000));
                      setMode('flashcards');
                    }}
                    className="rounded-lg bg-[var(--bg-hover)] px-2.5 py-1 text-[11px] font-medium hover:bg-[var(--bg-active)] disabled:opacity-40"
                  >
                    Use Notes for Flashcards
                  </button>
                </div>
                <textarea
                  rows={5}
                  value={studyNotes}
                  onChange={(e) => setStudyNotes(e.target.value)}
                  placeholder="Jot down key formulas, definitions, or lecture notes here (saved automatically in browser)…"
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-xs outline-none placeholder:text-[var(--text-muted)]"
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
