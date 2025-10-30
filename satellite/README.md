# 🛰️ Sentinel-2 Satellite Data Integration

Bu modül, GBSoft Akıllı Yönetim Platformu için Sentinel-2 uydu verilerinin entegrasyonunu sağlar.

## Özellikler

- **SentinelHub API** entegrasyonu
- **NDVI, NDWI, NDBI, LST** analizleri
- **PostGIS** veritabanı entegrasyonu
- **Otomatik veri güncelleme**
- **REST API** endpoint'leri
- **Harita görselleştirme**

## Kurulum

```bash
# Python bağımlılıklarını yükle
pip install -r requirements.txt

# SentinelHub API anahtarını ayarla
export SENTINELHUB_CLIENT_ID="your_client_id"
export SENTINELHUB_CLIENT_SECRET="your_client_secret"
```

## Kullanım

```python
from satellite.services.sentinel_service import SentinelService

# Sentinel-2 verisi çek
service = SentinelService()
data = await service.fetch_satellite_data(
    region="Erzurum",
    start_date="2024-01-01",
    end_date="2024-01-31"
)

# NDVI analizi yap
ndvi_analysis = service.calculate_ndvi(data)
```

## API Endpoints

- `GET /api/satellite/regions` - Bölge listesi
- `GET /api/satellite/data/{region}` - Bölge verisi
- `GET /api/satellite/analysis/{region}` - Analiz sonuçları
- `POST /api/satellite/update` - Manuel veri güncelleme










