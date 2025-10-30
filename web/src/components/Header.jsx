import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { format } from 'date-fns';
import { tr } from 'date-fns/locale';
import { useAuth } from '../hooks/useAuth.jsx';
import { useDashboard } from '../hooks/useDashboardData.jsx';

function Badge({ children, icon, tone = 'border-white/10 bg-white/5 text-slate-300/80' }) {
  return (
    <span className={`inline-flex items-center gap-2 rounded-full border ${tone} px-3 py-1 text-xs`}> 
      {icon}
      {children}
    </span>
  );
}

function ActionButton({ children, onClick, tone }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition hover:-translate-y-0.5 ${tone}`}
    >
      {children}
    </button>
  );
}

export default function Header({
  lastUpdated,
  isRefreshing,
  onRefresh,
  currentDate,
  onDateChange,
  onOpenPlanner,
  onOpenFleet,
  onOpenAddWorker,
  onOpenVehicleIssues,
  onOpenRegionConfig,
  onOpenUserAdmin,
  onOpenVoiceInbox,
  onOpenVoiceCommands
}) {
  const { user, logout } = useAuth();
  const { state, actions } = useDashboard();
  const readableDate = format(new Date(currentDate), 'd MMMM yyyy, EEEE', { locale: tr });
  const updatedText = lastUpdated
    ? `Son güncelleme ${format(lastUpdated, 'HH:mm:ss', { locale: tr })}`
    : 'Veri bekleniyor';

  const [clock, setClock] = useState(() => format(new Date(), 'HH:mm:ss'));
  useEffect(() => {
    const timer = setInterval(() => {
      setClock(format(new Date(), 'HH:mm:ss'));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);
  const [notificationOpen, setNotificationOpen] = useState(false);
  const notificationRef = useRef(null);
  
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (!menuRef.current) return;
      if (!menuRef.current.contains(event.target)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (!notificationRef.current) return;
      if (!notificationRef.current.contains(event.target)) {
        setNotificationOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleNotificationClick = () => {
    if (!notificationOpen) {
      actions.fetchNotifications();
    }
    setNotificationOpen(!notificationOpen);
  };

  const handleNotificationItemClick = (notification) => {
    actions.markNotificationRead(notification.id);
    setNotificationOpen(false);
    if (onOpenVoiceInbox) {
      onOpenVoiceInbox();
    }
  };

  const handleMarkAllRead = () => {
    actions.markAllNotificationsRead();
  };

  const roleMeta = useMemo(() => {
    if (user?.role === 'supervisor') {
      return {
        label: 'Şef',
        tone: 'border-rose-400/40 bg-rose-500/15 text-rose-100',
        icon: (
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
            <path d="M12 3l3 7h7l-5.5 4.1L18 21l-6-3.6L6 21l1.5-6.9L2 10h7z" />
          </svg>
        )
      };
    }
    if (user?.role === 'mayor') {
      return {
        label: 'Başkan',
        tone: 'border-sky-400/40 bg-sky-500/15 text-sky-100',
        icon: (
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
            <path d="M4 21h16" />
            <path d="M12 3 6 7v6l6 4 6-4V7l-6-4Z" />
            <path d="M12 11v10" />
            <path d="M9 14h6" />
          </svg>
        )
      };
    }
    return {
      label: 'Admin',
      tone: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-100',
      icon: (
        <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
          <path d="M12 2l7 4v6c0 5-3 9-7 10-4-1-7-5-7-10V6l7-4z" />
          <path d="M9 12l2 2 4-4" />
        </svg>
      )
    };
  }, [user?.role]);

  const overflowActions = useMemo(() => {
    const items = [];
    if (onOpenPlanner) {
      items.push({
        key: 'planner',
        label: 'AI Vardiya Asistanı',
        icon: (
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
            <path d="M10 3h4" />
            <path d="M12 3v3" />
            <rect x="5" y="6" width="14" height="12" rx="2" />
            <path d="M16 10h.01" />
          </svg>
        ),
        action: onOpenPlanner
      });
    }
    if (onOpenFleet) {
      items.push({
        key: 'fleet',
        label: 'Filo Komuta Merkezi',
        icon: (
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
            <path d="M3 13h18" />
            <path d="M5 16h14" />
            <path d="M6 6h12l3 5H3z" />
          </svg>
        ),
        action: onOpenFleet
      });
    }
    if (onOpenAddWorker) {
      items.push({
        key: 'add-worker',
        label: 'Yeni Personel Kaydı',
        icon: (
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
            <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
            <circle cx="9" cy="7" r="4" />
            <path d="M19 8v6" />
            <path d="M22 11h-6" />
          </svg>
        ),
        action: onOpenAddWorker
      });
    }
    if (onOpenRegionConfig) {
      items.push({
        key: 'region-config',
        label: 'Bölge & Rol Yapılandırması',
        icon: (
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
            <path d="M3 12l7-7 4 4 7-7" />
            <path d="M21 12v7H6l-3 3V5h7" />
          </svg>
        ),
        action: onOpenRegionConfig
      });
    }
    if (user?.role === 'admin' && onOpenUserAdmin) {
      items.push({
        key: 'user-admin',
        label: 'Kullanıcı Yönetimi',
        icon: (
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
            <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
            <circle cx="9" cy="7" r="4" />
            <path d="M19 10v8" />
            <path d="M15 14h8" />
          </svg>
        ),
        action: onOpenUserAdmin
      });
    }
    if (onOpenVoiceCommands) {
      items.push({
        key: 'voice-command-center',
        label: 'Sesli Komut Merkezi',
        icon: (
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
            <path d="M5 20h14l2-4-2-4H5l-2 4 2 4Z" />
            <path d="M9 4h6" />
            <path d="M12 4v6" />
            <rect x="9" y="10" width="6" height="6" rx="2" />
          </svg>
        ),
        action: onOpenVoiceCommands
      });
    }
    if (onOpenVoiceInbox && (user?.role === 'admin' || user?.role === 'supervisor')) {
      items.push({
        key: 'voice-inbox',
        label: 'Sesli Talimatlar',
        icon: (
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
            <path d="M12 4a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V7a3 3 0 0 0-3-3Z" />
            <path d="M5 11v1a7 7 0 0 0 14 0v-1" />
            <path d="M12 19v3" />
            <path d="M8 22h8" />
          </svg>
        ),
        action: onOpenVoiceInbox
      });
    }
    return items;
  }, [onOpenAddWorker, onOpenFleet, onOpenRegionConfig, onOpenPlanner, onOpenUserAdmin, onOpenVoiceCommands, onOpenVoiceInbox, user?.role]);

  const handleOverflowAction = (fn) => {
    setMenuOpen(false);
    fn?.();
  };

  return (
    <header className="relative overflow-hidden rounded-3xl border border-white/10 bg-slate-950/80 p-6 shadow-[0_40px_120px_-70px_rgba(59,130,246,0.85)]">
      <motion.div
        initial={{ opacity: 0.2, scale: 0.8 }}
        animate={{ opacity: 0.7, scale: 1 }}
        transition={{ duration: 1.4, ease: 'easeOut' }}
        className="pointer-events-none absolute -inset-28 bg-[radial-gradient(circle_at_top,_rgba(56,189,248,0.32),_transparent_60%)]"
      />
      <motion.div
        initial={{ opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, ease: 'easeOut' }}
        className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between"
      >
        <div className="flex flex-col gap-5">
          <div className="flex items-center gap-6">
            <motion.div
              initial={{ opacity: 0, rotate: -6 }}
              animate={{ opacity: 1, rotate: 0 }}
              transition={{ duration: 0.8, ease: 'easeOut' }}
              className="relative"
            >
              <div className="absolute -inset-5 rounded-[28px] bg-gradient-to-br from-sky-500/45 via-teal-400/25 to-indigo-500/45 blur-2xl" />
              <div className="relative flex h-20 w-20 items-center justify-center overflow-hidden rounded-[26px] border border-white/10 bg-slate-950">
                <motion.span
                  animate={{ rotate: [0, 360] }}
                  transition={{ duration: 14, repeat: Infinity, ease: 'linear' }}
                  className="absolute inset-0 bg-[conic-gradient(from_0deg,rgba(59,130,246,0.35),transparent_55%)]"
                />
                <span className="relative flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-900/95">
                  <svg className="h-9 w-9 text-sky-200" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path d="M10 30C26 20 22 6 38 6" stroke="currentColor" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
                    <path d="M10 42C22 34 26 28 34 24" stroke="currentColor" strokeOpacity="0.5" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
                    <circle cx="34" cy="18" r="4" fill="currentColor" />
                  </svg>
                </span>
              </div>
            </motion.div>
            <div className="space-y-2">
              <p className="text-[11px] uppercase tracking-[0.34em] text-slate-300/70">GBSoft</p>
              <h1 className="text-3xl font-display text-white leading-tight lg:text-[2.4rem]">Akıllı Operasyon Yönetim Platformu</h1>
            </div>
          </div>
          <div className="grid gap-2 text-sm text-slate-200 sm:grid-cols-2 xl:grid-cols-4">
            <Badge
              icon={(
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                  <path d="M21 12a9 9 0 1 1-9-9" />
                  <path d="M21 3v6h-6" />
                </svg>
              )}
            >
              {updatedText}
            </Badge>
            <Badge
              icon={(
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                  <path d="M21 12.79A9 9 0 1 1 11.21 3" />
                  <path d="M12 7v5l4 1" />
                </svg>
              )}
            >
              {readableDate}
            </Badge>
            <Badge
              icon={(
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                  <path d="M12 8v4l3 3" />
                  <circle cx="12" cy="12" r="9" />
                </svg>
              )}
            >
              Saat {clock}
            </Badge>
            <Badge tone={roleMeta.tone} icon={roleMeta.icon}>
              {user?.fullName || user?.username || 'Kullanıcı'} • {roleMeta.label}
            </Badge>
          </div>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.1 }}
          className="flex flex-col gap-4 rounded-2xl border border-white/12 bg-slate-900/70 p-4 shadow-[0_30px_90px_-50px_rgba(56,189,248,0.7)] lg:flex-row lg:items-center"
        >
          <div className="flex w-full flex-col gap-2 md:flex-row md:items-center">
            <input
              className="w-full rounded-xl border border-white/10 bg-slate-950/70 px-4 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-sky-400"
              type="date"
              value={currentDate}
              onChange={(event) => onDateChange(event.target.value)}
            />
            <div className="flex items-center gap-2">
              <ActionButton onClick={onRefresh} tone="bg-gradient-to-r from-sky-500 via-indigo-500 to-purple-500 text-white shadow-glow">
                <motion.span
                  animate={isRefreshing ? { rotate: 360 } : { rotate: 0 }}
                  transition={{ repeat: isRefreshing ? Infinity : 0, duration: 1.1, ease: 'linear' }}
                  className="inline-flex"
                >
                  <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                    <path d="M21 12a9 9 0 1 1-9-9" />
                    <path d="M21 3v6h-6" />
                  </svg>
              </motion.span>
              Yenile
            </ActionButton>
            {onOpenVoiceCommands && (
              <ActionButton onClick={onOpenVoiceCommands} tone="border border-white/15 bg-white/5 text-slate-200 hover:border-sky-400/60">
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                  <path d="M5 20h14l2-4-2-4H5l-2 4 2 4Z" />
                  <path d="M9 4h6" />
                  <path d="M12 4v6" />
                  <rect x="9" y="10" width="6" height="6" rx="2" />
                </svg>
                Sesli Komut
              </ActionButton>
            )}
            {onOpenVoiceInbox && (user?.role === 'admin' || user?.role === 'supervisor') && (
              <ActionButton onClick={onOpenVoiceInbox} tone="border border-sky-400/50 bg-sky-500/10 text-sky-100">
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                  <path d="M5 8l7 4 7-4" />
                  <path d="M5 12l7 4 7-4" />
                    <path d="M5 16l7 4 7-4" />
                  </svg>
                  Ses Kutusu
                </ActionButton>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(user?.role === 'admin' || user?.role === 'supervisor') && (
              <div className="relative" ref={notificationRef}>
                <button
                  type="button"
                  onClick={handleNotificationClick}
                  className="relative inline-flex items-center gap-2 rounded-xl border border-purple-400/50 bg-purple-500/10 px-4 py-2 text-sm font-semibold text-purple-100 transition hover:-translate-y-0.5"
                >
                  <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                    <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                    <path d="M13.73 21a2 2 0 0 1-3.46 0" />
                  </svg>
                  Bildirimler
                  {state.unreadCount > 0 && (
                    <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-rose-500 px-1.5 text-[10px] font-bold text-white">
                      {state.unreadCount > 99 ? '99+' : state.unreadCount}
                    </span>
                  )}
                </button>
                {notificationOpen && (
                  <div className="absolute right-0 z-20 mt-3 w-[95vw] max-w-md max-h-[32rem] overflow-hidden rounded-xl border border-white/12 bg-slate-950/95 shadow-xl">
                    <div className="relative max-h-[32rem] overflow-y-auto">
                      <div className="sticky top-0 z-10 flex items-center justify-between border-b border-white/10 bg-slate-950/95 px-4 py-3">
                        <h3 className="text-sm font-semibold text-white">Bildirimler</h3>
                        {state.unreadCount > 0 && (
                          <button
                            type="button"
                            onClick={handleMarkAllRead}
                            className="text-xs text-sky-400 hover:text-sky-300"
                          >
                            Tümünü Okundu İşaretle
                          </button>
                        )}
                      </div>
                      <div className="divide-y divide-white/5">
                        {state.persistentNotifications && state.persistentNotifications.length > 0 ? (
                          state.persistentNotifications.slice(0, 10).map((notification) => {
                            const priorityColors = {
                              kritik: 'text-rose-300',
                              critical: 'text-rose-300',
                              yüksek: 'text-orange-300',
                              high: 'text-orange-300',
                              orta: 'text-amber-300',
                              medium: 'text-amber-300'
                            };
                            const priorityColor = priorityColors[notification.priority] || 'text-slate-300';
                            
                            return (
                              <button
                                key={notification.id}
                                type="button"
                                onClick={() => handleNotificationItemClick(notification)}
                                className={`flex w-full flex-col gap-2 px-4 py-3 text-left transition hover:bg-white/5 ${
                                  notification.isRead ? 'opacity-60' : ''
                                }`}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <span className="text-sm font-medium text-white">{notification.title}</span>
                                  {!notification.isRead && (
                                    <span className="mt-1 h-2 w-2 flex-shrink-0 rounded-full bg-purple-500" />
                                  )}
                                </div>
                                <p className="text-xs text-slate-300 line-clamp-2">{notification.message}</p>
                                <div className="flex items-center gap-2 text-[10px]">
                                  <span className={priorityColor}>{notification.priority || 'normal'}</span>
                                  <span className="text-slate-500">•</span>
                                  <span className="text-slate-400">
                                    {new Date(notification.createdAt).toLocaleDateString('tr-TR', {
                                      day: 'numeric',
                                      month: 'short',
                                      hour: '2-digit',
                                      minute: '2-digit'
                                    })}
                                  </span>
                                </div>
                              </button>
                            );
                          })
                        ) : (
                          <div className="px-4 py-8 text-center text-sm text-slate-400">
                            Bildirim bulunmuyor
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
            
            {onOpenVehicleIssues && (
              <ActionButton
                onClick={onOpenVehicleIssues}
                tone="border border-rose-400/50 bg-rose-500/10 text-rose-100"
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                  <path d="M12 5a7 7 0 0 1 7 7" />
                  <path d="M19 12a7 7 0 0 1-7 7" />
                  <circle cx="12" cy="12" r="3" />
                </svg>
                Arıza Takibi
              </ActionButton>
            )}

            {user?.role === 'admin' && onOpenUserAdmin && (
              <ActionButton
                onClick={onOpenUserAdmin}
                tone="border border-emerald-400/50 bg-emerald-500/10 text-emerald-100"
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                  <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                  <circle cx="9" cy="7" r="4" />
                  <path d="M19 10v8" />
                  <path d="M15 14h8" />
                </svg>
                Kullanıcı Yönetimi
              </ActionButton>
            )}

            {overflowActions.length > 0 && (
              <div className="relative" ref={menuRef}>
                <ActionButton
                  onClick={() => setMenuOpen((open) => !open)}
                  tone="border border-white/15 bg-white/5 text-slate-200"
                >
                  <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                    <circle cx="5" cy="12" r="2" />
                    <circle cx="12" cy="12" r="2" />
                    <circle cx="19" cy="12" r="2" />
                  </svg>
                  Diğer Aksiyonlar
                </ActionButton>
                {menuOpen && (
                  <div className="absolute right-0 z-20 mt-3 w-[90vw] max-w-xs overflow-hidden rounded-xl border border-white/12 bg-slate-950/95 shadow-xl">
                    <div className="relative">
                      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(59,130,246,0.12),transparent_60%)]" />
                      <div className="relative divide-y divide-white/5">
                        {overflowActions.map((item) => (
                          <button
                            key={item.key}
                            type="button"
                            onClick={() => handleOverflowAction(item.action)}
                            className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm text-slate-200 transition hover:bg-white/8"
                          >
                            <span className="text-slate-300">{item.icon}</span>
                            {item.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            <ActionButton onClick={logout} tone="border border-white/15 bg-white/5 text-slate-200 hover:border-rose-400/60 hover:bg-rose-500/10">
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                <path d="M16 17l5-5-5-5" />
                <path d="M21 12H9" />
                <path d="M13 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h8" />
              </svg>
              Çıkış Yap
            </ActionButton>
          </div>
        </motion.div>
      </motion.div>
    </header>
  );
}
