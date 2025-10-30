/**
 * Sentinel-2 Satellite Data Map Component
 * Leaflet tabanlı harita görselleştirme bileşeni
 */

import React, { useState, useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

// Leaflet icon fix
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
});

const SatelliteMap = ({ 
  region = 'Erzurum',
  analysisType = 'ndvi',
  onDataUpdate = () => {},
  className = ''
}) => {
  const mapRef = useRef(null);
  const mapInstance = useRef(null);
  const [mapData, setMapData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [selectedDate, setSelectedDate] = useState(null);
  const [availableDates, setAvailableDates] = useState([]);

  // Türkiye bölge koordinatları
  const regionBounds = {
    'Erzurum': {
      center: [39.9, 41.0],
      bounds: [[39.5, 40.5], [41.5, 42.0]],
      name: 'Erzurum'
    },
    'Oltu-Erzurum': {
      center: [40.6, 41.95],
      bounds: [[40.4, 41.7], [40.8, 42.2]],
      name: 'Oltu-Erzurum'
    },
    'Istanbul': {
      center: [41.0, 28.9],
      bounds: [[40.5, 28.0], [41.5, 29.5]],
      name: 'İstanbul'
    },
    'Ankara': {
      center: [39.9, 32.8],
      bounds: [[39.5, 32.0], [40.5, 33.5]],
      name: 'Ankara'
    }
  };

  // Harita başlatma
  useEffect(() => {
    if (mapRef.current && !mapInstance.current) {
      const regionInfo = regionBounds[region];
      if (!regionInfo) {
        setError(`Desteklenmeyen bölge: ${region}`);
        return;
      }

      // Harita oluştur
      mapInstance.current = L.map(mapRef.current, {
        center: regionInfo.center,
        zoom: 10,
        zoomControl: true
      });

      // Tile layer ekle
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap contributors',
        maxZoom: 18
      }).addTo(mapInstance.current);

      // Bölge sınırlarını ayarla
      mapInstance.current.fitBounds(regionInfo.bounds);

      // Harita kontrollerini ekle
      addMapControls();
    }

    return () => {
      if (mapInstance.current) {
        mapInstance.current.remove();
        mapInstance.current = null;
      }
    };
  }, [region]);

  // Veri yükleme
  useEffect(() => {
    if (mapInstance.current && region) {
      loadSatelliteData();
    }
  }, [region, analysisType, selectedDate]);

  // Mevcut tarihleri yükle
  useEffect(() => {
    loadAvailableDates();
  }, [region]);

  const loadAvailableDates = async () => {
    try {
      const response = await fetch(`/api/satellite/regions/${region}/dates`);
      if (response.ok) {
        const data = await response.json();
        setAvailableDates(data.available_dates || []);
        if (data.available_dates && data.available_dates.length > 0) {
          setSelectedDate(data.available_dates[0]);
        }
      }
    } catch (err) {
      console.error('Tarih yükleme hatası:', err);
    }
  };

  const loadSatelliteData = async () => {
    setLoading(true);
    setError(null);

    try {
      // Analiz sonuçlarını al
      const response = await fetch(`/api/satellite/analysis/${region}?limit=1`);
      if (response.ok) {
        const data = await response.json();
        if (data.length > 0) {
          setMapData(data[0]);
          displayAnalysisOnMap(data[0]);
          onDataUpdate(data[0]);
        } else {
          setError(`${region} için analiz verisi bulunamadı`);
        }
      } else {
        setError('Veri yükleme hatası');
      }
    } catch (err) {
      setError(`Veri yükleme hatası: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const displayAnalysisOnMap = (data) => {
    if (!mapInstance.current || !data) return;

    // Mevcut katmanları temizle
    mapInstance.current.eachLayer((layer) => {
      if (layer instanceof L.CircleMarker || layer instanceof L.Marker) {
        mapInstance.current.removeLayer(layer);
      }
    });

    // Analiz değerlerini haritada göster
    const regionInfo = regionBounds[region];
    const center = regionInfo.center;

    // NDVI değeri için renk haritası
    const getColorForValue = (value, type) => {
      switch (type) {
        case 'ndvi':
          if (value > 0.6) return '#228B22'; // Yeşil - Çok iyi bitki örtüsü
          if (value > 0.4) return '#90EE90'; // Açık yeşil - İyi bitki örtüsü
          if (value > 0.2) return '#FFFF00'; // Sarı - Orta bitki örtüsü
          return '#FF0000'; // Kırmızı - Zayıf bitki örtüsü
        
        case 'ndwi':
          if (value > 0.1) return '#0066CC'; // Mavi - Su mevcut
          if (value > -0.1) return '#87CEEB'; // Açık mavi - Sınırlı su
          return '#FFA500'; // Turuncu - Su az
        
        case 'ndbi':
          if (value > 0.1) return '#8B0000'; // Koyu kırmızı - Yüksek yapılaşma
          if (value > -0.1) return '#FF6347'; // Açık kırmızı - Orta yapılaşma
          return '#32CD32'; // Yeşil - Düşük yapılaşma
        
        case 'lst':
          const celsius = value - 273.15;
          if (celsius > 35) return '#FF0000'; // Kırmızı - Çok sıcak
          if (celsius > 25) return '#FFA500'; // Turuncu - Sıcak
          if (celsius > 15) return '#FFFF00'; // Sarı - Ilıman
          return '#0000FF'; // Mavi - Soğuk
        
        default:
          return '#808080'; // Gri
      }
    };

    // Merkez nokta ekle
    const value = data[`${analysisType}_mean`];
    const color = getColorForValue(value, analysisType);
    
    const marker = L.circleMarker(center, {
      radius: 15,
      fillColor: color,
      color: '#000',
      weight: 2,
      opacity: 1,
      fillOpacity: 0.8
    }).addTo(mapInstance.current);

    // Popup ekle
    const popupContent = createPopupContent(data, analysisType);
    marker.bindPopup(popupContent);

    // Legend ekle
    addLegend(analysisType);
  };

  const createPopupContent = (data, type) => {
    const formatValue = (value, type) => {
      if (type === 'lst') {
        return `${(value - 273.15).toFixed(1)}°C`;
      }
      return value ? value.toFixed(3) : 'N/A';
    };

    const getStatusText = (type) => {
      switch (type) {
        case 'ndvi':
          return data.vegetation_status || 'Bilinmiyor';
        case 'ndwi':
          return data.water_status || 'Bilinmiyor';
        case 'ndbi':
          return data.urbanization_status || 'Bilinmiyor';
        case 'lst':
          return data.temperature_status || 'Bilinmiyor';
        default:
          return 'Bilinmiyor';
      }
    };

    return `
      <div style="min-width: 200px;">
        <h4>${region} - ${type.toUpperCase()} Analizi</h4>
        <p><strong>Değer:</strong> ${formatValue(data[`${type}_mean`], type)}</p>
        <p><strong>Durum:</strong> ${getStatusText(type)}</p>
        <p><strong>Min:</strong> ${formatValue(data[`${type}_min`], type)}</p>
        <p><strong>Max:</strong> ${formatValue(data[`${type}_max`], type)}</p>
        <p><strong>Analiz Tarihi:</strong> ${new Date(data.analysis_date).toLocaleDateString('tr-TR')}</p>
      </div>
    `;
  };

  const addLegend = (type) => {
    const legendContent = getLegendContent(type);
    
    // Mevcut legend'ı temizle
    const existingLegend = document.querySelector('.satellite-legend');
    if (existingLegend) {
      existingLegend.remove();
    }

    // Yeni legend ekle
    const legend = L.control({ position: 'bottomright' });
    legend.onAdd = () => {
      const div = L.DomUtil.create('div', 'satellite-legend');
      div.innerHTML = legendContent;
      div.className = 'satellite-legend';
      return div;
    };
    
    legend.addTo(mapInstance.current);
  };

  const getLegendContent = (type) => {
    const legends = {
      ndvi: `
        <div style="background: white; padding: 10px; border-radius: 5px; box-shadow: 0 2px 5px rgba(0,0,0,0.2);">
          <h5>NDVI - Bitki Örtüsü</h5>
          <div><span style="background: #228B22; width: 15px; height: 15px; display: inline-block; margin-right: 5px;"></span>Çok İyi (>0.6)</div>
          <div><span style="background: #90EE90; width: 15px; height: 15px; display: inline-block; margin-right: 5px;"></span>İyi (0.4-0.6)</div>
          <div><span style="background: #FFFF00; width: 15px; height: 15px; display: inline-block; margin-right: 5px;"></span>Orta (0.2-0.4)</div>
          <div><span style="background: #FF0000; width: 15px; height: 15px; display: inline-block; margin-right: 5px;"></span>Zayıf (<0.2)</div>
        </div>
      `,
      ndwi: `
        <div style="background: white; padding: 10px; border-radius: 5px; box-shadow: 0 2px 5px rgba(0,0,0,0.2);">
          <h5>NDWI - Su Kaynakları</h5>
          <div><span style="background: #0066CC; width: 15px; height: 15px; display: inline-block; margin-right: 5px;"></span>Su Mevcut (>0.1)</div>
          <div><span style="background: #87CEEB; width: 15px; height: 15px; display: inline-block; margin-right: 5px;"></span>Sınırlı Su (-0.1-0.1)</div>
          <div><span style="background: #FFA500; width: 15px; height: 15px; display: inline-block; margin-right: 5px;"></span>Su Az (<-0.1)</div>
        </div>
      `,
      ndbi: `
        <div style="background: white; padding: 10px; border-radius: 5px; box-shadow: 0 2px 5px rgba(0,0,0,0.2);">
          <h5>NDBI - Yapılaşma</h5>
          <div><span style="background: #8B0000; width: 15px; height: 15px; display: inline-block; margin-right: 5px;"></span>Yüksek (>0.1)</div>
          <div><span style="background: #FF6347; width: 15px; height: 15px; display: inline-block; margin-right: 5px;"></span>Orta (-0.1-0.1)</div>
          <div><span style="background: #32CD32; width: 15px; height: 15px; display: inline-block; margin-right: 5px;"></span>Düşük (<-0.1)</div>
        </div>
      `,
      lst: `
        <div style="background: white; padding: 10px; border-radius: 5px; box-shadow: 0 2px 5px rgba(0,0,0,0.2);">
          <h5>LST - Yüzey Sıcaklığı</h5>
          <div><span style="background: #FF0000; width: 15px; height: 15px; display: inline-block; margin-right: 5px;"></span>Çok Sıcak (>35°C)</div>
          <div><span style="background: #FFA500; width: 15px; height: 15px; display: inline-block; margin-right: 5px;"></span>Sıcak (25-35°C)</div>
          <div><span style="background: #FFFF00; width: 15px; height: 15px; display: inline-block; margin-right: 5px;"></span>Ilıman (15-25°C)</div>
          <div><span style="background: #0000FF; width: 15px; height: 15px; display: inline-block; margin-right: 5px;"></span>Soğuk (<15°C)</div>
        </div>
      `
    };

    return legends[type] || legends.ndvi;
  };

  const addMapControls = () => {
    // Analiz tipi seçici
    const analysisControl = L.control({ position: 'topleft' });
    analysisControl.onAdd = () => {
      const div = L.DomUtil.create('div', 'analysis-control');
      div.innerHTML = `
        <select id="analysisTypeSelect" style="padding: 5px; border-radius: 3px; border: 1px solid #ccc;">
          <option value="ndvi">NDVI - Bitki Örtüsü</option>
          <option value="ndwi">NDWI - Su Kaynakları</option>
          <option value="ndbi">NDBI - Yapılaşma</option>
          <option value="lst">LST - Sıcaklık</option>
        </select>
      `;
      
      const select = div.querySelector('#analysisTypeSelect');
      select.value = analysisType;
      select.addEventListener('change', (e) => {
        // Parent component'e değişikliği bildir
        onDataUpdate({ analysisType: e.target.value });
      });
      
      return div;
    };
    
    analysisControl.addTo(mapInstance.current);

    // Yenile butonu
    const refreshControl = L.control({ position: 'topleft' });
    refreshControl.onAdd = () => {
      const div = L.DomUtil.create('div', 'refresh-control');
      div.innerHTML = `
        <button id="refreshData" style="padding: 5px 10px; border-radius: 3px; border: 1px solid #ccc; background: white; cursor: pointer;">
          🔄 Yenile
        </button>
      `;
      
      const button = div.querySelector('#refreshData');
      button.addEventListener('click', () => {
        loadSatelliteData();
      });
      
      return div;
    };
    
    refreshControl.addTo(mapInstance.current);
  };

  const handleRefresh = () => {
    loadSatelliteData();
  };

  return (
    <div className={`satellite-map-container ${className}`}>
      <div className="map-header mb-4">
        <div className="flex justify-between items-center">
          <h3 className="text-lg font-semibold">
            Sentinel-2 Analiz Haritası - {region}
          </h3>
          <div className="flex gap-2">
            <select
              value={analysisType}
              onChange={(e) => onDataUpdate({ analysisType: e.target.value })}
              className="px-3 py-1 border rounded"
            >
              <option value="ndvi">NDVI - Bitki Örtüsü</option>
              <option value="ndwi">NDWI - Su Kaynakları</option>
              <option value="ndbi">NDBI - Yapılaşma</option>
              <option value="lst">LST - Sıcaklık</option>
            </select>
            <button
              onClick={handleRefresh}
              disabled={loading}
              className="px-4 py-1 bg-blue-500 text-white rounded hover:bg-blue-600 disabled:opacity-50"
            >
              {loading ? 'Yükleniyor...' : '🔄 Yenile'}
            </button>
          </div>
        </div>
        
        {availableDates.length > 0 && (
          <div className="mt-2">
            <label className="text-sm text-gray-600">Tarih Seçimi: </label>
            <select
              value={selectedDate || ''}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="px-2 py-1 border rounded text-sm"
            >
              {availableDates.map(date => (
                <option key={date} value={date}>
                  {new Date(date).toLocaleDateString('tr-TR')}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      <div className="map-content">
        {error && (
          <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mb-4">
            {error}
          </div>
        )}
        
        <div 
          ref={mapRef} 
          className="w-full h-96 border border-gray-300 rounded"
          style={{ minHeight: '400px' }}
        />
        
        {loading && (
          <div className="absolute inset-0 bg-white bg-opacity-75 flex items-center justify-center">
            <div className="text-center">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500 mx-auto"></div>
              <p className="mt-2 text-sm text-gray-600">Veri yükleniyor...</p>
            </div>
          </div>
        )}
      </div>

      {mapData && (
        <div className="mt-4 p-4 bg-gray-50 rounded">
          <h4 className="font-semibold mb-2">Son Analiz Sonuçları</h4>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
            <div>
              <span className="font-medium">Bitki Örtüsü:</span>
              <br />
              <span className={getStatusColor(mapData.vegetation_status)}>
                {mapData.vegetation_status || 'Bilinmiyor'}
              </span>
            </div>
            <div>
              <span className="font-medium">Su Kaynakları:</span>
              <br />
              <span className={getStatusColor(mapData.water_status)}>
                {mapData.water_status || 'Bilinmiyor'}
              </span>
            </div>
            <div>
              <span className="font-medium">Yapılaşma:</span>
              <br />
              <span className={getStatusColor(mapData.urbanization_status)}>
                {mapData.urbanization_status || 'Bilinmiyor'}
              </span>
            </div>
            <div>
              <span className="font-medium">Sıcaklık:</span>
              <br />
              <span className={getStatusColor(mapData.temperature_status)}>
                {mapData.temperature_status || 'Bilinmiyor'}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const getStatusColor = (status) => {
  if (!status) return 'text-gray-500';
  
  if (status.includes('Çok İyi') || status.includes('İyi')) {
    return 'text-green-600';
  } else if (status.includes('Orta')) {
    return 'text-yellow-600';
  } else if (status.includes('Zayıf') || status.includes('Yüksek')) {
    return 'text-red-600';
  } else {
    return 'text-blue-600';
  }
};

export default SatelliteMap;

