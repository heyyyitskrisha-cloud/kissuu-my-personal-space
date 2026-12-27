import { useEffect, useRef, useState } from 'react';
import { Bell, X } from 'lucide-react';
import { api } from '../lib/api';
import { todayISO } from '../lib/constants';
import type { TaskItem } from '../lib/types';

export function ReminderWatcher({ enabled }: { enabled: boolean }) {
  const [activeToast, setActiveToast] = useState<TaskItem | null>(null);
  const firedRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!enabled) return;

    const check = async () => {
      try {
        const res = await api.get<{ tasks: TaskItem[] }>('/api/tasks');
        const now = new Date();
        const today = todayISO();
        const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

        for (const t of res.tasks) {
          if (t.is_completed === 1 || t.task_date !== today) continue;
          const target = t.reminder_time || t.due_time;
          if (!target || target !== hhmm) continue;
          const key = `${t.id}-${today}-${hhmm}`;
          if (firedRef.current.has(key)) continue;
          firedRef.current.add(key);

          setActiveToast(t);
          if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
            new Notification('KISSUU Reminder ♡', {
              body: t.title,
              icon: '/pwa-192x192.png',
            });
          }
          break;
        }
      } catch {
        // Ignore transient offline polls
      }
    };

    check();
    const timer = setInterval(check, 30000);
    return () => clearInterval(timer);
  }, [enabled]);

  if (!activeToast) return null;

  return (
    <div className="fixed bottom-5 right-5 z-50 max-w-sm kissuu-card rounded-2xl p-4 shadow-lg flex items-start gap-3">
      <div className="p-2 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] shrink-0">
        <Bell className="w-4 h-4" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-[11px] font-medium text-[var(--accent)]">Task Reminder</p>
        <p className="text-sm font-medium text-[var(--text-primary)]">{activeToast.title}</p>
        {activeToast.description && (
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">{activeToast.description}</p>
        )}
      </div>
      <button
        type="button"
        onClick={() => setActiveToast(null)}
        aria-label="Dismiss reminder"
        className="p-1 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}
