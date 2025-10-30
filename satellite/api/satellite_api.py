"""
Sentinel-2 Satellite Data REST API
FastAPI tabanlı REST endpoint'leri
"""

import asyncio
import logging
from datetime import datetime, timedelta
from typing import Dict, List, Optional, Any
from fastapi import FastAPI, HTTPException, Depends, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
import uvicorn

from .models import (
    SatelliteDataRequest, AnalysisRequest, RegionResponse,
    SatelliteDataResponse, AnalysisResultResponse, DataQualityResponse,
    RegionalStatisticsResponse, HealthStatusResponse, ErrorResponse, SuccessResponse
)
from ..services import SentinelService, AnalysisService, DatabaseService
from ..config import config, TURKEY_REGIONS


logger = logging.getLogger(__name__)

# FastAPI uygulaması oluştur
app = FastAPI(
    title="Sentinel-2 Satellite Data API",
    description="GBSoft Akıllı Yönetim Platformu için Sentinel-2 uydu verisi API'si",
    version="1.0.0",
    docs_url="/api/docs",
    redoc_url="/api/redoc"
)

# CORS middleware ekle
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Production'da güvenlik için kısıtlanmalı
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Servisleri başlat
sentinel_service = SentinelService()
analysis_service = AnalysisService()
database_service = DatabaseService()


@app.on_event("startup")
async def startup_event():
    """Uygulama başlatıldığında çalışacak işlemler"""
    try:
        # Veritabanı tablolarını oluştur
        await database_service.create_satellite_tables()
        logger.info("Sentinel-2 API başlatıldı")
    except Exception as e:
        logger.error(f"API başlatma hatası: {str(e)}")


@app.get("/", response_model=SuccessResponse)
async def root():
    """API ana sayfası"""
    return SuccessResponse(
        message="Sentinel-2 Satellite Data API",
        data={
            "version": "1.0.0",
            "status": "active",
            "features": [
                "Sentinel-2 veri çekme",
                "NDVI, NDWI, NDBI, LST analizleri",
                "PostGIS veritabanı entegrasyonu",
                "Otomatik veri güncelleme",
                "Bölgesel değerlendirmeler"
            ]
        }
    )


@app.get("/api/satellite/regions", response_model=List[RegionResponse])
async def get_regions():
    """Desteklenen bölgeleri listele"""
    try:
        regions = []
        for region_name, region_info in TURKEY_REGIONS.items():
            regions.append(RegionResponse(
                name=region_name,
                bbox=region_info["bbox"],
                center=region_info["center"],
                area_km2=region_info["area_km2"]
            ))
        
        logger.info(f"Bölgeler listelendi: {len(regions)} adet")
        return regions
        
    except Exception as e:
        logger.error(f"Bölge listesi hatası: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/satellite/regions/{region_name}/dates")
async def get_available_dates(
    region_name: str,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None
):
    """Belirtilen bölge için mevcut tarihleri al"""
    try:
        if region_name not in TURKEY_REGIONS:
            raise HTTPException(status_code=404, detail=f"Bölge bulunamadı: {region_name}")
        
        # Varsayılan tarih aralığı
        if not start_date:
            start_date = (datetime.now() - timedelta(days=30)).strftime("%Y-%m-%d")
        if not end_date:
            end_date = datetime.now().strftime("%Y-%m-%d")
        
        # Mevcut tarihleri al
        available_dates = await sentinel_service.get_available_dates(
            region_name, start_date, end_date
        )
        
        return {
            "region": region_name,
            "start_date": start_date,
            "end_date": end_date,
            "available_dates": available_dates,
            "count": len(available_dates)
        }
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Tarih sorgulama hatası: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/satellite/data", response_model=SatelliteDataResponse)
async def fetch_satellite_data(request: SatelliteDataRequest):
    """Sentinel-2 verisi çek"""
    try:
        # Bölge kontrolü
        if request.region not in TURKEY_REGIONS:
            raise HTTPException(status_code=404, detail=f"Bölge bulunamadı: {request.region}")
        
        # Veri çek
        satellite_data = await sentinel_service.fetch_satellite_data(
            region=request.region,
            start_date=request.start_date.strftime("%Y-%m-%d"),
            end_date=request.end_date.strftime("%Y-%m-%d"),
            bands=request.bands,
            max_cloud_coverage=request.max_cloud_coverage
        )
        
        # Veri kalitesini kontrol et
        quality_metrics = await sentinel_service.check_data_quality(
            satellite_data["data"], satellite_data["metadata"]
        )
        
        # Geometri WKT formatında oluştur
        bbox = satellite_data["bbox"]
        geometry_wkt = f"POLYGON(({bbox.min_x} {bbox.min_y}, {bbox.max_x} {bbox.min_y}, {bbox.max_x} {bbox.max_y}, {bbox.min_x} {bbox.max_y}, {bbox.min_x} {bbox.min_y}))"
        
        # Veritabanına kaydet
        record_id = await database_service.save_satellite_data(
            region_name=request.region,
            acquisition_date=request.start_date.strftime("%Y-%m-%d"),
            analysis_results={"statistics": {}, "metadata": satellite_data["metadata"]},
            geometry_wkt=geometry_wkt
        )
        
        return SatelliteDataResponse(
            id=record_id,
            region=request.region,
            acquisition_date=request.start_date.strftime("%Y-%m-%d"),
            analysis_date=datetime.now().strftime("%Y-%m-%d"),
            data_shape=satellite_data["data"].shape if hasattr(satellite_data["data"], 'shape') else None,
            metadata=satellite_data["metadata"],
            created_at=datetime.now().isoformat()
        )
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Veri çekme hatası: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/satellite/analyze", response_model=AnalysisResultResponse)
async def analyze_satellite_data(
    request: AnalysisRequest,
    background_tasks: BackgroundTasks
):
    """Sentinel-2 verisini analiz et"""
    try:
        # Bölge kontrolü
        if request.region not in TURKEY_REGIONS:
            raise HTTPException(status_code=404, detail=f"Bölge bulunamadı: {request.region}")
        
        # Son veriyi al
        satellite_data_list = await database_service.get_satellite_data(
            region_name=request.region,
            limit=1
        )
        
        if not satellite_data_list:
            raise HTTPException(status_code=404, detail=f"{request.region} için veri bulunamadı")
        
        # Analiz için veri çek (gerçek uygulamada veritabanından raster veri alınmalı)
        satellite_data = await sentinel_service.fetch_satellite_data(
            region=request.region,
            start_date=datetime.now().strftime("%Y-%m-%d"),
            end_date=datetime.now().strftime("%Y-%m-%d")
        )
        
        # Analiz yap
        analysis_results = analysis_service.analyze_satellite_data(
            satellite_data, request.region
        )
        
        if not analysis_results:
            raise HTTPException(status_code=500, detail="Analiz başarısız")
        
        # Veritabanına kaydet
        record_id = await database_service.save_analysis_results(
            region_name=request.region,
            analysis_date=datetime.now().strftime("%Y-%m-%d"),
            analysis_type=request.analysis_type,
            analysis_results=analysis_results
        )
        
        # Görselleştirme oluştur (background task)
        if request.include_visualization:
            background_tasks.add_task(
                _create_visualization,
                analysis_results["analyses"],
                f"satellite/visualizations/{request.region}_{datetime.now().strftime('%Y%m%d')}.png",
                request.region
            )
        
        # Yanıt oluştur
        statistics = analysis_results["statistics"]
        regional_assessments = analysis_results["regional_assessments"]
        
        return AnalysisResultResponse(
            id=record_id,
            region=request.region,
            analysis_date=datetime.now().strftime("%Y-%m-%d"),
            analysis_type=request.analysis_type,
            ndvi_mean=statistics.get("ndvi", {}).get("mean"),
            ndvi_std=statistics.get("ndvi", {}).get("std"),
            ndvi_min=statistics.get("ndvi", {}).get("min"),
            ndvi_max=statistics.get("ndvi", {}).get("max"),
            ndwi_mean=statistics.get("ndwi", {}).get("mean"),
            ndwi_std=statistics.get("ndwi", {}).get("std"),
            ndwi_min=statistics.get("ndwi", {}).get("min"),
            ndwi_max=statistics.get("ndwi", {}).get("max"),
            ndbi_mean=statistics.get("ndbi", {}).get("mean"),
            ndbi_std=statistics.get("ndbi", {}).get("std"),
            ndbi_min=statistics.get("ndbi", {}).get("min"),
            ndbi_max=statistics.get("ndbi", {}).get("max"),
            lst_mean=statistics.get("lst", {}).get("mean"),
            lst_std=statistics.get("lst", {}).get("std"),
            lst_min=statistics.get("lst", {}).get("min"),
            lst_max=statistics.get("lst", {}).get("max"),
            vegetation_status=regional_assessments.get("vegetation_health", {}).get("status"),
            water_status=regional_assessments.get("water_resources", {}).get("status"),
            urbanization_status=regional_assessments.get("urbanization", {}).get("status"),
            temperature_status=regional_assessments.get("surface_temperature", {}).get("status"),
            regional_assessments=regional_assessments,
            created_at=datetime.now().isoformat()
        )
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Analiz hatası: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/satellite/data/{region_name}", response_model=List[SatelliteDataResponse])
async def get_satellite_data(
    region_name: str,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    limit: int = 100
):
    """Bölge için satellite verilerini al"""
    try:
        if region_name not in TURKEY_REGIONS:
            raise HTTPException(status_code=404, detail=f"Bölge bulunamadı: {region_name}")
        
        data = await database_service.get_satellite_data(
            region_name=region_name,
            start_date=start_date,
            end_date=end_date,
            limit=limit
        )
        
        # Response formatına dönüştür
        responses = []
        for item in data:
            responses.append(SatelliteDataResponse(
                id=item["id"],
                region=item["region_name"],
                acquisition_date=item["acquisition_date"],
                analysis_date=item["analysis_date"],
                metadata=item["metadata"],
                created_at=item["created_at"]
            ))
        
        return responses
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Veri alma hatası: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/satellite/analysis/{region_name}", response_model=List[AnalysisResultResponse])
async def get_analysis_results(
    region_name: str,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    limit: int = 100
):
    """Bölge için analiz sonuçlarını al"""
    try:
        if region_name not in TURKEY_REGIONS:
            raise HTTPException(status_code=404, detail=f"Bölge bulunamadı: {region_name}")
        
        data = await database_service.get_analysis_results(
            region_name=region_name,
            start_date=start_date,
            end_date=end_date,
            limit=limit
        )
        
        # Response formatına dönüştür
        responses = []
        for item in data:
            responses.append(AnalysisResultResponse(
                id=item["id"],
                region=item["region_name"],
                analysis_date=item["analysis_date"],
                analysis_type=item["analysis_type"],
                ndvi_mean=item["ndvi"]["mean"],
                ndvi_std=item["ndvi"]["std"],
                ndvi_min=item["ndvi"]["min"],
                ndvi_max=item["ndvi"]["max"],
                ndwi_mean=item["ndwi"]["mean"],
                ndwi_std=item["ndwi"]["std"],
                ndwi_min=item["ndwi"]["min"],
                ndwi_max=item["ndwi"]["max"],
                ndbi_mean=item["ndbi"]["mean"],
                ndbi_std=item["ndbi"]["std"],
                ndbi_min=item["ndbi"]["min"],
                ndbi_max=item["ndbi"]["max"],
                lst_mean=item["lst"]["mean"],
                lst_std=item["lst"]["std"],
                lst_min=item["lst"]["min"],
                lst_max=item["lst"]["max"],
                vegetation_status=item["status"]["vegetation"],
                water_status=item["status"]["water"],
                urbanization_status=item["status"]["urbanization"],
                temperature_status=item["status"]["temperature"],
                regional_assessments=item["regional_assessments"],
                created_at=item["created_at"]
            ))
        
        return responses
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Analiz sonuçları alma hatası: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/satellite/statistics/{region_name}", response_model=RegionalStatisticsResponse)
async def get_regional_statistics(region_name: str):
    """Bölgesel istatistikleri al"""
    try:
        if region_name not in TURKEY_REGIONS:
            raise HTTPException(status_code=404, detail=f"Bölge bulunamadı: {region_name}")
        
        # Analiz sonuçlarını al
        data = await database_service.get_analysis_results(
            region_name=region_name,
            limit=1000
        )
        
        if not data:
            raise HTTPException(status_code=404, detail=f"{region_name} için analiz verisi bulunamadı")
        
        # İstatistikleri hesapla
        total_analyses = len(data)
        latest_analysis = max(data, key=lambda x: x["analysis_date"])["analysis_date"]
        earliest_analysis = min(data, key=lambda x: x["analysis_date"])["analysis_date"]
        
        # Ortalama değerler
        avg_ndvi = sum(item["ndvi"]["mean"] for item in data if item["ndvi"]["mean"]) / total_analyses
        avg_ndwi = sum(item["ndwi"]["mean"] for item in data if item["ndwi"]["mean"]) / total_analyses
        avg_ndbi = sum(item["ndbi"]["mean"] for item in data if item["ndbi"]["mean"]) / total_analyses
        avg_lst = sum(item["lst"]["mean"] for item in data if item["lst"]["mean"]) / total_analyses
        
        # Bitki örtüsü durumu sayıları
        vegetation_counts = {
            "Çok İyi": 0, "İyi": 0, "Orta": 0, "Zayıf": 0
        }
        for item in data:
            status = item["status"]["vegetation"]
            if status in vegetation_counts:
                vegetation_counts[status] += 1
        
        return RegionalStatisticsResponse(
            region=region_name,
            total_analyses=total_analyses,
            latest_analysis=latest_analysis,
            earliest_analysis=earliest_analysis,
            avg_ndvi=avg_ndvi,
            avg_ndwi=avg_ndwi,
            avg_ndbi=avg_ndbi,
            avg_lst=avg_lst,
            excellent_vegetation_count=vegetation_counts["Çok İyi"],
            good_vegetation_count=vegetation_counts["İyi"],
            moderate_vegetation_count=vegetation_counts["Orta"],
            poor_vegetation_count=vegetation_counts["Zayıf"]
        )
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"İstatistik alma hatası: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/satellite/update")
async def update_satellite_data(
    background_tasks: BackgroundTasks,
    region: Optional[str] = None
):
    """Manuel veri güncelleme"""
    try:
        # Background task olarak güncelleme işlemini başlat
        background_tasks.add_task(_update_satellite_data_task, region)
        
        return SuccessResponse(
            message="Veri güncelleme işlemi başlatıldı",
            data={"region": region, "status": "processing"}
        )
        
    except Exception as e:
        logger.error(f"Güncelleme başlatma hatası: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


async def _update_satellite_data_task(region: Optional[str] = None):
    """Background task: Satellite veri güncelleme"""
    try:
        regions_to_update = [region] if region else list(TURKEY_REGIONS.keys())
        
        for region_name in regions_to_update:
            logger.info(f"Veri güncelleniyor: {region_name}")
            
            # Yeni veri çek
            satellite_data = await sentinel_service.fetch_satellite_data(
                region=region_name,
                start_date=(datetime.now() - timedelta(days=7)).strftime("%Y-%m-%d"),
                end_date=datetime.now().strftime("%Y-%m-%d")
            )
            
            # Analiz yap
            analysis_results = analysis_service.analyze_satellite_data(
                satellite_data, region_name
            )
            
            # Veritabanına kaydet
            await database_service.save_analysis_results(
                region_name=region_name,
                analysis_date=datetime.now().strftime("%Y-%m-%d"),
                analysis_type="auto_update",
                analysis_results=analysis_results
            )
            
            logger.info(f"Veri güncellendi: {region_name}")
        
        # Eski verileri temizle
        await database_service.cleanup_old_data()
        
    except Exception as e:
        logger.error(f"Güncelleme task hatası: {str(e)}")


async def _create_visualization(analyses: Dict, output_path: str, region: str):
    """Background task: Görselleştirme oluştur"""
    try:
        success = analysis_service.generate_visualization(analyses, output_path, region)
        if success:
            logger.info(f"Görselleştirme oluşturuldu: {output_path}")
        else:
            logger.error(f"Görselleştirme oluşturulamadı: {output_path}")
    except Exception as e:
        logger.error(f"Görselleştirme hatası: {str(e)}")


@app.exception_handler(Exception)
async def global_exception_handler(request, exc):
    """Global hata yakalayıcı"""
    logger.error(f"Global hata: {str(exc)}")
    return JSONResponse(
        status_code=500,
        content=ErrorResponse(
            error="İç sunucu hatası",
            detail=str(exc)
        ).dict()
    )


if __name__ == "__main__":
    uvicorn.run(
        "satellite_api:app",
        host="0.0.0.0",
        port=8001,
        reload=True,
        log_level="info"
    )










