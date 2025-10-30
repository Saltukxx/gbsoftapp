/**
 * Sentinel-2 Real-time Analysis Panel
 * Oltu-Erzurum bölgesi için özel analiz paneli
 */

import React, { useState, useEffect } from 'react';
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
import { Line, Bar, Doughnut } from 'react-chartjs-2';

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

const SentinelAnalysisPanel = ({ region = 'Oltu-Erzurum' }) => {
  const [analysisData, setAnalysisData] = useState(null);
  const [historicalData, setHistoricalData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [lastUpdate, setLastUpdate] = useState(null);

  // Analiz tipleri
  const analysisTypes = [
    { 
      value: 'ndvi', 
      label: 'NDVI - Bitki Örtüsü İndeksi', 
      color: '#22C55E',
      description: 'Bitki örtüsünün sağlık durumunu gösterir',
      unit: '',
      range: [0, 1]
    },
    { 
      value: 'ndwi', 
      label: 'NDWI - Su İndeksi', 
      color: '#3B82F6',
      description: 'Su kaynaklarının varlığını gösterir',
      unit: '',
      range: [-1, 1]
    },
    { 
      value: 'ndbi', 
      label: 'NDBI - Yapılaşma İndeksi', 
      color: '#EF4444',
      description: 'Yapılaşma oranını gösterir',
      unit: '',
      range: [-1, 1]
    },
    { 
      value: 'lst', 
      label: 'LST - Yüzey Sıcaklığı', 
      color: '#F59E0B',
      description: 'Yüzey sıcaklığını gösterir',
      unit: '°C',
      range: [0, 50]
    }
  ];

  useEffect(() => {
    fetchAnalysisData();
    fetchHistoricalData();
    
    // Her 5 dakikada bir güncelle
    const interval = setInterval(() => {
      fetchAnalysisData();
    }, 300000); // 5 dakika

    return () => clearInterval(interval);
  }, [region]);

  const fetchAnalysisData = async () => {
    setLoading(true);
    try {
      const response = await fetch(`/api/satellite/analysis/${region}?limit=1`);
      if (response.ok) {
        const data = await response.json();
        if (data.length > 0) {
          setAnalysisData(data[0]);
          setLastUpdate(new Date());
        }
      } else {
        setError('Analiz verisi alınamadı');
      }
    } catch (err) {
      setError(`Veri yükleme hatası: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const fetchHistoricalData = async () => {
    try {
      const response = await fetch(`/api/satellite/analysis/${region}?limit=30`);
      if (response.ok) {
        const data = await response.json();
        setHistoricalData(data);
      }
    } catch (err) {
      console.error('Geçmiş veri yükleme hatası:', err);
    }
  };

  const formatValue = (value, type) => {
    if (type === 'lst') {
      return `${(value - 273.15).toFixed(1)}°C`;
    }
    return value ? value.toFixed(3) : 'N/A';
  };

  const getStatusText = (value, type) => {
    switch (type) {
      case 'ndvi':
        if (value > 0.6) return 'Çok İyi';
        if (value > 0.4) return 'İyi';
        if (value > 0.2) return 'Orta';
        return 'Zayıf';
      
      case 'ndwi':
        if (value > 0.1) return 'Su Mevcut';
        if (value > -0.1) return 'Sınırlı Su';
        return 'Su Az';
      
      case 'ndbi':
        if (value > 0.1) return 'Yüksek Yapılaşma';
        if (value > -0.1) return 'Orta Yapılaşma';
        return 'Düşük Yapılaşma';
      
      case 'lst':
        const celsius = value - 273.15;
        if (celsius > 35) return 'Çok Sıcak';
        if (celsius > 25) return 'Sıcak';
        if (celsius > 15) return 'Ilıman';
        return 'Soğuk';
      
      default:
        return 'Bilinmiyor';
    }
  };

  const getStatusColor = (value, type) => {
    switch (type) {
      case 'ndvi':
        if (value > 0.6) return 'text-green-600 bg-green-100';
        if (value > 0.4) return 'text-green-500 bg-green-50';
        if (value > 0.2) return 'text-yellow-600 bg-yellow-100';
        return 'text-red-600 bg-red-100';
      
      case 'ndwi':
        if (value > 0.1) return 'text-blue-600 bg-blue-100';
        if (value > -0.1) return 'text-blue-500 bg-blue-50';
        return 'text-orange-600 bg-orange-100';
      
      case 'ndbi':
        if (value > 0.1) return 'text-red-600 bg-red-100';
        if (value > -0.1) return 'text-orange-600 bg-orange-100';
        return 'text-green-600 bg-green-100';
      
      case 'lst':
        const celsius = value - 273.15;
        if (celsius > 35) return 'text-red-600 bg-red-100';
        if (celsius > 25) return 'text-orange-600 bg-orange-100';
        if (celsius > 15) return 'text-yellow-600 bg-yellow-100';
        return 'text-blue-600 bg-blue-100';
      
      default:
        return 'text-gray-600 bg-gray-100';
    }
  };

  const getChartData = () => {
    if (!historicalData.length) return null;

    const labels = historicalData
      .slice(0, 15) // Son 15 kayıt
      .map(item => new Date(item.analysis_date).toLocaleDateString('tr-TR'))
      .reverse();

    const datasets = analysisTypes.map(type => {
      const values = historicalData
        .slice(0, 15)
        .map(item => {
          const value = item[`${type.value}_mean`];
          return type.value === 'lst' ? value - 273.15 : value; // LST için Celsius'a çevir
        })
        .reverse();

      return {
        label: type.label,
        data: values,
        borderColor: type.color,
        backgroundColor: type.color + '20',
        tension: 0.1,
        fill: false
      };
    });

    return {
      labels,
      datasets
    };
  };

  const getDistributionData = () => {
    if (!analysisData) return null;

    const data = analysisTypes.map(type => {
      const value = analysisData[`${type.value}_mean`];
      return {
        label: type.label,
        value: type.value === 'lst' ? value - 273.15 : value,
        color: type.color
      };
    });

    return {
      labels: data.map(item => item.label),
      datasets: [{
        data: data.map(item => item.value),
        backgroundColor: data.map(item => item.color),
        borderWidth: 2,
        borderColor: '#fff'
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
        text: `${region} - Zaman Serisi Analizi`
      }
    },
    scales: {
      y: {
        beginAtZero: true,
        title: {
          display: true,
          text: 'Değer'
        }
      },
      x: {
        title: {
          display: true,
          text: 'Tarih'
        }
      }
    }
  };

  const doughnutOptions = {
    responsive: true,
    plugins: {
      legend: {
        position: 'bottom',
      },
      title: {
        display: true,
        text: 'Mevcut Analiz Dağılımı'
      }
    }
  };

  return (
    <div className="sentinel-analysis-panel">
      {/* Header */}
      <div className="bg-gradient-to-r from-blue-600 to-green-600 text-white p-6 rounded-t-lg">
        <div className="flex justify-between items-center">
          <div>
            <h2 className="text-2xl font-bold">🛰️ Sentinel-2 Analiz Paneli</h2>
            <p className="text-blue-100">{region} Bölgesi - Gerçek Zamanlı Uydu Verisi</p>
          </div>
          <div className="text-right">
            <div className="text-sm text-blue-100">Son Güncelleme</div>
            <div className="text-lg font-semibold">
              {lastUpdate ? lastUpdate.toLocaleTimeString('tr-TR') : 'Bilinmiyor'}
            </div>
            <button
              onClick={fetchAnalysisData}
              disabled={loading}
              className="mt-2 px-4 py-2 bg-white bg-opacity-20 text-white rounded hover:bg-opacity-30 disabled:opacity-50"
            >
              {loading ? 'Yükleniyor...' : '🔄 Yenile'}
            </button>
          </div>
        </div>
      </div>

      {/* Error Display */}
      {error && (
        <div className="bg-red-100 border-l-4 border-red-500 text-red-700 p-4">
          <div className="flex">
            <div className="ml-3">
              <p className="text-sm">{error}</p>
            </div>
          </div>
        </div>
      )}

      {/* Analysis Cards */}
      {analysisData && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 p-6 bg-gray-50">
          {analysisTypes.map(type => {
            const value = analysisData[`${type.value}_mean`];
            const status = getStatusText(value, type.value);
            const statusColor = getStatusColor(value, type.value);
            
            return (
              <div key={type.value} className="bg-white rounded-lg shadow-md p-6">
                <div className="flex items-center justify-between mb-4">
                  <div 
                    className="w-4 h-4 rounded-full"
                    style={{ backgroundColor: type.color }}
                  ></div>
                  <span className="text-xs text-gray-500 uppercase tracking-wide">
                    {type.value}
                  </span>
                </div>
                
                <h3 className="text-lg font-semibold text-gray-900 mb-2">
                  {type.label}
                </h3>
                
                <p className="text-sm text-gray-600 mb-4">
                  {type.description}
                </p>
                
                <div className="text-center">
                  <div className="text-3xl font-bold text-gray-900 mb-2">
                    {formatValue(value, type.value)}
                  </div>
                  
                  <div className={`inline-block px-3 py-1 rounded-full text-sm font-medium ${statusColor}`}>
                    {status}
                  </div>
                  
                  {/* Progress Bar */}
                  <div className="mt-4">
                    <div className="w-full bg-gray-200 rounded-full h-2">
                      <div 
                        className="h-2 rounded-full transition-all duration-300"
                        style={{ 
                          backgroundColor: type.color,
                          width: `${Math.min(100, Math.max(0, ((value - type.range[0]) / (type.range[1] - type.range[0])) * 100))}%`
                        }}
                      ></div>
                    </div>
                    <div className="flex justify-between text-xs text-gray-500 mt-1">
                      <span>{type.range[0]}</span>
                      <span>{type.range[1]}</span>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Charts Section */}
      <div className="p-6 bg-white">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Time Series Chart */}
          <div className="bg-gray-50 p-6 rounded-lg">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">
              📈 Zaman Serisi Analizi
            </h3>
            {getChartData() && (
              <Line data={getChartData()} options={chartOptions} />
            )}
          </div>

          {/* Distribution Chart */}
          <div className="bg-gray-50 p-6 rounded-lg">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">
              🥧 Analiz Dağılımı
            </h3>
            {getDistributionData() && (
              <Doughnut data={getDistributionData()} options={doughnutOptions} />
            )}
          </div>
        </div>
      </div>

      {/* Detailed Statistics */}
      {analysisData && (
        <div className="p-6 bg-gray-50">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">
            📊 Detaylı İstatistikler
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {analysisTypes.map(type => {
              const mean = analysisData[`${type.value}_mean`];
              const min = analysisData[`${type.value}_min`];
              const max = analysisData[`${type.value}_max`];
              const std = analysisData[`${type.value}_std`];
              
              return (
                <div key={type.value} className="bg-white p-4 rounded-lg shadow">
                  <h4 className="font-semibold text-gray-900 mb-3">{type.label}</h4>
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-gray-600">Ortalama:</span>
                      <span className="font-medium">{formatValue(mean, type.value)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-600">Minimum:</span>
                      <span className="font-medium">{formatValue(min, type.value)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-600">Maksimum:</span>
                      <span className="font-medium">{formatValue(max, type.value)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-600">Standart Sapma:</span>
                      <span className="font-medium">{std ? std.toFixed(3) : 'N/A'}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Footer */}
      <div className="bg-gray-800 text-white p-4 rounded-b-lg">
        <div className="flex justify-between items-center text-sm">
          <div>
            <span className="text-gray-300">Veri Kaynağı:</span>
            <span className="ml-2 font-medium">Sentinel-2 Uydu Verisi</span>
          </div>
          <div>
            <span className="text-gray-300">Platform:</span>
            <span className="ml-2 font-medium">GBSoft Akıllı Yönetim</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SentinelAnalysisPanel;









