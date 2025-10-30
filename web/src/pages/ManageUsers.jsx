import { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { format } from 'date-fns';
import { tr } from 'date-fns/locale';
import { useAuth } from '../hooks/useAuth.jsx';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3002';

function RoleBadge({ role }) {
  const normalized = (role || '').toLowerCase();
  let tone = 'border-amber-400/40 bg-amber-500/15 text-amber-100';
  let label = 'Saha Şefi';
  if (normalized === 'admin') {
    tone = 'border-emerald-400/40 bg-emerald-500/15 text-emerald-100';
    label = 'Admin';
  } else if (normalized === 'mayor') {
    tone = 'border-sky-400/40 bg-sky-500/15 text-sky-100';
    label = 'Başkan';
  }
  return (
    <span className={`inline-flex items-center gap-2 rounded-full border ${tone} px-3 py-1 text-[11px]`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {label}
    </span>
  );
}

function formatTimestamp(value) {
  if (!value) return '—';
  try {
    return format(new Date(value), 'd MMM yyyy HH:mm', { locale: tr });
  } catch (error) {
    return value;
  }
}

export default function ManageUsers({ onBack }) {
  const { token, user } = useAuth();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [form, setForm] = useState(() => ({ username: '', password: '', role: 'supervisor', departmentKey: '' }));
  const [saving, setSaving] = useState(false);
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState(null);
  const [resetUserId, setResetUserId] = useState(null);
  const [resetPassword, setResetPassword] = useState('');
  const [resetSaving, setResetSaving] = useState(false);
  const [departments, setDepartments] = useState([]);
  const [departmentsLoading, setDepartmentsLoading] = useState(false);

  const authHeaders = useMemo(() => {
    const headers = { 'Content-Type': 'application/json' };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    return headers;
  }, [token]);

  const departmentMap = useMemo(() => {
    const map = new Map();
    departments.forEach((dept) => {
      map.set(String(dept.key), dept);
    });
    return map;
  }, [departments]);

  const getDepartmentLabel = useCallback(
    (key) => {
      if (!key) {
        return 'Atanmamış';
      }
      const meta = departmentMap.get(String(key));
      return meta?.label || `Birim #${key}`;
    },
    [departmentMap]
  );

  const fetchUsers = useCallback(async () => {
    if (!token) {
      setUsers([]);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`${API_BASE_URL}/auth/users`, { headers: authHeaders });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(payload?.error || 'Kullanıcı listesi alınamadı.');
      }
      setUsers(Array.isArray(payload) ? payload : []);
    } catch (err) {
      setError(err.message || 'Kullanıcı listesi alınamadı.');
    } finally {
      setLoading(false);
    }
  }, [authHeaders, token]);

  const fetchDepartments = useCallback(async () => {
    if (!token) {
      setDepartments([]);
      return;
    }
    setDepartmentsLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}/voice-messages/departments`, { headers: authHeaders });
      const payload = await response.json().catch(() => []);
      if (!response.ok) {
        throw new Error(payload?.error || 'Birim listesi alınamadı.');
      }
      setDepartments(Array.isArray(payload) ? payload : []);
    } catch (err) {
      console.warn('Birim listesi alınamadı.', err);
    } finally {
      setDepartmentsLoading(false);
    }
  }, [authHeaders, token]);

  const loadHistory = useCallback(async (userId) => {
    if (!token) {
      return;
    }
    setHistoryLoading(true);
    setError(null);
    try {
      const response = await fetch(`${API_BASE_URL}/auth/users/${userId}/login-events?limit=40`, {
        headers: authHeaders
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(payload?.error || 'Giriş kayıtları alınamadı.');
      }
      setSelectedUserId(userId);
      setHistory(Array.isArray(payload) ? payload : []);
    } catch (err) {
      setError(err.message || 'Giriş kayıtları alınamadı.');
    } finally {
      setHistoryLoading(false);
    }
  }, [authHeaders, token]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  useEffect(() => {
    fetchDepartments();
  }, [fetchDepartments]);

  useEffect(() => {
    if (form.role === 'supervisor' && !form.departmentKey && departments.length) {
      setForm((prev) => ({ ...prev, departmentKey: departments[0].key }));
    }
    if (form.role !== 'supervisor' && form.departmentKey) {
      setForm((prev) => ({ ...prev, departmentKey: '' }));
    }
  }, [departments, form.role, form.departmentKey]);

  const handleCreateUser = async (event) => {
    event.preventDefault();
    setError(null);
    setFeedback(null);
    if (!form.username.trim() || !form.password.trim()) {
      setError('Kullanıcı adı ve şifre zorunludur.');
      return;
    }
    if (form.role === 'supervisor' && !form.departmentKey) {
      setError('Saha şefi için birim seçmelisiniz.');
      return;
    }
    setSaving(true);
    try {
      const response = await fetch(`${API_BASE_URL}/auth/users`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          username: form.username.trim(),
          password: form.password.trim(),
          role: form.role,
          departmentKey: form.role === 'supervisor' ? form.departmentKey : null
        })
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(payload?.error || 'Kullanıcı oluşturulamadı.');
      }
      setForm({ username: '', password: '', role: 'supervisor', departmentKey: departments[0]?.key || '' });
      setFeedback('Yeni kullanıcı oluşturuldu.');
      await fetchUsers();
    } catch (err) {
      setError(err.message || 'Kullanıcı oluşturulamadı.');
    } finally {
      setSaving(false);
    }
  };

  const handleOpenReset = (targetId) => {
    setResetUserId(targetId);
    setResetPassword('');
    setFeedback(null);
    setError(null);
  };

  const handleResetPassword = async (event) => {
    event.preventDefault();
    if (!resetUserId) {
      return;
    }
    const trimmed = resetPassword.trim();
    if (trimmed.length < 6) {
      setError('Yeni şifre en az 6 karakter olmalıdır.');
      return;
    }
    setResetSaving(true);
    setError(null);
    setFeedback(null);
    try {
      const response = await fetch(`${API_BASE_URL}/auth/users/${resetUserId}`, {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({ password: trimmed })
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(payload?.error || 'Şifre güncellenemedi.');
      }
      setFeedback('Şifre güncellendi.');
      setResetUserId(null);
      setResetPassword('');
      await fetchUsers();
    } catch (err) {
      setError(err.message || 'Şifre güncellenemedi.');
    } finally {
      setResetSaving(false);
    }
  };

  const handleDeleteUser = async (targetId) => {
    if (!window.confirm('Bu kullanıcıyı silmek istediğinize emin misiniz?')) {
      return;
    }
    setError(null);
    setFeedback(null);
    try {
      const response = await fetch(`${API_BASE_URL}/auth/users/${targetId}`, {
        method: 'DELETE',
        headers: authHeaders
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        throw new Error(payload?.error || 'Kullanıcı silinemedi.');
      }
      if (selectedUserId === targetId) {
        setSelectedUserId(null);
        setHistory([]);
      }
      setFeedback('Kullanıcı silindi.');
      await fetchUsers();
    } catch (err) {
      setError(err.message || 'Kullanıcı silinemedi.');
    }
  };

  const handleUpdateUser = async (targetId, patch, successMessage = 'Kullanıcı güncellendi.') => {
    setError(null);
    setFeedback(null);
    try {
      const response = await fetch(`${API_BASE_URL}/auth/users/${targetId}`, {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify(patch)
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(payload?.error || 'Kullanıcı güncellenemedi.');
      }
      setFeedback(successMessage);
      await fetchUsers();
    } catch (err) {
      setError(err.message || 'Kullanıcı güncellenemedi.');
    }
  };

  const handleChangeRole = async (item, nextRole) => {
    if (item.role === nextRole) {
      return;
    }
    if (nextRole === 'supervisor' && !departments.length) {
      setError('Saha şefi atamak için önce birim tanımlayın.');
      return;
    }
    const patch = { role: nextRole };
    if (nextRole === 'supervisor') {
      const fallback = item.departmentKey || departments[0]?.key;
      if (!fallback) {
        setError('Saha şefi için birim seçmelisiniz.');
        return;
      }
      patch.departmentKey = fallback;
    } else {
      patch.departmentKey = null;
    }
    await handleUpdateUser(item.id, patch, 'Rol güncellendi.');
  };

  const handleChangeDepartment = async (itemId, departmentKey) => {
    if (!departmentKey) {
      setError('Lütfen birim seçin.');
      return;
    }
    await handleUpdateUser(itemId, { departmentKey }, 'Birim güncellendi.');
  };

  const selectedUserHistory = useMemo(
    () =>
      history.map((entry) => ({
        ...entry,
        eventAtLabel: formatTimestamp(entry.eventAt),
        success: entry.success === 1 || entry.success === true
      })),
    [history]
  );

  const isSelf = useCallback((id) => id === user?.id, [user?.id]);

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
              <h1 className="text-3xl font-display text-white">Kullanıcı Hesap Yönetimi</h1>
              <p className="text-sm text-slate-300/80">
                Yetkili kullanıcıların giriş bilgilerini yönetin, kayıt alın ve oturum hareketlerini takip edin.
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-slate-200/90">
              <p>Toplam kullanıcı: {users.length}</p>
              <p className="text-xs text-slate-400">Aktif oturum: {user?.username}</p>
            </div>
          </div>

          {(error || feedback) && (
            <div
              className={`rounded-2xl border px-4 py-3 text-sm ${
                error
                  ? 'border-rose-400/40 bg-rose-500/10 text-rose-100'
                  : 'border-emerald-400/40 bg-emerald-500/10 text-emerald-100'
              }`}
            >
              {error || feedback}
            </div>
          )}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="lg:col-span-2 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-white">Kullanıcılar</h2>
                {loading && (
                  <span className="inline-flex items-center gap-2 text-xs text-slate-400">
                    <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                      <path d="M21 12a9 9 0 1 1-9-9" />
                      <path d="M21 3v6h-6" />
                    </svg>
                    Yükleniyor
                  </span>
                )}
              </div>

              <div className="space-y-3">
                {users.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-2xl border border-white/10 bg-slate-900/70 p-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between"
                  >
                    <div className="flex flex-col gap-1 text-slate-200">
                      <span className="text-base font-semibold text-white">{item.username}</span>
                      <div className="flex items-center gap-3 text-xs text-slate-400">
                        <RoleBadge role={item.role} />
                        {isSelf(item.id) && <span className="rounded-full border border-sky-400/40 bg-sky-500/10 px-2 py-0.5 text-[10px] text-sky-100">Siz</span>}
                      </div>
                      {item.role === 'supervisor' && (
                        <span className="text-xs text-slate-400/80">Birim: {getDepartmentLabel(item.departmentKey)}</span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={item.role}
                        onChange={(event) => handleChangeRole(item, event.target.value)}
                        className="rounded-xl border border-white/10 bg-slate-950/60 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-sky-400"
                      >
                        <option value="supervisor">Saha Şefi</option>
                        <option value="admin">Admin</option>
                        <option value="mayor">Başkan</option>
                      </select>
                      {item.role === 'supervisor' && (
                        <select
                          value={item.departmentKey || ''}
                          onChange={(event) => handleChangeDepartment(item.id, event.target.value)}
                          disabled={departmentsLoading || !departments.length}
                          className="rounded-xl border border-white/10 bg-slate-950/60 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-sky-400 disabled:opacity-60"
                        >
                          {!item.departmentKey && <option value="">Birim seçin</option>}
                          {departments.map((dept) => (
                            <option key={dept.key} value={dept.key}>
                              {dept.label}
                            </option>
                          ))}
                        </select>
                      )}
                      <button
                        type="button"
                        onClick={() => loadHistory(item.id)}
                        className="rounded-xl border border-white/15 px-3 py-2 text-sm text-white hover:border-sky-400/60"
                      >
                        Giriş Kayıtları
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenReset(item.id)}
                        className="rounded-xl border border-white/15 px-3 py-2 text-sm text-white hover:border-amber-400/60"
                      >
                        Şifre Sıfırla
                      </button>
                      <button
                        type="button"
                        disabled={isSelf(item.id)}
                        onClick={() => handleDeleteUser(item.id)}
                        className="rounded-xl border border-white/15 px-3 py-2 text-sm text-rose-100 hover:border-rose-400/60 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        Sil
                      </button>
                    </div>
                  </div>
                ))}
                {!users.length && !loading && (
                  <div className="rounded-2xl border border-dashed border-white/15 bg-white/5 px-4 py-6 text-center text-sm text-slate-300/70">
                    Henüz kullanıcı bulunmuyor. İlk ekibi oluşturmak için sağdaki formu kullanın.
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-5">
              <div className="rounded-3xl border border-white/10 bg-slate-900/70 p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] uppercase tracking-[0.3em] text-slate-300/70">Yeni Kullanıcı</p>
                  {saving && (
                    <span className="inline-flex items-center gap-2 text-xs text-slate-400">
                      <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                        <path d="M21 12a9 9 0 1 1-9-9" />
                        <path d="M21 3v6h-6" />
                      </svg>
                      Kaydediliyor
                    </span>
                  )}
                </div>
                <form onSubmit={handleCreateUser} className="space-y-4">
                  <label className="flex flex-col gap-2 text-sm text-slate-200">
                    <span>Kullanıcı Adı</span>
                    <input
                      type="text"
                      value={form.username}
                      onChange={(event) => setForm((prev) => ({ ...prev, username: event.target.value }))}
                      className="rounded-xl border border-white/10 bg-slate-950/60 px-4 py-2 focus:outline-none focus:ring-2 focus:ring-sky-400"
                      placeholder="ör. temizlik.admin"
                      required
                    />
                  </label>
                  <label className="flex flex-col gap-2 text-sm text-slate-200">
                    <span>Geçici Şifre</span>
                    <input
                      type="password"
                      value={form.password}
                      onChange={(event) => setForm((prev) => ({ ...prev, password: event.target.value }))}
                      className="rounded-xl border border-white/10 bg-slate-950/60 px-4 py-2 focus:outline-none focus:ring-2 focus:ring-sky-400"
                      placeholder="en az 6 karakter"
                      required
                    />
                  </label>
                <label className="flex flex-col gap-2 text-sm text-slate-200">
                  <span>Rol</span>
                  <select
                    value={form.role}
                    onChange={(event) => {
                      const nextRole = event.target.value;
                      setForm((prev) => ({
                        ...prev,
                        role: nextRole,
                        departmentKey:
                          nextRole === 'supervisor'
                            ? (prev.departmentKey || departments[0]?.key || '')
                            : ''
                      }));
                    }}
                    className="rounded-xl border border-white/10 bg-slate-950/60 px-4 py-2 focus:outline-none focus:ring-2 focus:ring-sky-400"
                  >
                    <option value="supervisor">Saha Şefi</option>
                    <option value="admin">Admin</option>
                    <option value="mayor">Başkan</option>
                  </select>
                </label>
                {form.role === 'supervisor' && (
                  <label className="flex flex-col gap-2 text-sm text-slate-200">
                    <span>Birim</span>
                    <select
                      value={form.departmentKey}
                      onChange={(event) => setForm((prev) => ({ ...prev, departmentKey: event.target.value }))}
                      disabled={departmentsLoading || !departments.length}
                      className="rounded-xl border border-white/10 bg-slate-950/60 px-4 py-2 focus:outline-none focus:ring-2 focus:ring-sky-400 disabled:opacity-60"
                    >
                      {!departments.length && <option value="">Birim bulunamadı</option>}
                      {departments.map((dept) => (
                        <option key={dept.key} value={dept.key}>
                          {dept.label}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                  <button
                    type="submit"
                    disabled={saving}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-sky-500 px-4 py-2 text-sm font-semibold text-white shadow-glow transition hover:-translate-y-0.5 disabled:opacity-60"
                  >
                    {saving && (
                      <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                        <path d="M21 12a9 9 0 1 1-9-9" />
                        <path d="M21 3v6h-6" />
                      </svg>
                    )}
                    Kullanıcı Oluştur
                  </button>
                </form>
              </div>

              {resetUserId != null && (
                <div className="rounded-3xl border border-white/10 bg-slate-900/70 p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <p className="text-[11px] uppercase tracking-[0.3em] text-slate-300/70">Şifre Sıfırla</p>
                    <button
                      type="button"
                      className="text-xs text-slate-400 hover:text-white"
                      onClick={() => setResetUserId(null)}
                    >
                      İptal
                    </button>
                  </div>
                  <form onSubmit={handleResetPassword} className="space-y-4">
                    <label className="flex flex-col gap-2 text-sm text-slate-200">
                      <span>Yeni Şifre</span>
                      <input
                        type="password"
                        value={resetPassword}
                        onChange={(event) => setResetPassword(event.target.value)}
                        className="rounded-xl border border-white/10 bg-slate-950/60 px-4 py-2 focus:outline-none focus:ring-2 focus:ring-sky-400"
                        placeholder="en az 6 karakter"
                        required
                      />
                    </label>
                    <button
                      type="submit"
                      disabled={resetSaving}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-rose-500 px-4 py-2 text-sm font-semibold text-white shadow-glow transition hover:-translate-y-0.5 disabled:opacity-60"
                    >
                      {resetSaving && (
                        <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                          <path d="M21 12a9 9 0 1 1-9-9" />
                          <path d="M21 3v6h-6" />
                        </svg>
                      )}
                      Şifreyi Güncelle
                    </button>
                  </form>
                </div>
              )}

              {selectedUserId && (
                <div className="rounded-3xl border border-white/10 bg-slate-900/70 p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <p className="text-[11px] uppercase tracking-[0.3em] text-slate-300/70">Giriş Kayıtları</p>
                    <button
                      type="button"
                      className="text-xs text-slate-400 hover:text-white"
                      onClick={() => {
                        setSelectedUserId(null);
                        setHistory([]);
                      }}
                    >
                      Kapat
                    </button>
                  </div>
                  {historyLoading ? (
                    <div className="flex items-center gap-2 text-xs text-slate-400">
                      <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                        <path d="M21 12a9 9 0 1 1-9-9" />
                        <path d="M21 3v6h-6" />
                      </svg>
                      Yükleniyor
                    </div>
                  ) : selectedUserHistory.length ? (
                    <ul className="space-y-3 text-sm text-slate-200">
                      {selectedUserHistory.map((event) => (
                        <li
                          key={event.id}
                          className="rounded-2xl border border-white/10 bg-slate-950/60 px-3 py-2 flex items-center justify-between gap-3"
                        >
                          <div className="flex flex-col">
                            <span className="text-xs uppercase tracking-[0.2em] text-slate-400">
                              {event.eventType}
                            </span>
                            <span className="text-sm text-white">{event.eventAtLabel}</span>
                          </div>
                          <span
                            className={`text-xs ${
                              event.success ? 'text-emerald-300' : 'text-rose-300'
                            }`}
                          >
                            {event.success ? 'Başarılı' : 'Başarısız'}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-slate-300/70">Henüz kayıt bulunmuyor.</p>
                  )}
                </div>
              )}
            </div>
          </div>
        </motion.section>
      </div>
    </div>
  );
}
