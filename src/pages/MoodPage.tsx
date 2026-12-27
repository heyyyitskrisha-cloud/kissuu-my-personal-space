import { useEffect, useState } from 'react';
import { Trash2, Wand2 } from 'lucide-react';
import { Bar, BarChart, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { RichText } from '../components/RichText';
import { api } from '../lib/api';
import { MOOD_OPTIONS, formatReadableDate, getMoodEmoji, todayISO } from '../lib/constants';
import type { MoodLog } from '../lib/types';

export function MoodPage() {
  const [moods, setMoods] = useState<MoodLog[]>([]);
  const [selected, setSelected] = useState<string>('Calm');
  const [reason, setReason] = useState('');
  const [thoughts, setThoughts] = useState('');
  const [moodDate, setMoodDate] = useState(todayISO());
  const [reflection, setReflection] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiErr, setAiErr] = useState('');

  const load = async () => {
    const res = await api.get<{ moods: MoodLog[] }>('/api/moods');
    setMoods(res.moods);
  };

  useEffect(() => {
    load();
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.post('/api/moods', { mood: selected, reason, thoughts, mood_date: moodDate });
    setReason('');
    setThoughts('');
    load();
  };

  const reflectWithAI = async () => {
    setAiLoading(true);
    setAiErr('');
    try {
      const res = await api.post<{ text: string }>('/api/ai/assist', {
        prompt: 'Look at my recent mood logs and diary notes and offer a warm, gentle emotional reflection plus 3 tiny self-care suggestions.',
        useMemory: true,
      });
      setReflection(res.text);
    } catch (err) {
      setAiErr(err instanceof Error ? err.message : 'Unable to reach KISSUU AI.');
    } finally {
      setAiLoading(false);
    }
  };

  const trendData = [...moods]
    .slice(0, 14)
    .reverse()
    .map((m) => ({
      date: m.mood_date.slice(5),
      score: m.score,
      mood: m.mood,
    }));

  const countMap = new Map<string, number>();
  moods.forEach((m) => countMap.set(m.mood, (countMap.get(m.mood) || 0) + 1));
  const distData = Array.from(countMap.entries()).map(([name, count]) => ({ name, count }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--text-primary)]">Mood Tracker & Emotions</h1>
          <p className="text-sm text-[var(--text-muted)]">Notice how you feel gently, without judgment.</p>
        </div>
        <button type="button" disabled={aiLoading} onClick={reflectWithAI} className="kissuu-btn-secondary px-4 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-60">
          <Wand2 className="w-3.5 h-3.5 text-[var(--accent)]" />
          {aiLoading ? 'Reflecting…' : 'AI Emotional Reflection'}
        </button>
      </div>

      {aiErr && <p className="text-xs text-[#a2524c]">{aiErr}</p>}
      {reflection && (
        <section className="kissuu-subtle rounded-2xl p-6 space-y-2">
          <p className="text-xs font-medium text-[var(--accent)]">KISSUU AI Gentle Reflection</p>
          <RichText content={reflection} />
        </section>
      )}

      <form onSubmit={submit} className="kissuu-card rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">How are you feeling today?</h2>
          <input type="date" value={moodDate} onChange={(e) => setMoodDate(e.target.value)} className="px-3 py-1.5 rounded-lg text-xs kissuu-input" />
        </div>
        <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-2">
          {MOOD_OPTIONS.map((m) => (
            <button
              key={m.name}
              type="button"
              onClick={() => setSelected(m.name)}
              className={`py-3 px-2 rounded-xl border text-center transition-colors ${
                selected === m.name
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                  : 'border-[var(--border-hairline)] hover:bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
              }`}
            >
              <span className="text-2xl block">{m.emoji}</span>
              <span className="text-xs mt-1 block">{m.name}</span>
            </button>
          ))}
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why do you feel this way?" className="px-3.5 py-2.5 rounded-xl text-sm kissuu-input" />
          <input value={thoughts} onChange={(e) => setThoughts(e.target.value)} placeholder="Any personal thought or comforting note?" className="px-3.5 py-2.5 rounded-xl text-sm kissuu-input" />
        </div>
        <div className="flex justify-end">
          <button type="submit" className="kissuu-btn-primary px-5 py-2.5 rounded-xl text-xs font-medium">Log Mood</button>
        </div>
      </form>

      <div className="grid lg:grid-cols-2 gap-6">
        <section className="kissuu-card rounded-2xl p-6 space-y-3">
          <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">Mood Rhythm</h2>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trendData} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} />
                <YAxis domain={[1, 5]} ticks={[1, 2, 3, 4, 5]} tick={{ fontSize: 11, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-hairline)', borderRadius: 12, fontSize: 12 }} />
                <Line type="monotone" dataKey="score" stroke="var(--accent)" strokeWidth={2.5} dot={{ fill: 'var(--accent)', r: 4 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="kissuu-card rounded-2xl p-6 space-y-3">
          <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">Emotion Frequency</h2>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={distData} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-hairline)', borderRadius: 12, fontSize: 12 }} />
                <Bar dataKey="count" fill="var(--accent)" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      <section className="kissuu-card rounded-2xl p-6 space-y-3">
        <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">Mood History</h2>
        {moods.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">Log your first mood above to begin seeing patterns.</p>
        ) : (
          <ul className="divide-y divide-[var(--border-hairline)]">
            {moods.map((m) => (
              <li key={m.id} className="py-3 flex items-start justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-[var(--text-primary)]">
                    {getMoodEmoji(m.mood)} {m.mood} · <span className="text-xs font-normal text-[var(--text-muted)]">{formatReadableDate(m.mood_date)}</span>
                  </p>
                  {m.reason && <p className="text-sm text-[var(--text-secondary)] mt-0.5">{m.reason}</p>}
                  {m.thoughts && <p className="text-xs text-[var(--text-muted)] mt-0.5">{m.thoughts}</p>}
                </div>
                <button type="button" onClick={async () => { await api.del(`/api/moods/${m.id}`); load(); }} className="p-1.5 text-[var(--text-muted)] hover:text-[#a2524c]">
                  <Trash2 className="w-4 h-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
