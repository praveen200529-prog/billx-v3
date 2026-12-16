import { useCallback, useEffect, useRef, useState } from 'react';

function pickSupportedAudioMime(): string {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return 'audio/webm';
  }
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
    'audio/ogg',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return '';
}

export type VoiceRecorderStatus = 'idle' | 'recording' | 'paused' | 'recorded';

export function useVoiceNoteRecorder() {
  const [status, setStatus] = useState<VoiceRecorderStatus>('idle');
  const [voiceBlob, setVoiceBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [durationSec, setDurationSec] = useState(0);
  const [recorderError, setRecorderError] = useState('');

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const previewUrlRef = useRef<string | null>(null);

  const isSupported =
    typeof window !== 'undefined' &&
    typeof MediaRecorder !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia);

  const stopTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const stopTracks = useCallback(() => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
  }, []);

  const clearPreviewUrl = useCallback(() => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setPreviewUrl(null);
  }, []);

  useEffect(() => {
    return () => {
      stopTimer();
      try {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
          mediaRecorderRef.current.stop();
        }
      } catch {
        // Ignore cleanup errors
      }
      stopTracks();
      clearPreviewUrl();
    };
  }, [clearPreviewUrl, stopTimer, stopTracks]);

  const startRecording = useCallback(async () => {
    setRecorderError('');
    if (!isSupported) {
      setRecorderError('Audio recording is not supported in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const mime = pickSupportedAudioMime();
      const recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      chunksRef.current = [];
      clearPreviewUrl();
      setVoiceBlob(null);
      setDurationSec(0);

      recorder.ondataavailable = (evt) => {
        if (evt.data && evt.data.size > 0) {
          chunksRef.current.push(evt.data);
        }
      };

      recorder.onerror = () => {
        setRecorderError('Audio recording failed. Please check microphone permissions.');
        stopTimer();
        stopTracks();
        setStatus('idle');
      };

      recorder.onstop = () => {
        stopTimer();
        stopTracks();
        const blobType = (mime || recorder.mimeType || 'audio/webm').split(';')[0].trim();
        const finalBlob = new Blob(chunksRef.current, { type: blobType });
        if (finalBlob.size > 0) {
          const url = URL.createObjectURL(finalBlob);
          previewUrlRef.current = url;
          setPreviewUrl(url);
          setVoiceBlob(finalBlob);
          setStatus('recorded');
        } else {
          setStatus('idle');
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setStatus('recording');
      timerRef.current = window.setInterval(() => {
        setDurationSec((d) => d + 1);
      }, 1000);
    } catch (err) {
      stopTracks();
      const name = (err as { name?: string })?.name || '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setRecorderError('Microphone permission denied. Allow microphone access to record a voice note.');
      } else {
        setRecorderError('Microphone unavailable or unsupported audio recording device.');
      }
      setStatus('idle');
    }
  }, [clearPreviewUrl, isSupported, stopTimer, stopTracks]);

  const pauseRecording = useCallback(() => {
    const rec = mediaRecorderRef.current;
    if (rec && rec.state === 'recording' && typeof rec.pause === 'function') {
      rec.pause();
      stopTimer();
      setStatus('paused');
    }
  }, [stopTimer]);

  const resumeRecording = useCallback(() => {
    const rec = mediaRecorderRef.current;
    if (rec && rec.state === 'paused' && typeof rec.resume === 'function') {
      rec.resume();
      timerRef.current = window.setInterval(() => {
        setDurationSec((d) => d + 1);
      }, 1000);
      setStatus('recording');
    }
  }, []);

  const stopRecording = useCallback(() => {
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      rec.stop();
    } else {
      stopTimer();
      stopTracks();
      setStatus('idle');
    }
  }, [stopTimer, stopTracks]);

  const resetRecording = useCallback(() => {
    stopTimer();
    try {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.ondataavailable = null;
        mediaRecorderRef.current.onstop = null;
        mediaRecorderRef.current.stop();
      }
    } catch {
      // Ignore
    }
    mediaRecorderRef.current = null;
    stopTracks();
    clearPreviewUrl();
    chunksRef.current = [];
    setVoiceBlob(null);
    setDurationSec(0);
    setRecorderError('');
    setStatus('idle');
  }, [clearPreviewUrl, stopTimer, stopTracks]);

  return {
    isSupported,
    canPause:
      typeof MediaRecorder !== 'undefined' && typeof MediaRecorder.prototype?.pause === 'function',
    status,
    voiceBlob,
    previewUrl,
    durationSec,
    recorderError,
    startRecording,
    pauseRecording,
    resumeRecording,
    stopRecording,
    resetRecording,
  };
}
