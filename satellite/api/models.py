"""
Sentinel-2 API için Pydantic modelleri
"""

from datetime import date, datetime
from typing import Dict, List, Optional, Any
from pydantic import BaseModel, Field


class SatelliteDataRequest(BaseModel):
    """Sentinel-2 verisi çekme isteği"""
    region: str = Field(..., description="Bölge adı")
    start_date: date = Field(..., description="Başlangıç tarihi")
    end_date: date = Field(..., description="Bitiş tarihi")
    bands: Optional[List[str]] = Field(default=None, description="Çekilecek bantlar")
    max_cloud_coverage: Optional[float] = Field(default=0.3, description="Maksimum bulut oranı")
    resolution: Optional[int] = Field(default=10, description="Çözünürlük (metre)")


class AnalysisRequest(BaseModel):
    """Analiz isteği"""
    region: str = Field(..., description="Bölge adı")
    analysis_type: str = Field(default="full_analysis", description="Analiz tipi")
    include_visualization: bool = Field(default=False, description="Görselleştirme dahil et")


class RegionResponse(BaseModel):
    """Bölge bilgileri yanıtı"""
    name: str = Field(..., description="Bölge adı")
    bbox: List[float] = Field(..., description="Bounding box koordinatları")
    center: List[float] = Field(..., description="Merkez koordinatları")
    area_km2: float = Field(..., description="Alan (km²)")
    available_dates: Optional[List[str]] = Field(default=None, description="Mevcut tarihler")


class SatelliteDataResponse(BaseModel):
    """Sentinel-2 veri yanıtı"""
    id: Optional[int] = Field(default=None, description="Veri ID'si")
    region: str = Field(..., description="Bölge adı")
    acquisition_date: str = Field(..., description="Görüntü alınma tarihi")
    analysis_date: str = Field(..., description="Analiz tarihi")
    data_shape: Optional[List[int]] = Field(default=None, description="Veri boyutları")
    metadata: Dict[str, Any] = Field(default={}, description="Veri metadata'sı")
    created_at: Optional[str] = Field(default=None, description="Oluşturulma tarihi")


class AnalysisResultResponse(BaseModel):
    """Analiz sonucu yanıtı"""
    id: Optional[int] = Field(default=None, description="Analiz ID'si")
    region: str = Field(..., description="Bölge adı")
    analysis_date: str = Field(..., description="Analiz tarihi")
    analysis_type: str = Field(..., description="Analiz tipi")
    
    # NDVI sonuçları
    ndvi_mean: Optional[float] = Field(default=None, description="NDVI ortalama")
    ndvi_std: Optional[float] = Field(default=None, description="NDVI standart sapma")
    ndvi_min: Optional[float] = Field(default=None, description="NDVI minimum")
    ndvi_max: Optional[float] = Field(default=None, description="NDVI maksimum")
    
    # NDWI sonuçları
    ndwi_mean: Optional[float] = Field(default=None, description="NDWI ortalama")
    ndwi_std: Optional[float] = Field(default=None, description="NDWI standart sapma")
    ndwi_min: Optional[float] = Field(default=None, description="NDWI minimum")
    ndwi_max: Optional[float] = Field(default=None, description="NDWI maksimum")
    
    # NDBI sonuçları
    ndbi_mean: Optional[float] = Field(default=None, description="NDBI ortalama")
    ndbi_std: Optional[float] = Field(default=None, description="NDBI standart sapma")
    ndbi_min: Optional[float] = Field(default=None, description="NDBI minimum")
    ndbi_max: Optional[float] = Field(default=None, description="NDBI maksimum")
    
    # LST sonuçları
    lst_mean: Optional[float] = Field(default=None, description="LST ortalama")
    lst_std: Optional[float] = Field(default=None, description="LST standart sapma")
    lst_min: Optional[float] = Field(default=None, description="LST minimum")
    lst_max: Optional[float] = Field(default=None, description="LST maksimum")
    
    # Durum değerlendirmeleri
    vegetation_status: Optional[str] = Field(default=None, description="Bitki örtüsü durumu")
    water_status: Optional[str] = Field(default=None, description="Su kaynakları durumu")
    urbanization_status: Optional[str] = Field(default=None, description="Yapılaşma durumu")
    temperature_status: Optional[str] = Field(default=None, description="Sıcaklık durumu")
    
    # Bölgesel değerlendirmeler
    regional_assessments: Dict[str, Any] = Field(default={}, description="Bölgesel değerlendirmeler")
    
    # Metadata
    created_at: Optional[str] = Field(default=None, description="Oluşturulma tarihi")


class DataQualityResponse(BaseModel):
    """Veri kalitesi yanıtı"""
    region: str = Field(..., description="Bölge adı")
    acquisition_date: str = Field(..., description="Görüntü alınma tarihi")
    nodata_ratio: Optional[float] = Field(default=None, description="NoData oranı")
    min_value: Optional[float] = Field(default=None, description="Minimum değer")
    max_value: Optional[float] = Field(default=None, description="Maksimum değer")
    mean_value: Optional[float] = Field(default=None, description="Ortalama değer")
    std_value: Optional[float] = Field(default=None, description="Standart sapma")
    quality_score: Optional[float] = Field(default=None, description="Kalite skoru")
    quality_issues: Dict[str, Any] = Field(default={}, description="Kalite sorunları")


class RegionalStatisticsResponse(BaseModel):
    """Bölgesel istatistikler yanıtı"""
    region: str = Field(..., description="Bölge adı")
    total_analyses: int = Field(..., description="Toplam analiz sayısı")
    latest_analysis: str = Field(..., description="Son analiz tarihi")
    earliest_analysis: str = Field(..., description="İlk analiz tarihi")
    
    # Ortalama değerler
    avg_ndvi: Optional[float] = Field(default=None, description="Ortalama NDVI")
    avg_ndwi: Optional[float] = Field(default=None, description="Ortalama NDWI")
    avg_ndbi: Optional[float] = Field(default=None, description="Ortalama NDBI")
    avg_lst: Optional[float] = Field(default=None, description="Ortalama LST")
    
    # Bitki örtüsü durumu sayıları
    excellent_vegetation_count: int = Field(default=0, description="Çok iyi bitki örtüsü sayısı")
    good_vegetation_count: int = Field(default=0, description="İyi bitki örtüsü sayısı")
    moderate_vegetation_count: int = Field(default=0, description="Orta bitki örtüsü sayısı")
    poor_vegetation_count: int = Field(default=0, description="Zayıf bitki örtüsü sayısı")


class HealthStatusResponse(BaseModel):
    """Sağlık durumu yanıtı"""
    region: str = Field(..., description="Bölge adı")
    overall_health: str = Field(..., description="Genel sağlık durumu")
    vegetation_health: str = Field(..., description="Bitki örtüsü sağlığı")
    water_health: str = Field(..., description="Su kaynakları sağlığı")
    urbanization_level: str = Field(..., description="Yapılaşma seviyesi")
    temperature_status: str = Field(..., description="Sıcaklık durumu")
    last_updated: str = Field(..., description="Son güncelleme tarihi")


class ErrorResponse(BaseModel):
    """Hata yanıtı"""
    error: str = Field(..., description="Hata mesajı")
    detail: Optional[str] = Field(default=None, description="Hata detayı")
    timestamp: str = Field(default_factory=lambda: datetime.now().isoformat(), description="Hata zamanı")


class SuccessResponse(BaseModel):
    """Başarı yanıtı"""
    message: str = Field(..., description="Başarı mesajı")
    data: Optional[Dict[str, Any]] = Field(default=None, description="Yanıt verisi")
    timestamp: str = Field(default_factory=lambda: datetime.now().isoformat(), description="Zaman damgası")










