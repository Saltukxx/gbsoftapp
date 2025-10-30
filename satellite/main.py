"""
Sentinel-2 Satellite Data Integration Main Module
Ana çalıştırma dosyası
"""

import asyncio
import logging
import argparse
import os
from datetime import datetime
import uvicorn

from .api.satellite_api import app
from .automation.scheduler import start_scheduler, stop_scheduler, get_scheduler_status
from .services import SentinelService, AnalysisService, DatabaseService
from .config import config


# Logging konfigürasyonu
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s',
    handlers=[
        logging.FileHandler('satellite.log', encoding='utf-8'),
        logging.StreamHandler()
    ]
)

logger = logging.getLogger(__name__)


async def test_satellite_services():
    """Sentinel servislerini test et"""
    logger.info("Sentinel servisleri test ediliyor...")
    
    try:
        # Servisleri başlat
        sentinel_service = SentinelService()
        analysis_service = AnalysisService()
        database_service = DatabaseService()
        
        # Veritabanı tablolarını oluştur
        success = await database_service.create_satellite_tables()
        if success:
            logger.info("Database tables created successfully")
        else:
            logger.error("Failed to create database tables")
            return False
        
        # Test verisi çek
        logger.info("Fetching test data...")
        satellite_data = await sentinel_service.fetch_satellite_data(
            region="Erzurum",
            start_date="2024-01-01",
            end_date="2024-01-31"
        )
        
        if satellite_data:
            logger.info("Test data fetched successfully")
            
            # Analiz test et
            logger.info("Testing analysis...")
            analysis_results = analysis_service.analyze_satellite_data(
                satellite_data, "Erzurum"
            )
            
            if analysis_results:
                logger.info("Analysis completed successfully")
                
                # Veritabanına kaydet
                logger.info("Saving to database...")
                record_id = await database_service.save_analysis_results(
                    region_name="Erzurum",
                    analysis_date=datetime.now().strftime("%Y-%m-%d"),
                    analysis_type="test_analysis",
                    analysis_results=analysis_results
                )
                
                if record_id:
                    logger.info(f"Test data saved to database (ID: {record_id})")
                    return True
                else:
                    logger.error("Failed to save to database")
                    return False
            else:
                logger.error("Analysis failed")
                return False
        else:
            logger.error("Failed to fetch test data")
            return False
            
    except Exception as e:
        logger.error(f"Test error: {str(e)}")
        return False


def run_api_server(host: str = "0.0.0.0", port: int = None, reload: bool = False):
    """API sunucusunu çalıştır"""
    # Use environment variable if port not specified
    if port is None:
        port = int(os.environ.get('SATELLITE_PORT', 8001))
    
    logger.info(f"API sunucusu başlatılıyor: {host}:{port}")
    
    try:
        uvicorn.run(
            app,
            host=host,
            port=port,
            reload=reload,
            log_level="info"
        )
    except Exception as e:
        logger.error(f"API sunucusu hatası: {str(e)}")


def run_scheduler():
    """Scheduler'ı çalıştır"""
    logger.info("Scheduler başlatılıyor...")
    
    try:
        start_scheduler()
        
        # Scheduler durumunu göster
        status = get_scheduler_status()
        logger.info(f"Scheduler durumu: {status}")
        
        # Scheduler'ın çalışmasını bekle
        import time
        while True:
            time.sleep(60)
            
    except KeyboardInterrupt:
        logger.info("Scheduler durduruluyor...")
        stop_scheduler()
    except Exception as e:
        logger.error(f"Scheduler hatası: {str(e)}")


async def run_manual_update(region: str = None):
    """Manuel veri güncelleme"""
    logger.info(f"Manuel güncelleme başlatılıyor: {region or 'tüm bölgeler'}")
    
    try:
        from .automation.tasks import DataUpdateTask, AnalysisTask
        from .services import SentinelService, AnalysisService, DatabaseService
        
        # Servisleri başlat
        sentinel_service = SentinelService()
        analysis_service = AnalysisService()
        database_service = DatabaseService()
        
        # Görevleri oluştur
        data_update_task = DataUpdateTask(sentinel_service, database_service)
        analysis_task = AnalysisTask(analysis_service, database_service)
        
        # Veri güncelleme
        logger.info("Veri güncelleme başlatılıyor...")
        data_results = await data_update_task.execute(
            regions=[region] if region else None,
            days_back=7,
            force_update=True
        )
        
        logger.info(f"Veri güncelleme sonucu: {data_results}")
        
        # Analiz
        logger.info("Analiz başlatılıyor...")
        analysis_results = await analysis_task.execute(
            regions=[region] if region else None,
            analysis_type="manual_update",
            include_visualization=True
        )
        
        logger.info(f"Analiz sonucu: {analysis_results}")
        
        logger.info("Manuel güncelleme tamamlandı")
        
    except Exception as e:
        logger.error(f"Manuel güncelleme hatası: {str(e)}")


def main():
    """Ana fonksiyon"""
    parser = argparse.ArgumentParser(description="Sentinel-2 Satellite Data Integration")
    parser.add_argument(
        "command",
        choices=["api", "scheduler", "test", "update"],
        help="Çalıştırılacak komut"
    )
    parser.add_argument(
        "--host",
        default="0.0.0.0",
        help="API sunucu host adresi"
    )
    parser.add_argument(
        "--port",
        type=int,
        default=int(os.environ.get('SATELLITE_PORT', 8001)),
        help="API sunucu port numarası"
    )
    parser.add_argument(
        "--reload",
        action="store_true",
        help="API sunucu reload modu"
    )
    parser.add_argument(
        "--region",
        help="Güncellenecek bölge (sadece update komutu için)"
    )
    
    args = parser.parse_args()
    
    if args.command == "api":
        run_api_server(host=args.host, port=args.port, reload=args.reload)
    
    elif args.command == "scheduler":
        run_scheduler()
    
    elif args.command == "test":
        success = asyncio.run(test_satellite_services())
        if success:
            logger.info("All tests successful")
            exit(0)
        else:
            logger.error("Tests failed")
            exit(1)
    
    elif args.command == "update":
        asyncio.run(run_manual_update(region=args.region))


if __name__ == "__main__":
    main()

