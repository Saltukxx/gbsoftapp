import React, { useEffect, useMemo, useState } from 'react';

const dateToInputValue = (date) => date.toISOString().slice(0, 10);

const ANALYSIS_INDICES = [
  { key: 'ndvi_mean', label: 'NDVI', description: 'Bitki örtüsü sağlığı' },
  { key: 'ndwi_mean', label: 'NDWI', description: 'Su kaynakları' },
  { key: 'ndbi_mean', label: 'NDBI', description: 'Yapılaşma yoğunluğu' },
  { key: 'lst_mean', label: 'LST', description: 'Yüzey sıcaklığı (K)' }
];

export default function SatelliteProcessing({ onBack }) {
  const [regions, setRegions] = useState([]);
  const [selectedRegion, setSelectedRegion] = useState('');
  const [startDate, setStartDate] = useState(() => {
    const now = new Date();
    const sevenDaysAgo = new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000);
    return dateToInputValue(sevenDaysAgo);
  });
  const [endDate, setEndDate] = useState(() => dateToInputValue(new Date()));
  const [maxCloud, setMaxCloud] = useState(0.3);
  const [includeVisualization, setIncludeVisualization] = useState(false);
  const [isFetchingData, setIsFetchingData] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [statusMessage, setStatusMessage] = useState(null);
  const [errorMessage, setErrorMessage] = useState(null);
  const [latestAnalysis, setLatestAnalysis] = useState(null);
  const [analysisHistory, setAnalysisHistory] = useState([]);

  useEffect(() => {
    fetchRegions();
  }, []);

  useEffect(() => {
    if (!selectedRegion && regions.length > 0) {
      setSelectedRegion(regions[0].name);
    }
  }, [regions, selectedRegion]);

  useEffect(() => {
    if (selectedRegion) {
      loadLatestAnalysis(selectedRegion);
      loadAnalysisHistory(selectedRegion);
    }
  }, [selectedRegion]);

  const fetchRegions = async () => {
    try {
      const response = await fetch('/api/satellite/regions');
      if (!response.ok) {
        throw new Error('Bölgeler alınamadı');
      }
      const data = await response.json();
      setRegions(data);
    } catch (err) {
      setErrorMessage(err.message);
    }
  };

  const handleFetchData = async () => {
    if (!selectedRegion) {
      return;
    }

    setIsFetchingData(true);
    setStatusMessage('Uydu verisi çekiliyor...');
    setErrorMessage(null);

    try {
      const payload = {
        region: selectedRegion,
        start_date: startDate,
        end_date: endDate,
        max_cloud_coverage: Number(maxCloud),
        bands: ['B2', 'B3', 'B4', 'B8', 'B11', 'B12']
      };

      const response = await fetch('/api/satellite/data', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        throw new Error(error.detail || 'Veri çekme işlemi başarısız oldu');
      }

      const result = await response.json();
      setStatusMessage(`Veri kaydı oluşturuldu (#${result.id})`);
      loadLatestAnalysis(selectedRegion);
      loadAnalysisHistory(selectedRegion);
    } catch (err) {
      setErrorMessage(err.message);
    } finally {
      setIsFetchingData(false);
    }
  };

  const handleRunAnalysis = async () => {
    if (!selectedRegion) {
      return;
    }

    setIsAnalyzing(true);
    setStatusMessage('Analiz işlemi başlatıldı...');
    setErrorMessage(null);

    try {
      const payload = {
        region: selectedRegion,
        analysis_type: 'full_analysis',
        include_visualization: includeVisualization
      };

      const response = await fetch('/api/satellite/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        throw new Error(error.detail || 'Analiz işlemi başarısız oldu');
      }

      const result = await response.json();
      setLatestAnalysis(result);
      setStatusMessage('Analiz tamamlandı ve kaydedildi');
      loadAnalysisHistory(selectedRegion);
    } catch (err) {
      setErrorMessage(err.message);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const loadLatestAnalysis = async (region) => {
    try {
      const response = await fetch(`/api/satellite/analysis/${region}?limit=1`);
      if (!response.ok) {
        return;
      }
      const data = await response.json();
      setLatestAnalysis(data.length > 0 ? data[0] : null);
    } catch (err) {
      console.error('Son analiz alınamadı:', err);
    }
  };

  const loadAnalysisHistory = async (region) => {
    try {
      const response = await fetch(`/api/satellite/analysis/${region}?limit=5`);
      if (!response.ok) {
        return;
      }
      const data = await response.json();
      setAnalysisHistory(data);
    } catch (err) {
      console.error('Analiz geçmişi alınamadı:', err);
    }
  };

  const formattedStatus = useMemo(() => {
    if (!latestAnalysis) {
      return null;
    }
    return [
      {
        title: 'Bitki Örtüsü',
        value: latestAnalysis.vegetation_status || 'N/A',
        description: 'NDVI ortalaması',
        metric: latestAnalysis.ndvi_mean?.toFixed(3)
      },
      {
        title: 'Su Durumu',
        value: latestAnalysis.water_status || 'N/A',
        description: 'NDWI ortalaması',
        metric: latestAnalysis.ndwi_mean?.toFixed(3)
      },
      {
        title: 'Yapılaşma',
        value: latestAnalysis.urbanization_status || 'N/A',
        description: 'NDBI ortalaması',
        metric: latestAnalysis.ndbi_mean?.toFixed(3)
      },
      {
        title: 'Sıcaklık',
        value: latestAnalysis.temperature_status || 'N/A',
        description: 'LST ortalaması',
        metric: latestAnalysis.lst_mean !== null && latestAnalysis.lst_mean !== undefined
          ? `${(latestAnalysis.lst_mean - 273.15).toFixed(1)}°C`
          : 'N/A'
      }
    ];
  }, [latestAnalysis]);

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <p className="text-xs uppercase tracking-[0.3em] text-blue-500">Uydu Analitiği</p>
          <h1 className="text-3xl font-semibold text-slate-900">Sentinel-2 Görüntü İşleme</h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-600">
            Sentinel-2 veri akışını tetikleyin, NDVI/NDWI/NDBI ve yüzey sıcaklığı analizlerini yönetin.
            Sistem, seçilen tarih aralığı için görüntüyü indirir, analiz eder ve son koşulları raporlar.
          </p>
        </div>
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-600 hover:border-slate-300 hover:text-slate-800"
          >
            <span aria-hidden="true">←</span> Ana Panele Dön
          </button>
        )}
      </div>

      {(statusMessage || errorMessage) && (
        <div
          className={`rounded-lg border px-4 py-3 text-sm ${
            errorMessage
              ? 'border-red-200 bg-red-50 text-red-700'
              : 'border-emerald-200 bg-emerald-50 text-emerald-700'
          }`}
        >
          {errorMessage || statusMessage}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[440px_minmax(0,1fr)]">
        <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
          <header className="border-b border-slate-100 px-6 py-5">
            <h2 className="text-lg font-semibold text-slate-900">Analiz İş Akışı</h2>
            <p className="text-sm text-slate-500">
              Bölge ve tarih aralığını seçin, ardından veri çekme ve analiz adımlarını çalıştırın.
            </p>
          </header>

          <div className="space-y-6 px-6 py-6">
            <div className="space-y-2">
              <label htmlFor="region" className="text-sm font-medium text-slate-700">
                Bölge
              </label>
              <select
                id="region"
                value={selectedRegion}
                onChange={(event) => setSelectedRegion(event.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
              >
                {regions.map((region) => (
                  <option key={region.name} value={region.name}>
                    {region.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <label htmlFor="startDate" className="text-sm font-medium text-slate-700">
                  Başlangıç Tarihi
                </label>
                <input
                  id="startDate"
                  type="date"
                  value={startDate}
                  max={endDate}
                  onChange={(event) => setStartDate(event.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                />
              </div>

              <div className="space-y-2">
                <label htmlFor="endDate" className="text-sm font-medium text-slate-700">
                  Bitiş Tarihi
                </label>
                <input
                  id="endDate"
                  type="date"
                  value={endDate}
                  min={startDate}
                  max={dateToInputValue(new Date())}
                  onChange={(event) => setEndDate(event.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label htmlFor="maxCloud" className="flex items-center justify-between text-sm font-medium text-slate-700">
                <span>Maksimum Bulut Oranı</span>
                <span className="font-normal text-slate-500">{Math.round(Number(maxCloud) * 100)}%</span>
              </label>
              <input
                id="maxCloud"
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={maxCloud}
                onChange={(event) => setMaxCloud(event.target.value)}
                className="w-full accent-blue-500"
              />
            </div>

            <div className="flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5">
              <input
                id="includeVisualization"
                type="checkbox"
                checked={includeVisualization}
                onChange={(event) => setIncludeVisualization(event.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500/30"
              />
              <label htmlFor="includeVisualization" className="text-sm text-slate-600">
                Analiz sonrası görselleştirme çıktısı üret
              </label>
            </div>

            <div className="flex flex-col gap-3">
              <button
                type="button"
                onClick={handleFetchData}
                disabled={isFetchingData || !selectedRegion}
                className="inline-flex items-center justify-center rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-400"
              >
                {isFetchingData ? 'Veri çekiliyor...' : '1. Uydu Verisini Çek'}
              </button>
              <button
                type="button"
                onClick={handleRunAnalysis}
                disabled={isAnalyzing || !selectedRegion}
                className="inline-flex items-center justify-center rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:bg-blue-300"
              >
                {isAnalyzing ? 'Analiz çalışıyor...' : '2. Analizi Başlat'}
              </button>
            </div>
          </div>
        </section>

        <div className="space-y-6">
          <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
            <header className="border-b border-slate-100 px-6 py-5">
              <h2 className="text-lg font-semibold text-slate-900">Son Analiz Özeti</h2>
              <p className="text-sm text-slate-500">
                Sistem en son {selectedRegion || 'seçilen'} bölgesi için hesaplanan indeksleri burada özetler.
              </p>
            </header>

            {latestAnalysis ? (
              <div className="space-y-6 px-6 py-6">
                <div className="grid gap-4 sm:grid-cols-2">
                  {formattedStatus?.map((item) => (
                    <div key={item.title} className="rounded-lg border border-slate-200 px-4 py-3">
                      <p className="text-xs uppercase tracking-wide text-slate-400">{item.title}</p>
                      <p className="text-lg font-semibold text-slate-900">{item.value}</p>
                      <p className="mt-2 text-sm text-slate-600">
                        {item.description}: <span className="font-medium text-slate-900">{item.metric ?? 'N/A'}</span>
                      </p>
                    </div>
                  ))}
                </div>

                <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
                  <p>
                    <span className="font-medium text-slate-900">Analiz Tarihi:</span>{' '}
                    {new Date(latestAnalysis.analysis_date).toLocaleString('tr-TR')}
                  </p>
                  <p>
                    <span className="font-medium text-slate-900">Analiz Tipi:</span> {latestAnalysis.analysis_type}
                  </p>
                  <p>
                    <span className="font-medium text-slate-900">Kayıt Kimliği:</span> #{latestAnalysis.id}
                  </p>
                </div>

                <div className="space-y-3">
                  <h3 className="text-sm font-semibold text-slate-900">Ham İndeks Değerleri</h3>
                  <dl className="grid gap-3 sm:grid-cols-2">
                    {ANALYSIS_INDICES.map((entry) => (
                      <div key={entry.key} className="rounded-lg border border-slate-200 px-4 py-3">
                        <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                          {entry.label}
                        </dt>
                        <dd className="mt-1 text-base font-semibold text-slate-900">
                          {latestAnalysis[entry.key] !== undefined && latestAnalysis[entry.key] !== null
                            ? entry.key === 'lst_mean'
                              ? `${(latestAnalysis[entry.key] - 273.15).toFixed(1)}°C`
                              : latestAnalysis[entry.key].toFixed(3)
                            : 'N/A'}
                        </dd>
                        <p className="text-xs text-slate-500">{entry.description}</p>
                      </div>
                    ))}
                  </dl>
                </div>
              </div>
            ) : (
              <div className="px-6 py-8 text-sm text-slate-600">
                Seçilen bölge için henüz analiz kaydı bulunamadı. Veri çekip analizi başlatın.
              </div>
            )}
          </section>

          <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
            <header className="border-b border-slate-100 px-6 py-5">
              <h2 className="text-lg font-semibold text-slate-900">Son 5 Analiz</h2>
              <p className="text-sm text-slate-500">Her işlemde NDVI/NDWI/NDBI ve LST özetleri kaydedilir.</p>
            </header>

            <div className="divide-y divide-slate-100">
              {analysisHistory.length > 0 ? (
                analysisHistory.map((entry) => (
                  <article key={entry.id || `${entry.region}-${entry.analysis_date}`} className="px-6 py-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          {new Date(entry.analysis_date).toLocaleString('tr-TR')}
                        </p>
                        <p className="text-xs uppercase tracking-wide text-slate-400">{entry.analysis_type}</p>
                      </div>
                      <div className="flex items-center gap-3 text-xs text-slate-500">
                        <span>NDVI: {entry.ndvi_mean?.toFixed(3) ?? 'N/A'}</span>
                        <span>NDWI: {entry.ndwi_mean?.toFixed(3) ?? 'N/A'}</span>
                        <span>NDBI: {entry.ndbi_mean?.toFixed(3) ?? 'N/A'}</span>
                        <span>
                          LST:{' '}
                          {entry.lst_mean !== null && entry.lst_mean !== undefined
                            ? `${(entry.lst_mean - 273.15).toFixed(1)}°C`
                            : 'N/A'}
                        </span>
                      </div>
                    </div>
                  </article>
                ))
              ) : (
                <div className="px-6 py-6 text-sm text-slate-600">Kayıt bulunamadı.</div>
              )}
            </div>
          </section>
        </div>
      </div>

      <section className="rounded-xl border border-blue-100 bg-blue-50 px-6 py-6 text-sm text-blue-900">
        <h2 className="text-base font-semibold text-blue-900">İşleme Adımları</h2>
        <ol className="mt-3 list-decimal space-y-2 pl-5">
          <li>
            SentinelHub API üzerinden seçilen bölgenin belirtilen tarih aralığındaki bantları (B2, B3, B4, B8, B11, B12)
            indirilir.
          </li>
          <li>
            <code>AnalysisService</code> NDVI, NDWI, NDBI ve yüzey sıcaklığı indekslerini hesaplar, istatistikleri çıkarır.
          </li>
          <li>
            Bölgesel durum değerlendirmeleri (bitki sağlığı, su kaynakları, yapılaşma, yüzey sıcaklığı) üretilir ve
            veritabanına kaydedilir.
          </li>
          <li>
            Opsiyonel olarak görselleştirme çıktısı oluşturulur ve arşivlenir. Sonuçlar bu panelde ve diğer dashboard
            ekranlarında kullanılabilir.
          </li>
        </ol>
      </section>
    </div>
  );
}
