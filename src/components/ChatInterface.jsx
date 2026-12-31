import React, { lazy, Suspense, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AudioLines,
  BookOpen,
  BookmarkPlus,
  Check,
  Columns2,
  Copy,
  Download,
  FileText,
  ImagePlus,
  Menu,
  MessageSquareDashed,
  Paperclip,
  Pencil,
  Plus,
  RotateCw,
  Send,
  Sparkles,
  Square,
  Star,
  StepForward,
  ThumbsDown,
  ThumbsUp,
  Volume2,
  VolumeX,
  Wrench,
  X,
} from 'lucide-react';
import { PERSONAS } from '../data/prompts';
import { TRANSLATIONS } from '../data/translations';
import { api, getStoredTheme, setStoredTheme } from '../services/api';
import { generatePdfBlob } from '../utils/pdfExporter';
import Sidebar from './Sidebar';

const CompareModal = lazy(() => import('./CompareModal'));
const DocumentModal = lazy(() => import('./DocumentModal'));
const MarkdownRenderer = lazy(() => import('./MarkdownRenderer'));
const PersonalizationModal = lazy(() => import('./PersonalizationModal'));
const SavedBookmarksModal = lazy(() => import('./SavedBookmarksModal'));
const StudyModal = lazy(() => import('./StudyModal'));
const ToolsModal = lazy(() => import('./ToolsModal'));
const VoiceChatModal = lazy(() => import('./VoiceChatModal'));

const SLASH_COMMANDS = [
  {
    cmd: '/summarize',
    label: 'Summarize',
    desc: 'Condense text into clear key points',
    template: 'Summarize the following clearly with bullet points:\n\n',
  },
  {
    cmd: '/quiz',
    label: 'Quiz Me',
    desc: 'Generate a short practice quiz',
    template: 'Create a 5-question multiple-choice quiz with answers on: ',
  },
  {
    cmd: '/code',
    label: 'Write Code',
    desc: 'Generate clean production-ready code',
    template: 'Write clean, well-commented code for: ',
  },
  {
    cmd: '/debug',
    label: 'Debug Code',
    desc: 'Find bugs and suggest fixes',
    template: 'Find any bugs in this code and provide the fixed version:\n\n',
  },
  {
    cmd: '/translate',
    label: 'Translate',
    desc: 'Translate cleanly preserving tone',
    template: 'Translate the following naturally while preserving formatting:\n\n',
  },
  {
    cmd: '/grammar',
    label: 'Fix Grammar',
    desc: 'Polish grammar and clarity',
    template: 'Fix the grammar, spelling, and clarity of this text:\n\n',
  },
  {
    cmd: '/explain',
    label: 'Explain',
    desc: 'Break down concepts step by step',
    template: 'Explain this clearly step-by-step with examples:\n\n',
  },
];

const SPEECH_LANG_MAP = {
  en: 'en-US',
  ta: 'ta-IN',
  hi: 'hi-IN',
  te: 'te-IN',
  ml: 'ml-IN',
  es: 'es-ES',
};

function expandSlashCommand(text) {
  if (!text.startsWith('/')) return text;
  const matched = SLASH_COMMANDS.find(
    (item) =>
      text === item.cmd
      || text.startsWith(`${item.cmd} `)
      || text.startsWith(`${item.cmd}\n`)
  );
  if (!matched) return text;
  const rest = text.slice(matched.cmd.length).trim();
  if (!rest) return text;
  return `${matched.template}${rest}`;
}

const DEFAULT_PERSONALIZATION = {
  ai_memory_enabled: true,
  custom_instructions: '',
  persona: 'general',
  study_mode: false,
  response_tone: 'balanced',
  context_messages: 20,
  theme: getStoredTheme(),
  language: 'en',
};

function formatTime(isoValue) {
  if (!isoValue) return '';
  const date = new Date(isoValue);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function downloadBlob(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export default function ChatInterface({ user, onLogout, language, onLanguageChange }) {
  const t = TRANSLATIONS[language] || TRANSLATIONS.en;

  const [sessions, setSessions] = useState([]);
  const [folders, setFolders] = useState([]);
  const [activeFolderFilter, setActiveFolderFilter] = useState('all');
  const [activeId, setActiveId] = useState(null);

  const [isTemporary, setIsTemporary] = useState(false);
  const [tempSessionId, setTempSessionId] = useState(null);
  const [tempMessages, setTempMessages] = useState([]);

  const [personalization, setPersonalization] = useState(DEFAULT_PERSONALIZATION);
  const [memories, setMemories] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [attachedDocuments, setAttachedDocuments] = useState([]);

  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [viewportMetrics, setViewportMetrics] = useState(() => {
    if (typeof window === 'undefined') return { active: false, height: null, offsetTop: 0 };
    const vv = window.visualViewport;
    if (!vv) return { active: false, height: null, offsetTop: 0 };
    const active = vv.offsetTop > 0 || vv.height < window.innerHeight - 20;
    return {
      active,
      height: Math.round(vv.height),
      offsetTop: Math.round(vv.offsetTop),
    };
  });

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;

    document.documentElement.classList.add('chat-locked');
    document.body.classList.add('chat-locked');

    const syncViewport = () => {
      const vv = window.visualViewport;
      if (!vv) return;
      const nextHeight = Math.round(vv.height);
      const nextOffsetTop = Math.round(vv.offsetTop);
      const nextActive = nextOffsetTop > 0 || nextHeight < window.innerHeight - 20;
      setViewportMetrics((prev) =>
        prev.active === nextActive &&
        prev.height === nextHeight &&
        prev.offsetTop === nextOffsetTop
          ? prev
          : { active: nextActive, height: nextHeight, offsetTop: nextOffsetTop }
      );
      if (window.scrollY !== 0 || window.scrollX !== 0) {
        window.scrollTo(0, 0);
      }
    };

    syncViewport();
    const vv = window.visualViewport;
    if (vv) {
      vv.addEventListener('resize', syncViewport);
      vv.addEventListener('scroll', syncViewport);
    }
    window.addEventListener('resize', syncViewport);
    window.addEventListener('scroll', syncViewport, { passive: true });
    window.addEventListener('orientationchange', syncViewport);
    window.addEventListener('pageshow', syncViewport);

    return () => {
      document.documentElement.classList.remove('chat-locked');
      document.body.classList.remove('chat-locked');
      if (vv) {
        vv.removeEventListener('resize', syncViewport);
        vv.removeEventListener('scroll', syncViewport);
      }
      window.removeEventListener('resize', syncViewport);
      window.removeEventListener('scroll', syncViewport);
      window.removeEventListener('orientationchange', syncViewport);
      window.removeEventListener('pageshow', syncViewport);
    };
  }, []);
  const [copiedId, setCopiedId] = useState(null);
  const [exportingKey, setExportingKey] = useState(null);
  const [savedMemoryIdx, setSavedMemoryIdx] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(() =>
    window.matchMedia('(min-width: 768px)').matches
  );
  const [editingSessionId, setEditingSessionId] = useState(null);
  const [editedTitle, setEditedTitle] = useState('');
  const [savingRename, setSavingRename] = useState(false);
  const [editingMessageIndex, setEditingMessageIndex] = useState(null);
  const [editedMessageText, setEditedMessageText] = useState('');
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [tempFeedback, setTempFeedback] = useState({});
  const [now, setNow] = useState(() => new Date());

  const [showPlusMenu, setShowPlusMenu] = useState(false);
  const [showPersonalization, setShowPersonalization] = useState(false);
  const [showDocuments, setShowDocuments] = useState(false);
  const [showVoiceChat, setShowVoiceChat] = useState(false);
  const [showStudyModal, setShowStudyModal] = useState(false);
  const [showBookmarksModal, setShowBookmarksModal] = useState(false);
  const [attachedImages, setAttachedImages] = useState([]);
  const [pwaPrompt, setPwaPrompt] = useState(() =>
    typeof window !== 'undefined' ? window.__pwaInstallPrompt || null : null
  );
  const [isStandalone, setIsStandalone] = useState(() =>
    typeof window !== 'undefined'
      ? Boolean(
          window.matchMedia?.('(display-mode: standalone)').matches ||
            window.navigator?.standalone === true
        )
      : false
  );
  const [comparePrompt, setComparePrompt] = useState(null);
  const [speakingId, setSpeakingId] = useState(null);
  const [toolsModalState, setToolsModalState] = useState({
    open: false,
    tab: 'tools',
    tool: 'code_explain',
  });
  const [showShortcuts, setShowShortcuts] = useState(false);

  const messagesScrollRef = useRef(null);
  const messagesEndRef = useRef(null);
  const abortControllerRef = useRef(null);
  const renameInputRef = useRef(null);
  const searchInputRef = useRef(null);
  const composerInputRef = useRef(null);
  const photoInputRef = useRef(null);
  const plusMenuRef = useRef(null);
  const tempSessionIdRef = useRef(null);
  const isTemporaryRef = useRef(false);

  const activeSession = sessions.find((session) => session.id === activeId);
  const messages = isTemporary ? tempMessages : (activeSession?.messages || []);
  const theme = personalization.theme === 'light' ? 'light' : 'dark';
  const activePersona = PERSONAS.find((item) => item.id === personalization.persona) || PERSONAS[0];

  useEffect(() => {
    document.documentElement.classList.toggle('theme-light', theme === 'light');
    document.documentElement.classList.toggle('theme-dark', theme === 'dark');
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', theme === 'light' ? '#f7f7f8' : '#000000');
    }
    setStoredTheme(theme);
    return () => {
      document.documentElement.classList.remove('theme-light', 'theme-dark');
    };
  }, [theme]);

  useEffect(() => {
    const desktopQuery = window.matchMedia('(min-width: 768px)');
    const syncSidebar = (event) => setSidebarOpen(event.matches);
    desktopQuery.addEventListener('change', syncSidebar);
    return () => desktopQuery.removeEventListener('change', syncSidebar);
  }, []);

  useEffect(() => {
    if (editingSessionId) {
      renameInputRef.current?.focus();
      renameInputRef.current?.select();
    }
  }, [editingSessionId]);

  useEffect(() => {
    let cancelled = false;
    Promise.allSettled([
      api.listConversations(),
      api.listFolders(),
      api.getPersonalization(),
      api.listMemories(),
      api.listDocuments(),
    ]).then(([convRes, folderRes, prefRes, memRes, docRes]) => {
      if (cancelled) return;
      if (convRes.status === 'fulfilled') setSessions(convRes.value);
      else setError(convRes.reason.message);
      if (folderRes.status === 'fulfilled') setFolders(folderRes.value);
      if (prefRes.status === 'fulfilled') {
        setPersonalization(prefRes.value);
        if (prefRes.value?.language) {
          onLanguageChange?.(prefRes.value.language);
        }
      }
      if (memRes.status === 'fulfilled') setMemories(memRes.value);
      if (docRes.status === 'fulfilled') setDocuments(docRes.value);
    });
    return () => {
      cancelled = true;
      abortControllerRef.current?.abort();
      window.speechSynthesis?.cancel?.();
    };
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const onBeforeInstall = (event) => {
      event.preventDefault();
      window.__pwaInstallPrompt = event;
      setPwaPrompt(event);
    };
    const onAppInstalled = () => {
      window.__pwaInstallPrompt = null;
      setPwaPrompt(null);
      setIsStandalone(true);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  useEffect(() => {
    if (!messages.length && !loading) return;
    const container = messagesScrollRef.current;
    if (container) {
      container.scrollTop = container.scrollHeight;
    } else {
      messagesEndRef.current?.scrollIntoView({ behavior: 'auto', block: 'end' });
    }
  }, [messages, loading]);

  useEffect(() => {
    tempSessionIdRef.current = tempSessionId;
  }, [tempSessionId]);

  useEffect(() => {
    isTemporaryRef.current = isTemporary;
  }, [isTemporary]);

  useEffect(() => {
    if (!showPlusMenu) return undefined;
    const handleOutsideClick = (event) => {
      if (plusMenuRef.current && !plusMenuRef.current.contains(event.target)) {
        setShowPlusMenu(false);
      }
    };
    document.addEventListener('pointerdown', handleOutsideClick);
    return () => document.removeEventListener('pointerdown', handleOutsideClick);
  }, [showPlusMenu]);

  useEffect(() => {
    const cleanupOnExit = () => {
      if (tempSessionIdRef.current) {
        api.deleteTemporaryChat(tempSessionIdRef.current, { keepalive: true }).catch(() => {});
      }
    };
    window.addEventListener('beforeunload', cleanupOnExit);
    return () => {
      window.removeEventListener('beforeunload', cleanupOnExit);
      cleanupOnExit();
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (event) => {
      const mod = event.ctrlKey || event.metaKey;
      if (event.key === 'Escape') {
        if (loading) {
          abortControllerRef.current?.abort();
        } else if (showPlusMenu) {
          setShowPlusMenu(false);
        } else if (showShortcuts) {
          setShowShortcuts(false);
        } else if (showPersonalization) {
          setShowPersonalization(false);
        } else if (showDocuments) {
          setShowDocuments(false);
        } else if (showVoiceChat) {
          setShowVoiceChat(false);
        } else if (showStudyModal) {
          setShowStudyModal(false);
        } else if (showBookmarksModal) {
          setShowBookmarksModal(false);
        } else if (comparePrompt) {
          setComparePrompt(null);
        } else if (toolsModalState.open) {
          setToolsModalState((prev) => ({ ...prev, open: false }));
        }
        return;
      }
      if (!mod) return;
      if (event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSidebarOpen(true);
        window.setTimeout(() => searchInputRef.current?.focus(), 50);
      } else if (event.key === '/') {
        event.preventDefault();
        setShowShortcuts((v) => !v);
      } else if (event.shiftKey && event.key.toLowerCase() === 'p') {
        event.preventDefault();
        if (!loading) {
          if (isTemporaryRef.current) exitTemporaryMode();
          else enterTemporaryMode();
        }
      } else if (event.shiftKey && event.key.toLowerCase() === 'o') {
        event.preventDefault();
        handleNewChat();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  const updateSession = (id, updater) => {
    setSessions((previous) =>
      previous.map((session) => (session.id === id ? updater(session) : session))
    );
  };

  const closeSidebarOnMobile = () => {
    if (!window.matchMedia('(min-width: 768px)').matches) {
      setSidebarOpen(false);
    }
  };

  const clearTemporaryState = (options = {}) => {
    const existingSessionId = tempSessionIdRef.current;
    tempSessionIdRef.current = null;
    setTempSessionId(null);
    setTempMessages([]);
    setTempFeedback({});
    if (existingSessionId) {
      api.deleteTemporaryChat(existingSessionId, options).catch(() => {});
    }
  };

  const enterTemporaryMode = async () => {
    if (loading) return;
    clearTemporaryState();
    isTemporaryRef.current = true;
    setIsTemporary(true);
    setEditingMessageIndex(null);
    setShowPlusMenu(false);
    setInput('');
    setError('');
    closeSidebarOnMobile();

    try {
      const created = await api.createTemporaryChat();
      if (!isTemporaryRef.current) {
        api.deleteTemporaryChat(created.session_id).catch(() => {});
        return;
      }
      tempSessionIdRef.current = created.session_id;
      setTempSessionId(created.session_id);
    } catch (requestError) {
      if (isTemporaryRef.current) setError(requestError.message);
    }
  };

  const exitTemporaryMode = () => {
    if (loading) return;
    isTemporaryRef.current = false;
    setIsTemporary(false);
    clearTemporaryState();
    setEditingMessageIndex(null);
    setShowPlusMenu(false);
    setInput('');
    setError('');
  };

  const handleNewChat = () => {
    if (loading) return;
    if (isTemporaryRef.current) {
      isTemporaryRef.current = false;
      setIsTemporary(false);
      clearTemporaryState();
    }
    setActiveId(null);
    setEditingMessageIndex(null);
    setInput('');
    closeSidebarOnMobile();
    setError('');
  };

  const handleCopy = async (text, id) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1500);
    } catch {
      setError('Could not copy the message to the clipboard.');
    }
  };

  const compressImageForChat = (file) =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Could not read the selected image.'));
      reader.onload = () => {
        const img = new window.Image();
        img.onerror = () => reject(new Error('Unsupported or corrupted image file.'));
        img.onload = () => {
          const maxDim = 1024;
          const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          canvas.getContext('2d').drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', 0.85));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });

  const handleAttachPhotoFiles = async (fileList) => {
    const files = Array.from(fileList || []).filter((f) => f.type?.startsWith('image/'));
    if (!files.length) return;
    setError('');
    try {
      const remainingSlots = Math.max(0, 3 - attachedImages.length);
      if (remainingSlots === 0) {
        setError('Maximum 3 images can be attached per message.');
        return;
      }
      const compressed = await Promise.all(
        files.slice(0, remainingSlots).map((f) => compressImageForChat(f))
      );
      setAttachedImages((prev) => [...prev, ...compressed].slice(0, 3));
    } catch (err) {
      setError(err.message);
    }
  };

  const handleComposerPaste = (event) => {
    const items = Array.from(event.clipboardData?.items || []);
    const imageFiles = items
      .filter((item) => item.kind === 'file' && item.type.startsWith('image/'))
      .map((item) => item.getAsFile())
      .filter(Boolean);
    if (imageFiles.length > 0) {
      event.preventDefault();
      handleAttachPhotoFiles(imageFiles);
    }
  };

  const sendMessage = async (
    textToSend = input,
    { truncateTo, documentOverride, rethrow = false } = {}
  ) => {
    const activeImages = [...attachedImages];
    const rawUserText = textToSend.trim() || (activeImages.length ? 'Analyze and explain the attached image(s).' : '');
    const userText = expandSlashCommand(rawUserText);
    if ((!userText && activeImages.length === 0) || loading) return;
    setInput('');
    setAttachedImages([]);
    setError('');
    setEditingMessageIndex(null);
    setShowPlusMenu(false);
    setLoading(true);
    const activeDocIds = documentOverride
      ? [documentOverride.id]
      : attachedDocuments.map((doc) => doc.id).slice(0, 3);

    if (isTemporaryRef.current) {
      try {
        let sessionId = tempSessionIdRef.current;
        if (!sessionId) {
          const created = await api.createTemporaryChat();
          if (!isTemporaryRef.current) {
            api.deleteTemporaryChat(created.session_id).catch(() => {});
            return;
          }
          sessionId = created.session_id;
          tempSessionIdRef.current = sessionId;
          setTempSessionId(sessionId);
        }

        const userMessage = {
          role: 'user',
          text: userText,
          images: activeImages,
          created_at: new Date().toISOString(),
        };
        const assistantMessage = {
          role: 'assistant',
          text: '',
          created_at: new Date().toISOString(),
        };
        setTempMessages((previous) => {
          const base = truncateTo !== undefined ? previous.slice(0, truncateTo) : previous;
          return [...base, userMessage, assistantMessage];
        });

        const controller = new AbortController();
        abortControllerRef.current = controller;
        let responseText = '';
        await api.streamTemporaryChat({
          sessionId,
          message: userText,
          language,
          truncateTo,
          documentIds: activeDocIds,
          images: activeImages,
          persona: personalization.persona,
          studyMode: personalization.study_mode,
          signal: controller.signal,
          onToken: (token) => {
            responseText += token;
            setTempMessages((previous) =>
              previous.map((message, index) =>
                index === previous.length - 1 ? { ...message, text: responseText } : message
              )
            );
          },
        });
        return responseText;
      } catch (requestError) {
        if (requestError.name !== 'AbortError') setError(requestError.message);
        setTempMessages((previous) => previous.filter((message) => message.text !== ''));
        if (rethrow) throw requestError;
      } finally {
        abortControllerRef.current = null;
        setLoading(false);
      }
    }

    let session = activeSession;
    try {
      if (!session) {
        const folderId =
          activeFolderFilter !== 'all' && activeFolderFilter !== 'archived'
            ? activeFolderFilter
            : null;
        session = await api.createConversation('New Chat', folderId);
        setSessions((previous) => [session, ...previous]);
        setActiveId(session.id);
      }
      const baseMessages =
        truncateTo !== undefined ? session.messages.slice(0, truncateTo) : session.messages;
      const userMessage = {
        role: 'user',
        text: userText,
        images: activeImages,
        created_at: new Date().toISOString(),
      };
      const assistantMessage = {
        role: 'assistant',
        text: '',
        created_at: new Date().toISOString(),
      };
      const title = baseMessages.length === 0 ? userText.slice(0, 60) : session.title;
      updateSession(session.id, (current) => ({
        ...current,
        title,
        messages: [...baseMessages, userMessage, assistantMessage],
      }));

      const controller = new AbortController();
      abortControllerRef.current = controller;
      let responseText = '';
      await api.streamChat({
        conversationId: session.id,
        message: userText,
        language,
        truncateTo,
        documentIds: activeDocIds,
        images: activeImages,
        persona: personalization.persona,
        studyMode: personalization.study_mode,
        signal: controller.signal,
        onTitle: (smartTitle) => {
          updateSession(session.id, (current) => ({
            ...current,
            title: smartTitle,
          }));
        },
        onToken: (token) => {
          responseText += token;
          updateSession(session.id, (current) => ({
            ...current,
            messages: current.messages.map((message, index) =>
              index === current.messages.length - 1
                ? { ...message, text: responseText }
                : message
            ),
          }));
        },
      });
      if (personalization.ai_memory_enabled && /^remember\b/i.test(userText)) {
        api.listMemories().then(setMemories).catch(() => {});
      }
      return responseText;
    } catch (requestError) {
      if (requestError.name !== 'AbortError') setError(requestError.message);
      if (session) {
        updateSession(session.id, (current) => ({
          ...current,
          messages: current.messages.filter((message) => message.text !== ''),
        }));
      }
      if (rethrow) throw requestError;
    } finally {
      abortControllerRef.current = null;
      setLoading(false);
    }
  };

  const handleContinueGenerating = async () => {
    if (loading || messages.length === 0) return;
    const lastIndex = messages.length - 1;
    const lastMsg = messages[lastIndex];
    if (lastMsg?.role !== 'assistant') return;

    setError('');
    setLoading(true);
    const originalText = lastMsg.text;
    const controller = new AbortController();
    abortControllerRef.current = controller;
    let continuation = '';

    try {
      if (isTemporary) {
        const sessionId = tempSessionIdRef.current;
        if (!sessionId) throw new Error('Temporary chat session is no longer active.');
        await api.streamTemporaryChat({
          sessionId,
          message: 'Continue seamlessly from where you stopped.',
          language,
          continueLast: true,
          documentIds: attachedDocuments.map((doc) => doc.id).slice(0, 3),
          persona: personalization.persona,
          studyMode: personalization.study_mode,
          signal: controller.signal,
          onToken: (token) => {
            continuation += token;
            setTempMessages((previous) =>
              previous.map((msg, idx) =>
                idx === lastIndex ? { ...msg, text: `${originalText}${continuation}` } : msg
              )
            );
          },
        });
      } else if (activeSession) {
        await api.streamChat({
          conversationId: activeSession.id,
          message: 'Continue seamlessly from where you stopped.',
          language,
          continueLast: true,
          documentIds: attachedDocuments.map((doc) => doc.id).slice(0, 3),
          persona: personalization.persona,
          studyMode: personalization.study_mode,
          signal: controller.signal,
          onToken: (token) => {
            continuation += token;
            updateSession(activeSession.id, (current) => ({
              ...current,
              messages: current.messages.map((msg, idx) =>
                idx === lastIndex ? { ...msg, text: `${originalText}${continuation}` } : msg
              ),
            }));
          },
        });
      }
    } catch (requestError) {
      if (requestError.name !== 'AbortError') setError(requestError.message);
    } finally {
      abortControllerRef.current = null;
      setLoading(false);
    }
  };

  const handleRegenerate = async (messageIndex) => {
    if (loading) return;
    if (!isTemporary && !activeSession) return;
    const previousUserMessage = [...messages.slice(0, messageIndex)]
      .reverse()
      .find((message) => message.role === 'user');
    const originalText = messages[messageIndex]?.text || '';
    if (!previousUserMessage) return;

    setError('');
    setLoading(true);
    const truncateTo = Math.max(0, messageIndex - 1);

    if (isTemporary) {
      const sessionId = tempSessionIdRef.current;
      if (!sessionId) {
        setLoading(false);
        setError('Temporary chat session is no longer active.');
        return;
      }
      setTempMessages((previous) =>
        previous
          .slice(0, messageIndex + 1)
          .map((message, index) => (index === messageIndex ? { ...message, text: '' } : message))
      );

      const controller = new AbortController();
      abortControllerRef.current = controller;
      let responseText = '';
      try {
        await api.streamTemporaryChat({
          sessionId,
          message: previousUserMessage.text,
          language,
          truncateTo,
          documentIds: attachedDocuments.map((doc) => doc.id).slice(0, 3),
          persona: personalization.persona,
          studyMode: personalization.study_mode,
          signal: controller.signal,
          onToken: (token) => {
            responseText += token;
            setTempMessages((previous) =>
              previous.map((message, index) =>
                index === messageIndex ? { ...message, text: responseText } : message
              )
            );
          },
        });
      } catch (requestError) {
        setTempMessages((previous) =>
          previous.map((message, index) =>
            index === messageIndex ? { ...message, text: originalText } : message
          )
        );
        if (requestError.name !== 'AbortError') setError(requestError.message);
      } finally {
        abortControllerRef.current = null;
        setLoading(false);
      }
      return;
    }

    updateSession(activeSession.id, (current) => ({
      ...current,
      messages: current.messages
        .slice(0, messageIndex + 1)
        .map((message, index) => (index === messageIndex ? { ...message, text: '' } : message)),
    }));

    const controller = new AbortController();
    abortControllerRef.current = controller;
    let responseText = '';
    try {
      await api.streamChat({
        conversationId: activeSession.id,
        message: previousUserMessage.text,
        language,
        truncateTo,
        documentIds: attachedDocuments.map((doc) => doc.id).slice(0, 3),
        persona: personalization.persona,
        studyMode: personalization.study_mode,
        signal: controller.signal,
        onToken: (token) => {
          responseText += token;
          updateSession(activeSession.id, (current) => ({
            ...current,
            messages: current.messages.map((message, index) =>
              index === messageIndex ? { ...message, text: responseText } : message
            ),
          }));
        },
      });
    } catch (requestError) {
      updateSession(activeSession.id, (current) => ({
        ...current,
        messages: current.messages.map((message, index) =>
          index === messageIndex ? { ...message, text: originalText } : message
        ),
      }));
      if (requestError.name !== 'AbortError') setError(requestError.message);
    } finally {
      abortControllerRef.current = null;
      setLoading(false);
    }
  };

  const handleClearContext = async () => {
    if (loading) return;
    if (isTemporary) {
      await enterTemporaryMode();
      return;
    }
    if (!activeSession) return;
    try {
      const updated = await api.clearConversation(activeSession.id);
      updateSession(activeSession.id, () => updated);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDownloadReplyFile = async (text, index, format) => {
    const key = `${index}-${format}`;
    if (exportingKey) return;
    setExportingKey(key);
    setError('');
    const title = isTemporary ? 'Harsha AI Response' : activeSession?.title || 'Harsha AI Response';
    const baseName = `harsha-ai-reply-${index + 1}`;
    try {
      if (format === 'pdf') {
        const blob = await generatePdfBlob(title, text);
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${baseName}.pdf`;
        a.click();
        URL.revokeObjectURL(url);
      } else if (format === 'docx') {
        const blob = await api.exportDocx(title, text);
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${baseName}.docx`;
        a.click();
        URL.revokeObjectURL(url);
      } else {
        downloadBlob(text, `${baseName}.md`, 'text/markdown;charset=utf-8');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setExportingKey(null);
    }
  };

  const handleExportChat = async (format) => {
    if (!messages.length || exportingKey) return;
    const key = `full-${format}`;
    setExportingKey(key);
    setError('');
    const title = isTemporary ? 'Temporary Chat' : activeSession?.title || 'Harsha AI Chat';
    const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'chat';
    try {
      if (format === 'pdf' || format === 'docx') {
        const fullMarkdown = messages
          .map((msg) => {
            const speaker = msg.role === 'user' ? displayName || 'User' : 'Harsha AI';
            const time = formatTime(msg.created_at);
            return `## ${speaker}${time ? ` (${time})` : ''}\n\n${msg.text}`;
          })
          .join('\n\n');
        const blob =
          format === 'pdf'
            ? await generatePdfBlob(title, fullMarkdown)
            : await api.exportDocx(title, fullMarkdown);
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = `${slug}-conversation.${format}`;
        anchor.click();
        URL.revokeObjectURL(url);
        return;
      }
      if (format === 'md') {
        const md = [
          `# ${title}`,
          '',
          ...messages.flatMap((msg) => [
            `## ${msg.role === 'user' ? displayName || 'User' : 'Harsha AI'} (${formatTime(msg.created_at)})`,
            '',
            msg.text,
            '',
          ]),
        ].join('\n');
        downloadBlob(md, `${slug}.md`, 'text/markdown;charset=utf-8');
        return;
      }
      const txt = [
        title,
        '='.repeat(title.length),
        '',
        ...messages.flatMap((msg) => [
          `[${msg.role === 'user' ? displayName || 'User' : 'Harsha AI'} - ${formatTime(msg.created_at)}]`,
          msg.text,
          '',
        ]),
      ].join('\n');
      downloadBlob(txt, `${slug}.txt`, 'text/plain;charset=utf-8');
    } catch (err) {
      setError(err.message);
    } finally {
      setExportingKey(null);
    }
  };

  const handleDelete = async (session, event) => {
    event.stopPropagation();
    try {
      await api.deleteConversation(session.id);
      const remaining = sessions.filter((item) => item.id !== session.id);
      setSessions(remaining);
      if (activeId === session.id) setActiveId(remaining[0]?.id || null);
    } catch (requestError) {
      setError(requestError.message);
    }
  };

  const handleClearAllChats = async () => {
    if (loading) return;
    try {
      await api.clearAllConversations();
      setSessions([]);
      setActiveId(null);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleRename = (session, event) => {
    event.stopPropagation();
    if (savingRename) return;
    setError('');
    setEditingSessionId(session.id);
    setEditedTitle(session.title);
  };

  const cancelRename = () => {
    if (savingRename) return;
    setEditingSessionId(null);
    setEditedTitle('');
  };

  const handleSaveRename = async (session) => {
    const title = editedTitle.trim();
    if (!title) {
      setError('Conversation title cannot be empty.');
      return;
    }
    if (title === session.title) {
      cancelRename();
      return;
    }
    setSavingRename(true);
    try {
      const updated = await api.renameConversation(session.id, title);
      updateSession(session.id, () => updated);
      setEditingSessionId(null);
      setEditedTitle('');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSavingRename(false);
    }
  };

  const handlePin = async (session, event) => {
    event.stopPropagation();
    try {
      const updated = await api.pinConversation(session.id, !session.pinned);
      updateSession(session.id, () => updated);
      setSessions((previous) =>
        [...previous].sort((a, b) => Number(b.pinned) - Number(a.pinned))
      );
    } catch (requestError) {
      setError(requestError.message);
    }
  };

  const handleArchive = async (session, event) => {
    event.stopPropagation();
    try {
      const updated = await api.archiveConversation(session.id, !session.archived);
      updateSession(session.id, () => updated);
      if (activeId === session.id && updated.archived) {
        setActiveId(null);
      }
    } catch (err) {
      setError(err.message);
    }
  };

  const handleAssignFolder = async (conversationId, folderId) => {
    try {
      const updated = await api.assignConversationFolder(conversationId, folderId);
      updateSession(conversationId, () => updated);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleCreateFolder = async (name) => {
    try {
      const folder = await api.createFolder(name);
      setFolders((prev) => [...prev, folder].sort((a, b) => a.name.localeCompare(b.name)));
      return folder;
    } catch (err) {
      setError(err.message);
      return null;
    }
  };

  const handleDeleteFolder = async (folderId) => {
    try {
      await api.deleteFolder(folderId);
      setFolders((prev) => prev.filter((item) => item.id !== folderId));
      setSessions((prev) =>
        prev.map((item) => (item.folder_id === folderId ? { ...item, folder_id: null } : item))
      );
      if (activeFolderFilter === folderId) setActiveFolderFilter('all');
    } catch (err) {
      setError(err.message);
    }
  };

  const toggleFeedback = async (index, value) => {
    const currentVal = messages[index]?.feedback;
    const nextVal = currentVal === value ? null : value;
    if (isTemporary) {
      setTempFeedback((prev) => ({
        ...prev,
        [index]: prev[index] === value ? null : value,
      }));
      return;
    }
    if (!activeSession) return;
    try {
      const updated = await api.setMessageFeedback(activeSession.id, index, nextVal);
      updateSession(activeSession.id, () => updated);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleUpdatePersonalization = async (patch, { localOnly = false } = {}) => {
    setPersonalization((prev) => ({ ...prev, ...patch }));
    if (patch.language !== undefined) {
      onLanguageChange?.(patch.language);
    }
    if (localOnly) return;
    const updated = await api.updatePersonalization(patch);
    setPersonalization(updated);
    if (updated?.language) {
      onLanguageChange?.(updated.language);
    }
  };

  const handleSetExpiry = async (session, event) => {
    event.stopPropagation();
    let nextHours = 24;
    if (session.expires_at) {
      const normalized =
        typeof session.expires_at === 'string' && !/[zZ]|[+-]\d{2}:?\d{2}$/.test(session.expires_at)
          ? `${session.expires_at}Z`
          : session.expires_at;
      const hoursLeft = (new Date(normalized).getTime() - Date.now()) / 3600000;
      nextHours = hoursLeft <= 25 ? 168 : null;
    }
    try {
      const updated = await api.setConversationExpiry(session.id, nextHours);
      updateSession(session.id, () => updated);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleToggleBookmark = async (index, currentBookmarked) => {
    if (isTemporary || !activeSession) return;
    try {
      const updated = await api.setMessageBookmark(
        activeSession.id,
        index,
        !currentBookmarked
      );
      updateSession(activeSession.id, () => updated);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleReadAloud = (text, id) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setError('Read aloud is not supported in this browser.');
      return;
    }
    if (speakingId === id) {
      window.speechSynthesis.cancel();
      setSpeakingId(null);
      return;
    }
    window.speechSynthesis.cancel();
    const cleaned = text
      .replace(/```[\s\S]*?```/g, ' code block ')
      .replace(/[#*_`>|~-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!cleaned) return;
    const utterance = new SpeechSynthesisUtterance(cleaned);
    utterance.lang = SPEECH_LANG_MAP[language] || 'en-US';
    utterance.onend = () => setSpeakingId((cur) => (cur === id ? null : cur));
    utterance.onerror = () => setSpeakingId((cur) => (cur === id ? null : cur));
    setSpeakingId(id);
    window.speechSynthesis.speak(utterance);
  };

  const handleAddMemory = async (content) => {
    const created = await api.createMemory(content);
    setMemories((prev) => [created, ...prev.filter((item) => item.id !== created.id)]);
  };

  const handleSaveMessageToMemory = async (text, idx) => {
    if (isTemporary || !personalization.ai_memory_enabled) return;
    const snippet = text.trim().slice(0, 480);
    if (snippet.length < 2) return;
    try {
      await handleAddMemory(snippet);
      setSavedMemoryIdx(idx);
      window.setTimeout(() => setSavedMemoryIdx(null), 1500);
    } catch (err) {
      setError(err.message);
    }
  };

  const displayName = user?.name?.trim() || user?.email?.split('@')[0] || '';
  const hour = now.getHours();
  const greeting =
    hour >= 5 && hour < 12
      ? t.goodMorning
      : hour >= 12 && hour < 17
        ? t.goodAfternoon
        : hour >= 17 && hour < 21
          ? t.goodEvening
          : t.goodNight || 'Good Night';
  const trimmedInput = input.trimStart();
  const slashMatches =
    trimmedInput.startsWith('/') && !trimmedInput.includes(' ') && !trimmedInput.includes('\n')
      ? SLASH_COMMANDS.filter((item) => item.cmd.startsWith(trimmedInput.toLowerCase()))
      : [];

  return (
    <div
      className={`chat-app fixed inset-0 flex flex-col overflow-hidden ${theme === 'light' ? 'theme-light' : 'theme-dark'}`}
      style={
        viewportMetrics.active && viewportMetrics.height
          ? {
              top: `${viewportMetrics.offsetTop}px`,
              bottom: 'auto',
              height: `${viewportMetrics.height}px`,
              maxHeight: `${viewportMetrics.height}px`,
            }
          : undefined
      }
    >
      <Sidebar
        t={t}
        user={user}
        displayName={displayName}
        sidebarOpen={sidebarOpen}
        setSidebarOpen={setSidebarOpen}
        loading={loading}
        isTemporary={isTemporary}
        enterTemporaryMode={enterTemporaryMode}
        exitTemporaryMode={exitTemporaryMode}
        handleNewChat={handleNewChat}
        search={search}
        setSearch={setSearch}
        searchInputRef={searchInputRef}
        folders={folders}
        activeFolderFilter={activeFolderFilter}
        setActiveFolderFilter={setActiveFolderFilter}
        onCreateFolder={handleCreateFolder}
        onDeleteFolder={handleDeleteFolder}
        sessions={sessions}
        activeId={activeId}
        onSelectSession={(session) => {
          if (!loading && editingSessionId !== session.id) {
            if (isTemporaryRef.current) {
              isTemporaryRef.current = false;
              setIsTemporary(false);
              clearTemporaryState();
            }
            setActiveId(session.id);
            setEditingMessageIndex(null);
            closeSidebarOnMobile();
          }
        }}
        editingSessionId={editingSessionId}
        editedTitle={editedTitle}
        setEditedTitle={setEditedTitle}
        savingRename={savingRename}
        renameInputRef={renameInputRef}
        handleSaveRename={handleSaveRename}
        cancelRename={cancelRename}
        handlePin={handlePin}
        handleArchive={handleArchive}
        handleAssignFolder={handleAssignFolder}
        onSetExpiry={handleSetExpiry}
        handleRename={handleRename}
        handleDelete={handleDelete}
        onClearAllChats={handleClearAllChats}
        onOpenPersonalization={() => setShowPersonalization(true)}
        onOpenDocuments={() => setShowDocuments(true)}
        onOpenTools={() => setToolsModalState({ open: true, tab: 'tools', tool: 'code_explain' })}
        onOpenStudy={() => setShowStudyModal(true)}
        onOpenBookmarks={() => setShowBookmarksModal(true)}
        canInstallPwa={!isStandalone}
        onInstallPwa={async () => {
          const promptEvent = pwaPrompt || window.__pwaInstallPrompt;
          if (!promptEvent) return 'manual';
          promptEvent.prompt();
          await promptEvent.userChoice.catch(() => {});
          window.__pwaInstallPrompt = null;
          setPwaPrompt(null);
          return 'prompted';
        }}
        theme={theme}
        onToggleTheme={() =>
          handleUpdatePersonalization({ theme: theme === 'dark' ? 'light' : 'dark' }).catch(() => {})
        }
        onLogout={() => {
          clearTemporaryState({ keepalive: true });
          onLogout();
        }}
      />

      <main
        className={`flex min-h-0 min-w-0 flex-1 flex-col transition-[margin] duration-200 ${
          sidebarOpen ? 'md:ml-72' : 'md:ml-0'
        }`}
      >
        <header className="sticky top-0 z-30 flex h-[54px] shrink-0 items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-main)] px-3 sm:h-[64px] sm:px-6">
          <div className="flex min-w-0 items-center gap-2">
            {!sidebarOpen && (
              <button
                onClick={() => setSidebarOpen(true)}
                className="rounded-xl bg-[var(--bg-elevated)] p-2 text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
                aria-label="Open navigation"
              >
                <Menu size={18} strokeWidth={1.7} />
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowPersonalization(true)}
              className="flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] sm:text-xs"
              title="Switch persona or personalization"
            >
              <Sparkles size={12} />
              <span className="truncate">{activePersona.short}</span>
            </button>
            {personalization.study_mode && (
              <button
                type="button"
                onClick={() =>
                  handleUpdatePersonalization({ study_mode: false }).catch(() => {})
                }
                className="hidden items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-active)] px-2.5 py-1 text-[11px] font-medium sm:flex"
                title="AI Study Mode is ON (click to disable)"
              >
                <BookOpen size={12} /> Study
              </button>
            )}
          </div>

          {isTemporary && (
            <div
              role="status"
              aria-label="Temporary Chat mode active"
              className="flex items-center gap-1.5 rounded-full border border-dashed border-[var(--text-secondary)] bg-[var(--bg-elevated)] px-3 py-1 text-xs font-medium"
            >
              <MessageSquareDashed size={14} />
              <span>Temporary Chat</span>
            </div>
          )}

          <div className="flex items-center gap-1.5">
            {isTemporary ? (
              <button
                type="button"
                onClick={exitTemporaryMode}
                disabled={loading}
                aria-label="Exit Temporary Chat"
                className="flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-active)] px-2.5 py-1.5 text-xs font-medium transition hover:opacity-90 disabled:opacity-40 sm:px-3"
              >
                <X size={14} />
                <span>
                  Exit<span className="hidden sm:inline"> Temporary</span>
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={enterTemporaryMode}
                disabled={loading}
                aria-label="Enable Temporary Chat"
                className="flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-40"
              >
                <MessageSquareDashed size={14} />
                <span className="hidden sm:inline">Temporary Chat</span>
              </button>
            )}
          </div>
        </header>

        <div
          ref={messagesScrollRef}
          className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-3 sm:px-6"
        >
          <div className="mx-auto flex min-h-full w-full min-w-0 max-w-[780px] flex-col">
            {messages.length === 0 && (
              isTemporary ? (
                <section className="flex flex-1 flex-col items-center justify-center px-4 text-center">
                  <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
                    <MessageSquareDashed size={26} />
                  </div>
                  <h1 className="font-serif text-[22px] font-normal tracking-tight sm:text-[25px]">
                    Temporary Chat
                  </h1>
                  <p className="mt-2.5 max-w-md text-xs leading-relaxed text-[var(--text-secondary)] sm:text-sm">
                    This conversation won&apos;t appear in your chat history, won&apos;t use previous chats as context, and won&apos;t be saved to memory. It clears automatically when you exit or refresh.
                  </p>
                  <p className="mt-2 max-w-md text-[11px] leading-relaxed text-[var(--text-muted)]">
                    Note: Temporary mode is not zero data retention — standard server security and AI provider operational logs may still be retained temporarily.
                  </p>
                </section>
              ) : (
                <section
                  className={`flex flex-1 flex-col items-center justify-center ${
                    viewportMetrics.height && viewportMetrics.height < 540 ? 'py-2' : 'py-3 sm:py-8'
                  }`}
                >
                  <div className="relative h-[52px] w-[min(260px,82vw)] shrink-0 overflow-hidden sm:h-[76px] sm:w-[min(340px,88vw)]">
                    <img
                      src="/harshaiq-logo.png"
                      alt="HarshaIQ AI Assistant"
                      width="512"
                      height="512"
                      fetchpriority="high"
                      className={`pointer-events-none absolute left-1/2 top-1/2 h-[420px] w-[420px] max-w-none -translate-x-1/2 -translate-y-1/2 sm:h-[520px] sm:w-[520px] ${
                        theme === 'light' ? 'invert hue-rotate-180 mix-blend-multiply' : 'mix-blend-screen'
                      }`}
                    />
                  </div>
                  <h1 className="mt-2 text-center font-serif text-[20px] font-normal tracking-tight sm:mt-3 sm:text-[25px]">
                    {greeting}, {displayName}
                  </h1>
                  <div className="mt-6 hidden w-full max-w-xl grid-cols-2 gap-2 md:grid">
                    {t.suggestions.map((suggestion) => (
                      <button
                        key={suggestion}
                        type="button"
                        onClick={() => sendMessage(suggestion)}
                        className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-left text-xs text-[var(--text-secondary)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                      >
                        {suggestion}
                      </button>
                    ))}
                  </div>
                </section>
              )
            )}

            {messages.length > 0 && (
              <section className="space-y-5 pb-7 pt-5">
                {messages.map((message, index) => {
                  const messageId = `${isTemporary ? 'temp' : activeId}-${index}`;
                  const msgFeedback = isTemporary ? tempFeedback[index] : message.feedback;
                  const isLastAssistant =
                    message.role === 'assistant' && index === messages.length - 1;

                  if (message.role === 'user') {
                    return (
                      <div key={`${message.created_at}-${index}`} className="group flex flex-col items-end gap-1">
                        {editingMessageIndex === index ? (
                          <div className="w-full max-w-[86%] space-y-2 rounded-[18px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 sm:max-w-[75%]">
                            <textarea
                              rows={3}
                              value={editedMessageText}
                              onChange={(event) => setEditedMessageText(event.target.value)}
                              className="w-full resize-none bg-transparent text-sm outline-none"
                            />
                            <div className="flex justify-end gap-2 text-xs">
                              <button
                                type="button"
                                onClick={() => setEditingMessageIndex(null)}
                                className="rounded-lg px-2.5 py-1 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                disabled={!editedMessageText.trim() || loading}
                                onClick={() =>
                                  sendMessage(editedMessageText, { truncateTo: index })
                                }
                                className="rounded-lg bg-[var(--accent-btn-bg)] px-3 py-1 font-semibold text-[var(--accent-btn-fg)] disabled:opacity-40"
                              >
                                Save &amp; Send
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="max-w-[86%] space-y-2 rounded-[18px] bg-[var(--bg-user-bubble)] px-4 py-3 text-[14px] leading-[1.5] sm:max-w-[75%]">
                            {Array.isArray(message.images) && message.images.length > 0 && (
                              <div className="flex flex-wrap gap-2">
                                {message.images.map((src, imgIdx) => (
                                  <img
                                    key={imgIdx}
                                    src={src}
                                    alt="Attached screenshot or photo"
                                    loading="lazy"
                                    className="max-h-40 rounded-xl border border-[var(--border-subtle)] object-contain"
                                  />
                                ))}
                              </div>
                            )}
                            <Suspense fallback={<div className="whitespace-pre-wrap">{message.text}</div>}>
                              <MarkdownRenderer content={message.text} />
                            </Suspense>
                          </div>
                        )}
                        <div className="flex items-center gap-2 px-1 text-[10px] text-[var(--text-muted)]">
                          <span>{formatTime(message.created_at)}</span>
                          <button
                            type="button"
                            onClick={() => handleCopy(message.text, `${messageId}-u`)}
                            title="Copy message"
                            className="opacity-0 transition hover:text-[var(--text-primary)] group-hover:opacity-100"
                          >
                            {copiedId === `${messageId}-u` ? <Check size={12} /> : <Copy size={12} />}
                          </button>
                          {!loading && editingMessageIndex !== index && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingMessageIndex(index);
                                setEditedMessageText(message.text);
                              }}
                              title="Edit previous message"
                              aria-label="Edit message"
                              className="opacity-0 transition hover:text-[var(--text-primary)] group-hover:opacity-100"
                            >
                              <Pencil size={12} />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div key={`${message.created_at}-${index}`} className="max-w-full text-[14px] leading-[1.55]">
                      {loading && isLastAssistant && !message.text ? (
                        <div className="flex items-center gap-2 py-2 text-xs text-[var(--text-muted)]">
                          <span className="h-2 w-2 animate-pulse rounded-full bg-[var(--text-secondary)]" />
                          <span>Thinking…</span>
                        </div>
                      ) : (
                        <Suspense fallback={<div className="whitespace-pre-wrap">{message.text}</div>}>
                          <MarkdownRenderer content={message.text} />
                        </Suspense>
                      )}

                      {message.text && (
                        <>
                          <div className="mt-2.5 flex flex-wrap items-center gap-3 text-[var(--text-muted)]">
                            <span className="text-[10px]">{formatTime(message.created_at)}</span>
                            <button
                              onClick={() => handleCopy(message.text, messageId)}
                              title={copiedId === messageId ? t.copied : t.copy}
                              aria-label={t.copy}
                              className="transition hover:text-[var(--text-primary)]"
                            >
                              {copiedId === messageId ? <Check size={14} /> : <Copy size={14} strokeWidth={1.6} />}
                            </button>
                            <button
                              onClick={() => toggleFeedback(index, 'up')}
                              title="Helpful"
                              aria-label="Helpful"
                              className={`transition hover:text-[var(--text-primary)] ${msgFeedback === 'up' ? 'text-[var(--text-primary)]' : ''}`}
                            >
                              <ThumbsUp size={14} strokeWidth={1.6} />
                            </button>
                            <button
                              onClick={() => toggleFeedback(index, 'down')}
                              title="Not helpful"
                              aria-label="Not helpful"
                              className={`transition hover:text-[var(--text-primary)] ${msgFeedback === 'down' ? 'text-[var(--text-primary)]' : ''}`}
                            >
                              <ThumbsDown size={14} strokeWidth={1.6} />
                            </button>
                            <button
                              onClick={() => handleReadAloud(message.text, messageId)}
                              title={speakingId === messageId ? 'Stop reading aloud' : 'Read aloud'}
                              aria-label={speakingId === messageId ? 'Stop reading aloud' : 'Read aloud'}
                              className={`transition hover:text-[var(--text-primary)] ${speakingId === messageId ? 'text-[var(--text-primary)]' : ''}`}
                            >
                              {speakingId === messageId ? (
                                <VolumeX size={14} strokeWidth={1.6} />
                              ) : (
                                <Volume2 size={14} strokeWidth={1.6} />
                              )}
                            </button>
                            {!isTemporary && activeSession && (
                              <button
                                type="button"
                                onClick={() => handleToggleBookmark(index, Boolean(message.bookmarked))}
                                title={message.bookmarked ? 'Remove bookmark' : 'Bookmark answer'}
                                aria-label={message.bookmarked ? 'Remove bookmark' : 'Bookmark answer'}
                                className={`transition hover:text-amber-400 ${message.bookmarked ? 'text-amber-400' : ''}`}
                              >
                                <Star
                                  size={14}
                                  strokeWidth={1.6}
                                  fill={message.bookmarked ? 'currentColor' : 'none'}
                                />
                              </button>
                            )}
                            {messages
                              .slice(0, index)
                              .some((item) => item.role === 'user') && (
                              <button
                                type="button"
                                onClick={() => {
                                  const promptText = [...messages.slice(0, index)]
                                    .reverse()
                                    .find((item) => item.role === 'user')?.text;
                                  if (promptText) setComparePrompt(promptText);
                                }}
                                title="Compare Concise vs Detailed answers"
                                aria-label="Compare answers"
                                className="transition hover:text-[var(--text-primary)]"
                              >
                                <Columns2 size={14} strokeWidth={1.6} />
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={Boolean(exportingKey)}
                              onClick={() => handleDownloadReplyFile(message.text, index, 'pdf')}
                              title="Download this response as PDF"
                              aria-label="Download PDF"
                              className="rounded border border-[var(--border-subtle)] px-1.5 py-0.5 text-[10px] font-medium transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-40"
                            >
                              {exportingKey === `${index}-pdf` ? '…' : 'PDF'}
                            </button>
                            <button
                              type="button"
                              disabled={Boolean(exportingKey)}
                              onClick={() => handleDownloadReplyFile(message.text, index, 'docx')}
                              title="Download this response as Word Document (DOCX)"
                              aria-label="Download DOCX"
                              className="rounded border border-[var(--border-subtle)] px-1.5 py-0.5 text-[10px] font-medium transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-40"
                            >
                              {exportingKey === `${index}-docx` ? '…' : 'DOCX'}
                            </button>
                            <button
                              onClick={() =>
                                downloadBlob(
                                  message.text,
                                  `harsha-ai-reply-${index + 1}.md`,
                                  'text/markdown;charset=utf-8'
                                )
                              }
                              title="Download response as Markdown"
                              aria-label="Download response"
                              className="transition hover:text-[var(--text-primary)]"
                            >
                              <Download size={14} strokeWidth={1.6} />
                            </button>
                            <button
                              onClick={() => handleRegenerate(index)}
                              title="Regenerate response"
                              aria-label="Regenerate response"
                              disabled={loading}
                              className="transition hover:text-[var(--text-primary)] disabled:opacity-40"
                            >
                              <RotateCw size={14} strokeWidth={1.6} />
                            </button>
                            {isLastAssistant && !loading && (
                              <button
                                type="button"
                                onClick={handleContinueGenerating}
                                title="Continue generating"
                                className="flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2 py-0.5 text-[11px] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                              >
                                <StepForward size={12} /> Continue
                              </button>
                            )}
                            {!isTemporary && personalization.ai_memory_enabled && (
                              <button
                                type="button"
                                onClick={() => handleSaveMessageToMemory(message.text, index)}
                                title="Save snippet to AI memory"
                                className="transition hover:text-[var(--text-primary)]"
                              >
                                {savedMemoryIdx === index ? <Check size={14} /> : <BookmarkPlus size={14} />}
                              </button>
                            )}
                          </div>
                          {isLastAssistant && !loading && (messages.length > 2 || /\b(pdf|docx|word|doc|document|conversation|chat)\b/i.test(messages[index - 1]?.text || '')) && (
                            <div className="mt-2.5 flex flex-wrap items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs">
                              <span className="text-[var(--text-secondary)]">Export full conversation:</span>
                              <button
                                type="button"
                                disabled={Boolean(exportingKey)}
                                onClick={() => handleExportChat('pdf')}
                                className="flex items-center gap-1 rounded-lg bg-[var(--bg-hover)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-active)] disabled:opacity-40"
                              >
                                <Download size={12} /> {exportingKey === 'full-pdf' ? 'Preparing…' : 'Full Chat PDF'}
                              </button>
                              <button
                                type="button"
                                disabled={Boolean(exportingKey)}
                                onClick={() => handleExportChat('docx')}
                                className="flex items-center gap-1 rounded-lg bg-[var(--bg-hover)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-active)] disabled:opacity-40"
                              >
                                <Download size={12} /> {exportingKey === 'full-docx' ? 'Preparing…' : 'Full Chat DOCX'}
                              </button>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  );
                })}
              </section>
            )}

            {error && (
              <div role="alert" className="mb-4 flex items-start gap-2 rounded-xl bg-red-500/15 px-4 py-3 text-sm text-[var(--text-error)]">
                <AlertCircle size={17} className="mt-0.5 shrink-0" />
                <span className="flex-1">{error}</span>
                <button onClick={() => setError('')} aria-label="Dismiss error"><X size={15} /></button>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>
        </div>

        <div className="shrink-0 px-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] pt-1.5 sm:px-6 sm:pb-5 sm:pt-2">
          <form
            onSubmit={(event) => { event.preventDefault(); sendMessage(); }}
            className={`mx-auto flex w-full max-w-[780px] flex-col rounded-[20px] bg-[var(--bg-elevated)] px-3 pb-2.5 pt-1.5 sm:px-4 ${
              isTemporary ? 'border border-dashed border-[var(--text-muted)]' : 'border border-[var(--border-subtle)]'
            }`}
          >
            <input
              ref={photoInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              multiple
              onChange={(event) => {
                handleAttachPhotoFiles(event.target.files);
                event.target.value = '';
              }}
              className="hidden"
            />
            {attachedImages.length > 0 && (
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                {attachedImages.map((src, imgIdx) => (
                  <div key={imgIdx} className="relative">
                    <img
                      src={src}
                      alt={`Attachment ${imgIdx + 1}`}
                      className="h-14 w-14 rounded-xl border border-[var(--border-subtle)] object-cover"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setAttachedImages((prev) => prev.filter((_, i) => i !== imgIdx))
                      }
                      aria-label={`Remove image ${imgIdx + 1}`}
                      className="absolute -right-1.5 -top-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-0.5 text-[var(--text-primary)] shadow"
                    >
                      <X size={11} />
                    </button>
                  </div>
                ))}
              </div>
            )}
            {attachedDocuments.length > 0 && (
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                {attachedDocuments.map((doc) => (
                  <div
                    key={doc.id}
                    className="flex max-w-[230px] items-center gap-1.5 rounded-xl bg-[var(--bg-main)] px-2.5 py-1 text-xs"
                  >
                    <FileText size={12} className="shrink-0" />
                    <span className="truncate font-medium">{doc.filename}</span>
                    <span className="text-[10px] uppercase text-[var(--text-muted)]">
                      {doc.file_type}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setAttachedDocuments((prev) => prev.filter((item) => item.id !== doc.id))
                      }
                      aria-label={`Detach ${doc.filename}`}
                      className="rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    >
                      <X size={12} />
                    </button>
                  </div>
                ))}
                {attachedDocuments.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setAttachedDocuments([])}
                    className="px-1.5 py-0.5 text-[10px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  >
                    Clear all
                  </button>
                )}
              </div>
            )}

            {slashMatches.length > 0 && (
              <div
                role="listbox"
                aria-label="Slash commands"
                className="mt-1.5 max-h-48 overflow-y-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-main)] p-1"
              >
                {slashMatches.map((item) => (
                  <button
                    key={item.cmd}
                    type="button"
                    onClick={() => {
                      setInput(`${item.cmd} `);
                      composerInputRef.current?.focus();
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition hover:bg-[var(--bg-hover)]"
                  >
                    <span>
                      <span className="font-mono font-semibold text-[var(--text-primary)]">
                        {item.cmd}
                      </span>{' '}
                      <span className="text-[var(--text-secondary)]">— {item.label}</span>
                    </span>
                    <span className="hidden truncate text-[10px] text-[var(--text-muted)] sm:inline">
                      {item.desc}
                    </span>
                  </button>
                ))}
              </div>
            )}

            <textarea
              ref={composerInputRef}
              rows={1}
              value={input}
              onChange={(event) => setInput(event.target.value)}
                onFocus={() => {
                const sync = () => {
                  window.scrollTo(0, 0);
                  const vv = window.visualViewport;
                  if (vv) {
                    const nextHeight = Math.round(vv.height);
                    const nextOffsetTop = Math.round(vv.offsetTop);
                    setViewportMetrics({
                      active: nextOffsetTop > 0 || nextHeight < window.innerHeight - 20,
                      height: nextHeight,
                      offsetTop: nextOffsetTop,
                    });
                  }
                };
                window.requestAnimationFrame(sync);
                window.setTimeout(sync, 80);
                window.setTimeout(sync, 250);
              }}
              onPaste={handleComposerPaste}
              onKeyDown={(event) => {
                if (event.key === 'Tab' && slashMatches.length > 0) {
                  event.preventDefault();
                  setInput(`${slashMatches[0].cmd} `);
                  return;
                }
                if (event.key === 'Enter' && !event.shiftKey) {
                  event.preventDefault();
                  sendMessage();
                }
              }}
              placeholder={
                isTemporary
                  ? 'Ask anything in temporary chat…'
                  : attachedDocuments.length > 0
                    ? `Ask about ${attachedDocuments.length === 1 ? attachedDocuments[0].filename : `${attachedDocuments.length} attached documents`}…`
                    : messages.length
                      ? t.placeholder
                      : t.homePlaceholder
              }
              disabled={loading}
              className="max-h-36 min-h-[44px] w-full resize-none bg-transparent px-1 py-2 text-base leading-6 text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none disabled:opacity-60 sm:min-h-[48px] sm:py-2.5 sm:text-sm"
            />
            <div className="flex items-center justify-between">
              <div ref={plusMenuRef} className="relative flex items-center">
                <button
                  type="button"
                  onClick={() => setShowPlusMenu((open) => !open)}
                  title="Attach docs or insert prompts"
                  aria-label="More options"
                  aria-expanded={showPlusMenu}
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--bg-main)] text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
                >
                  <Plus size={17} strokeWidth={1.7} />
                </button>
                {showPlusMenu && (
                  <div
                    role="menu"
                    className="absolute bottom-10 left-0 z-30 min-w-[160px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1.5 shadow-xl"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setShowPlusMenu(false);
                        photoInputRef.current?.click();
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
                    >
                      <ImagePlus size={14} />
                      <span>Attach Photo</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setShowPlusMenu(false);
                        setShowDocuments(true);
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
                    >
                      <Paperclip size={14} />
                      <span>Docs</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setShowPlusMenu(false);
                        setToolsModalState({ open: true, tab: 'prompts', tool: 'code_explain' });
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
                    >
                      <Wrench size={14} />
                      <span>Prompts</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setShowPlusMenu(false);
                        setShowVoiceChat(true);
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
                    >
                      <AudioLines size={14} />
                      <span>Voice Chat (5m/day)</span>
                    </button>
                  </div>
                )}
              </div>
              <div className="flex items-center gap-2">
                {loading ? (
                  <button
                    type="button"
                    onClick={() => abortControllerRef.current?.abort()}
                    title="Stop generating (Esc)"
                    aria-label="Stop generating"
                    className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--accent-btn-bg)] text-[var(--accent-btn-fg)]"
                  >
                    <Square size={14} fill="currentColor" />
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={!input.trim() && attachedImages.length === 0}
                    aria-label="Send message"
                    className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--accent-btn-bg)] text-[var(--accent-btn-fg)] transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Send size={16} fill="currentColor" />
                  </button>
                )}
              </div>
            </div>
          </form>
        </div>
      </main>

      <Suspense fallback={null}>
        <PersonalizationModal
          open={showPersonalization}
          onClose={() => setShowPersonalization(false)}
          personalization={personalization}
          onUpdatePersonalization={handleUpdatePersonalization}
          memories={memories}
          onAddMemory={handleAddMemory}
          onDeleteMemory={async (memoryId) => {
            await api.deleteMemory(memoryId);
            setMemories((prev) => prev.filter((item) => item.id !== memoryId));
          }}
          onClearMemories={async () => {
            await api.clearMemories();
            setMemories([]);
          }}
          onOpenStudyModal={() => setShowStudyModal(true)}
          onAccountDeleted={() => {
            clearTemporaryState({ keepalive: true });
            onLogout();
          }}
        />

        <DocumentModal
          open={showDocuments}
          onClose={() => setShowDocuments(false)}
          documents={documents}
          attachedDocuments={attachedDocuments}
          onDocumentUploaded={(doc) => {
            setDocuments((prev) => [doc, ...prev]);
            setAttachedDocuments((prev) => [doc, ...prev.filter((d) => d.id !== doc.id)].slice(0, 3));
          }}
          onDeleteDocument={async (docId) => {
            await api.deleteDocument(docId);
            setDocuments((prev) => prev.filter((item) => item.id !== docId));
            setAttachedDocuments((prev) => prev.filter((item) => item.id !== docId));
          }}
          onAttachDocuments={(docs) => {
            setAttachedDocuments(docs.slice(0, 3));
            composerInputRef.current?.focus();
          }}
          onSummarizeDocument={(doc) => {
            setAttachedDocuments([doc]);
            sendMessage(`Summarize the attached document "${doc.filename}" clearly with key points.`, {
              documentOverride: doc,
            });
          }}
        />

        <StudyModal
          open={showStudyModal}
          onClose={() => setShowStudyModal(false)}
          documents={documents}
          language={language}
        />

        <CompareModal
          open={Boolean(comparePrompt)}
          onClose={() => setComparePrompt(null)}
          prompt={comparePrompt || ''}
          language={language}
        />

        <SavedBookmarksModal
          open={showBookmarksModal}
          onClose={() => setShowBookmarksModal(false)}
          onJumpToConversation={(convId) => {
            if (isTemporaryRef.current) {
              isTemporaryRef.current = false;
              setIsTemporary(false);
              clearTemporaryState();
            }
            setActiveId(convId);
          }}
          onUnbookmark={(convId, idx) => {
            updateSession(convId, (cur) => ({
              ...cur,
              messages: cur.messages.map((m, i) => (i === idx ? { ...m, bookmarked: false } : m)),
            }));
          }}
        />

        <ToolsModal
          open={toolsModalState.open}
          onClose={() => setToolsModalState((prev) => ({ ...prev, open: false }))}
          initialTab={toolsModalState.tab}
          initialTool={toolsModalState.tool}
          onInsertPrompt={(prompt) => {
            setInput(prompt);
            window.setTimeout(() => composerInputRef.current?.focus(), 50);
          }}
        />

        <VoiceChatModal
          open={showVoiceChat}
          onClose={() => setShowVoiceChat(false)}
          language={language}
          isTemporary={isTemporary}
          onSendVoiceTurn={(text) => sendMessage(text, { rethrow: true })}
        />
      </Suspense>

      {showShortcuts && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Keyboard Shortcuts"
            className="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-5 text-[var(--text-primary)] shadow-2xl"
          >
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold">Keyboard Shortcuts</h2>
              <button
                type="button"
                onClick={() => setShowShortcuts(false)}
                className="rounded p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
              >
                <X size={16} />
              </button>
            </div>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between"><span>Send message</span><kbd className="rounded bg-[var(--bg-hover)] px-2 py-0.5">Enter</kbd></div>
              <div className="flex justify-between"><span>New line</span><kbd className="rounded bg-[var(--bg-hover)] px-2 py-0.5">Shift + Enter</kbd></div>
              <div className="flex justify-between"><span>Search conversations</span><kbd className="rounded bg-[var(--bg-hover)] px-2 py-0.5">Ctrl/Cmd + K</kbd></div>
              <div className="flex justify-between"><span>New normal chat</span><kbd className="rounded bg-[var(--bg-hover)] px-2 py-0.5">Ctrl/Cmd + Shift + O</kbd></div>
              <div className="flex justify-between"><span>Toggle Temporary Chat</span><kbd className="rounded bg-[var(--bg-hover)] px-2 py-0.5">Ctrl/Cmd + Shift + P</kbd></div>
              <div className="flex justify-between"><span>Stop / Close dialog</span><kbd className="rounded bg-[var(--bg-hover)] px-2 py-0.5">Esc</kbd></div>
              <div className="flex justify-between"><span>Shortcuts help</span><kbd className="rounded bg-[var(--bg-hover)] px-2 py-0.5">Ctrl/Cmd + /</kbd></div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
