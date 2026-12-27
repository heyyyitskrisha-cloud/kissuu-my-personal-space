import { useEffect, useRef, useState } from 'react';
import { BookPlus, Check, Copy, Eraser, Plus, Send, ShieldCheck, Trash2, Volume2, VolumeX } from 'lucide-react';
import { RichText } from '../components/RichText';
import { VoiceInputButton } from '../components/VoiceInputButton';
import { api } from '../lib/api';
import { todayISO } from '../lib/constants';
import type { AIConversation, AIMessage, UserProfile } from '../lib/types';

const SUGGESTED_PROMPTS = [
  'Aaje maro office ma first day hato. Mane thodu nervous lagtu hatu pan badhu saru gayu.',
  'Turn my rough day notes into a warm diary entry in English',
  'Explain Excel XLOOKUP vs VLOOKUP simply with one example',
  'Help me write a polite email asking my senior to verify a sheet',
  'Give me a gentle plan for tomorrow morning and evening',
  'Translate this feeling from Gujarati into clear English',
];

export function KissuuAIPage({
  user,
  onSavedToDiary,
}: {
  user: UserProfile;
  onSavedToDiary?: () => void;
}) {
  const [conversations, setConversations] = useState<AIConversation[]>([]);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [messages, setMessages] = useState<AIMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [useMemory, setUseMemory] = useState(Boolean(user.ai_memory_consent));
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [savedId, setSavedId] = useState<number | null>(null);
  const [speakingId, setSpeakingId] = useState<number | null>(null);
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [loading, setLoading] = useState(true);
  const endRef = useRef<HTMLDivElement>(null);

  const stopSpeaking = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingId(null);
  };

  const speakMessage = (id: number, text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (speakingId === id) {
      stopSpeaking();
      return;
    }
    stopSpeaking();
    const cleaned = text.replace(/[*_#>`]/g, '').replace(/[♡✨🌸]/g, '');
    const utter = new SpeechSynthesisUtterance(cleaned);
    utter.lang = /[\u0A80-\u0AFF]/.test(cleaned) ? 'gu-IN' : /[\u0900-\u097F]/.test(cleaned) ? 'hi-IN' : 'en-IN';
    utter.rate = 0.98;
    utter.onend = () => setSpeakingId(null);
    utter.onerror = () => setSpeakingId(null);
    setSpeakingId(id);
    window.speechSynthesis.speak(utter);
  };

  useEffect(() => () => stopSpeaking(), []);

  const loadConversations = async (pickFirst = true) => {
    const res = await api.get<{ conversations: AIConversation[] }>('/api/ai/conversations');
    setConversations(res.conversations);
    if (pickFirst && res.conversations.length > 0 && !activeId) {
      await openConversation(res.conversations[0].id);
    } else if (res.conversations.length === 0) {
      await createNew();
    }
    setLoading(false);
  };

  const openConversation = async (id: number) => {
    setActiveId(id);
    setError('');
    const res = await api.get<{ messages: AIMessage[] }>(`/api/ai/conversations/${id}/messages`);
    setMessages(res.messages);
  };

  const createNew = async () => {
    const res = await api.post<{ conversation: AIConversation; messages: AIMessage[] }>('/api/ai/conversations', {
      title: 'New conversation',
    });
    setConversations((prev) => [res.conversation, ...prev]);
    setActiveId(res.conversation.id);
    setMessages(res.messages);
    setError('');
  };

  const deleteConv = async (id: number) => {
    await api.del(`/api/ai/conversations/${id}`);
    const next = conversations.filter((c) => c.id !== id);
    setConversations(next);
    if (activeId === id) {
      if (next.length > 0) openConversation(next[0].id);
      else await createNew();
    }
  };

  const clearConv = async () => {
    if (!activeId) return;
    const res = await api.post<{ messages: AIMessage[] }>(`/api/ai/conversations/${activeId}/clear`);
    setMessages(res.messages);
  };

  useEffect(() => {
    loadConversations(true);
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const sendMessage = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text || !activeId || sending) return;
    setError('');
    setInput('');
    setSending(true);
    const optimistic: AIMessage = {
      id: Date.now(),
      conversation_id: activeId,
      role: 'user',
      content: text,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimistic]);
    try {
      const res = await api.post<{ userMessage: AIMessage; assistantMessage: AIMessage }>('/api/ai/chat', {
        conversationId: activeId,
        message: text,
        useMemory,
      });
      setMessages((prev) => [
        ...prev.filter((m) => m.id !== optimistic.id),
        res.userMessage,
        res.assistantMessage,
      ]);
      if (autoSpeak) {
        speakMessage(res.assistantMessage.id, res.assistantMessage.content);
      }
      loadConversations(false);
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== optimistic.id));
      setInput(text);
      setError(err instanceof Error ? err.message : 'Unable to reach KISSUU AI.');
    } finally {
      setSending(false);
    }
  };

  const saveToDiary = async (msg: AIMessage) => {
    try {
      await api.post('/api/diary', {
        title: `Saved from KISSUU AI · ${todayISO()}`,
        subtitle: 'A thought worth keeping from our chat',
        content: msg.content,
        category: 'Random Thoughts',
        mood: 'Calm',
        entry_date: todayISO(),
      });
      setSavedId(msg.id);
      onSavedToDiary?.();
      setTimeout(() => setSavedId(null), 2200);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save to diary.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--text-primary)]">KISSUU AI</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Your caring AI best friend · Understands English, Gujarati, Hindi & Gujlish
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (autoSpeak) stopSpeaking();
              setAutoSpeak((v) => !v);
            }}
            className={`px-3 py-2 rounded-xl text-xs border inline-flex items-center gap-1.5 transition-colors ${
              autoSpeak
                ? 'bg-[var(--accent)] text-[var(--accent-ink)] border-[var(--accent)]'
                : 'kissuu-btn-secondary'
            }`}
          >
            {autoSpeak ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            <span>{autoSpeak ? 'Voice replies ON' : 'Voice replies OFF'}</span>
          </button>
          <label className="inline-flex items-center gap-2 text-xs text-[var(--text-secondary)] kissuu-card px-3 py-2 rounded-xl cursor-pointer">
            <input
              type="checkbox"
              checked={useMemory}
              onChange={(e) => setUseMemory(e.target.checked)}
              className="accent-[var(--accent)]"
            />
            <ShieldCheck className="w-3.5 h-3.5 text-[var(--accent)]" />
            <span>Allow reading my saved diary, moods & tasks</span>
          </label>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-5 items-stretch min-h-[68vh]">
        {/* History sidebar */}
        <aside className="lg:col-span-3 kissuu-card rounded-2xl p-4 flex flex-col gap-3 max-h-[68vh]">
          <button
            type="button"
            onClick={createNew}
            className="w-full kissuu-btn-primary py-2.5 px-3 rounded-xl text-xs font-medium inline-flex items-center justify-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> New Conversation
          </button>
          <div className="flex-1 overflow-y-auto space-y-1">
            {loading ? (
              <p className="text-xs text-[var(--text-muted)] p-2">Loading chats…</p>
            ) : (
              conversations.map((c) => (
                <div
                  key={c.id}
                  className={`group flex items-center gap-1 rounded-xl px-2.5 py-2 transition-colors ${
                    activeId === c.id ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]' : 'hover:bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => openConversation(c.id)}
                    className="flex-1 text-left text-xs font-medium truncate"
                  >
                    {c.title}
                  </button>
                  <button
                    type="button"
                    title="Delete conversation"
                    onClick={() => deleteConv(c.id)}
                    className="opacity-0 group-hover:opacity-100 p-1 text-[var(--text-muted)] hover:text-[#a2524c]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
          <button
            type="button"
            onClick={clearConv}
            className="kissuu-btn-secondary py-2 px-3 rounded-xl text-xs inline-flex items-center justify-center gap-1.5"
          >
            <Eraser className="w-3.5 h-3.5" /> Clear Current Chat
          </button>
        </aside>

        {/* Main chat panel */}
        <section className="lg:col-span-9 kissuu-card rounded-2xl flex flex-col max-h-[68vh] overflow-hidden">
          <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div key={msg.id} className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}>
                  <p className="text-[11px] text-[var(--text-muted)] mb-1 px-1">
                    {isUser ? user.name : 'KISSUU AI'}
                  </p>
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                      isUser
                        ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                        : 'bg-[var(--bg-subtle)] text-[var(--text-primary)]'
                    }`}
                  >
                    {isUser ? (
                      <p className="whitespace-pre-wrap">{msg.content}</p>
                    ) : (
                      <RichText content={msg.content} className="text-[14px]" />
                    )}
                  </div>
                  {!isUser && (
                    <div className="flex items-center gap-2 mt-1.5 px-1">
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(msg.content);
                          setCopiedId(msg.id);
                          setTimeout(() => setCopiedId(null), 1500);
                        }}
                        className="text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] inline-flex items-center gap-1"
                      >
                        {copiedId === msg.id ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                        {copiedId === msg.id ? 'Copied' : 'Copy'}
                      </button>
                      <button
                        type="button"
                        onClick={() => saveToDiary(msg)}
                        className="text-[11px] text-[var(--text-muted)] hover:text-[var(--accent)] inline-flex items-center gap-1"
                      >
                        <BookPlus className="w-3 h-3" />
                        {savedId === msg.id ? 'Saved to diary!' : 'Save to Diary'}
                      </button>
                      <button
                        type="button"
                        onClick={() => speakMessage(msg.id, msg.content)}
                        className="text-[11px] text-[var(--text-muted)] hover:text-[var(--accent)] inline-flex items-center gap-1"
                      >
                        {speakingId === msg.id ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
                        {speakingId === msg.id ? 'Stop' : 'Speak'}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}

            {sending && (
              <div className="flex flex-col items-start">
                <p className="text-[11px] text-[var(--text-muted)] mb-1 px-1">KISSUU AI</p>
                <div className="px-4 py-3 rounded-2xl bg-[var(--bg-subtle)] text-xs text-[var(--text-muted)]">
                  Thinking warmly…
                </div>
              </div>
            )}

            {messages.length <= 1 && !sending && (
              <div className="pt-2 space-y-2">
                <p className="text-xs text-[var(--text-muted)]">Try asking KISSUU AI:</p>
                <div className="grid sm:grid-cols-2 gap-2">
                  {SUGGESTED_PROMPTS.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => sendMessage(p)}
                      className="text-left text-xs px-3.5 py-2.5 rounded-xl border border-[var(--border-hairline)] hover:border-[var(--accent)]/40 hover:bg-[var(--bg-subtle)] text-[var(--text-secondary)] transition-colors"
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div ref={endRef} />
          </div>

          {error && (
            <div className="mx-5 mb-2 px-3.5 py-2 rounded-xl text-xs bg-[#fcebed] dark:bg-[#3a2024] text-[#8c3242] dark:text-[#f2aab6]">
              {error}
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="p-4 border-t border-[var(--border-hairline)] flex items-end gap-2"
          >
            <VoiceInputButton
              onTranscript={(t) => setInput((prev) => (prev ? `${prev} ${t}` : t))}
              compact
            />
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  sendMessage();
                }
              }}
              rows={1}
              placeholder="Write to KISSUU AI in English, Gujarati, Hindi, or Gujlish…"
              className="flex-1 resize-none px-3.5 py-2.5 rounded-xl text-sm kissuu-input max-h-32"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="kissuu-btn-primary px-4 py-2.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-50 shrink-0"
            >
              <Send className="w-4 h-4" /> Send
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
