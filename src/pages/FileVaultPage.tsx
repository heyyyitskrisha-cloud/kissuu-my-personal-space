import { useEffect, useRef, useState } from 'react';
import { Download, FileText, FolderLock, Image as ImageIcon, Trash2, Upload } from 'lucide-react';
import { api } from '../lib/api';
import { formatReadableDate } from '../lib/constants';
import type { UILang, VaultFile } from '../lib/types';

const VAULT_CATEGORIES = ['General', 'ID & Documents', 'Office Files', 'Study Notes', 'Receipts', 'Personal Photos'];

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function FileVaultPage({ uiLang = 'en' }: { uiLang?: UILang }) {
  const isGu = uiLang === 'gu';
  const [files, setFiles] = useState<VaultFile[]>([]);
  const [category, setCategory] = useState('ID & Documents');
  const [filterCat, setFilterCat] = useState('All');
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const load = async () => {
    const res = await api.get<{ files: VaultFile[] }>('/api/vault');
    setFiles(res.files);
  };

  useEffect(() => {
    load().catch(() => {});
  }, []);

  const handleUpload = async (file: File) => {
    setErr('');
    setUploading(true);
    try {
      await api.upload(file, category);
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Upload failed.');
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const handleDelete = async (filename: string) => {
    await api.del(`/api/vault/${encodeURIComponent(filename)}`);
    await load();
  };

  const visible = filterCat === 'All' ? files : files.filter((f) => f.category === filterCat);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--text-primary)]">
            {isGu ? 'ફાઇલ વોલ્ટ' : 'File Vault'}
          </h1>
          <p className="text-sm text-[var(--text-muted)]">
            {isGu
              ? 'તમારા ફોટા અને નાની PDF/નોટ્સ સુરક્ષિત રીતે cloud માં સાચવો (ફોટા auto-compress થાય છે; દસ્તાવેજ મહત્તમ 600 KB).'
              : 'Private cloud storage for compressed photos and small PDF, TXT, or CSV files (up to 600 KB each on the free plan).'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select value={category} onChange={(e) => setCategory(e.target.value)} className="px-3 py-2 rounded-xl text-xs kissuu-input">
            {VAULT_CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <button
            type="button"
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
            className="kissuu-btn-primary px-4 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-1.5"
          >
            <Upload className="w-4 h-4" /> {uploading ? 'Uploading…' : isGu ? 'ફાઇલ અપલોડ કરો' : 'Upload File'}
          </button>
          <input
            ref={inputRef}
            type="file"
            accept="image/*,.pdf,.txt,.csv"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleUpload(f);
            }}
          />
        </div>
      </div>

      {err && <div className="text-xs px-4 py-2.5 rounded-xl bg-[#fcebed] dark:bg-[#3a2024] text-[#8c3242] dark:text-[#f2aab6]">{err}</div>}

      <div className="flex flex-wrap gap-2">
        {['All', ...VAULT_CATEGORIES].map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setFilterCat(cat)}
            className={`px-3 py-1.5 rounded-xl text-xs border transition-colors ${
              filterCat === cat ? 'bg-[var(--accent)] text-[var(--accent-ink)] border-[var(--accent)]' : 'kissuu-btn-secondary'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <div className="kissuu-card rounded-2xl p-10 text-center space-y-2">
          <FolderLock className="w-8 h-8 mx-auto text-[var(--text-muted)]" />
          <p className="text-sm font-medium text-[var(--text-primary)]">{isGu ? 'આ કેટેગરીમાં કોઈ ફાઇલ નથી' : 'No files in this vault folder yet'}</p>
          <p className="text-xs text-[var(--text-muted)]">Supported: JPG, PNG, WebP, GIF, PDF, TXT, CSV.</p>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {visible.map((f) => {
            const isImg = f.mime_type.startsWith('image/');
            return (
              <div key={f.filename} className="kissuu-card rounded-2xl overflow-hidden flex flex-col">
                <div className="h-32 bg-[var(--bg-subtle)] flex items-center justify-center overflow-hidden">
                  {isImg ? (
                    <img src={f.url} alt={f.original_name} className="w-full h-full object-cover" />
                  ) : (
                    <FileText className="w-9 h-9 text-[var(--accent)]" />
                  )}
                </div>
                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium text-[var(--text-primary)] truncate" title={f.original_name}>
                      {f.original_name}
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)] mt-0.5 flex items-center gap-1.5">
                      {isImg ? <ImageIcon className="w-3 h-3" /> : <FileText className="w-3 h-3" />}
                      {formatSize(f.size_bytes)} · {formatReadableDate(f.created_at.slice(0, 10))}
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <select
                      value={f.category || 'General'}
                      onChange={async (e) => {
                        await api.patch(`/api/vault/${encodeURIComponent(f.filename)}`, { category: e.target.value });
                        await load();
                      }}
                      className="px-2 py-1 rounded-lg text-[11px] kissuu-input max-w-[140px]"
                    >
                      {VAULT_CATEGORIES.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                    <div className="flex items-center gap-1.5">
                      <a href={f.url} download={f.original_name} className="kissuu-btn-secondary p-1.5 rounded-lg" title="Download">
                        <Download className="w-3.5 h-3.5" />
                      </a>
                      <button type="button" onClick={() => handleDelete(f.filename)} className="kissuu-btn-secondary p-1.5 rounded-lg text-[#a2524c]" title="Delete">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
