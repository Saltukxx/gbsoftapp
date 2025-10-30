import { useState, useCallback, useRef } from 'react';
import { motion } from 'framer-motion';
import { useAuth } from '../hooks/useAuth.jsx';
import { useRoute } from '../hooks/useRoute.jsx';
import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3002';

function InputField({ label, name, value, onChange, type = 'text', placeholder, disabled = false }) {
  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium text-slate-200">
        {label}
      </label>
      <input
        type={type}
        name={name}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        disabled={disabled}
        className={`w-full rounded-xl border ${
          disabled 
            ? 'border-white/5 bg-slate-900/50 text-slate-500 cursor-not-allowed' 
            : 'border-white/10 bg-slate-900/70 text-white placeholder-slate-500 focus:border-sky-400/50 focus:ring-2 focus:ring-sky-400/20'
        } px-4 py-3 text-sm transition focus:outline-none`}
      />
    </div>
  );
}

function ActionButton({ children, onClick, disabled, loading, variant = 'primary', type = 'button' }) {
  const variants = {
    primary: 'bg-gradient-to-r from-sky-500 via-indigo-500 to-purple-500 text-white shadow-[0_0_30px_rgba(56,189,248,0.4)] hover:shadow-[0_0_40px_rgba(56,189,248,0.6)]',
    secondary: 'border border-white/15 bg-white/5 text-slate-200 hover:bg-white/10',
    success: 'bg-gradient-to-r from-emerald-500 to-teal-500 text-white shadow-[0_0_30px_rgba(16,185,129,0.4)]'
  };

  return (
    <motion.button
      type={type}
      onClick={onClick}
      disabled={disabled || loading}
      whileHover={{ scale: disabled ? 1 : 1.02 }}
      whileTap={{ scale: disabled ? 1 : 0.98 }}
      className={`inline-flex items-center justify-center gap-2 rounded-xl px-6 py-3 text-sm font-semibold transition disabled:opacity-50 disabled:cursor-not-allowed ${variants[variant]}`}
    >
      {loading && (
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ repeat: Infinity, duration: 1, ease: 'linear' }}
          className="h-4 w-4 rounded-full border-2 border-current border-t-transparent"
        />
      )}
      {children}
    </motion.button>
  );
}

export default function UserProfile({ onBack }) {
  const { user, token, hydrateSession } = useAuth();
  const { navigate } = useRoute();
  const [formData, setFormData] = useState({
    fullName: user?.fullName || '',
    email: user?.email || '',
    phone: user?.phone || ''
  });
  const [avatarPreview, setAvatarPreview] = useState(
    user?.avatarUrl ? `${API_BASE_URL}${user.avatarUrl}` : null
  );
  const [selectedFile, setSelectedFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [message, setMessage] = useState(null);
  const fileInputRef = useRef(null);

  const handleChange = useCallback((e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  }, []);

  const handleFileSelect = useCallback((e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file type
    if (!file.type.startsWith('image/')) {
      setMessage({ type: 'error', text: 'Lütfen bir resim dosyası seçin' });
      return;
    }

    // Validate file size (5MB)
    if (file.size > 5 * 1024 * 1024) {
      setMessage({ type: 'error', text: 'Resim boyutu 5MB\'dan küçük olmalıdır' });
      return;
    }

    setSelectedFile(file);

    // Create preview
    const reader = new FileReader();
    reader.onload = (e) => {
      setAvatarPreview(e.target.result);
    };
    reader.readAsDataURL(file);
  }, []);

  const handleAvatarUpload = useCallback(async () => {
    if (!selectedFile || !token) return;

    setUploadingAvatar(true);
    setMessage(null);

    try {
      const reader = new FileReader();
      reader.onload = async (e) => {
        const base64Data = e.target.result;
        
        const response = await axios.post(
          `${API_BASE_URL}/profile/avatar`,
          {
            imageBase64: base64Data,
            imageMimeType: selectedFile.type
          },
          {
            headers: {
              'Authorization': `Bearer ${token}`,
              'Content-Type': 'application/json'
            }
          }
        );

        // Update user session with new avatar URL
        const updatedUser = { ...user, avatarUrl: response.data.avatarUrl };
        hydrateSession(token, updatedUser);

        setMessage({ type: 'success', text: 'Avatar başarıyla güncellendi!' });
        setSelectedFile(null);
      };
      
      reader.readAsDataURL(selectedFile);
    } catch (error) {
      console.error('Avatar upload failed', error);
      setMessage({ 
        type: 'error', 
        text: error.response?.data?.error || 'Avatar yüklenemedi' 
      });
    } finally {
      setUploadingAvatar(false);
    }
  }, [selectedFile, token, user, hydrateSession]);

  const handleSubmit = useCallback(async (e) => {
    e.preventDefault();
    if (!token) return;

    setLoading(true);
    setMessage(null);

    try {
      const response = await axios.patch(
        `${API_BASE_URL}/auth/profile`,
        formData,
        {
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          }
        }
      );

      // Update user session with new data
      hydrateSession(token, response.data);

      setMessage({ type: 'success', text: 'Profil başarıyla güncellendi!' });
    } catch (error) {
      console.error('Profile update failed', error);
      setMessage({ 
        type: 'error', 
        text: error.response?.data?.error || 'Profil güncellenemedi' 
      });
    } finally {
      setLoading(false);
    }
  }, [formData, token, hydrateSession]);

  const getRoleLabel = (role) => {
    const labels = {
      'admin': 'Yönetici',
      'supervisor': 'Şef',
      'mayor': 'Başkan'
    };
    return labels[role] || role;
  };

  const getRoleTone = (role) => {
    const tones = {
      'admin': 'from-emerald-500/20 to-teal-500/20 border-emerald-400/40',
      'supervisor': 'from-rose-500/20 to-pink-500/20 border-rose-400/40',
      'mayor': 'from-sky-500/20 to-indigo-500/20 border-sky-400/40'
    };
    return tones[role] || 'from-slate-500/20 to-slate-600/20 border-slate-400/40';
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 p-4 md:p-6">
      {/* Background effects */}
      <div className="fixed inset-0 pointer-events-none">
        <div className="absolute top-0 left-1/4 w-96 h-96 bg-sky-500/10 rounded-full blur-[120px]" />
        <div className="absolute bottom-0 right-1/4 w-96 h-96 bg-purple-500/10 rounded-full blur-[120px]" />
      </div>

      <div className="relative max-w-5xl mx-auto">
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
                {user?.fullName?.charAt(0)?.toUpperCase() || user?.username?.charAt(0)?.toUpperCase() || '?'}
              </div>
            </div>
            <div>
              <h1 className="text-3xl font-bold text-white">Profil Ayarları</h1>
              <p className="text-slate-400 mt-1">Profil bilgilerinizi ve avatar'ınızı yönetin</p>
            </div>
          </div>
        </motion.div>

        {/* Message Alert */}
        {message && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className={`mb-6 rounded-xl border p-4 ${
              message.type === 'success' 
                ? 'border-emerald-400/40 bg-emerald-500/10 text-emerald-200' 
                : 'border-rose-400/40 bg-rose-500/10 text-rose-200'
            }`}
          >
            <div className="flex items-center gap-3">
              {message.type === 'success' ? (
                <svg className="h-5 w-5 flex-shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              ) : (
                <svg className="h-5 w-5 flex-shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
              )}
              <span className="text-sm font-medium">{message.text}</span>
            </div>
          </motion.div>
        )}

        <div className="grid gap-6 lg:grid-cols-3">
          {/* Avatar Section */}
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.1 }}
            className="lg:col-span-1"
          >
            <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-slate-900/50 backdrop-blur-xl p-6">
              <div className="absolute inset-0 bg-gradient-to-br from-sky-500/5 to-purple-500/5" />
              
              <div className="relative space-y-6">
                <div className="flex flex-col items-center">
                  <div className="relative group">
                    <div className="absolute -inset-4 bg-gradient-to-r from-sky-400/20 to-purple-500/20 rounded-full blur-2xl group-hover:blur-3xl transition" />
                    <div className="relative h-40 w-40 rounded-full overflow-hidden border-4 border-white/10 bg-gradient-to-br from-sky-500 to-purple-500">
                      {avatarPreview ? (
                        <img src={avatarPreview} alt="Avatar" className="h-full w-full object-cover" />
                      ) : (
                        <div className="h-full w-full flex items-center justify-center text-6xl font-bold text-white">
                          {user?.fullName?.charAt(0)?.toUpperCase() || user?.username?.charAt(0)?.toUpperCase() || '?'}
                        </div>
                      )}
                    </div>
                  </div>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleFileSelect}
                    className="hidden"
                  />

                  <div className="mt-6 w-full space-y-3">
                    <ActionButton
                      variant="secondary"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M17 8l-5-5-5 5M12 3v12" />
                      </svg>
                      Fotoğraf Seç
                    </ActionButton>
                    
                    {selectedFile && (
                      <ActionButton
                        variant="success"
                        onClick={handleAvatarUpload}
                        disabled={uploadingAvatar}
                        loading={uploadingAvatar}
                      >
                        <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                        Fotoğrafı Yükle
                      </ActionButton>
                    )}
                  </div>
                </div>

                {/* User Info Badge */}
                <div className={`rounded-xl border bg-gradient-to-br ${getRoleTone(user?.role)} p-4`}>
                  <div className="space-y-2 text-center">
                    <div className="text-sm text-slate-400">Kullanıcı Rolü</div>
                    <div className="text-2xl font-bold text-white">{getRoleLabel(user?.role)}</div>
                    {user?.departmentKey && (
                      <div className="text-xs text-slate-400 mt-2">
                        Departman: {user.departmentKey}
                      </div>
                    )}
                  </div>
                </div>

                {/* Quick Actions */}
                <div className="space-y-2 pt-4 border-t border-white/5">
                  <button
                    onClick={() => navigate('/login-history')}
                    className="w-full flex items-center justify-between px-4 py-3 rounded-xl border border-white/10 bg-slate-950/30 hover:bg-slate-950/50 text-left transition group"
                  >
                    <div className="flex items-center gap-3">
                      <svg className="h-5 w-5 text-slate-400 group-hover:text-sky-400 transition" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                      <div>
                        <div className="text-sm font-medium text-white">Giriş Geçmişi</div>
                        <div className="text-xs text-slate-400">Aktivite kayıtlarını görüntüle</div>
                      </div>
                    </div>
                    <svg className="h-5 w-5 text-slate-500 group-hover:translate-x-1 transition" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <polyline points="9 18 15 12 9 6" />
                    </svg>
                  </button>

                  <button
                    onClick={() => navigate('/change-password')}
                    className="w-full flex items-center justify-between px-4 py-3 rounded-xl border border-white/10 bg-slate-950/30 hover:bg-slate-950/50 text-left transition group"
                  >
                    <div className="flex items-center gap-3">
                      <svg className="h-5 w-5 text-slate-400 group-hover:text-amber-400 transition" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                        <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                      </svg>
                      <div>
                        <div className="text-sm font-medium text-white">Şifre Değiştir</div>
                        <div className="text-xs text-slate-400">Güvenliğiniz için düzenli değiştirin</div>
                      </div>
                    </div>
                    <svg className="h-5 w-5 text-slate-500 group-hover:translate-x-1 transition" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <polyline points="9 18 15 12 9 6" />
                    </svg>
                  </button>
                </div>
              </div>
            </div>
          </motion.div>

          {/* Profile Form */}
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.2 }}
            className="lg:col-span-2"
          >
            <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-slate-900/50 backdrop-blur-xl p-6 md:p-8">
              <div className="absolute inset-0 bg-gradient-to-br from-purple-500/5 to-sky-500/5" />
              
              <div className="relative">
                <h2 className="text-xl font-bold text-white mb-6">Profil Bilgileri</h2>
                
                <form onSubmit={handleSubmit} className="space-y-6">
                  {/* Read-only fields */}
                  <div className="grid gap-6 md:grid-cols-2">
                    <InputField
                      label="Kullanıcı Adı"
                      name="username"
                      value={user?.username || ''}
                      disabled
                      placeholder="Kullanıcı adı"
                    />
                    
                    <InputField
                      label="Rol"
                      name="role"
                      value={getRoleLabel(user?.role)}
                      disabled
                      placeholder="Rol"
                    />
                  </div>

                  <div className="h-px bg-gradient-to-r from-transparent via-white/10 to-transparent" />

                  {/* Editable fields */}
                  <div className="space-y-6">
                    <InputField
                      label="Tam Ad"
                      name="fullName"
                      value={formData.fullName}
                      onChange={handleChange}
                      placeholder="Adınız Soyadınız"
                    />

                    <div className="grid gap-6 md:grid-cols-2">
                      <InputField
                        label="E-posta"
                        name="email"
                        type="email"
                        value={formData.email}
                        onChange={handleChange}
                        placeholder="ornek@email.com"
                      />

                      <InputField
                        label="Telefon"
                        name="phone"
                        type="tel"
                        value={formData.phone}
                        onChange={handleChange}
                        placeholder="+90 5XX XXX XX XX"
                      />
                    </div>
                  </div>

                  {/* Form Actions */}
                  <div className="flex flex-col sm:flex-row gap-3 pt-4">
                    <ActionButton
                      type="button"
                      variant="secondary"
                      onClick={onBack}
                    >
                      <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M6 18L18 6M6 6l12 12" />
                      </svg>
                      İptal
                    </ActionButton>
                    
                    <ActionButton
                      type="submit"
                      variant="primary"
                      disabled={loading}
                      loading={loading}
                    >
                      <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                      Değişiklikleri Kaydet
                    </ActionButton>
                  </div>
                </form>

                {/* Additional Info */}
                <div className="mt-8 pt-6 border-t border-white/5">
                  <div className="flex items-start gap-3 text-xs text-slate-400">
                    <svg className="h-5 w-5 flex-shrink-0 text-sky-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <circle cx="12" cy="12" r="10" />
                      <path d="M12 16v-4M12 8h.01" />
                    </svg>
                    <div className="space-y-1">
                      <p>Kullanıcı adı ve rol sistem yöneticisi tarafından değiştirilebilir.</p>
                      <p>Avatar fotoğrafları maksimum 5MB boyutunda olmalıdır.</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </div>
  );
}
