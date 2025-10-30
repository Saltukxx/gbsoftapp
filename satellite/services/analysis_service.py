"""
Sentinel-2 verileri için analiz servisi
NDVI, NDWI, NDBI, LST hesaplamaları
"""

import numpy as np
import logging
from typing import Dict, Tuple, Optional
from datetime import datetime

# Opsiyonel imports
try:
    import matplotlib.pyplot as plt
    MATPLOTLIB_AVAILABLE = True
except ImportError:
    MATPLOTLIB_AVAILABLE = False

try:
    import seaborn as sns
    SEABORN_AVAILABLE = True
except ImportError:
    SEABORN_AVAILABLE = False

from ..config import ANALYSIS_INDICES, SENTINEL_BANDS


logger = logging.getLogger(__name__)


class AnalysisService:
    """Sentinel-2 verileri için analiz servisi"""
    
    def __init__(self):
        """Analiz servisini başlat"""
        logger.info(f"AnalysisService initialized - Matplotlib: {MATPLOTLIB_AVAILABLE}, Seaborn: {SEABORN_AVAILABLE}")
    
    def calculate_ndvi(
        self,
        nir_band: np.ndarray,
        red_band: np.ndarray
    ) -> np.ndarray:
        """
        Normalized Difference Vegetation Index (NDVI) hesapla
        
        Args:
            nir_band: Yakın kızılötesi bant (B8)
            red_band: Kırmızı bant (B4)
            
        Returns:
            np.ndarray: NDVI değerleri
        """
        try:
            # NDVI = (NIR - Red) / (NIR + Red)
            # Convert to float64 to avoid casting issues
            nir_float = nir_band.astype(np.float64)
            red_float = red_band.astype(np.float64)
            
            ndvi = np.divide(
                nir_float - red_float,
                nir_float + red_float,
                out=np.zeros_like(nir_float),
                where=(nir_float + red_float) != 0
            )
            
            # Geçersiz değerleri temizle
            ndvi = np.where(np.isnan(ndvi) | np.isinf(ndvi), 0, ndvi)
            ndvi = np.clip(ndvi, -1, 1)
            
            logger.info(f"NDVI hesaplandı - Min: {ndvi.min():.3f}, Max: {ndvi.max():.3f}")
            return ndvi
            
        except Exception as e:
            logger.error(f"NDVI hesaplama hatası: {str(e)}")
            return np.zeros_like(nir_band)
    
    def calculate_ndwi(
        self,
        green_band: np.ndarray,
        nir_band: np.ndarray
    ) -> np.ndarray:
        """
        Normalized Difference Water Index (NDWI) hesapla
        
        Args:
            green_band: Yeşil bant (B3)
            nir_band: Yakın kızılötesi bant (B8)
            
        Returns:
            np.ndarray: NDWI değerleri
        """
        try:
            # NDWI = (Green - NIR) / (Green + NIR)
            # Convert to float64 to avoid casting issues
            green_float = green_band.astype(np.float64)
            nir_float = nir_band.astype(np.float64)
            
            ndwi = np.divide(
                green_float - nir_float,
                green_float + nir_float,
                out=np.zeros_like(green_float),
                where=(green_float + nir_float) != 0
            )
            
            # Geçersiz değerleri temizle
            ndwi = np.where(np.isnan(ndwi) | np.isinf(ndwi), 0, ndwi)
            ndwi = np.clip(ndwi, -1, 1)
            
            logger.info(f"NDWI hesaplandı - Min: {ndwi.min():.3f}, Max: {ndwi.max():.3f}")
            return ndwi
            
        except Exception as e:
            logger.error(f"NDWI hesaplama hatası: {str(e)}")
            return np.zeros_like(green_band)
    
    def calculate_ndbi(
        self,
        swir1_band: np.ndarray,
        nir_band: np.ndarray
    ) -> np.ndarray:
        """
        Normalized Difference Built-up Index (NDBI) hesapla
        
        Args:
            swir1_band: SWIR1 bant (B11)
            nir_band: Yakın kızılötesi bant (B8)
            
        Returns:
            np.ndarray: NDBI değerleri
        """
        try:
            # NDBI = (SWIR1 - NIR) / (SWIR1 + NIR)
            # Convert to float64 to avoid casting issues
            swir1_float = swir1_band.astype(np.float64)
            nir_float = nir_band.astype(np.float64)
            
            ndbi = np.divide(
                swir1_float - nir_float,
                swir1_float + nir_float,
                out=np.zeros_like(swir1_float),
                where=(swir1_float + nir_float) != 0
            )
            
            # Geçersiz değerleri temizle
            ndbi = np.where(np.isnan(ndbi) | np.isinf(ndbi), 0, ndbi)
            ndbi = np.clip(ndbi, -1, 1)
            
            logger.info(f"NDBI hesaplandı - Min: {ndbi.min():.3f}, Max: {ndbi.max():.3f}")
            return ndbi
            
        except Exception as e:
            logger.error(f"NDBI hesaplama hatası: {str(e)}")
            return np.zeros_like(swir1_band)
    
    def calculate_lst(
        self,
        swir1_band: np.ndarray,
        swir2_band: np.ndarray
    ) -> np.ndarray:
        """
        Land Surface Temperature (LST) hesapla
        
        Args:
            swir1_band: SWIR1 bant (B11)
            swir2_band: SWIR2 bant (B12)
            
        Returns:
            np.ndarray: LST değerleri (Kelvin)
        """
        try:
            # Basitleştirilmiş LST hesaplama
            # Gerçek implementasyonda daha karmaşık algoritmalar kullanılmalı
            
            # Toprak emissivity hesaplama
            emissivity = 0.95 + 0.01 * np.divide(
                swir1_band - swir2_band,
                swir1_band + swir2_band,
                out=np.ones_like(swir1_band) * 0.96,
                where=(swir1_band + swir2_band) != 0
            )
            
            # LST hesaplama (basitleştirilmiş)
            lst = 300 + (swir1_band * 0.1)  # Basit dönüşüm
            
            # Geçersiz değerleri temizle
            lst = np.where(np.isnan(lst) | np.isinf(lst), 300, lst)
            lst = np.clip(lst, 200, 350)  # Fiziksel sınırlar
            
            logger.info(f"LST hesaplandı - Min: {lst.min():.1f}K, Max: {lst.max():.1f}K")
            return lst
            
        except Exception as e:
            logger.error(f"LST hesaplama hatası: {str(e)}")
            return np.full_like(swir1_band, 300)
    
    def calculate_evi(
        self,
        nir_band: np.ndarray,
        red_band: np.ndarray,
        blue_band: np.ndarray
    ) -> np.ndarray:
        """
        Enhanced Vegetation Index (EVI) hesapla
        NDVI'den daha iyi performans gösterir, atmosferik ve toprak etkilerini azaltır
        
        Args:
            nir_band: Yakın kızılötesi bant (B8)
            red_band: Kırmızı bant (B4)
            blue_band: Mavi bant (B2)
            
        Returns:
            np.ndarray: EVI değerleri
        """
        try:
            # EVI = 2.5 × ((NIR - Red) / (NIR + 6 × Red - 7.5 × Blue + 1))
            nir_float = nir_band.astype(np.float64)
            red_float = red_band.astype(np.float64)
            blue_float = blue_band.astype(np.float64)
            
            denominator = nir_float + 6 * red_float - 7.5 * blue_float + 1
            evi = 2.5 * np.divide(
                nir_float - red_float,
                denominator,
                out=np.zeros_like(nir_float),
                where=denominator != 0
            )
            
            # Geçersiz değerleri temizle
            evi = np.where(np.isnan(evi) | np.isinf(evi), 0, evi)
            evi = np.clip(evi, -1, 1)
            
            logger.info(f"EVI hesaplandı - Min: {evi.min():.3f}, Max: {evi.max():.3f}")
            return evi
            
        except Exception as e:
            logger.error(f"EVI hesaplama hatası: {str(e)}")
            return np.zeros_like(nir_band)
    
    def calculate_mndwi(
        self,
        green_band: np.ndarray,
        swir1_band: np.ndarray
    ) -> np.ndarray:
        """
        Modified Normalized Difference Water Index (MNDWI) hesapla
        NDWI'den daha iyi su tespiti, yapılaşma ve bitki gürültüsünü bastırır
        
        Args:
            green_band: Yeşil bant (B3)
            swir1_band: SWIR1 bant (B11)
            
        Returns:
            np.ndarray: MNDWI değerleri
        """
        try:
            # MNDWI = (Green - SWIR1) / (Green + SWIR1)
            green_float = green_band.astype(np.float64)
            swir1_float = swir1_band.astype(np.float64)
            
            mndwi = np.divide(
                green_float - swir1_float,
                green_float + swir1_float,
                out=np.zeros_like(green_float),
                where=(green_float + swir1_float) != 0
            )
            
            # Geçersiz değerleri temizle
            mndwi = np.where(np.isnan(mndwi) | np.isinf(mndwi), 0, mndwi)
            mndwi = np.clip(mndwi, -1, 1)
            
            logger.info(f"MNDWI hesaplandı - Min: {mndwi.min():.3f}, Max: {mndwi.max():.3f}")
            return mndwi
            
        except Exception as e:
            logger.error(f"MNDWI hesaplama hatası: {str(e)}")
            return np.zeros_like(green_band)
    
    def calculate_nbr(
        self,
        nir_band: np.ndarray,
        swir2_band: np.ndarray
    ) -> np.ndarray:
        """
        Normalized Burn Ratio (NBR) hesapla
        Yanmış alanları tespit eder ve yangın şiddetini değerlendirir
        
        Args:
            nir_band: Yakın kızılötesi bant (B8)
            swir2_band: SWIR2 bant (B12)
            
        Returns:
            np.ndarray: NBR değerleri
        """
        try:
            # NBR = (NIR - SWIR2) / (NIR + SWIR2)
            nir_float = nir_band.astype(np.float64)
            swir2_float = swir2_band.astype(np.float64)
            
            nbr = np.divide(
                nir_float - swir2_float,
                nir_float + swir2_float,
                out=np.zeros_like(nir_float),
                where=(nir_float + swir2_float) != 0
            )
            
            # Geçersiz değerleri temizle
            nbr = np.where(np.isnan(nbr) | np.isinf(nbr), 0, nbr)
            nbr = np.clip(nbr, -1, 1)
            
            logger.info(f"NBR hesaplandı - Min: {nbr.min():.3f}, Max: {nbr.max():.3f}")
            return nbr
            
        except Exception as e:
            logger.error(f"NBR hesaplama hatası: {str(e)}")
            return np.zeros_like(nir_band)
    
    def calculate_msavi(
        self,
        nir_band: np.ndarray,
        red_band: np.ndarray
    ) -> np.ndarray:
        """
        Modified Soil-Adjusted Vegetation Index (MSAVI) hesapla
        SAVI'den daha iyi performans, otomatik toprak faktörü ayarı
        
        Args:
            nir_band: Yakın kızılötesi bant (B8)
            red_band: Kırmızı bant (B4)
            
        Returns:
            np.ndarray: MSAVI değerleri
        """
        try:
            # MSAVI = (2 × NIR + 1 - sqrt((2 × NIR + 1)² - 8 × (NIR - Red))) / 2
            nir_float = nir_band.astype(np.float64)
            red_float = red_band.astype(np.float64)
            
            term1 = 2 * nir_float + 1
            term2 = np.square(term1) - 8 * (nir_float - red_float)
            
            # Negatif değerleri kontrol et
            term2 = np.maximum(term2, 0)
            
            msavi = (term1 - np.sqrt(term2)) / 2
            
            # Geçersiz değerleri temizle
            msavi = np.where(np.isnan(msavi) | np.isinf(msavi), 0, msavi)
            msavi = np.clip(msavi, -1, 1)
            
            logger.info(f"MSAVI hesaplandı - Min: {msavi.min():.3f}, Max: {msavi.max():.3f}")
            return msavi
            
        except Exception as e:
            logger.error(f"MSAVI hesaplama hatası: {str(e)}")
            return np.zeros_like(nir_band)
    
    def calculate_ndmi(
        self,
        nir_band: np.ndarray,
        swir1_band: np.ndarray
    ) -> np.ndarray:
        """
        Normalized Difference Moisture Index (NDMI) hesapla
        Bitki su içeriği ve kuraklık stresi tespiti
        
        Args:
            nir_band: Yakın kızılötesi bant (B8)
            swir1_band: SWIR1 bant (B11)
            
        Returns:
            np.ndarray: NDMI değerleri
        """
        try:
            # NDMI = (NIR - SWIR1) / (NIR + SWIR1)
            nir_float = nir_band.astype(np.float64)
            swir1_float = swir1_band.astype(np.float64)
            
            ndmi = np.divide(
                nir_float - swir1_float,
                nir_float + swir1_float,
                out=np.zeros_like(nir_float),
                where=(nir_float + swir1_float) != 0
            )
            
            # Geçersiz değerleri temizle
            ndmi = np.where(np.isnan(ndmi) | np.isinf(ndmi), 0, ndmi)
            ndmi = np.clip(ndmi, -1, 1)
            
            logger.info(f"NDMI hesaplandı - Min: {ndmi.min():.3f}, Max: {ndmi.max():.3f}")
            return ndmi
            
        except Exception as e:
            logger.error(f"NDMI hesaplama hatası: {str(e)}")
            return np.zeros_like(nir_band)
    
    def calculate_gndvi(
        self,
        nir_band: np.ndarray,
        green_band: np.ndarray
    ) -> np.ndarray:
        """
        Green Normalized Difference Vegetation Index (GNDVI) hesapla
        Klorofil içeriğine daha duyarlı, erken büyüme aşamaları için iyi
        
        Args:
            nir_band: Yakın kızılötesi bant (B8)
            green_band: Yeşil bant (B3)
            
        Returns:
            np.ndarray: GNDVI değerleri
        """
        try:
            # GNDVI = (NIR - Green) / (NIR + Green)
            nir_float = nir_band.astype(np.float64)
            green_float = green_band.astype(np.float64)
            
            gndvi = np.divide(
                nir_float - green_float,
                nir_float + green_float,
                out=np.zeros_like(nir_float),
                where=(nir_float + green_float) != 0
            )
            
            # Geçersiz değerleri temizle
            gndvi = np.where(np.isnan(gndvi) | np.isinf(gndvi), 0, gndvi)
            gndvi = np.clip(gndvi, -1, 1)
            
            logger.info(f"GNDVI hesaplandı - Min: {gndvi.min():.3f}, Max: {gndvi.max():.3f}")
            return gndvi
            
        except Exception as e:
            logger.error(f"GNDVI hesaplama hatası: {str(e)}")
            return np.zeros_like(nir_band)
    
    def analyze_satellite_data(
        self,
        satellite_data: Dict,
        region: str
    ) -> Dict:
        """
        Sentinel-2 verisini kapsamlı analiz et
        
        Args:
            satellite_data: Sentinel-2 verisi
            region: Bölge adı
            
        Returns:
            Dict: Analiz sonuçları
        """
        try:
            data = satellite_data["data"]
            metadata = satellite_data["metadata"]
            
            # Convert to numpy array if it's a list
            if isinstance(data, list):
                data = np.array(data)
            
            # Debug logging
            logger.info(f"Data type: {type(data)}, shape: {data.shape if hasattr(data, 'shape') else 'No shape'}")
            
            # Handle different data shapes
            if len(data.shape) == 4:  # (time, height, width, bands)
                data = data[0]  # Take the first time slice
                logger.info(f"Removed time dimension, new shape: {data.shape}")
            elif len(data.shape) == 3:  # (height, width, bands)
                pass  # Already correct format
            else:
                logger.error(f"Unexpected data shape: {data.shape}")
                return {}
            
            # Bantları ayır (varsayılan sıralama: B2, B3, B4, B8, B11, B12)
            bands = metadata.get("bands", ["B2", "B3", "B4", "B8", "B11", "B12"])
            
            if len(data.shape) == 3 and data.shape[2] >= 6:
                blue = data[:, :, 0]    # B2
                green = data[:, :, 1]   # B3
                red = data[:, :, 2]     # B4
                nir = data[:, :, 3]     # B8
                swir1 = data[:, :, 4]   # B11
                swir2 = data[:, :, 5]   # B12
            else:
                logger.error("Veri formatı uygun değil")
                return {}
            
            # Analizleri hesapla - Temel indeksler
            analyses = {
                "ndvi": self.calculate_ndvi(nir, red),
                "ndwi": self.calculate_ndwi(green, nir),
                "ndbi": self.calculate_ndbi(swir1, nir),
                "lst": self.calculate_lst(swir1, swir2)
            }
            
            # Ek indeksleri hesapla
            analyses.update({
                "evi": self.calculate_evi(nir, red, blue),
                "mndwi": self.calculate_mndwi(green, swir1),
                "nbr": self.calculate_nbr(nir, swir2),
                "msavi": self.calculate_msavi(nir, red),
                "ndmi": self.calculate_ndmi(nir, swir1),
                "gndvi": self.calculate_gndvi(nir, green)
            })
            
            # İstatistikleri hesapla
            statistics = {}
            for analysis_name, analysis_data in analyses.items():
                statistics[analysis_name] = {
                    "min": float(np.nanmin(analysis_data)),
                    "max": float(np.nanmax(analysis_data)),
                    "mean": float(np.nanmean(analysis_data)),
                    "std": float(np.nanstd(analysis_data)),
                    "median": float(np.nanmedian(analysis_data))
                }
            
            # Bölgesel değerlendirmeler
            regional_assessments = self._assess_regional_conditions(analyses, region)
            
            # Sonuçları derle
            results = {
                "region": region,
                "analysis_date": datetime.now().isoformat(),
                "analyses": analyses,
                "statistics": statistics,
                "regional_assessments": regional_assessments,
                "metadata": metadata
            }
            
            logger.info(f"Bölge analizi tamamlandı: {region}")
            return results
            
        except Exception as e:
            logger.error(f"Analiz hatası: {str(e)}")
            return {}
    
    def _assess_regional_conditions(
        self,
        analyses: Dict[str, np.ndarray],
        region: str
    ) -> Dict:
        """
        Bölgesel koşulları değerlendir
        
        Args:
            analyses: Analiz sonuçları
            region: Bölge adı
            
        Returns:
            Dict: Bölgesel değerlendirmeler
        """
        try:
            assessments = {}
            
            # NDVI değerlendirmesi (bitki örtüsü)
            ndvi_mean = np.nanmean(analyses["ndvi"])
            if ndvi_mean > 0.6:
                vegetation_status = "Çok İyi"
            elif ndvi_mean > 0.4:
                vegetation_status = "İyi"
            elif ndvi_mean > 0.2:
                vegetation_status = "Orta"
            else:
                vegetation_status = "Zayıf"
            
            assessments["vegetation_health"] = {
                "status": vegetation_status,
                "ndvi_mean": float(ndvi_mean),
                "description": f"{region} bölgesinde bitki örtüsü {vegetation_status.lower()} durumda"
            }
            
            # NDWI değerlendirmesi (su kaynakları)
            ndwi_mean = np.nanmean(analyses["ndwi"])
            if ndwi_mean > 0.1:
                water_status = "Su Kaynakları Mevcut"
            elif ndwi_mean > -0.1:
                water_status = "Sınırlı Su"
            else:
                water_status = "Su Kaynakları Az"
            
            assessments["water_resources"] = {
                "status": water_status,
                "ndwi_mean": float(ndwi_mean),
                "description": f"{region} bölgesinde {water_status.lower()}"
            }
            
            # NDBI değerlendirmesi (yapılaşma)
            ndbi_mean = np.nanmean(analyses["ndbi"])
            if ndbi_mean > 0.1:
                urbanization_status = "Yüksek Yapılaşma"
            elif ndbi_mean > -0.1:
                urbanization_status = "Orta Yapılaşma"
            else:
                urbanization_status = "Düşük Yapılaşma"
            
            assessments["urbanization"] = {
                "status": urbanization_status,
                "ndbi_mean": float(ndbi_mean),
                "description": f"{region} bölgesinde {urbanization_status.lower()}"
            }
            
            # LST değerlendirmesi (sıcaklık)
            lst_mean = np.nanmean(analyses["lst"])
            lst_celsius = lst_mean - 273.15  # Kelvin'den Celsius'a
            
            if lst_celsius > 35:
                temperature_status = "Çok Sıcak"
            elif lst_celsius > 25:
                temperature_status = "Sıcak"
            elif lst_celsius > 15:
                temperature_status = "Ilıman"
            else:
                temperature_status = "Soğuk"
            
            assessments["surface_temperature"] = {
                "status": temperature_status,
                "temperature_celsius": float(lst_celsius),
                "temperature_kelvin": float(lst_mean),
                "description": f"{region} bölgesinde yüzey sıcaklığı {temperature_status.lower()}"
            }
            
            return assessments
            
        except Exception as e:
            logger.error(f"Bölgesel değerlendirme hatası: {str(e)}")
            return {}
    
    def generate_visualization(
        self,
        analyses: Dict[str, np.ndarray],
        output_path: str,
        region: str
    ) -> bool:
        """
        Analiz sonuçları için görselleştirme oluştur
        
        Args:
            analyses: Analiz sonuçları
            output_path: Çıktı dosya yolu
            region: Bölge adı
            
        Returns:
            bool: Görselleştirme başarı durumu
        """
        try:
            if not MATPLOTLIB_AVAILABLE:
                logger.warning("Matplotlib kütüphanesi yüklü değil, görselleştirme oluşturulamadı")
                return False
            
            fig, axes = plt.subplots(2, 2, figsize=(15, 12))
            fig.suptitle(f'Sentinel-2 Analiz Sonuçları - {region}', fontsize=16)
            
            # NDVI
            im1 = axes[0, 0].imshow(analyses["ndvi"], cmap='RdYlGn', vmin=-1, vmax=1)
            axes[0, 0].set_title('NDVI - Bitki Örtüsü İndeksi')
            axes[0, 0].axis('off')
            plt.colorbar(im1, ax=axes[0, 0])
            
            # NDWI
            im2 = axes[0, 1].imshow(analyses["ndwi"], cmap='Blues', vmin=-1, vmax=1)
            axes[0, 1].set_title('NDWI - Su İndeksi')
            axes[0, 1].axis('off')
            plt.colorbar(im2, ax=axes[0, 1])
            
            # NDBI
            im3 = axes[1, 0].imshow(analyses["ndbi"], cmap='Reds', vmin=-1, vmax=1)
            axes[1, 0].set_title('NDBI - Yapılaşma İndeksi')
            axes[1, 0].axis('off')
            plt.colorbar(im3, ax=axes[1, 0])
            
            # LST
            im4 = axes[1, 1].imshow(analyses["lst"] - 273.15, cmap='hot', vmin=0, vmax=50)
            axes[1, 1].set_title('LST - Yüzey Sıcaklığı (°C)')
            axes[1, 1].axis('off')
            plt.colorbar(im4, ax=axes[1, 1])
            
            plt.tight_layout()
            plt.savefig(output_path, dpi=300, bbox_inches='tight')
            plt.close()
            
            logger.info(f"Görselleştirme oluşturuldu: {output_path}")
            return True
            
        except Exception as e:
            logger.error(f"Görselleştirme hatası: {str(e)}")
            return False
