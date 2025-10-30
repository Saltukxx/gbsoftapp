import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { useAuth } from '../hooks/useAuth.jsx';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3002';

const SUGGESTED_COMMANDS = [
  'Aktif vardiya raporunu çıkar',
  'Filo durumunu göster',
  'Yeni arıza kaydı oluştur',
  'Sesli talimat kutusunu aç',
  'Günlük operasyon özetini gönder'
];

const COMMAND_MAPPINGS = [
  {
    keywords: ['vardiya', 'rapor'],
    title: 'Vardiya Raporu Hazırla',
    description: 'Vardiya özet raporu oluşturulacak ve e-posta taslağı hazırlanacak.'
  },
  {
    keywords: ['filo', 'durum'],
    title: 'Filo Durumu',
    description: 'Araç hazır olma oranı ve kritik bakım ihtiyaçları gösteriliyor.'
  },
  {
    keywords: ['arıza', 'kaydı'],
    title: 'Arıza Kaydı',
    description: 'Yeni arıza formu açıldı. Detayları tamamlayıp kaydedebilirsiniz.'
  },
  {
    keywords: ['ses', 'talimat'],
    title: 'Sesli Talimat Kutusu',
    description: 'Sesli gelen talimatlar sayfasına yönlendirme hazır.'
  },
  {
    keywords: ['günlük', 'operasyon'],
    title: 'Operasyon Özeti',
    description: 'Günlük performans özeti hazırlanıyor.'
  }
];

function findMatchingAction(transcript) {
  if (!transcript) {
    return null;
  }
  const normalized = transcript.toLowerCase();
  return COMMAND_MAPPINGS.find((item) => item.keywords.every((keyword) => normalized.includes(keyword))) || null;
}

function StatusPill({ tone = 'emerald', children }) {
  const toneClass = {
    emerald: 'border-emerald-400/40 bg-emerald-500/10 text-emerald-100',
    amber: 'border-amber-400/40 bg-amber-500/10 text-amber-100',
    rose: 'border-rose-400/40 bg-rose-500/10 text-rose-100'
  }[tone];

  return (
    <span className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs ${toneClass}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {children}
    </span>
  );
}

export default function VoiceCommandCenter({ onBack }) {
  const { user, token } = useAuth();
  const [supported, setSupported] = useState(true);
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [finalCommand, setFinalCommand] = useState('');
  const [notes, setNotes] = useState('');
  const [actionResult, setActionResult] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState(null);
  const [commandHistory, setCommandHistory] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [showHistory, setShowHistory] = useState(true);
  const recognitionRef = useRef(null);
  const actionAbortRef = useRef(null);
  const lastAnalyzedRef = useRef('');

  const authHeaders = useMemo(() => {
    const headers = { 'Content-Type': 'application/json' };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    return headers;
  }, [token]);

  useEffect(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setSupported(false);
      return undefined;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = 'tr-TR';
    recognition.interimResults = true;
    recognition.continuous = true;

    recognition.onresult = (event) => {
      const results = Array.from(event.results);
      const completedText = results
        .filter((result) => result.isFinal)
        .map((result) => result[0]?.transcript || '')
        .join(' ')
        .trim();
      const interimText = results
        .filter((result) => !result.isFinal)
        .map((result) => result[0]?.transcript || '')
        .join(' ')
        .trim();

      const composed = [completedText, interimText && `… ${interimText}`].filter(Boolean).join(' ');
      setTranscript(composed || interimText || completedText);
      if (completedText) {
        setFinalCommand(completedText);
      }
    };

    recognition.onend = () => {
      setListening(false);
    };

    recognition.onerror = () => {
      setListening(false);
    };

    recognitionRef.current = recognition;

    return () => {
      recognition.stop();
    };
  }, []);

  const matchedAction = useMemo(() => findMatchingAction(transcript), [transcript]);

  const actionTone = actionError
    ? 'rose'
    : actionResult
      ? 'emerald'
      : actionLoading || matchedAction
        ? 'amber'
        : 'rose';

  const actionStatusLabel = actionError
    ? 'Hata'
    : actionResult
      ? 'Hazır'
      : actionLoading
        ? 'Analiz ediliyor'
        : matchedAction
          ? 'Dinleniyor'
          : 'Beklemede';

  // Fetch command history (defined early to avoid reference errors)
  const fetchCommandHistory = useCallback(async () => {
    if (!token) return;
    
    setLoadingHistory(true);
    try {
      const response = await fetch(`${API_BASE_URL}/voice-commands`, {
        headers: authHeaders
      });
      
      if (response.ok) {
        const data = await response.json();
        setCommandHistory(data.commands || []);
      }
    } catch (error) {
      console.error('Failed to fetch command history:', error);
    } finally {
      setLoadingHistory(false);
    }
  }, [token, authHeaders]);

  useEffect(() => {
    const command = finalCommand.trim();

    if (!command || command.length < 3) {
      if (actionAbortRef.current) {
        actionAbortRef.current.abort();
        actionAbortRef.current = null;
      }
      setActionResult(null);
      setActionError(null);
      setActionLoading(false);
      if (!command) {
        lastAnalyzedRef.current = '';
      }
      return;
    }

    if (!token) {
      return;
    }

    if (lastAnalyzedRef.current === command) {
      return;
    }

    if (actionAbortRef.current) {
      actionAbortRef.current.abort();
      actionAbortRef.current = null;
    }

    const controller = new AbortController();
    actionAbortRef.current = controller;
    setActionLoading(true);
    setActionError(null);

    const run = async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/voice-commands/interpret`, {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({ transcript: command }),
          signal: controller.signal
        });
        const payload = await response.json().catch(() => null);
        if (!response.ok) {
          const message = payload?.error || 'Komut analizi başarısız oldu.';
          throw new Error(message);
        }
        if (controller.signal.aborted) {
          return;
        }
        lastAnalyzedRef.current = command;
        setActionResult(payload?.analysis || null);
        setActionError(null);
        setActionLoading(false);
        // Refresh command history if a command was saved
        if (payload?.commandId) {
          fetchCommandHistory();
        }
      } catch (error) {
        if (controller.signal.aborted) {
          return;
        }
        setActionResult(null);
        setActionError(error?.message || 'Komut analizi tamamlanamadı.');
        setActionLoading(false);
      }
    };

    run();

    return () => {
      controller.abort();
    };
  }, [finalCommand, authHeaders, token, fetchCommandHistory]);

  const handleStart = () => {
    if (!recognitionRef.current || listening) {
      return;
    }
    try {
      recognitionRef.current.start();
      setListening(true);
      setTranscript('');
      setFinalCommand('');
      setActionResult(null);
      setActionError(null);
      setActionLoading(false);
      lastAnalyzedRef.current = '';
      if (actionAbortRef.current) {
        actionAbortRef.current.abort();
        actionAbortRef.current = null;
      }
    } catch (error) {
      setListening(false);
    }
  };

  const handleStop = () => {
    if (!recognitionRef.current) {
      return;
    }
    recognitionRef.current.stop();
    setListening(false);
  };

  const handleReset = () => {
    setTranscript('');
    setFinalCommand('');
    setNotes('');
    setActionResult(null);
    setActionError(null);
    setActionLoading(false);
    lastAnalyzedRef.current = '';
    if (actionAbortRef.current) {
      actionAbortRef.current.abort();
      actionAbortRef.current = null;
    }
  };

  useEffect(() => () => {
    if (actionAbortRef.current) {
      actionAbortRef.current.abort();
      actionAbortRef.current = null;
    }
  }, []);

  // Mark command as complete
  const markCommandComplete = useCallback(async (commandId) => {
    if (!token) return;
    
    try {
      const response = await fetch(`${API_BASE_URL}/voice-commands/${commandId}/complete`, {
        method: 'PUT',
        headers: authHeaders
      });
      
      if (response.ok) {
        // Update local state
        setCommandHistory(prev => 
          prev.map(cmd => 
            cmd.id === commandId 
              ? { ...cmd, status: 'completed', completedAt: new Date().toISOString() }
              : cmd
          )
        );
      }
    } catch (error) {
      console.error('Failed to mark command as complete:', error);
    }
  }, [token, authHeaders]);

  // Delete command
  const deleteCommand = useCallback(async (commandId) => {
    if (!token) return;
    
    try {
      const response = await fetch(`${API_BASE_URL}/voice-commands/${commandId}`, {
        method: 'DELETE',
        headers: authHeaders
      });
      
      if (response.ok) {
        // Remove from local state
        setCommandHistory(prev => prev.filter(cmd => cmd.id !== commandId));
      }
    } catch (error) {
      console.error('Failed to delete command:', error);
    }
  }, [token, authHeaders]);

  // Load command history on mount
  useEffect(() => {
    if (token) {
      fetchCommandHistory();
    }
  }, [token, fetchCommandHistory]);

  return (
    <div className="relative min-h-screen overflow-x-hidden">
      <div className="pointer-events-none absolute inset-0">
        <motion.div
          initial={{ opacity: 0, scale: 0.92 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 1.1, ease: 'easeOut' }}
          className="background-aurora"
        />
      </div>

      <div className="relative z-10 mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-10 space-y-8">
        <motion.section
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55 }}
          className="glass-section space-y-6 p-6"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-2">
              {onBack && (
                <button
                  type="button"
                  onClick={onBack}
                  className="inline-flex items-center gap-2 rounded-full border border-white/10 px-3 py-1 text-xs text-slate-200 hover:border-sky-400/60"
                >
                  <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                    <path d="M15 18l-6-6 6-6" />
                  </svg>
                  Panele Dön
                </button>
              )}
              <p className="text-[11px] uppercase tracking-[0.3em] text-slate-300/70">Sesli Komut Merkezi</p>
              <h1 className="text-3xl font-display text-white">Hızlı Sesli Aksiyonlar</h1>
              <p className="text-sm text-slate-300/80">
                Mikrofon ile komut verin, yapay zekâ metni algılayıp ilgili ekranlara yönlendirsin. {user?.role === 'mayor' ? 'Başkan hesabı ile sesli talimat sayfasına da buradan geçebilirsiniz.' : ''}
              </p>
            </div>
            <div className="space-y-2 text-right text-xs text-slate-300/70">
              <StatusPill tone={supported ? 'emerald' : 'rose'}>
                {supported ? 'Web Speech API hazır' : 'Tarayıcı mikrofon API’sini desteklemiyor'}
              </StatusPill>
              <p>{user?.username}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.4fr),minmax(0,1fr)]">
            <div className="rounded-3xl border border-white/10 bg-slate-900/70 p-6 space-y-4 shadow-xl">
              <div className="flex flex-wrap items-center gap-3">
                <motion.button
                  whileTap={{ scale: 0.97 }}
                  type="button"
                  onClick={handleStart}
                  disabled={!supported || listening}
                  className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-sky-500 via-indigo-500 to-purple-500 px-4 py-2 text-sm font-semibold text-white shadow-glow transition hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                    <path d="M12 4a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V7a3 3 0 0 0-3-3Z" />
                    <path d="M5 11v1a7 7 0 0 0 14 0v-1" />
                    <path d="M12 19v3" />
                    <path d="M8 22h8" />
                  </svg>
                  Kaydı Başlat
                </motion.button>
                <motion.button
                  whileTap={{ scale: 0.97 }}
                  type="button"
                  onClick={handleStop}
                  disabled={!listening}
                  className="inline-flex items-center gap-2 rounded-full border border-white/15 px-4 py-2 text-sm text-white hover:border-rose-400/60 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                    <rect x="9" y="9" width="6" height="6" />
                  </svg>
                  Kaydı Bitir
                </motion.button>
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex items-center gap-2 rounded-full border border-white/15 px-3 py-2 text-xs text-slate-200 hover:border-sky-400/60"
                >
                  Temizle
                </button>
                {listening && <StatusPill tone="amber">Dinleniyor…</StatusPill>}
              </div>

              <div className="rounded-2xl border border-white/10 bg-slate-950/60 p-4 space-y-2">
                <p className="text-xs uppercase tracking-[0.3em] text-slate-300/70">Transkripsiyon</p>
                <p className="min-h-[100px] whitespace-pre-wrap text-sm text-slate-100/90">
                  {transcript || 'Hazır. Komut vermek için kaydı başlatabilirsiniz.'}
                </p>
              </div>

              <div className="space-y-2">
                <label className="flex flex-col gap-2 text-xs uppercase tracking-[0.3em] text-slate-300/70">
                  Notlar / Aksiyonlar
                  <textarea
                    value={notes}
                    onChange={(event) => setNotes(event.target.value)}
                    className="min-h-[100px] rounded-2xl border border-white/10 bg-slate-950/60 px-4 py-3 text-sm text-white focus:outline-none focus:ring-2 focus:ring-sky-400"
                    placeholder="Önemli detayları buraya yazabilirsiniz."
                  />
                </label>
              </div>
            </div>

            <div className="space-y-4">
            <div className="rounded-3xl border border-white/10 bg-slate-900/70 p-5 space-y-3 shadow-xl">
              <p className="text-[11px] uppercase tracking-[0.3em] text-slate-300/70">Önerilen Komutlar</p>
              <ul className="space-y-2 text-sm text-slate-100/85">
                {SUGGESTED_COMMANDS.map((item) => (
                  <li key={item} className="rounded-2xl border border-white/8 bg-white/5 px-3 py-2">
                      {item}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-3xl border border-white/10 bg-slate-900/70 p-5 space-y-3 shadow-xl">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] uppercase tracking-[0.3em] text-slate-300/70">Algılanan Aksiyon</p>
                  <StatusPill tone={actionTone}>{actionStatusLabel}</StatusPill>
                </div>

                {actionLoading && (
                  <div className="flex items-center gap-2 text-sm text-slate-300/80">
                    <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                      <path d="M21 12a9 9 0 1 1-9-9" />
                      <path d="M21 3v6h-6" />
                    </svg>
                    Komut analiz ediliyor...
                  </div>
                )}

                {actionError && !actionLoading && (
                  <p className="rounded-2xl border border-rose-400/40 bg-rose-500/10 px-3 py-2 text-sm text-rose-100">
                    {actionError}
                  </p>
                )}

                {!actionLoading && !actionError && actionResult && (
                  <div className="space-y-3 text-sm text-slate-100">
                    <div>
                      <p className="text-base font-semibold text-white">{actionResult.title}</p>
                      <p className="text-sm text-slate-300/85">{actionResult.summary}</p>
                    </div>
                    {actionResult.recommendedActions?.length ? (
                      <div className="space-y-1">
                        <p className="text-xs uppercase tracking-[0.3em] text-slate-300/70">Önerilen Adımlar</p>
                        <ul className="list-disc space-y-1 pl-5 text-sm text-slate-100/85">
                          {actionResult.recommendedActions.map((item, index) => (
                            <li key={index}>{item}</li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                    {actionResult.suggestedNavigation && (
                      <p className="text-xs text-slate-300/80">
                        <span className="font-semibold text-sky-200">Yönlendirme:</span> {actionResult.suggestedNavigation}
                      </p>
                    )}
                    <p className="text-xs text-slate-400/70">Öncelik: {actionResult.priority || 'belirsiz'}</p>
                  </div>
                )}

                {!actionLoading && !actionError && !actionResult && matchedAction && (
                  <div className="space-y-1 text-sm text-slate-300/80">
                    <p className="font-semibold text-slate-200">{matchedAction.title}</p>
                    <p>{matchedAction.description}</p>
                  </div>
                )}

                {!actionLoading && !actionError && !actionResult && !matchedAction && (
                  <p className="text-sm text-slate-300/75">
                    Komut verildiğinde önerilen aksiyon burada görüntülenecektir.
                  </p>
                )}
              </div>

              <div className="rounded-3xl border border-white/10 bg-slate-900/70 p-5 space-y-2 text-xs text-slate-300/75">
                <p className="font-semibold uppercase tracking-[0.3em] text-slate-200">Tarayıcı Desteği</p>
                <p>
                  Web Speech API en iyi Chrome ve Edge üzerinde çalışır. Diğer tarayıcılarda mikrofon desteği sınırlı olabilir.
                  Desteklenmeyen bir tarayıcı kullanıyorsanız, komutlarınızı manüel olarak not alanına ekleyebilirsiniz.
                </p>
              </div>
            </div>
          </div>
        </motion.section>

        {/* Command History Section */}
        <motion.section
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2, duration: 0.55 }}
          className="glass-section space-y-6 p-6 mt-8"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-[11px] uppercase tracking-[0.3em] text-slate-300/70">Sesli Komutlar</p>
              <h2 className="text-2xl font-display text-white">Komut Geçmişi</h2>
              <p className="text-sm text-slate-300/80 mt-1">
                Daha önce verdiğiniz komutları görüntüleyin ve durumlarını takip edin
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowHistory(!showHistory)}
              className="inline-flex items-center gap-2 rounded-full border border-white/15 px-4 py-2 text-sm text-slate-200 hover:border-sky-400/60"
            >
              {showHistory ? 'Gizle' : 'Göster'}
            </button>
          </div>

          {showHistory && (
            <div className="space-y-3">
              {loadingHistory ? (
                <div className="flex items-center justify-center gap-2 rounded-2xl border border-white/10 bg-slate-950/60 p-8 text-sm text-slate-300/80">
                  <svg className="h-5 w-5 animate-spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                    <path d="M21 12a9 9 0 1 1-9-9" />
                    <path d="M21 3v6h-6" />
                  </svg>
                  Komutlar yükleniyor...
                </div>
              ) : commandHistory.length === 0 ? (
                <div className="rounded-2xl border border-white/10 bg-slate-950/60 p-8 text-center text-sm text-slate-300/75">
                  Henüz kaydedilmiş sesli komut bulunmuyor. Yukarıdan yeni bir komut vererek başlayın.
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {commandHistory.map((command) => {
                    const isPending = command.status === 'pending';
                    const isCompleted = command.status === 'completed';
                    const priorityColor = 
                      command.priority === 'high' || command.priority === 'yüksek' || command.priority === 'kritik'
                        ? 'text-rose-300'
                        : command.priority === 'medium' || command.priority === 'orta'
                          ? 'text-amber-300'
                          : 'text-slate-300';
                    
                    return (
                      <div
                        key={command.id}
                        className={`rounded-2xl border p-4 space-y-3 transition ${
                          isCompleted 
                            ? 'border-emerald-400/30 bg-emerald-500/5'
                            : 'border-white/10 bg-slate-950/60 hover:border-sky-400/40'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex-1">
                            <h3 className="text-sm font-semibold text-white line-clamp-1">{command.title}</h3>
                            <p className="mt-1 text-xs text-slate-300/85 line-clamp-2">{command.summary}</p>
                          </div>
                          <div className="flex items-center gap-1">
                            {isCompleted && (
                              <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-300">
                                <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                  <path d="M5 12l5 5L20 7" />
                                </svg>
                              </span>
                            )}
                          </div>
                        </div>

                        {command.recommendedActions && command.recommendedActions.length > 0 && (
                          <div className="space-y-1">
                            <p className="text-[10px] uppercase tracking-[0.3em] text-slate-400/70">Önerilen Adımlar</p>
                            <ul className="space-y-1">
                              {command.recommendedActions.slice(0, 2).map((action, idx) => (
                                <li key={idx} className="flex items-start gap-2 text-xs text-slate-300/80">
                                  <span className="mt-0.5 h-1 w-1 rounded-full bg-sky-400/60 flex-shrink-0" />
                                  <span className="line-clamp-1">{action}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/5">
                          <span className={`text-[10px] uppercase tracking-wider ${priorityColor}`}>
                            {command.priority || 'normal'}
                          </span>
                          <span className="text-[10px] text-slate-500">•</span>
                          <span className="text-[10px] text-slate-400">
                            {new Date(command.createdAt).toLocaleDateString('tr-TR', { 
                              day: 'numeric', 
                              month: 'short',
                              hour: '2-digit',
                              minute: '2-digit'
                            })}
                          </span>

                          <div className="ml-auto flex items-center gap-2">
                            {isPending && (
                              <button
                                type="button"
                                onClick={() => markCommandComplete(command.id)}
                                className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/40 bg-emerald-500/10 px-2 py-1 text-[10px] font-medium text-emerald-200 hover:bg-emerald-500/20"
                              >
                                <svg className="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                  <path d="M5 12l5 5L20 7" />
                                </svg>
                                Tamamlandı
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => deleteCommand(command.id)}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-400/40 bg-rose-500/10 px-2 py-1 text-[10px] font-medium text-rose-200 hover:bg-rose-500/20"
                              title="Sil"
                            >
                              <svg className="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6h14Z" />
                              </svg>
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </motion.section>
      </div>
    </div>
  );
}
