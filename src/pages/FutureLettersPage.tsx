import { useEffect, useState } from 'react';
import { Calendar, Lock, Mail, MailOpen, Plus, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import { formatReadableDate, todayISO } from '../lib/constants';
import type { FutureLetter, UILang } from '../lib/types';

function addDaysISO(days: number): string {
  const d = new Date(Date.now() + days * 86400000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function FutureLettersPage({ uiLang = 'en' }: { uiLang?: UILang }) {
  const [letters, setLetters] = useState<FutureLetter[]>([]);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [unlockDate, setUnlockDate] = useState(addDaysISO(30));
  const [mood, setMood] = useState('Hopeful');
  const [showForm, setShowForm] = useState(false);
  const [activeLetter, setActiveLetter] = useState<FutureLetter | null>(null);
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);
  const isGu = uiLang === 'gu';

  const load = async () => {
    const res = await api.get<{ letters: FutureLetter[] }>('/api/future-letters');
    setLetters(res.letters);
  };

  useEffect(() => {
    load().catch(() => {});
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setSaving(true);
    try {
      await api.post('/api/future-letters', { title, content, unlock_date: unlockDate, mood });
      setTitle('');
      setContent('');
      setUnlockDate(addDaysISO(30));
      setShowForm(false);
      await load();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Could not seal letter.');
    } finally {
      setSaving(false);
    }
  };

  const handleOpen = async (letter: FutureLetter) => {
    if (letter.is_locked) return;
    setErr('');
    try {
      const res = await api.post<{ letter: FutureLetter }>(`/api/future-letters/${letter.id}/open`);
      setActiveLetter(res.letter);
      await load();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Unable to open letter.');
    }
  };

  const handleDelete = async (id: number) => {
    await api.del(`/api/future-letters/${id}`);
    if (activeLetter?.id === id) setActiveLetter(null);
    await load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--text-primary)]">
            {isGu ? 'ભવિષ્યના મારા માટે પત્રો' : 'Letters to Future Me'}
          </h1>
          <p className="text-sm text-[var(--text-muted)]">
            {isGu
              ? 'તમારા આવતીકાલના સ્વ માટે પત્ર લખો — નક્કી કરેલી તારીખ સુધી સીલ રહેશે.'
              : 'Write a gentle note to your future self — sealed safely until the unlock date.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="kissuu-btn-primary px-4 py-2.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 self-start"
        >
          <Plus className="w-4 h-4" /> {isGu ? 'નવો પત્ર લખો' : 'Write a Future Letter'}
        </button>
      </div>

      {err && <div className="text-xs px-4 py-2.5 rounded-xl bg-[#fcebed] dark:bg-[#3a2024] text-[#8c3242] dark:text-[#f2aab6]">{err}</div>}

      {showForm && (
        <form onSubmit={handleCreate} className="kissuu-card rounded-2xl p-6 space-y-4">
          <div className="grid sm:grid-cols-3 gap-3">
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={isGu ? 'પત્રનું શીર્ષક…' : 'Letter title (e.g. One year from today)'}
              className="sm:col-span-2 px-3.5 py-2.5 rounded-xl text-sm kissuu-input"
            />
            <select value={mood} onChange={(e) => setMood(e.target.value)} className="px-3 py-2.5 rounded-xl text-sm kissuu-input">
              <option value="Hopeful">Hopeful</option>
              <option value="Grateful">Grateful</option>
              <option value="Dreamy">Dreamy</option>
              <option value="Proud">Proud</option>
              <option value="Calm">Calm</option>
            </select>
          </div>
          <textarea
            required
            rows={6}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder={isGu ? 'પ્રિય ભવિષ્યની હું…' : 'Dear future me,\n\nI hope you remember how hard you tried today…'}
            className="w-full px-3.5 py-3 rounded-xl text-sm kissuu-input leading-relaxed"
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-[var(--text-secondary)]">
              <Calendar className="w-4 h-4 text-[var(--accent)]" />
              <span>{isGu ? 'ક્યારે ખોલવું:' : 'Unlock on:'}</span>
              <input
                type="date"
                min={todayISO()}
                value={unlockDate}
                onChange={(e) => setUnlockDate(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg kissuu-input text-xs"
              />
            </label>
            <div className="flex gap-2">
              <button type="button" onClick={() => setShowForm(false)} className="kissuu-btn-secondary px-4 py-2 rounded-xl text-xs">
                {isGu ? 'રદ કરો' : 'Cancel'}
              </button>
              <button type="submit" disabled={saving} className="kissuu-btn-primary px-5 py-2 rounded-xl text-xs font-medium">
                {saving ? 'Sealing…' : isGu ? 'પત્ર સીલ કરો' : 'Seal Letter'}
              </button>
            </div>
          </div>
        </form>
      )}

      {activeLetter && (
        <div className="kissuu-card rounded-2xl p-6 sm:p-8 space-y-4 border-2 border-[var(--accent)]/30">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-[11px] font-medium text-[var(--accent)]">
                Opened · Written {formatReadableDate(activeLetter.created_at.slice(0, 10))} · {activeLetter.mood}
              </p>
              <h2 className="font-display text-3xl font-semibold text-[var(--text-primary)] mt-1">{activeLetter.title}</h2>
            </div>
            <button type="button" onClick={() => setActiveLetter(null)} className="kissuu-btn-secondary px-3 py-1.5 rounded-xl text-xs">
              Close
            </button>
          </div>
          <p className="whitespace-pre-wrap text-sm leading-relaxed text-[var(--text-secondary)]">{activeLetter.content}</p>
        </div>
      )}

      {letters.length === 0 ? (
        <div className="kissuu-card rounded-2xl p-10 text-center space-y-2">
          <Mail className="w-8 h-8 mx-auto text-[var(--text-muted)]" />
          <p className="text-sm font-medium text-[var(--text-primary)]">
            {isGu ? 'હજી કોઈ પત્ર નથી' : 'No time-capsule letters yet'}
          </p>
          <p className="text-xs text-[var(--text-muted)]">
            {isGu ? 'એક મહિના કે એક વર્ષ પછીની પોતાને પ્રેમાળ સંદેશ લખો.' : 'Write a message to open on your next birthday or after a goal milestone.'}
          </p>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {letters.map((l) => (
            <div key={l.id} className="kissuu-card rounded-2xl p-5 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${l.is_locked ? 'text-[var(--text-muted)]' : 'text-[var(--accent)]'}`}>
                    {l.is_locked ? <Lock className="w-3.5 h-3.5" /> : <MailOpen className="w-3.5 h-3.5" />}
                    {l.is_locked ? `Sealed until ${formatReadableDate(l.unlock_date)}` : l.is_opened ? 'Opened' : 'Ready to open!'}
                  </span>
                  <button type="button" onClick={() => handleDelete(l.id)} aria-label="Delete letter" className="text-[var(--text-muted)] hover:text-[#a2524c]">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <h3 className="font-display text-2xl font-semibold text-[var(--text-primary)]">{l.title}</h3>
                <p className="text-xs text-[var(--text-muted)]">Mood: {l.mood}</p>
              </div>
              <button
                type="button"
                disabled={l.is_locked}
                onClick={() => handleOpen(l)}
                className={`w-full py-2 rounded-xl text-xs font-medium ${
                  l.is_locked ? 'bg-[var(--bg-subtle)] text-[var(--text-muted)] cursor-not-allowed' : 'kissuu-btn-primary'
                }`}
              >
                {l.is_locked ? (isGu ? 'હજી સીલ છે' : 'Locked until date') : isGu ? 'પત્ર ખોલો' : 'Open Letter'}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
