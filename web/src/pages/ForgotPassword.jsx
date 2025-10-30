import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useRoute } from '../hooks/useRoute.jsx';
import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3002';

export default function ForgotPassword() {
  const { navigate } = useRoute();
  const [username, setUsername] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState(null);
  const [resetToken, setResetToken] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!username.trim()) {
      setMessage({ type: 'error', text: 'Kullanıcı adı gerekli' });
      return;
    }

    setLoading(true);
    setMessage(null);
    setResetToken(null);

    try {
      const response = await axios.post(`${API_BASE_URL}/auth/forgot-password`, {
        username: username.trim()
      });

      setMessage({ 
        type: 'success', 
        text: 'Şifre sıfırlama talebi oluşturuldu!' 
      });
      
      // In production, this token would be sent via email
      // For now, we show it to the user
      setResetToken(response.data.resetToken);
    } catch (err) {
      console.error('Forgot password failed:', err);
      const errorMsg = err.response?.data?.error || 'Bir hata oluştu. Lütfen tekrar deneyin.';
      setMessage({ type: 'error', text: errorMsg });
    } finally {
      setLoading(false);
    }
  };

  const handleCopyToken = () => {
    navigator.clipboard.writeText(resetToken);
    setMessage({ type: 'success', text: 'Token kopyalandı!' });
  };

  return (
    <div className="relative min-h-screen flex items-center justify-center overflow-hidden bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950">
      {/* Animated background effects */}
      <div className="absolute inset-0 pointer-events-none">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 0.4 }}
          transition={{ duration: 2 }}
          className="absolute top-0 left-1/4 w-96 h-96 bg-purple-500/20 rounded-full blur-[120px]"
        />
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 0.3 }}
          transition={{ duration: 2, delay: 0.5 }}
          className="absolute bottom-0 right-1/4 w-96 h-96 bg-rose-500/20 rounded-full blur-[120px]"
        />
      </div>

      <div className="relative z-10 w-full max-w-md px-6">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="relative overflow-hidden rounded-3xl border border-white/10 bg-slate-900/50 backdrop-blur-xl p-8 shadow-2xl"
        >
          {/* Gradient overlay */}
          <div className="absolute inset-0 bg-gradient-to-br from-purple-500/5 to-rose-500/5" />

          <div className="relative space-y-6">
            {/* Back Button */}
            <button
              onClick={() => navigate('/login')}
              className="group inline-flex items-center gap-2 text-slate-400 hover:text-white transition"
            >
              <svg className="h-4 w-4 transition group-hover:-translate-x-1" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M19 12H5M12 19l-7-7 7-7" />
              </svg>
              Giriş sayfasına dön
            </button>

            {/* Header */}
            <div className="text-center space-y-3">
              <motion.div
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ delay: 0.2, duration: 0.5 }}
                className="flex justify-center"
              >
                <div className="relative">
                  <div className="absolute -inset-4 bg-gradient-to-r from-purple-400/20 to-rose-500/20 rounded-full blur-2xl" />
                  <div className="relative h-20 w-20 rounded-full bg-gradient-to-br from-purple-400 to-rose-500 flex items-center justify-center">
                    <svg className="h-10 w-10 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                      <path d="M9 12l2 2 4-4" />
                    </svg>
                  </div>
                </div>
              </motion.div>

              <div>
                <h1 className="text-2xl font-bold text-white">Şifremi Unuttum</h1>
                <p className="text-sm text-slate-400 mt-2">
                  Kullanıcı adınızı girin, şifre sıfırlama talimatlarını göndereceğiz.
                </p>
              </div>
            </div>

            {/* Form */}
            {!resetToken ? (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-200 mb-2">
                    Kullanıcı Adı
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                      <svg className="h-5 w-5 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                        <circle cx="12" cy="7" r="4" />
                      </svg>
                    </div>
                    <input
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      className="w-full pl-10 pr-4 py-3 rounded-xl border border-white/10 bg-slate-950/60 text-white placeholder-slate-500 focus:border-purple-400/50 focus:ring-2 focus:ring-purple-400/20 focus:outline-none transition"
                      placeholder="Kullanıcı adınızı girin"
                      disabled={loading}
                      required
                    />
                  </div>
                </div>

                {/* Message Display */}
                <AnimatePresence>
                  {message && !resetToken && (
                    <motion.div
                      initial={{ opacity: 0, y: -10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      className={`rounded-xl border p-3 flex items-start gap-3 ${
                        message.type === 'success' 
                          ? 'bg-emerald-500/10 border-emerald-400/40' 
                          : 'bg-rose-500/10 border-rose-400/40'
                      }`}
                    >
                      {message.type === 'success' ? (
                        <svg className="h-5 w-5 text-emerald-400 flex-shrink-0 mt-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                      ) : (
                        <svg className="h-5 w-5 text-rose-400 flex-shrink-0 mt-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <circle cx="12" cy="12" r="10" />
                          <line x1="12" y1="8" x2="12" y2="12" />
                          <line x1="12" y1="16" x2="12.01" y2="16" />
                        </svg>
                      )}
                      <p className={`text-sm flex-1 ${
                        message.type === 'success' ? 'text-emerald-200' : 'text-rose-200'
                      }`}>
                        {message.text}
                      </p>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Submit Button */}
                <motion.button
                  type="submit"
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  disabled={loading}
                  className="w-full relative group overflow-hidden rounded-xl bg-gradient-to-r from-purple-500 via-rose-500 to-rose-600 px-6 py-3 text-sm font-semibold text-white shadow-[0_0_30px_rgba(168,85,247,0.4)] transition hover:shadow-[0_0_40px_rgba(168,85,247,0.6)] disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  <div className="relative flex items-center justify-center gap-2">
                    {loading ? (
                      <>
                        <motion.div
                          animate={{ rotate: 360 }}
                          transition={{ repeat: Infinity, duration: 1, ease: 'linear' }}
                          className="h-5 w-5 rounded-full border-2 border-white border-t-transparent"
                        />
                        <span>Gönderiliyor...</span>
                      </>
                    ) : (
                      <>
                        <span>Sıfırlama Talebi Gönder</span>
                        <svg className="h-5 w-5 transition group-hover:translate-x-1" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <line x1="5" y1="12" x2="19" y2="12" />
                          <polyline points="12 5 19 12 12 19" />
                        </svg>
                      </>
                    )}
                  </div>
                </motion.button>
              </form>
            ) : (
              /* Reset Token Display */
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="space-y-4"
              >
                <div className="p-4 rounded-xl border border-emerald-400/40 bg-emerald-500/10">
                  <div className="flex items-start gap-3 mb-3">
                    <svg className="h-5 w-5 text-emerald-400 flex-shrink-0 mt-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    <div className="flex-1">
                      <p className="text-sm font-medium text-emerald-200 mb-2">
                        Şifre sıfırlama token'ınız:
                      </p>
                      <div className="relative">
                        <code className="block p-3 rounded-lg bg-slate-950/60 text-emerald-300 text-xs font-mono break-all">
                          {resetToken}
                        </code>
                        <button
                          onClick={handleCopyToken}
                          className="absolute top-2 right-2 p-1.5 rounded bg-emerald-500/20 hover:bg-emerald-500/30 transition"
                          title="Kopyala"
                        >
                          <svg className="h-4 w-4 text-emerald-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                          </svg>
                        </button>
                      </div>
                    </div>
                  </div>
                  <p className="text-xs text-emerald-300/80">
                    Bu token 1 saat geçerlidir. Şifrenizi sıfırlamak için aşağıdaki butona tıklayın.
                  </p>
                </div>

                <button
                  onClick={() => navigate(`/reset-password?token=${resetToken}`)}
                  className="w-full rounded-xl bg-gradient-to-r from-purple-500 to-rose-500 px-6 py-3 text-sm font-semibold text-white shadow-lg transition hover:shadow-purple-500/30"
                >
                  Şifremi Sıfırla
                </button>

                <div className="pt-4 border-t border-white/5 text-center">
                  <p className="text-xs text-slate-400 mb-2">
                    ⚠️ Üretim ortamında bu token e-posta ile gönderilecektir.
                  </p>
                </div>
              </motion.div>
            )}

            {/* Footer Info */}
            <div className="pt-6 border-t border-white/5 text-center space-y-2">
              <p className="text-xs text-slate-400">
                Şifrenizi hatırladınız mı?{' '}
                <button
                  onClick={() => navigate('/login')}
                  className="text-purple-400 hover:text-purple-300 font-medium transition"
                >
                  Giriş Yapın
                </button>
              </p>
              <p className="text-xs text-slate-500">
                Yardım için sistem yöneticinize başvurun.
              </p>
            </div>
          </div>
        </motion.div>

        {/* Security Notice */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.8 }}
          className="mt-6 text-center"
        >
          <div className="inline-flex items-center gap-2 text-xs text-slate-500">
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
            </svg>
            <span>Güvenli Bağlantı</span>
          </div>
        </motion.div>
      </div>
    </div>
  );
}


