"""
Sentinel-2 otomatik veri güncelleme scheduler'ı
"""

import asyncio
import logging
from datetime import datetime, timedelta
from typing import Dict, List, Optional
import schedule
import time
from threading import Thread

from ..config import config, TURKEY_REGIONS
from ..services import SentinelService, AnalysisService, DatabaseService
from .tasks import DataUpdateTask, AnalysisTask, CleanupTask


logger = logging.getLogger(__name__)


class SatelliteScheduler:
    """Sentinel-2 otomatik veri güncelleme scheduler'ı"""
    
    def __init__(self):
        """Scheduler'ı başlat"""
        self.sentinel_service = SentinelService()
        self.analysis_service = AnalysisService()
        self.database_service = DatabaseService()
        
        self.tasks = {
            "data_update": DataUpdateTask(self.sentinel_service, self.database_service),
            "analysis": AnalysisTask(self.analysis_service, self.database_service),
            "cleanup": CleanupTask(self.database_service)
        }
        
        self.is_running = False
        self.scheduler_thread = None
        
        logger.info("SatelliteScheduler initialized")
    
    def start(self):
        """Scheduler'ı başlat"""
        if self.is_running:
            logger.warning("Scheduler zaten çalışıyor")
            return
        
        # Zamanlanmış görevleri ayarla
        self._setup_scheduled_jobs()
        
        # Scheduler thread'ini başlat
        self.is_running = True
        self.scheduler_thread = Thread(target=self._run_scheduler, daemon=True)
        self.scheduler_thread.start()
        
        logger.info("SatelliteScheduler başlatıldı")
    
    def stop(self):
        """Scheduler'ı durdur"""
        if not self.is_running:
            logger.warning("Scheduler zaten durmuş")
            return
        
        self.is_running = False
        schedule.clear()
        
        if self.scheduler_thread and self.scheduler_thread.is_alive():
            self.scheduler_thread.join(timeout=5)
        
        logger.info("SatelliteScheduler durduruldu")
    
    def _setup_scheduled_jobs(self):
        """Zamanlanmış görevleri ayarla"""
        # Haftalık veri güncelleme (Pazartesi 02:00)
        schedule.every().monday.at("02:00").do(self._run_data_update_job)
        
        # Günlük analiz (Her gün 03:00)
        schedule.every().day.at("03:00").do(self._run_analysis_job)
        
        # Aylık temizlik (Her ayın 1'i 04:00)
        schedule.every().month.do(self._run_cleanup_job).tag("monthly_cleanup")
        
        # Her 6 saatte bir veri kalitesi kontrolü
        schedule.every(6).hours.do(self._run_quality_check_job)
        
        logger.info("Zamanlanmış görevler ayarlandı")
    
    def _run_scheduler(self):
        """Scheduler loop'u"""
        while self.is_running:
            try:
                schedule.run_pending()
                time.sleep(60)  # 1 dakika bekle
            except Exception as e:
                logger.error(f"Scheduler hatası: {str(e)}")
                time.sleep(300)  # Hata durumunda 5 dakika bekle
    
    def _run_data_update_job(self):
        """Veri güncelleme görevi"""
        logger.info("Veri güncelleme görevi başlatıldı")
        try:
            # Async görevi çalıştır
            asyncio.run(self._async_data_update())
        except Exception as e:
            logger.error(f"Veri güncelleme hatası: {str(e)}")
    
    def _run_analysis_job(self):
        """Analiz görevi"""
        logger.info("Analiz görevi başlatıldı")
        try:
            # Async görevi çalıştır
            asyncio.run(self._async_analysis())
        except Exception as e:
            logger.error(f"Analiz hatası: {str(e)}")
    
    def _run_cleanup_job(self):
        """Temizlik görevi"""
        logger.info("Temizlik görevi başlatıldı")
        try:
            # Async görevi çalıştır
            asyncio.run(self._async_cleanup())
        except Exception as e:
            logger.error(f"Temizlik hatası: {str(e)}")
    
    def _run_quality_check_job(self):
        """Veri kalitesi kontrol görevi"""
        logger.info("Veri kalitesi kontrol görevi başlatıldı")
        try:
            # Async görevi çalıştır
            asyncio.run(self._async_quality_check())
        except Exception as e:
            logger.error(f"Kalite kontrol hatası: {str(e)}")
    
    async def _async_data_update(self):
        """Async veri güncelleme"""
        try:
            # Tüm bölgeler için veri güncelle
            for region_name in TURKEY_REGIONS.keys():
                logger.info(f"Veri güncelleniyor: {region_name}")
                
                # Son 7 günün verisini çek
                end_date = datetime.now()
                start_date = end_date - timedelta(days=7)
                
                # Veri çek
                satellite_data = await self.sentinel_service.fetch_satellite_data(
                    region=region_name,
                    start_date=start_date.strftime("%Y-%m-%d"),
                    end_date=end_date.strftime("%Y-%m-%d")
                )
                
                # Veri kalitesini kontrol et
                quality_metrics = await self.sentinel_service.check_data_quality(
                    satellite_data["data"], satellite_data["metadata"]
                )
                
                # Geometri oluştur
                bbox = satellite_data["bbox"]
                geometry_wkt = f"POLYGON(({bbox.min_x} {bbox.min_y}, {bbox.max_x} {bbox.min_y}, {bbox.max_x} {bbox.max_y}, {bbox.min_x} {bbox.max_y}, {bbox.min_x} {bbox.min_y}))"
                
                # Veritabanına kaydet
                await self.database_service.save_satellite_data(
                    region_name=region_name,
                    acquisition_date=end_date.strftime("%Y-%m-%d"),
                    analysis_results={"statistics": {}, "metadata": satellite_data["metadata"]},
                    geometry_wkt=geometry_wkt
                )
                
                logger.info(f"Veri güncellendi: {region_name}")
                
                # Rate limiting için bekle
                await asyncio.sleep(1)
            
            logger.info("Tüm bölgeler için veri güncelleme tamamlandı")
            
        except Exception as e:
            logger.error(f"Async veri güncelleme hatası: {str(e)}")
    
    async def _async_analysis(self):
        """Async analiz"""
        try:
            # Son 7 gün içinde veri olan bölgeleri bul
            end_date = datetime.now()
            start_date = end_date - timedelta(days=7)
            
            for region_name in TURKEY_REGIONS.keys():
                # Bölge için son veriyi kontrol et
                satellite_data_list = await self.database_service.get_satellite_data(
                    region_name=region_name,
                    start_date=start_date.strftime("%Y-%m-%d"),
                    end_date=end_date.strftime("%Y-%m-%d"),
                    limit=1
                )
                
                if not satellite_data_list:
                    logger.info(f"{region_name} için analiz edilecek veri bulunamadı")
                    continue
                
                logger.info(f"Analiz yapılıyor: {region_name}")
                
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
                
                if analysis_results:
                    # Veritabanına kaydet
                    await self.database_service.save_analysis_results(
                        region_name=region_name,
                        analysis_date=end_date.strftime("%Y-%m-%d"),
                        analysis_type="scheduled_analysis",
                        analysis_results=analysis_results
                    )
                    
                    logger.info(f"Analiz tamamlandı: {region_name}")
                
                # Rate limiting için bekle
                await asyncio.sleep(2)
            
            logger.info("Tüm bölgeler için analiz tamamlandı")
            
        except Exception as e:
            logger.error(f"Async analiz hatası: {str(e)}")
    
    async def _async_cleanup(self):
        """Async temizlik"""
        try:
            # Eski verileri temizle
            deleted_count = await self.database_service.cleanup_old_data(
                retention_months=config.data_retention_months
            )
            
            logger.info(f"Temizlik tamamlandı: {deleted_count} kayıt silindi")
            
        except Exception as e:
            logger.error(f"Async temizlik hatası: {str(e)}")
    
    async def _async_quality_check(self):
        """Async veri kalitesi kontrolü"""
        try:
            # Son 30 gün içindeki verilerin kalitesini kontrol et
            end_date = datetime.now()
            start_date = end_date - timedelta(days=30)
            
            for region_name in TURKEY_REGIONS.keys():
                # Bölge verilerini al
                satellite_data_list = await self.database_service.get_satellite_data(
                    region_name=region_name,
                    start_date=start_date.strftime("%Y-%m-%d"),
                    end_date=end_date.strftime("%Y-%m-%d"),
                    limit=10
                )
                
                if not satellite_data_list:
                    continue
                
                # Kalite skorlarını hesapla
                quality_scores = []
                for data in satellite_data_list:
                    metadata = data.get("metadata", {})
                    cloud_coverage = metadata.get("cloud_coverage", 1.0)
                    
                    # Basit kalite skoru hesaplama
                    quality_score = 1.0 - cloud_coverage
                    quality_scores.append(quality_score)
                
                avg_quality = sum(quality_scores) / len(quality_scores) if quality_scores else 0
                
                logger.info(f"{region_name} veri kalitesi: {avg_quality:.3f}")
                
                # Düşük kaliteli veriler için uyarı
                if avg_quality < 0.5:
                    logger.warning(f"{region_name} için düşük veri kalitesi tespit edildi: {avg_quality:.3f}")
            
            logger.info("Veri kalitesi kontrolü tamamlandı")
            
        except Exception as e:
            logger.error(f"Async kalite kontrol hatası: {str(e)}")
    
    def run_manual_update(self, region: Optional[str] = None):
        """Manuel güncelleme çalıştır"""
        logger.info(f"Manuel güncelleme başlatıldı: {region or 'tüm bölgeler'}")
        try:
            asyncio.run(self._async_data_update())
            asyncio.run(self._async_analysis())
        except Exception as e:
            logger.error(f"Manuel güncelleme hatası: {str(e)}")
    
    def get_status(self) -> Dict:
        """Scheduler durumunu al"""
        return {
            "is_running": self.is_running,
            "next_job": str(schedule.next_run()) if schedule.jobs else None,
            "scheduled_jobs": len(schedule.jobs),
            "available_tasks": list(self.tasks.keys()),
            "last_update": datetime.now().isoformat()
        }


# Global scheduler instance
scheduler = SatelliteScheduler()


def start_scheduler():
    """Scheduler'ı başlat (global fonksiyon)"""
    scheduler.start()


def stop_scheduler():
    """Scheduler'ı durdur (global fonksiyon)"""
    scheduler.stop()


def get_scheduler_status():
    """Scheduler durumunu al (global fonksiyon)"""
    return scheduler.get_status()










