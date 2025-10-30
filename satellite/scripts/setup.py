#!/usr/bin/env python3
"""
Sentinel-2 Satellite Data Integration Setup Script
Kurulum ve konfigürasyon scripti
"""

import os
import sys
import asyncio
import subprocess
import logging
from pathlib import Path

# Logging konfigürasyonu
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)


def install_dependencies():
    """Python bağımlılıklarını yükle"""
    logger.info("Python bağımlılıkları yükleniyor...")
    
    try:
        # requirements.txt'den bağımlılıkları yükle
        subprocess.check_call([
            sys.executable, "-m", "pip", "install", "-r", "requirements.txt"
        ])
        logger.info("Python bağımlılıkları başarıyla yüklendi")
        return True
    except subprocess.CalledProcessError as e:
        logger.error(f"Bağımlılık yükleme hatası: {e}")
        return False


def setup_environment():
    """Environment dosyasını oluştur"""
    logger.info("Environment dosyası oluşturuluyor...")
    
    env_example_path = Path(".env.example")
    env_path = Path(".env")
    
    if env_example_path.exists() and not env_path.exists():
        # .env.example'dan .env oluştur
        with open(env_example_path, 'r') as f:
            content = f.read()
        
        with open(env_path, 'w') as f:
            f.write(content)
        
        logger.info(".env dosyası oluşturuldu. Lütfen gerekli değerleri düzenleyin.")
        return True
    else:
        logger.warning(".env dosyası zaten mevcut veya .env.example bulunamadı")
        return False


async def setup_database():
    """Veritabanı tablolarını oluştur"""
    logger.info("Veritabanı tabloları oluşturuluyor...")
    
    try:
        from satellite.services import DatabaseService
        
        db_service = DatabaseService()
        success = await db_service.create_satellite_tables()
        
        if success:
            logger.info("Veritabanı tabloları başarıyla oluşturuldu")
            return True
        else:
            logger.error("Veritabanı tabloları oluşturulamadı")
            return False
            
    except Exception as e:
        logger.error(f"Veritabanı kurulum hatası: {e}")
        return False


def create_directories():
    """Gerekli dizinleri oluştur"""
    logger.info("Gerekli dizinler oluşturuluyor...")
    
    directories = [
        "satellite/data",
        "satellite/visualizations", 
        "satellite/logs",
        "satellite/cache"
    ]
    
    for directory in directories:
        Path(directory).mkdir(parents=True, exist_ok=True)
        logger.info(f"Dizin oluşturuldu: {directory}")
    
    return True


def run_tests():
    """Testleri çalıştır"""
    logger.info("Testler çalıştırılıyor...")
    
    try:
        # Ana test fonksiyonunu çalıştır
        from satellite.main import test_satellite_services
        success = asyncio.run(test_satellite_services())
        
        if success:
            logger.info("Tüm testler başarılı")
            return True
        else:
            logger.error("Testler başarısız")
            return False
            
    except Exception as e:
        logger.error(f"Test çalıştırma hatası: {e}")
        return False


def show_next_steps():
    """Sonraki adımları göster"""
    logger.info("Kurulum tamamlandı! Sonraki adımlar:")
    
    print("\n" + "="*60)
    print("🛰️ SENTINEL-2 KURULUM TAMAMLANDI")
    print("="*60)
    
    print("\n📋 SONRAKI ADIMLAR:")
    print("1. .env dosyasını düzenleyin ve SentinelHub API anahtarlarını ekleyin")
    print("2. PostgreSQL veritabanının PostGIS extension'ını etkinleştirin")
    print("3. Veritabanı bağlantı bilgilerini kontrol edin")
    
    print("\n🚀 ÇALIŞTIRMA KOMUTLARI:")
    print("# API sunucusunu başlat:")
    print("python -m satellite.main api --host 0.0.0.0 --port 8001")
    
    print("\n# Scheduler'ı başlat:")
    print("python -m satellite.main scheduler")
    
    print("\n# Test çalıştır:")
    print("python -m satellite.main test")
    
    print("\n# Manuel güncelleme:")
    print("python -m satellite.main update --region Erzurum")
    
    print("\n📊 FRONTEND ENTEGRASYONU:")
    print("1. web/src/pages/SatelliteDashboard.jsx sayfasını kullanın")
    print("2. web/src/components/SatelliteMap.jsx bileşenini entegre edin")
    print("3. React Router ile /satellite rotasını ekleyin")
    
    print("\n🔧 KONFIGÜRASYON:")
    print("- SentinelHub API anahtarları: .env dosyasında")
    print("- Veritabanı ayarları: satellite/config.py")
    print("- Otomatik güncelleme: satellite/automation/scheduler.py")
    
    print("\n📚 DOKÜMANTASYON:")
    print("- API dokümantasyonu: http://localhost:8001/api/docs")
    print("- README: satellite/README.md")
    print("- Kurulum rehberi: GBSoft_Sentinel2_Entegrasyon_Rehberi.md")
    
    print("\n" + "="*60)


async def main():
    """Ana kurulum fonksiyonu"""
    logger.info("Sentinel-2 Satellite Data Integration kurulumu başlatılıyor...")
    
    steps = [
        ("Bağımlılıkları yükle", install_dependencies),
        ("Environment dosyası oluştur", setup_environment),
        ("Dizinleri oluştur", create_directories),
        ("Veritabanı tablolarını oluştur", setup_database),
        ("Testleri çalıştır", run_tests)
    ]
    
    success_count = 0
    
    for step_name, step_function in steps:
        logger.info(f"Adım: {step_name}")
        try:
            if asyncio.iscoroutinefunction(step_function):
                success = await step_function()
            else:
                success = step_function()
            
            if success:
                success_count += 1
                logger.info(f"✅ {step_name} başarılı")
            else:
                logger.error(f"❌ {step_name} başarısız")
        except Exception as e:
            logger.error(f"❌ {step_name} hatası: {e}")
    
    logger.info(f"Kurulum tamamlandı: {success_count}/{len(steps)} adım başarılı")
    
    if success_count == len(steps):
        show_next_steps()
        return True
    else:
        logger.error("Kurulum tamamlanamadı. Lütfen hataları kontrol edin.")
        return False


if __name__ == "__main__":
    success = asyncio.run(main())
    sys.exit(0 if success else 1)










