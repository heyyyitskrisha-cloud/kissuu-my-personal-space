import { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  Calendar,
  Check,
  FileText,
  MessageCircle,
  Plus,
} from 'lucide-react';
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../lib/api';
import { formatReadableDate, getGreeting, getMoodEmoji } from '../lib/constants';
import type { DashboardData, NavPage, UserProfile } from '../lib/types';

const HERO_IMG = '/src/assets/images/hero_journal_desk_1798374737270.jpg';

export function DashboardPage({
  user,
  onNavigate,
}: {
  user: UserProfile;
  onNavigate: (page: NavPage, action?: string) => void;
}) {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState(() => new Date());

  const load = async () => {
    try {
      const res = await api.get<DashboardData>('/api/dashboard');
      setData(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const toggleTask = async (id: number) => {
    await api.put(`/api/tasks/${id}`, { is_completed: 1 });
    load();
  };

  if (loading || !data) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-52 rounded-2xl bg-[var(--bg-subtle)]" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-24 rounded-2xl bg-[var(--bg-subtle)]" />
          ))}
        </div>
        <div className="h-72 rounded-2xl bg-[var(--bg-subtle)]" />
      </div>
    );
  }

  const greeting = getGreeting(now.getHours());
  const dateLabel = now.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
  const timeLabel = now.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  return (
    <div className="space-y-8">
      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-2xl border border-[var(--border-hairline)] min-h-[220px] flex items-end">
        <img
          src={HERO_IMG}
          alt="Open linen journal and morning coffee on warm beige desk"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#241a14]/82 via-[#241a14]/56 to-[#241a14]/25" />
        <div className="relative z-10 w-full p-6 sm:p-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6 text-[#fdf9f4]">
          <div className="space-y-2 max-w-2xl">
            <p className="text-xs font-mono-data tracking-wide text-[#f2e5d9]/90">
              {dateLabel} · {timeLabel}
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-semibold leading-tight" style={{ textWrap: 'balance' }}>
              {greeting}, {user.name}! Welcome to your little world ♡
            </h1>
            <p className="text-sm text-[#f4ebe2]/90">
              Every day is a new page. Let’s make today’s story beautiful.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('diary', 'new')}
              className="bg-[#fdf9f4] text-[#2c211a] hover:bg-[#f2e9df] px-4 py-2.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <Plus className="w-4 h-4" />
              New Diary Entry
            </button>
            <button
              type="button"
              onClick={() => onNavigate('notes', 'new')}
              className="bg-white/15 hover:bg-white/25 backdrop-blur-xs text-[#fdf9f4] border border-white/25 px-4 py-2.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <FileText className="w-3.5 h-3.5" />
              Quick Note
            </button>
            <button
              type="button"
              onClick={() => onNavigate('ai')}
              className="bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] px-4 py-2.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              KISSUU AI
            </button>
          </div>
        </div>
      </section>

      {/* 4-column Key Metrics Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('mood')}
          className="text-left kissuu-card rounded-2xl p-5 hover:border-[var(--border-strong)] transition-colors space-y-1.5"
        >
          <p className="text-xs text-[var(--text-muted)]">Today’s Mood</p>
          <p className="font-display text-2xl font-semibold text-[var(--text-primary)]">
            {data.todayMood ? `${getMoodEmoji(data.todayMood.mood)} ${data.todayMood.mood}` : 'Check in'}
          </p>
          <p className="text-xs text-[var(--text-secondary)] truncate">
            {data.todayMood?.reason || 'Tap to log how you feel'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('diary')}
          className="text-left kissuu-card rounded-2xl p-5 hover:border-[var(--border-strong)] transition-colors space-y-1.5"
        >
          <p className="text-xs text-[var(--text-muted)]">Writing Streak</p>
          <p className="font-display text-2xl font-semibold text-[var(--text-primary)] tabular-nums">
            {data.writingStreak} {data.writingStreak === 1 ? 'day' : 'days'}
          </p>
          <p className="text-xs text-[var(--text-secondary)] tabular-nums">
            {data.totalEntries} total entries saved
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('planner')}
          className="text-left kissuu-card rounded-2xl p-5 hover:border-[var(--border-strong)] transition-colors space-y-1.5"
        >
          <p className="text-xs text-[var(--text-muted)]">Today’s Tasks</p>
          <p className="font-display text-2xl font-semibold text-[var(--text-primary)] tabular-nums">
            {data.tasksTodayCompleted} / {data.tasksTodayTotal}
          </p>
          <p className="text-xs text-[var(--text-secondary)] tabular-nums">
            {data.tasksPending} pending overall
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('reports')}
          className="text-left kissuu-card rounded-2xl p-5 hover:border-[var(--border-strong)] transition-colors space-y-1.5"
        >
          <p className="text-xs text-[var(--text-muted)]">Daily Rhythm</p>
          <p className="font-display text-2xl font-semibold text-[var(--text-primary)] tabular-nums">
            {data.productivityScore}%
          </p>
          <p className="text-xs text-[var(--text-secondary)]">
            Tasks, habits & journaling
          </p>
        </button>
      </section>

      {/* Main 2-column grid */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Left: Activity chart + Daily quote + Today's diary */}
        <div className="lg:col-span-7 space-y-6">
          <section className="kissuu-card rounded-2xl p-6 space-y-4">
            <div className="flex items-baseline justify-between gap-4">
              <div>
                <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
                  Recent Activity Overview
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Completed tasks and diary pages across the last 14 days
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('reports')}
                className="text-xs font-medium text-[var(--accent)] hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                Full reports <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.monthlyActivity} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                  <defs>
                    <linearGradient id="kissuuAccent" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.3} />
                      <stop offset="100%" stopColor="var(--accent)" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <XAxis dataKey="day" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} interval={2} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--bg-surface)',
                      border: '1px solid var(--border-hairline)',
                      borderRadius: 12,
                      fontSize: 12,
                      color: 'var(--text-primary)',
                    }}
                  />
                  <Area type="monotone" dataKey="tasks" name="Tasks done" stroke="var(--accent)" strokeWidth={2} fill="url(#kissuuAccent)" />
                  <Area type="monotone" dataKey="diary" name="Diary entries" stroke="#6b4f3d" strokeWidth={1.75} fill="transparent" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="kissuu-card rounded-2xl p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">Today’s Diary Entry</h2>
              <button
                type="button"
                onClick={() => onNavigate('diary', 'new')}
                className="text-xs font-medium text-[var(--accent)] hover:underline whitespace-nowrap"
              >
                {data.todayDiary ? 'Open diary' : 'Write today’s page'}
              </button>
            </div>
            {data.todayDiary ? (
              <div className="space-y-2 pt-1">
                <p className="text-xs text-[var(--text-muted)]">
                  {formatReadableDate(data.todayDiary.entry_date)} · {data.todayDiary.category} · {getMoodEmoji(data.todayDiary.mood)} {data.todayDiary.mood}
                </p>
                <h3 className="font-display text-xl font-semibold text-[var(--text-primary)]">
                  {data.todayDiary.title}
                </h3>
                <p className="text-sm text-[var(--text-secondary)] line-clamp-3 leading-relaxed">
                  {data.todayDiary.is_locked ? 'This entry is private and locked with your PIN.' : data.todayDiary.content.replace(/[*_>#-]/g, '')}
                </p>
              </div>
            ) : (
              <div className="py-6 text-center space-y-3">
                <BookOpen className="w-6 h-6 mx-auto text-[var(--text-muted)]" />
                <p className="text-sm text-[var(--text-secondary)]">
                  You haven’t written today’s page yet. Even two honest lines count.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('diary', 'new')}
                  className="kissuu-btn-primary px-4 py-2 rounded-xl text-xs font-medium"
                >
                  Start Today’s Story
                </button>
              </div>
            )}
          </section>

          <section className="kissuu-subtle rounded-2xl p-6 space-y-2">
            <p className="text-xs text-[var(--text-muted)]">Daily Motivational Quote</p>
            <blockquote className="font-display italic text-2xl text-[var(--text-primary)] leading-snug">
              “{data.quote.text}”
            </blockquote>
            <p className="text-xs text-[var(--text-muted)]">— {data.quote.author}</p>
          </section>
        </div>

        {/* Right: Pending tasks + Upcoming events + Recent memories */}
        <div className="lg:col-span-5 space-y-6">
          <section className="kissuu-card rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">Pending Tasks</h2>
              <button
                type="button"
                onClick={() => onNavigate('planner')}
                className="text-xs font-medium text-[var(--accent)] hover:underline whitespace-nowrap"
              >
                Open planner
              </button>
            </div>
            {data.pendingTasksList.length === 0 ? (
              <p className="text-sm text-[var(--text-muted)] py-4">All caught up! Take a calm breath.</p>
            ) : (
              <ul className="divide-y divide-[var(--border-hairline)]">
                {data.pendingTasksList.map((task) => (
                  <li key={task.id} className="py-3 flex items-start gap-3">
                    <button
                      type="button"
                      onClick={() => toggleTask(task.id)}
                      aria-label={`Mark ${task.title} complete`}
                      className="mt-0.5 w-5 h-5 rounded-md border border-[var(--border-strong)] hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] flex items-center justify-center shrink-0 transition-colors"
                    >
                      <Check className="w-3 h-3 text-transparent hover:text-[var(--accent)]" />
                    </button>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-[var(--text-primary)] truncate">{task.title}</p>
                      <p className="text-xs text-[var(--text-muted)]">
                        {formatReadableDate(task.task_date)}
                        {task.due_time ? ` · ${task.due_time}` : ''} · {task.priority}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="kissuu-card rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">Upcoming Reminders</h2>
              <button
                type="button"
                onClick={() => onNavigate('calendar')}
                className="text-xs font-medium text-[var(--accent)] hover:underline whitespace-nowrap"
              >
                Calendar
              </button>
            </div>
            {data.upcomingEvents.length === 0 ? (
              <p className="text-sm text-[var(--text-muted)] py-3">No upcoming events scheduled yet.</p>
            ) : (
              <ul className="divide-y divide-[var(--border-hairline)]">
                {data.upcomingEvents.map((ev) => (
                  <li key={ev.id} className="py-2.5 flex items-start gap-3">
                    <Calendar className="w-4 h-4 mt-0.5 text-[var(--text-muted)] shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[var(--text-primary)] truncate">{ev.title}</p>
                      <p className="text-xs text-[var(--text-muted)]">
                        {formatReadableDate(ev.event_date)}
                        {ev.event_time ? ` · ${ev.event_time}` : ''} · {ev.event_type}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="kissuu-card rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">Recent Memories</h2>
              <button
                type="button"
                onClick={() => onNavigate('memories')}
                className="text-xs font-medium text-[var(--accent)] hover:underline whitespace-nowrap"
              >
                View gallery
              </button>
            </div>
            {data.recentMemories.length === 0 ? (
              <p className="text-sm text-[var(--text-muted)] py-3">Upload your first favourite photo memory.</p>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                {data.recentMemories.slice(0, 4).map((mem) => (
                  <button
                    key={mem.id}
                    type="button"
                    onClick={() => onNavigate('memories')}
                    className="group text-left space-y-1.5"
                  >
                    <div className="aspect-[4/3] rounded-xl overflow-hidden bg-[var(--bg-subtle)]">
                      {mem.image_url ? (
                        <img
                          src={mem.image_url}
                          alt={mem.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-xs text-[var(--text-muted)] px-2 text-center">
                          {mem.title}
                        </div>
                      )}
                    </div>
                    <p className="text-xs font-medium text-[var(--text-primary)] truncate">{mem.title}</p>
                    <p className="text-[11px] text-[var(--text-muted)]">{formatReadableDate(mem.memory_date)}</p>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
