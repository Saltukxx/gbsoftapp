"""
SentinelHub API entegrasyonu için ana servis
"""

import asyncio
import logging
from datetime import datetime, timedelta
from typing import Dict, List, Optional, Tuple
import numpy as np

# Opsiyonel imports - eğer yüklü değilse mock fonksiyonlar kullanılır
try:
    import rasterio
    from rasterio.warp import transform_bounds
    RASTERIO_AVAILABLE = True
except ImportError:
    RASTERIO_AVAILABLE = False
    def transform_bounds(*args, **kwargs):
        return None

try:
    from sentinelhub import (
        SentinelHubRequest, 
        DataCollection, 
        MimeType, 
        CRS, 
        BBox,
        bbox_to_dimensions,
        SHConfig
    )
    SENTINELHUB_AVAILABLE = True
except ImportError:
    SENTINELHUB_AVAILABLE = False

try:
    import geopandas as gpd
    from shapely.geometry import box
    GEOPANDAS_AVAILABLE = True
except ImportError:
    GEOPANDAS_AVAILABLE = False

from ..config import config, SENTINEL_BANDS, TURKEY_REGIONS


logger = logging.getLogger(__name__)


class SentinelService:
    """SentinelHub API ile Sentinel-2 verilerini çekme servisi"""
    
    def __init__(self):
        """SentinelHub konfigürasyonunu başlat"""
        if SENTINELHUB_AVAILABLE:
            self.config = SHConfig()
            if config.sentinelhub_client_id:
                self.config.sh_client_id = config.sentinelhub_client_id
            if config.sentinelhub_client_secret:
                self.config.sh_client_secret = config.sentinelhub_client_secret
        else:
            self.config = None
            
        logger.info(f"SentinelService initialized - SentinelHub: {SENTINELHUB_AVAILABLE}, Rasterio: {RASTERIO_AVAILABLE}")
    
    async def fetch_satellite_data(
        self,
        region: str,
        start_date: str,
        end_date: str,
        bands: Optional[List[str]] = None,
        max_cloud_coverage: Optional[float] = None
    ) -> Dict:
        """
        Belirtilen bölge ve tarih aralığı için Sentinel-2 verisi çek
        
        Args:
            region: Bölge adı (örn: "Erzurum")
            start_date: Başlangıç tarihi (YYYY-MM-DD)
            end_date: Bitiş tarihi (YYYY-MM-DD)
            bands: Çekilecek bantlar (varsayılan: B2, B3, B4, B8, B11, B12)
            max_cloud_coverage: Maksimum bulut oranı
            
        Returns:
            Dict: Uydu verisi ve metadata
        """
        try:
            if not SENTINELHUB_AVAILABLE:
                logger.warning("SentinelHub kütüphanesi yüklü değil, mock veri döndürülüyor")
                return self._get_mock_data(region, start_date, end_date, bands, max_cloud_coverage)
            
            # Bölge koordinatlarını al
            if region not in TURKEY_REGIONS:
                raise ValueError(f"Desteklenmeyen bölge: {region}")
            
            region_info = TURKEY_REGIONS[region]
            bbox = BBox(region_info["bbox"], crs=CRS.WGS84)
            
            # Varsayılan bantları ayarla
            if bands is None:
                bands = ["B2", "B3", "B4", "B8", "B11", "B12"]
            
            # Bulut oranını ayarla
            if max_cloud_coverage is None:
                max_cloud_coverage = config.max_cloud_coverage
            
            # SentinelHub size limitini kontrol et (max 2500x2500)
            dimensions = bbox_to_dimensions(bbox, resolution=config.resolution)
            max_size = 2500
            
            if dimensions[0] > max_size or dimensions[1] > max_size:
                # Boyutu sınırla
                scale_factor = min(max_size / dimensions[0], max_size / dimensions[1])
                new_width = int(dimensions[0] * scale_factor)
                new_height = int(dimensions[1] * scale_factor)
                size = (new_width, new_height)
                logger.info(f"Boyut sınırlandırıldı: {dimensions} -> {size}")
            else:
                size = dimensions
            
            # Sentinel-2 verisi çek
            request = SentinelHubRequest(
                evalscript=self._get_evalscript(bands),
                input_data=[
                    SentinelHubRequest.input_data(
                        data_collection=DataCollection.SENTINEL2_L2A,
                        time_interval=(start_date, end_date),
                        maxcc=max_cloud_coverage
                    )
                ],
                responses=[
                    SentinelHubRequest.output_response("default", MimeType.TIFF)
                ],
                bbox=bbox,
                size=size,
                config=self.config
            )
            
            # Veriyi çek
            logger.info(f"Sentinel-2 verisi çekiliyor: {region}, {start_date} - {end_date}")
            data = await asyncio.get_event_loop().run_in_executor(
                None, request.get_data
            )
            
            # Metadata oluştur
            metadata = {
                "region": region,
                "start_date": start_date,
                "end_date": end_date,
                "bands": bands,
                "cloud_coverage": max_cloud_coverage,
                "resolution": config.resolution,
                "bbox": region_info["bbox"],
                "acquisition_date": datetime.now().isoformat(),
                "data_shape": data.shape if hasattr(data, 'shape') else None
            }
            
            logger.info(f"Sentinel-2 verisi başarıyla çekildi: {region}")
            return {
                "data": data,
                "metadata": metadata,
                "bbox": bbox
            }
            
        except Exception as e:
            logger.error(f"Sentinel-2 veri çekme hatası: {str(e)}")
            # Hata durumunda mock veri döndür
            return self._get_mock_data(region, start_date, end_date, bands, max_cloud_coverage)
    
    def _get_mock_data(self, region: str, start_date: str, end_date: str, bands: Optional[List[str]], max_cloud_coverage: Optional[float]) -> Dict:
        """Mock uydu verisi oluştur (test amaçlı)"""
        logger.info(f"Mock uydu verisi oluşturuluyor: {region}")
        
        # Mock veri oluştur
        mock_data = np.random.rand(100, 100, 6) * 1000 + 500
        
        # Mock bbox oluştur
        class MockBBox:
            def __init__(self, bbox):
                self.min_x = bbox[0]
                self.min_y = bbox[1] 
                self.max_x = bbox[2]
                self.max_y = bbox[3]
        
        region_info = TURKEY_REGIONS.get(region, TURKEY_REGIONS["Erzurum"])
        mock_bbox = MockBBox(region_info["bbox"])
        
        # Mock metadata
        metadata = {
            "region": region,
            "start_date": start_date,
            "end_date": end_date,
            "bands": bands or ["B2", "B3", "B4", "B8", "B11", "B12"],
            "cloud_coverage": max_cloud_coverage or 0.1,
            "resolution": config.resolution,
            "bbox": region_info["bbox"],
            "acquisition_date": datetime.now().isoformat(),
            "data_shape": mock_data.shape,
            "mock_data": True
        }
        
        return {
            "data": mock_data,
            "metadata": metadata,
            "bbox": mock_bbox
        }
    
    def _get_evalscript(self, bands: List[str]) -> str:
        """SentinelHub evalscript oluştur"""
        # Sentinel-2 bantlarını doğru formatta iste
        band_inputs = []
        for band in bands:
            if band == "B2":
                band_inputs.append('"B02"')
            elif band == "B3":
                band_inputs.append('"B03"')
            elif band == "B4":
                band_inputs.append('"B04"')
            elif band == "B8":
                band_inputs.append('"B08"')
            elif band == "B11":
                band_inputs.append('"B11"')
            elif band == "B12":
                band_inputs.append('"B12"')
        
        # Band mapping for sample access
        band_mapping = {}
        for i, band in enumerate(bands):
            if band == "B2":
                band_mapping[band] = "B02"
            elif band == "B3":
                band_mapping[band] = "B03"
            elif band == "B4":
                band_mapping[band] = "B04"
            elif band == "B8":
                band_mapping[band] = "B08"
            elif band == "B11":
                band_mapping[band] = "B11"
            elif band == "B12":
                band_mapping[band] = "B12"
        
        evalscript = f"""
        //VERSION=3
        function setup() {{
            return {{
                input: [{', '.join(band_inputs)}],
                output: {{ bands: {len(bands)} }}
            }};
        }}
        
        function evaluatePixel(sample) {{
            return [{', '.join([f'sample.{band_mapping[band]}' for band in bands])}];
        }}
        """
        return evalscript
    
    async def get_available_dates(
        self,
        region: str,
        start_date: str,
        end_date: str
    ) -> List[str]:
        """
        Belirtilen tarih aralığında mevcut Sentinel-2 görüntü tarihlerini al
        
        Args:
            region: Bölge adı
            start_date: Başlangıç tarihi
            end_date: Bitiş tarihi
            
        Returns:
            List[str]: Mevcut tarihler
        """
        try:
            # SentinelHub API'den mevcut tarihleri al
            # Bu basitleştirilmiş bir implementasyon
            # Gerçek implementasyonda SentinelHub'ın tarih sorgulama API'si kullanılmalı
            
            start_dt = datetime.strptime(start_date, "%Y-%m-%d")
            end_dt = datetime.strptime(end_date, "%Y-%m-%d")
            
            # Sentinel-2 yaklaşık 5 günde bir görüntü alır
            available_dates = []
            current_date = start_dt
            
            while current_date <= end_dt:
                # Sentinel-2'ın genel döngüsüne göre tarih kontrolü
                if current_date.weekday() in [0, 2, 4]:  # Pazartesi, Çarşamba, Cuma
                    available_dates.append(current_date.strftime("%Y-%m-%d"))
                current_date += timedelta(days=5)
            
            logger.info(f"Mevcut tarihler bulundu: {len(available_dates)} adet")
            return available_dates
            
        except Exception as e:
            logger.error(f"Tarih sorgulama hatası: {str(e)}")
            return []
    
    async def check_data_quality(
        self,
        data: np.ndarray,
        metadata: Dict
    ) -> Dict[str, float]:
        """
        Çekilen uydu verisinin kalitesini kontrol et
        
        Args:
            data: Uydu verisi
            metadata: Veri metadata'sı
            
        Returns:
            Dict: Kalite metrikleri
        """
        try:
            quality_metrics = {}
            
            # NoData değerlerini kontrol et
            if hasattr(data, 'shape'):
                total_pixels = data.size
                nodata_pixels = np.sum(data == 0)
                quality_metrics["nodata_ratio"] = nodata_pixels / total_pixels
            
            # Veri aralığını kontrol et
            if hasattr(data, 'min') and hasattr(data, 'max'):
                quality_metrics["min_value"] = float(data.min())
                quality_metrics["max_value"] = float(data.max())
                quality_metrics["mean_value"] = float(data.mean())
            
            # Metadata kalitesi
            quality_metrics["has_metadata"] = bool(metadata)
            quality_metrics["bands_count"] = len(metadata.get("bands", []))
            
            logger.info(f"Veri kalitesi değerlendirildi: {quality_metrics}")
            return quality_metrics
            
        except Exception as e:
            logger.error(f"Kalite kontrol hatası: {str(e)}")
            return {}
    
    async def save_data_to_file(
        self,
        data: np.ndarray,
        metadata: Dict,
        output_path: str
    ) -> bool:
        """
        Uydu verisini dosyaya kaydet
        
        Args:
            data: Uydu verisi
            metadata: Veri metadata'sı
            output_path: Çıktı dosya yolu
            
        Returns:
            bool: Kaydetme başarı durumu
        """
        try:
            if not RASTERIO_AVAILABLE:
                logger.warning("Rasterio kütüphanesi yüklü değil, veri kaydedilemedi")
                return False
            
            # GeoTIFF olarak kaydet
            with rasterio.open(
                output_path,
                'w',
                driver='GTiff',
                height=data.shape[0],
                width=data.shape[1],
                count=len(metadata.get("bands", [])),
                dtype=data.dtype,
                crs='EPSG:4326',
                transform=rasterio.transform.from_bounds(
                    *metadata["bbox"], data.shape[1], data.shape[0]
                )
            ) as dst:
                dst.write(data)
            
            logger.info(f"Veri dosyaya kaydedildi: {output_path}")
            return True
            
        except Exception as e:
            logger.error(f"Dosya kaydetme hatası: {str(e)}")
            return False
