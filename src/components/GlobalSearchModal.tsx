import { useEffect, useState } from 'react';
import { BookOpen, Briefcase, Calendar, CheckSquare, FileText, Image, MessageCircle, Search, Target, X } from 'lucide-react';
import { api } from '../lib/api';
import type { NavPage, SearchResults } from '../lib/types';

const EMPTY: SearchResults = {
  diary: [],
  officeNotes: [],
  officeLogs: [],
  tasks: [],
  events: [],
  memories: [],
  goals: [],
  notes: [],
  aiMessages: [],
};

export function GlobalSearchModal({
  open,
  onClose,
  onNavigate,
}: {
  open: boolean;
  onClose: () => void;
  onNavigate: (page: NavPage) => void;
}) {
  const [query, setQuery] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [filter, setFilter] = useState<'all' | 'diary' | 'office' | 'tasks' | 'memories' | 'goals' | 'notes' | 'ai'>('all');
  const [results, setResults] = useState<SearchResults>(EMPTY);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    const q = query.trim();
    if (!q && !dateFrom && !dateTo) {
      setResults(EMPTY);
      return;
    }
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (q) params.set('q', q);
        if (dateFrom) params.set('from', dateFrom);
        if (dateTo) params.set('to', dateTo);
        const res = await api.get<SearchResults>(`/api/search?${params.toString()}`);
        setResults(res);
      } catch {
        setResults(EMPTY);
      } finally {
        setLoading(false);
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [query, dateFrom, dateTo, open]);

  if (!open) return null;

  const go = (page: NavPage) => {
    onNavigate(page);
    onClose();
  };

  const totalCount =
    results.diary.length +
    results.officeNotes.length +
    results.officeLogs.length +
    results.tasks.length +
    results.events.length +
    results.memories.length +
    results.goals.length +
    results.notes.length +
    results.aiMessages.length;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-14 px-4 bg-[#1c1410]/45 backdrop-blur-xs" onClick={onClose}>
      <div
        className="w-full max-w-2xl kissuu-card rounded-2xl overflow-hidden shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[var(--border-hairline)]">
          <Search className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search diary, office notes, Excel formulas, memories, tasks, AI chats…"
            className="flex-1 bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 px-4 py-2 border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]/40">
          <span className="text-[11px] text-[var(--text-muted)]">Date range:</span>
          <input type="date" aria-label="From date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="px-2 py-1 rounded-lg text-[11px] kissuu-input font-mono-data" />
          <span className="text-[11px] text-[var(--text-muted)]">to</span>
          <input type="date" aria-label="To date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="px-2 py-1 rounded-lg text-[11px] kissuu-input font-mono-data" />
          {(dateFrom || dateTo) && (
            <button type="button" onClick={() => { setDateFrom(''); setDateTo(''); }} className="text-[11px] text-[var(--accent)] hover:underline">
              Clear dates
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 px-4 py-2 overflow-x-auto border-b border-[var(--border-hairline)]">
          {(
            [
              ['all', 'All'],
              ['diary', 'Diary'],
              ['office', 'Office'],
              ['tasks', 'Tasks & Events'],
              ['memories', 'Memories'],
              ['goals', 'Goals'],
              ['notes', 'Notes'],
              ['ai', 'KISSUU AI'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                filter === key
                  ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="max-h-[56vh] overflow-y-auto p-4 space-y-5">
          {!query.trim() && !dateFrom && !dateTo ? (
            <p className="text-sm text-[var(--text-muted)] text-center py-8">
              Type a keyword or pick a date range to search across your personal space.
            </p>
          ) : loading ? (
            <p className="text-sm text-[var(--text-muted)] text-center py-8">Searching your space…</p>
          ) : totalCount === 0 ? (
            <p className="text-sm text-[var(--text-muted)] text-center py-8">
              No matches found for your filters.
            </p>
          ) : (
            <>
              {(filter === 'all' || filter === 'diary') && results.diary.length > 0 && (
                <section className="space-y-1.5">
                  <p className="text-xs font-medium text-[var(--text-muted)] flex items-center gap-1.5">
                    <BookOpen className="w-3.5 h-3.5" /> Diary Entries
                  </p>
                  {results.diary.map((e) => (
                    <button key={e.id} onClick={() => go('diary')} className="w-full text-left px-3 py-2 rounded-lg hover:bg-[var(--bg-subtle)] transition-colors">
                      <p className="text-sm font-medium text-[var(--text-primary)]">{e.title}</p>
                      <p className="text-xs text-[var(--text-muted)]">{e.entry_date} · {e.category} · {e.mood}</p>
                    </button>
                  ))}
                </section>
              )}

              {(filter === 'all' || filter === 'office') && (results.officeNotes.length > 0 || results.officeLogs.length > 0) && (
                <section className="space-y-1.5">
                  <p className="text-xs font-medium text-[var(--text-muted)] flex items-center gap-1.5">
                    <Briefcase className="w-3.5 h-3.5" /> Office Diary
                  </p>
                  {results.officeNotes.map((n) => (
                    <button key={`on-${n.id}`} onClick={() => go('office')} className="w-full text-left px-3 py-2 rounded-lg hover:bg-[var(--bg-subtle)] transition-colors">
                      <p className="text-sm font-medium text-[var(--text-primary)]">{n.title}</p>
                      <p className="text-xs text-[var(--text-muted)]">{n.section} {n.shortcut_or_formula ? `· ${n.shortcut_or_formula}` : ''}</p>
                    </button>
                  ))}
                  {results.officeLogs.map((l) => (
                    <button key={`ol-${l.id}`} onClick={() => go('office')} className="w-full text-left px-3 py-2 rounded-lg hover:bg-[var(--bg-subtle)] transition-colors">
                      <p className="text-sm font-medium text-[var(--text-primary)]">Work Log · {l.log_date}</p>
                      <p className="text-xs text-[var(--text-muted)] truncate">{l.completed_work || l.learned}</p>
                    </button>
                  ))}
                </section>
              )}

              {(filter === 'all' || filter === 'tasks') && (results.tasks.length > 0 || results.events.length > 0) && (
                <section className="space-y-1.5">
                  <p className="text-xs font-medium text-[var(--text-muted)] flex items-center gap-1.5">
                    <CheckSquare className="w-3.5 h-3.5" /> Tasks & Events
                  </p>
                  {results.tasks.map((t) => (
                    <button key={`t-${t.id}`} onClick={() => go('planner')} className="w-full text-left px-3 py-2 rounded-lg hover:bg-[var(--bg-subtle)] transition-colors">
                      <p className="text-sm font-medium text-[var(--text-primary)]">{t.title}</p>
                      <p className="text-xs text-[var(--text-muted)]">{t.task_date} · {t.priority} priority</p>
                    </button>
                  ))}
                  {results.events.map((ev) => (
                    <button key={`ev-${ev.id}`} onClick={() => go('calendar')} className="w-full text-left px-3 py-2 rounded-lg hover:bg-[var(--bg-subtle)] transition-colors flex items-center gap-2">
                      <Calendar className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                      <div>
                        <p className="text-sm font-medium text-[var(--text-primary)]">{ev.title}</p>
                        <p className="text-xs text-[var(--text-muted)]">{ev.event_date} · {ev.event_type}</p>
                      </div>
                    </button>
                  ))}
                </section>
              )}

              {(filter === 'all' || filter === 'memories') && results.memories.length > 0 && (
                <section className="space-y-1.5">
                  <p className="text-xs font-medium text-[var(--text-muted)] flex items-center gap-1.5">
                    <Image className="w-3.5 h-3.5" /> Memories
                  </p>
                  {results.memories.map((m) => (
                    <button key={m.id} onClick={() => go('memories')} className="w-full text-left px-3 py-2 rounded-lg hover:bg-[var(--bg-subtle)] transition-colors">
                      <p className="text-sm font-medium text-[var(--text-primary)]">{m.title}</p>
                      <p className="text-xs text-[var(--text-muted)]">{m.memory_date} · {m.album}</p>
                    </button>
                  ))}
                </section>
              )}

              {(filter === 'all' || filter === 'goals') && results.goals.length > 0 && (
                <section className="space-y-1.5">
                  <p className="text-xs font-medium text-[var(--text-muted)] flex items-center gap-1.5">
                    <Target className="w-3.5 h-3.5" /> Goals & Dreams
                  </p>
                  {results.goals.map((g) => (
                    <button key={g.id} onClick={() => go('goals')} className="w-full text-left px-3 py-2 rounded-lg hover:bg-[var(--bg-subtle)] transition-colors">
                      <p className="text-sm font-medium text-[var(--text-primary)]">{g.title}</p>
                      <p className="text-xs text-[var(--text-muted)]">{g.category} · {g.progress}%</p>
                    </button>
                  ))}
                </section>
              )}

              {(filter === 'all' || filter === 'notes') && results.notes.length > 0 && (
                <section className="space-y-1.5">
                  <p className="text-xs font-medium text-[var(--text-muted)] flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5" /> Personal Notes
                  </p>
                  {results.notes.map((n) => (
                    <button key={n.id} onClick={() => go('notes')} className="w-full text-left px-3 py-2 rounded-lg hover:bg-[var(--bg-subtle)] transition-colors">
                      <p className="text-sm font-medium text-[var(--text-primary)]">{n.title}</p>
                      <p className="text-xs text-[var(--text-muted)]">{n.section}</p>
                    </button>
                  ))}
                </section>
              )}

              {(filter === 'all' || filter === 'ai') && results.aiMessages.length > 0 && (
                <section className="space-y-1.5">
                  <p className="text-xs font-medium text-[var(--text-muted)] flex items-center gap-1.5">
                    <MessageCircle className="w-3.5 h-3.5" /> KISSUU AI Conversations
                  </p>
                  {results.aiMessages.map((m) => (
                    <button key={m.id} onClick={() => go('ai')} className="w-full text-left px-3 py-2 rounded-lg hover:bg-[var(--bg-subtle)] transition-colors">
                      <p className="text-xs text-[var(--text-muted)]">{m.conversation_title}</p>
                      <p className="text-sm text-[var(--text-primary)] line-clamp-2">{m.content}</p>
                    </button>
                  ))}
                </section>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
