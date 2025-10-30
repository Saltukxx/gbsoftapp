import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { format } from 'date-fns';
import { tr } from 'date-fns/locale';
import { useAuth } from '../hooks/useAuth.jsx';
import { useDashboard } from '../hooks/useDashboardData.jsx';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3002';

const STATUS_META = {
  processing: {
    label: 'İşleniyor',
    tone: 'border-sky-400/40 bg-sky-500/10 text-sky-100'
  },
  completed: {
    label: 'İletildi',
    tone: 'border-emerald-400/40 bg-emerald-500/10 text-emerald-100'
  },
  acknowledged: {
    label: 'Onaylandı',
    tone: 'border-indigo-400/40 bg-indigo-500/10 text-indigo-100'
  },
  failed: {
    label: 'Hata',
    tone: 'border-rose-400/40 bg-rose-500/10 text-rose-100'
  },
  pending_assignment: {
    label: 'Beklemede',
    tone: 'border-amber-400/40 bg-amber-500/10 text-amber-100'
  }
};

function getStatusMeta(status) {
  return STATUS_META[status] || {
    label: status,
    tone: 'border-white/20 bg-white/10 text-slate-200'
  };
}

function formatDate(value) {
  if (!value) return '—';
  try {
    return format(new Date(value), 'd MMM yyyy HH:mm', { locale: tr });
  } catch (error) {
    return value;
  }
}

export default function VoiceInbox({ onBack }) {
  const { token, user } = useAuth();
  const { state, actions } = useDashboard();
  const role = user?.role || 'admin';
  const [departments, setDepartments] = useState([]);
  const [selectedDepartment, setSelectedDepartment] = useState('');
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [ackLoading, setAckLoading] = useState(null);
  const [audioLoading, setAudioLoading] = useState(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const audioUrlsRef = useRef({});
  const mountedRef = useRef(true);

  const authHeaders = useMemo(() => {
    const headers = { 'Content-Type': 'application/json' };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    return headers;
  }, [token]);

  useEffect(() => () => {
    mountedRef.current = false;
    Object.values(audioUrlsRef.current).forEach((url) => {
      if (url) URL.revokeObjectURL(url);
    });
  }, []);

  useEffect(() => {
    if (!token) {
      return;
    }
    const fetchDepartments = async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/voice-messages/departments`, { headers: authHeaders });
        const payload = await response.json().catch(() => []);
        if (!response.ok) {
          throw new Error(payload?.error || 'Birim listesi alınamadı.');
        }
        setDepartments(Array.isArray(payload) ? payload : []);
      } catch (err) {
        console.warn('departments fetch failed', err);
      }
    };
    fetchDepartments();
  }, [authHeaders, token]);

  const departmentMap = useMemo(() => {
    return departments.reduce((acc, dept) => {
      acc.set(String(dept.key), dept);
      return acc;
    }, new Map());
  }, [departments]);

  const fetchMessages = useCallback(async () => {
    if (!token) {
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (selectedDepartment) {
        params.set('department', selectedDepartment);
      }
      const query = params.toString() ? `?${params.toString()}` : '';
      const endpoint = role === 'admin' || role === 'supervisor' ? 'voice-messages/inbox' : 'voice-messages/sent';
      const response = await fetch(`${API_BASE_URL}/${endpoint}${query}`, { headers: authHeaders });
      const payload = await response.json().catch(() => []);
      if (!response.ok) {
        throw new Error(payload?.error || 'Ses mesajları alınamadı.');
      }
      if (mountedRef.current) {
        setMessages(Array.isArray(payload) ? payload : []);
      }
    } catch (err) {
      if (mountedRef.current) {
        setError(err.message || 'Ses mesajları alınamadı.');
      }
    } finally {
      if (mountedRef.current) {
        setLoading(false);
      }
    }
  }, [authHeaders, role, selectedDepartment, token]);

  useEffect(() => {
    fetchMessages();
  }, [fetchMessages, refreshTick]);

  // Mark voice message notifications as read when opening inbox
  useEffect(() => {
    if (!state.persistentNotifications || state.persistentNotifications.length === 0) return;
    
    const voiceMessageNotifications = state.persistentNotifications.filter(
      (n) => n.type === 'voice_message' && !n.isRead
    );
    
    voiceMessageNotifications.forEach((notification) => {
      actions.markNotificationRead(notification.id);
    });
  }, []); // Only run on mount

  const handleRefresh = useCallback(() => {
    setRefreshTick((prev) => prev + 1);
  }, []);

  const handleAcknowledge = useCallback(async (message) => {
    if (ackLoading) {
      return;
    }
    setAckLoading(message.id);
    setError(null);
    try {
      const response = await fetch(`${API_BASE_URL}/voice-messages/${message.id}/acknowledge`, {
        method: 'POST',
        headers: authHeaders
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(payload?.error || 'Kayıt onaylanamadı.');
      }
      setMessages((prev) => prev.map((item) => (item.id === message.id ? payload : item)));
    } catch (err) {
      setError(err.message || 'Kayıt onaylanamadı.');
    } finally {
      setAckLoading(null);
    }
  }, [ackLoading, authHeaders]);

  const handleLoadAudio = useCallback(async (message) => {
    if (audioLoading) {
      return;
    }
    if (audioUrlsRef.current[message.id]) {
      return;
    }
    setAudioLoading(message.id);
    setError(null);
    try {
      const response = await fetch(`${API_BASE_URL}/voice-messages/${message.id}/audio`, {
        headers: { Authorization: authHeaders.Authorization }
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        throw new Error(payload?.error || 'Ses kaydı indirilemedi.');
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      if (audioUrlsRef.current[message.id]) {
        URL.revokeObjectURL(audioUrlsRef.current[message.id]);
      }
      audioUrlsRef.current[message.id] = url;
      setMessages((prev) => prev.slice());
    } catch (err) {
      setError(err.message || 'Ses kaydı indirilemedi.');
    } finally {
      setAudioLoading(null);
    }
  }, [audioLoading, authHeaders]);

  const getDepartmentLabel = useCallback((key) => {
    if (!key) return 'Belirtilmedi';
    const meta = departmentMap.get(String(key));
    return meta?.label || `Birim #${key}`;
  }, [departmentMap]);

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

      <div className="relative z-10 mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-10 space-y-8">
        <motion.section
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="glass-section p-6 space-y-6"
        >
          <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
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
              <h1 className="text-3xl font-display text-white">Sesli Talimatlar</h1>
              <p className="text-sm text-slate-300/80">
                Yapay zekâ tarafından çözümlenen talimatları dinleyin, aksiyonları takip edin ve iletilen kayıtları onaylayın.
              </p>
            </div>
            <div className="flex flex-col items-end gap-2 sm:flex-row sm:items-center">
              <label className="flex flex-col text-xs text-slate-300/70">
                <span>Birim Filtresi</span>
                <select
                  value={selectedDepartment}
                  onChange={(event) => setSelectedDepartment(event.target.value)}
                  className="rounded-xl border border-white/10 bg-slate-950/60 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-sky-400"
                >
                  <option value="">Tümü</option>
                  {departments.map((dept) => (
                    <option key={dept.key} value={dept.key}>
                      {dept.label}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                onClick={handleRefresh}
                className="inline-flex items-center gap-2 rounded-full border border-white/15 px-3 py-1 text-xs text-slate-200 transition hover:border-sky-400/60"
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                  <path d="M21 3v6h-6" />
                  <path d="M21 12A9 9 0 1 1 9 3" />
                </svg>
                Yenile
              </button>
            </div>
          </div>

          {(error || loading) && (
            <div
              className={`rounded-2xl border px-4 py-3 text-sm ${
                error
                  ? 'border-rose-400/40 bg-rose-500/10 text-rose-100'
                  : 'border-sky-400/40 bg-sky-500/10 text-sky-100'
              }`}
            >
              {error || 'Kayıtlar yükleniyor...'}
            </div>
          )}

          <div className="space-y-4">
            {messages.map((message) => {
              const statusMeta = getStatusMeta(message.status);
              const audioUrl = audioUrlsRef.current[message.id];
              const analysis = message.analysis || {};
              return (
                <div
                  key={message.id}
                  className="rounded-3xl border border-white/10 bg-slate-900/70 p-5 space-y-4"
                >
                  <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                    <div className="space-y-1">
                      <p className="text-xs uppercase tracking-[0.3em] text-slate-300/70">{getDepartmentLabel(message.departmentKey)}</p>
                      <h2 className="text-lg font-semibold text-white">#{message.id}</h2>
                      <p className="text-xs text-slate-400">Gönderen: {message.submittedBy?.username || 'Başkan'}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[11px] uppercase tracking-[0.3em] ${statusMeta.tone}`}>
                        {statusMeta.label}
                      </span>
                      <span className="text-xs text-slate-400">{formatDate(message.createdAt)}</span>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <p className="text-sm text-slate-100">{message.analysisSummary || 'Özet bulunamadı.'}</p>
                    {Array.isArray(analysis.recommendedActions) && analysis.recommendedActions.length > 0 && (
                      <div className="space-y-2">
                        <p className="text-xs uppercase tracking-[0.3em] text-slate-300/70">Önerilen Aksiyonlar</p>
                        <ul className="list-disc space-y-1 pl-5 text-sm text-slate-200">
                          {analysis.recommendedActions.map((action, index) => (
                            <li key={index}>{action}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {Array.isArray(analysis.tags) && analysis.tags.length > 0 && (
                      <div className="flex flex-wrap gap-2 text-xs text-slate-300/80">
                        {analysis.tags.map((tag, index) => (
                          <span key={index} className="rounded-full border border-white/15 bg-white/5 px-2 py-0.5">{tag}</span>
                        ))}
                      </div>
                    )}
                    {message.transcriptionText && (
                      <details className="rounded-2xl border border-white/10 bg-slate-950/60 p-4 text-sm text-slate-200">
                        <summary className="cursor-pointer text-xs uppercase tracking-[0.3em] text-slate-300/70">Transkripsiyon</summary>
                        <p className="mt-2 whitespace-pre-wrap">{message.transcriptionText}</p>
                      </details>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => handleLoadAudio(message)}
                      disabled={audioLoading === message.id}
                      className="inline-flex items-center gap-2 rounded-full border border-white/15 px-3 py-1 text-xs text-slate-200 transition hover:border-sky-400/60 disabled:opacity-60"
                    >
                      {audioLoading === message.id && (
                        <svg className="h-3.5 w-3.5 animate-spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                          <path d="M21 12a9 9 0 1 1-9-9" />
                          <path d="M21 3v6h-6" />
                        </svg>
                      )}
                      Ses Kaydını Yükle
                    </button>
                    {audioUrl && (
                      <audio controls src={audioUrl} className="max-w-xs" />
                    )}
                    {(message.status === 'completed' || message.status === 'processing') && (
                      <button
                        type="button"
                        onClick={() => handleAcknowledge(message)}
                        disabled={ackLoading === message.id}
                        className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-emerald-500 to-sky-500 px-3 py-1 text-xs font-semibold text-white shadow-glow transition hover:-translate-y-0.5 disabled:opacity-60"
                      >
                        {ackLoading === message.id && (
                          <svg className="h-3.5 w-3.5 animate-spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                            <path d="M21 12a9 9 0 1 1-9-9" />
                            <path d="M21 3v6h-6" />
                          </svg>
                        )}
                        Onayla
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
            {!messages.length && !loading && (
              <div className="rounded-3xl border border-dashed border-white/20 bg-white/5 px-4 py-6 text-center text-sm text-slate-300/70">
                Gösterilecek sesli talimat bulunmuyor.
              </div>
            )}
          </div>
        </motion.section>
      </div>
    </div>
  );
}
