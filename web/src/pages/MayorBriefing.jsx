import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { useAuth } from '../hooks/useAuth.jsx';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3002';

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result || '';
      const base64 = typeof result === 'string' && result.includes(',') ? result.split(',')[1] : result;
      resolve(base64);
    };
    reader.onerror = () => reject(new Error('Ses verisi okunamadı.'));
    reader.readAsDataURL(blob);
  });
}

export default function MayorBriefing() {
  const { token } = useAuth();
  const [departments, setDepartments] = useState([]);
  const [loadingDepartments, setLoadingDepartments] = useState(false);
  const [error, setError] = useState(null);
  const [info, setInfo] = useState(null);
  const [selectedDepartment, setSelectedDepartment] = useState('');
  const [recording, setRecording] = useState(false);
  const [audioBlob, setAudioBlob] = useState(null);
  const [audioUrl, setAudioUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);

  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const streamRef = useRef(null);

  const authHeaders = useMemo(() => {
    const headers = { 'Content-Type': 'application/json' };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    return headers;
  }, [token]);

  useEffect(() => {
    if (!token) {
      return;
    }
    const fetchDepartments = async () => {
      setLoadingDepartments(true);
      setError(null);
      try {
        const response = await fetch(`${API_BASE_URL}/voice-messages/departments`, {
          headers: authHeaders
        });
        const payload = await response.json().catch(() => []);
        if (!response.ok) {
          throw new Error(payload?.error || 'Birim listesi alınamadı.');
        }
        setDepartments(Array.isArray(payload) ? payload : []);
      } catch (err) {
        setError(err.message || 'Birim listesi alınamadı.');
      } finally {
        setLoadingDepartments(false);
      }
    };
    fetchDepartments();
  }, [authHeaders, token]);

  useEffect(() => {
    if (!selectedDepartment && departments.length) {
      setSelectedDepartment(departments[0].key);
    }
  }, [departments, selectedDepartment]);

  useEffect(() => () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (audioUrl) {
      URL.revokeObjectURL(audioUrl);
    }
  }, [audioUrl]);

  const departmentMeta = useMemo(() => {
    return departments.find((dept) => dept.key === selectedDepartment) || null;
  }, [departments, selectedDepartment]);

  const handleStartRecording = useCallback(async () => {
    setError(null);
    setInfo(null);
    setResult(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Tarayıcı mikrofon kaydını desteklemiyor.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      audioChunksRef.current = [];
      const recorder = new MediaRecorder(stream, { mimeType: 'audio/webm' });
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data?.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const mimeType = recorder.mimeType || 'audio/webm';
        const blob = new Blob(audioChunksRef.current, { type: mimeType });
        audioChunksRef.current = [];
        if (audioUrl) {
          URL.revokeObjectURL(audioUrl);
        }
        const url = URL.createObjectURL(blob);
        setAudioBlob(blob);
        setAudioUrl(url);
        setRecording(false);
        if (streamRef.current) {
          streamRef.current.getTracks().forEach((track) => track.stop());
          streamRef.current = null;
        }
      };

      recorder.start();
      setRecording(true);
      setInfo('Kayıt başladı. Talimatı tamamladığınızda “Kaydı Bitir” ile sonlandırın.');
    } catch (err) {
      console.error('recording failed', err);
      setError('Mikrofon erişimi sağlanamadı. Tarayıcı izinlerini kontrol edin.');
    }
  }, [audioUrl]);

  const handleStopRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop();
    }
    setRecording(false);
  }, []);

  const handleResetRecording = useCallback(() => {
    setAudioBlob(null);
    if (audioUrl) {
      URL.revokeObjectURL(audioUrl);
    }
    setAudioUrl('');
    setResult(null);
    setInfo(null);
  }, [audioUrl]);

  const handleSubmit = useCallback(async () => {
    if (!audioBlob) {
      setError('Önce ses kaydı oluşturun.');
      return;
    }
    if (!selectedDepartment) {
      setError('Lütfen birim seçin.');
      return;
    }

    setSubmitting(true);
    setError(null);
    setInfo(null);

    try {
      const base64 = await blobToBase64(audioBlob);
      const mimeType = (audioBlob.type || 'audio/webm').split(';')[0];
      const response = await fetch(`${API_BASE_URL}/voice-messages`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          departmentKey: selectedDepartment,
          departmentLabel: departmentMeta?.label,
          audioBase64: base64,
          audioMimeType: mimeType
        })
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(payload?.error || 'Ses kaydı gönderilemedi.');
      }
      setResult(payload);
      setInfo('Talimat başarıyla ilgili birime iletildi.');
      setAudioBlob(null);
      if (audioUrl) {
        URL.revokeObjectURL(audioUrl);
      }
      setAudioUrl('');
    } catch (err) {
      setError(err.message || 'Ses kaydı gönderilemedi.');
    } finally {
      setSubmitting(false);
    }
  }, [audioBlob, authHeaders, audioUrl, departmentMeta?.label, selectedDepartment]);

  return (
    <div className="relative min-h-screen overflow-x-hidden">
      <div className="pointer-events-none absolute inset-0">
        <motion.div
          initial={{ opacity: 0, scale: 0.92 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 1.2, ease: 'easeOut' }}
          className="background-aurora"
        />
      </div>

      <div className="relative z-10 mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 py-10 space-y-8">
        <motion.section
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="glass-section space-y-6 p-6"
        >
          <div className="flex flex-col gap-2">
            <p className="text-[11px] uppercase tracking-[0.3em] text-slate-300/70">Sesli Talimat Merkezi</p>
            <h1 className="text-3xl font-display text-white">Hızlı Sesli Gönderim</h1>
            <p className="text-sm text-slate-300/80">
              Mikrofon ile ses kaydı alın, yapay zekâ metne dönüştürsün ve ilgili birimin şefine iletsin.
            </p>
          </div>

          {(error || info) && (
            <div
              className={`rounded-2xl border px-4 py-3 text-sm ${
                error
                  ? 'border-rose-400/40 bg-rose-500/10 text-rose-100'
                  : 'border-emerald-400/40 bg-emerald-500/10 text-emerald-100'
              }`}
            >
              {error || info}
            </div>
          )}

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            <div className="space-y-4 lg:col-span-2">
              <label className="flex flex-col gap-2 text-sm text-slate-200">
                <span>Talimat Gönderilecek Birim</span>
                <select
                  value={selectedDepartment}
                  onChange={(event) => setSelectedDepartment(event.target.value)}
                  disabled={loadingDepartments || !departments.length}
                  className="rounded-xl border border-white/10 bg-slate-950/60 px-4 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-sky-400 disabled:opacity-60"
                >
                  {departments.length === 0 && <option value="">Birim bulunamadı</option>}
                  {departments.map((dept) => (
                    <option key={dept.key} value={dept.key}>
                      {dept.label}
                    </option>
                  ))}
                </select>
              </label>

              <div className="rounded-3xl border border-white/10 bg-slate-900/70 p-5 space-y-4">
                <p className="text-[11px] uppercase tracking-[0.3em] text-slate-300/70">Ses Kaydı</p>
                <div className="flex flex-wrap items-center gap-3">
                  {!recording && (
                    <button
                      type="button"
                      onClick={handleStartRecording}
                      disabled={submitting}
                      className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-sky-500 to-indigo-500 px-4 py-2 text-sm font-semibold text-white shadow-glow transition hover:-translate-y-0.5 disabled:opacity-60"
                    >
                      <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                        <path d="M12 5a1 1 0 0 0-1 1v6a1 1 0 0 0 2 0V6a1 1 0 0 0-1-1Z" />
                        <path d="M5 11v1a7 7 0 0 0 14 0v-1" />
                        <path d="M12 19v3" />
                        <path d="M8 22h8" />
                      </svg>
                      Kaydı Başlat
                    </button>
                  )}
                  {recording && (
                    <button
                      type="button"
                      onClick={handleStopRecording}
                      className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-rose-500 to-amber-500 px-4 py-2 text-sm font-semibold text-white shadow-glow transition hover:-translate-y-0.5"
                    >
                      <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                        <rect x="9" y="9" width="6" height="6" />
                      </svg>
                      Kaydı Bitir
                    </button>
                  )}
                  {audioBlob && (
                    <button
                      type="button"
                      onClick={handleResetRecording}
                      className="inline-flex items-center gap-2 rounded-full border border-white/15 px-4 py-2 text-sm text-slate-100 hover:border-rose-400/60"
                    >
                      Temizle
                    </button>
                  )}
                </div>

                {audioUrl && (
                  <div className="rounded-2xl border border-white/10 bg-slate-950/60 p-3 space-y-2">
                    <p className="text-xs text-slate-300/70">Önizleme</p>
                    <audio controls src={audioUrl} className="w-full" />
                  </div>
                )}

                {recording && (
                  <p className="text-xs text-amber-200">Kaydediliyor... Konuşmanızı tamamladığınızda kaydı bitirin.</p>
                )}
              </div>
            </div>

            <div className="space-y-4">
              <div className="rounded-3xl border border-white/10 bg-slate-900/70 p-5 space-y-4">
                <p className="text-[11px] uppercase tracking-[0.3em] text-slate-300/70">Gönder</p>
                <button
                  type="button"
                  onClick={handleSubmit}
                  disabled={submitting || !audioBlob}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-sky-500 px-4 py-2 text-sm font-semibold text-white shadow-glow transition hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {submitting && (
                    <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                      <path d="M21 12a9 9 0 1 1-9-9" />
                      <path d="M21 3v6h-6" />
                    </svg>
                  )}
                  Talimatı Gönder
                </button>
                <p className="text-xs text-slate-400/80">
                  Kaydı gönderdikten sonra talimat metni çözümlenir, özetlenir ve seçili şef paneline düşer.
                </p>
              </div>

              <div className="rounded-3xl border border-white/10 bg-slate-900/70 p-5 space-y-2 text-sm text-slate-300/80">
                <p className="text-xs uppercase tracking-[0.3em] text-slate-400">Seçilen Birim</p>
                <p className="text-base text-white">{departmentMeta?.label || 'Birimi seçin'}</p>
                {departmentMeta?.description && (
                  <p className="text-xs text-slate-400/80">{departmentMeta.description}</p>
                )}
              </div>
            </div>
          </div>

          {result && (
            <div className="rounded-3xl border border-emerald-400/30 bg-emerald-500/10 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-[11px] uppercase tracking-[0.3em] text-emerald-200">AI Özeti</p>
                <span className="rounded-full border border-emerald-400/40 bg-emerald-400/10 px-3 py-1 text-[11px] text-emerald-100 uppercase tracking-[0.3em]">
                  {result.status === 'acknowledged' ? 'Onaylandı' : result.status === 'completed' ? 'İletildi' : result.status}
                </span>
              </div>
              <p className="text-sm text-slate-100">{result.analysisSummary || 'Özet bulunamadı.'}</p>
              {result.analysis?.recommendedActions?.length ? (
                <div className="space-y-2">
                  <p className="text-xs uppercase tracking-[0.3em] text-slate-300/70">Önerilen Aksiyonlar</p>
                  <ul className="list-disc space-y-1 pl-5 text-sm text-slate-100/85">
                    {result.analysis.recommendedActions.map((action, index) => (
                      <li key={index}>{action}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {result.transcriptionText && (
                <details className="rounded-2xl border border-white/10 bg-slate-950/60 p-4 text-sm text-slate-200">
                  <summary className="cursor-pointer text-xs uppercase tracking-[0.3em] text-slate-300/70">Metne Dönüştür</summary>
                  <p className="mt-2 whitespace-pre-wrap text-sm text-slate-100/85">{result.transcriptionText}</p>
                </details>
              )}
            </div>
          )}
        </motion.section>
      </div>
    </div>
  );
}
