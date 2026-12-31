import React, { useEffect, useRef, useState } from 'react';
import { AudioLines, Mic, MicOff, Pause, Play, Square, Volume2, X } from 'lucide-react';
import { api } from '../services/api';

function formatDuration(totalSeconds) {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatReset(isoString) {
  if (!isoString) return '00:00 UTC';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '00:00 UTC';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export default function VoiceChatModal({
  open,
  onClose,
  language,
  isTemporary,
  onSendVoiceTurn,
}) {
  const [quota, setQuota] = useState(null);
  const [remainingSeconds, setRemainingSeconds] = useState(300);
  const [phase, setPhase] = useState('idle'); // idle | listening | thinking | speaking | paused | exhausted
  const [transcript, setTranscript] = useState('');
  const [lastReply, setLastReply] = useState('');
  const [error, setError] = useState('');

  const activeRef = useRef(false);
  const phaseRef = useRef('idle');
  const recognitionRef = useRef(null);
  const pendingSecondsRef = useRef(0);
  const remainingRef = useRef(300);

  const SpeechRecognitionCtor =
    typeof window !== 'undefined'
      ? window.SpeechRecognition || window.webkitSpeechRecognition
      : null;

  const setPhaseSynced = (next) => {
    phaseRef.current = next;
    setPhase(next);
  };

  const flushUsage = async ({ keepalive = false } = {}) => {
    const chunk = pendingSecondsRef.current;
    if (chunk <= 0) return;
    pendingSecondsRef.current = 0;
    try {
      const updated = await api.consumeVoiceSeconds(Math.min(60, chunk), { keepalive });
      setQuota(updated);
      remainingRef.current = updated.remaining_seconds;
      setRemainingSeconds(updated.remaining_seconds);
      if (updated.remaining_seconds <= 0) {
        stopEverything('exhausted');
      }
    } catch (err) {
      if (err.message?.includes('limit')) {
        remainingRef.current = 0;
        setRemainingSeconds(0);
        stopEverything('exhausted');
      }
    }
  };

  const stopEverything = (nextPhase = 'idle') => {
    activeRef.current = false;
    try {
      recognitionRef.current?.abort();
    } catch {
      // Ignore abort errors on stopped recognition.
    }
    recognitionRef.current = null;
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    setPhaseSynced(nextPhase);
    flushUsage();
  };

  useEffect(() => {
    if (!open) return undefined;
    let cancelled = false;
    setError('');
    setTranscript('');
    setLastReply('');
    api.getVoiceQuota()
      .then((data) => {
        if (cancelled) return;
        setQuota(data);
        remainingRef.current = data.remaining_seconds;
        setRemainingSeconds(data.remaining_seconds);
        setPhaseSynced(data.remaining_seconds <= 0 ? 'exhausted' : 'idle');
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      });

    return () => {
      cancelled = true;
      stopEverything('idle');
    };
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const timer = window.setInterval(() => {
      const p = phaseRef.current;
      if (!activeRef.current || (p !== 'listening' && p !== 'thinking' && p !== 'speaking')) {
        return;
      }
      if (remainingRef.current <= 1) {
        remainingRef.current = 0;
        setRemainingSeconds(0);
        pendingSecondsRef.current += 1;
        stopEverything('exhausted');
        return;
      }
      remainingRef.current -= 1;
      setRemainingSeconds(remainingRef.current);
      pendingSecondsRef.current += 1;
      if (pendingSecondsRef.current >= 5) {
        flushUsage();
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [open]);

  if (!open) return null;

  const speakAndContinue = (text) => {
    if (!activeRef.current || remainingRef.current <= 0) return;
    if (typeof window === 'undefined' || !window.speechSynthesis) {
      if (activeRef.current && remainingRef.current > 0) {
        startListeningTurn();
      }
      return;
    }
    window.speechSynthesis.cancel();
    const plain = text
      .replace(/```[\s\S]*?```/g, ' Code snippet shown in chat. ')
      .replace(/[#*_`>\[\]()]/g, '')
      .replace(/https?:\/\/\S+/g, '')
      .trim();
    if (!plain) {
      if (activeRef.current && remainingRef.current > 0) startListeningTurn();
      return;
    }

    const languageTags = {
      en: 'en-IN',
      ta: 'ta-IN',
      hi: 'hi-IN',
      te: 'te-IN',
      ml: 'ml-IN',
      es: 'es-ES',
    };
    const utterance = new SpeechSynthesisUtterance(plain.slice(0, 1800));
    utterance.lang = languageTags[language] || 'en-IN';
    const voices = window.speechSynthesis.getVoices();
    utterance.voice =
      voices.find((v) => v.lang.toLowerCase().startsWith(utterance.lang.toLowerCase()))
      || voices.find((v) => v.lang.toLowerCase().startsWith(language))
      || null;

    setPhaseSynced('speaking');
    utterance.onend = () => {
      if (activeRef.current && remainingRef.current > 0) {
        startListeningTurn();
      } else if (remainingRef.current <= 0) {
        stopEverything('exhausted');
      } else {
        setPhaseSynced('paused');
      }
    };
    utterance.onerror = () => {
      if (activeRef.current && remainingRef.current > 0) {
        startListeningTurn();
      } else {
        setPhaseSynced('paused');
      }
    };
    window.speechSynthesis.speak(utterance);
  };

  const startListeningTurn = () => {
    if (!SpeechRecognitionCtor) {
      setError('Voice conversation requires Chrome or Edge with Web Speech API support.');
      setPhaseSynced('idle');
      return;
    }
    if (remainingRef.current <= 0) {
      stopEverything('exhausted');
      return;
    }

    activeRef.current = true;
    setError('');
    setTranscript('');

    const recognition = new SpeechRecognitionCtor();
    const languageTags = {
      en: 'en-IN',
      ta: 'ta-IN',
      hi: 'hi-IN',
      te: 'te-IN',
      ml: 'ml-IN',
      es: 'es-ES',
    };
    recognition.lang = languageTags[language] || 'en-IN';
    recognition.interimResults = true;
    recognition.continuous = false;

    let handledFinal = false;

    recognition.onstart = () => {
      if (activeRef.current) setPhaseSynced('listening');
    };

    recognition.onresult = async (event) => {
      let text = '';
      for (let i = 0; i < event.results.length; i += 1) {
        text += event.results[i][0].transcript;
      }
      setTranscript(text);

      const last = event.results[event.results.length - 1];
      if (last?.isFinal && text.trim() && !handledFinal) {
        handledFinal = true;
        try {
          recognition.stop();
        } catch {
          // Ignore stop errors.
        }
        setPhaseSynced('thinking');
        try {
          const reply = await onSendVoiceTurn(text.trim());
          setLastReply(reply || '');
          if (activeRef.current && remainingRef.current > 0) {
            speakAndContinue(reply || '');
          }
        } catch (err) {
          setError(err.message || 'Voice turn failed.');
          activeRef.current = false;
          setPhaseSynced('paused');
        }
      }
    };

    recognition.onerror = (event) => {
      if (!activeRef.current) return;
      if (event.error === 'not-allowed') {
        setError('Microphone permission denied. Allow mic access in browser settings.');
        stopEverything('paused');
      } else if (event.error === 'no-speech') {
        // Prompt user smoothly on silence without wasting errors.
        if (activeRef.current && phaseRef.current === 'listening' && remainingRef.current > 0) {
          try {
            recognition.stop();
          } catch {
            // Ignore.
          }
          setPhaseSynced('paused');
        }
      } else if (event.error !== 'aborted') {
        setError(`Voice error: ${event.error}`);
        stopEverything('paused');
      }
    };

    recognition.onend = () => {
      if (activeRef.current && phaseRef.current === 'listening' && !handledFinal) {
        setPhaseSynced('paused');
        activeRef.current = false;
        flushUsage();
      }
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch (err) {
      setError(err.message || 'Could not start microphone.');
      stopEverything('paused');
    }
  };

  const handleInterrupt = () => {
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    if (remainingRef.current > 0) {
      startListeningTurn();
    }
  };

  const statusLabel = {
    idle: 'Ready to talk',
    listening: 'Listening to you…',
    thinking: 'Thinking…',
    speaking: 'Speaking reply…',
    paused: 'Conversation paused',
    exhausted: 'Daily 5-minute limit reached',
  }[phase];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-2.5 sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Voice Conversation"
        className="flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-4">
          <div className="flex items-center gap-2">
            <AudioLines size={18} />
            <h2 className="text-base font-semibold">
              Voice Chat {isTemporary ? '(Temporary)' : ''}
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                remainingSeconds <= 0
                  ? 'bg-red-500/20 text-[var(--text-error)]'
                  : 'bg-[var(--bg-hover)] text-[var(--text-primary)]'
              }`}
            >
              {formatDuration(remainingSeconds)} / 05:00 left
            </span>
            <button
              type="button"
              onClick={() => {
                stopEverything('idle');
                onClose();
              }}
              aria-label="Close voice chat"
              className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="flex flex-col items-center space-y-5 p-6 text-center">
          {error && (
            <div className="w-full rounded-xl bg-red-500/15 px-3 py-2 text-xs text-[var(--text-error)]">
              {error}
            </div>
          )}

          {!SpeechRecognitionCtor && (
            <div className="w-full rounded-xl bg-amber-500/15 px-3 py-2 text-xs text-amber-300">
              Speech recognition is unavailable in this browser. Open Harsha AI in Chrome or Edge to use Voice Chat.
            </div>
          )}

          <div className="relative flex h-24 w-24 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-main)]">
            {(phase === 'listening' || phase === 'speaking') && (
              <span className="absolute inset-0 animate-ping rounded-full border border-[var(--text-secondary)] opacity-25" />
            )}
            {phase === 'speaking' ? (
              <Volume2 size={32} />
            ) : phase === 'listening' ? (
              <Mic size={32} />
            ) : phase === 'exhausted' ? (
              <MicOff size={32} className="text-[var(--text-muted)]" />
            ) : (
              <AudioLines size={32} className="text-[var(--text-secondary)]" />
            )}
          </div>

          <div>
            <p className="text-sm font-semibold">{statusLabel}</p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Free browser-native voice • Daily limit resets at {formatReset(quota?.resets_at)}
            </p>
          </div>

          {(transcript || lastReply) && (
            <div className="max-h-36 w-full space-y-2 overflow-y-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-main)] p-3 text-left text-xs">
              {transcript && (
                <p>
                  <span className="font-semibold">You:</span> {transcript}
                </p>
              )}
              {lastReply && (
                <p className="text-[var(--text-secondary)]">
                  <span className="font-semibold text-[var(--text-primary)]">AI:</span>{' '}
                  {lastReply.slice(0, 260)}
                  {lastReply.length > 260 ? '…' : ''}
                </p>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {phase === 'listening' || phase === 'thinking' || phase === 'speaking' ? (
              <>
                {phase === 'speaking' && (
                  <button
                    type="button"
                    onClick={handleInterrupt}
                    className="flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-main)] px-4 py-2 text-xs font-medium hover:bg-[var(--bg-hover)]"
                  >
                    <Mic size={14} /> Interrupt &amp; Speak
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => stopEverything('paused')}
                  className="flex items-center gap-1.5 rounded-xl bg-[var(--bg-hover)] px-4 py-2 text-xs font-medium hover:bg-[var(--bg-active)]"
                >
                  <Pause size={14} /> Pause
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={remainingSeconds <= 0 || !SpeechRecognitionCtor}
                onClick={startListeningTurn}
                className="flex items-center gap-2 rounded-xl bg-[var(--accent-btn-bg)] px-5 py-2.5 text-xs font-semibold text-[var(--accent-btn-fg)] transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Play size={14} fill="currentColor" />
                <span>{phase === 'paused' ? 'Resume Voice' : 'Start Voice Chat'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                stopEverything('idle');
                onClose();
              }}
              className="flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
            >
              <Square size={12} /> End
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
