import { useMemo } from 'react';
import { motion } from 'framer-motion';
import { useAuth } from '../hooks/useAuth.jsx';

export default function Onboarding({ onSelectPage }) {
  const { user } = useAuth();

  const tasks = useMemo(
    () => [
      {
        id: 'invite-team',
        title: 'Takım arkadaşlarını ekle',
        description: 'Operasyon yöneticilerini ve saha şeflerini kullanıcı listesine ekleyin.',
        target: 'user-admin'
      },
      {
        id: 'import-personnel',
        title: 'Personel listesini içe aktar',
        description: 'Güncel personel verilerinizi yükleyin veya manuel kayıt oluşturun.',
        target: 'personnel'
      },
      {
        id: 'configure-regions',
        title: 'Bölgeleri ve vardiya gereksinimlerini tanımla',
        description: 'Hizmet bölgelerini ve vardiya kapasitelerini güncelleyin.',
        target: 'region-config'
      },
      {
        id: 'review-reports',
        title: 'Operasyon raporlarını keşfet',
        description: 'Operasyon raporlarını görüntüleyin ve paylaşılabilir çıktılar oluşturun.',
        target: 'operations-reports'
      }
    ],
    []
  );

  return (
    <div className="relative min-h-screen overflow-hidden">
      <div className="pointer-events-none absolute inset-0">
        <motion.div
          initial={{ opacity: 0, scale: 0.92 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 1.2, ease: 'easeOut' }}
          className="background-aurora"
        />
      </div>

      <div className="relative z-10 mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-10 space-y-6">
        <motion.section
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="glass-section p-6 space-y-6"
        >
          <div className="space-y-2">
            <p className="text-xs uppercase tracking-[0.3em] text-slate-300/70">Başlangıç Kontrol Listesi</p>
            <h1 className="text-3xl font-display text-white">Hoş geldiniz, {user?.username || 'yeni kullanıcı'}!</h1>
            <p className="text-sm text-slate-300/80">
              Aşağıdaki adımlar operasyon ekibinizi birkaç dakika içinde hazır hale getirmenize yardımcı olur.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {tasks.map((task) => (
              <motion.article
                key={task.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3 }}
                className="rounded-3xl border border-white/10 bg-slate-900/70 p-5 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-semibold text-white">{task.title}</h2>
                  <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[11px] text-slate-200/80">
                    Adım
                  </span>
                </div>
                <p className="text-sm text-slate-200/80">{task.description}</p>
                <button
                  type="button"
                  onClick={() => onSelectPage?.(task.target)}
                  className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-sm text-white transition hover:border-sky-400/60"
                >
                  İlgili panele git
                </button>
              </motion.article>
            ))}
          </div>

          <div className="rounded-3xl border border-white/10 bg-slate-900/70 p-5 space-y-3">
            <p className="text-sm text-slate-200/80">
              Sistem tek bir organizasyon için yapılandırıldı ve tüm ekip üyeleri aynı çalışma alanını paylaşır. Yeni
              kullanıcılar ekleyerek ekip erişimini genişletebilir, vardiya ve araç bilgilerini hemen güncelleyebilirsiniz.
            </p>
          </div>
        </motion.section>
      </div>
    </div>
  );
}
