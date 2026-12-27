import { useEffect, useState } from 'react';
import { Briefcase, Copy, Heart, Pencil, Plus, Trash2, Wand2 } from 'lucide-react';
import { RichText } from '../components/RichText';
import { api } from '../lib/api';
import { OFFICE_SECTIONS, formatReadableDate, todayISO } from '../lib/constants';
import type { OfficeLog, OfficeNote } from '../lib/types';

export function OfficeDiaryPage() {
  const [tab, setTab] = useState<'logs' | 'notes' | 'progress' | 'ai'>('logs');
  const [logs, setLogs] = useState<OfficeLog[]>([]);
  const [notes, setNotes] = useState<OfficeNote[]>([]);
  const [sectionFilter, setSectionFilter] = useState('All');

  // Work log form
  const [showLogForm, setShowLogForm] = useState(false);
  const [editingLogId, setEditingLogId] = useState<number | null>(null);
  const [logForm, setLogForm] = useState({
    log_date: todayISO(),
    arrival_time: '09:30',
    leaving_time: '18:30',
    completed_work: '',
    pending_work: '',
    instructions: '',
    learned: '',
    problems: '',
    solutions: '',
    summary: '',
  });

  // Note form
  const [showNoteForm, setShowNoteForm] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<number | null>(null);
  const [noteForm, setNoteForm] = useState({
    section: 'Excel Formulas',
    title: '',
    shortcut_or_formula: '',
    content: '',
    category: 'Excel',
  });

  // AI helper
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiResult, setAiResult] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiErr, setAiErr] = useState('');

  const loadAll = async () => {
    const [lRes, nRes] = await Promise.all([
      api.get<{ logs: OfficeLog[] }>('/api/office/logs'),
      api.get<{ notes: OfficeNote[] }>('/api/office/notes'),
    ]);
    setLogs(lRes.logs);
    setNotes(nRes.notes);
  };

  useEffect(() => {
    loadAll();
  }, []);

  const resetLogForm = () => {
    setEditingLogId(null);
    setLogForm({
      log_date: todayISO(),
      arrival_time: '09:30',
      leaving_time: '18:30',
      completed_work: '',
      pending_work: '',
      instructions: '',
      learned: '',
      problems: '',
      solutions: '',
      summary: '',
    });
  };

  const submitLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingLogId) {
      await api.put(`/api/office/logs/${editingLogId}`, logForm);
    } else {
      await api.post('/api/office/logs', logForm);
    }
    setShowLogForm(false);
    resetLogForm();
    loadAll();
  };

  const startEditLog = (l: OfficeLog) => {
    setEditingLogId(l.id);
    setLogForm({
      log_date: l.log_date,
      arrival_time: l.arrival_time,
      leaving_time: l.leaving_time,
      completed_work: l.completed_work,
      pending_work: l.pending_work,
      instructions: l.instructions,
      learned: l.learned,
      problems: l.problems,
      solutions: l.solutions,
      summary: l.summary,
    });
    setShowLogForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const resetNoteForm = () => {
    setEditingNoteId(null);
    setNoteForm({ section: 'Excel Formulas', title: '', shortcut_or_formula: '', content: '', category: 'Excel' });
  };

  const submitNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteForm.title.trim()) return;
    if (editingNoteId) {
      const existing = notes.find((n) => n.id === editingNoteId);
      await api.put(`/api/office/notes/${editingNoteId}`, { ...noteForm, is_favorite: existing?.is_favorite ?? 0 });
    } else {
      await api.post('/api/office/notes', noteForm);
    }
    setShowNoteForm(false);
    resetNoteForm();
    loadAll();
  };

  const startEditNote = (n: OfficeNote) => {
    setEditingNoteId(n.id);
    setNoteForm({
      section: n.section,
      title: n.title,
      shortcut_or_formula: n.shortcut_or_formula,
      content: n.content,
      category: n.category,
    });
    setShowNoteForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const askOfficeAI = async (preset?: string) => {
    const prompt = (preset ?? aiPrompt).trim();
    if (!prompt) return;
    setAiLoading(true);
    setAiErr('');
    try {
      const res = await api.post<{ text: string }>('/api/ai/assist', {
        prompt: `Office work & computer learning request: ${prompt}`,
      });
      setAiResult(res.text);
    } catch (err) {
      setAiErr(err instanceof Error ? err.message : 'Unable to reach KISSUU AI.');
    } finally {
      setAiLoading(false);
    }
  };

  const filteredNotes = notes.filter((n) => sectionFilter === 'All' || n.section === sectionFilter);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--text-primary)]">My Office Diary</h1>
          <p className="text-sm text-[var(--text-muted)]">Work logs, Excel formulas, shortcuts, meeting notes & daily skills learned.</p>
        </div>
        <div className="flex flex-wrap gap-1 p-1 rounded-xl bg-[var(--bg-subtle)]">
          {(
            [
              ['logs', 'Daily Work Log'],
              ['notes', 'Learning & Formulas'],
              ['progress', 'Work Progress'],
              ['ai', 'AI Work Helper'],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                tab === k ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm' : 'text-[var(--text-secondary)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'logs' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                if (showLogForm) {
                  setShowLogForm(false);
                  resetLogForm();
                } else {
                  resetLogForm();
                  setShowLogForm(true);
                }
              }}
              className="kissuu-btn-primary px-4 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" /> {showLogForm ? 'Close Form' : 'Add Work Log'}
            </button>
          </div>

          {showLogForm && (
            <form onSubmit={submitLog} className="kissuu-card rounded-2xl p-6 space-y-4">
              {editingLogId && <p className="text-xs font-medium text-[var(--accent)]">Editing work log</p>}
              <div className="grid sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-xs text-[var(--text-muted)]">Date</label>
                  <input type="date" required value={logForm.log_date} onChange={(e) => setLogForm({ ...logForm, log_date: e.target.value })} className="w-full px-3 py-2 rounded-xl text-xs kissuu-input" />
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-[var(--text-muted)]">Arrival Time</label>
                  <input type="time" value={logForm.arrival_time} onChange={(e) => setLogForm({ ...logForm, arrival_time: e.target.value })} className="w-full px-3 py-2 rounded-xl text-xs kissuu-input" />
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-[var(--text-muted)]">Leaving Time</label>
                  <input type="time" value={logForm.leaving_time} onChange={(e) => setLogForm({ ...logForm, leaving_time: e.target.value })} className="w-full px-3 py-2 rounded-xl text-xs kissuu-input" />
                </div>
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                <textarea rows={3} placeholder="Work completed today…" value={logForm.completed_work} onChange={(e) => setLogForm({ ...logForm, completed_work: e.target.value })} className="px-3 py-2 rounded-xl text-sm kissuu-input" />
                <textarea rows={3} placeholder="Pending work for tomorrow…" value={logForm.pending_work} onChange={(e) => setLogForm({ ...logForm, pending_work: e.target.value })} className="px-3 py-2 rounded-xl text-sm kissuu-input" />
                <textarea rows={2} placeholder="Important instructions from seniors…" value={logForm.instructions} onChange={(e) => setLogForm({ ...logForm, instructions: e.target.value })} className="px-3 py-2 rounded-xl text-sm kissuu-input" />
                <textarea rows={2} placeholder="New things & skills learned…" value={logForm.learned} onChange={(e) => setLogForm({ ...logForm, learned: e.target.value })} className="px-3 py-2 rounded-xl text-sm kissuu-input" />
                <textarea rows={2} placeholder="Problems or mistakes faced…" value={logForm.problems} onChange={(e) => setLogForm({ ...logForm, problems: e.target.value })} className="px-3 py-2 rounded-xl text-sm kissuu-input" />
                <textarea rows={2} placeholder="Solutions & corrections…" value={logForm.solutions} onChange={(e) => setLogForm({ ...logForm, solutions: e.target.value })} className="px-3 py-2 rounded-xl text-sm kissuu-input" />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => { setShowLogForm(false); resetLogForm(); }} className="kissuu-btn-secondary px-4 py-2 rounded-xl text-xs">Cancel</button>
                <button type="submit" className="kissuu-btn-primary px-5 py-2.5 rounded-xl text-xs font-medium">
                  {editingLogId ? 'Save Changes' : 'Save Work Log'}
                </button>
              </div>
            </form>
          )}

          {logs.length === 0 ? (
            <div className="kissuu-card rounded-2xl p-10 text-center space-y-2">
              <Briefcase className="w-6 h-6 mx-auto text-[var(--text-muted)]" />
              <p className="text-sm text-[var(--text-secondary)]">No office logs recorded yet. Log your day’s work and new learnings.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {logs.map((l) => (
                <article key={l.id} className="kissuu-card rounded-2xl p-6 space-y-3">
                  <div className="flex items-center justify-between gap-4 border-b border-[var(--border-hairline)] pb-3">
                    <div>
                      <h3 className="font-display text-2xl font-semibold text-[var(--text-primary)]">{formatReadableDate(l.log_date)}</h3>
                      <p className="text-xs font-mono-data text-[var(--text-muted)]">{l.arrival_time} – {l.leaving_time}</p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button type="button" title="Edit log" onClick={() => startEditLog(l)} className="p-2 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]">
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        title="Delete log"
                        onClick={async () => {
                          await api.del(`/api/office/logs/${l.id}`);
                          loadAll();
                        }}
                        className="p-2 rounded-lg text-[var(--text-muted)] hover:text-[#a2524c] hover:bg-[var(--bg-subtle)]"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  <div className="grid sm:grid-cols-2 gap-4 text-sm">
                    {l.completed_work && <div><p className="text-xs text-[var(--text-muted)] mb-1">Work Completed</p><p className="text-[var(--text-secondary)] whitespace-pre-wrap">{l.completed_work}</p></div>}
                    {l.pending_work && <div><p className="text-xs text-[var(--text-muted)] mb-1">Pending Work</p><p className="text-[var(--text-secondary)] whitespace-pre-wrap">{l.pending_work}</p></div>}
                    {l.instructions && <div><p className="text-xs text-[var(--text-muted)] mb-1">Important Instructions</p><p className="text-[var(--text-secondary)] whitespace-pre-wrap">{l.instructions}</p></div>}
                    {l.learned && <div><p className="text-xs text-[var(--text-muted)] mb-1">New Things Learned</p><p className="text-[var(--text-secondary)] whitespace-pre-wrap">{l.learned}</p></div>}
                    {l.problems && <div><p className="text-xs text-[var(--text-muted)] mb-1">Problems Faced</p><p className="text-[var(--text-secondary)] whitespace-pre-wrap">{l.problems}</p></div>}
                    {l.solutions && <div><p className="text-xs text-[var(--text-muted)] mb-1">Solutions</p><p className="text-[var(--text-secondary)] whitespace-pre-wrap">{l.solutions}</p></div>}
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'notes' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <select value={sectionFilter} onChange={(e) => setSectionFilter(e.target.value)} className="px-3 py-2 rounded-xl text-xs kissuu-input">
              <option value="All">All Sections</option>
              {OFFICE_SECTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
            <button
              type="button"
              onClick={() => {
                if (showNoteForm) {
                  setShowNoteForm(false);
                  resetNoteForm();
                } else {
                  resetNoteForm();
                  setShowNoteForm(true);
                }
              }}
              className="kissuu-btn-primary px-4 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" /> {showNoteForm ? 'Close Form' : 'Add Note / Formula'}
            </button>
          </div>

          {showNoteForm && (
            <form onSubmit={submitNote} className="kissuu-card rounded-2xl p-6 space-y-3">
              {editingNoteId && <p className="text-xs font-medium text-[var(--accent)]">Editing note</p>}
              <div className="grid sm:grid-cols-2 gap-3">
                <select value={noteForm.section} onChange={(e) => setNoteForm({ ...noteForm, section: e.target.value })} className="px-3 py-2 rounded-xl text-xs kissuu-input">
                  {OFFICE_SECTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
                <input required placeholder="Title (e.g. XLOOKUP basics, Senior contact)" value={noteForm.title} onChange={(e) => setNoteForm({ ...noteForm, title: e.target.value })} className="px-3 py-2 rounded-xl text-sm kissuu-input" />
              </div>
              <input placeholder="Formula or keyboard shortcut (optional)" value={noteForm.shortcut_or_formula} onChange={(e) => setNoteForm({ ...noteForm, shortcut_or_formula: e.target.value })} className="w-full px-3 py-2 rounded-xl text-xs font-mono-data kissuu-input" />
              <textarea rows={4} placeholder="Step-by-step instructions or notes…" value={noteForm.content} onChange={(e) => setNoteForm({ ...noteForm, content: e.target.value })} className="w-full px-3 py-2 rounded-xl text-sm kissuu-input" />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => { setShowNoteForm(false); resetNoteForm(); }} className="kissuu-btn-secondary px-4 py-2 rounded-xl text-xs">Cancel</button>
                <button type="submit" className="kissuu-btn-primary px-5 py-2.5 rounded-xl text-xs font-medium">
                  {editingNoteId ? 'Save Changes' : 'Save Note'}
                </button>
              </div>
            </form>
          )}

          <div className="grid md:grid-cols-2 gap-4">
            {filteredNotes.map((n) => (
              <article key={n.id} className="kissuu-card rounded-2xl p-5 space-y-2.5 flex flex-col">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs text-[var(--text-muted)]">{n.section}</p>
                    <h3 className="font-display text-xl font-semibold text-[var(--text-primary)]">{n.title}</h3>
                  </div>
                  <div className="flex items-center gap-1">
                    <button type="button" title="Edit note" onClick={() => startEditNote(n)} className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)]">
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await api.put(`/api/office/notes/${n.id}`, { ...n, is_favorite: n.is_favorite ? 0 : 1 });
                        loadAll();
                      }}
                      className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--accent)]"
                    >
                      <Heart className="w-3.5 h-3.5" fill={n.is_favorite ? 'var(--accent)' : 'none'} />
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await api.del(`/api/office/notes/${n.id}`);
                        loadAll();
                      }}
                      className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[#a2524c]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                {n.shortcut_or_formula && (
                  <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[var(--bg-subtle)]">
                    <code className="font-mono-data text-xs text-[var(--text-primary)] truncate">{n.shortcut_or_formula}</code>
                    <button
                      type="button"
                      onClick={() => navigator.clipboard.writeText(n.shortcut_or_formula)}
                      className="text-[var(--text-muted)] hover:text-[var(--text-primary)] shrink-0"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
                <p className="text-sm text-[var(--text-secondary)] whitespace-pre-wrap leading-relaxed">{n.content}</p>
              </article>
            ))}
          </div>
        </div>
      )}

      {tab === 'progress' && (
        <div className="grid sm:grid-cols-3 gap-4">
          <div className="kissuu-card rounded-2xl p-6 space-y-1">
            <p className="text-xs text-[var(--text-muted)]">Work Days Logged</p>
            <p className="font-display text-3xl font-semibold tabular-nums text-[var(--text-primary)]">{logs.length}</p>
          </div>
          <div className="kissuu-card rounded-2xl p-6 space-y-1">
            <p className="text-xs text-[var(--text-muted)]">Saved Formulas & Notes</p>
            <p className="font-display text-3xl font-semibold tabular-nums text-[var(--text-primary)]">{notes.length}</p>
          </div>
          <div className="kissuu-card rounded-2xl p-6 space-y-1">
            <p className="text-xs text-[var(--text-muted)]">Excel Formulas Saved</p>
            <p className="font-display text-3xl font-semibold tabular-nums text-[var(--text-primary)]">
              {notes.filter((n) => n.section === 'Excel Formulas').length}
            </p>
          </div>
          <div className="sm:col-span-3 kissuu-card rounded-2xl p-6 space-y-3">
            <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">Recent Skills & Lessons</h2>
            {logs.filter((l) => l.learned.trim()).length === 0 ? (
              <p className="text-sm text-[var(--text-muted)]">Add what you learned inside a Daily Work Log to track your growth over time.</p>
            ) : (
              <ul className="divide-y divide-[var(--border-hairline)]">
                {logs.filter((l) => l.learned.trim()).map((l) => (
                  <li key={l.id} className="py-3">
                    <p className="text-xs text-[var(--text-muted)]">{formatReadableDate(l.log_date)}</p>
                    <p className="text-sm text-[var(--text-primary)]">{l.learned}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {tab === 'ai' && (
        <div className="kissuu-card rounded-2xl p-6 space-y-4">
          <div className="space-y-1">
            <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">Smart Office Assistant</h2>
            <p className="text-xs text-[var(--text-muted)]">Ask KISSUU AI to explain Excel formulas, improve work emails, or break down senior instructions.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {[
              'Explain IF and COUNTIFS in Excel with simple office examples',
              'Polish a polite email saying I completed the data entry sheet and attached it',
              'List the top 10 Excel keyboard shortcuts for faster data entry',
            ].map((q) => (
              <button key={q} type="button" onClick={() => { setAiPrompt(q); askOfficeAI(q); }} className="kissuu-btn-secondary px-3 py-1.5 rounded-lg text-xs">
                {q}
              </button>
            ))}
          </div>
          <textarea
            rows={4}
            value={aiPrompt}
            onChange={(e) => setAiPrompt(e.target.value)}
            placeholder="Paste an Excel formula, office instruction, or draft email…"
            className="w-full px-3.5 py-2.5 rounded-xl text-sm kissuu-input"
          />
          <button type="button" disabled={aiLoading} onClick={() => askOfficeAI()} className="kissuu-btn-primary px-4 py-2.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-60">
            <Wand2 className="w-3.5 h-3.5" /> {aiLoading ? 'Working…' : 'Ask KISSUU AI'}
          </button>
          {aiErr && <p className="text-xs text-[#a2524c]">{aiErr}</p>}
          {aiResult && (
            <div className="p-5 rounded-xl bg-[var(--bg-subtle)] space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-[var(--text-muted)]">KISSUU AI Response</p>
                <button
                  type="button"
                  onClick={async () => {
                    await api.post('/api/office/notes', {
                      section: 'Computer Learning',
                      title: aiPrompt.slice(0, 60) || 'Saved AI office answer',
                      content: aiResult,
                    });
                    loadAll();
                    setTab('notes');
                  }}
                  className="text-xs text-[var(--accent)] hover:underline"
                >
                  Save to Learning Notes
                </button>
              </div>
              <RichText content={aiResult} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
