import React, { useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  Check,
  Clock,
  Download,
  FileText,
  Folder,
  FolderPlus,
  Layers,
  LogOut,
  MessageSquare,
  MessageSquareDashed,
  Moon,
  PanelLeftClose,
  Pencil,
  Pin,
  Plus,
  Search,
  Sparkles,
  Star,
  Sun,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';

function parseUtcDate(value) {
  if (!value) return null;
  const normalized =
    typeof value === 'string' && !/[zZ]|[+-]\d{2}:?\d{2}$/.test(value)
      ? `${value}Z`
      : value;
  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatExpiryBadge(expiresAt) {
  const target = parseUtcDate(expiresAt);
  if (!target) return '';
  const diffHours = (target.getTime() - Date.now()) / 3600000;
  if (Number.isNaN(diffHours) || diffHours <= 0) return 'exp';
  if (diffHours <= 25) return `${Math.max(1, Math.round(diffHours))}h`;
  return `${Math.max(1, Math.round(diffHours / 24))}d`;
}

export default function Sidebar({
  t,
  user,
  displayName,
  sidebarOpen,
  setSidebarOpen,
  loading,
  isTemporary,
  enterTemporaryMode,
  exitTemporaryMode,
  handleNewChat,
  search,
  setSearch,
  searchInputRef,
  folders,
  activeFolderFilter,
  setActiveFolderFilter,
  onCreateFolder,
  onDeleteFolder,
  sessions,
  activeId,
  onSelectSession,
  editingSessionId,
  editedTitle,
  setEditedTitle,
  savingRename,
  renameInputRef,
  handleSaveRename,
  cancelRename,
  handlePin,
  handleArchive,
  handleAssignFolder,
  onSetExpiry,
  handleRename,
  handleDelete,
  onClearAllChats,
  onOpenPersonalization,
  onOpenDocuments,
  onOpenTools,
  onOpenStudy,
  onOpenBookmarks,
  canInstallPwa,
  onInstallPwa,
  theme,
  onToggleTheme,
  onLogout,
}) {
  const [newFolderName, setNewFolderName] = useState('');
  const [showFolderInput, setShowFolderInput] = useState(false);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [confirmDeleteSession, setConfirmDeleteSession] = useState(null);
  const [assigningSessionId, setAssigningSessionId] = useState(null);
  const [showInstallTip, setShowInstallTip] = useState(false);

  const query = search.trim().toLowerCase();
  const filteredSessions = sessions.filter((session) => {
    if (activeFolderFilter === 'archived') {
      if (!session.archived) return false;
    } else {
      if (session.archived) return false;
      if (activeFolderFilter !== 'all' && session.folder_id !== activeFolderFilter) {
        return false;
      }
    }
    return (
      !query
      || session.title.toLowerCase().includes(query)
      || session.messages.some((message) => message.text.toLowerCase().includes(query))
    );
  });

  const submitFolder = async (event) => {
    event.preventDefault();
    const trimmed = newFolderName.trim();
    if (!trimmed) return;
    const created = await onCreateFolder(trimmed);
    if (created) {
      setNewFolderName('');
      setShowFolderInput(false);
    }
  };

  return (
    <>
      {sidebarOpen && (
        <button
          aria-label="Close navigation"
          className="fixed inset-0 z-40 cursor-default bg-black/60 md:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex h-[100dvh] max-h-[100dvh] w-[min(18rem,86vw)] flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-sidebar)] px-3.5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 shadow-2xl transition-transform duration-200 md:w-72 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="mb-4 flex items-center justify-between">
          <div className="relative h-8 w-[108px] overflow-hidden">
            <img
              src="/harshaiq-logo.png"
              alt="HarshaIQ AI Assistant"
              width="512"
              height="512"
              className={`absolute left-1/2 top-1/2 h-40 w-40 max-w-none -translate-x-1/2 -translate-y-1/2 ${
                theme === 'light' ? 'invert hue-rotate-180 mix-blend-multiply' : 'mix-blend-screen'
              }`}
            />
          </div>
          <button
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
            aria-label="Collapse sidebar"
          >
            <PanelLeftClose size={18} />
          </button>
        </div>

        <div className="mb-3 flex gap-2">
          <button
            onClick={handleNewChat}
            className="flex flex-1 items-center gap-2.5 rounded-xl bg-[var(--bg-hover)] px-3.5 py-2.5 text-sm font-medium hover:bg-[var(--bg-active)]"
          >
            <Plus size={17} /> <span>{t.newChat}</span>
          </button>
          <button
            type="button"
            onClick={() => (isTemporary ? exitTemporaryMode() : enterTemporaryMode())}
            disabled={loading}
            title={isTemporary ? 'Exit Temporary Chat' : 'Start Temporary Chat'}
            aria-label={isTemporary ? 'Exit Temporary Chat' : 'Start Temporary Chat'}
            aria-pressed={isTemporary}
            className={`flex items-center justify-center rounded-xl px-3 py-2.5 text-sm transition disabled:opacity-40 ${
              isTemporary
                ? 'border border-dashed border-[var(--text-primary)] bg-[var(--bg-active)] text-[var(--text-primary)]'
                : 'bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)]'
            }`}
          >
            <MessageSquareDashed size={17} />
          </button>
        </div>

        <label className="mb-3 flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-main)] px-3 py-2 text-[var(--text-muted)]">
          <Search size={14} />
          <input
            ref={searchInputRef}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search conversations"
            className="w-full bg-transparent text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none"
          />
        </label>

        {/* Folders & Archive Filter */}
        <div className="mb-3 space-y-1.5">
          <div className="flex items-center justify-between px-1">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Folders
            </span>
            <button
              type="button"
              onClick={() => setShowFolderInput((v) => !v)}
              title="New folder"
              aria-label="Create folder"
              className="rounded p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <FolderPlus size={13} />
            </button>
          </div>
          {showFolderInput && (
            <form onSubmit={submitFolder} className="flex gap-1.5">
              <input
                value={newFolderName}
                onChange={(event) => setNewFolderName(event.target.value)}
                placeholder="Folder name"
                maxLength={40}
                className="min-w-0 flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-main)] px-2.5 py-1 text-xs outline-none"
              />
              <button
                type="submit"
                className="rounded-lg bg-[var(--accent-btn-bg)] px-2.5 py-1 text-xs font-semibold text-[var(--accent-btn-fg)]"
              >
                Add
              </button>
            </form>
          )}
          <div className="flex flex-wrap gap-1">
            <button
              type="button"
              onClick={() => setActiveFolderFilter('all')}
              className={`rounded-lg px-2 py-1 text-[11px] transition ${
                activeFolderFilter === 'all'
                  ? 'bg-[var(--bg-active)] font-medium text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              All
            </button>
            {folders.map((folder) => (
              <div key={folder.id} className="group flex items-center">
                <button
                  type="button"
                  onClick={() => setActiveFolderFilter(folder.id)}
                  className={`flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] transition ${
                    activeFolderFilter === folder.id
                      ? 'bg-[var(--bg-active)] font-medium text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  <Folder size={11} />
                  <span className="max-w-[85px] truncate">{folder.name}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteFolder(folder.id)}
                  title="Delete folder"
                  aria-label={`Delete folder ${folder.name}`}
                  className="hidden p-0.5 text-[var(--text-muted)] hover:text-red-400 group-hover:inline-flex"
                >
                  <X size={11} />
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={() => setActiveFolderFilter('archived')}
              className={`flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] transition ${
                activeFolderFilter === 'archived'
                  ? 'bg-[var(--bg-active)] font-medium text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              <Archive size={11} /> Archived
            </button>
          </div>
        </div>

        {/* Conversation List */}
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="mb-1.5 flex items-center justify-between px-1">
            <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              {activeFolderFilter === 'archived' ? 'Archived Chats' : t.recentChats}
            </p>
            {sessions.length > 0 && (
              confirmClearAll ? (
                <div className="flex items-center gap-1 text-[10px]">
                  <button
                    type="button"
                    onClick={() => {
                      onClearAllChats();
                      setConfirmClearAll(false);
                    }}
                    className="rounded bg-red-500/20 px-1.5 py-0.5 font-semibold text-red-400"
                  >
                    Clear all
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearAll(false)}
                    className="px-1 text-[var(--text-muted)]"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(true)}
                  className="text-[10px] text-[var(--text-muted)] hover:text-red-400"
                >
                  Clear all
                </button>
              )
            )}
          </div>

          <div className="space-y-1">
            {filteredSessions.map((session) => (
              <div key={session.id} className="space-y-1">
                <div
                  onClick={() => onSelectSession(session)}
                  className={`group flex cursor-pointer items-center justify-between gap-1 rounded-xl px-2.5 py-2 text-sm transition ${
                    !isTemporary && session.id === activeId
                      ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    {session.pinned ? (
                      <Pin size={13} className="shrink-0" />
                    ) : (
                      <MessageSquare size={13} className="shrink-0 opacity-70" />
                    )}
                    {editingSessionId === session.id ? (
                      <input
                        ref={renameInputRef}
                        aria-label="Conversation title"
                        value={editedTitle}
                        disabled={savingRename}
                        onChange={(event) => setEditedTitle(event.target.value)}
                        onClick={(event) => event.stopPropagation()}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter') {
                            event.preventDefault();
                            handleSaveRename(session);
                          } else if (event.key === 'Escape') {
                            cancelRename();
                          }
                        }}
                        className="min-w-0 flex-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-main)] px-2 py-0.5 text-xs text-[var(--text-primary)] outline-none"
                      />
                    ) : (
                      <>
                        <span className="truncate text-xs">{session.title}</span>
                        {session.expires_at && (
                          <span
                            title={`Auto-deletes around ${new Date(session.expires_at).toLocaleString()}`}
                            className="shrink-0 rounded bg-[var(--bg-main)] px-1 py-0.5 text-[9px] font-medium text-[var(--text-muted)]"
                          >
                            {formatExpiryBadge(session.expires_at)}
                          </span>
                        )}
                      </>
                    )}
                  </div>
                  <div className="flex items-center opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100">
                    {editingSessionId === session.id ? (
                      <>
                        <button
                          onClick={(event) => {
                            event.stopPropagation();
                            handleSaveRename(session);
                          }}
                          title="Save title"
                          aria-label="Save title"
                          disabled={savingRename}
                          className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        >
                          <Check size={12} />
                        </button>
                        <button
                          onClick={(event) => {
                            event.stopPropagation();
                            cancelRename();
                          }}
                          title="Cancel rename"
                          aria-label="Cancel rename"
                          disabled={savingRename}
                          className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        >
                          <X size={12} />
                        </button>
                      </>
                    ) : (
                      <>
                        {!session.archived && (
                          <button
                            onClick={(event) => handlePin(session, event)}
                            title={session.pinned ? 'Unpin' : 'Pin'}
                            className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                          >
                            <Pin size={12} />
                          </button>
                        )}
                        {folders.length > 0 && (
                          <button
                            onClick={(event) => {
                              event.stopPropagation();
                              setAssigningSessionId((prev) =>
                                prev === session.id ? null : session.id
                              );
                            }}
                            title="Move to folder"
                            className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                          >
                            <Folder size={12} />
                          </button>
                        )}
                        <button
                          onClick={(event) => handleRename(session, event)}
                          title="Rename"
                          className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                        >
                          <Pencil size={12} />
                        </button>
                        {!session.archived && onSetExpiry && (
                          <button
                            type="button"
                            onClick={(event) => onSetExpiry(session, event)}
                            title={
                              session.expires_at
                                ? `Auto-expire active (${formatExpiryBadge(session.expires_at)} left) — click to cycle`
                                : 'Set auto-expiry timer (24h / 7d)'
                            }
                            aria-label={`Set expiry for ${session.title}`}
                            className={`p-1 hover:text-[var(--text-primary)] ${
                              session.expires_at ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]'
                            }`}
                          >
                            <Clock size={12} />
                          </button>
                        )}
                        <button
                          onClick={(event) => handleArchive(session, event)}
                          title={session.archived ? 'Unarchive' : 'Archive'}
                          className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                        >
                          {session.archived ? <ArchiveRestore size={12} /> : <Archive size={12} />}
                        </button>
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            setConfirmDeleteSession(session);
                          }}
                          title="Delete permanently"
                          aria-label={`Delete ${session.title}`}
                          className="p-1 text-[var(--text-muted)] hover:text-red-400"
                        >
                          <Trash2 size={12} />
                        </button>
                      </>
                    )}
                  </div>
                </div>
                {assigningSessionId === session.id && folders.length > 0 && (
                  <div className="flex flex-wrap gap-1 px-2 pb-1">
                    <button
                      type="button"
                      onClick={() => {
                        handleAssignFolder(session.id, null);
                        setAssigningSessionId(null);
                      }}
                      className="rounded bg-[var(--bg-main)] px-2 py-0.5 text-[10px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                    >
                      No folder
                    </button>
                    {folders.map((folder) => (
                      <button
                        key={folder.id}
                        type="button"
                        onClick={() => {
                          handleAssignFolder(session.id, folder.id);
                          setAssigningSessionId(null);
                        }}
                        className={`rounded px-2 py-0.5 text-[10px] ${
                          session.folder_id === folder.id
                            ? 'bg-[var(--accent-btn-bg)] text-[var(--accent-btn-fg)]'
                            : 'bg-[var(--bg-main)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                        }`}
                      >
                        {folder.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {filteredSessions.length === 0 && (
              <p className="px-2 py-4 text-xs text-[var(--text-muted)]">
                {query
                  ? 'No matching conversations.'
                  : activeFolderFilter === 'archived'
                    ? 'No archived chats.'
                    : 'Your conversations will appear here.'}
              </p>
            )}
          </div>
        </div>

        {/* Workspace Actions & Account */}
        <div className="mt-3 space-y-2 border-t border-[var(--border-subtle)] pt-3">
          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={onOpenPersonalization}
              className="flex flex-col items-center gap-1 rounded-xl bg-[var(--bg-hover)] py-2 text-[10px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)]"
            >
              <Sparkles size={14} /> Personal
            </button>
            <button
              type="button"
              onClick={onOpenDocuments}
              className="flex flex-col items-center gap-1 rounded-xl bg-[var(--bg-hover)] py-2 text-[10px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)]"
            >
              <FileText size={14} /> Docs
            </button>
            <button
              type="button"
              onClick={onOpenTools}
              className="flex flex-col items-center gap-1 rounded-xl bg-[var(--bg-hover)] py-2 text-[10px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)]"
            >
              <Wrench size={14} /> Tools
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={onOpenStudy}
              className="flex items-center justify-center gap-1 rounded-xl bg-[var(--bg-hover)] py-1.5 text-[10px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)]"
            >
              <Layers size={12} /> Study
            </button>
            <button
              type="button"
              onClick={onOpenBookmarks}
              className="flex items-center justify-center gap-1 rounded-xl bg-[var(--bg-hover)] py-1.5 text-[10px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)]"
            >
              <Star size={12} /> Saved
            </button>
          </div>
          {canInstallPwa && onInstallPwa && (
            <div className="space-y-1.5">
              <button
                type="button"
                onClick={async () => {
                  const res = await onInstallPwa();
                  if (res === 'manual') {
                    setShowInstallTip((prev) => !prev);
                  } else {
                    setShowInstallTip(false);
                  }
                }}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-main)] py-1.5 text-[11px] font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
              >
                <Download size={13} /> Install HarshaIQ App
              </button>
              {showInstallTip && (
                <div className="flex items-start justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-main)] px-2.5 py-2 text-[10px] leading-relaxed text-[var(--text-secondary)]">
                  <span>
                    Tap your browser menu (<strong>⋮</strong> or <strong>Share</strong>) and choose{' '}
                    <strong>Install app</strong> / <strong>Add to Home screen</strong>.
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowInstallTip(false)}
                    aria-label="Dismiss install tip"
                    className="shrink-0 p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  >
                    <X size={11} />
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="flex items-center justify-between gap-2 px-1.5 py-1">
            <div className="flex min-w-0 items-center gap-2">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--bg-active)] text-xs font-semibold uppercase">
                {displayName.charAt(0)}
              </div>
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold">{displayName}</p>
                <p className="truncate text-[10px] text-[var(--text-muted)]">{user.email}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onToggleTheme}
              title={theme === 'dark' ? 'Switch to Light theme' : 'Switch to Dark theme'}
              aria-label="Toggle theme"
              className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
            </button>
          </div>

          <button
            onClick={onLogout}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--bg-hover)] py-2 text-xs font-medium text-[var(--text-secondary)] transition hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)]"
          >
            <LogOut size={14} /> <span>{t.logout}</span>
          </button>
        </div>
      </aside>

      {confirmDeleteSession && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4"
          onClick={() => setConfirmDeleteSession(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Delete chat confirmation"
            onClick={(event) => event.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-5 text-[var(--text-primary)] shadow-2xl"
          >
            <h2 className="text-base font-semibold">Delete chat?</h2>
            <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
              This will permanently delete{' '}
              <span className="font-medium text-[var(--text-primary)]">
                &ldquo;{confirmDeleteSession.title}&rdquo;
              </span>
              . This action cannot be undone.
            </p>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteSession(null)}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-main)] px-4 py-2 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={(event) => {
                  handleDelete(confirmDeleteSession, event);
                  setConfirmDeleteSession(null);
                }}
                className="rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-red-500"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
