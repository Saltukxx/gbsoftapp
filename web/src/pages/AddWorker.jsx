import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { useDashboard } from '../hooks/useDashboardData.jsx';

const DAY_OPTIONS = [
  { key: 'monday', label: 'Pazartesi' },
  { key: 'tuesday', label: 'Salı' },
  { key: 'wednesday', label: 'Çarşamba' },
  { key: 'thursday', label: 'Perşembe' },
  { key: 'friday', label: 'Cuma' },
  { key: 'saturday', label: 'Cumartesi' },
  { key: 'sunday', label: 'Pazar' }
];

const STATUS_OPTIONS = [
  { value: 'available', label: 'Müsait' },
  { value: 'assigned', label: 'Görevde' },
  { value: 'unavailable', label: 'Müsait Değil' }
];

function createInitialAvailability() {
  return DAY_OPTIONS.reduce((acc, day) => {
    acc[day.key] = { available: false, shifts: [] };
    return acc;
  }, {});
}

function createInitialFormState() {
  const today = new Date().toISOString().slice(0, 10);
  return {
    name: '',
    position: '',
    email: '',
    phone: '',
    startDate: today,
    status: 'available',
    hoursWorkedThisWeek: 0,
    overtimeHours: 0,
    lastWorkDate: '',
    notes: '',
    performance: {
      efficiency: 92,
      reliability: 94,
      rating: 4.5
    },
    preferences: {
      preferredShifts: [],
      shiftPreferences: [],
      maxHoursPerWeek: 40,
      notes: ''
    },
    skills: [],
    homeRegionId: null,
    fixedRegion: false,
    fixedShiftId: null,
    shiftPreferenceWeight: 1,
    mobilityLevel: 2,
    unavailableRegions: [],
    preferredRoles: [],
    regionPreferences: {},
    isBackup: false,
    regionRotationLocked: false,
    consecutiveNightDuties: 0,
    availability: createInitialAvailability(),
    emergencyContact: {
      name: '',
      phone: '',
      relation: ''
    }
  };
}

function SectionTitle({ title, description }) {
  return (
    <div className="flex items-center justify-between">
      <div>
        <p className="text-[11px] uppercase tracking-[0.3em] text-slate-300/70">{title}</p>
        {description && <p className="mt-1 text-xs text-slate-300/70">{description}</p>}
      </div>
    </div>
  );
}

export default function AddWorker({ onBack }) {
  const { state, actions } = useDashboard();
  const [form, setForm] = useState(() => createInitialFormState());
  const [skillInput, setSkillInput] = useState('');
  const [preferredRoleInput, setPreferredRoleInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const shiftOptions = useMemo(
    () => state.shifts.map((shift) => ({ value: shift.id, label: shift.name })),
    [state.shifts]
  );

  const regionOptions = useMemo(
    () => state.regions.map((region) => ({ value: region.id, label: region.name })),
    [state.regions]
  );

  const handleBasicChange = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handlePerformanceChange = (field, value) => {
    setForm((prev) => ({
      ...prev,
      performance: {
        ...prev.performance,
        [field]: value
      }
    }));
  };

  const handlePreferenceChange = (field, value) => {
    setForm((prev) => ({
      ...prev,
      preferences: {
        ...prev.preferences,
        [field]: value
      }
    }));
  };

  const handleEmergencyChange = (field, value) => {
    setForm((prev) => ({
      ...prev,
      emergencyContact: {
        ...prev.emergencyContact,
        [field]: value
      }
    }));
  };

  const togglePreferredShift = (shiftId) => {
    setForm((prev) => {
      const exists = prev.preferences.preferredShifts.includes(shiftId);
      const preferredShifts = exists
        ? prev.preferences.preferredShifts.filter((id) => id !== shiftId)
        : [...prev.preferences.preferredShifts, shiftId];
      const shiftPreferences = exists
        ? prev.preferences.shiftPreferences.filter((pref) => pref.shiftId !== shiftId)
        : [
            ...prev.preferences.shiftPreferences,
            {
              shiftId,
              preferenceLevel: 5,
              priority: 1
            }
          ];
      return {
        ...prev,
        preferences: {
          ...prev.preferences,
          preferredShifts,
          shiftPreferences
        }
      };
    });
  };

  const handleShiftPreferenceField = (shiftId, field, value) => {
    setForm((prev) => {
      const next = prev.preferences.shiftPreferences.map((pref) =>
        pref.shiftId === shiftId
          ? {
              ...pref,
              [field]: field === 'preferenceLevel' || field === 'priority' ? Number(value) : value
            }
          : pref
      );
      return {
        ...prev,
        preferences: {
          ...prev.preferences,
          shiftPreferences: next
        }
      };
    });
  };

  const toggleAvailability = (dayKey, available) => {
    setForm((prev) => ({
      ...prev,
      availability: {
        ...prev.availability,
        [dayKey]: {
          ...prev.availability[dayKey],
          available
        }
      }
    }));
  };

  const toggleAvailabilityShift = (dayKey, shiftId) => {
    setForm((prev) => {
      const current = prev.availability[dayKey] || { available: false, shifts: [] };
      const exists = current.shifts.includes(shiftId);
      const nextShifts = exists
        ? current.shifts.filter((id) => id !== shiftId)
        : [...current.shifts, shiftId];
      return {
        ...prev,
        availability: {
          ...prev.availability,
          [dayKey]: {
            ...current,
            shifts: nextShifts
          }
        }
      };
    });
  };

  const toggleUnavailableRegion = (regionId) => {
    const numericId = Number(regionId);
    setForm((prev) => {
      const exists = prev.unavailableRegions.includes(numericId);
      const unavailableRegions = exists
        ? prev.unavailableRegions.filter((id) => id !== numericId)
        : [...prev.unavailableRegions, numericId];
      return {
        ...prev,
        unavailableRegions
      };
    });
  };

  const handleRegionPreferenceLevel = (regionId, level) => {
    const numericId = Number(regionId);
    const numericLevel = Math.max(0, Math.min(5, Number(level)));
    setForm((prev) => {
      const nextPreferences = { ...prev.regionPreferences };
      if (!numericLevel) {
        delete nextPreferences[numericId];
      } else {
        nextPreferences[numericId] = numericLevel;
      }
      return {
        ...prev,
        regionPreferences: nextPreferences
      };
    });
  };

  const handleAddSkill = () => {
    const trimmed = skillInput.trim();
    if (!trimmed) {
      return;
    }
    const normalized = trimmed.toLowerCase().replace(/\s+/g, '_');
    setForm((prev) => ({
      ...prev,
      skills: prev.skills.includes(normalized)
        ? prev.skills
        : [...prev.skills, normalized]
    }));
    setSkillInput('');
  };

  const handleRemoveSkill = (skill) => {
    setForm((prev) => ({
      ...prev,
      skills: prev.skills.filter((item) => item !== skill)
    }));
  };

  const handleAddPreferredRole = () => {
    const trimmed = preferredRoleInput.trim();
    if (!trimmed) {
      return;
    }
    const normalized = trimmed.toLowerCase().replace(/\s+/g, '_');
    setForm((prev) => ({
      ...prev,
      preferredRoles: prev.preferredRoles.includes(normalized)
        ? prev.preferredRoles
        : [...prev.preferredRoles, normalized]
    }));
    setPreferredRoleInput('');
  };

  const handleRemovePreferredRole = (role) => {
    setForm((prev) => ({
      ...prev,
      preferredRoles: prev.preferredRoles.filter((item) => item !== role)
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError(null);
    if (saving) {
      return;
    }
    if (!form.name.trim() || !form.position.trim() || !form.email.trim() || !form.phone.trim() || !form.startDate) {
      setError('Lütfen zorunlu alanları doldurun.');
      return;
    }

    const availabilityPayload = DAY_OPTIONS.reduce((acc, day) => {
      const info = form.availability[day.key] || { available: false, shifts: [] };
      acc[day.key] = {
        available: !!info.available,
        shifts: (info.shifts || []).map((value) => Number(value))
      };
      return acc;
    }, {});

    const regionPreferencesPayload = Object.entries(form.regionPreferences || {})
      .map(([regionId, level]) => ({
        regionId: Number(regionId),
        preferenceLevel: Math.max(1, Math.min(5, Number(level)))
      }))
      .filter((pref) => Number.isInteger(pref.regionId) && pref.preferenceLevel > 0);

    const hasEmergencyContact = [
      form.emergencyContact.name,
      form.emergencyContact.phone,
      form.emergencyContact.relation
    ].some((value) => (value || '').trim().length > 0);

    const payload = {
      name: form.name.trim(),
      position: form.position.trim(),
      email: form.email.trim(),
      phone: form.phone.trim(),
      startDate: form.startDate,
      status: form.status,
      shiftId: null,
      hoursWorkedThisWeek: Number.isFinite(form.hoursWorkedThisWeek) ? form.hoursWorkedThisWeek : 0,
      overtimeHours: Number.isFinite(form.overtimeHours) ? form.overtimeHours : 0,
      lastWorkDate: form.lastWorkDate || null,
      notes: form.notes ? form.notes : null,
      performance: {
        efficiency: Number.isFinite(form.performance.efficiency) ? form.performance.efficiency : 0,
        reliability: Number.isFinite(form.performance.reliability) ? form.performance.reliability : 0,
        rating: Number.isFinite(form.performance.rating) ? form.performance.rating : 0
      },
      preferences: {
        preferredShifts: form.preferences.preferredShifts,
        maxHoursPerWeek: Number.isFinite(form.preferences.maxHoursPerWeek)
          ? form.preferences.maxHoursPerWeek
          : 40,
        notes: form.preferences.notes || '',
        shiftPreferences: form.preferences.shiftPreferences.map((pref) => ({
          shiftId: pref.shiftId,
          preferenceLevel: pref.preferenceLevel,
          priority: pref.priority,
          notes: pref.notes || null
        }))
      },
      skills: form.skills,
      availability: availabilityPayload,
      emergencyContact: hasEmergencyContact ? {
        name: form.emergencyContact.name,
        phone: form.emergencyContact.phone,
        relation: form.emergencyContact.relation
      } : null,
      homeRegionId: form.homeRegionId ? Number(form.homeRegionId) : null,
      fixedRegion: !!form.fixedRegion,
      fixedShiftId: form.fixedShiftId ? Number(form.fixedShiftId) : null,
      shiftPreferenceWeight: Number(form.shiftPreferenceWeight ?? 1),
      mobilityLevel: Number(form.mobilityLevel ?? 2),
      unavailableRegions: (form.unavailableRegions || []).map((value) => Number(value)),
      preferredRoles: form.preferredRoles,
      isBackup: !!form.isBackup,
      consecutiveNightDuties: Number.isFinite(Number(form.consecutiveNightDuties)) ? Number(form.consecutiveNightDuties) : 0,
      regionRotationLocked: !!form.regionRotationLocked,
      regionPreferences: regionPreferencesPayload
    };

    try {
      setSaving(true);
      await actions.createWorker(payload);
      setForm(createInitialFormState());
      setSkillInput('');
      setPreferredRoleInput('');
      setSaving(false);
      onBack?.();
    } catch (submitError) {
      const message = submitError?.response?.data?.error || submitError?.message || 'Kayıt sırasında hata oluştu.';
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

      <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10 space-y-8">
        <motion.section
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="glass-section p-6 space-y-6"
        >
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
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
              <h1 className="text-3xl font-display text-white">Yeni Personel Kaydı</h1>
              <p className="text-sm text-slate-300/80">
                Temel bilgiler, performans parametreleri ve vardiya tercihleri ile yeni personel ekleyin.
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-slate-200/90">
              <p>Eklenebilecek mevcut vardiya sayısı: {state.shifts.length}</p>
              <p className="text-xs text-slate-400">Formu tamamladıktan sonra kayıt oluşturulacak.</p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-6">
            <section className="rounded-3xl border border-white/10 bg-slate-900/60 p-5 space-y-4">
              <SectionTitle title="Temel Bilgiler" description="Kimlik ve iletişim detaylarını girin." />
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <label className="flex flex-col gap-2 text-sm text-slate-200">
                  <span>Ad Soyad</span>
                  <input
                    type="text"
                    value={form.name}
                    onChange={(event) => handleBasicChange('name', event.target.value)}
                    className="rounded-xl border border-white/10 bg-slate-950/60 px-4 py-2 focus:outline-none focus:ring-2 focus:ring-sky-400"
                    placeholder="Örn. Mehmet Yılmaz"
                    required
                  />
                </label>
                <label className="flex flex-col gap-2 text-sm text-slate-200">
                  <span>Pozisyon</span>
                  <input
                    type="text"
                    value={form.position}
                    onChange={(event) => handleBasicChange('position', event.target.value)}
                    className="rounded-xl border border-white/10 bg-slate-950/60 px-4 py-2 focus:outline-none focus:ring-2 focus:ring-sky-400"
                    placeholder="Örn. Şoför"
                    required
                  />
                </label>
                <label className="flex flex-col gap-2 text-sm text-slate-200">
                  <span>E-posta</span>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(event) => handleBasicChange('email', event.target.value)}
                    className="rounded-xl border border-white/10 bg-slate-950/60 px-4 py-2 focus:outline-none focus:ring-2 focus:ring-sky-400"
                    placeholder="ornek@erzurum.gov.tr"
                    required
                  />
                </label>
                <label className="flex flex-col gap-2 text-sm text-slate-200">
                  <span>Telefon</span>
                  <input
                    type="tel"
                    value={form.phone}
                    onChange={(event) => handleBasicChange('phone', event.target.value)}
                    className="rounded-xl border border-white/10 bg-slate-950/60 px-4 py-2 focus:outline-none focus:ring-2 focus:ring-sky-400"
                    placeholder="+90 ___ ___ __ __"
                    required
                  />
                </label>
                <label className="flex flex-col gap-2 text-sm text-slate-200">
                  <span>Başlangıç Tarihi</span>
                  <input
                    type="date"
                    value={form.startDate}
                    onChange={(event) => handleBasicChange('startDate', event.target.value)}
                    className="rounded-xl border border-white/10 bg-slate-950/60 px-4 py-2 focus:outline-none focus:ring-2 focus:ring-sky-400"
                    required
                  />
                </label>
                <label className="flex flex-col gap-2 text-sm text-slate-200">
                  <span>Durum</span>
                  <select
                    value={form.status}
                    onChange={(event) => handleBasicChange('status', event.target.value)}
                    className="rounded-xl border border-white/10 bg-slate-950/60 px-4 py-2 focus:outline-none focus:ring-2 focus:ring-sky-400"
                    required
                  >
                    {STATUS_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <label className="flex flex-col gap-2 text-sm text-slate-200">
                  <span>Bu Haftaki Çalışma Saati</span>
                  <input
                    type="number"
                    min="0"
                    value={form.hoursWorkedThisWeek}
                    onChange={(event) => handleBasicChange('hoursWorkedThisWeek', Number(event.target.value))}
                    className="rounded-xl border border-white/10 bg-slate-950/60 px-4 py-2 focus:outline-none focus:ring-2 focus:ring-sky-400"
                  />
                </label>
                <label className="flex flex-col gap-2 text-sm text-slate-200">
                  <span>Fazla Mesai</span>
                  <input
                    type="number"
                    min="0"
                    value={form.overtimeHours}
                    onChange={(event) => handleBasicChange('overtimeHours', Number(event.target.value))}
                    className="rounded-xl border border-white/10 bg-slate-950/60 px-4 py-2 focus:outline-none focus:ring-2 focus:ring-sky-400"
                  />
                </label>
                <label className="flex flex-col gap-2 text-sm text-slate-200">
                  <span>Son Çalışma Tarihi</span>
                  <input
                    type="date"
                    value={form.lastWorkDate}
                    onChange={(event) => handleBasicChange('lastWorkDate', event.target.value)}
                    className="rounded-xl border border-white/10 bg-slate-950/60 px-4 py-2 focus:outline-none focus:ring-2 focus:ring-sky-400"
                  />
                </label>
              </div>
              <label className="flex flex-col gap-2 text-sm text-slate-200">
                <span>Notlar</span>
                <textarea
                  value={form.notes}
                  onChange={(event) => handleBasicChange('notes', event.target.value)}
                  rows={3}
                  className="rounded-xl border border-white/10 bg-slate-950/60 px-4 py-2 focus:outline-none focus:ring-2 focus:ring-sky-400"
                  placeholder="İç personel notları"
                />
              </label>
            </section>

            <section className="rounded-3xl border border-white/10 bg-slate-900/60 p-5 space-y-4">
              <SectionTitle title="Politika ve Kısıtlar" description="AI planlayıcıya aktarılacak operasyonel tercihleri belirtin." />
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                <label className="flex flex-col gap-2 text-sm text-slate-200">
                  <span>Ev Bölgesi</span>
                  <select
                    value={form.homeRegionId ?? ''}
                    onChange={(event) => setForm((prev) => ({
                      ...prev,
                      homeRegionId: event.target.value ? Number(event.target.value) : null
                    }))}
                    className="rounded-xl border border-white/10 bg-slate-950/60 px-4 py-2 focus:outline-none focus:ring-2 focus:ring-sky-400"
                  >
                    <option value="">Seçilmedi</option>
                    {regionOptions.map((option) => (
                      <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                  </select>
                </label>

                <div className="flex flex-col gap-2 rounded-2xl border border-white/10 bg-slate-900/70 p-4 text-sm text-slate-200/90">
                  <span className="text-[11px] uppercase tracking-[0.3em] text-slate-300/70">Sabit Bölge</span>
                  <label className="flex items-center justify-between gap-2">
                    <span>Sadece ev bölgesinde görevlendir</span>
                    <input
                      type="checkbox"
                      checked={form.fixedRegion}
                      onChange={(event) => setForm((prev) => ({ ...prev, fixedRegion: event.target.checked }))}
                      className="h-4 w-4 accent-sky-400"
                    />
                  </label>
                </div>

                <label className="flex flex-col gap-2 text-sm text-slate-200">
                  <span>Sabit Vardiya</span>
                  <select
                    value={form.fixedShiftId ?? ''}
                    onChange={(event) => setForm((prev) => ({
                      ...prev,
                      fixedShiftId: event.target.value ? Number(event.target.value) : null
                    }))}
                    className="rounded-xl border border-white/10 bg-slate-950/60 px-4 py-2 focus:outline-none focus:ring-2 focus:ring-sky-400"
                  >
                    <option value="">Sabit vardiya yok</option>
                    {shiftOptions.map((option) => (
                      <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-2 text-sm text-slate-200">
                  <span>Mobilite Seviyesi</span>
                  <input
                    type="range"
                    min="0"
                    max="5"
                    step="1"
                    value={form.mobilityLevel}
                    onChange={(event) => setForm((prev) => ({
                      ...prev,
                      mobilityLevel: Number(event.target.value)
                    }))}
                    className="accent-emerald-400"
                  />
                  <span className="text-xs text-slate-400">Seviye {form.mobilityLevel} • 0 sabit / 5 yüksek mobilite</span>
                </label>

                <label className="flex flex-col gap-2 text-sm text-slate-200">
                  <span>Tercih Ağırlığı</span>
                  <input
                    type="range"
                    min="0"
                    max="3"
                    step="0.1"
                    value={form.shiftPreferenceWeight}
                    onChange={(event) => setForm((prev) => ({
                      ...prev,
                      shiftPreferenceWeight: Number(event.target.value)
                    }))}
                    className="accent-emerald-400"
                  />
                  <span className="text-xs text-slate-400">{Number(form.shiftPreferenceWeight ?? 1).toFixed(1)}x tercih etkisi</span>
                </label>

                <div className="flex flex-col gap-2 rounded-2xl border border-white/10 bg-slate-900/70 p-4 text-sm text-slate-200/90">
                  <span className="text-[11px] uppercase tracking-[0.3em] text-slate-300/70">Yedek Statüsü</span>
                  <label className="flex items-center justify-between gap-2">
                    <span>Yalnızca yedek ekipte planla</span>
                    <input
                      type="checkbox"
                      checked={form.isBackup}
                      onChange={(event) => setForm((prev) => ({ ...prev, isBackup: event.target.checked }))}
                      className="h-4 w-4 accent-sky-400"
                    />
                  </label>
                </div>

                <div className="flex flex-col gap-2 rounded-2xl border border-white/10 bg-slate-900/70 p-4 text-sm text-slate-200/90">
                  <span className="text-[11px] uppercase tracking-[0.3em] text-slate-300/70">Rotasyon Kilidi</span>
                  <label className="flex items-center justify-between gap-2">
                    <span>Rotasyon sırası sabitlensin</span>
                    <input
                      type="checkbox"
                      checked={form.regionRotationLocked}
                      onChange={(event) => setForm((prev) => ({ ...prev, regionRotationLocked: event.target.checked }))}
                      className="h-4 w-4 accent-sky-400"
                    />
                  </label>
                </div>
              </div>

              <div className="rounded-2xl border border-white/10 bg-slate-900/70 p-4 space-y-3 text-sm text-slate-200">
                <span className="text-[11px] uppercase tracking-[0.3em] text-slate-300/70">Görev Almayacağı Bölgeler</span>
                <div className="flex flex-wrap gap-2">
                  {regionOptions.map((region) => {
                    const checked = form.unavailableRegions.includes(region.value);
                    return (
                      <label
                        key={region.value}
                        className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs transition ${checked ? 'border-rose-400/60 bg-rose-500/10 text-rose-100' : 'border-white/10 bg-white/5 text-slate-200/90'}`}
                      >
                        <input
                          type="checkbox"
                          className="h-3.5 w-3.5 rounded border-white/20 bg-slate-900/60 text-rose-400 focus:ring-0"
                          checked={checked}
                          onChange={() => toggleUnavailableRegion(region.value)}
                        />
                        <span>{region.label}</span>
                      </label>
                    );
                  })}
                  {!regionOptions.length && (
                    <span className="text-xs text-slate-400">Bölge bulunamadı.</span>
                  )}
                </div>
              </div>

              <div className="rounded-2xl border border-white/10 bg-slate-900/70 p-4 space-y-3 text-sm text-slate-200">
                <span className="text-[11px] uppercase tracking-[0.3em] text-slate-300/70">Öncelikli Roller</span>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                  <input
                    type="text"
                    value={preferredRoleInput}
                    onChange={(event) => setPreferredRoleInput(event.target.value)}
                    className="w-full sm:w-72 rounded-xl border border-white/10 bg-slate-950/60 px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-sky-400"
                    placeholder="Örn. supervisor"
                  />
                  <button
                    type="button"
                    onClick={handleAddPreferredRole}
                    className="inline-flex items-center gap-2 rounded-xl border border-white/10 px-4 py-2 text-xs text-slate-200 hover:border-sky-400/60"
                  >
                    Rol Ekle
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {form.preferredRoles.map((role) => (
                    <span key={role} className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-slate-950/60 px-3 py-1 text-xs text-slate-200">
                      {role}
                      <button
                        type="button"
                        onClick={() => handleRemovePreferredRole(role)}
                        className="text-slate-400 hover:text-rose-300"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                  {!form.preferredRoles.length && (
                    <span className="text-xs text-slate-400">Henüz rol önceliği eklenmedi.</span>
                  )}
                </div>
              </div>

              <div className="rounded-2xl border border-white/10 bg-slate-900/70 p-4 space-y-3 text-sm text-slate-200">
                <span className="text-[11px] uppercase tracking-[0.3em] text-slate-300/70">Bölge Tercih Seviyeleri</span>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {regionOptions.map((region) => {
                    const level = form.regionPreferences[region.value] || 0;
                    return (
                      <div key={region.value} className="rounded-xl border border-white/10 bg-slate-950/50 p-3 space-y-2">
                        <div className="flex items-center justify-between text-xs text-slate-300/80">
                          <span className="font-medium text-white/90">{region.label}</span>
                          <span>Seviye {level}</span>
                        </div>
                        <input
                          type="range"
                          min="0"
                          max="5"
                          step="1"
                          value={level}
                          onChange={(event) => handleRegionPreferenceLevel(region.value, event.target.value)}
                          className="w-full accent-sky-400"
                        />
                        <p className="text-[11px] text-slate-400">0 kapalı, 5 yüksek tercih</p>
                      </div>
                    );
                  })}
                  {!regionOptions.length && (
                    <span className="text-xs text-slate-400">Henüz bölge tanımı yok.</span>
                  )}
                </div>
              </div>
            </section>

            <section className="rounded-3xl border border-white/10 bg-slate-900/60 p-5 space-y-4">
              <SectionTitle title="Performans ve Yetkinlik" description="Opsiyonel performans metriklerini ve yetenekleri tanımlayın." />
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <label className="flex flex-col gap-2 text-sm text-slate-200">
                  <span>Verimlilik (%)</span>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={form.performance.efficiency}
                    onChange={(event) => handlePerformanceChange('efficiency', Number(event.target.value))}
                    className="rounded-xl border border-white/10 bg-slate-950/60 px-4 py-2 focus:outline-none focus:ring-2 focus:ring-sky-400"
                  />
                </label>
                <label className="flex flex-col gap-2 text-sm text-slate-200">
                  <span>Güvenilirlik (%)</span>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={form.performance.reliability}
                    onChange={(event) => handlePerformanceChange('reliability', Number(event.target.value))}
                    className="rounded-xl border border-white/10 bg-slate-950/60 px-4 py-2 focus:outline-none focus:ring-2 focus:ring-sky-400"
                  />
                </label>
                <label className="flex flex-col gap-2 text-sm text-slate-200">
                  <span>Puan (1-5)</span>
                  <input
                    type="number"
                    min="1"
                    max="5"
                    step="0.1"
                    value={form.performance.rating}
                    onChange={(event) => handlePerformanceChange('rating', Number(event.target.value))}
                    className="rounded-xl border border-white/10 bg-slate-950/60 px-4 py-2 focus:outline-none focus:ring-2 focus:ring-sky-400"
                  />
                </label>
              </div>
              <div className="flex flex-col gap-3">
                <div className="flex flex-col sm:flex-row sm:items-center sm:gap-3">
                  <input
                    type="text"
                    value={skillInput}
                    onChange={(event) => setSkillInput(event.target.value)}
                    className="w-full sm:w-80 rounded-xl border border-white/10 bg-slate-950/60 px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-sky-400"
                    placeholder="Yeni yetenek kodu (örn. driver)"
                  />
                  <button
                    type="button"
                    onClick={handleAddSkill}
                    className="mt-2 sm:mt-0 inline-flex items-center gap-2 rounded-xl border border-white/10 px-4 py-2 text-xs text-slate-200 hover:border-sky-400/60"
                  >
                    Yetenek Ekle
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {form.skills.map((skill) => (
                    <span key={skill} className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-slate-950/60 px-3 py-1 text-xs text-slate-200">
                      {skill}
                      <button
                        type="button"
                        onClick={() => handleRemoveSkill(skill)}
                        className="text-slate-400 hover:text-rose-300"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                  {!form.skills.length && (
                    <span className="text-xs text-slate-400">Henüz yetenek eklenmedi.</span>
                  )}
                </div>
              </div>
            </section>

            <section className="rounded-3xl border border-white/10 bg-slate-900/60 p-5 space-y-4">
              <SectionTitle title="Tercihler ve Haftalık Plan" description="Vardiya tercihleri ve saat limitlerini belirleyin." />
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <label className="flex flex-col gap-2 text-sm text-slate-200">
                  <span>Maksimum Saat / Hafta</span>
                  <input
                    type="number"
                    min="1"
                    value={form.preferences.maxHoursPerWeek}
                    onChange={(event) => handlePreferenceChange('maxHoursPerWeek', Number(event.target.value))}
                    className="rounded-xl border border-white/10 bg-slate-950/60 px-4 py-2 focus:outline-none focus:ring-2 focus:ring-sky-400"
                  />
                </label>
                <label className="flex flex-col gap-2 text-sm text-slate-200">
                  <span>Tercih Notu</span>
                  <input
                    type="text"
                    value={form.preferences.notes}
                    onChange={(event) => handlePreferenceChange('notes', event.target.value)}
                    className="rounded-xl border border-white/10 bg-slate-950/60 px-4 py-2 focus:outline-none focus:ring-2 focus:ring-sky-400"
                    placeholder="Örn. Sabah vardiyasını tercih eder."
                  />
                </label>
              </div>
              <div>
                <p className="text-xs uppercase tracking-[0.25em] text-slate-300/60 mb-3">Tercih Edilen Vardiyalar</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {shiftOptions.map((shift) => {
                    const checked = form.preferences.preferredShifts.includes(shift.value);
                    return (
                      <label key={shift.value} className={`flex items-center gap-2 rounded-2xl border px-3 py-2 text-sm transition ${checked ? 'border-sky-400/60 bg-sky-500/10 text-white' : 'border-white/10 bg-slate-950/40 text-slate-200/90'}`}>
                        <input
                          type="checkbox"
                          className="h-4 w-4 rounded border-white/20 bg-slate-900/60 text-sky-400 focus:ring-0"
                          checked={checked}
                          onChange={() => togglePreferredShift(shift.value)}
                        />
                        {shift.label}
                      </label>
                    );
                  })}
                  {!shiftOptions.length && (
                    <span className="text-xs text-slate-400">Önce vardiya tanımlayın.</span>
                  )}
                </div>
                {form.preferences.shiftPreferences.length > 0 && (
                  <div className="mt-4 space-y-3">
                    {form.preferences.shiftPreferences.map((pref) => {
                      const shiftInfo = shiftOptions.find((option) => option.value === pref.shiftId);
                      if (!shiftInfo) {
                        return null;
                      }
                      return (
                        <div key={pref.shiftId} className="rounded-2xl border border-white/10 bg-slate-950/40 p-4 space-y-3">
                          <div className="flex items-center justify-between text-sm text-slate-200">
                            <span className="font-semibold text-white">{shiftInfo.label}</span>
                            <span className="text-xs text-slate-400">Öncelik {pref.priority}</span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-200/90">
                            <label className="flex flex-col gap-2">
                              <span>Tercih Seviyesi (1-5)</span>
                              <input
                                type="range"
                                min="1"
                                max="5"
                                value={pref.preferenceLevel}
                                onChange={(event) => handleShiftPreferenceField(pref.shiftId, 'preferenceLevel', Number(event.target.value))}
                                className="w-full"
                              />
                              <span className="text-[11px] text-slate-400">Seviye: {pref.preferenceLevel}</span>
                            </label>
                            <label className="flex flex-col gap-2">
                              <span>Öncelik</span>
                              <select
                                value={pref.priority}
                                onChange={(event) => handleShiftPreferenceField(pref.shiftId, 'priority', Number(event.target.value))}
                                className="rounded-xl border border-white/10 bg-slate-950/60 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-sky-400"
                              >
                                <option value={1}>Normal</option>
                                <option value={2}>Yüksek</option>
                                <option value={3}>Kritik</option>
                                <option value={4}>Sabit</option>
                                <option value={5}>Kilit</option>
                              </select>
                            </label>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>

            <section className="rounded-3xl border border-white/10 bg-slate-900/60 p-5 space-y-4">
              <SectionTitle title="Haftalık Müsaitlik" description="Hangi gün ve vardiyalarda görev alabileceğini seçin." />
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {DAY_OPTIONS.map((day) => {
                  const availability = form.availability[day.key];
                  const isAvailable = availability?.available;
                  return (
                    <div key={day.key} className="rounded-2xl border border-white/10 bg-slate-950/50 p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-semibold text-white">{day.label}</span>
                        <label className="inline-flex items-center gap-2 text-xs text-slate-300/70">
                          <span>{isAvailable ? 'Müsait' : 'Kapalı'}</span>
                          <input
                            type="checkbox"
                            className="h-4 w-4 accent-sky-400"
                            checked={isAvailable}
                            onChange={(event) => toggleAvailability(day.key, event.target.checked)}
                          />
                        </label>
                      </div>
                      <div className="space-y-2 text-xs text-slate-300/70">
                        <p>Vardiya Slotları</p>
                        <div className="flex flex-wrap gap-2">
                          {shiftOptions.map((shift) => {
                            const checked = availability?.shifts.includes(shift.value);
                            return (
                              <label
                                key={shift.value}
                                className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 transition ${checked ? 'border-sky-400/60 bg-sky-500/10 text-white' : 'border-white/10 bg-white/5 text-slate-200/90'}`}
                              >
                                <input
                                  type="checkbox"
                                  className="h-3.5 w-3.5 rounded border-white/20 bg-slate-900/60 text-sky-400 focus:ring-0"
                                  checked={checked}
                                  onChange={() => toggleAvailabilityShift(day.key, shift.value)}
                                  disabled={!isAvailable}
                                />
                                <span>{shift.label}</span>
                              </label>
                            );
                          })}
                          {!shiftOptions.length && (
                            <span>Vardiya tanımsız.</span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="rounded-3xl border border-white/10 bg-slate-900/60 p-5 space-y-4">
              <SectionTitle title="Acil Durum İletişimi" description="Opsiyonel acil durum kişisini ekleyin." />
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <label className="flex flex-col gap-2 text-sm text-slate-200">
                  <span>İsim</span>
                  <input
                    type="text"
                    value={form.emergencyContact.name}
                    onChange={(event) => handleEmergencyChange('name', event.target.value)}
                    className="rounded-xl border border-white/10 bg-slate-950/60 px-4 py-2 focus:outline-none focus:ring-2 focus:ring-sky-400"
                    placeholder="Yakın kişi adı"
                  />
                </label>
                <label className="flex flex-col gap-2 text-sm text-slate-200">
                  <span>Telefon</span>
                  <input
                    type="tel"
                    value={form.emergencyContact.phone}
                    onChange={(event) => handleEmergencyChange('phone', event.target.value)}
                    className="rounded-xl border border-white/10 bg-slate-950/60 px-4 py-2 focus:outline-none focus:ring-2 focus:ring-sky-400"
                    placeholder="+90 ___ ___ __ __"
                  />
                </label>
                <label className="flex flex-col gap-2 text-sm text-slate-200">
                  <span>Yakınlık</span>
                  <input
                    type="text"
                    value={form.emergencyContact.relation}
                    onChange={(event) => handleEmergencyChange('relation', event.target.value)}
                    className="rounded-xl border border-white/10 bg-slate-950/60 px-4 py-2 focus:outline-none focus:ring-2 focus:ring-sky-400"
                    placeholder="Örn. Eş, kardeş"
                  />
                </label>
              </div>
            </section>

            {error && (
              <div className="rounded-2xl border border-rose-400/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-100">
                {error}
              </div>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <p className="text-xs text-slate-400">Formu kaydederek personel kaydını sisteme eklemiş olursunuz.</p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setForm(createInitialFormState());
                    setSkillInput('');
                    setError(null);
                  }}
                  className="inline-flex items-center gap-2 rounded-xl border border-white/10 px-4 py-2 text-xs text-slate-200 hover:border-sky-400/60"
                  disabled={saving}
                >
                  Formu Temizle
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-sky-500 px-5 py-2.5 text-sm font-semibold text-white shadow-glow transition hover:-translate-y-0.5 disabled:opacity-60"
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
                  Personeli Kaydet
                </button>
              </div>
            </div>
          </form>
        </motion.section>
      </div>
    </div>
  );
}
