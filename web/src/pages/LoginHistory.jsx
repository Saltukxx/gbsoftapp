import { useState, useEffect, useCallback, useMemo } from 'react';
import { motion } from 'framer-motion';
import { format } from 'date-fns';
import { tr } from 'date-fns/locale';
import { useAuth } from '../hooks/useAuth.jsx';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3002';

function ActivityIcon({ success, eventType }) {
  if (!success) {
    return (
      <div className="h-10 w-10 rounded-full bg-rose-500/20 border border-rose-400/40 flex items-center justify-center">
        <svg className="h-5 w-5 text-rose-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="12" cy="12" r="10" />
          <line x1="15" y1="9" x2="9" y2="15" />
          <line x1="9" y1="9" x2="15" y2="15" />
        </svg>
      </div>
    );
  }

  if (eventType === 'logout') {
    return (
      <div className="h-10 w-10 rounded-full bg-amber-500/20 border border-amber-400/40 flex items-center justify-center">
        <svg className="h-5 w-5 text-amber-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
          <polyline points="16 17 21 12 16 7" />
          <line x1="21" y1="12" x2="9" y2="12" />
        </svg>
      </div>
    );
  }

  return (
    <div className="h-10 w-10 rounded-full bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center">
      <svg className="h-5 w-5 text-emerald-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
        <polyline points="10 17 15 12 10 7" />
        <line x1="15" y1="12" x2="3" y2="12" />
      </svg>
    </div>
  );
}

export default function LoginHistory({ onBack }) {
  const { user, token } = useAuth();
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [limit, setLimit] = useState(50);

  const authHeaders = useMemo(() => {
    const headers = { 'Content-Type': 'application/json' };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    return headers;
  }, [token]);

  const fetchHistory = useCallback(async () => {
    if (!token || !user) return;

    setLoading(true);
    setError(null);

    try {
      const response = await fetch(
        `${API_BASE_URL}/auth/users/${user.id}/login-events?limit=${limit}`,
        { headers: authHeaders }
      );

      if (!response.ok) {
        throw new Error('Giriş geçmişi yüklenemedi');
      }

      const data = await response.json();
      setEvents(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Failed to fetch login history', err);
      setError(err.message || 'Giriş geçmişi yüklenemedi');
    } finally {
      setLoading(false);
    }
  }, [token, user, limit, authHeaders]);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  const getEventLabel = (eventType) => {
    const labels = {
      'login': 'Giriş',
      'logout': 'Çıkış',
      'failed_login': 'Başarısız Giriş'
    };
    return labels[eventType] || eventType;
  };

  const getDeviceInfo = (userAgent) => {
    if (!userAgent) return 'Bilinmeyen Cihaz';
    
    // Simple device detection
    if (userAgent.includes('Mobile')) return '📱 Mobil Cihaz';
    if (userAgent.includes('Tablet')) return '📱 Tablet';
    return '💻 Masaüstü';
  };

  const getBrowserInfo = (userAgent) => {
    if (!userAgent) return 'Bilinmeyen Tarayıcı';
    
    if (userAgent.includes('Chrome')) return 'Chrome';
    if (userAgent.includes('Firefox')) return 'Firefox';
    if (userAgent.includes('Safari')) return 'Safari';
    if (userAgent.includes('Edge')) return 'Edge';
    return 'Diğer';
  };

  const stats = useMemo(() => {
    const total = events.length;
    const successful = events.filter(e => e.success).length;
    const failed = events.filter(e => !e.success).length;
    const logins = events.filter(e => e.eventType === 'login' && e.success).length;
    const logouts = events.filter(e => e.eventType === 'logout').length;

    return { total, successful, failed, logins, logouts };
  }, [events]);

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 p-4 md:p-6">
      {/* Background effects */}
      <div className="fixed inset-0 pointer-events-none">
        <div className="absolute top-0 right-1/4 w-96 h-96 bg-sky-500/10 rounded-full blur-[120px]" />
        <div className="absolute bottom-0 left-1/4 w-96 h-96 bg-purple-500/10 rounded-full blur-[120px]" />
      </div>

      <div className="relative max-w-6xl mx-auto">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-6"
        >
          <button
            onClick={onBack}
            className="group mb-4 inline-flex items-center gap-2 text-slate-400 hover:text-white transition"
          >
            <svg className="h-5 w-5 transition group-hover:-translate-x-1" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M19 12H5M12 19l-7-7 7-7" />
            </svg>
            Geri Dön
          </button>

          <div className="flex items-center gap-4">
            <div className="relative">
              <div className="absolute -inset-3 bg-gradient-to-r from-sky-500/30 to-purple-500/30 rounded-full blur-xl" />
              <div className="relative h-16 w-16 rounded-full bg-gradient-to-br from-sky-400 to-purple-500 flex items-center justify-center text-2xl font-bold text-white">
                <svg className="h-8 w-8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
            </div>
            <div>
              <h1 className="text-3xl font-bold text-white">Giriş Geçmişi</h1>
              <p className="text-slate-400 mt-1">Son {limit} oturum aktivitesi</p>
            </div>
          </div>
        </motion.div>

        {/* Stats Cards */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-6"
        >
          <div className="relative overflow-hidden rounded-xl border border-white/10 bg-slate-900/50 backdrop-blur-xl p-4">
            <div className="absolute inset-0 bg-gradient-to-br from-sky-500/5 to-transparent" />
            <div className="relative">
              <p className="text-xs text-slate-400 mb-1">Toplam</p>
              <p className="text-2xl font-bold text-white">{stats.total}</p>
            </div>
          </div>

          <div className="relative overflow-hidden rounded-xl border border-emerald-400/20 bg-emerald-500/10 backdrop-blur-xl p-4">
            <div className="absolute inset-0 bg-gradient-to-br from-emerald-500/10 to-transparent" />
            <div className="relative">
              <p className="text-xs text-emerald-300 mb-1">Başarılı</p>
              <p className="text-2xl font-bold text-emerald-200">{stats.successful}</p>
            </div>
          </div>

          <div className="relative overflow-hidden rounded-xl border border-rose-400/20 bg-rose-500/10 backdrop-blur-xl p-4">
            <div className="absolute inset-0 bg-gradient-to-br from-rose-500/10 to-transparent" />
            <div className="relative">
              <p className="text-xs text-rose-300 mb-1">Başarısız</p>
              <p className="text-2xl font-bold text-rose-200">{stats.failed}</p>
            </div>
          </div>

          <div className="relative overflow-hidden rounded-xl border border-white/10 bg-slate-900/50 backdrop-blur-xl p-4">
            <div className="absolute inset-0 bg-gradient-to-br from-purple-500/5 to-transparent" />
            <div className="relative">
              <p className="text-xs text-slate-400 mb-1">Giriş</p>
              <p className="text-2xl font-bold text-white">{stats.logins}</p>
            </div>
          </div>

          <div className="relative overflow-hidden rounded-xl border border-white/10 bg-slate-900/50 backdrop-blur-xl p-4">
            <div className="absolute inset-0 bg-gradient-to-br from-amber-500/5 to-transparent" />
            <div className="relative">
              <p className="text-xs text-slate-400 mb-1">Çıkış</p>
              <p className="text-2xl font-bold text-white">{stats.logouts}</p>
            </div>
          </div>
        </motion.div>

        {/* Activity List */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="relative overflow-hidden rounded-2xl border border-white/10 bg-slate-900/50 backdrop-blur-xl"
        >
          <div className="absolute inset-0 bg-gradient-to-br from-purple-500/5 to-sky-500/5" />

          <div className="relative p-6">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-bold text-white">Aktivite Günlüğü</h2>
              
              <div className="flex items-center gap-3">
                <select
                  value={limit}
                  onChange={(e) => setLimit(Number(e.target.value))}
                  className="px-4 py-2 rounded-xl border border-white/10 bg-slate-950/60 text-white text-sm focus:border-sky-400/50 focus:ring-2 focus:ring-sky-400/20 focus:outline-none transition"
                >
                  <option value="20">Son 20</option>
                  <option value="50">Son 50</option>
                  <option value="100">Son 100</option>
                </select>

                <button
                  onClick={fetchHistory}
                  disabled={loading}
                  className="px-4 py-2 rounded-xl border border-white/10 bg-white/5 text-white hover:bg-white/10 transition disabled:opacity-50"
                >
                  <svg className={`h-5 w-5 ${loading ? 'animate-spin' : ''}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M21 12a9 9 0 11-9-9" />
                  </svg>
                </button>
              </div>
            </div>

            {error && (
              <div className="mb-6 p-4 rounded-xl border border-rose-400/40 bg-rose-500/10 text-rose-200">
                {error}
              </div>
            )}

            {loading ? (
              <div className="flex items-center justify-center py-12">
                <div className="h-8 w-8 rounded-full border-2 border-sky-400 border-t-transparent animate-spin" />
              </div>
            ) : events.length === 0 ? (
              <div className="text-center py-12">
                <svg className="h-16 w-16 text-slate-600 mx-auto mb-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <path d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <p className="text-slate-400">Henüz giriş kaydı bulunmuyor</p>
              </div>
            ) : (
              <div className="space-y-3">
                {events.map((event, index) => (
                  <motion.div
                    key={event.id}
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: index * 0.05 }}
                    className="flex items-start gap-4 p-4 rounded-xl border border-white/5 bg-slate-950/30 hover:bg-slate-950/50 transition"
                  >
                    <ActivityIcon success={event.success} eventType={event.eventType} />
                    
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-4 mb-2">
                        <div>
                          <p className={`font-medium ${event.success ? 'text-white' : 'text-rose-300'}`}>
                            {getEventLabel(event.eventType)}
                          </p>
                          <p className="text-xs text-slate-400 mt-0.5">
                            {format(new Date(event.eventAt), 'd MMMM yyyy, HH:mm:ss', { locale: tr })}
                          </p>
                        </div>

                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${
                          event.success 
                            ? 'bg-emerald-500/10 text-emerald-300 border border-emerald-400/20' 
                            : 'bg-rose-500/10 text-rose-300 border border-rose-400/20'
                        }`}>
                          <span className={`h-1.5 w-1.5 rounded-full ${event.success ? 'bg-emerald-400' : 'bg-rose-400'}`} />
                          {event.success ? 'Başarılı' : 'Başarısız'}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500">
                        {event.ipAddress && (
                          <span className="flex items-center gap-1.5">
                            <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                              <circle cx="12" cy="12" r="10" />
                              <line x1="2" y1="12" x2="22" y2="12" />
                              <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
                            </svg>
                            {event.ipAddress}
                          </span>
                        )}

                        {event.userAgent && (
                          <>
                            <span className="flex items-center gap-1.5">
                              {getDeviceInfo(event.userAgent)}
                            </span>
                            <span className="flex items-center gap-1.5">
                              <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <circle cx="12" cy="12" r="10" />
                                <circle cx="12" cy="10" r="3" />
                                <path d="M7 20.662V19a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v1.662" />
                              </svg>
                              {getBrowserInfo(event.userAgent)}
                            </span>
                          </>
                        )}

                        {event.message && (
                          <span className="text-slate-400">• {event.message}</span>
                        )}
                      </div>
                    </div>
                  </motion.div>
                ))}
              </div>
            )}
          </div>
        </motion.div>

        {/* Security Tips */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.4 }}
          className="mt-6 p-6 rounded-xl border border-sky-400/20 bg-sky-500/10"
        >
          <div className="flex items-start gap-4">
            <div className="h-10 w-10 rounded-full bg-sky-500/20 flex items-center justify-center flex-shrink-0">
              <svg className="h-5 w-5 text-sky-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              </svg>
            </div>
            <div>
              <h3 className="text-sm font-semibold text-sky-200 mb-2">Güvenlik İpuçları</h3>
              <ul className="space-y-1 text-xs text-sky-300/80">
                <li>• Tanımadığınız bir IP adresinden giriş görürseniz hemen şifrenizi değiştirin</li>
                <li>• Başarısız giriş denemelerini düzenli olarak kontrol edin</li>
                <li>• Farklı cihazlardan giriş yaptıktan sonra çıkış yapmayı unutmayın</li>
                <li>• Şüpheli aktivite fark ederseniz sistem yöneticisine bildirin</li>
              </ul>
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
}


