"""
Sentinel-2 Satellite Data Integration Configuration
"""

import os
from typing import Optional
try:
    from pydantic_settings import BaseSettings
except ImportError:
    from pydantic import BaseSettings


class SatelliteConfig(BaseSettings):
    """Sentinel-2 konfigürasyon ayarları"""
    
    # SentinelHub API ayarları
    sentinelhub_client_id: Optional[str] = None
    sentinelhub_client_secret: Optional[str] = None
    sentinelhub_base_url: str = "https://services.sentinel-hub.com"
    
    # Veritabanı ayarları
    postgres_host: str = "localhost"
    postgres_port: int = 5432
    postgres_database: str = "ebbapp"
    postgres_username: str = "postgres"
    postgres_password: str = "password"
    
    # Analiz ayarları
    default_region: str = "Erzurum"
    max_cloud_coverage: float = 0.3  # Maksimum bulut oranı (%30)
    resolution: int = 20  # Metre cinsinden çözünürlük (SentinelHub limiti için)
    
    # Otomatik güncelleme ayarları
    auto_update_enabled: bool = True
    update_frequency_days: int = 7  # Haftalık güncelleme
    data_retention_months: int = 12  # 12 aylık veri saklama
    
    # API ayarları
    api_timeout: int = 300  # 5 dakika
    max_concurrent_requests: int = 5
    
    class Config:
        env_file = ".env"
        env_prefix = "SATELLITE_"
        extra = "ignore"  # Ekstra alanları yok say


# Global konfigürasyon instance'ı
config = SatelliteConfig()


# Sentinel-2 bant tanımları
SENTINEL_BANDS = {
    "B2": {"name": "Blue", "wavelength": 490, "resolution": 10},
    "B3": {"name": "Green", "wavelength": 560, "resolution": 10},
    "B4": {"name": "Red", "wavelength": 665, "resolution": 10},
    "B8": {"name": "NIR", "wavelength": 842, "resolution": 10},
    "B11": {"name": "SWIR1", "wavelength": 1610, "resolution": 20},
    "B12": {"name": "SWIR2", "wavelength": 2190, "resolution": 20},
}

# Analiz indeksleri
ANALYSIS_INDICES = {
    # Temel indeksler
    "NDVI": {
        "formula": "(B8 - B4) / (B8 + B4)",
        "description": "Normalized Difference Vegetation Index",
        "range": [-1, 1],
        "purpose": "Bitki örtüsü sağlığı"
    },
    "NDWI": {
        "formula": "(B3 - B8) / (B3 + B8)",
        "description": "Normalized Difference Water Index",
        "range": [-1, 1],
        "purpose": "Su kaynakları takibi"
    },
    "NDBI": {
        "formula": "(B11 - B8) / (B11 + B8)",
        "description": "Normalized Difference Built-up Index",
        "range": [-1, 1],
        "purpose": "Yapılaşma oranı"
    },
    "LST": {
        "formula": "B11 & B12",
        "description": "Land Surface Temperature",
        "range": [200, 350],  # Kelvin
        "purpose": "Yüzey sıcaklığı"
    },
    # Gelişmiş indeksler
    "EVI": {
        "formula": "2.5 × ((B8 - B4) / (B8 + 6 × B4 - 7.5 × B2 + 1))",
        "description": "Enhanced Vegetation Index",
        "range": [-1, 1],
        "purpose": "Geliştirilmiş bitki örtüsü indeksi (atmosferik düzeltmeli)"
    },
    "MNDWI": {
        "formula": "(B3 - B11) / (B3 + B11)",
        "description": "Modified Normalized Difference Water Index",
        "range": [-1, 1],
        "purpose": "Geliştirilmiş su tespiti"
    },
    "NBR": {
        "formula": "(B8 - B12) / (B8 + B12)",
        "description": "Normalized Burn Ratio",
        "range": [-1, 1],
        "purpose": "Yanmış alan tespiti ve yangın şiddeti"
    },
    "MSAVI": {
        "formula": "(2 × B8 + 1 - sqrt((2 × B8 + 1)² - 8 × (B8 - B4))) / 2",
        "description": "Modified Soil-Adjusted Vegetation Index",
        "range": [-1, 1],
        "purpose": "Toprak düzeltmeli bitki indeksi"
    },
    "NDMI": {
        "formula": "(B8 - B11) / (B8 + B11)",
        "description": "Normalized Difference Moisture Index",
        "range": [-1, 1],
        "purpose": "Bitki su içeriği ve kuraklık stresi"
    },
    "GNDVI": {
        "formula": "(B8 - B3) / (B8 + B3)",
        "description": "Green Normalized Difference Vegetation Index",
        "range": [-1, 1],
        "purpose": "Klorofil içeriği (erken büyüme aşamaları)"
    }
}

# Türkiye bölge koordinatları
TURKEY_REGIONS = {
    "Erzurum": {
        "bbox": [40.5, 39.5, 42.0, 41.5],
        "center": [41.0, 39.9],
        "area_km2": 25066
    },
    "Oltu-Erzurum": {
        "bbox": [41.7, 40.4, 42.2, 40.8],
        "center": [41.95, 40.6],
        "area_km2": 1380
    },
    "Istanbul": {
        "bbox": [28.0, 40.5, 29.5, 41.5],
        "center": [28.9, 41.0],
        "area_km2": 5461
    },
    "Ankara": {
        "bbox": [32.0, 39.5, 33.5, 40.5],
        "center": [32.8, 39.9],
        "area_km2": 25632
    }
}
