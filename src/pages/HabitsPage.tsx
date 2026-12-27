import { useEffect, useState } from 'react';
import { Check, Plus, Trash2 } from 'lucide-react';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../lib/api';
import { todayISO } from '../lib/constants';
import type { HabitItem } from '../lib/types';

function getLastNDays(count: number): Array<{ iso: string; label: string; short: string }> {
  const out: Array<{ iso: string; label: string; short: string }> = [];
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400000);
    out.push({
      iso: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
      label: d.toLocaleDateString('en-US', { weekday: 'short' }),
      short: String(d.getDate()),
    });
  }
  return out;
}

export function HabitsPage() {
  const [habits, setHabits] = useState<HabitItem[]>([]);
  const [range, setRange] = useState<'week' | 'month'>('week');
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Wellness');
  const days = getLastNDays(range === 'week' ? 7 : 30);
  const today = todayISO();

  const load = async () => {
    const res = await api.get<{ habits: HabitItem[] }>('/api/habits');
    setHabits(res.habits);
  };

  useEffect(() => {
    load();
  }, []);

  const addHabit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    await api.post('/api/habits', { name: name.trim(), category, target_per_week: 7 });
    setName('');
    load();
  };

  const toggle = async (habitId: number, date: string) => {
    await api.post(`/api/habits/${habitId}/toggle`, { date });
    load();
  };

  const totalChecksPossible = habits.length * days.length;
  const totalChecksDone = habits.reduce(
    (sum, h) => sum + days.filter((d) => h.logs[d.iso]).length,
    0
  );
  const completionPct = totalChecksPossible > 0 ? Math.round((totalChecksDone / totalChecksPossible) * 100) : 0;

  const monthlyChartData = getLastNDays(30).map((d) => ({
    day: d.short,
    completed: habits.filter((h) => h.logs[d.iso]).length,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--text-primary)]">Habit Tracker</h1>
          <p className="text-sm text-[var(--text-muted)]">Weekly & monthly rituals that shape your calm, healthy rhythm.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex p-1 rounded-xl bg-[var(--bg-subtle)]">
            <button
              type="button"
              onClick={() => setRange('week')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium ${range === 'week' ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm' : 'text-[var(--text-secondary)]'}`}
            >
              7-Day View
            </button>
            <button
              type="button"
              onClick={() => setRange('month')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium ${range === 'month' ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm' : 'text-[var(--text-secondary)]'}`}
            >
              30-Day View
            </button>
          </div>
          <div className="kissuu-card px-4 py-2 rounded-xl flex items-center gap-3">
            <div className="text-right">
              <p className="text-[11px] text-[var(--text-muted)]">{range === 'week' ? '7-Day' : '30-Day'} Completion</p>
              <p className="text-sm font-semibold tabular-nums text-[var(--text-primary)]">{completionPct}%</p>
            </div>
            <div className="w-20 h-2 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
              <div className="h-full bg-[var(--accent)]" style={{ width: `${completionPct}%` }} />
            </div>
          </div>
        </div>
      </div>

      <form onSubmit={addHabit} className="kissuu-card rounded-2xl p-5 flex flex-wrap gap-2.5">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Add a gentle habit (e.g. Drink enough water, Read 15 min)…"
          className="flex-1 min-w-[220px] px-3.5 py-2.5 rounded-xl text-sm kissuu-input"
        />
        <select value={category} onChange={(e) => setCategory(e.target.value)} className="px-3 py-2.5 rounded-xl text-xs kissuu-input">
          {['Wellness', 'Morning', 'Health', 'Learning', 'Mindfulness', 'Personal Growth'].map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <button type="submit" className="kissuu-btn-primary px-4 py-2.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5">
          <Plus className="w-4 h-4" /> Add Habit
        </button>
      </form>

      <section className="kissuu-card rounded-2xl overflow-x-auto">
        <table className={`w-full text-left border-collapse ${range === 'month' ? 'min-w-[1060px]' : 'min-w-[680px]'}`}>
          <thead>
            <tr className="border-b border-[var(--border-hairline)] text-xs text-[var(--text-muted)]">
              <th className="py-3.5 px-5 font-medium sticky left-0 bg-[var(--bg-surface)] z-10 min-w-[190px]">Habit</th>
              {days.map((d) => (
                <th key={d.iso} className={`py-3 px-1 text-center font-medium ${d.iso === today ? 'text-[var(--accent)]' : ''}`}>
                  {range === 'week' && <span className="block">{d.label}</span>}
                  <span className="font-mono-data text-[11px]">{d.short}</span>
                </th>
              ))}
              <th className="py-3.5 px-3 text-right font-medium">Rate</th>
              <th className="py-3.5 px-3 text-right font-medium">Streak</th>
              <th className="py-3.5 px-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-hairline)]">
            {habits.length === 0 ? (
              <tr>
                <td colSpan={days.length + 4} className="py-10 text-center text-sm text-[var(--text-muted)]">
                  No habits yet. Add one above to start tracking your week.
                </td>
              </tr>
            ) : (
              habits.map((h) => {
                const doneCount = days.filter((d) => h.logs[d.iso]).length;
                const rowPct = Math.round((doneCount / days.length) * 100);
                return (
                  <tr key={h.id} className="hover:bg-[var(--bg-subtle)]/35 transition-colors">
                    <td className="py-3.5 px-5 sticky left-0 bg-[var(--bg-surface)] z-10">
                      <p className="text-sm font-medium text-[var(--text-primary)]">{h.name}</p>
                      <p className="text-[11px] text-[var(--text-muted)]">{h.category}</p>
                    </td>
                    {days.map((d) => {
                      const done = Boolean(h.logs[d.iso]);
                      return (
                        <td key={d.iso} className="py-2.5 px-1 text-center">
                          <button
                            type="button"
                            onClick={() => toggle(h.id, d.iso)}
                            aria-label={`${h.name} on ${d.iso}`}
                            className={`${range === 'month' ? 'w-6 h-6 rounded-md' : 'w-8 h-8 rounded-lg'} inline-flex items-center justify-center transition-colors ${
                              done
                                ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                                : 'border border-[var(--border-hairline)] hover:border-[var(--accent)] bg-[var(--bg-surface)]'
                            }`}
                          >
                            {done ? <Check className={range === 'month' ? 'w-3 h-3' : 'w-4 h-4'} /> : null}
                          </button>
                        </td>
                      );
                    })}
                    <td className="py-3.5 px-3 text-right font-mono-data text-xs text-[var(--text-secondary)]">
                      {rowPct}%
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono-data text-sm text-[var(--text-primary)]">
                      {h.streak}d
                    </td>
                    <td className="py-3.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={async () => {
                          await api.del(`/api/habits/${h.id}`);
                          load();
                        }}
                        className="p-1.5 text-[var(--text-muted)] hover:text-[#a2524c]"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </section>

      <section className="kissuu-card rounded-2xl p-6 space-y-3">
        <div>
          <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">Monthly Habit Consistency</h2>
          <p className="text-xs text-[var(--text-muted)]">Habits completed per day across the last 30 days</p>
        </div>
        <div className="h-48">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={monthlyChartData} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
              <XAxis dataKey="day" tick={{ fontSize: 10, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} interval={2} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={{ backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-hairline)', borderRadius: 12, fontSize: 12 }} />
              <Bar dataKey="completed" name="Habits done" fill="var(--accent)" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
}
