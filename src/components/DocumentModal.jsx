import React, { useEffect, useRef, useState } from 'react';
import { Check, Download, Eye, FileText, MessageSquare, Sparkles, Trash2, Upload, X } from 'lucide-react';
import { api } from '../services/api';

function formatBytes(bytes) {
  if (!Number.isFinite(bytes)) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function DocumentModal({
  open,
  onClose,
  documents,
  attachedDocuments = [],
  onDocumentUploaded,
  onDeleteDocument,
  onAttachDocuments,
  onSummarizeDocument,
}) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [previewDoc, setPreviewDoc] = useState(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
  const inputRef = useRef(null);

  useEffect(() => {
    if (open) {
      setSelectedIds(attachedDocuments.map((d) => d.id));
    }
  }, [open, attachedDocuments]);

  if (!open) return null;

  const toggleSelect = (docId) => {
    setSelectedIds((prev) =>
      prev.includes(docId)
        ? prev.filter((id) => id !== docId)
        : prev.length < 3
          ? [...prev, docId]
          : prev
    );
  };

  const handleFileSelected = async (file) => {
    if (!file) return;
    setError('');
    setUploading(true);
    try {
      const uploaded = await api.uploadDocument(file);
      onDocumentUploaded(uploaded);
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const handlePreview = async (doc) => {
    setLoadingPreview(true);
    setError('');
    try {
      const full = await api.getDocument(doc.id);
      setPreviewDoc(full);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleDownloadExtracted = async (doc) => {
    try {
      const full = doc.content_text ? doc : await api.getDocument(doc.id);
      const blob = new Blob([full.content_text || full.preview_text || ''], {
        type: 'text/plain;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${doc.filename.replace(/\.[^.]+$/, '')}-extracted.txt`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.message);
    }
  };

  const selectedDocs = documents.filter((d) => selectedIds.includes(d.id));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-2.5 sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Document Manager"
        className="flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-4">
          <div className="flex items-center gap-2">
            <FileText size={18} />
            <h2 className="text-base font-semibold">Documents (PDF, DOCX, TXT, CSV)</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close documents"
            className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {error && (
            <div className="rounded-xl bg-red-500/15 px-3 py-2 text-xs text-[var(--text-error)]">
              {error}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-main)] p-4">
            <div>
              <p className="text-sm font-medium">Upload a document (up to 5 MB)</p>
              <p className="text-xs text-[var(--text-secondary)]">
                Select up to 3 documents together for multi-document Q&amp;A and comparison.
              </p>
            </div>
            <input
              ref={inputRef}
              type="file"
              accept=".pdf,.docx,.txt,.csv"
              onChange={(event) => handleFileSelected(event.target.files?.[0])}
              className="sr-only"
              aria-label="Upload document file"
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => inputRef.current?.click()}
              className="flex items-center gap-2 rounded-xl bg-[var(--accent-btn-bg)] px-4 py-2 text-xs font-semibold text-[var(--accent-btn-fg)] disabled:opacity-50"
            >
              <Upload size={14} />
              <span>{uploading ? 'Uploading…' : 'Choose File'}</span>
            </button>
          </div>

          {selectedDocs.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-main)] px-3.5 py-2.5 text-xs">
              <span>{selectedDocs.length} of 3 documents selected for multi-doc chat</span>
              <button
                type="button"
                onClick={() => {
                  onAttachDocuments(selectedDocs);
                  onClose();
                }}
                className="flex items-center gap-1.5 rounded-lg bg-[var(--accent-btn-bg)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-btn-fg)]"
              >
                <MessageSquare size={13} /> Ask Selected ({selectedDocs.length})
              </button>
            </div>
          )}

          {previewDoc && (
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-main)] p-4">
              <div className="mb-2 flex items-center justify-between gap-2">
                <p className="truncate text-xs font-semibold">
                  Preview: {previewDoc.filename}
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleDownloadExtracted(previewDoc)}
                    className="flex items-center gap-1 rounded-lg bg-[var(--bg-hover)] px-2.5 py-1 text-[11px] hover:bg-[var(--bg-active)]"
                  >
                    <Download size={12} /> Download TXT
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewDoc(null)}
                    aria-label="Close document preview"
                    className="rounded p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    <X size={14} />
                  </button>
                </div>
              </div>
              <pre className="max-h-56 overflow-auto whitespace-pre-wrap rounded-lg bg-[var(--bg-code)] p-3 text-xs leading-relaxed text-[var(--text-secondary)]">
                {previewDoc.content_text}
              </pre>
            </div>
          )}

          <div className="space-y-2">
            {documents.map((doc) => {
              const checked = selectedIds.includes(doc.id);
              return (
                <div
                  key={doc.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-main)] p-3"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => toggleSelect(doc.id)}
                      aria-label={`Select ${doc.filename} for multi-document chat`}
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border transition ${
                        checked
                          ? 'border-[var(--text-primary)] bg-[var(--accent-btn-bg)] text-[var(--accent-btn-fg)]'
                          : 'border-[var(--border-subtle)]'
                      }`}
                    >
                      {checked && <Check size={12} />}
                    </button>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{doc.filename}</p>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        {doc.file_type.toUpperCase()} • {formatBytes(doc.size_bytes)} • {doc.char_count.toLocaleString()} chars
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={loadingPreview}
                      onClick={() => handlePreview(doc)}
                      className="flex items-center gap-1 rounded-lg bg-[var(--bg-hover)] px-2.5 py-1.5 text-xs hover:bg-[var(--bg-active)]"
                    >
                      <Eye size={13} /> Preview
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onSummarizeDocument(doc);
                        onClose();
                      }}
                      className="flex items-center gap-1 rounded-lg bg-[var(--bg-hover)] px-2.5 py-1.5 text-xs hover:bg-[var(--bg-active)]"
                    >
                      <Sparkles size={13} /> Summarize
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onAttachDocuments([doc]);
                        onClose();
                      }}
                      className="flex items-center gap-1 rounded-lg bg-[var(--accent-btn-bg)] px-2.5 py-1.5 text-xs font-medium text-[var(--accent-btn-fg)]"
                    >
                      <MessageSquare size={13} /> Ask
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadExtracted(doc)}
                      title="Download extracted text"
                      className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                    >
                      <Download size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (previewDoc?.id === doc.id) setPreviewDoc(null);
                        onDeleteDocument(doc.id);
                      }}
                      title="Delete document"
                      className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-red-500/15 hover:text-red-400"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              );
            })}
            {documents.length === 0 && (
              <p className="py-6 text-center text-xs text-[var(--text-muted)]">
                No documents uploaded yet. Upload a PDF, DOCX, TXT, or CSV file above.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
