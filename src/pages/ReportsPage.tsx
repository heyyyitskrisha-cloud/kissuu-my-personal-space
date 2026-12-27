import { useEffect, useState } from 'react';
import { Download, Printer, Wand2 } from 'lucide-react';
import { jsPDF } from 'jspdf';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { RichText } from '../components/RichText';
import { api } from '../lib/api';
import { formatReadableDate } from '../lib/constants';
import type { GoalItem, UserProfile } from '../lib/types';

interface ReportSummary {
  period: string;
  startDate: string;
  endDate: string;
  diaryCount: number;
  tasksTotal: number;
  tasksDone: number;
  officeLogsCount: number;
  selfCareCount?: number;
  habitCompletionPct: number;
  avgGoalProgress?: number;
  lifeProgressScore?: number;
  moodBreakdown: Array<{ mood: string; count: number; avg_score: number }>;
  goals: GoalItem[];
  officeLearned: Array<{ log_date: string; learned: string; completed_work: string }>;
}

export function ReportsPage({ user }: { user: UserProfile }) {
  const [period, setPeriod] = useState<'daily' | 'weekly' | 'monthly'>('weekly');
  const [report, setReport] = useState<ReportSummary | null>(null);
  const [aiReflection, setAiReflection] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiErr, setAiErr] = useState('');

  useEffect(() => {
    api.get<ReportSummary>(`/api/reports/summary?period=${period}`).then(setReport);
  }, [period]);

  const generateAIReflection = async () => {
    setAiLoading(true);
    setAiErr('');
    try {
      const res = await api.post<{ text: string }>('/api/ai/assist', {
        prompt: `Write a thoughtful, encouraging ${period} reflection report for ${user.name} based on her saved diary entries, moods, tasks, habits, and goals. Include: highlights, emotional tone, office/skill growth, and 3 gentle priorities for next ${period === 'daily' ? 'day' : period === 'weekly' ? 'week' : 'month'}.`,
        useMemory: true,
      });
      setAiReflection(res.text);
    } catch (err) {
      setAiErr(err instanceof Error ? err.message : 'Unable to generate report.');
    } finally {
      setAiLoading(false);
    }
  };

  const exportPDF = () => {
    if (!report) return;
    const doc = new jsPDF();
    doc.setFontSize(20);
    doc.text('KISSUU – Personal Reflection Report', 18, 22);
    doc.setFontSize(11);
    doc.text(`${user.name} | ${period.toUpperCase()} | ${report.startDate} to ${report.endDate}`, 18, 30);
    doc.text(`Diary Entries: ${report.diaryCount}`, 18, 46);
    doc.text(`Tasks Completed: ${report.tasksDone} / ${report.tasksTotal}`, 18, 54);
    doc.text(`Office Logs: ${report.officeLogsCount}`, 18, 62);
    doc.text(`Habit Completion: ${report.habitCompletionPct}%`, 18, 70);

    let y = 84;
    if (report.moodBreakdown.length > 0) {
      doc.setFontSize(13);
      doc.text('Mood Overview', 18, y);
      y += 8;
      doc.setFontSize(10);
      report.moodBreakdown.forEach((m) => {
        doc.text(`- ${m.mood}: ${m.count} log(s)`, 22, y);
        y += 6;
      });
      y += 6;
    }

    if (aiReflection) {
      doc.setFontSize(13);
      doc.text('KISSUU AI Reflection', 18, y);
      y += 8;
      doc.setFontSize(10);
      const lines = doc.splitTextToSize(aiReflection.replace(/[*_#]/g, ''), 172);
      doc.text(lines.slice(0, 32), 18, y);
    }

    doc.save(`kissuu-${period}-report-${report.endDate}.pdf`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--text-primary)]">Reports & Reflections</h1>
          <p className="text-sm text-[var(--text-muted)]">Gentle summaries of your writing, habits, office growth & moods.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex p-1 rounded-xl bg-[var(--bg-subtle)]">
            {(['daily', 'weekly', 'monthly'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPeriod(p)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize ${
                  period === p ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm' : 'text-[var(--text-secondary)]'
                }`}
              >
                {p}
              </button>
            ))}
          </div>
          <button type="button" onClick={generateAIReflection} disabled={aiLoading} className="kissuu-btn-secondary px-3.5 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-60">
            <Wand2 className="w-3.5 h-3.5 text-[var(--accent)]" /> {aiLoading ? 'Writing…' : 'AI Reflection'}
          </button>
          <button type="button" onClick={exportPDF} className="kissuu-btn-primary px-3.5 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-1.5">
            <Download className="w-3.5 h-3.5" /> Export PDF
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            title="Prints using native fonts (ideal for Gujarati & Hindi PDF)"
            className="kissuu-btn-secondary px-3.5 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-1.5"
          >
            <Printer className="w-3.5 h-3.5" /> Print / Gujarati PDF
          </button>
        </div>
      </div>

      {aiErr && <p className="text-xs text-[#a2524c]">{aiErr}</p>}

      {report && (
        <>
          <section className="kissuu-card rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[var(--accent-soft)]/30">
            <div className="space-y-1">
              <p className="text-xs font-medium text-[var(--accent)] capitalize">{period} Life Progress Score</p>
              <h2 className="font-display text-3xl font-semibold text-[var(--text-primary)]">
                {report.lifeProgressScore ?? 0}% personal growth rhythm
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Combines diary writing, habits ({report.habitCompletionPct}%), goals ({report.avgGoalProgress ?? 0}%), tasks & self-care ({report.selfCareCount ?? 0} check-ins).
              </p>
            </div>
            <div className="w-full sm:w-48 h-3 rounded-full bg-[var(--bg-surface)] border border-[var(--border-hairline)] overflow-hidden shrink-0">
              <div
                className="h-full bg-[var(--accent)] transition-all duration-500"
                style={{ width: `${Math.min(100, report.lifeProgressScore ?? 0)}%` }}
              />
            </div>
          </section>

          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="kissuu-card rounded-2xl p-5">
              <p className="text-xs text-[var(--text-muted)]">Diary Pages</p>
              <p className="font-display text-3xl font-semibold tabular-nums text-[var(--text-primary)] mt-1">{report.diaryCount}</p>
            </div>
            <div className="kissuu-card rounded-2xl p-5">
              <p className="text-xs text-[var(--text-muted)]">Tasks Done</p>
              <p className="font-display text-3xl font-semibold tabular-nums text-[var(--text-primary)] mt-1">{report.tasksDone} / {report.tasksTotal}</p>
            </div>
            <div className="kissuu-card rounded-2xl p-5">
              <p className="text-xs text-[var(--text-muted)]">Habit Rhythm</p>
              <p className="font-display text-3xl font-semibold tabular-nums text-[var(--text-primary)] mt-1">{report.habitCompletionPct}%</p>
            </div>
            <div className="kissuu-card rounded-2xl p-5">
              <p className="text-xs text-[var(--text-muted)]">Office Logs</p>
              <p className="font-display text-3xl font-semibold tabular-nums text-[var(--text-primary)] mt-1">{report.officeLogsCount}</p>
            </div>
            <div className="kissuu-card rounded-2xl p-5">
              <p className="text-xs text-[var(--text-muted)]">Self-Care</p>
              <p className="font-display text-3xl font-semibold tabular-nums text-[var(--text-primary)] mt-1">{report.selfCareCount ?? 0}</p>
            </div>
          </div>

          {aiReflection && (
            <section className="kissuu-subtle rounded-2xl p-6 space-y-2">
              <p className="text-xs font-medium text-[var(--accent)] capitalize">KISSUU AI {period} Reflection</p>
              <RichText content={aiReflection} />
            </section>
          )}

          <div className="grid lg:grid-cols-2 gap-6">
            <section className="kissuu-card rounded-2xl p-6 space-y-3">
              <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">Mood Distribution</h2>
              {report.moodBreakdown.length === 0 ? (
                <p className="text-sm text-[var(--text-muted)] py-8">No mood logs in this period yet.</p>
              ) : (
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={report.moodBreakdown} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                      <XAxis dataKey="mood" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} />
                      <Tooltip contentStyle={{ backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-hairline)', borderRadius: 12, fontSize: 12 }} />
                      <Bar dataKey="count" fill="var(--accent)" radius={[8, 8, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>

            <section className="kissuu-card rounded-2xl p-6 space-y-3">
              <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">Goals Progress</h2>
              {report.goals.length === 0 ? (
                <p className="text-sm text-[var(--text-muted)]">Add goals to track them in your reports.</p>
              ) : (
                <div className="space-y-3">
                  {report.goals.map((g) => (
                    <div key={g.id} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="text-[var(--text-primary)] font-medium truncate pr-3">{g.title}</span>
                        <span className="font-mono-data text-[var(--text-muted)]">{g.progress}%</span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                        <div className="h-full bg-[var(--accent)]" style={{ width: `${g.progress}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {report.officeLearned.length > 0 && (
                <div className="pt-4 border-t border-[var(--border-hairline)] space-y-1.5">
                  <p className="text-xs font-medium text-[var(--text-muted)]">Recent Office Learning</p>
                  {report.officeLearned.slice(0, 3).map((l, i) => (
                    <p key={i} className="text-xs text-[var(--text-secondary)]">
                      {formatReadableDate(l.log_date)} — {l.learned || l.completed_work}
                    </p>
                  ))}
                </div>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
