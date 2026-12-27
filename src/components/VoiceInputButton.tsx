import { useEffect, useRef, useState } from 'react';
import { Mic, MicOff } from 'lucide-react';

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechCtor = new () => SpeechRecognitionInstance;

export function VoiceInputButton({
  onTranscript,
  language = 'en-IN',
  compact = false,
}: {
  onTranscript: (text: string) => void;
  language?: string;
  compact?: boolean;
}) {
  const [listening, setListening] = useState(false);
  const [lang, setLang] = useState(language);
  const [error, setError] = useState('');
  const recRef = useRef<SpeechRecognitionInstance | null>(null);

  useEffect(() => {
    return () => {
      recRef.current?.stop();
    };
  }, []);

  const toggle = () => {
    setError('');
    if (listening) {
      recRef.current?.stop();
      setListening(false);
      return;
    }
    const w = window as unknown as { SpeechRecognition?: SpeechCtor; webkitSpeechRecognition?: SpeechCtor };
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) {
      setError('Voice typing requires Chrome or Edge.');
      return;
    }
    try {
      const rec = new Ctor();
      rec.lang = lang;
      rec.continuous = false;
      rec.interimResults = false;
      rec.onresult = (e) => {
        const last = e.results[e.results.length - 1];
        if (last && last[0]?.transcript) {
          onTranscript(last[0].transcript);
        }
      };
      rec.onerror = () => {
        setError('Microphone permission needed.');
        setListening(false);
      };
      rec.onend = () => setListening(false);
      recRef.current = rec;
      rec.start();
      setListening(true);
    } catch {
      setError('Could not start voice input.');
      setListening(false);
    }
  };

  return (
    <div className="inline-flex items-center gap-1.5">
      {!compact && (
        <select
          aria-label="Voice language"
          value={lang}
          onChange={(e) => setLang(e.target.value)}
          className="text-xs px-2 py-1.5 rounded-lg kissuu-input"
        >
          <option value="en-IN">English</option>
          <option value="gu-IN">Gujarati</option>
          <option value="hi-IN">Hindi</option>
        </select>
      )}
      <button
        type="button"
        onClick={toggle}
        title={listening ? 'Stop listening' : 'Voice input (English / Gujarati / Hindi)'}
        className={`inline-flex items-center justify-center gap-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
          compact ? 'w-9 h-9' : 'px-3 py-2'
        } ${
          listening
            ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
            : 'kissuu-btn-secondary'
        }`}
      >
        {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
        {!compact && (listening ? 'Listening…' : 'Voice')}
      </button>
      {error && <span className="text-[11px] text-[var(--accent)]">{error}</span>}
    </div>
  );
}
