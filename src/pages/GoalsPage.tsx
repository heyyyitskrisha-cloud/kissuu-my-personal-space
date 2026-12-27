import { useEffect, useState } from 'react';
import { Check, Plus, Trash2, Wand2 } from 'lucide-react';
import { RichText } from '../components/RichText';
import { api } from '../lib/api';
import { GOAL_CATEGORIES, formatReadableDate } from '../lib/constants';
import type { GoalItem } from '../lib/types';

export function GoalsPage() {
  const [goals, setGoals] = useState<GoalItem[]>([]);
  const [filterCat, setFilterCat] = useState('All');
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ title: '', category: 'Personal Growth', description: '', target_date: '' });
  const [newMilestone, setNewMilestone] = useState<Record<number, string>>({});
  const [aiBusyId, setAiBusyId] = useState<number | null>(null);
  const [aiErr, setAiErr] = useState('');

  const load = async () => {
    const res = await api.get<{ goals: GoalItem[] }>('/api/goals');
    setGoals(res.goals);
  };

  useEffect(() => {
    load();
  }, []);

  const addGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    await api.post('/api/goals', { ...form, milestones: [] });
    setShowForm(false);
    setForm({ title: '', category: 'Personal Growth', description: '', target_date: '' });
    load();
  };

  const toggleMilestone = async (g: GoalItem, mId: string) => {
    const updated = g.milestones.map((m) => (m.id === mId ? { ...m, done: !m.done } : m));
    const doneCount = updated.filter((m) => m.done).length;
    const progress = updated.length > 0 ? Math.round((doneCount / updated.length) * 100) : g.progress;
    await api.put(`/api/goals/${g.id}`, { milestones: updated, progress, is_completed: progress >= 100 ? 1 : 0 });
    load();
  };

  const addMilestone = async (g: GoalItem) => {
    const text = (newMilestone[g.id] || '').trim();
    if (!text) return;
    const updated = [...g.milestones, { id: String(Date.now()), text, done: false }];
    await api.put(`/api/goals/${g.id}`, { milestones: updated });
    setNewMilestone((prev) => ({ ...prev, [g.id]: '' }));
    load();
  };

  const askAIForGoal = async (g: GoalItem) => {
    setAiBusyId(g.id);
    setAiErr('');
    try {
      const res = await api.post<{ text: string }>('/api/ai/assist', {
        prompt: `Give me 4 gentle, practical, small weekly steps to achieve my goal: "${g.title}" (${g.category}). Details: ${g.description || 'none'}. Target date: ${g.target_date || 'flexible'}.`,
      });
      await api.put(`/api/goals/${g.id}`, { ai_suggestions: res.text });
      load();
    } catch (err) {
      setAiErr(err instanceof Error ? err.message : 'AI request failed.');
    } finally {
      setAiBusyId(null);
    }
  };

  const visible = goals.filter((g) => filterCat === 'All' || g.category === filterCat);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--text-primary)]">Goals & Dreams</h1>
          <p className="text-sm text-[var(--text-muted)]">Break big dreams into quiet milestones you can actually celebrate.</p>
        </div>
        <button type="button" onClick={() => setShowForm((v) => !v)} className="kissuu-btn-primary px-4 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-1.5">
          <Plus className="w-4 h-4" /> Add Goal
        </button>
      </div>

      {showForm && (
        <form onSubmit={addGoal} className="kissuu-card rounded-2xl p-6 space-y-3">
          <div className="grid sm:grid-cols-3 gap-3">
            <input required placeholder="Your goal or dream…" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="sm:col-span-2 px-3.5 py-2.5 rounded-xl text-sm kissuu-input" />
            <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="px-3 py-2.5 rounded-xl text-xs kissuu-input">
              {GOAL_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div className="grid sm:grid-cols-3 gap-3">
            <input placeholder="Why does this matter to you?" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="sm:col-span-2 px-3.5 py-2.5 rounded-xl text-sm kissuu-input" />
            <input type="date" value={form.target_date} onChange={(e) => setForm({ ...form, target_date: e.target.value })} className="px-3 py-2.5 rounded-xl text-xs kissuu-input" />
          </div>
          <div className="flex justify-end">
            <button type="submit" className="kissuu-btn-primary px-5 py-2.5 rounded-xl text-xs font-medium">Save Goal</button>
          </div>
        </form>
      )}

      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {['All', ...GOAL_CATEGORIES].map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setFilterCat(c)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              filterCat === c ? 'bg-[var(--accent-soft)] text-[var(--accent)]' : 'kissuu-btn-secondary'
            }`}
          >
            {c}
          </button>
        ))}
      </div>

      {aiErr && <p className="text-xs text-[#a2524c]">{aiErr}</p>}

      <div className="grid lg:grid-cols-2 gap-5">
        {visible.length === 0 ? (
          <div className="lg:col-span-2 kissuu-card rounded-2xl p-10 text-center text-sm text-[var(--text-muted)]">
            No goals here yet. Add your first dream above!
          </div>
        ) : (
          visible.map((g) => (
            <article key={g.id} className="kissuu-card rounded-2xl p-6 space-y-4 flex flex-col">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs text-[var(--text-muted)]">
                    {g.category}{g.target_date ? ` · Target ${formatReadableDate(g.target_date)}` : ''}{g.is_completed ? ' · Completed' : ''}
                  </p>
                  <h3 className="font-display text-2xl font-semibold text-[var(--text-primary)]">{g.title}</h3>
                  {g.description && <p className="text-sm text-[var(--text-secondary)] mt-1">{g.description}</p>}
                </div>
                <button type="button" onClick={async () => { await api.del(`/api/goals/${g.id}`); load(); }} className="p-1.5 text-[var(--text-muted)] hover:text-[#a2524c]">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[var(--text-muted)]">Progress</span>
                  <span className="font-mono-data font-medium text-[var(--text-primary)]">{g.progress}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={g.progress}
                  onChange={async (e) => {
                    const val = Number(e.target.value);
                    await api.put(`/api/goals/${g.id}`, { progress: val, is_completed: val >= 100 ? 1 : 0 });
                    load();
                  }}
                  className="w-full accent-[var(--accent)]"
                />
              </div>

              <div className="space-y-2">
                <p className="text-xs font-medium text-[var(--text-muted)]">Milestones</p>
                {g.milestones.map((m) => (
                  <button key={m.id} type="button" onClick={() => toggleMilestone(g, m.id)} className="w-full flex items-center gap-2.5 text-left py-1 text-sm">
                    <span className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${m.done ? 'bg-[var(--accent)] border-[var(--accent)] text-[var(--accent-ink)]' : 'border-[var(--border-strong)]'}`}>
                      {m.done ? <Check className="w-3 h-3" /> : null}
                    </span>
                    <span className={m.done ? 'line-through text-[var(--text-muted)]' : 'text-[var(--text-primary)]'}>{m.text}</span>
                  </button>
                ))}
                <div className="flex gap-2 pt-1">
                  <input
                    value={newMilestone[g.id] || ''}
                    onChange={(e) => setNewMilestone((p) => ({ ...p, [g.id]: e.target.value }))}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addMilestone(g); } }}
                    placeholder="Add milestone step…"
                    className="flex-1 px-3 py-1.5 rounded-lg text-xs kissuu-input"
                  />
                  <button type="button" onClick={() => addMilestone(g)} className="kissuu-btn-secondary px-3 py-1.5 rounded-lg text-xs">Add</button>
                </div>
              </div>

              {g.ai_suggestions && (
                <div className="p-4 rounded-xl bg-[var(--bg-subtle)] space-y-1">
                  <p className="text-[11px] font-medium text-[var(--accent)]">KISSUU AI Action Steps</p>
                  <RichText content={g.ai_suggestions} className="text-[13px]" />
                </div>
              )}

              <div className="pt-1 mt-auto">
                <button
                  type="button"
                  disabled={aiBusyId === g.id}
                  onClick={() => askAIForGoal(g)}
                  className="kissuu-btn-secondary px-3.5 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-60"
                >
                  <Wand2 className="w-3.5 h-3.5 text-[var(--accent)]" />
                  {aiBusyId === g.id ? 'Thinking…' : 'Get AI Suggestions'}
                </button>
              </div>
            </article>
          ))
        )}
      </div>
    </div>
  );
}
