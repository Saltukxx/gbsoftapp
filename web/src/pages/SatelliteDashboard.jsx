/**
 * Sentinel-2 Satellite Data Dashboard
 * Ana dashboard sayfası
 */

import React, { useState, useEffect } from 'react';
import SatelliteMap from '../components/SatelliteMap';
import SentinelAnalysisPanel from '../components/SentinelAnalysisPanel';
import { 
  Chart as ChartJS, 
  CategoryScale, 
  LinearScale, 
  PointElement, 
  LineElement, 
  BarElement,
  Title, 
  Tooltip, 
  Legend 
} from 'chart.js';
import { Line, Bar } from 'react-chartjs-2';

// Chart.js kayıt
ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  Title,
  Tooltip,
  Legend
);

const SatelliteDashboard = () => {
  const [selectedRegion, setSelectedRegion] = useState('Oltu-Erzurum');
  const [selectedAnalysisType, setSelectedAnalysisType] = useState('ndvi');
  const [mapData, setMapData] = useState(null);
  const [historicalData, setHistoricalData] = useState([]);
  const [statistics, setStatistics] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState('analysis'); // 'analysis', 'map', 'historical'

  const regions = [
    { value: 'Erzurum', label: 'Erzurum' },
    { value: 'Oltu-Erzurum', label: 'Oltu-Erzurum' },
    { value: 'Istanbul', label: 'İstanbul' },
    { value: 'Ankara', label: 'Ankara' }
  ];

  const analysisTypes = [
    { value: 'ndvi', label: 'NDVI - Bitki Örtüsü İndeksi', color: '#22C55E' },
    { value: 'ndwi', label: 'NDWI - Su İndeksi', color: '#3B82F6' },
    { value: 'ndbi', label: 'NDBI - Yapılaşma İndeksi', color: '#EF4444' },
    { value: 'lst', label: 'LST - Yüzey Sıcaklığı', color: '#F59E0B' }
  ];

  useEffect(() => {
    loadHistoricalData();
    loadStatistics();
  }, [selectedRegion]);

  const loadHistoricalData = async () => {
    setLoading(true);
    try {
      const response = await fetch(`/api/satellite/analysis/${selectedRegion}?limit=30`);
      if (response.ok) {
        const data = await response.json();
        setHistoricalData(data);
      } else {
        setError('Geçmiş veri yüklenemedi');
      }
    } catch (err) {
      setError(`Veri yükleme hatası: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const loadStatistics = async () => {
    try {
      const response = await fetch(`/api/satellite/statistics/${selectedRegion}`);
      if (response.ok) {
        const data = await response.json();
        setStatistics(data);
      }
    } catch (err) {
      console.error('İstatistik yükleme hatası:', err);
    }
  };

  const handleMapDataUpdate = (data) => {
    setMapData(data);
    if (data.analysisType) {
      setSelectedAnalysisType(data.analysisType);
    }
  };

  const handleRegionChange = (region) => {
    setSelectedRegion(region);
    setMapData(null);
  };

  const formatValue = (value, type) => {
    if (type === 'lst') {
      return `${(value - 273.15).toFixed(1)}°C`;
    }
    return value ? value.toFixed(3) : 'N/A';
  };

  const getChartData = () => {
    if (!historicalData.length) return null;

    const labels = historicalData
      .slice(0, 10) // Son 10 kayıt
      .map(item => new Date(item.analysis_date).toLocaleDateString('tr-TR'))
      .reverse();

    const datasets = analysisTypes.map(type => {
      const values = historicalData
        .slice(0, 10)
        .map(item => item[`${type.value}_mean`])
        .reverse();

      return {
        label: type.label,
        data: values,
        borderColor: type.color,
        backgroundColor: type.color + '20',
        tension: 0.1
      };
    });

    return {
      labels,
      datasets
    };
  };

  const getVegetationChartData = () => {
    if (!statistics) return null;

    return {
      labels: ['Çok İyi', 'İyi', 'Orta', 'Zayıf'],
      datasets: [{
        label: 'Bitki Örtüsü Durumu',
        data: [
          statistics.excellent_vegetation_count,
          statistics.good_vegetation_count,
          statistics.moderate_vegetation_count,
          statistics.poor_vegetation_count
        ],
        backgroundColor: [
          '#22C55E',
          '#84CC16',
          '#F59E0B',
          '#EF4444'
        ]
      }]
    };
  };

  const chartOptions = {
    responsive: true,
    plugins: {
      legend: {
        position: 'top',
      },
      title: {
        display: true,
        text: 'Zaman Serisi Analizi'
      }
    },
    scales: {
      y: {
        beginAtZero: true
      }
    }
  };

  const barChartOptions = {
    responsive: true,
    plugins: {
      legend: {
        position: 'top',
      },
      title: {
        display: true,
        text: 'Bitki Örtüsü Durumu Dağılımı'
      }
    }
  };

  return (
    <div className="satellite-dashboard">
      <div className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="py-6">
            <div className="flex justify-between items-center">
              <div>
                <h1 className="text-2xl font-bold text-gray-900">
                  🛰️ Sentinel-2 Uydu Verisi Dashboard
                </h1>
                <p className="mt-1 text-sm text-gray-600">
                  GBSoft Akıllı Yönetim Platformu - Coğrafi Veri Analizi
                </p>
              </div>
              
              <div className="flex gap-4">
                <select
                  value={selectedRegion}
                  onChange={(e) => handleRegionChange(e.target.value)}
                  className="px-4 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500"
                >
                  {regions.map(region => (
                    <option key={region.value} value={region.value}>
                      {region.label}
                    </option>
                  ))}
                </select>
                
                <button
                  onClick={loadHistoricalData}
                  disabled={loading}
                  className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50"
                >
                  {loading ? 'Yükleniyor...' : '🔄 Yenile'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {error && (
          <div className="mb-6 bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded">
            {error}
          </div>
        )}

        {/* Tab Navigation */}
        <div className="mb-8">
          <div className="border-b border-gray-200">
            <nav className="-mb-px flex space-x-8">
              <button
                onClick={() => setActiveTab('analysis')}
                className={`py-2 px-1 border-b-2 font-medium text-sm ${
                  activeTab === 'analysis'
                    ? 'border-blue-500 text-blue-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                🛰️ Gerçek Zamanlı Analiz
              </button>
              <button
                onClick={() => setActiveTab('map')}
                className={`py-2 px-1 border-b-2 font-medium text-sm ${
                  activeTab === 'map'
                    ? 'border-blue-500 text-blue-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                🗺️ Harita Görünümü
              </button>
              <button
                onClick={() => setActiveTab('historical')}
                className={`py-2 px-1 border-b-2 font-medium text-sm ${
                  activeTab === 'historical'
                    ? 'border-blue-500 text-blue-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                📊 Geçmiş Veriler
              </button>
            </nav>
          </div>
        </div>

        {/* Tab Content */}
        {activeTab === 'analysis' && (
          <SentinelAnalysisPanel region={selectedRegion} />
        )}

        {activeTab === 'map' && (
          <div className="space-y-8">
            {/* Harita ve Grafikler */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-8">
              {/* Harita */}
              <div className="bg-white p-6 rounded-lg shadow">
                <h3 className="text-lg font-semibold text-gray-900 mb-4">
                  Coğrafi Analiz Haritası
                </h3>
                <SatelliteMap
                  region={selectedRegion}
                  analysisType={selectedAnalysisType}
                  onDataUpdate={handleMapDataUpdate}
                  className="h-96"
                />
              </div>

              {/* Bitki Örtüsü Dağılımı */}
              <div className="bg-white p-6 rounded-lg shadow">
                <h3 className="text-lg font-semibold text-gray-900 mb-4">
                  Bitki Örtüsü Durumu
                </h3>
                {getVegetationChartData() && (
                  <Bar data={getVegetationChartData()} options={barChartOptions} />
                )}
              </div>
            </div>

            {/* Son Analiz Sonuçları */}
            {mapData && (
              <div className="bg-white p-6 rounded-lg shadow">
                <h3 className="text-lg font-semibold text-gray-900 mb-4">
                  Son Analiz Sonuçları - {selectedRegion}
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                  {analysisTypes.map(type => {
                    const value = mapData[`${type.value}_mean`];
                    return (
                      <div key={type.value} className="text-center p-4 border rounded-lg">
                        <div 
                          className="w-4 h-4 rounded-full mx-auto mb-2"
                          style={{ backgroundColor: type.color }}
                        ></div>
                        <h4 className="font-medium text-gray-900">{type.label}</h4>
                        <p className="text-2xl font-bold text-gray-700 mt-2">
                          {formatValue(value, type.value)}
                        </p>
                        {type.value === 'ndvi' && mapData.vegetation_status && (
                          <p className="text-sm text-gray-600 mt-1">
                            {mapData.vegetation_status}
                          </p>
                        )}
                        {type.value === 'ndwi' && mapData.water_status && (
                          <p className="text-sm text-gray-600 mt-1">
                            {mapData.water_status}
                          </p>
                        )}
                        {type.value === 'ndbi' && mapData.urbanization_status && (
                          <p className="text-sm text-gray-600 mt-1">
                            {mapData.urbanization_status}
                          </p>
                        )}
                        {type.value === 'lst' && mapData.temperature_status && (
                          <p className="text-sm text-gray-600 mt-1">
                            {mapData.temperature_status}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'historical' && (
          <div className="space-y-8">
            {/* İstatistik Kartları */}
            {statistics && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
                <div className="bg-white p-6 rounded-lg shadow">
                  <div className="flex items-center">
                    <div className="p-2 bg-green-100 rounded-lg">
                      <svg className="w-6 h-6 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                      </svg>
                    </div>
                    <div className="ml-4">
                      <p className="text-sm font-medium text-gray-600">Toplam Analiz</p>
                      <p className="text-2xl font-semibold text-gray-900">{statistics.total_analyses}</p>
                    </div>
                  </div>
                </div>

                <div className="bg-white p-6 rounded-lg shadow">
                  <div className="flex items-center">
                    <div className="p-2 bg-blue-100 rounded-lg">
                      <svg className="w-6 h-6 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                      </svg>
                    </div>
                    <div className="ml-4">
                      <p className="text-sm font-medium text-gray-600">Ortalama NDVI</p>
                      <p className="text-2xl font-semibold text-gray-900">
                        {statistics.avg_ndvi ? statistics.avg_ndvi.toFixed(3) : 'N/A'}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="bg-white p-6 rounded-lg shadow">
                  <div className="flex items-center">
                    <div className="p-2 bg-yellow-100 rounded-lg">
                      <svg className="w-6 h-6 text-yellow-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 15a4 4 0 004 4h9a5 5 0 10-.1-9.999 5.002 5.002 0 10-9.78 2.096A4.001 4.001 0 003 15z" />
                      </svg>
                    </div>
                    <div className="ml-4">
                      <p className="text-sm font-medium text-gray-600">Ortalama Sıcaklık</p>
                      <p className="text-2xl font-semibold text-gray-900">
                        {statistics.avg_lst ? formatValue(statistics.avg_lst, 'lst') : 'N/A'}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="bg-white p-6 rounded-lg shadow">
                  <div className="flex items-center">
                    <div className="p-2 bg-purple-100 rounded-lg">
                      <svg className="w-6 h-6 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                      </svg>
                    </div>
                    <div className="ml-4">
                      <p className="text-sm font-medium text-gray-600">Son Analiz</p>
                      <p className="text-sm font-semibold text-gray-900">
                        {statistics.latest_analysis ? 
                          new Date(statistics.latest_analysis).toLocaleDateString('tr-TR') : 
                          'N/A'
                        }
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Zaman Serisi Analizi */}
            <div className="bg-white p-6 rounded-lg shadow mb-8">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">
                Zaman Serisi Analizi - {selectedRegion}
              </h3>
              {getChartData() && (
                <Line data={getChartData()} options={chartOptions} />
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default SatelliteDashboard;

