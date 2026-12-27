import { useEffect, useRef, useState } from 'react';
import {
  Bold,
  CalendarDays,
  Heart,
  ImagePlus,
  Italic,
  List,
  ListOrdered,
  Lock,
  Paperclip,
  Pin,
  Plus,
  Printer,
  Quote,
  Search,
  Trash2,
  Underline,
  Unlock,
  Wand2,
} from 'lucide-react';
import { RichText } from '../components/RichText';
import { VoiceInputButton } from '../components/VoiceInputButton';
import { api } from '../lib/api';
import { DIARY_CATEGORIES, MOOD_OPTIONS, formatReadableDate, getMoodEmoji, todayISO } from '../lib/constants';
import type { AttachmentItem, DiaryEntry } from '../lib/types';

export function DiaryPage({ initialAction }: { initialAction?: string }) {
  const [entries, setEntries] = useState<DiaryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const [search, setSearch] = useState('');
  const [filterCategory, setFilterCategory] = useState('All');
  const [filterMood, setFilterMood] = useState('All');
  const [filterFav, setFilterFav] = useState(false);
  const [filterDate, setFilterDate] = useState('');

  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState<string>('Personal Life');
  const [mood, setMood] = useState<string>('Calm');
  const [entryDate, setEntryDate] = useState(todayISO());
  const [entryTime, setEntryTime] = useState(() => {
    const n = new Date();
    return `${String(n.getHours()).padStart(2, '0')}:${String(n.getMinutes()).padStart(2, '0')}`;
  });
  const [tags, setTags] = useState('');
  const [isFavorite, setIsFavorite] = useState(false);
  const [isPinned, setIsPinned] = useState(false);
  const [isLocked, setIsLocked] = useState(false);
  const [lockPin, setLockPin] = useState('');
  const [attachments, setAttachments] = useState<AttachmentItem[]>([]);
  const [previewMode, setPreviewMode] = useState(false);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [aiLoading, setAiLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [unlockModal, setUnlockModal] = useState<DiaryEntry | null>(null);
  const [unlockPin, setUnlockPin] = useState('');
  const [unlockErr, setUnlockErr] = useState('');
  const [calMonth, setCalMonth] = useState(() => {
    const n = new Date();
    return new Date(n.getFullYear(), n.getMonth(), 1);
  });

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const autosaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadEntries = async () => {
    const params = new URLSearchParams();
    if (search.trim()) params.set('q', search.trim());
    if (filterCategory !== 'All') params.set('category', filterCategory);
    if (filterMood !== 'All') params.set('mood', filterMood);
    if (filterFav) params.set('favorite', '1');
    if (filterDate) params.set('date', filterDate);
    try {
      const res = await api.get<{ entries: DiaryEntry[] }>(`/api/diary?${params.toString()}`);
      setEntries(res.entries);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadEntries();
  }, [filterCategory, filterMood, filterFav, filterDate]);

  useEffect(() => {
    const t = setTimeout(loadEntries, 250);
    return () => clearTimeout(t);
  }, [search]);

  const startNewEntry = () => {
    const n = new Date();
    setSelectedId(null);
    setIsNew(true);
    setTitle('');
    setSubtitle('');
    setContent('');
    setCategory('Personal Life');
    setMood('Calm');
    setEntryDate(todayISO());
    setEntryTime(`${String(n.getHours()).padStart(2, '0')}:${String(n.getMinutes()).padStart(2, '0')}`);
    setTags('');
    setIsFavorite(false);
    setIsPinned(false);
    setIsLocked(false);
    setLockPin('');
    setAttachments([]);
    setPreviewMode(false);
    setErrorMsg('');
    setSaveState('idle');
  };

  useEffect(() => {
    if (initialAction === 'new') startNewEntry();
  }, [initialAction]);

  const hydrateEditor = (entry: DiaryEntry) => {
    setSelectedId(entry.id);
    setIsNew(false);
    setTitle(entry.title);
    setSubtitle(entry.subtitle);
    setContent(entry.content);
    setCategory(entry.category);
    setMood(entry.mood);
    setEntryDate(entry.entry_date);
    setEntryTime(entry.entry_time);
    setTags(entry.tags);
    setIsFavorite(Boolean(entry.is_favorite));
    setIsPinned(Boolean(entry.is_pinned));
    setIsLocked(Boolean(entry.is_locked));
    setLockPin('');
    setAttachments(entry.attachments || []);
    setPreviewMode(false);
    setErrorMsg('');
    setSaveState('idle');
  };

  const selectEntry = (entry: DiaryEntry) => {
    if (entry.is_locked && entry.has_lock_pin) {
      setUnlockModal(entry);
      setUnlockPin('');
      setUnlockErr('');
      return;
    }
    if (entry.is_locked) {
      api.post<{ entry: DiaryEntry }>(`/api/diary/${entry.id}/unlock`, {}).then((r) => hydrateEditor(r.entry));
      return;
    }
    hydrateEditor(entry);
  };

  const saveEntry = async (silent = false) => {
    if (!title.trim()) {
      if (!silent) setErrorMsg('Please add a title before saving.');
      return;
    }
    setSaveState('saving');
    setErrorMsg('');
    try {
      const payload = {
        title: title.trim(),
        subtitle,
        content,
        category,
        mood,
        entry_date: entryDate,
        entry_time: entryTime,
        tags,
        is_favorite: isFavorite,
        is_pinned: isPinned,
        is_locked: isLocked,
        ...(lockPin.trim() ? { lock_pin: lockPin.trim() } : {}),
        attachments,
      };
      if (selectedId) {
        await api.put(`/api/diary/${selectedId}`, payload);
      } else {
        const res = await api.post<{ entry: DiaryEntry }>('/api/diary', payload);
        setSelectedId(res.entry.id);
        setIsNew(false);
      }
      setSaveState('saved');
      setLockPin('');
      loadEntries();
    } catch (err) {
      setSaveState('error');
      setErrorMsg(err instanceof Error ? err.message : 'Could not save entry.');
    }
  };

  // Gentle auto-save when editing an existing unlocked entry
  useEffect(() => {
    if (!selectedId || isNew || !title.trim()) return;
    if (autosaveTimer.current) clearTimeout(autosaveTimer.current);
    autosaveTimer.current = setTimeout(() => {
      saveEntry(true);
    }, 1800);
    return () => {
      if (autosaveTimer.current) clearTimeout(autosaveTimer.current);
    };
  }, [title, subtitle, content, category, mood, tags]);

  const deleteEntry = async (id: number) => {
    await api.del(`/api/diary/${id}`);
    if (selectedId === id) {
      setSelectedId(null);
      setIsNew(false);
    }
    loadEntries();
  };

  const wrapSelection = (before: string, after = before, linePrefix = false) => {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = content.slice(start, end);
    let next = '';
    if (linePrefix) {
      const replacement = (selected || 'Item').split('\n').map((l) => `${before}${l}`).join('\n');
      next = content.slice(0, start) + replacement + content.slice(end);
    } else {
      next = content.slice(0, start) + before + (selected || 'text') + after + content.slice(end);
    }
    setContent(next);
    requestAnimationFrame(() => el.focus());
  };

  const handleUpload = async (file: File) => {
    try {
      const uploaded = await api.upload(file);
      setAttachments((prev) => [...prev, uploaded]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Upload failed.');
    }
  };

  const polishWithAI = async () => {
    if (!content.trim() && !title.trim()) {
      setErrorMsg('Write a few thoughts first, then let KISSUU AI polish them.');
      return;
    }
    setAiLoading(true);
    setErrorMsg('');
    try {
      const res = await api.post<{ draft: { title: string; subtitle: string; content: string; category: string; mood: string; tags: string } }>(
        '/api/ai/format-diary',
        { text: `${title ? title + '\n' : ''}${content}` }
      );
      setTitle(res.draft.title);
      setSubtitle(res.draft.subtitle);
      setContent(res.draft.content);
      if (DIARY_CATEGORIES.includes(res.draft.category as (typeof DIARY_CATEGORIES)[number])) {
        setCategory(res.draft.category);
      }
      if (MOOD_OPTIONS.some((m) => m.name === res.draft.mood)) {
        setMood(res.draft.mood);
      }
      setTags(res.draft.tags);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'AI polish failed.');
    } finally {
      setAiLoading(false);
    }
  };

  // Calendar grid helper
  const year = calMonth.getFullYear();
  const month = calMonth.getMonth();
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const entriesByDate = new Map<string, DiaryEntry[]>();
  entries.forEach((e) => {
    const arr = entriesByDate.get(e.entry_date) || [];
    arr.push(e);
    entriesByDate.set(e.entry_date, arr);
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--text-primary)]">My Personal Diary</h1>
          <p className="text-sm text-[var(--text-muted)]">Private stories, everyday reflections, and memories worth keeping.</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex p-1 rounded-xl bg-[var(--bg-subtle)]">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap ${
                viewMode === 'list' ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm' : 'text-[var(--text-secondary)]'
              }`}
            >
              Entries
            </button>
            <button
              type="button"
              onClick={() => setViewMode('calendar')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap inline-flex items-center gap-1 ${
                viewMode === 'calendar' ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm' : 'text-[var(--text-secondary)]'
              }`}
            >
              <CalendarDays className="w-3.5 h-3.5" /> Calendar
            </button>
          </div>
          <button
            type="button"
            onClick={startNewEntry}
            className="kissuu-btn-primary px-4 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" /> New Entry
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search titles, thoughts, or tags…"
            className="w-full pl-9 pr-3 py-2 rounded-xl text-sm kissuu-input"
          />
        </div>
        <select value={filterCategory} onChange={(e) => setFilterCategory(e.target.value)} className="px-3 py-2 rounded-xl text-xs kissuu-input">
          <option value="All">All Categories</option>
          {DIARY_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select value={filterMood} onChange={(e) => setFilterMood(e.target.value)} className="px-3 py-2 rounded-xl text-xs kissuu-input">
          <option value="All">All Moods</option>
          {MOOD_OPTIONS.map((m) => <option key={m.name} value={m.name}>{m.emoji} {m.name}</option>)}
        </select>
        <input type="date" value={filterDate} onChange={(e) => setFilterDate(e.target.value)} className="px-3 py-2 rounded-xl text-xs kissuu-input" />
        <button
          type="button"
          onClick={() => setFilterFav((v) => !v)}
          className={`px-3 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap ${
            filterFav ? 'bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent)]/30' : 'kissuu-btn-secondary'
          }`}
        >
          <Heart className="w-3.5 h-3.5" fill={filterFav ? 'currentColor' : 'none'} /> Favourites
        </button>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Left column: Entries list or Calendar */}
        <div className="lg:col-span-5 space-y-3">
          {viewMode === 'calendar' ? (
            <div className="kissuu-card rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <button type="button" onClick={() => setCalMonth(new Date(year, month - 1, 1))} className="kissuu-btn-secondary px-2.5 py-1 rounded-lg text-xs">Prev</button>
                <h2 className="font-display text-xl font-semibold text-[var(--text-primary)]">
                  {calMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
                </h2>
                <button type="button" onClick={() => setCalMonth(new Date(year, month + 1, 1))} className="kissuu-btn-secondary px-2.5 py-1 rounded-lg text-xs">Next</button>
              </div>
              <div className="grid grid-cols-7 gap-1 text-center text-[11px] text-[var(--text-muted)]">
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => <div key={d} className="py-1">{d}</div>)}
              </div>
              <div className="grid grid-cols-7 gap-1">
                {Array.from({ length: firstDay }).map((_, i) => <div key={`e-${i}`} />)}
                {Array.from({ length: daysInMonth }).map((_, idx) => {
                  const day = idx + 1;
                  const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                  const dayEntries = entriesByDate.get(iso) || [];
                  const active = filterDate === iso;
                  return (
                    <button
                      key={iso}
                      type="button"
                      onClick={() => setFilterDate(active ? '' : iso)}
                      className={`h-11 rounded-lg text-xs font-mono-data flex flex-col items-center justify-center transition-colors ${
                        active
                          ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                          : dayEntries.length > 0
                            ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] font-medium'
                            : 'hover:bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
                      }`}
                    >
                      <span>{day}</span>
                      {dayEntries.length > 0 && <span className="text-[10px] leading-none">{getMoodEmoji(dayEntries[0].mood)}</span>}
                    </button>
                  );
                })}
              </div>
              {filterDate && (
                <button type="button" onClick={() => setFilterDate('')} className="text-xs text-[var(--accent)] hover:underline">
                  Clear date filter ({formatReadableDate(filterDate)})
                </button>
              )}
            </div>
          ) : loading ? (
            <div className="space-y-3 animate-pulse">
              {[1, 2, 3].map((i) => <div key={i} className="h-24 rounded-2xl bg-[var(--bg-subtle)]" />)}
            </div>
          ) : entries.length === 0 ? (
            <div className="kissuu-card rounded-2xl p-8 text-center space-y-3">
              <p className="text-sm text-[var(--text-secondary)]">No diary entries match your filters yet.</p>
              <button type="button" onClick={startNewEntry} className="kissuu-btn-primary px-4 py-2 rounded-xl text-xs font-medium">
                Write your first page
              </button>
            </div>
          ) : (
            entries.map((entry) => {
              const active = selectedId === entry.id;
              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => selectEntry(entry)}
                  className={`w-full text-left p-5 rounded-2xl border transition-colors space-y-1.5 ${
                    active
                      ? 'bg-[var(--accent-soft)]/50 border-[var(--accent)]/40'
                      : 'kissuu-card hover:border-[var(--border-strong)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
                    <span className="truncate">
                      {formatReadableDate(entry.entry_date)} · {entry.category} · {getMoodEmoji(entry.mood)} {entry.mood}
                    </span>
                    <span className="inline-flex items-center gap-1 shrink-0">
                      {entry.is_pinned ? <Pin className="w-3.5 h-3.5 text-[var(--accent)]" /> : null}
                      {entry.is_favorite ? <Heart className="w-3.5 h-3.5 text-[var(--accent)]" fill="currentColor" /> : null}
                      {entry.is_locked ? <Lock className="w-3.5 h-3.5 text-[var(--text-muted)]" /> : null}
                    </span>
                  </div>
                  <h3 className="font-display text-xl font-semibold text-[var(--text-primary)] leading-snug">
                    {entry.title}
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)] line-clamp-2">
                    {entry.is_locked ? 'Locked private entry — tap to unlock.' : (entry.subtitle || entry.content.replace(/[*_>#-]/g, ''))}
                  </p>
                </button>
              );
            })
          )}
        </div>

        {/* Right column: Editor */}
        <div className="lg:col-span-7">
          {!isNew && !selectedId ? (
            <div className="kissuu-card rounded-2xl p-12 text-center space-y-3">
              <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
                Select an entry or start a fresh page
              </h2>
              <p className="text-sm text-[var(--text-muted)] max-w-sm mx-auto">
                Format your thoughts, attach photos, dictate in English/Gujarati/Hindi, or ask KISSUU AI to turn rough notes into a warm diary entry.
              </p>
              <button type="button" onClick={startNewEntry} className="kissuu-btn-primary px-5 py-2.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5">
                <Plus className="w-4 h-4" /> Write New Entry
              </button>
            </div>
          ) : (
            <div className="kissuu-card rounded-2xl p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border-hairline)]">
                <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
                  <input type="date" value={entryDate} onChange={(e) => setEntryDate(e.target.value)} className="px-2.5 py-1 rounded-lg kissuu-input font-mono-data" />
                  <input type="time" value={entryTime} onChange={(e) => setEntryTime(e.target.value)} className="px-2.5 py-1 rounded-lg kissuu-input font-mono-data" />
                  {saveState === 'saving' && <span>Saving…</span>}
                  {saveState === 'saved' && <span className="text-[var(--accent)]">Saved</span>}
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    title="Pin entry"
                    onClick={() => setIsPinned((v) => !v)}
                    className={`p-2 rounded-lg transition-colors ${isPinned ? 'bg-[var(--accent-soft)] text-[var(--accent)]' : 'text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]'}`}
                  >
                    <Pin className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    title="Favourite entry"
                    onClick={() => setIsFavorite((v) => !v)}
                    className={`p-2 rounded-lg transition-colors ${isFavorite ? 'bg-[var(--accent-soft)] text-[var(--accent)]' : 'text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]'}`}
                  >
                    <Heart className="w-4 h-4" fill={isFavorite ? 'currentColor' : 'none'} />
                  </button>
                  <button
                    type="button"
                    title="Lock entry privately"
                    onClick={() => setIsLocked((v) => !v)}
                    className={`p-2 rounded-lg transition-colors ${isLocked ? 'bg-[var(--accent-soft)] text-[var(--accent)]' : 'text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]'}`}
                  >
                    {isLocked ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
                  </button>
                  {selectedId && (
                    <button
                      type="button"
                      title="Delete entry"
                      onClick={() => deleteEntry(selectedId)}
                      className="p-2 rounded-lg text-[var(--text-muted)] hover:text-[#a2524c] hover:bg-[var(--bg-subtle)] transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Give today’s story a title…"
                className="w-full bg-transparent font-display text-3xl font-semibold text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/70 focus:outline-none"
              />
              <input
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="Optional subtitle or small reflection line"
                className="w-full bg-transparent text-sm text-[var(--text-secondary)] placeholder:text-[var(--text-muted)]/70 focus:outline-none"
              />

              <div className="grid sm:grid-cols-3 gap-2.5">
                <select value={category} onChange={(e) => setCategory(e.target.value)} className="px-3 py-2 rounded-xl text-xs kissuu-input">
                  {DIARY_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
                <select value={mood} onChange={(e) => setMood(e.target.value)} className="px-3 py-2 rounded-xl text-xs kissuu-input">
                  {MOOD_OPTIONS.map((m) => <option key={m.name} value={m.name}>{m.emoji} {m.name}</option>)}
                </select>
                <input
                  value={tags}
                  onChange={(e) => setTags(e.target.value)}
                  placeholder="Tags (comma separated)"
                  className="px-3 py-2 rounded-xl text-xs kissuu-input"
                />
              </div>

              {isLocked && (
                <div className="flex flex-wrap items-center gap-3 p-3 rounded-xl bg-[var(--bg-subtle)]">
                  <Lock className="w-4 h-4 text-[var(--accent)]" />
                  <input
                    type="password"
                    value={lockPin}
                    onChange={(e) => setLockPin(e.target.value)}
                    placeholder="Set or update 4-digit diary PIN (optional)"
                    className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg text-xs kissuu-input"
                  />
                </div>
              )}

              {/* Rich formatting toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-2 py-2 border-y border-[var(--border-hairline)]">
                <div className="flex flex-wrap items-center gap-1">
                  <button type="button" onClick={() => wrapSelection('**')} title="Bold" className="p-1.5 rounded-lg hover:bg-[var(--bg-subtle)] text-[var(--text-secondary)]"><Bold className="w-4 h-4" /></button>
                  <button type="button" onClick={() => wrapSelection('*')} title="Italic" className="p-1.5 rounded-lg hover:bg-[var(--bg-subtle)] text-[var(--text-secondary)]"><Italic className="w-4 h-4" /></button>
                  <button type="button" onClick={() => wrapSelection('__')} title="Underline" className="p-1.5 rounded-lg hover:bg-[var(--bg-subtle)] text-[var(--text-secondary)]"><Underline className="w-4 h-4" /></button>
                  <button type="button" onClick={() => wrapSelection('- ', '', true)} title="Bullet list" className="p-1.5 rounded-lg hover:bg-[var(--bg-subtle)] text-[var(--text-secondary)]"><List className="w-4 h-4" /></button>
                  <button type="button" onClick={() => wrapSelection('1. ', '', true)} title="Numbered list" className="p-1.5 rounded-lg hover:bg-[var(--bg-subtle)] text-[var(--text-secondary)]"><ListOrdered className="w-4 h-4" /></button>
                  <button type="button" onClick={() => wrapSelection('> ', '', true)} title="Quote" className="p-1.5 rounded-lg hover:bg-[var(--bg-subtle)] text-[var(--text-secondary)]"><Quote className="w-4 h-4" /></button>
                  <button type="button" onClick={() => fileRef.current?.click()} title="Attach photo or PDF/document" className="p-1.5 rounded-lg hover:bg-[var(--bg-subtle)] text-[var(--text-secondary)]"><ImagePlus className="w-4 h-4" /></button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    title="Print or save entry as PDF (supports Gujarati & Hindi)"
                    className="p-1.5 rounded-lg hover:bg-[var(--bg-subtle)] text-[var(--text-secondary)]"
                  >
                    <Printer className="w-4 h-4" />
                  </button>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*,application/pdf,.txt,.csv"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleUpload(f);
                      e.target.value = '';
                    }}
                  />
                </div>
                <div className="flex items-center gap-2">
                  <VoiceInputButton onTranscript={(text) => setContent((c) => (c ? `${c} ${text}` : text))} compact />
                  <button
                    type="button"
                    onClick={() => setPreviewMode((v) => !v)}
                    className="text-xs px-2.5 py-1.5 rounded-lg kissuu-btn-secondary whitespace-nowrap"
                  >
                    {previewMode ? 'Edit' : 'Preview'}
                  </button>
                </div>
              </div>

              {previewMode ? (
                <div className="min-h-[260px] py-2">
                  <RichText content={content || 'Nothing written yet.'} />
                </div>
              ) : (
                <textarea
                  ref={textareaRef}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  rows={12}
                  placeholder="Write freely in English, Gujarati, Hindi, or mixed Gujlish… KISSUU AI can also polish your rough thoughts into a diary page."
                  className="w-full resize-y bg-transparent text-[15px] leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none min-h-[260px]"
                />
              )}

              {attachments.length > 0 && (
                <div className="space-y-3 pt-2">
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {attachments.filter((a) => a.type.startsWith('image/')).map((att, idx) => (
                      <div key={`${att.url}-${idx}`} className="relative group rounded-xl overflow-hidden bg-[var(--bg-subtle)] aspect-[4/3]">
                        <img src={att.url} alt={att.name} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                        <button
                          type="button"
                          onClick={() => setAttachments((p) => p.filter((x) => x.url !== att.url))}
                          className="absolute top-2 right-2 bg-[#221814]/75 text-white p-1 rounded-md opacity-0 group-hover:opacity-100 transition-opacity"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {attachments.filter((a) => !a.type.startsWith('image/')).map((att, idx) => (
                      <div key={`${att.url}-doc-${idx}`} className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[var(--bg-subtle)] text-xs">
                        <Paperclip className="w-3.5 h-3.5 text-[var(--accent)]" />
                        <a href={att.url} target="_blank" rel="noopener noreferrer" className="text-[var(--text-primary)] hover:underline truncate max-w-[200px]">
                          {att.name}
                        </a>
                        <button type="button" onClick={() => setAttachments((p) => p.filter((x) => x.url !== att.url))} className="text-[var(--text-muted)] hover:text-[#a2524c]">
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {errorMsg && (
                <p className="text-xs px-3 py-2 rounded-lg bg-[#fcebed] dark:bg-[#3a2024] text-[#8c3242] dark:text-[#f2aab6]">
                  {errorMsg}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={polishWithAI}
                  disabled={aiLoading}
                  className="kissuu-btn-secondary px-4 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-60"
                >
                  <Wand2 className="w-3.5 h-3.5 text-[var(--accent)]" />
                  {aiLoading ? 'Polishing with KISSUU AI…' : 'Turn into Diary with KISSUU AI'}
                </button>
                <button
                  type="button"
                  onClick={() => saveEntry(false)}
                  className="kissuu-btn-primary px-5 py-2.5 rounded-xl text-xs font-medium"
                >
                  Save Entry
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Unlock modal */}
      {unlockModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1c1410]/45 backdrop-blur-xs">
          <div className="w-full max-w-sm kissuu-card rounded-2xl p-6 space-y-4">
            <h3 className="font-display text-2xl font-semibold text-[var(--text-primary)]">Unlock private entry</h3>
            <p className="text-xs text-[var(--text-muted)]">Enter the PIN for “{unlockModal.title}”.</p>
            <input
              type="password"
              autoFocus
              value={unlockPin}
              onChange={(e) => setUnlockPin(e.target.value)}
              placeholder="Diary PIN"
              className="w-full px-3.5 py-2.5 rounded-xl text-sm kissuu-input"
            />
            {unlockErr && <p className="text-xs text-[#a2524c]">{unlockErr}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setUnlockModal(null)} className="kissuu-btn-secondary px-4 py-2 rounded-xl text-xs">Cancel</button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    const r = await api.post<{ entry: DiaryEntry }>(`/api/diary/${unlockModal.id}/unlock`, { pin: unlockPin });
                    setUnlockModal(null);
                    hydrateEditor(r.entry);
                  } catch (err) {
                    setUnlockErr(err instanceof Error ? err.message : 'Wrong PIN');
                  }
                }}
                className="kissuu-btn-primary px-4 py-2 rounded-xl text-xs font-medium"
              >
                Unlock
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
