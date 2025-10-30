"""
Sentinel-2 otomatik görevler
"""

import asyncio
import logging
from datetime import datetime, timedelta
from typing import Dict, List, Optional, Any
import numpy as np

from ..services import SentinelService, AnalysisService, DatabaseService
from ..config import config, TURKEY_REGIONS


logger = logging.getLogger(__name__)


class BaseTask:
    """Temel görev sınıfı"""
    
    def __init__(self, name: str):
        self.name = name
        self.logger = logging.getLogger(f"Task.{name}")
    
    async def execute(self, *args, **kwargs) -> Dict[str, Any]:
        """Görevi çalıştır"""
        raise NotImplementedError


class DataUpdateTask(BaseTask):
    """Veri güncelleme görevi"""
    
    def __init__(self, sentinel_service: SentinelService, database_service: DatabaseService):
        super().__init__("DataUpdate")
        self.sentinel_service = sentinel_service
        self.database_service = database_service
    
    async def execute(
        self,
        regions: Optional[List[str]] = None,
        days_back: int = 7,
        force_update: bool = False
    ) -> Dict[str, Any]:
        """
        Veri güncelleme görevini çalıştır
        
        Args:
            regions: Güncellenecek bölgeler (None ise tüm bölgeler)
            days_back: Kaç gün geriye gidilecek
            force_update: Zorla güncelleme
            
        Returns:
            Dict: Görev sonuçları
        """
        try:
            self.logger.info(f"Veri güncelleme görevi başlatıldı: {regions or 'tüm bölgeler'}")
            
            if regions is None:
                regions = list(TURKEY_REGIONS.keys())
            
            results = {
                "task": "data_update",
                "start_time": datetime.now().isoformat(),
                "regions": regions,
                "updated_regions": [],
                "failed_regions": [],
                "total_records": 0,
                "errors": []
            }
            
            end_date = datetime.now()
            start_date = end_date - timedelta(days=days_back)
            
            for region_name in regions:
                try:
                    self.logger.info(f"Veri güncelleniyor: {region_name}")
                    
                    # Mevcut veriyi kontrol et
                    if not force_update:
                        existing_data = await self.database_service.get_satellite_data(
                            region_name=region_name,
                            start_date=start_date.strftime("%Y-%m-%d"),
                            end_date=end_date.strftime("%Y-%m-%d"),
                            limit=1
                        )
                        
                        if existing_data:
                            self.logger.info(f"{region_name} için veri zaten mevcut, atlanıyor")
                            continue
                    
                    # Yeni veri çek
                    satellite_data = await self.sentinel_service.fetch_satellite_data(
                        region=region_name,
                        start_date=start_date.strftime("%Y-%m-%d"),
                        end_date=end_date.strftime("%Y-%m-%d")
                    )
                    
                    # Veri kalitesini kontrol et
                    quality_metrics = await self.sentinel_service.check_data_quality(
                        satellite_data["data"], satellite_data["metadata"]
                    )
                    
                    # Kalite skoru hesapla
                    quality_score = self._calculate_quality_score(quality_metrics)
                    
                    # Geometri oluştur
                    bbox = satellite_data["bbox"]
                    geometry_wkt = f"POLYGON(({bbox.min_x} {bbox.min_y}, {bbox.max_x} {bbox.min_y}, {bbox.max_x} {bbox.max_y}, {bbox.min_x} {bbox.max_y}, {bbox.min_x} {bbox.min_y}))"
                    
                    # Veritabanına kaydet
                    record_id = await self.database_service.save_satellite_data(
                        region_name=region_name,
                        acquisition_date=end_date.strftime("%Y-%m-%d"),
                        analysis_results={"statistics": {}, "metadata": satellite_data["metadata"]},
                        geometry_wkt=geometry_wkt
                    )
                    
                    results["updated_regions"].append(region_name)
                    results["total_records"] += 1
                    
                    self.logger.info(f"Veri güncellendi: {region_name} (ID: {record_id})")
                    
                    # Rate limiting
                    await asyncio.sleep(1)
                    
                except Exception as e:
                    error_msg = f"{region_name} güncelleme hatası: {str(e)}"
                    self.logger.error(error_msg)
                    results["failed_regions"].append(region_name)
                    results["errors"].append(error_msg)
            
            results["end_time"] = datetime.now().isoformat()
            results["success_count"] = len(results["updated_regions"])
            results["failure_count"] = len(results["failed_regions"])
            
            self.logger.info(f"Veri güncelleme görevi tamamlandı: {results['success_count']}/{len(regions)} başarılı")
            
            return results
            
        except Exception as e:
            self.logger.error(f"Veri güncelleme görevi hatası: {str(e)}")
            return {
                "task": "data_update",
                "error": str(e),
                "end_time": datetime.now().isoformat()
            }
    
    def _calculate_quality_score(self, quality_metrics: Dict[str, Any]) -> float:
        """Veri kalitesi skoru hesapla"""
        try:
            score = 1.0
            
            # NoData oranı kontrolü
            nodata_ratio = quality_metrics.get("nodata_ratio", 0)
            score -= nodata_ratio * 0.5
            
            # Veri aralığı kontrolü
            min_val = quality_metrics.get("min_value", 0)
            max_val = quality_metrics.get("max_value", 0)
            if max_val > 0:
                range_ratio = (max_val - min_val) / max_val
                score *= min(range_ratio, 1.0)
            
            # Metadata kontrolü
            if not quality_metrics.get("has_metadata", False):
                score *= 0.8
            
            return max(0.0, min(1.0, score))
            
        except Exception as e:
            self.logger.error(f"Kalite skoru hesaplama hatası: {str(e)}")
            return 0.5


class AnalysisTask(BaseTask):
    """Analiz görevi"""
    
    def __init__(self, analysis_service: AnalysisService, database_service: DatabaseService):
        super().__init__("Analysis")
        self.analysis_service = analysis_service
        self.database_service = database_service
    
    async def execute(
        self,
        regions: Optional[List[str]] = None,
        analysis_type: str = "scheduled_analysis",
        include_visualization: bool = False
    ) -> Dict[str, Any]:
        """
        Analiz görevini çalıştır
        
        Args:
            regions: Analiz edilecek bölgeler (None ise tüm bölgeler)
            analysis_type: Analiz tipi
            include_visualization: Görselleştirme dahil et
            
        Returns:
            Dict: Görev sonuçları
        """
        try:
            self.logger.info(f"Analiz görevi başlatıldı: {regions or 'tüm bölgeler'}")
            
            if regions is None:
                regions = list(TURKEY_REGIONS.keys())
            
            results = {
                "task": "analysis",
                "start_time": datetime.now().isoformat(),
                "regions": regions,
                "analyzed_regions": [],
                "failed_regions": [],
                "total_analyses": 0,
                "errors": []
            }
            
            for region_name in regions:
                try:
                    self.logger.info(f"Analiz yapılıyor: {region_name}")
                    
                    # Son 7 gün içinde veri olup olmadığını kontrol et
                    end_date = datetime.now()
                    start_date = end_date - timedelta(days=7)
                    
                    satellite_data_list = await self.database_service.get_satellite_data(
                        region_name=region_name,
                        start_date=start_date.strftime("%Y-%m-%d"),
                        end_date=end_date.strftime("%Y-%m-%d"),
                        limit=1
                    )
                    
                    if not satellite_data_list:
                        self.logger.info(f"{region_name} için analiz edilecek veri bulunamadı")
                        continue
                    
                    # Yeni veri çek ve analiz yap
                    satellite_data = await self.sentinel_service.fetch_satellite_data(
                        region=region_name,
                        start_date=start_date.strftime("%Y-%m-%d"),
                        end_date=end_date.strftime("%Y-%m-%d")
                    )
                    
                    # Analiz yap
                    analysis_results = self.analysis_service.analyze_satellite_data(
                        satellite_data, region_name
                    )
                    
                    if not analysis_results:
                        raise Exception("Analiz sonucu oluşturulamadı")
                    
                    # Veritabanına kaydet
                    record_id = await self.database_service.save_analysis_results(
                        region_name=region_name,
                        analysis_date=end_date.strftime("%Y-%m-%d"),
                        analysis_type=analysis_type,
                        analysis_results=analysis_results
                    )
                    
                    results["analyzed_regions"].append(region_name)
                    results["total_analyses"] += 1
                    
                    self.logger.info(f"Analiz tamamlandı: {region_name} (ID: {record_id})")
                    
                    # Görselleştirme oluştur
                    if include_visualization:
                        try:
                            visualization_path = f"satellite/visualizations/{region_name}_{end_date.strftime('%Y%m%d')}.png"
                            success = self.analysis_service.generate_visualization(
                                analysis_results["analyses"], visualization_path, region_name
                            )
                            if success:
                                self.logger.info(f"Görselleştirme oluşturuldu: {visualization_path}")
                        except Exception as e:
                            self.logger.warning(f"Görselleştirme hatası: {str(e)}")
                    
                    # Rate limiting
                    await asyncio.sleep(2)
                    
                except Exception as e:
                    error_msg = f"{region_name} analiz hatası: {str(e)}"
                    self.logger.error(error_msg)
                    results["failed_regions"].append(region_name)
                    results["errors"].append(error_msg)
            
            results["end_time"] = datetime.now().isoformat()
            results["success_count"] = len(results["analyzed_regions"])
            results["failure_count"] = len(results["failed_regions"])
            
            self.logger.info(f"Analiz görevi tamamlandı: {results['success_count']}/{len(regions)} başarılı")
            
            return results
            
        except Exception as e:
            self.logger.error(f"Analiz görevi hatası: {str(e)}")
            return {
                "task": "analysis",
                "error": str(e),
                "end_time": datetime.now().isoformat()
            }


class CleanupTask(BaseTask):
    """Temizlik görevi"""
    
    def __init__(self, database_service: DatabaseService):
        super().__init__("Cleanup")
        self.database_service = database_service
    
    async def execute(
        self,
        retention_months: Optional[int] = None,
        dry_run: bool = False
    ) -> Dict[str, Any]:
        """
        Temizlik görevini çalıştır
        
        Args:
            retention_months: Saklanacak ay sayısı
            dry_run: Sadece simülasyon yap
            
        Returns:
            Dict: Görev sonuçları
        """
        try:
            self.logger.info(f"Temizlik görevi başlatıldı: {retention_months or config.data_retention_months} ay saklama")
            
            if retention_months is None:
                retention_months = config.data_retention_months
            
            results = {
                "task": "cleanup",
                "start_time": datetime.now().isoformat(),
                "retention_months": retention_months,
                "dry_run": dry_run,
                "deleted_satellite_records": 0,
                "deleted_analysis_records": 0,
                "total_deleted": 0
            }
            
            if dry_run:
                self.logger.info("Dry run modu: Gerçek silme işlemi yapılmayacak")
                
                # Silinecek kayıtları say
                cutoff_date = datetime.now() - timedelta(days=retention_months * 30)
                
                # Satellite verilerini say
                satellite_data = await self.database_service.get_satellite_data(
                    start_date="2020-01-01",
                    end_date=cutoff_date.strftime("%Y-%m-%d"),
                    limit=10000
                )
                
                # Analiz sonuçlarını say
                analysis_data = await self.database_service.get_analysis_results(
                    start_date="2020-01-01",
                    end_date=cutoff_date.strftime("%Y-%m-%d"),
                    limit=10000
                )
                
                results["would_delete_satellite_records"] = len(satellite_data)
                results["would_delete_analysis_records"] = len(analysis_data)
                results["would_delete_total"] = len(satellite_data) + len(analysis_data)
                
            else:
                # Gerçek temizlik işlemi
                deleted_count = await self.database_service.cleanup_old_data(
                    retention_months=retention_months
                )
                
                results["deleted_satellite_records"] = deleted_count
                results["total_deleted"] = deleted_count
            
            results["end_time"] = datetime.now().isoformat()
            
            self.logger.info(f"Temizlik görevi tamamlandı: {results.get('total_deleted', results.get('would_delete_total', 0))} kayıt")
            
            return results
            
        except Exception as e:
            self.logger.error(f"Temizlik görevi hatası: {str(e)}")
            return {
                "task": "cleanup",
                "error": str(e),
                "end_time": datetime.now().isoformat()
            }


class QualityCheckTask(BaseTask):
    """Veri kalitesi kontrol görevi"""
    
    def __init__(self, database_service: DatabaseService):
        super().__init__("QualityCheck")
        self.database_service = database_service
    
    async def execute(
        self,
        days_back: int = 30,
        quality_threshold: float = 0.5
    ) -> Dict[str, Any]:
        """
        Veri kalitesi kontrol görevini çalıştır
        
        Args:
            days_back: Kaç gün geriye gidilecek
            quality_threshold: Kalite eşiği
            
        Returns:
            Dict: Görev sonuçları
        """
        try:
            self.logger.info(f"Kalite kontrol görevi başlatıldı: son {days_back} gün")
            
            results = {
                "task": "quality_check",
                "start_time": datetime.now().isoformat(),
                "days_back": days_back,
                "quality_threshold": quality_threshold,
                "regions_checked": [],
                "low_quality_regions": [],
                "quality_scores": {},
                "recommendations": []
            }
            
            end_date = datetime.now()
            start_date = end_date - timedelta(days=days_back)
            
            for region_name in TURKEY_REGIONS.keys():
                try:
                    # Bölge verilerini al
                    satellite_data_list = await self.database_service.get_satellite_data(
                        region_name=region_name,
                        start_date=start_date.strftime("%Y-%m-%d"),
                        end_date=end_date.strftime("%Y-%m-%d"),
                        limit=10
                    )
                    
                    if not satellite_data_list:
                        continue
                    
                    results["regions_checked"].append(region_name)
                    
                    # Kalite skorlarını hesapla
                    quality_scores = []
                    for data in satellite_data_list:
                        metadata = data.get("metadata", {})
                        cloud_coverage = metadata.get("cloud_coverage", 1.0)
                        
                        # Basit kalite skoru hesaplama
                        quality_score = 1.0 - cloud_coverage
                        quality_scores.append(quality_score)
                    
                    avg_quality = sum(quality_scores) / len(quality_scores) if quality_scores else 0
                    results["quality_scores"][region_name] = avg_quality
                    
                    # Düşük kalite kontrolü
                    if avg_quality < quality_threshold:
                        results["low_quality_regions"].append(region_name)
                        results["recommendations"].append(
                            f"{region_name}: Düşük veri kalitesi ({avg_quality:.3f}). Yeni veri çekimi önerilir."
                        )
                    
                    self.logger.info(f"{region_name} kalite skoru: {avg_quality:.3f}")
                    
                except Exception as e:
                    self.logger.error(f"{region_name} kalite kontrol hatası: {str(e)}")
            
            results["end_time"] = datetime.now().isoformat()
            results["total_regions_checked"] = len(results["regions_checked"])
            results["low_quality_count"] = len(results["low_quality_regions"])
            
            self.logger.info(f"Kalite kontrol tamamlandı: {results['total_regions_checked']} bölge, {results['low_quality_count']} düşük kalite")
            
            return results
            
        except Exception as e:
            self.logger.error(f"Kalite kontrol görevi hatası: {str(e)}")
            return {
                "task": "quality_check",
                "error": str(e),
                "end_time": datetime.now().isoformat()
            }










