import { useEffect, useState } from 'react';
import { RotateCcw, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import { formatReadableDate } from '../lib/constants';
import type { RecycleBinItem, UILang } from '../lib/types';

const TYPE_LABELS: Record<string, string> = {
  diary: 'Diary Entry',
  note: 'Personal Note',
  office_note: 'Office Note',
  memory: 'Memory',
  task: 'Task',
  goal: 'Goal',
};

export function RecycleBinPage({ uiLang = 'en' }: { uiLang?: UILang }) {
  const isGu = uiLang === 'gu';
  const [items, setItems] = useState<RecycleBinItem[]>([]);
  const [msg, setMsg] = useState('');

  const load = async () => {
    const res = await api.get<{ items: RecycleBinItem[] }>('/api/recycle-bin');
    setItems(res.items);
  };

  useEffect(() => {
    load().catch(() => {});
  }, []);

  const restore = async (id: number) => {
    await api.post(`/api/recycle-bin/${id}/restore`);
    setMsg(isGu ? 'આઇટમ પાછી મેળવી લેવાઈ છે!' : 'Item restored back to your space!');
    await load();
    setTimeout(() => setMsg(''), 2500);
  };

  const removeForever = async (id: number) => {
    await api.del(`/api/recycle-bin/${id}`);
    await load();
  };

  const emptyBin = async () => {
    await api.del('/api/recycle-bin');
    await load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--text-primary)]">
            {isGu ? 'રીસાયકલ બિન' : 'Recycle Bin'}
          </h1>
          <p className="text-sm text-[var(--text-muted)]">
            {isGu
              ? 'ભૂલથી ડિલીટ થયેલી ડાયરી, નોટ્સ, યાદો અને ટાસ્ક અહીંથી પાછા મેળવો.'
              : 'Recover deleted diary entries, notes, memories, tasks, and goals before removing them forever.'}
          </p>
        </div>
        {items.length > 0 && (
          <button
            type="button"
            onClick={emptyBin}
            className="kissuu-btn-secondary px-4 py-2 rounded-xl text-xs font-medium text-[#a2524c] inline-flex items-center gap-1.5 self-start"
          >
            <Trash2 className="w-3.5 h-3.5" /> {isGu ? 'બધું કાયમ માટે હટાવો' : 'Empty Recycle Bin'}
          </button>
        )}
      </div>

      {msg && <div className="text-xs px-4 py-2.5 rounded-xl bg-[var(--accent-soft)] text-[var(--text-primary)]">{msg}</div>}

      {items.length === 0 ? (
        <div className="kissuu-card rounded-2xl p-10 text-center space-y-2">
          <Trash2 className="w-8 h-8 mx-auto text-[var(--text-muted)]" />
          <p className="text-sm font-medium text-[var(--text-primary)]">
            {isGu ? 'રીસાયકલ બિન ખાલી છે' : 'Your recycle bin is empty'}
          </p>
          <p className="text-xs text-[var(--text-muted)]">
            {isGu ? 'જ્યારે તમે કંઈ ડિલીટ કરશો ત્યારે તે સુરક્ષિત રીતે અહીં રહેશે.' : 'Anything you delete from Diary, Notes, Memories, Tasks, or Goals lands here first.'}
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {items.map((item) => (
            <div key={item.id} className="kissuu-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-[var(--text-primary)] truncate">{item.title}</p>
                <p className="text-[11px] text-[var(--text-muted)]">
                  {TYPE_LABELS[item.item_type] || item.item_type} · Deleted {formatReadableDate(item.deleted_at.slice(0, 10))}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => restore(item.id)}
                  className="kissuu-btn-primary px-3 py-1.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> {isGu ? 'પાછું લાવો' : 'Restore'}
                </button>
                <button
                  type="button"
                  onClick={() => removeForever(item.id)}
                  className="kissuu-btn-secondary px-3 py-1.5 rounded-xl text-xs text-[#a2524c]"
                >
                  {isGu ? 'કાયમ માટે હટાવો' : 'Delete Forever'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
