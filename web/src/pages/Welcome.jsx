import { useMemo } from 'react';
import { motion } from 'framer-motion';
import { useDashboard } from '../hooks/useDashboardData.jsx';
import { FeatureIcon } from '../components/icons/featureIcons.jsx';

const platformFeatures = [
  {
    category: 'Temel Operasyon Yönetimi',
    icon: 'dashboard',
    features: [
      {
        id: 'planner',
        icon: 'planner',
        title: 'AI Vardiya Planlama',
        description: 'Yapay zeka destekli personel dengeleme ve otomatik vardiya önerileri.'
      },
      {
        id: 'fleet',
        icon: 'fleet',
        title: 'Filo Yönetimi',
        description: 'Araç takibi, bakım planlaması ve hazırlık durumu yönetimi.'
      },
      {
        id: 'personnel',
        icon: 'personnel',
        title: 'Personel Yönetimi',
        description: 'Kadro planlaması, performans takibi ve izin yönetimi.'
      },
      {
        id: 'region-shift-config',
        icon: 'region-shift-config',
        title: 'Bölge Yapılandırması',
        description: 'Coğrafi bölge tanımlama ve iş yükü dağılımı optimizasyonu.'
      }
    ]
  },
  {
    category: 'Gerçek Zamanlı İzleme',
    icon: 'dashboard',
    features: [
      {
        id: 'dashboard',
        icon: 'dashboard',
        title: 'Canlı Dashboard',
        description: 'Operasyon özeti, kritik göstergeler ve anlık durum takibi.'
      },
      {
        id: 'mayor-briefing',
        icon: 'mayor-briefing',
        title: 'Vardiya Takibi',
        description: 'Aktif vardiya durumu, geçiş zamanları ve ekip koordinasyonu.'
      },
      {
        id: 'fleet',
        icon: 'fleet',
        title: 'Harita Görünümü',
        description: 'GPS destekli araç konumları ve rota optimizasyonu.'
      },
      {
        id: 'dashboard',
        icon: 'dashboard',
        title: 'Bildirim Sistemi',
        description: 'Anında uyarılar, aksiyonlar ve kritik durum bildirimleri.'
      }
    ]
  },
  {
    category: 'AI & Otomasyon',
    icon: 'voice-command-center',
    features: [
      {
        id: 'voice-command-center',
        icon: 'voice-command-center',
        title: 'Sesli Komut Merkezi',
        description: 'Türkçe sesli asistan ile hızlı işlem gerçekleştirme.'
      },
      {
        id: 'planner',
        icon: 'planner',
        title: 'AI Planlama Asistanı',
        description: 'Otomatik vardiya önerileri ve akıllı personel dağılımı.'
      },
      {
        id: 'fleet',
        icon: 'fleet',
        title: 'Rota Optimizasyonu',
        description: 'Akıllı rota planlama ve iş yükü dengeleme algoritmaları.'
      },
      {
        id: 'personnel',
        icon: 'personnel',
        title: 'Performans İçgörüleri',
        description: 'AI destekli analiz, öneriler ve verimlilik raporları.'
      }
    ]
  },
  {
    category: 'Raporlama & Analitik',
    icon: 'operations-reports',
    features: [
      {
        id: 'operations-reports',
        icon: 'operations-reports',
        title: 'Operasyon Raporları',
        description: 'CSV/PDF export, otomatik email gönderimi ve zamanlı raporlar.'
      },
      {
        id: 'personnel',
        icon: 'personnel',
        title: 'Performans Metrikleri',
        description: 'Personel ve araç verimlilik analizi, karşılaştırmalı raporlar.'
      },
      {
        id: 'vehicle-issues',
        icon: 'vehicle-issues',
        title: 'Arıza Takibi',
        description: 'Bakım kayıtları, öncelik yönetimi ve servis planlama.'
      },
      {
        id: 'neighborhood-ratings',
        icon: 'neighborhood-ratings',
        title: 'Bölgesel Değerlendirme',
        description: 'Mahalle bazlı performans skorları ve kalite analizi.'
      }
    ]
  },
  {
    category: 'Yönetim Araçları',
    icon: 'manage-users',
    features: [
      {
        id: 'manage-users',
        icon: 'manage-users',
        title: 'Kullanıcı Yönetimi',
        description: 'Rol bazlı erişim kontrolü (Admin, Supervisor, Mayor).'
      },
      {
        id: 'voice-inbox',
        icon: 'voice-inbox',
        title: 'Sesli Talimat Kutusu',
        description: 'Yöneticiden ekiplere sesli mesajlaşma ve talimat iletimi.'
      },
      {
        id: 'region-shift-config',
        icon: 'region-shift-config',
        title: 'Sistem Yapılandırması',
        description: 'Organizasyon ayarları, bölge tanımları ve rol yapılandırması.'
      },
      {
        id: 'add-worker',
        icon: 'add-worker',
        title: 'Veri Yönetimi',
        description: 'Import/export işlemleri, seed data ve toplu güncelleme.'
      }
    ]
  }
];

const containerVariants = {
  hidden: { opacity: 0, y: 12 },
  visible: { opacity: 1, y: 0 }
};

function formatShiftTime(shift) {
  if (!shift) return 'Planlanmadı';
  const start = shift.startTime || shift.start || '00:00';
  const end = shift.endTime || shift.end || '00:00';
  return `${start} - ${end}`;
}

export default function Welcome({ onNavigate, pages }) {
  const { state } = useDashboard();
  const overview = state.overview || {};
  const fleetSummary = overview.vehicleSummary || {};

  const availablePageIds = useMemo(() => new Set((pages || []).map((page) => page.id)), [pages]);

  const openIssues = useMemo(
    () => (state.vehicleIssues || []).filter((issue) => issue.status !== 'resolved'),
    [state.vehicleIssues]
  );

  const activeShift = overview.activeShift || null;

  const upcomingShift = useMemo(() => {
    const shifts = state.shifts || [];
    if (!shifts.length) return null;

    const orderValue = (shift) => {
      const value = shift.startTime || shift.start || '00:00';
      const [hour = '0', minute = '0'] = value.split(':');
      return Number(hour) * 60 + Number(minute);
    };

    const sorted = [...shifts].sort((a, b) => orderValue(a) - orderValue(b));
    if (!activeShift) {
      return sorted[0] || null;
    }

    const currentOrder = orderValue(activeShift);
    const upcoming = sorted.find((shift) => orderValue(shift) > currentOrder && shift.id !== activeShift.id);
    return upcoming || sorted.find((shift) => shift.id !== activeShift.id) || null;
  }, [state.shifts, activeShift]);

  const quickActionCards = [
    {
      id: 'planner',
      title: 'Vardiya Planla',
      description: 'AI ile otomatik vardiya planlama ve personel dengeleme',
      icon: 'planner',
      gradient: 'from-sky-500/30 to-indigo-500/30'
    },
    {
      id: 'fleet',
      title: 'Filo Durumu',
      description: 'Araç hazırlık takibi ve bakım yönetimi',
      icon: 'fleet',
      gradient: 'from-emerald-500/30 to-teal-500/30'
    },
    {
      id: 'add-worker',
      title: 'Personel Ekle',
      description: 'Yeni personel kaydı oluştur ve sisteme tanımla',
      icon: 'add-worker',
      gradient: 'from-purple-500/30 to-pink-500/30'
    },
    {
      id: 'voice-command-center',
      title: 'Sesli Komut',
      description: 'Sesle hızlı işlem gerçekleştir, yapay zeka destekli',
      icon: 'voice-command-center',
      gradient: 'from-amber-500/30 to-orange-500/30'
    }
  ];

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

      <div className="relative z-10 mx-auto max-w-7xl px-4 pb-16 pt-12 sm:px-6 lg:px-8">
        {/* Hero Section */}
        <motion.section
          className="mb-12 overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-slate-900/90 via-slate-950/80 to-slate-900/60 p-8 shadow-[0_55px_120px_-45px_rgba(56,189,248,0.75)] sm:p-12"
          initial="hidden"
          animate="visible"
          variants={containerVariants}
          transition={{ duration: 0.5, ease: 'easeOut' }}
        >
          <div className="flex flex-col items-center gap-8 text-center lg:flex-row lg:text-left">
            {/* Logo */}
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.2, duration: 0.6 }}
              className="relative"
            >
              <div className="absolute -inset-8 rounded-[32px] bg-gradient-to-br from-sky-500/50 via-indigo-500/30 to-purple-500/50 blur-3xl" />
              <div className="relative flex h-32 w-32 items-center justify-center overflow-hidden rounded-[30px] border-2 border-white/20 bg-slate-950">
                <motion.span
                  animate={{ rotate: [0, 360] }}
                  transition={{ duration: 20, repeat: Infinity, ease: 'linear' }}
                  className="absolute inset-0 bg-[conic-gradient(from_0deg,rgba(59,130,246,0.4),transparent_60%)]"
                />
                <span className="relative flex h-28 w-28 items-center justify-center rounded-[26px] bg-slate-900/95 p-4">
                  <img 
                    src="/logo.png" 
                    alt="GBSoft Logo" 
                    className="h-full w-full object-contain"
                  />
                </span>
              </div>
            </motion.div>

            {/* Hero Content */}
            <div className="flex-1 space-y-4">
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.3, duration: 0.5 }}
              >
                <p className="text-sm uppercase tracking-[0.35em] text-sky-300/80">GBSoft Smart Operations</p>
                <h1 className="mt-3 text-4xl font-display font-bold text-white leading-tight sm:text-5xl lg:text-6xl">
                  Akıllı Operasyon<br />Yönetim Platformu
                </h1>
              </motion.div>
              <motion.p
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.4, duration: 0.5 }}
                className="max-w-3xl text-lg text-slate-300/90 sm:text-xl"
              >
                Personel, filo ve vardiya yönetimini tek platformda birleştiren, AI destekli kapsamlı operasyon çözümü. Gerçek zamanlı izleme, otomatik planlama ve akıllı analitik ile operasyonunuzu optimize edin.
              </motion.p>
              
              {/* Quick Stats */}
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.5, duration: 0.5 }}
                className="flex flex-wrap gap-4 pt-4"
              >
                <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/40 bg-emerald-500/10 px-4 py-2">
                  <span className="h-2 w-2 rounded-full bg-emerald-300" />
                  <span className="text-sm text-emerald-100">
                    {overview.staffAvailable ?? 0}/{overview.staffTotal ?? 0} Personel Hazır
                  </span>
                </div>
                <div className="inline-flex items-center gap-2 rounded-full border border-sky-400/40 bg-sky-500/10 px-4 py-2">
                  <span className="h-2 w-2 rounded-full bg-sky-300" />
                  <span className="text-sm text-sky-100">
                    {fleetSummary.active ?? 0}/{fleetSummary.total ?? 0} Araç Aktif
                  </span>
                </div>
                {activeShift && (
                  <div className="inline-flex items-center gap-2 rounded-full border border-indigo-400/40 bg-indigo-500/10 px-4 py-2">
                    <span className="h-2 w-2 rounded-full bg-indigo-300" />
                    <span className="text-sm text-indigo-100">
                      Aktif: {activeShift.name || 'Vardiya'}
                    </span>
                  </div>
                )}
              </motion.div>
            </div>
          </div>
        </motion.section>

        {/* Quick Action Cards */}
        <motion.section
          className="mb-12"
          initial="hidden"
          animate="visible"
          variants={containerVariants}
          transition={{ delay: 0.15, duration: 0.5 }}
        >
          <h2 className="mb-6 text-2xl font-display font-semibold text-white">Hızlı İşlemler</h2>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {quickActionCards.filter(card => availablePageIds.has(card.id)).map((card, index) => (
              <motion.button
                key={card.id}
                type="button"
                onClick={() => onNavigate?.(card.id)}
                className="group relative overflow-hidden rounded-2xl border border-white/10 bg-slate-950/70 p-6 text-left transition hover:border-sky-400/50 hover:shadow-[0_35px_90px_-55px_rgba(56,189,248,0.85)]"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.2 + index * 0.1, duration: 0.4 }}
              >
                <div className={`absolute inset-0 bg-gradient-to-br ${card.gradient} opacity-0 transition-opacity group-hover:opacity-100`} />
                <div className="relative space-y-3">
                  <div className="flex h-14 w-14 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-sky-200 transition group-hover:border-sky-300/40 group-hover:bg-sky-500/15">
                    <FeatureIcon name={card.icon} className="h-7 w-7" />
                  </div>
                  <h3 className="text-lg font-semibold text-white">{card.title}</h3>
                  <p className="text-sm text-slate-300/85">{card.description}</p>
                  <span className="inline-flex items-center gap-1 text-sm font-medium text-sky-300">
                    Başlat
                    <span aria-hidden className="transition-transform group-hover:translate-x-1">→</span>
                  </span>
                </div>
              </motion.button>
            ))}
          </div>
        </motion.section>

        {/* Platform Features Showcase */}
        <motion.section
          className="mb-12"
          initial="hidden"
          animate="visible"
          variants={containerVariants}
          transition={{ delay: 0.25, duration: 0.5 }}
        >
          <div className="mb-8 text-center">
            <p className="text-sm uppercase tracking-[0.35em] text-sky-300/70">Özellikler</p>
            <h2 className="mt-2 text-3xl font-display font-bold text-white sm:text-4xl">
              Platform Yetenekleri
            </h2>
            <p className="mx-auto mt-4 max-w-2xl text-slate-300/85">
              GBSoft platformu, operasyonel mükemmellik için ihtiyacınız olan tüm araçları sunar
            </p>
          </div>

          <div className="space-y-8">
            {platformFeatures.map((category, categoryIndex) => (
              <motion.div
                key={category.category}
                className="rounded-3xl border border-white/10 bg-slate-950/60 p-6 shadow-[0_35px_90px_-60px_rgba(56,189,248,0.65)] sm:p-8"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.3 + categoryIndex * 0.1, duration: 0.5 }}
              >
                <div className="mb-6 flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-sky-400/40 bg-sky-500/15">
                    <FeatureIcon name={category.icon} className="h-5 w-5 text-sky-200" />
                  </div>
                  <h3 className="text-xl font-semibold text-white">{category.category}</h3>
                </div>

                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {category.features.map((feature) => {
                    const isAvailable = availablePageIds.has(feature.id);
                    return (
                      <div
                        key={`${category.category}-${feature.title}`}
                        className={`rounded-xl border border-white/10 bg-gradient-to-br from-slate-900/60 to-slate-950/40 p-4 ${
                          isAvailable ? 'cursor-pointer hover:border-sky-400/40 hover:shadow-[0_20px_60px_-40px_rgba(56,189,248,0.65)]' : 'opacity-60'
                        }`}
                        onClick={() => isAvailable && onNavigate?.(feature.id)}
                        role={isAvailable ? 'button' : 'article'}
                        tabIndex={isAvailable ? 0 : undefined}
                      >
                        <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-sky-200">
                          <FeatureIcon name={feature.icon} className="h-4 w-4" />
                        </div>
                        <h4 className="mb-2 text-sm font-semibold text-white">{feature.title}</h4>
                        <p className="text-xs text-slate-300/80">{feature.description}</p>
                      </div>
                    );
                  })}
                </div>
              </motion.div>
            ))}
          </div>
        </motion.section>

        {/* System Info & Footer */}
        <motion.section
          className="rounded-3xl border border-white/10 bg-gradient-to-br from-slate-900/70 to-slate-950/60 p-8"
          initial="hidden"
          animate="visible"
          variants={containerVariants}
          transition={{ delay: 0.4, duration: 0.5 }}
        >
          <div className="grid gap-8 lg:grid-cols-3">
            {/* Tech Stack */}
            <div className="space-y-3">
              <h3 className="text-sm uppercase tracking-[0.3em] text-sky-300/70">Teknoloji</h3>
              <ul className="space-y-2 text-sm text-slate-300/85">
                <li className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  React 18 + Vite
                </li>
                <li className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  AI/ML Integration (Gemini)
                </li>
                <li className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  Real-time Updates
                </li>
                <li className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  Google Maps API
                </li>
              </ul>
            </div>

            {/* Security */}
            <div className="space-y-3">
              <h3 className="text-sm uppercase tracking-[0.3em] text-sky-300/70">Güvenlik</h3>
              <ul className="space-y-2 text-sm text-slate-300/85">
                <li className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-sky-400" />
                  JWT Authentication
                </li>
                <li className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-sky-400" />
                  Role-based Access Control
                </li>
                <li className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-sky-400" />
                  Encrypted Data Storage
                </li>
                <li className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-sky-400" />
                  Audit Logging
                </li>
              </ul>
            </div>

            {/* Support */}
            <div className="space-y-3">
              <h3 className="text-sm uppercase tracking-[0.3em] text-sky-300/70">Destek</h3>
              <ul className="space-y-2 text-sm text-slate-300/85">
                <li className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-indigo-400" />
                  7/24 Teknik Destek
                </li>
                <li className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-indigo-400" />
                  Kullanıcı Dokümantasyonu
                </li>
                <li className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-indigo-400" />
                  API Referansları
                </li>
                <li className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-indigo-400" />
                  Video Eğitimler
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-8 border-t border-white/10 pt-6 text-center">
            <p className="text-sm text-slate-400">
              <span className="font-semibold text-sky-300">GBSoft</span> - Smart Operations Solutions
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Version 1.0.0 • © 2025 GBSoft. Tüm hakları saklıdır.
            </p>
          </div>
        </motion.section>
      </div>
    </div>
  );
}
