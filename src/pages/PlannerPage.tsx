import { useEffect, useState } from 'react';
import { Bell, Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import { api } from '../lib/api';
import { TASK_CATEGORIES, formatReadableDate, todayISO } from '../lib/constants';
import type { TaskItem } from '../lib/types';

export function PlannerPage() {
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [tab, setTab] = useState<'today' | 'week' | 'pending' | 'completed'>('today');
  const [title, setTitle] = useState('');
  const [taskDate, setTaskDate] = useState(todayISO());
  const [dueTime, setDueTime] = useState('');
  const [reminderTime, setReminderTime] = useState('');
  const [priority, setPriority] = useState<'High' | 'Medium' | 'Low'>('Medium');
  const [category, setCategory] = useState<string>('Personal');
  const [description, setDescription] = useState('');
  const [editingId, setEditingId] = useState<number | null>(null);

  const load = async () => {
    const res = await api.get<{ tasks: TaskItem[] }>('/api/tasks');
    setTasks(res.tasks);
  };

  useEffect(() => {
    load();
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setTaskDate(todayISO());
    setDueTime('');
    setReminderTime('');
    setPriority('Medium');
    setCategory('Personal');
    setDescription('');
  };

  const startEdit = (t: TaskItem) => {
    setEditingId(t.id);
    setTitle(t.title);
    setTaskDate(t.task_date);
    setDueTime(t.due_time || '');
    setReminderTime(t.reminder_time || '');
    setPriority(t.priority);
    setCategory(t.category);
    setDescription(t.description || '');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const submitTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const payload = {
      title: title.trim(),
      task_date: taskDate,
      due_time: dueTime,
      reminder_time: reminderTime,
      priority,
      category,
      description,
    };
    if (editingId) {
      await api.put(`/api/tasks/${editingId}`, payload);
    } else {
      await api.post('/api/tasks', payload);
    }
    resetForm();
    load();
  };

  const toggle = async (t: TaskItem) => {
    await api.put(`/api/tasks/${t.id}`, { is_completed: t.is_completed ? 0 : 1 });
    load();
  };

  const remove = async (id: number) => {
    await api.del(`/api/tasks/${id}`);
    if (editingId === id) resetForm();
    load();
  };

  const requestBrowserNotifications = async () => {
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
      await Notification.requestPermission();
    }
  };

  const today = todayISO();
  const weekLimit = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
  const todayList = tasks.filter((t) => t.task_date === today);
  const todayDone = todayList.filter((t) => t.is_completed === 1).length;
  const pct = todayList.length > 0 ? Math.round((todayDone / todayList.length) * 100) : 0;

  const visible = tasks.filter((t) => {
    if (tab === 'today') return t.task_date === today;
    if (tab === 'week') return t.task_date >= today && t.task_date <= weekLimit;
    if (tab === 'pending') return t.is_completed === 0;
    return t.is_completed === 1;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--text-primary)]">Daily Planner & To-Do</h1>
          <p className="text-sm text-[var(--text-muted)]">Organize priorities, deadlines, live reminders & gentle daily schedules.</p>
        </div>
        <div className="flex items-center gap-2.5 flex-wrap">
          {typeof Notification !== 'undefined' && Notification.permission !== 'granted' && (
            <button type="button" onClick={requestBrowserNotifications} className="kissuu-btn-secondary px-3 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-1.5">
              <Bell className="w-3.5 h-3.5 text-[var(--accent)]" /> Enable Reminder Alerts
            </button>
          )}
          <div className="flex items-center gap-3 kissuu-card px-4 py-2.5 rounded-xl">
            <div className="text-right">
              <p className="text-[11px] text-[var(--text-muted)]">Today’s Progress</p>
              <p className="text-sm font-semibold tabular-nums text-[var(--text-primary)]">{pct}% ({todayDone}/{todayList.length})</p>
            </div>
            <div className="w-24 h-2 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
              <div className="h-full bg-[var(--accent)] transition-all" style={{ width: `${pct}%` }} />
            </div>
          </div>
        </div>
      </div>

      {/* Add / Edit task */}
      <form onSubmit={submitTask} className="kissuu-card rounded-2xl p-5 space-y-3">
        {editingId && (
          <div className="flex items-center justify-between text-xs text-[var(--accent)] pb-1">
            <span>Editing task</span>
            <button type="button" onClick={resetForm} className="inline-flex items-center gap-1 hover:underline">
              <X className="w-3.5 h-3.5" /> Cancel edit
            </button>
          </div>
        )}
        <div className="grid sm:grid-cols-12 gap-2.5">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Add a new task or reminder…"
            className="sm:col-span-5 px-3.5 py-2.5 rounded-xl text-sm kissuu-input"
          />
          <input type="date" value={taskDate} onChange={(e) => setTaskDate(e.target.value)} className="sm:col-span-2 px-3 py-2.5 rounded-xl text-xs kissuu-input" />
          <input type="time" aria-label="Due time" title="Due time" value={dueTime} onChange={(e) => setDueTime(e.target.value)} className="sm:col-span-2 px-3 py-2.5 rounded-xl text-xs kissuu-input" />
          <select value={priority} onChange={(e) => setPriority(e.target.value as 'High' | 'Medium' | 'Low')} className="sm:col-span-1 px-2 py-2.5 rounded-xl text-xs kissuu-input">
            <option value="High">High</option>
            <option value="Medium">Medium</option>
            <option value="Low">Low</option>
          </select>
          <select value={category} onChange={(e) => setCategory(e.target.value)} className="sm:col-span-2 px-2.5 py-2.5 rounded-xl text-xs kissuu-input">
            {TASK_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Optional note or detail…"
            className="flex-1 min-w-[180px] px-3.5 py-2 rounded-xl text-xs kissuu-input"
          />
          <label className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
            <Bell className="w-3.5 h-3.5" />
            <input type="time" aria-label="Reminder time" value={reminderTime} onChange={(e) => setReminderTime(e.target.value)} className="px-2.5 py-1.5 rounded-lg text-xs kissuu-input" />
          </label>
          <button type="submit" className="kissuu-btn-primary px-4 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap">
            <Plus className="w-4 h-4" /> {editingId ? 'Save Changes' : 'Add Task'}
          </button>
        </div>
      </form>

      {/* Tabs */}
      <div className="flex gap-1 p-1 rounded-xl bg-[var(--bg-subtle)] w-fit flex-wrap">
        {(
          [
            ['today', 'Today'],
            ['week', 'Next 7 Days'],
            ['pending', 'All Pending'],
            ['completed', 'Completed History'],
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

      {/* Task list */}
      <div className="kissuu-card rounded-2xl divide-y divide-[var(--border-hairline)]">
        {visible.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)] text-center py-10">No tasks in this view.</p>
        ) : (
          visible.map((t) => (
            <div key={t.id} className="px-5 py-4 flex items-start gap-3 hover:bg-[var(--bg-subtle)]/40 transition-colors">
              <button
                type="button"
                onClick={() => toggle(t)}
                aria-label={`Toggle ${t.title}`}
                className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                  t.is_completed
                    ? 'bg-[var(--accent)] border-[var(--accent)] text-[var(--accent-ink)]'
                    : 'border-[var(--border-strong)] hover:border-[var(--accent)]'
                }`}
              >
                {t.is_completed ? <Check className="w-3.5 h-3.5" /> : null}
              </button>
              <div className="flex-1 min-w-0">
                <p className={`text-sm font-medium ${t.is_completed ? 'line-through text-[var(--text-muted)]' : 'text-[var(--text-primary)]'}`}>
                  {t.title}
                </p>
                {t.description && <p className="text-xs text-[var(--text-secondary)] mt-0.5">{t.description}</p>}
                <p className="text-xs text-[var(--text-muted)] mt-1">
                  {formatReadableDate(t.task_date)}
                  {t.due_time ? ` · Due ${t.due_time}` : ''}
                  {t.reminder_time ? ` · Reminder ${t.reminder_time}` : ''} · {t.priority} · {t.category}
                </p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  title="Edit task"
                  onClick={() => startEdit(t)}
                  className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                >
                  <Pencil className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  title="Delete task"
                  onClick={() => remove(t.id)}
                  className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[#a2524c] hover:bg-[var(--bg-subtle)]"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
