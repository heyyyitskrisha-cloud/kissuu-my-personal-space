import { useEffect, useRef, useState } from 'react';
import { Heart, ImagePlus, MapPin, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { api } from '../lib/api';
import { formatReadableDate, todayISO } from '../lib/constants';
import type { MemoryItem } from '../lib/types';

export function MemoriesPage() {
  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [search, setSearch] = useState('');
  const [albumFilter, setAlbumFilter] = useState('All');
  const [view, setView] = useState<'gallery' | 'timeline'>('gallery');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [lightbox, setLightbox] = useState<MemoryItem | null>(null);
  const [form, setForm] = useState({
    title: '',
    description: '',
    memory_date: todayISO(),
    location: '',
    album: 'Special Moments',
    image_url: '',
  });
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = async () => {
    const res = await api.get<{ memories: MemoryItem[] }>('/api/memories');
    setMemories(res.memories);
  };

  useEffect(() => {
    load();
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setForm({ title: '', description: '', memory_date: todayISO(), location: '', album: 'Special Moments', image_url: '' });
  };

  const startEdit = (m: MemoryItem) => {
    setEditingId(m.id);
    setForm({
      title: m.title,
      description: m.description,
      memory_date: m.memory_date,
      location: m.location,
      album: m.album,
      image_url: m.image_url,
    });
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleFile = async (file: File) => {
    setUploading(true);
    try {
      const up = await api.upload(file);
      setForm((f) => ({ ...f, image_url: up.url }));
    } finally {
      setUploading(false);
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    if (editingId) {
      await api.put(`/api/memories/${editingId}`, form);
    } else {
      await api.post('/api/memories', form);
    }
    setShowForm(false);
    resetForm();
    load();
  };

  const albums = ['All', ...Array.from(new Set(memories.map((m) => m.album)))];
  const filtered = memories.filter((m) => {
    if (albumFilter !== 'All' && m.album !== albumFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return m.title.toLowerCase().includes(q) || m.description.toLowerCase().includes(q) || m.location.toLowerCase().includes(q);
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--text-primary)]">My Memories</h1>
          <p className="text-sm text-[var(--text-muted)]">Photo albums, special places, and quiet moments you never want to forget.</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex p-1 rounded-xl bg-[var(--bg-subtle)]">
            <button type="button" onClick={() => setView('gallery')} className={`px-3 py-1.5 rounded-lg text-xs font-medium ${view === 'gallery' ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm' : 'text-[var(--text-secondary)]'}`}>Gallery</button>
            <button type="button" onClick={() => setView('timeline')} className={`px-3 py-1.5 rounded-lg text-xs font-medium ${view === 'timeline' ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm' : 'text-[var(--text-secondary)]'}`}>Timeline</button>
          </div>
          <button
            type="button"
            onClick={() => {
              if (showForm) {
                setShowForm(false);
                resetForm();
              } else {
                resetForm();
                setShowForm(true);
              }
            }}
            className="kissuu-btn-primary px-4 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> {showForm ? 'Close' : 'Add Memory'}
          </button>
        </div>
      </div>

      {showForm && (
        <form onSubmit={submit} className="kissuu-card rounded-2xl p-6 space-y-4">
          {editingId && <p className="text-xs font-medium text-[var(--accent)]">Editing memory</p>}
          <div className="grid sm:grid-cols-2 gap-3">
            <input required placeholder="Memory title…" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="px-3.5 py-2.5 rounded-xl text-sm kissuu-input" />
            <input placeholder="Album (e.g. Special Moments, Family, Travel)" value={form.album} onChange={(e) => setForm({ ...form, album: e.target.value })} className="px-3.5 py-2.5 rounded-xl text-sm kissuu-input" />
            <input type="date" value={form.memory_date} onChange={(e) => setForm({ ...form, memory_date: e.target.value })} className="px-3.5 py-2.5 rounded-xl text-xs kissuu-input" />
            <input placeholder="Location (optional)" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} className="px-3.5 py-2.5 rounded-xl text-sm kissuu-input" />
          </div>
          <textarea rows={2} placeholder="Write the story behind this memory…" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl text-sm kissuu-input" />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button type="button" onClick={() => fileRef.current?.click()} className="kissuu-btn-secondary px-4 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-1.5">
                <ImagePlus className="w-4 h-4" /> {uploading ? 'Uploading…' : form.image_url ? 'Change Photo' : 'Upload Photo'}
              </button>
              <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); }} />
              {form.image_url && <img src={form.image_url} alt="Preview" referrerPolicy="no-referrer" className="w-12 h-12 rounded-lg object-cover border border-[var(--border-hairline)]" />}
            </div>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => { setShowForm(false); resetForm(); }} className="kissuu-btn-secondary px-4 py-2 rounded-xl text-xs">Cancel</button>
              <button type="submit" className="kissuu-btn-primary px-5 py-2.5 rounded-xl text-xs font-medium">
                {editingId ? 'Save Changes' : 'Save Memory'}
              </button>
            </div>
          </div>
        </form>
      )}

      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search memories or places…" className="w-full pl-9 pr-3 py-2 rounded-xl text-sm kissuu-input" />
        </div>
        <select value={albumFilter} onChange={(e) => setAlbumFilter(e.target.value)} className="px-3 py-2 rounded-xl text-xs kissuu-input">
          {albums.map((a) => <option key={a} value={a}>{a === 'All' ? 'All Albums' : a}</option>)}
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="kissuu-card rounded-2xl p-12 text-center text-sm text-[var(--text-muted)]">
          No memories found. Add a photo or special story to begin your gallery.
        </div>
      ) : view === 'gallery' ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((m) => (
            <article key={m.id} className="kissuu-card rounded-2xl overflow-hidden flex flex-col">
              <button type="button" onClick={() => setLightbox(m)} className="aspect-[4/3] bg-[var(--bg-subtle)] overflow-hidden">
                {m.image_url ? (
                  <img src={m.image_url} alt={m.title} referrerPolicy="no-referrer" className="w-full h-full object-cover hover:scale-105 transition-transform duration-300" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center p-6 font-display text-2xl text-[var(--text-muted)]">{m.title}</div>
                )}
              </button>
              <div className="p-4 space-y-1.5 flex-1 flex flex-col">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[11px] text-[var(--text-muted)]">{formatReadableDate(m.memory_date)} · {m.album}</p>
                    <h3 className="font-display text-xl font-semibold text-[var(--text-primary)]">{m.title}</h3>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button type="button" title="Edit memory" onClick={() => startEdit(m)} className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]">
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await api.put(`/api/memories/${m.id}`, { is_favorite: m.is_favorite ? 0 : 1 });
                        load();
                      }}
                      className="p-1 text-[var(--text-muted)] hover:text-[var(--accent)]"
                    >
                      <Heart className="w-4 h-4" fill={m.is_favorite ? 'var(--accent)' : 'none'} />
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await api.del(`/api/memories/${m.id}`);
                        load();
                      }}
                      className="p-1 text-[var(--text-muted)] hover:text-[#a2524c]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                {m.description && <p className="text-xs text-[var(--text-secondary)] line-clamp-2">{m.description}</p>}
                {m.location && (
                  <p className="text-[11px] text-[var(--text-muted)] pt-1 mt-auto inline-flex items-center gap-1">
                    <MapPin className="w-3 h-3" /> {m.location}
                  </p>
                )}
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((m) => (
            <article key={m.id} className="kissuu-card rounded-2xl p-4 flex flex-col sm:flex-row gap-4 items-start">
              {m.image_url && (
                <button type="button" onClick={() => setLightbox(m)} className="w-full sm:w-44 aspect-[4/3] rounded-xl overflow-hidden shrink-0 bg-[var(--bg-subtle)]">
                  <img src={m.image_url} alt={m.title} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                </button>
              )}
              <div className="flex-1 space-y-1.5">
                <p className="text-xs text-[var(--text-muted)]">{formatReadableDate(m.memory_date)} · {m.album}{m.location ? ` · ${m.location}` : ''}</p>
                <h3 className="font-display text-2xl font-semibold text-[var(--text-primary)]">{m.title}</h3>
                <p className="text-sm text-[var(--text-secondary)]">{m.description}</p>
              </div>
              <button type="button" title="Edit memory" onClick={() => startEdit(m)} className="p-2 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]">
                <Pencil className="w-4 h-4" />
              </button>
            </article>
          ))}
        </div>
      )}

      {lightbox && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#140e0b]/80 backdrop-blur-xs" onClick={() => setLightbox(null)}>
          <div className="max-w-3xl w-full kissuu-card rounded-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="relative bg-black/90">
              {lightbox.image_url && <img src={lightbox.image_url} alt={lightbox.title} referrerPolicy="no-referrer" className="w-full max-h-[65vh] object-contain" />}
              <button type="button" onClick={() => setLightbox(null)} className="absolute top-3 right-3 p-2 rounded-full bg-black/60 text-white"><X className="w-4 h-4" /></button>
            </div>
            <div className="p-5 space-y-1">
              <p className="text-xs text-[var(--text-muted)]">{formatReadableDate(lightbox.memory_date)} · {lightbox.album}{lightbox.location ? ` · ${lightbox.location}` : ''}</p>
              <h3 className="font-display text-2xl font-semibold text-[var(--text-primary)]">{lightbox.title}</h3>
              <p className="text-sm text-[var(--text-secondary)]">{lightbox.description}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
