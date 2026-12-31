const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';
const TOKEN_KEY = 'harsha_ai_access_token';
const USER_KEY = 'harsha_ai_user';
const THEME_KEY = 'harsha_ai_theme';

async function fetchApi(url, options) {
  try {
    return await fetch(url, options);
  } catch (error) {
    if (error instanceof TypeError) {
      throw new Error(
        'Could not reach the Harsha AI API. Check that the backend is running and its API URL/CORS settings match this app.'
      );
    }
    throw error;
  }
}

export function getAccessToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function getCachedUser() {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setCachedUser(user) {
  try {
    if (user) {
      localStorage.setItem(USER_KEY, JSON.stringify(user));
    } else {
      localStorage.removeItem(USER_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function clearAccessToken() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

export function getStoredTheme() {
  const saved = localStorage.getItem(THEME_KEY);
  return saved === 'dark' ? 'dark' : 'light';
}

export function setStoredTheme(theme) {
  localStorage.setItem(THEME_KEY, theme === 'dark' ? 'dark' : 'light');
}

async function request(path, options = {}) {
  const token = getAccessToken();
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  const response = await fetchApi(`${API_BASE}${path}`, {
    ...options,
    headers: {
      ...(!isFormData && options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const body = await response.json();
      if (Array.isArray(body.detail)) {
        message = body.detail
          .map((item) => (typeof item === 'string' ? item : item?.msg || JSON.stringify(item)))
          .join('; ');
      } else if (typeof body.detail === 'string' && body.detail) {
        message = body.detail;
      } else if (typeof body.error === 'string' && body.error) {
        message = body.error;
      }
    } catch {
      // The response body was not JSON.
    }
    const err = new Error(message);
    err.status = response.status;
    throw err;
  }
  if (response.status === 204) return null;
  return response.json();
}

async function authenticate(path, credentials) {
  const result = await request(path, {
    method: 'POST',
    body: JSON.stringify(credentials),
  });
  localStorage.setItem(TOKEN_KEY, result.access_token);
  setCachedUser(result.user);
  return result.user;
}

async function readSseStream(response, onToken, onTitle) {
  if (!response.ok) {
    let detail = `Request failed (${response.status})`;
    try {
      detail = (await response.json()).detail || detail;
    } catch {
      // The response body was not JSON.
    }
    throw new Error(detail);
  }
  if (!response.body) throw new Error('Streaming is unavailable in this browser.');

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let completed = false;
  while (true) {
    const { value, done } = await reader.read();
    buffer += decoder.decode(value || new Uint8Array(), { stream: !done });
    const events = buffer.split('\n\n');
    buffer = events.pop() || '';
    for (const event of events) {
      const data = event
        .split('\n')
        .find((line) => line.startsWith('data:'))
        ?.slice(5)
        .trim();
      if (!data) continue;
      const payload = JSON.parse(data);
      if (payload.type === 'token') onToken(payload.text);
      if (payload.type === 'title' && onTitle) onTitle(payload.title);
      if (payload.type === 'error') throw new Error(payload.detail);
      if (payload.type === 'done') completed = true;
    }
    if (done) break;
  }
  if (!completed) throw new Error('The response stream ended unexpectedly.');
}

async function streamPost(path, payload, { onToken, onTitle, signal }) {
  const token = getAccessToken();
  const response = await fetchApi(`${API_BASE}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(payload),
    signal,
  });
  await readSseStream(response, onToken, onTitle);
}

async function requestBlob(path, payload) {
  const token = getAccessToken();
  const response = await fetchApi(`${API_BASE}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    let message = `Export failed (${response.status})`;
    try {
      const body = await response.json();
      message = body.detail || body.error || message;
    } catch {
      // Ignore non-JSON error body.
    }
    throw new Error(message);
  }
  return response.blob();
}

export const api = {
  warmup: () => fetch(`${API_BASE}/health`, { method: 'GET' }).catch(() => {}),
  register: (credentials) =>
    request('/auth/register', {
      method: 'POST',
      body: JSON.stringify(credentials),
    }),
  login: (credentials) => authenticate('/auth/login', credentials),
  me: () => request('/auth/me'),

  // Conversations & Folders
  listConversations: () => request('/conversations'),
  createConversation: (title = 'New Chat', folderId = null) =>
    request('/conversations', {
      method: 'POST',
      body: JSON.stringify({ title, ...(folderId ? { folder_id: folderId } : {}) }),
    }),
  clearAllConversations: () => request('/conversations', { method: 'DELETE' }),
  renameConversation: (id, title) =>
    request(`/conversations/${id}`, { method: 'PATCH', body: JSON.stringify({ title }) }),
  pinConversation: (id, pinned) =>
    request(`/conversations/${id}/pin`, {
      method: 'PATCH',
      body: JSON.stringify({ pinned }),
    }),
  archiveConversation: (id, archived) =>
    request(`/conversations/${id}/archive`, {
      method: 'PATCH',
      body: JSON.stringify({ archived }),
    }),
  assignConversationFolder: (id, folderId) =>
    request(`/conversations/${id}/folder`, {
      method: 'PATCH',
      body: JSON.stringify({ folder_id: folderId }),
    }),
  setMessageFeedback: (id, messageIndex, feedback) =>
    request(`/conversations/${id}/messages/${messageIndex}/feedback`, {
      method: 'PATCH',
      body: JSON.stringify({ feedback }),
    }),
  setMessageBookmark: (id, messageIndex, bookmarked) =>
    request(`/conversations/${id}/messages/${messageIndex}/bookmark`, {
      method: 'PATCH',
      body: JSON.stringify({ bookmarked }),
    }),
  listBookmarks: () => request('/bookmarks'),
  setConversationExpiry: (id, ttlHours) =>
    request(`/conversations/${id}/expiry`, {
      method: 'PATCH',
      body: JSON.stringify({ ttl_hours: ttlHours }),
    }),
  clearConversation: (id) =>
    request(`/conversations/${id}/messages`, { method: 'DELETE' }),
  deleteConversation: (id) =>
    request(`/conversations/${id}`, { method: 'DELETE' }),

  listFolders: () => request('/folders'),
  createFolder: (name) =>
    request('/folders', { method: 'POST', body: JSON.stringify({ name }) }),
  deleteFolder: (folderId) =>
    request(`/folders/${folderId}`, { method: 'DELETE' }),

  // Personalization & Memories
  getPersonalization: () => request('/personalization'),
  updatePersonalization: (patch) =>
    request('/personalization', { method: 'PATCH', body: JSON.stringify(patch) }),
  listMemories: () => request('/memories'),
  createMemory: (content) =>
    request('/memories', { method: 'POST', body: JSON.stringify({ content }) }),
  deleteMemory: (memoryId) =>
    request(`/memories/${memoryId}`, { method: 'DELETE' }),
  clearMemories: () => request('/memories', { method: 'DELETE' }),

  // Documents
  listDocuments: () => request('/documents'),
  uploadDocument: (file) => {
    const body = new FormData();
    body.append('file', file);
    return request('/documents/upload', { method: 'POST', body });
  },
  getDocument: (docId) => request(`/documents/${docId}`),
  deleteDocument: (docId) => request(`/documents/${docId}`, { method: 'DELETE' }),
  exportPdf: (title, content) => requestBlob('/export/pdf', { title, content }),
  exportDocx: (title, content) => requestBlob('/export/docx', { title, content }),
  getVoiceQuota: () => request('/voice/quota'),
  consumeVoiceSeconds: (seconds, { keepalive = false } = {}) =>
    request('/voice/consume', {
      method: 'POST',
      body: JSON.stringify({ seconds }),
      keepalive,
    }),
  getSharedChat: (slug) => request(`/share/${encodeURIComponent(slug)}`),
  compareChat: (payload) =>
    request('/chat/compare', { method: 'POST', body: JSON.stringify(payload) }),
  generateStudyDeck: (payload) =>
    request('/study/generate', { method: 'POST', body: JSON.stringify(payload) }),
  listStudyScores: () => request('/study/scores'),
  saveStudyScore: (payload) =>
    request('/study/scores', { method: 'POST', body: JSON.stringify(payload) }),
  exportAccountData: async () => {
    const token = getAccessToken();
    const response = await fetchApi(`${API_BASE}/account/export`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!response.ok) throw new Error(`Export failed (${response.status})`);
    return response.blob();
  },
  deleteAccount: (password) =>
    request('/account', { method: 'DELETE', body: JSON.stringify({ password }) }),

  // Temporary Chat
  createTemporaryChat: () => request('/chat/temporary', { method: 'POST' }),
  deleteTemporaryChat: (sessionId, { keepalive = false } = {}) =>
    request(`/chat/temporary/${encodeURIComponent(sessionId)}`, {
      method: 'DELETE',
      keepalive,
    }),

  // Streaming Chat & Tools
  streamChat: ({
    conversationId,
    message,
    language,
    truncateTo,
    continueLast = false,
    documentId = null,
    documentIds = [],
    images = [],
    fetchUrls = true,
    persona = null,
    studyMode = null,
    onToken,
    onTitle,
    signal,
  }) =>
    streamPost(
      '/chat/stream',
      {
        conversation_id: conversationId,
        message,
        language,
        ...(truncateTo !== undefined ? { truncate_to: truncateTo } : {}),
        ...(continueLast ? { continue_last: true } : {}),
        ...(documentId ? { document_id: documentId } : {}),
        ...(documentIds.length ? { document_ids: documentIds } : {}),
        ...(images.length ? { images } : {}),
        fetch_urls: fetchUrls,
        ...(persona ? { persona } : {}),
        ...(studyMode !== null ? { study_mode: studyMode } : {}),
      },
      { onToken, onTitle, signal }
    ),

  streamTemporaryChat: ({
    sessionId,
    message,
    language,
    truncateTo,
    continueLast = false,
    documentId = null,
    documentIds = [],
    images = [],
    fetchUrls = true,
    persona = null,
    studyMode = null,
    onToken,
    signal,
  }) =>
    streamPost(
      '/chat/temporary/stream',
      {
        session_id: sessionId,
        message,
        language,
        ...(truncateTo !== undefined ? { truncate_to: truncateTo } : {}),
        ...(continueLast ? { continue_last: true } : {}),
        ...(documentId ? { document_id: documentId } : {}),
        ...(documentIds.length ? { document_ids: documentIds } : {}),
        ...(images.length ? { images } : {}),
        fetch_urls: fetchUrls,
        ...(persona ? { persona } : {}),
        ...(studyMode !== null ? { study_mode: studyMode } : {}),
      },
      { onToken, signal }
    ),

  streamTool: ({
    tool,
    inputText,
    targetLanguage = 'Tamil',
    difficulty = 'intermediate',
    questionCount = 5,
    onToken,
    signal,
  }) =>
    streamPost(
      '/tools/stream',
      {
        tool,
        input_text: inputText,
        target_language: targetLanguage,
        difficulty,
        question_count: questionCount,
      },
      { onToken, signal }
    ),
};
