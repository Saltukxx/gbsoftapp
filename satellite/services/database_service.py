"""
PostGIS veritabanı entegrasyonu için database servisi
"""

import asyncio
import logging
from datetime import datetime
from typing import Dict, List, Optional, Any
import psycopg2
from psycopg2.extras import RealDictCursor
import json
import numpy as np
from sqlalchemy import create_engine, text
from sqlalchemy.pool import NullPool

from ..config import config


logger = logging.getLogger(__name__)


class DatabaseService:
    """PostGIS veritabanı entegrasyonu için database servisi"""
    
    def __init__(self):
        """Database servisini başlat"""
        self.connection_string = (
            f"postgresql://{config.postgres_username}:{config.postgres_password}"
            f"@{config.postgres_host}:{config.postgres_port}/{config.postgres_database}"
        )
        self.engine = create_engine(self.connection_string, poolclass=NullPool)
        logger.info("DatabaseService initialized")
    
    async def create_satellite_tables(self) -> bool:
        """
        Sentinel-2 verileri için gerekli tabloları oluştur
        
        Returns:
            bool: Tablo oluşturma başarı durumu
        """
        try:
            # PostGIS extension'ını etkinleştir (opsiyonel)
            # create_extension_sql = """
            # -- PostGIS extensions are optional for basic functionality
            # -- CREATE EXTENSION IF NOT EXISTS postgis;
            # -- CREATE EXTENSION IF NOT EXISTS postgis_raster;
            # """
            
            # Satellite layers tablosu
            create_satellite_layers_sql = """
            CREATE TABLE IF NOT EXISTS satellite_layers (
                id SERIAL PRIMARY KEY,
                region_name VARCHAR(100) NOT NULL,
                acquisition_date DATE NOT NULL,
                analysis_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                ndvi_value REAL,
                ndwi_value REAL,
                ndbi_value REAL,
                lst_value REAL,
                cloud_coverage REAL,
                data_quality_score REAL,
                geometry TEXT, -- WKT format instead of PostGIS geometry
                raster_data BYTEA, -- Binary data instead of PostGIS raster
                metadata JSONB,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );
            
            CREATE INDEX IF NOT EXISTS idx_satellite_layers_region 
                ON satellite_layers(region_name);
            CREATE INDEX IF NOT EXISTS idx_satellite_layers_date 
                ON satellite_layers(acquisition_date);
            -- CREATE INDEX IF NOT EXISTS idx_satellite_layers_geometry 
            --     ON satellite_layers USING GIST(geometry);
            """
            
            # Analysis results tablosu
            create_analysis_results_sql = """
            CREATE TABLE IF NOT EXISTS analysis_results (
                id SERIAL PRIMARY KEY,
                region_name VARCHAR(100) NOT NULL,
                analysis_date DATE NOT NULL,
                analysis_type VARCHAR(50) NOT NULL,
                ndvi_mean REAL,
                ndvi_std REAL,
                ndvi_min REAL,
                ndvi_max REAL,
                ndwi_mean REAL,
                ndwi_std REAL,
                ndwi_min REAL,
                ndwi_max REAL,
                ndbi_mean REAL,
                ndbi_std REAL,
                ndbi_min REAL,
                ndbi_max REAL,
                lst_mean REAL,
                lst_std REAL,
                lst_min REAL,
                lst_max REAL,
                vegetation_status VARCHAR(50),
                water_status VARCHAR(50),
                urbanization_status VARCHAR(50),
                temperature_status VARCHAR(50),
                regional_assessments JSONB,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );
            
            CREATE INDEX IF NOT EXISTS idx_analysis_results_region 
                ON analysis_results(region_name);
            CREATE INDEX IF NOT EXISTS idx_analysis_results_date 
                ON analysis_results(analysis_date);
            CREATE INDEX IF NOT EXISTS idx_analysis_results_type 
                ON analysis_results(analysis_type);
            """
            
            # Data quality tablosu
            create_data_quality_sql = """
            CREATE TABLE IF NOT EXISTS data_quality_metrics (
                id SERIAL PRIMARY KEY,
                region_name VARCHAR(100) NOT NULL,
                acquisition_date DATE NOT NULL,
                nodata_ratio REAL,
                min_value REAL,
                max_value REAL,
                mean_value REAL,
                std_value REAL,
                quality_score REAL,
                quality_issues JSONB,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );
            
            CREATE INDEX IF NOT EXISTS idx_data_quality_region 
                ON data_quality_metrics(region_name);
            CREATE INDEX IF NOT EXISTS idx_data_quality_date 
                ON data_quality_metrics(acquisition_date);
            """
            
            # SQL komutlarını çalıştır
            with self.engine.connect() as conn:
                # conn.execute(text(create_extension_sql))  # Commented out - empty query
                conn.execute(text(create_satellite_layers_sql))
                conn.execute(text(create_analysis_results_sql))
                conn.execute(text(create_data_quality_sql))
                conn.commit()
            
            logger.info("Satellite tabloları başarıyla oluşturuldu")
            return True
            
        except Exception as e:
            logger.error(f"Tablo oluşturma hatası: {str(e)}")
            return False
    
    async def save_satellite_data(
        self,
        region_name: str,
        acquisition_date: str,
        analysis_results: Dict,
        geometry_wkt: str,
        raster_data: Optional[bytes] = None
    ) -> Optional[int]:
        """
        Sentinel-2 verisini veritabanına kaydet
        
        Args:
            region_name: Bölge adı
            acquisition_date: Görüntü alınma tarihi
            analysis_results: Analiz sonuçları
            geometry_wkt: Geometri WKT formatında
            raster_data: Raster veri (opsiyonel)
            
        Returns:
            Optional[int]: Kaydedilen kayıt ID'si
        """
        try:
            # Analiz sonuçlarından değerleri çıkar
            statistics = analysis_results.get("statistics", {})
            regional_assessments = analysis_results.get("regional_assessments", {})
            
            insert_sql = """
            INSERT INTO satellite_layers (
                region_name, acquisition_date, ndvi_value, ndwi_value, 
                ndbi_value, lst_value, geometry, metadata
            ) VALUES (
                :region_name, :acquisition_date, :ndvi_value, :ndwi_value,
                :ndbi_value, :lst_value, :geometry_wkt, :metadata
            ) RETURNING id;
            """
            
            with self.engine.connect() as conn:
                result = conn.execute(text(insert_sql), {
                    "region_name": region_name,
                    "acquisition_date": acquisition_date,
                    "ndvi_value": statistics.get("ndvi", {}).get("mean"),
                    "ndwi_value": statistics.get("ndwi", {}).get("mean"),
                    "ndbi_value": statistics.get("ndbi", {}).get("mean"),
                    "lst_value": statistics.get("lst", {}).get("mean"),
                    "geometry_wkt": geometry_wkt,
                    "metadata": json.dumps(analysis_results.get("metadata", {}))
                })
                
                record_id = result.fetchone()[0]
                conn.commit()
            
            logger.info(f"Satellite verisi kaydedildi - ID: {record_id}")
            return record_id
            
        except Exception as e:
            logger.error(f"Veri kaydetme hatası: {str(e)}")
            return None
    
    async def save_analysis_results(
        self,
        region_name: str,
        analysis_date: str,
        analysis_type: str,
        analysis_results: Dict
    ) -> Optional[int]:
        """
        Analiz sonuçlarını veritabanına kaydet
        
        Args:
            region_name: Bölge adı
            analysis_date: Analiz tarihi
            analysis_type: Analiz tipi
            analysis_results: Analiz sonuçları
            
        Returns:
            Optional[int]: Kaydedilen kayıt ID'si
        """
        try:
            statistics = analysis_results.get("statistics", {})
            regional_assessments = analysis_results.get("regional_assessments", {})
            
            insert_sql = """
            INSERT INTO analysis_results (
                region_name, analysis_date, analysis_type,
                ndvi_mean, ndvi_std, ndvi_min, ndvi_max,
                ndwi_mean, ndwi_std, ndwi_min, ndwi_max,
                ndbi_mean, ndbi_std, ndbi_min, ndbi_max,
                lst_mean, lst_std, lst_min, lst_max,
                vegetation_status, water_status, urbanization_status, temperature_status,
                regional_assessments
            ) VALUES (
                :region_name, :analysis_date, :analysis_type,
                :ndvi_mean, :ndvi_std, :ndvi_min, :ndvi_max,
                :ndwi_mean, :ndwi_std, :ndwi_min, :ndwi_max,
                :ndbi_mean, :ndbi_std, :ndbi_min, :ndbi_max,
                :lst_mean, :lst_std, :lst_min, :lst_max,
                :vegetation_status, :water_status, :urbanization_status, :temperature_status,
                :regional_assessments
            ) RETURNING id;
            """
            
            # Değerleri hazırla
            ndvi_stats = statistics.get("ndvi", {})
            ndwi_stats = statistics.get("ndwi", {})
            ndbi_stats = statistics.get("ndbi", {})
            lst_stats = statistics.get("lst", {})
            
            # Debug logging
            logger.info(f"NDVI stats: {ndvi_stats}")
            logger.info(f"NDWI stats: {ndwi_stats}")
            logger.info(f"NDBI stats: {ndbi_stats}")
            logger.info(f"LST stats: {lst_stats}")
            
            vegetation_status = regional_assessments.get("vegetation_health", {}).get("status")
            water_status = regional_assessments.get("water_resources", {}).get("status")
            urbanization_status = regional_assessments.get("urbanization", {}).get("status")
            temperature_status = regional_assessments.get("surface_temperature", {}).get("status")
            
            with self.engine.connect() as conn:
                result = conn.execute(text(insert_sql), {
                    "region_name": region_name,
                    "analysis_date": analysis_date,
                    "analysis_type": analysis_type,
                    "ndvi_mean": ndvi_stats.get("mean"),
                    "ndvi_std": ndvi_stats.get("std"),
                    "ndvi_min": ndvi_stats.get("min"),
                    "ndvi_max": ndvi_stats.get("max"),
                    "ndwi_mean": ndwi_stats.get("mean"),
                    "ndwi_std": ndwi_stats.get("std"),
                    "ndwi_min": ndwi_stats.get("min"),
                    "ndwi_max": ndwi_stats.get("max"),
                    "ndbi_mean": ndbi_stats.get("mean"),
                    "ndbi_std": ndbi_stats.get("std"),
                    "ndbi_min": ndbi_stats.get("min"),
                    "ndbi_max": ndbi_stats.get("max"),
                    "lst_mean": lst_stats.get("mean"),
                    "lst_std": lst_stats.get("std"),
                    "lst_min": lst_stats.get("min"),
                    "lst_max": lst_stats.get("max"),
                    "vegetation_status": vegetation_status,
                    "water_status": water_status,
                    "urbanization_status": urbanization_status,
                    "temperature_status": temperature_status,
                    "regional_assessments": json.dumps(regional_assessments)
                })
                
                record_id = result.fetchone()[0]
                conn.commit()
            
            logger.info(f"Analiz sonuçları kaydedildi - ID: {record_id}")
            return record_id
            
        except Exception as e:
            logger.error(f"Analiz sonuçları kaydetme hatası: {str(e)}")
            return None
    
    async def get_satellite_data(
        self,
        region_name: Optional[str] = None,
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
        limit: int = 100
    ) -> List[Dict]:
        """
        Satellite verilerini veritabanından al
        
        Args:
            region_name: Bölge adı (opsiyonel)
            start_date: Başlangıç tarihi (opsiyonel)
            end_date: Bitiş tarihi (opsiyonel)
            limit: Maksimum kayıt sayısı
            
        Returns:
            List[Dict]: Satellite verileri
        """
        try:
            where_conditions = []
            params = {}
            
            if region_name:
                where_conditions.append("region_name = :region_name")
                params["region_name"] = region_name
            
            if start_date:
                where_conditions.append("acquisition_date >= :start_date")
                params["start_date"] = start_date
            
            if end_date:
                where_conditions.append("acquisition_date <= :end_date")
                params["end_date"] = end_date
            
            where_clause = ""
            if where_conditions:
                where_clause = "WHERE " + " AND ".join(where_conditions)
            
            select_sql = f"""
            SELECT 
                id, region_name, acquisition_date, analysis_date,
                ndvi_value, ndwi_value, ndbi_value, lst_value,
                cloud_coverage, data_quality_score,
                geometry as geometry_wkt,
                metadata, created_at, updated_at
            FROM satellite_layers
            {where_clause}
            ORDER BY acquisition_date DESC
            LIMIT :limit;
            """
            
            params["limit"] = limit
            
            with self.engine.connect() as conn:
                result = conn.execute(text(select_sql), params)
                rows = result.fetchall()
                
                data = []
                for row in rows:
                    data.append({
                        "id": row.id,
                        "region_name": row.region_name,
                        "acquisition_date": row.acquisition_date.isoformat() if row.acquisition_date else None,
                        "analysis_date": row.analysis_date.isoformat() if row.analysis_date else None,
                        "ndvi_value": float(row.ndvi_value) if row.ndvi_value else None,
                        "ndwi_value": float(row.ndwi_value) if row.ndwi_value else None,
                        "ndbi_value": float(row.ndbi_value) if row.ndbi_value else None,
                        "lst_value": float(row.lst_value) if row.lst_value else None,
                        "cloud_coverage": float(row.cloud_coverage) if row.cloud_coverage else None,
                        "data_quality_score": float(row.data_quality_score) if row.data_quality_score else None,
                        "geometry_wkt": row.geometry_wkt,
                        "metadata": json.loads(row.metadata) if row.metadata else {},
                        "created_at": row.created_at.isoformat() if row.created_at else None,
                        "updated_at": row.updated_at.isoformat() if row.updated_at else None
                    })
            
            logger.info(f"Satellite verileri alındı: {len(data)} kayıt")
            return data
            
        except Exception as e:
            logger.error(f"Veri alma hatası: {str(e)}")
            return []
    
    async def get_analysis_results(
        self,
        region_name: Optional[str] = None,
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
        limit: int = 100
    ) -> List[Dict]:
        """
        Analiz sonuçlarını veritabanından al
        
        Args:
            region_name: Bölge adı (opsiyonel)
            start_date: Başlangıç tarihi (opsiyonel)
            end_date: Bitiş tarihi (opsiyonel)
            limit: Maksimum kayıt sayısı
            
        Returns:
            List[Dict]: Analiz sonuçları
        """
        try:
            where_conditions = []
            params = {}
            
            if region_name:
                where_conditions.append("region_name = :region_name")
                params["region_name"] = region_name
            
            if start_date:
                where_conditions.append("analysis_date >= :start_date")
                params["start_date"] = start_date
            
            if end_date:
                where_conditions.append("analysis_date <= :end_date")
                params["end_date"] = end_date
            
            where_clause = ""
            if where_conditions:
                where_clause = "WHERE " + " AND ".join(where_conditions)
            
            select_sql = f"""
            SELECT 
                id, region_name, analysis_date, analysis_type,
                ndvi_mean, ndvi_std, ndvi_min, ndvi_max,
                ndwi_mean, ndwi_std, ndwi_min, ndwi_max,
                ndbi_mean, ndbi_std, ndbi_min, ndbi_max,
                lst_mean, lst_std, lst_min, lst_max,
                vegetation_status, water_status, urbanization_status, temperature_status,
                regional_assessments, created_at
            FROM analysis_results
            {where_clause}
            ORDER BY analysis_date DESC
            LIMIT :limit;
            """
            
            params["limit"] = limit
            
            with self.engine.connect() as conn:
                result = conn.execute(text(select_sql), params)
                rows = result.fetchall()
                
                data = []
                for row in rows:
                    data.append({
                        "id": row.id,
                        "region_name": row.region_name,
                        "analysis_date": row.analysis_date.isoformat() if row.analysis_date else None,
                        "analysis_type": row.analysis_type,
                        "ndvi": {
                            "mean": float(row.ndvi_mean) if row.ndvi_mean else None,
                            "std": float(row.ndvi_std) if row.ndvi_std else None,
                            "min": float(row.ndvi_min) if row.ndvi_min else None,
                            "max": float(row.ndvi_max) if row.ndvi_max else None
                        },
                        "ndwi": {
                            "mean": float(row.ndwi_mean) if row.ndwi_mean else None,
                            "std": float(row.ndwi_std) if row.ndwi_std else None,
                            "min": float(row.ndwi_min) if row.ndwi_min else None,
                            "max": float(row.ndwi_max) if row.ndwi_max else None
                        },
                        "ndbi": {
                            "mean": float(row.ndbi_mean) if row.ndbi_mean else None,
                            "std": float(row.ndbi_std) if row.ndbi_std else None,
                            "min": float(row.ndbi_min) if row.ndbi_min else None,
                            "max": float(row.ndbi_max) if row.ndbi_max else None
                        },
                        "lst": {
                            "mean": float(row.lst_mean) if row.lst_mean else None,
                            "std": float(row.lst_std) if row.lst_std else None,
                            "min": float(row.lst_min) if row.lst_min else None,
                            "max": float(row.lst_max) if row.lst_max else None
                        },
                        "status": {
                            "vegetation": row.vegetation_status,
                            "water": row.water_status,
                            "urbanization": row.urbanization_status,
                            "temperature": row.temperature_status
                        },
                        "regional_assessments": row.regional_assessments if row.regional_assessments else {},
                        "created_at": row.created_at.isoformat() if row.created_at else None
                    })
            
            logger.info(f"Analiz sonuçları alındı: {len(data)} kayıt")
            return data
            
        except Exception as e:
            logger.error(f"Analiz sonuçları alma hatası: {str(e)}")
            return []
    
    async def cleanup_old_data(self, retention_months: int = None) -> int:
        """
        Eski verileri temizle
        
        Args:
            retention_months: Saklanacak ay sayısı
            
        Returns:
            int: Silinen kayıt sayısı
        """
        try:
            if retention_months is None:
                retention_months = config.data_retention_months
            
            cutoff_date = datetime.now() - timedelta(days=retention_months * 30)
            
            # Eski satellite verilerini sil
            delete_satellite_sql = """
            DELETE FROM satellite_layers 
            WHERE acquisition_date < :cutoff_date;
            """
            
            # Eski analiz sonuçlarını sil
            delete_analysis_sql = """
            DELETE FROM analysis_results 
            WHERE analysis_date < :cutoff_date;
            """
            
            with self.engine.connect() as conn:
                satellite_result = conn.execute(text(delete_satellite_sql), {"cutoff_date": cutoff_date})
                analysis_result = conn.execute(text(delete_analysis_sql), {"cutoff_date": cutoff_date})
                conn.commit()
                
                deleted_count = satellite_result.rowcount + analysis_result.rowcount
            
            logger.info(f"Eski veriler temizlendi: {deleted_count} kayıt silindi")
            return deleted_count
            
        except Exception as e:
            logger.error(f"Veri temizleme hatası: {str(e)}")
            return 0

