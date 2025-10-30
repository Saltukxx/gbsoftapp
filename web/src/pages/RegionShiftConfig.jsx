import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { useDashboard } from '../hooks/useDashboardData.jsx';

const emptyRequirement = () => ({ role: '', requiredCount: 1, notes: '' });

function RequirementListEditor({ requirements, onChange }) {
  const handleChange = (index, field, value) => {
    const next = requirements.map((item, idx) => (idx === index ? { ...item, [field]: value } : item));
    onChange(next);
  };

  const handleAdd = () => {
    onChange([...requirements, emptyRequirement()]);
  };

  const handleRemove = (index) => {
    const next = requirements.filter((_, idx) => idx !== index);
    onChange(next.length ? next : [emptyRequirement()]);
  };

  return (
    <div className="space-y-2">
      {requirements.map((req, index) => (
        <div key={index} className="flex flex-col gap-2 rounded-2xl border border-white/10 bg-white/5 p-3 md:flex-row md:items-center">
          <input
            value={req.role}
            onChange={(event) => handleChange(index, 'role', event.target.value)}
            placeholder="Rol (örn. driver)"
            className="w-full rounded-xl border border-white/10 bg-slate-950/60 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-sky-400"
          />
          <input
            type="number"
            min="1"
            value={req.requiredCount}
            onChange={(event) => handleChange(index, 'requiredCount', Number(event.target.value))}
            placeholder="Adet"
            className="w-full rounded-xl border border-white/10 bg-slate-950/60 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-sky-400 md:w-24"
          />
          <input
            value={req.notes || ''}
            onChange={(event) => handleChange(index, 'notes', event.target.value)}
            placeholder="Not (isteğe bağlı)"
            className="w-full rounded-xl border border-white/10 bg-slate-950/60 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-sky-400"
          />
          <button
            type="button"
            onClick={() => handleRemove(index)}
            className="inline-flex items-center justify-center rounded-xl border border-white/10 px-3 py-2 text-xs text-slate-300 hover:border-rose-400/60 hover:text-rose-200"
          >
            Sil
          </button>
        </div>
      ))}
      <button
        type="button"
        onClick={handleAdd}
        className="inline-flex items-center gap-2 rounded-xl border border-white/10 px-3 py-1 text-xs text-slate-200 hover:border-sky-400/60"
      >
        <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
          <path d="M12 5v14" />
          <path d="M5 12h14" />
        </svg>
        Rol Gereksinimi Ekle
      </button>
    </div>
  );
}

function RegionCard({ region, configs, onEditConfig, onDeleteConfig }) {
  return (
    <motion.article
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35 }}
      className="glass-section p-6 space-y-5"
    >
      <div className="flex flex-col gap-1">
        <p className="text-[11px] uppercase tracking-[0.35em] text-slate-300/70">Bölge</p>
        <h2 className="text-2xl font-display text-white">{region?.name || 'Genel Bölge'}</h2>
        {region?.description && (
          <p className="text-sm text-slate-300/70">{region.description}</p>
        )}
      </div>

      <div className="space-y-4">
        {configs.map((config) => (
          <div key={config.id} className="rounded-3xl border border-white/10 bg-slate-900/60 p-4 space-y-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <p className="text-sm font-medium text-white">{config.shiftName}</p>
                <p className="text-xs text-slate-400">{config.startTime} - {config.endTime}</p>
                {config.shiftDescription && (
                  <p className="mt-1 text-xs text-slate-400">{config.shiftDescription}</p>
                )}
              </div>
              <div className="flex items-center gap-2">
                <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-slate-200/80">Öncelik {config.priority}</span>
                <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-slate-200/80">Hedef {config.requiredTeamSize} kişi</span>
                <button
                  type="button"
                  onClick={() => onEditConfig(config)}
                  className="inline-flex items-center gap-1 rounded-xl border border-white/10 px-3 py-1 text-xs text-slate-200 hover:border-sky-400/60"
                >
                  Düzenle
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteConfig(config)}
                  className="inline-flex items-center gap-1 rounded-xl border border-white/10 px-3 py-1 text-xs text-rose-200 hover:border-rose-400/60"
                >
                  Sil
                </button>
              </div>
            </div>

            {config.requirements.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {config.requirements.map((req, idx) => (
                  <span key={idx} className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/5 px-2 py-1 text-[11px] text-slate-200/80">
                    {req.role} ({req.requiredCount})
                    {req.notes && <span className="text-[10px] text-slate-400">{req.notes}</span>}
                  </span>
                ))}
              </div>
            )}
          </div>
        ))}
        {configs.length === 0 && (
          <div className="rounded-3xl border border-dashed border-white/10 bg-white/5 p-4 text-xs text-slate-300/70">
            Bu bölge için tanımlı vardiya yapılandırması bulunmuyor.
          </div>
        )}
      </div>
    </motion.article>
  );
}

export default function RegionShiftConfig({ onBack }) {
  const { state, actions } = useDashboard();
  const [newRegion, setNewRegion] = useState({ name: '', description: '' });
  const [regionError, setRegionError] = useState(null);
  const [regionSaving, setRegionSaving] = useState(false);
  const [editingRegion, setEditingRegion] = useState(null);

  const [configForm, setConfigForm] = useState(null);
  const [configError, setConfigError] = useState(null);
  const [configSaving, setConfigSaving] = useState(false);

  const shifts = state.shifts || [];
  const regions = state.regions || [];

  const grouped = useMemo(() => {
    const map = new Map();
    const configs = state.regionShiftConfigs || [];

    configs.forEach((config) => {
      const key = config.regionId ?? 'general';
      if (!map.has(key)) {
        const region = regions.find((item) => item.id === config.regionId) || null;
        map.set(key, { region, configs: [] });
      }
      map.get(key).configs.push(config);
    });

    regions.forEach((region) => {
      if (!map.has(region.id)) {
        map.set(region.id, { region, configs: [] });
      }
    });

    return Array.from(map.values()).map((entry) => ({
      region: entry.region,
      configs: entry.configs.sort((a, b) => {
        if (b.priority !== a.priority) {
          return b.priority - a.priority;
        }
        return (a.startTime || '').localeCompare(b.startTime || '');
      })
    }));
  }, [regions, state.regionShiftConfigs]);

  const resetConfigForm = () => {
    setConfigForm(null);
    setConfigError(null);
  };

  const startCreateConfig = () => {
    const firstRegionId = regions[0]?.id ?? '';
    const firstShiftId = shifts[0]?.id ?? '';
    setConfigForm({
      id: null,
      regionId: firstRegionId,
      shiftId: firstShiftId,
      requiredTeamSize: 4,
      priority: 1,
      requirements: [emptyRequirement()]
    });
    setConfigError(null);
  };

  const startEditConfig = (config) => {
    setConfigForm({
      id: config.id,
      regionId: config.regionId,
      shiftId: config.shiftId,
      requiredTeamSize: config.requiredTeamSize,
      priority: config.priority,
      requirements: (config.requirements || []).length
        ? config.requirements.map((req) => ({
            role: req.role,
            requiredCount: req.requiredCount,
            notes: req.notes || ''
          }))
        : [emptyRequirement()]
    });
    setConfigError(null);
  };

  const handleConfigChange = (field, value) => {
    setConfigForm((prev) => (prev ? { ...prev, [field]: value } : prev));
  };

  const handleSubmitRegion = async (event) => {
    event.preventDefault();
    setRegionError(null);

    if (!newRegion.name.trim()) {
      setRegionError('Bölge adı zorunludur.');
      return;
    }

    setRegionSaving(true);
    try {
      await actions.createRegion({
        name: newRegion.name.trim(),
        description: newRegion.description.trim() || null
      });
      setNewRegion({ name: '', description: '' });
    } catch (error) {
      setRegionError(error?.response?.data?.error || error?.message || 'Bölge oluşturulamadı.');
    } finally {
      setRegionSaving(false);
    }
  };

  const handleUpdateRegion = async (event) => {
    event.preventDefault();
    if (!editingRegion) return;
    if (!editingRegion.name.trim()) {
      setRegionError('Bölge adı zorunludur.');
      return;
    }
    setRegionSaving(true);
    try {
      await actions.updateRegion(editingRegion.id, {
        name: editingRegion.name.trim(),
        description: editingRegion.description.trim() || null
      });
      setEditingRegion(null);
    } catch (error) {
      setRegionError(error?.response?.data?.error || error?.message || 'Bölge güncellenemedi.');
    } finally {
      setRegionSaving(false);
    }
  };

  const handleDeleteRegion = async (region) => {
    if (!window.confirm(`${region.name} bölgesini silmek istediğinize emin misiniz?`)) {
      return;
    }
    try {
      await actions.deleteRegion(region.id);
    } catch (error) {
      setRegionError(error?.response?.data?.error || error?.message || 'Bölge silinemedi.');
    }
  };

  const handleSubmitConfig = async (event) => {
    event.preventDefault();
    if (!configForm) return;
    setConfigError(null);

    const requirements = (configForm.requirements || [])
      .map((req) => ({
        role: req.role.trim(),
        requiredCount: Number(req.requiredCount) || 1,
        notes: req.notes ? req.notes.trim() : null
      }))
      .filter((req) => req.role);

    if (!configForm.regionId) {
      setConfigError('Bölge seçmelisiniz.');
      return;
    }
    if (!configForm.shiftId) {
      setConfigError('Vardiya seçmelisiniz.');
      return;
    }

    setConfigSaving(true);
    try {
      const payload = {
        regionId: Number(configForm.regionId),
        shiftId: Number(configForm.shiftId),
        requiredTeamSize: Number(configForm.requiredTeamSize) || 1,
        priority: Number(configForm.priority) || 1,
        requirements
      };

      if (configForm.id) {
        await actions.updateRegionShift(configForm.id, payload);
      } else {
        await actions.createRegionShift(payload);
      }
      resetConfigForm();
    } catch (error) {
      setConfigError(error?.response?.data?.error || error?.message || 'Vardiya yapılandırması kaydedilemedi.');
    } finally {
      setConfigSaving(false);
    }
  };

  const handleDeleteConfig = async (config) => {
    if (!window.confirm(`${config.regionName || 'Bölge'} - ${config.shiftName} yapılandırmasını silmek istiyor musunuz?`)) {
      return;
    }
    try {
      await actions.deleteRegionShift(config.id);
    } catch (error) {
      setConfigError(error?.response?.data?.error || error?.message || 'Yapılandırma silinemedi.');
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

      <div className="relative z-10 mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-10 space-y-6">
        <motion.section
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="glass-section p-6 flex flex-col gap-4"
        >
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs uppercase tracking-[0.35em] text-slate-300/70">Operasyonel Bölgeler</p>
              <h1 className="text-2xl font-display text-white">Vardiya Bölgeleri &amp; Rol Gereksinimleri</h1>
              <p className="text-sm text-slate-300/80">
                Vardiya planlama motorunun kullandığı bölge, vardiya ve rol kısıtlarını düzenleyin.
              </p>
            </div>
            {onBack && (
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
            )}
          </div>
          <p className="text-xs text-slate-300/80">
            Değişiklikler planlama çıktısını doğrudan etkiler. Alanları doldurup kaydettiğinizde veriler yenilenir.
          </p>
        </motion.section>

        <motion.section
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.05 }}
          className="glass-section p-6 space-y-6"
        >
          <div className="flex flex-col gap-3">
            <h2 className="text-lg font-display text-white">Bölge Yönetimi</h2>
            <form onSubmit={editingRegion ? handleUpdateRegion : handleSubmitRegion} className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <input
                value={(editingRegion ? editingRegion.name : newRegion.name)}
                onChange={(event) => {
                  const value = event.target.value;
                  if (editingRegion) {
                    setEditingRegion((prev) => ({ ...prev, name: value }));
                  } else {
                    setNewRegion((prev) => ({ ...prev, name: value }));
                  }
                }}
                placeholder="Bölge adı"
                className="rounded-xl border border-white/10 bg-slate-950/60 px-4 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-sky-400"
                required
              />
              <input
                value={(editingRegion ? editingRegion.description || '' : newRegion.description)}
                onChange={(event) => {
                  const value = event.target.value;
                  if (editingRegion) {
                    setEditingRegion((prev) => ({ ...prev, description: value }));
                  } else {
                    setNewRegion((prev) => ({ ...prev, description: value }));
                  }
                }}
                placeholder="Açıklama (opsiyonel)"
                className="rounded-xl border border-white/10 bg-slate-950/60 px-4 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-sky-400 md:col-span-2"
              />
              <div className="flex gap-2">
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-sky-500 px-4 py-2 text-sm font-semibold text-white shadow-glow disabled:opacity-60"
                  disabled={regionSaving}
                >
                  {regionSaving ? 'Kaydediliyor...' : editingRegion ? 'Bölgeyi Güncelle' : 'Yeni Bölge Ekle'}
                </button>
                {editingRegion && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingRegion(null);
                      setRegionError(null);
                    }}
                    className="inline-flex items-center gap-2 rounded-xl border border-white/10 px-4 py-2 text-sm text-slate-200 hover:border-slate-300/60"
                  >
                    İptal
                  </button>
                )}
              </div>
            </form>
            {regionError && (
              <span className="text-xs text-rose-200">{regionError}</span>
            )}
          </div>

          <div className="space-y-2">
            {regions.map((region) => (
              <div key={region.id} className="flex flex-col gap-2 rounded-2xl border border-white/10 bg-slate-900/60 p-4 md:flex-row md:items-center md:justify-between">
                <div>
                  <p className="text-sm font-medium text-white">{region.name}</p>
                  {region.description && (
                    <p className="text-xs text-slate-400">{region.description}</p>
                  )}
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingRegion({ ...region })}
                    className="inline-flex items-center gap-2 rounded-xl border border-white/10 px-3 py-1 text-xs text-slate-200 hover:border-sky-400/60"
                  >
                    Düzenle
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteRegion(region)}
                    className="inline-flex items-center gap-2 rounded-xl border border-white/10 px-3 py-1 text-xs text-rose-200 hover:border-rose-400/60"
                  >
                    Sil
                  </button>
                </div>
              </div>
            ))}
            {regions.length === 0 && (
              <div className="rounded-2xl border border-dashed border-white/10 bg-white/5 p-4 text-xs text-slate-300/70">
                Tanımlı bölge bulunmuyor.
              </div>
            )}
          </div>
        </motion.section>

        <motion.section
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.1 }}
          className="glass-section p-6 space-y-6"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-display text-white">Vardiya Yapılandırmaları</h2>
              <p className="text-xs text-slate-300/70">Her bölge ve vardiya için ekip büyüklüğü ve rol gereksinimlerini düzenleyin.</p>
            </div>
            <div className="flex gap-2">
              {configForm ? (
                <button
                  type="button"
                  onClick={resetConfigForm}
                  className="inline-flex items-center gap-2 rounded-xl border border-white/10 px-3 py-1 text-xs text-slate-200 hover:border-rose-400/60"
                >
                  İptal Et
                </button>
              ) : (
                <button
                  type="button"
                  onClick={startCreateConfig}
                  className="inline-flex items-center gap-2 rounded-xl border border-white/10 px-3 py-1 text-xs text-slate-200 hover:border-sky-400/60"
                >
                  <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                    <path d="M12 5v14" />
                    <path d="M5 12h14" />
                  </svg>
                  Yeni Yapılandırma
                </button>
              )}
            </div>
          </div>

          {configForm && (
            <form onSubmit={handleSubmitConfig} className="space-y-4 rounded-3xl border border-white/10 bg-slate-900/60 p-4">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <label className="flex flex-col gap-2 text-sm text-slate-200">
                  <span>Bölge</span>
                  <select
                    value={configForm.regionId ?? ''}
                    onChange={(event) => handleConfigChange('regionId', event.target.value)}
                    className="rounded-xl border border-white/10 bg-slate-950/60 px-4 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-sky-400"
                    required
                  >
                    <option value="">Bölge seçin</option>
                    {regions.map((region) => (
                      <option key={region.id} value={region.id}>{region.name}</option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-2 text-sm text-slate-200">
                  <span>Vardiya</span>
                  <select
                    value={configForm.shiftId ?? ''}
                    onChange={(event) => handleConfigChange('shiftId', event.target.value)}
                    className="rounded-xl border border-white/10 bg-slate-950/60 px-4 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-sky-400"
                    required
                  >
                    <option value="">Vardiya seçin</option>
                    {shifts.map((shift) => (
                      <option key={shift.id} value={shift.id}>{shift.name} ({shift.startTime} - {shift.endTime})</option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-2 text-sm text-slate-200">
                  <span>Hedef Kadro</span>
                  <input
                    type="number"
                    min="1"
                    value={configForm.requiredTeamSize}
                    onChange={(event) => handleConfigChange('requiredTeamSize', Number(event.target.value))}
                    className="rounded-xl border border-white/10 bg-slate-950/60 px-4 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-sky-400"
                    required
                  />
                </label>
                <label className="flex flex-col gap-2 text-sm text-slate-200">
                  <span>Öncelik</span>
                  <input
                    type="number"
                    min="1"
                    value={configForm.priority}
                    onChange={(event) => handleConfigChange('priority', Number(event.target.value))}
                    className="rounded-xl border border-white/10 bg-slate-950/60 px-4 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-sky-400"
                    required
                  />
                </label>
              </div>

              <div className="space-y-2">
                <p className="text-xs uppercase tracking-[0.2em] text-slate-300/70">Rol Gereksinimleri</p>
                <RequirementListEditor
                  requirements={configForm.requirements}
                  onChange={(list) => handleConfigChange('requirements', list)}
                />
              </div>

              {configError && (
                <div className="rounded-2xl border border-rose-400/40 bg-rose-500/10 px-4 py-2 text-xs text-rose-100">
                  {configError}
                </div>
              )}

              <div className="flex gap-2">
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-sky-500 px-4 py-2 text-sm font-semibold text-white shadow-glow disabled:opacity-60"
                  disabled={configSaving}
                >
                  {configSaving ? 'Kaydediliyor...' : configForm.id ? 'Yapılandırmayı Güncelle' : 'Yeni Yapılandırma Oluştur'}
                </button>
                <button
                  type="button"
                  onClick={resetConfigForm}
                  className="inline-flex items-center gap-2 rounded-xl border border-white/10 px-4 py-2 text-sm text-slate-200 hover:border-slate-300/60"
                >
                  İptal
                </button>
              </div>
            </form>
          )}
        </motion.section>

        <div className="space-y-6 pb-8">
          {grouped.map((entry, index) => (
            <RegionCard
              key={entry.region?.id ?? `general-${index}`}
              region={entry.region}
              configs={entry.configs}
              onEditConfig={startEditConfig}
              onDeleteConfig={handleDeleteConfig}
            />
          ))}
          {grouped.length === 0 && (
            <div className="glass-section p-6 text-sm text-slate-300/70">
              Tanımlı vardiya yapılandırması bulunmuyor.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
