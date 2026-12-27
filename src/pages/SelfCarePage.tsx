import { useEffect, useState } from 'react';
import { Flower2, Heart, RefreshCw, Sparkles, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import { formatReadableDate, todayISO } from '../lib/constants';
import type { SelfCareLog, UILang } from '../lib/types';

const AFFIRMATIONS = [
  { en: 'I am growing gently at my own pace, and that is enough.', gu: 'હું મારી પોતાની ગતિએ સુંદર રીતે આગળ વધી રહી છું, અને એ પૂરતું છે.' },
  { en: 'I deserve calm mornings, kind thoughts, and proud evenings.', gu: 'હું શાંત સવાર, સકારાત્મક વિચારો અને ખુશ સાંજની હકદાર છું.' },
  { en: 'Every small skill I practice today builds my confident tomorrow.', gu: 'આજે હું જે નાનું શીખું છું તે મારું આત્મવિશ્વાસી આવતીકાલ બનાવે છે.' },
  { en: 'I let go of what I cannot control and protect my peace.', gu: 'જે મારા હાથમાં નથી તેને હું છોડી દઉં છું અને મારી શાંતિ સાચવું છું.' },
  { en: 'My feelings are valid, temporary, and worth listening to kindly.', gu: 'મારી લાગણીઓ સાચી છે અને હું પોતાની સાથે પ્રેમથી વર્તવાની હકદાર છું.' },
  { en: 'Rest is productive too. Pausing helps me bloom again.', gu: 'આરામ પણ એટલો જ જરૂરી છે. થોડો વિરામ મને ફરી ખીલવામાં મદદ કરે છે.' },
];

const QUICK_ACTIVITIES = [
  'Drink warm water or chai',
  '10-minute gentle walk',
  'Stretch neck & shoulders',
  'Screen-free break',
  'Listen to soft music',
  'Tidy one small corner',
];

export function SelfCarePage({ uiLang = 'en' }: { uiLang?: UILang }) {
  const isGu = uiLang === 'gu';
  const [affIdx, setAffIdx] = useState(Math.floor(Date.now() / 86400000) % AFFIRMATIONS.length);
  const [gratitude, setGratitude] = useState('');
  const [activity, setActivity] = useState(QUICK_ACTIVITIES[0]);
  const [logs, setLogs] = useState<SelfCareLog[]>([]);
  const [breathPhase, setBreathPhase] = useState<'idle' | 'Inhale' | 'Hold' | 'Exhale'>('idle');
  const [saving, setSaving] = useState(false);

  const load = async () => {
    const res = await api.get<{ logs: SelfCareLog[] }>('/api/self-care');
    setLogs(res.logs);
  };

  useEffect(() => {
    load().catch(() => {});
  }, []);

  useEffect(() => {
    if (breathPhase === 'idle') return;
    const timer = setTimeout(() => {
      setBreathPhase((p) => (p === 'Inhale' ? 'Hold' : p === 'Hold' ? 'Exhale' : 'Inhale'));
    }, 4000);
    return () => clearTimeout(timer);
  }, [breathPhase]);

  const activeAff = AFFIRMATIONS[affIdx];

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gratitude.trim()) return;
    setSaving(true);
    try {
      await api.post('/api/self-care', {
        log_date: todayISO(),
        affirmation: isGu ? activeAff.gu : activeAff.en,
        gratitude: gratitude.trim(),
        activity,
      });
      setGratitude('');
      await load();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--text-primary)]">
          {isGu ? 'સેલ્ફ-કેર કોર્નર' : 'Self-Care Corner'}
        </h1>
        <p className="text-sm text-[var(--text-muted)]">
          {isGu ? 'રોજની સકારાત્મક વાત, શ્વાસની શાંતિ અને આભાર નોંધ.' : 'Daily affirmations, a quiet breathing pause, and tiny acts of kindness for yourself.'}
        </p>
      </div>

      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 kissuu-card rounded-2xl p-6 sm:p-8 flex flex-col justify-between gap-6 bg-[var(--accent-soft)]/35">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--accent)]">
              <Sparkles className="w-4 h-4" /> {isGu ? 'આજનો સકારાત્મક વિચાર' : 'Daily Affirmation'}
            </span>
            <button
              type="button"
              onClick={() => setAffIdx((i) => (i + 1) % AFFIRMATIONS.length)}
              className="kissuu-btn-secondary px-3 py-1.5 rounded-xl text-xs inline-flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" /> {isGu ? 'બીજું બતાવો' : 'Next'}
            </button>
          </div>
          <blockquote className="font-display italic text-2xl sm:text-3xl leading-snug text-[var(--text-primary)]">
            “{isGu ? activeAff.gu : activeAff.en}”
          </blockquote>
          <p className="text-xs text-[var(--text-muted)]">{isGu ? activeAff.en : activeAff.gu}</p>
        </div>

        <div className="lg:col-span-5 kissuu-card rounded-2xl p-6 flex flex-col items-center justify-center text-center gap-4">
          <p className="text-xs font-medium text-[var(--text-secondary)]">
            {isGu ? '4-4-4 શાંત શ્વાસ' : '4-4-4 Calm Breathing'}
          </p>
          <div
            className={`w-28 h-28 rounded-full border-2 border-[var(--accent)] bg-[var(--accent-soft)] flex items-center justify-center transition-transform duration-[4000ms] ease-in-out ${
              breathPhase === 'Inhale' || breathPhase === 'Hold' ? 'scale-115' : 'scale-90'
            }`}
          >
            <span className="text-sm font-medium text-[var(--accent)]">
              {breathPhase === 'idle' ? (isGu ? 'શાંત' : 'Pause') : breathPhase}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setBreathPhase((p) => (p === 'idle' ? 'Inhale' : 'idle'))}
            className="kissuu-btn-secondary px-4 py-2 rounded-xl text-xs font-medium"
          >
            {breathPhase === 'idle' ? (isGu ? 'શરૂ કરો' : 'Start Breathing') : isGu ? 'બંધ કરો' : 'Stop'}
          </button>
        </div>
      </div>

      <form onSubmit={handleSave} className="kissuu-card rounded-2xl p-6 space-y-4">
        <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)] inline-flex items-center gap-2">
          <Flower2 className="w-5 h-5 text-[var(--accent)]" />
          {isGu ? 'આજની સેલ્ફ-કેર નોંધ' : 'Today’s Self-Care Check-in'}
        </h2>
        <div className="flex flex-wrap gap-2">
          {QUICK_ACTIVITIES.map((act) => (
            <button
              key={act}
              type="button"
              onClick={() => setActivity(act)}
              className={`px-3 py-1.5 rounded-xl text-xs border transition-colors ${
                activity === act ? 'bg-[var(--accent)] text-[var(--accent-ink)] border-[var(--accent)]' : 'kissuu-btn-secondary'
              }`}
            >
              {act}
            </button>
          ))}
        </div>
        <textarea
          required
          rows={3}
          value={gratitude}
          onChange={(e) => setGratitude(e.target.value)}
          placeholder={isGu ? 'આજે કઈ એક નાની વાત માટે તમે આભારી છો?' : 'One small thing I’m grateful for today…'}
          className="w-full px-3.5 py-2.5 rounded-xl text-sm kissuu-input"
        />
        <div className="flex justify-end">
          <button type="submit" disabled={saving} className="kissuu-btn-primary px-5 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-1.5">
            <Heart className="w-3.5 h-3.5" /> {saving ? 'Saving…' : isGu ? 'નોંધ સાચવો' : 'Save Check-in'}
          </button>
        </div>
      </form>

      <div className="space-y-3">
        <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
          {isGu ? 'પાછલી સેલ્ફ-કેર નોંધો' : 'Recent Check-ins'}
        </h2>
        {logs.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)]">No check-ins yet — start with one kind sentence today.</p>
        ) : (
          <div className="grid sm:grid-cols-2 gap-3">
            {logs.map((l) => (
              <div key={l.id} className="kissuu-card rounded-2xl p-4 space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                  <span>{formatReadableDate(l.log_date)} · {l.activity || 'Self-care'}</span>
                  <button
                    type="button"
                    aria-label="Delete check-in"
                    onClick={async () => {
                      await api.del(`/api/self-care/${l.id}`);
                      await load();
                    }}
                    className="hover:text-[#a2524c]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-sm text-[var(--text-primary)]">{l.gratitude}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
