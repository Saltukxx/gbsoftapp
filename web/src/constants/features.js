export const featureCategories = {
  overview: { label: 'Genel Bakış', order: 0 },
  operations: { label: 'Operasyon', order: 1 },
  intelligence: { label: 'Analitik & AI', order: 2 },
  administration: { label: 'Yönetim', order: 3 }
};

export const featurePages = [
  {
    id: 'welcome',
    label: 'Karşılama',
    description: 'Günün öne çıkan operasyon verilerini görün, kritik alanlara tek tıkla geçin.',
    eyebrow: 'Bugün',
    badge: 'Yeni',
    path: '/',
    aliases: ['/welcome'],
    category: 'overview',
    order: -1,
    roles: ['admin', 'supervisor', 'mayor'],
    icon: 'welcome'
  },
  {
    id: 'dashboard',
    label: 'Ana Panel',
    description: 'Aktif vardiyalar, araç durumu ve kritik uyarıları tek ekrandan takip edin.',
    eyebrow: 'Operasyon Kontrolü',
    badge: 'Canlı',
    path: '/dashboard',
    aliases: ['/home'],
    category: 'overview',
    order: 0,
    roles: ['admin'],
    icon: 'dashboard'
  },
  {
    id: 'onboarding',
    label: 'Başlangıç',
    description: 'Kurulum, veri aktarımı ve ekip davet adımlarını tamamlayın.',
    eyebrow: 'Kurulum Rehberi',
    badge: 'Rehber',
    path: '/onboarding',
    category: 'overview',
    order: 1,
    roles: ['admin'],
    icon: 'onboarding'
  },
  {
    id: 'personnel',
    label: 'Personel',
    description: 'Kadro durumu, vardiya uygunluğu ve detaylı çalışan kayıtlarını yönetin.',
    eyebrow: 'İşgücü Yönetimi',
    path: '/personnel',
    category: 'operations',
    order: 0,
    roles: ['admin'],
    icon: 'personnel'
  },
  {
    id: 'planner',
    label: 'AI Planlama',
    description: 'Vardiyaları yapay zekâ önerileri ile dengeleyin ve otomatikleştirin.',
    eyebrow: 'Akıllı Planlama',
    badge: 'AI',
    path: '/planner',
    category: 'intelligence',
    order: 0,
    roles: ['admin'],
    icon: 'planner'
  },
  {
    id: 'fleet',
    label: 'Filo',
    description: 'Araç hazırlık durumunu, bakım risklerini ve rotaları inceleyin.',
    eyebrow: 'Filo Durumu',
    path: '/fleet',
    category: 'operations',
    order: 1,
    roles: ['admin'],
    icon: 'fleet'
  },
  {
    id: 'voice-command-center',
    label: 'Sesli Komutlar',
    description: 'Mikrofon ile komut verin, sistem önerilen aksiyonları hazırlasın.',
    eyebrow: 'Hızlı Erişim',
    path: '/voice-commands',
    category: 'operations',
    order: 2,
    roles: ['admin', 'supervisor', 'mayor'],
    icon: 'voice-command-center'
  },
  {
    id: 'neighborhood-ratings',
    label: 'Mahalle Skorları',
    description: 'Muhtar geri bildirimleri ve temizlik puanlarını analiz edin.',
    eyebrow: 'Saha Geri Bildirimi',
    path: '/neighborhood-ratings',
    category: 'intelligence',
    order: 1,
    roles: ['admin'],
    icon: 'neighborhood-ratings'
  },
  {
    id: 'satellite-processing',
    label: 'Uydu Analizi',
    description: 'Sentinel-2 görüntülerini indirip analiz edin, durum raporlarını izleyin.',
    eyebrow: 'Uydu',
    badge: 'Yeni',
    path: '/satellite-processing',
    category: 'intelligence',
    order: 2,
    roles: ['admin'],
    icon: 'satellite-processing'
  },
  {
    id: 'operations-reports',
    label: 'Analiz Raporları',
    description: 'Operasyon performansını CSV ve PDF çıktılarına dönüştürün.',
    eyebrow: 'Raporlama',
    path: '/operations-reports',
    category: 'intelligence',
    order: 2,
    roles: ['admin'],
    icon: 'operations-reports'
  },
  {
    id: 'voice-inbox',
    label: 'Ses Talimatları',
    description: 'Sesli bildirimleri dinleyin, AI özetlerini inceleyin ve durumlarını güncelleyin.',
    eyebrow: 'İletişim',
    path: '/voice-inbox',
    category: 'operations',
    order: 4,
    roles: ['admin', 'supervisor'],
    icon: 'voice-inbox'
  },
  {
    id: 'vehicle-issues',
    label: 'Arıza Kayıtları',
    description: 'Araç arızalarını, durumlarını ve servis süreçlerini takip edin.',
    eyebrow: 'Bakım Yönetimi',
    path: '/vehicle-issues',
    category: 'operations',
    order: 3,
    roles: ['admin', 'supervisor'],
    icon: 'vehicle-issues'
  },
  {
    id: 'report-issue',
    label: 'Arıza Bildir',
    description: 'Yeni araç arızalarını hızla raporlayın ve ekibinizi bilgilendirin.',
    eyebrow: 'Yeni Kayıt',
    badge: 'Hızlı',
    path: '/vehicle-issues/report',
    aliases: ['/vehicle-issues/new'],
    category: 'operations',
    order: 5,
    roles: ['admin', 'supervisor'],
    icon: 'report-issue'
  },
  {
    id: 'add-worker',
    label: 'Yeni Personel',
    description: 'Ekip envanterinize yeni temizlik çalışanları ekleyin.',
    eyebrow: 'İşe Alım',
    path: '/add-worker',
    aliases: ['/personnel/new'],
    category: 'operations',
    order: 6,
    roles: ['admin'],
    icon: 'add-worker'
  },
  {
    id: 'region-config',
    label: 'Bölge Yapısı',
    description: 'Hizmet bölgelerini, vardiya ihtiyaçlarını ve kuralları düzenleyin.',
    eyebrow: 'Alan Tanımı',
    path: '/region-config',
    category: 'operations',
    order: 7,
    roles: ['admin'],
    icon: 'region-config'
  },
  {
    id: 'user-admin',
    label: 'Kullanıcılar',
    description: 'Takım üyelerini, rollerini ve erişim izinlerini yönetin.',
    eyebrow: 'Sistem Yönetimi',
    path: '/user-admin',
    category: 'administration',
    order: 0,
    roles: ['admin'],
    icon: 'user-admin'
  },
  {
    id: 'mayor-briefing',
    label: 'Sesli Talimat',
    description: 'Ses kaydı gönderin, yapay zekâ özetlesin ve ilgili birime iletsin.',
    eyebrow: 'Başkan Modu',
    path: '/mayor-briefing',
    category: 'overview',
    order: 2,
    roles: ['mayor'],
    icon: 'mayor-briefing'
  },
  {
    id: 'user-profile',
    label: 'Profil',
    description: 'Profil bilgilerinizi ve avatar\'ınızı yönetin.',
    eyebrow: 'Hesap',
    path: '/profile',
    category: 'administration',
    order: 10,
    roles: ['admin', 'supervisor', 'mayor'],
    icon: 'user-admin'
  },
  {
    id: 'login-history',
    label: 'Giriş Geçmişi',
    description: 'Hesap aktivitelerinizi ve giriş kayıtlarınızı görüntüleyin.',
    eyebrow: 'Güvenlik',
    path: '/login-history',
    category: 'administration',
    order: 11,
    roles: ['admin', 'supervisor', 'mayor'],
    icon: 'user-admin'
  },
  {
    id: 'change-password',
    label: 'Şifre Değiştir',
    description: 'Hesap şifrenizi güncelleyin ve güvenliğinizi koruyun.',
    eyebrow: 'Güvenlik',
    path: '/change-password',
    category: 'administration',
    order: 12,
    roles: ['admin', 'supervisor', 'mayor'],
    icon: 'user-admin'
  }
];

export const featurePageMap = featurePages.reduce((acc, page) => {
  acc[page.id] = page;
  return acc;
}, {});

export function getFeaturePagesForRole(role = 'admin') {
  const normalized = role === 'supervisor'
    ? 'supervisor'
    : role === 'mayor'
      ? 'mayor'
      : 'admin';
  return featurePages.filter((page) => page.roles.includes(normalized));
}

export function normalizeFeaturePath(path) {
  if (!path || path === '/') {
    return '/';
  }
  const trimmed = path.trim();
  if (!trimmed) {
    return '/';
  }
  const noQuery = trimmed.split('?')[0].split('#')[0];
  const withoutTrailing = noQuery.endsWith('/') && noQuery !== '/' ? noQuery.slice(0, -1) : noQuery;
  return withoutTrailing || '/';
}

export function buildFeaturePathMap(pages) {
  const map = new Map();
  pages.forEach((page) => {
    const mainPath = normalizeFeaturePath(page.path);
    map.set(mainPath, page);
    (page.aliases || []).forEach((alias) => {
      map.set(normalizeFeaturePath(alias), page);
    });
  });
  return map;
}
