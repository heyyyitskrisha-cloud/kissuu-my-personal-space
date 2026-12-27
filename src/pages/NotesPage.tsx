import { useEffect, useState } from 'react';
import { ExternalLink, Heart, Pencil, Plus, Search, ShieldAlert, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import { NOTE_SECTIONS, safeExternalHref } from '../lib/constants';
import type { PersonalNote } from '../lib/types';

export function NotesPage({ initialAction }: { initialAction?: string }) {
  const [notes, setNotes] = useState<PersonalNote[]>([]);
  const [section, setSection] = useState('All');
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(initialAction === 'new');
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState({ title: '', section: 'Important Notes', content: '', url: '' });

  const load = async () => {
    const res = await api.get<{ notes: PersonalNote[] }>('/api/notes');
    setNotes(res.notes);
  };

  useEffect(() => {
    load();
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setForm({ title: '', section: 'Important Notes', content: '', url: '' });
  };

  const startEdit = (n: PersonalNote) => {
    setEditingId(n.id);
    setForm({ title: n.title, section: n.section, content: n.content, url: n.url });
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    if (editingId) {
      const existing = notes.find((n) => n.id === editingId);
      await api.put(`/api/notes/${editingId}`, { ...form, is_favorite: existing?.is_favorite ?? 0 });
    } else {
      await api.post('/api/notes', form);
    }
    setShowForm(false);
    resetForm();
    load();
  };

  const filtered = notes.filter((n) => {
    if (section !== 'All' && n.section !== section) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q) || n.section.toLowerCase().includes(q);
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--text-primary)]">My Notes & Knowledge Library</h1>
          <p className="text-sm text-[var(--text-muted)]">Learning notes, Excel formulas, favourite quotes, helpful links & saved ideas.</p>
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
          <Plus className="w-4 h-4" /> {showForm ? 'Close' : 'New Note'}
        </button>
      </div>

      <p className="text-xs text-[var(--text-muted)] flex items-center gap-1.5">
        <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
        Keep actual passwords, PINs, or banking secrets in a dedicated password manager — never save them inside notes.
      </p>

      {showForm && (
        <form onSubmit={submit} className="kissuu-card rounded-2xl p-6 space-y-3">
          {editingId && <p className="text-xs font-medium text-[var(--accent)]">Editing note</p>}
          <div className="grid sm:grid-cols-2 gap-3">
            <input required placeholder="Note title…" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="px-3.5 py-2.5 rounded-xl text-sm kissuu-input" />
            <select value={form.section} onChange={(e) => setForm({ ...form, section: e.target.value })} className="px-3 py-2.5 rounded-xl text-xs kissuu-input">
              {NOTE_SECTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <input placeholder="Useful website URL (optional, https://…)" value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl text-sm kissuu-input" />
          <textarea rows={4} placeholder="Write your note, quote, formula, or saved answer…" value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl text-sm kissuu-input" />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => { setShowForm(false); resetForm(); }} className="kissuu-btn-secondary px-4 py-2 rounded-xl text-xs">Cancel</button>
            <button type="submit" className="kissuu-btn-primary px-5 py-2.5 rounded-xl text-xs font-medium">
              {editingId ? 'Save Changes' : 'Save Note'}
            </button>
          </div>
        </form>
      )}

      <div className="flex flex-wrap gap-2.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search notes & quotes…" className="w-full pl-9 pr-3 py-2 rounded-xl text-sm kissuu-input" />
        </div>
        <select value={section} onChange={(e) => setSection(e.target.value)} className="px-3 py-2 rounded-xl text-xs kissuu-input">
          <option value="All">All Sections</option>
          {NOTE_SECTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>

      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.length === 0 ? (
          <div className="md:col-span-2 lg:col-span-3 kissuu-card rounded-2xl p-10 text-center text-sm text-[var(--text-muted)]">
            No notes saved in this section yet.
          </div>
        ) : (
          filtered.map((n) => {
            const href = safeExternalHref(n.url);
            return (
              <article key={n.id} className="kissuu-card rounded-2xl p-5 flex flex-col space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs text-[var(--text-muted)]">{n.section}</p>
                    <h3 className="font-display text-xl font-semibold text-[var(--text-primary)]">{n.title}</h3>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button type="button" title="Edit note" onClick={() => startEdit(n)} className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]">
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await api.put(`/api/notes/${n.id}`, { ...n, is_favorite: n.is_favorite ? 0 : 1 });
                        load();
                      }}
                      className="p-1 text-[var(--text-muted)] hover:text-[var(--accent)]"
                    >
                      <Heart className="w-3.5 h-3.5" fill={n.is_favorite ? 'var(--accent)' : 'none'} />
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await api.del(`/api/notes/${n.id}`);
                        load();
                      }}
                      className="p-1 text-[var(--text-muted)] hover:text-[#a2524c]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <p className="text-sm text-[var(--text-secondary)] whitespace-pre-wrap leading-relaxed flex-1">{n.content}</p>
                {href && (
                  <a href={href} target="_blank" rel="noopener noreferrer" className="text-xs text-[var(--accent)] hover:underline inline-flex items-center gap-1 pt-1">
                    Open link <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </article>
            );
          })
        )}
      </div>
    </div>
  );
}
