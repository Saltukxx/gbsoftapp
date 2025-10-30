-- Sentinel-2 Satellite Data Integration Schema
-- PostgreSQL + PostGIS Extension

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "postgis";
CREATE EXTENSION IF NOT EXISTS "postgis_raster";

-- Satellite layers table for storing Sentinel-2 data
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
    geometry GEOMETRY(POLYGON, 4326),
    raster_data RASTER,
    metadata JSONB,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Analysis results table for storing processed analysis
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

-- Data quality metrics table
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

-- Indexes for satellite_layers table
CREATE INDEX IF NOT EXISTS idx_satellite_layers_region 
    ON satellite_layers(region_name);
CREATE INDEX IF NOT EXISTS idx_satellite_layers_date 
    ON satellite_layers(acquisition_date);
CREATE INDEX IF NOT EXISTS idx_satellite_layers_geometry 
    ON satellite_layers USING GIST(geometry);
CREATE INDEX IF NOT EXISTS idx_satellite_layers_analysis_date 
    ON satellite_layers(analysis_date);

-- Indexes for analysis_results table
CREATE INDEX IF NOT EXISTS idx_analysis_results_region 
    ON analysis_results(region_name);
CREATE INDEX IF NOT EXISTS idx_analysis_results_date 
    ON analysis_results(analysis_date);
CREATE INDEX IF NOT EXISTS idx_analysis_results_type 
    ON analysis_results(analysis_type);
CREATE INDEX IF NOT EXISTS idx_analysis_results_vegetation 
    ON analysis_results(vegetation_status);
CREATE INDEX IF NOT EXISTS idx_analysis_results_temperature 
    ON analysis_results(temperature_status);

-- Indexes for data_quality_metrics table
CREATE INDEX IF NOT EXISTS idx_data_quality_region 
    ON data_quality_metrics(region_name);
CREATE INDEX IF NOT EXISTS idx_data_quality_date 
    ON data_quality_metrics(acquisition_date);
CREATE INDEX IF NOT EXISTS idx_data_quality_score 
    ON data_quality_metrics(quality_score);

-- Views for common queries

-- Latest analysis results per region
CREATE OR REPLACE VIEW latest_analysis_results AS
SELECT DISTINCT ON (region_name) 
    region_name,
    analysis_date,
    analysis_type,
    ndvi_mean,
    ndwi_mean,
    ndbi_mean,
    lst_mean,
    vegetation_status,
    water_status,
    urbanization_status,
    temperature_status,
    regional_assessments,
    created_at
FROM analysis_results
ORDER BY region_name, analysis_date DESC;

-- Regional statistics view
CREATE OR REPLACE VIEW regional_statistics AS
SELECT 
    region_name,
    COUNT(*) as total_analyses,
    MAX(analysis_date) as latest_analysis,
    MIN(analysis_date) as earliest_analysis,
    AVG(ndvi_mean) as avg_ndvi,
    AVG(ndwi_mean) as avg_ndwi,
    AVG(ndbi_mean) as avg_ndbi,
    AVG(lst_mean) as avg_lst,
    COUNT(CASE WHEN vegetation_status = 'Çok İyi' THEN 1 END) as excellent_vegetation_count,
    COUNT(CASE WHEN vegetation_status = 'İyi' THEN 1 END) as good_vegetation_count,
    COUNT(CASE WHEN vegetation_status = 'Orta' THEN 1 END) as moderate_vegetation_count,
    COUNT(CASE WHEN vegetation_status = 'Zayıf' THEN 1 END) as poor_vegetation_count
FROM analysis_results
GROUP BY region_name;

-- Data quality summary view
CREATE OR REPLACE VIEW data_quality_summary AS
SELECT 
    region_name,
    COUNT(*) as total_records,
    AVG(quality_score) as avg_quality_score,
    MIN(quality_score) as min_quality_score,
    MAX(quality_score) as max_quality_score,
    AVG(nodata_ratio) as avg_nodata_ratio,
    COUNT(CASE WHEN quality_score < 0.5 THEN 1 END) as low_quality_count
FROM data_quality_metrics
GROUP BY region_name;

-- Functions for data processing

-- Function to calculate NDVI statistics
CREATE OR REPLACE FUNCTION calculate_ndvi_stats(
    p_region_name VARCHAR,
    p_start_date DATE,
    p_end_date DATE
) RETURNS TABLE (
    avg_ndvi REAL,
    min_ndvi REAL,
    max_ndvi REAL,
    std_ndvi REAL
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        AVG(ndvi_mean) as avg_ndvi,
        MIN(ndvi_mean) as min_ndvi,
        MAX(ndvi_mean) as max_ndvi,
        STDDEV(ndvi_mean) as std_ndvi
    FROM analysis_results
    WHERE region_name = p_region_name
    AND analysis_date BETWEEN p_start_date AND p_end_date;
END;
$$ LANGUAGE plpgsql;

-- Function to get regional health status
CREATE OR REPLACE FUNCTION get_regional_health_status(
    p_region_name VARCHAR
) RETURNS TABLE (
    overall_health VARCHAR,
    vegetation_health VARCHAR,
    water_health VARCHAR,
    urbanization_level VARCHAR,
    temperature_status VARCHAR
) AS $$
DECLARE
    latest_record analysis_results%ROWTYPE;
BEGIN
    SELECT * INTO latest_record
    FROM analysis_results
    WHERE region_name = p_region_name
    ORDER BY analysis_date DESC
    LIMIT 1;
    
    IF NOT FOUND THEN
        RETURN;
    END IF;
    
    -- Determine overall health based on vegetation and water
    overall_health := CASE 
        WHEN latest_record.vegetation_status IN ('Çok İyi', 'İyi') 
         AND latest_record.water_status IN ('Su Kaynakları Mevcut', 'Sınırlı Su')
        THEN 'İyi'
        WHEN latest_record.vegetation_status = 'Orta' 
         AND latest_record.water_status IN ('Su Kaynakları Mevcut', 'Sınırlı Su')
        THEN 'Orta'
        ELSE 'Zayıf'
    END;
    
    RETURN QUERY SELECT 
        overall_health,
        latest_record.vegetation_status,
        latest_record.water_status,
        latest_record.urbanization_status,
        latest_record.temperature_status;
END;
$$ LANGUAGE plpgsql;

-- Trigger to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_satellite_layers_updated_at
    BEFORE UPDATE ON satellite_layers
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Sample data for testing (optional)
INSERT INTO satellite_layers (
    region_name, 
    acquisition_date, 
    ndvi_value, 
    ndwi_value, 
    ndbi_value, 
    lst_value,
    geometry,
    metadata
) VALUES (
    'Erzurum',
    CURRENT_DATE,
    0.65,
    0.12,
    -0.15,
    295.5,
    ST_GeomFromText('POLYGON((40.5 39.5, 42.0 39.5, 42.0 41.5, 40.5 41.5, 40.5 39.5))', 4326),
    '{"resolution": 10, "cloud_coverage": 0.1, "data_source": "Sentinel-2A"}'
) ON CONFLICT DO NOTHING;

INSERT INTO analysis_results (
    region_name,
    analysis_date,
    analysis_type,
    ndvi_mean,
    ndvi_std,
    ndvi_min,
    ndvi_max,
    ndwi_mean,
    ndwi_std,
    ndwi_min,
    ndwi_max,
    ndbi_mean,
    ndbi_std,
    ndbi_min,
    ndbi_max,
    lst_mean,
    lst_std,
    lst_min,
    lst_max,
    vegetation_status,
    water_status,
    urbanization_status,
    temperature_status,
    regional_assessments
) VALUES (
    'Erzurum',
    CURRENT_DATE,
    'full_analysis',
    0.65,
    0.15,
    0.1,
    0.9,
    0.12,
    0.08,
    -0.2,
    0.4,
    -0.15,
    0.12,
    -0.5,
    0.3,
    295.5,
    5.2,
    280.0,
    310.0,
    'İyi',
    'Su Kaynakları Mevcut',
    'Düşük Yapılaşma',
    'Soğuk',
    '{"vegetation_health": {"status": "İyi", "ndvi_mean": 0.65}, "water_resources": {"status": "Su Kaynakları Mevcut", "ndwi_mean": 0.12}}'
) ON CONFLICT DO NOTHING;

-- Grant permissions (adjust as needed for your setup)
-- GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO your_app_user;
-- GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO your_app_user;
-- GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO your_app_user;










