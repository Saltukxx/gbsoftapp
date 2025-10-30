import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { useDashboard } from '../hooks/useDashboardData.jsx';

const STATUS_OPTIONS = [
  { value: 'open', label: 'Açık' },
  { value: 'in_progress', label: 'Serviste' },
  { value: 'resolved', label: 'Kapandı' }
];

const SEVERITY_OPTIONS = [
  { value: 'low', label: 'Düşük' },
  { value: 'medium', label: 'Orta' },
  { value: 'high', label: 'Yüksek' },
  { value: 'critical', label: 'Kritik' }
];

function createDefaultFormState() {
  const now = new Date();
  const tzOffset = now.getTimezoneOffset() * 60000;
  const localISO = new Date(now.getTime() - tzOffset).toISOString().slice(0, 16);
  return {
    vehicleId: '',
    title: '',
    description: '',
    severity: 'medium',
    status: 'open',
    reportedBy: '',
    reportedAt: localISO,
    resolutionNotes: ''
  };
}

export default function ReportVehicleIssue({ onBack }) {
  const { state, actions } = useDashboard();
  const [form, setForm] = useState(() => createDefaultFormState());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const vehicleOptions = useMemo(() => {
    return (state.vehicles || []).map((vehicle) => ({
      id: vehicle.id,
      label: [vehicle.plate, vehicle.brand || vehicle.type].filter(Boolean).join(' • ')
    }));
  }, [state.vehicles]);

  const handleChange = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError(null);
    if (saving) {
      return;
    }

    if (!form.vehicleId || !form.title.trim()) {
      setError('Lütfen araç ve arıza başlığı alanlarını doldurun.');
      return;
    }

    const payload = {
      vehicleId: Number(form.vehicleId),
      title: form.title.trim(),
      description: form.description.trim() ? form.description.trim() : null,
      severity: form.severity,
      status: form.status,
      reportedBy: form.reportedBy.trim() ? form.reportedBy.trim() : null,
      resolutionNotes: form.resolutionNotes.trim() ? form.resolutionNotes.trim() : null
    };

    if (form.reportedAt) {
      try {
        payload.reportedAt = new Date(form.reportedAt).toISOString();
      } catch (error) {
        console.error(error);
      }
    }

    if (form.status === 'resolved' && !payload.resolutionNotes) {
      payload.resolutionNotes = 'Kayıt oluşturulurken kapatıldı.';
    }

    if (form.status === 'resolved') {
      payload.resolvedAt = new Date().toISOString();
    }

    try {
      setSaving(true);
      await actions.createVehicleIssue(payload);
      setSaving(false);
      setForm(createDefaultFormState());
      onBack?.();
    } catch (submitError) {
      const message = submitError?.response?.data?.error || submitError?.message || 'Arıza kaydı oluşturulamadı.';
      setError(message);
      setSaving(false);
    }
  };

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

      <div className="relative z-10 mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 py-10 space-y-8">
        <motion.section
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="glass-section p-6 space-y-6"
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-2">
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-2 rounded-full border border-white/10 px-3 py-1 text-xs text-slate-200 hover:border-rose-400/60"
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                  <path d="M15 18l-6-6 6-6" />
                </svg>
                Arıza Listesine Dön
              </button>
              <h1 className="text-3xl font-display text-white">Araç Arıza Kaydı Oluştur</h1>
              <p className="text-sm text-slate-300/80">
                Arızalı aracın bilgilerini, müdahale seviyesini ve servis notlarını kaydedin.
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-slate-200/90">
              <p>Takip edilen araç: {state.vehicles?.length || 0}</p>
              <p className="text-xs text-slate-400">Kayıt sonrası takip sistemine yansır.</p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-6">
            <section className="rounded-3xl border border-white/10 bg-slate-900/60 p-5 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <label className="flex flex-col gap-2 text-sm text-slate-200">
                  <span>Araç</span>
                  <select
                    value={form.vehicleId}
                    onChange={(event) => handleChange('vehicleId', event.target.value)}
                    className="rounded-xl border border-white/10 bg-slate-950/60 px-4 py-2 focus:outline-none focus:ring-2 focus:ring-rose-400"
                    required
                  >
                    <option value="">Araç seçin</option>
                    {vehicleOptions.map((vehicle) => (
                      <option key={vehicle.id} value={vehicle.id}>{vehicle.label}</option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-2 text-sm text-slate-200">
                  <span>Arıza Başlığı</span>
                  <input
                    type="text"
                    value={form.title}
                    onChange={(event) => handleChange('title', event.target.value)}
                    className="rounded-xl border border-white/10 bg-slate-950/60 px-4 py-2 focus:outline-none focus:ring-2 focus:ring-rose-400"
                    placeholder="Örn. Hidrolik kaçak"
                    required
                  />
                </label>
                <label className="flex flex-col gap-2 text-sm text-slate-200">
                  <span>Öncelik</span>
                  <select
                    value={form.severity}
                    onChange={(event) => handleChange('severity', event.target.value)}
                    className="rounded-xl border border-white/10 bg-slate-950/60 px-4 py-2 focus:outline-none focus:ring-2 focus:ring-rose-400"
                  >
                    {SEVERITY_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-2 text-sm text-slate-200">
                  <span>Durum</span>
                  <select
                    value={form.status}
                    onChange={(event) => handleChange('status', event.target.value)}
                    className="rounded-xl border border-white/10 bg-slate-950/60 px-4 py-2 focus:outline-none focus:ring-2 focus:ring-rose-400"
                  >
                    {STATUS_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                  </select>
                </label>
              </div>
              <label className="flex flex-col gap-2 text-sm text-slate-200">
                <span>Arıza Detayı</span>
                <textarea
                  value={form.description}
                  onChange={(event) => handleChange('description', event.target.value)}
                  rows={4}
                  className="rounded-xl border border-white/10 bg-slate-950/60 px-4 py-2 focus:outline-none focus:ring-2 focus:ring-rose-400"
                  placeholder="Arızanın nasıl ortaya çıktığını ve operasyonu nasıl etkilediğini not alın."
                />
              </label>
            </section>

            <section className="rounded-3xl border border-white/10 bg-slate-900/60 p-5 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <label className="flex flex-col gap-2 text-sm text-slate-200">
                  <span>Raporlayan</span>
                  <input
                    type="text"
                    value={form.reportedBy}
                    onChange={(event) => handleChange('reportedBy', event.target.value)}
                    className="rounded-xl border border-white/10 bg-slate-950/60 px-4 py-2 focus:outline-none focus:ring-2 focus:ring-rose-400"
                    placeholder="Personel adı"
                  />
                </label>
                <label className="flex flex-col gap-2 text-sm text-slate-200">
                  <span>Rapor Zamanı</span>
                  <input
                    type="datetime-local"
                    value={form.reportedAt}
                    onChange={(event) => handleChange('reportedAt', event.target.value)}
                    className="rounded-xl border border-white/10 bg-slate-950/60 px-4 py-2 focus:outline-none focus:ring-2 focus:ring-rose-400"
                  />
                </label>
              </div>
              <label className="flex flex-col gap-2 text-sm text-slate-200">
                <span>Servis / Çözüm Notu</span>
                <textarea
                  value={form.resolutionNotes}
                  onChange={(event) => handleChange('resolutionNotes', event.target.value)}
                  rows={3}
                  className="rounded-xl border border-white/10 bg-slate-950/60 px-4 py-2 focus:outline-none focus:ring-2 focus:ring-rose-400"
                  placeholder="Bakım ekibi notlarını yazın (opsiyonel)."
                />
              </label>
            </section>

            {error && (
              <div className="rounded-2xl border border-rose-400/50 bg-rose-500/10 px-4 py-3 text-sm text-rose-100">
                {error}
              </div>
            )}

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <span className="text-xs text-slate-400">Kaydedilen arızalar anında takip sistemine yansır.</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setForm(createDefaultFormState());
                    setError(null);
                  }}
                  className="inline-flex items-center gap-2 rounded-xl border border-white/10 px-4 py-2 text-xs text-slate-200 hover:border-rose-400/60"
                  disabled={saving}
                >
                  Formu Temizle
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-rose-500 to-amber-500 px-5 py-2 text-sm font-semibold text-white shadow-glow transition hover:-translate-y-0.5 disabled:opacity-60"
                  disabled={saving}
                >
                  {saving ? (
                    <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                      <path d="M21 12a9 9 0 1 1-9-9" />
                      <path d="M21 3v6h-6" />
                    </svg>
                  ) : (
                    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                      <path d="M12 5v14" />
                      <path d="M5 12h14" />
                    </svg>
                  )}
                  Kaydı Oluştur
                </button>
              </div>
            </div>
          </form>
        </motion.section>
      </div>
    </div>
  );
}
