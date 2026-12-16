import { useCallback, useEffect, useRef, useState } from 'react';

export type SpeechLanguageOption = 'en-IN' | 'ta-IN' | 'mixed';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence?: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
  message?: string;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function formatDictationChunk(existing: string, chunk: string): string {
  const clean = chunk.replace(/\s+/g, ' ').trim();
  if (!clean) return existing;
  if (!existing.trim()) return clean;

  const trimmedExisting = existing.replace(/[ \t]+$/g, '');
  const lastChar = trimmedExisting.slice(-1);
  const needsSpace = lastChar !== '\n';
  const needsPeriod =
    needsSpace && !/[.!?।\n,;:\-]$/.test(lastChar) && /^[A-Z]/.test(clean);
  const sep = needsPeriod ? '. ' : needsSpace ? ' ' : '';
  return `${trimmedExisting}${sep}${clean}`;
}

function mapSpeechErrorMessage(code: string): string {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone access was denied. Please allow microphone permission in your browser settings and try again.';
    case 'audio-capture':
      return 'No microphone was detected or your microphone is busy in another application.';
    case 'network':
      return 'Speech recognition service is unreachable right now (network/browser engine error). You can type manually or record an audio Voice Note instead.';
    case 'no-speech':
      return 'No speech was detected. Please speak clearly closer to the microphone and try again.';
    case 'language-not-supported':
      return 'Selected speech language is not supported by this browser speech engine. Try English (India) or edit manually.';
    case 'aborted':
      return '';
    default:
      return `Speech recognition error (${code || 'unknown'}). Please try again or type your note manually.`;
  }
}

export interface UseSpeechDictationOptions {
  defaultLang?: SpeechLanguageOption;
  onFinalTranscript: (finalChunk: string) => void;
}

export function useSpeechDictation({
  defaultLang = 'en-IN',
  onFinalTranscript,
}: UseSpeechDictationOptions) {
  const [speechLang, setSpeechLang] = useState<SpeechLanguageOption>(defaultLang);
  const [isListening, setIsListening] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [speechError, setSpeechError] = useState('');
  const [mixedPrimaryLocale, setMixedPrimaryLocale] = useState<'ta-IN' | 'en-IN'>('ta-IN');

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const manualStopRef = useRef(false);
  const processedIndicesRef = useRef<Set<number>>(new Set());
  const lastFinalChunkRef = useRef<string>('');
  const lastFinalAtRef = useRef<number>(0);
  const onFinalRef = useRef(onFinalTranscript);
  onFinalRef.current = onFinalTranscript;

  const isSupported = Boolean(getSpeechRecognitionCtor());

  const cleanupInstance = useCallback(() => {
    const rec = recognitionRef.current;
    if (rec) {
      rec.onstart = null;
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try {
        rec.abort();
      } catch {
        // Ignore already stopped
      }
      recognitionRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      manualStopRef.current = true;
      cleanupInstance();
    };
  }, [cleanupInstance]);

  const stopListening = useCallback(() => {
    manualStopRef.current = true;
    setInterimTranscript('');
    const rec = recognitionRef.current;
    if (rec) {
      try {
        rec.stop();
      } catch {
        cleanupInstance();
      }
    }
    setIsListening(false);
  }, [cleanupInstance]);

  const startListening = useCallback(async () => {
    setSpeechError('');
    setInterimTranscript('');

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setSpeechError(
        'Voice-to-text (Web Speech API) is not supported in this browser. Use Chrome/Edge or record an audio Voice Note instead.'
      );
      return;
    }

    if (isListening) {
      stopListening();
      return;
    }

    // Verify microphone access explicitly where getUserMedia is available, then immediately release stream
    if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
      try {
        const testStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        testStream.getTracks().forEach((track) => track.stop());
      } catch (err) {
        const name = (err as { name?: string })?.name || '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setSpeechError(mapSpeechErrorMessage('not-allowed'));
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          setSpeechError(mapSpeechErrorMessage('audio-capture'));
        } else {
          setSpeechError('Unable to access microphone. Check browser permissions or device availability.');
        }
        return;
      }
    }

    cleanupInstance();
    manualStopRef.current = false;
    processedIndicesRef.current = new Set();

    const recognition = new Ctor();
    recognitionRef.current = recognition;

    const resolvedLocale =
      speechLang === 'mixed' ? mixedPrimaryLocale : speechLang;
    recognition.lang = resolvedLocale;
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      setIsListening(true);
      setSpeechError('');
    };

    recognition.onresult = (event: SpeechRecognitionEventLike) => {
      let interimBuf = '';
      const results = event.results;
      const startIndex = typeof event.resultIndex === 'number' ? event.resultIndex : 0;

      for (let i = startIndex; i < results.length; i++) {
        const res = results[i];
        const alt = res?.[0]?.transcript || '';
        if (!alt) continue;

        if (res.isFinal) {
          if (processedIndicesRef.current.has(i)) continue;
          processedIndicesRef.current.add(i);

          const clean = alt.replace(/\s+/g, ' ').trim();
          const now = Date.now();
          // Guard against duplicate browser speech events firing identical chunks back-to-back
          if (
            clean &&
            !(clean === lastFinalChunkRef.current && now - lastFinalAtRef.current < 1500)
          ) {
            lastFinalChunkRef.current = clean;
            lastFinalAtRef.current = now;
            onFinalRef.current(clean);
          }
        } else {
          interimBuf += `${alt} `;
        }
      }

      setInterimTranscript(interimBuf.trim());
    };

    recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
      const msg = mapSpeechErrorMessage(event?.error || '');
      if (msg) setSpeechError(msg);
      if (event?.error !== 'no-speech') {
        manualStopRef.current = true;
        setIsListening(false);
        setInterimTranscript('');
      }
    };

    recognition.onend = () => {
      setIsListening(false);
      setInterimTranscript('');
      recognitionRef.current = null;
      processedIndicesRef.current = new Set();
    };

    try {
      recognition.start();
      setIsListening(true);
    } catch (err) {
      cleanupInstance();
      setIsListening(false);
      setSpeechError(
        err instanceof Error
          ? `Could not start voice recognition: ${err.message}`
          : 'Could not start voice recognition.'
      );
    }
  }, [cleanupInstance, isListening, mixedPrimaryLocale, speechLang, stopListening]);

  return {
    isSupported,
    isListening,
    speechLang,
    setSpeechLang,
    mixedPrimaryLocale,
    setMixedPrimaryLocale,
    interimTranscript,
    speechError,
    clearSpeechError: () => setSpeechError(''),
    startListening,
    stopListening,
  };
}
