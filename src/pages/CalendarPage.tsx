import { useEffect, useState } from 'react';
import { BookOpen, ChevronLeft, ChevronRight, Pencil, Plus, Trash2, X } from 'lucide-react';
import { api } from '../lib/api';
import { EVENT_TYPES, formatReadableDate, getMoodEmoji, todayISO } from '../lib/constants';
import type { CalendarEvent, DiaryEntry } from '../lib/types';

function toISO(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function CalendarPage() {
  const [view, setView] = useState<'month' | 'week' | 'day'>('month');
  const [cursor, setCursor] = useState(() => {
    const n = new Date();
    return new Date(n.getFullYear(), n.getMonth(), 1);
  });
  const [selectedDate, setSelectedDate] = useState(todayISO());
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [diaries, setDiaries] = useState<DiaryEntry[]>([]);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [title, setTitle] = useState('');
  const [eventTime, setEventTime] = useState('');
  const [eventType, setEventType] = useState('Personal');
  const [description, setDescription] = useState('');

  const load = async () => {
    const [evRes, dRes] = await Promise.all([
      api.get<{ events: CalendarEvent[] }>('/api/events'),
      api.get<{ entries: DiaryEntry[] }>('/api/diary'),
    ]);
    setEvents(evRes.events);
    setDiaries(dRes.entries);
  };

  useEffect(() => {
    load();
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setEventTime('');
    setEventType('Personal');
    setDescription('');
  };

  const startEdit = (ev: CalendarEvent) => {
    setEditingId(ev.id);
    setSelectedDate(ev.event_date);
    setTitle(ev.title);
    setEventTime(ev.event_time || '');
    setEventType(ev.event_type || 'Personal');
    setDescription(ev.description || '');
  };

  const submitEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const color = EVENT_TYPES.find((t) => t.name === eventType)?.color ?? '#b85c6e';
    const payload = {
      title: title.trim(),
      description,
      event_date: selectedDate,
      event_time: eventTime,
      event_type: eventType,
      color,
    };
    if (editingId) {
      await api.put(`/api/events/${editingId}`, payload);
    } else {
      await api.post('/api/events', payload);
    }
    resetForm();
    load();
  };

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const today = todayISO();

  const selectedDateObj = (() => {
    const [y, m, d] = selectedDate.split('-').map(Number);
    return new Date(y, m - 1, d);
  })();

  const weekStart = new Date(selectedDateObj);
  weekStart.setDate(selectedDateObj.getDate() - selectedDateObj.getDay());
  const weekDays = Array.from({ length: 7 }).map((_, i) => {
    const d = new Date(weekStart);
    d.setDate(weekStart.getDate() + i);
    return { iso: toISO(d), obj: d };
  });

  const shiftPeriod = (dir: -1 | 1) => {
    if (view === 'month') {
      setCursor(new Date(year, month + dir, 1));
    } else if (view === 'week') {
      const next = new Date(selectedDateObj);
      next.setDate(next.getDate() + dir * 7);
      setSelectedDate(toISO(next));
      setCursor(new Date(next.getFullYear(), next.getMonth(), 1));
    } else {
      const next = new Date(selectedDateObj);
      next.setDate(next.getDate() + dir);
      setSelectedDate(toISO(next));
      setCursor(new Date(next.getFullYear(), next.getMonth(), 1));
    }
  };

  const selectedEvents = events.filter((ev) => ev.event_date === selectedDate);
  const selectedDiaries = diaries.filter((d) => d.entry_date === selectedDate);

  const periodLabel =
    view === 'month'
      ? cursor.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
      : view === 'week'
        ? `${weekDays[0].obj.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} – ${weekDays[6].obj.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`
        : formatReadableDate(selectedDate);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--text-primary)]">Calendar & Events</h1>
          <p className="text-sm text-[var(--text-muted)]">Month, week & day views with personal events, birthdays, deadlines & diary pages.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex p-1 rounded-xl bg-[var(--bg-subtle)]">
            {(['month', 'week', 'day'] as const).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setView(v)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize ${
                  view === v ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm' : 'text-[var(--text-secondary)]'
                }`}
              >
                {v}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1.5">
            <button type="button" onClick={() => shiftPeriod(-1)} className="kissuu-btn-secondary p-2 rounded-lg" aria-label="Previous">
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="font-display text-lg font-semibold min-w-[155px] text-center text-[var(--text-primary)]">
              {periodLabel}
            </span>
            <button type="button" onClick={() => shiftPeriod(1)} className="kissuu-btn-secondary p-2 rounded-lg" aria-label="Next">
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-8 kissuu-card rounded-2xl p-4 sm:p-5">
          {view === 'month' && (
            <>
              <div className="grid grid-cols-7 gap-1 text-center text-xs text-[var(--text-muted)] pb-2">
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => <div key={d}>{d}</div>)}
              </div>
              <div className="grid grid-cols-7 gap-1.5">
                {Array.from({ length: firstDay }).map((_, i) => <div key={`b-${i}`} className="h-20" />)}
                {Array.from({ length: daysInMonth }).map((_, idx) => {
                  const day = idx + 1;
                  const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                  const dayEv = events.filter((ev) => ev.event_date === iso);
                  const dayDi = diaries.filter((d) => d.entry_date === iso);
                  const isSelected = selectedDate === iso;
                  const isToday = iso === today;
                  return (
                    <button
                      key={iso}
                      type="button"
                      onClick={() => setSelectedDate(iso)}
                      className={`h-20 p-1.5 rounded-xl border text-left flex flex-col justify-between transition-colors ${
                        isSelected
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)]/50'
                          : isToday
                            ? 'border-[var(--border-strong)] bg-[var(--bg-subtle)]'
                            : 'border-[var(--border-hairline)] hover:bg-[var(--bg-subtle)]/50'
                      }`}
                    >
                      <span className={`text-xs font-mono-data ${isSelected ? 'text-[var(--accent)] font-semibold' : 'text-[var(--text-primary)]'}`}>
                        {day}
                      </span>
                      <div className="space-y-0.5 overflow-hidden">
                        {dayEv.slice(0, 2).map((ev) => (
                          <p key={ev.id} className="text-[10px] truncate text-[var(--text-secondary)]">
                            {ev.title}
                          </p>
                        ))}
                        {dayDi.length > 0 && (
                          <p className="text-[10px] text-[var(--accent)] truncate">
                            {getMoodEmoji(dayDi[0].mood)} {dayDi.length} diary
                          </p>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {view === 'week' && (
            <div className="grid sm:grid-cols-7 gap-2">
              {weekDays.map(({ iso, obj }) => {
                const dayEv = events.filter((ev) => ev.event_date === iso);
                const dayDi = diaries.filter((d) => d.entry_date === iso);
                const isSelected = selectedDate === iso;
                return (
                  <button
                    key={iso}
                    type="button"
                    onClick={() => setSelectedDate(iso)}
                    className={`min-h-[210px] p-2.5 rounded-xl border text-left flex flex-col gap-2 transition-colors ${
                      isSelected ? 'border-[var(--accent)] bg-[var(--accent-soft)]/45' : 'border-[var(--border-hairline)] hover:bg-[var(--bg-subtle)]/50'
                    }`}
                  >
                    <div>
                      <p className="text-[11px] text-[var(--text-muted)]">{obj.toLocaleDateString('en-US', { weekday: 'short' })}</p>
                      <p className={`font-mono-data text-sm font-semibold ${isSelected ? 'text-[var(--accent)]' : 'text-[var(--text-primary)]'}`}>{obj.getDate()}</p>
                    </div>
                    <div className="space-y-1.5 flex-1">
                      {dayEv.map((ev) => (
                        <div key={ev.id} className="p-1.5 rounded-lg bg-[var(--bg-subtle)] text-[11px]">
                          <p className="font-medium text-[var(--text-primary)] truncate">{ev.title}</p>
                          {ev.event_time && <p className="text-[10px] text-[var(--text-muted)] font-mono-data">{ev.event_time}</p>}
                        </div>
                      ))}
                      {dayDi.map((d) => (
                        <p key={d.id} className="text-[11px] text-[var(--accent)] truncate">
                          {getMoodEmoji(d.mood)} {d.title}
                        </p>
                      ))}
                      {dayEv.length === 0 && dayDi.length === 0 && (
                        <p className="text-[10px] text-[var(--text-muted)]">Open day</p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {view === 'day' && (
            <div className="space-y-5 p-2">
              <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-3">
                <h2 className="font-display text-3xl font-semibold text-[var(--text-primary)]">
                  {selectedDateObj.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
                </h2>
                <button type="button" onClick={() => setSelectedDate(today)} className="kissuu-btn-secondary px-3 py-1.5 rounded-lg text-xs">
                  Today
                </button>
              </div>
              <div className="space-y-3">
                <p className="text-xs font-medium text-[var(--text-muted)]">Scheduled Events</p>
                {selectedEvents.length === 0 ? (
                  <p className="text-sm text-[var(--text-muted)]">No events scheduled for this day.</p>
                ) : (
                  selectedEvents.map((ev) => (
                    <div key={ev.id} className="p-4 rounded-xl bg-[var(--bg-subtle)] flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs font-mono-data text-[var(--text-muted)]">{ev.event_time || 'All day'} · {ev.event_type}</p>
                        <p className="font-display text-xl font-semibold text-[var(--text-primary)]">{ev.title}</p>
                        {ev.description && <p className="text-sm text-[var(--text-secondary)] mt-0.5">{ev.description}</p>}
                      </div>
                      <button type="button" onClick={() => startEdit(ev)} className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)]">
                        <Pencil className="w-4 h-4" />
                      </button>
                    </div>
                  ))
                )}
              </div>
              <div className="space-y-3 pt-3 border-t border-[var(--border-hairline)]">
                <p className="text-xs font-medium text-[var(--text-muted)] flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5" /> Diary Entries on this Day
                </p>
                {selectedDiaries.length === 0 ? (
                  <p className="text-sm text-[var(--text-muted)]">No diary entry written on this day.</p>
                ) : (
                  selectedDiaries.map((d) => (
                    <div key={d.id} className="p-4 rounded-xl border border-[var(--border-hairline)] space-y-1">
                      <p className="text-xs text-[var(--text-muted)]">{getMoodEmoji(d.mood)} {d.mood} · {d.category} · {d.entry_time}</p>
                      <p className="font-display text-xl font-semibold text-[var(--text-primary)]">{d.title}</p>
                      {!d.is_locked && <p className="text-sm text-[var(--text-secondary)] line-clamp-3">{d.content.replace(/[*_>#-]/g, '')}</p>}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </section>

        <section className="lg:col-span-4 space-y-4">
          <div className="kissuu-card rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
                {formatReadableDate(selectedDate)}
              </h2>
              {editingId && (
                <button type="button" onClick={resetForm} className="text-xs text-[var(--accent)] inline-flex items-center gap-1 hover:underline">
                  <X className="w-3.5 h-3.5" /> Cancel
                </button>
              )}
            </div>

            <form onSubmit={submitEvent} className="space-y-2.5">
              <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Add event, birthday or deadline…" className="w-full px-3 py-2 rounded-xl text-sm kissuu-input" />
              <div className="grid grid-cols-2 gap-2">
                <input type="time" value={eventTime} onChange={(e) => setEventTime(e.target.value)} className="px-3 py-2 rounded-xl text-xs kissuu-input" />
                <select value={eventType} onChange={(e) => setEventType(e.target.value)} className="px-2.5 py-2 rounded-xl text-xs kissuu-input">
                  {EVENT_TYPES.map((t) => <option key={t.name} value={t.name}>{t.name}</option>)}
                </select>
              </div>
              <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Note (optional)" className="w-full px-3 py-2 rounded-xl text-xs kissuu-input" />
              <button type="submit" className="w-full kissuu-btn-primary py-2 rounded-xl text-xs font-medium inline-flex items-center justify-center gap-1.5">
                <Plus className="w-3.5 h-3.5" /> {editingId ? 'Save Changes' : 'Add Event'}
              </button>
            </form>

            <div className="pt-3 border-t border-[var(--border-hairline)] space-y-2">
              <p className="text-xs font-medium text-[var(--text-muted)]">Events</p>
              {selectedEvents.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">No events on this date.</p>
              ) : (
                selectedEvents.map((ev) => (
                  <div key={ev.id} className="flex items-start justify-between gap-2 py-1.5">
                    <div>
                      <p className="text-sm font-medium text-[var(--text-primary)]">{ev.title}</p>
                      <p className="text-xs text-[var(--text-muted)]">{ev.event_type}{ev.event_time ? ` · ${ev.event_time}` : ''}</p>
                      {ev.description && <p className="text-xs text-[var(--text-secondary)]">{ev.description}</p>}
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button type="button" title="Edit event" onClick={() => startEdit(ev)} className="text-[var(--text-muted)] hover:text-[var(--text-primary)] p-1">
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Delete event"
                        onClick={async () => {
                          await api.del(`/api/events/${ev.id}`);
                          if (editingId === ev.id) resetForm();
                          load();
                        }}
                        className="text-[var(--text-muted)] hover:text-[#a2524c] p-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="pt-3 border-t border-[var(--border-hairline)] space-y-2">
              <p className="text-xs font-medium text-[var(--text-muted)] flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5" /> Saved Diary Entries
              </p>
              {selectedDiaries.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">No diary entry written on this date.</p>
              ) : (
                selectedDiaries.map((d) => (
                  <div key={d.id} className="py-1.5">
                    <p className="text-sm font-medium text-[var(--text-primary)]">{d.title}</p>
                    <p className="text-xs text-[var(--text-muted)]">{getMoodEmoji(d.mood)} {d.mood} · {d.category}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
