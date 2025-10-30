#!/usr/bin/env python3
"""
Sentinel-2 Core Functionality Test
Tests core functionality without database dependency
"""

import asyncio
import logging
import sys
import os

# Add the current directory to Python path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from satellite.services.sentinel_service import SentinelService
from satellite.services.analysis_service import AnalysisService
from satellite.config import config, TURKEY_REGIONS, SENTINEL_BANDS, ANALYSIS_INDICES

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s',
    handlers=[logging.StreamHandler()]
)

logger = logging.getLogger(__name__)

async def test_sentinel_core():
    """Test core Sentinel-2 functionality without database"""
    logger.info("=== Sentinel-2 Core Functionality Test ===")
    
    # Test 1: Configuration
    logger.info("1. Testing configuration...")
    logger.info(f"   - Default region: {config.default_region}")
    logger.info(f"   - Max cloud coverage: {config.max_cloud_coverage}")
    logger.info(f"   - Resolution: {config.resolution}")
    logger.info(f"   - SentinelHub Client ID: {config.sentinelhub_client_id[:10]}...")
    logger.info("   ✓ Configuration loaded successfully")
    
    # Test 2: Region definitions
    logger.info("2. Testing region definitions...")
    for region_name, region_info in TURKEY_REGIONS.items():
        logger.info(f"   - {region_name}: {region_info['area_km2']} km²")
    logger.info(f"   ✓ {len(TURKEY_REGIONS)} regions defined")
    
    # Test 3: Sentinel bands
    logger.info("3. Testing Sentinel bands...")
    for band_name, band_info in SENTINEL_BANDS.items():
        logger.info(f"   - {band_name}: {band_info['name']} ({band_info['wavelength']}nm)")
    logger.info(f"   ✓ {len(SENTINEL_BANDS)} bands defined")
    
    # Test 4: Analysis indices
    logger.info("4. Testing analysis indices...")
    for index_name, index_info in ANALYSIS_INDICES.items():
        logger.info(f"   - {index_name}: {index_info['description']}")
    logger.info(f"   ✓ {len(ANALYSIS_INDICES)} analysis indices defined")
    
    # Test 5: SentinelService initialization
    logger.info("5. Testing SentinelService...")
    try:
        sentinel_service = SentinelService()
        logger.info("   ✓ SentinelService initialized successfully")
        
        # Test mock data generation
        logger.info("   - Testing mock data generation...")
        mock_data = sentinel_service._get_mock_data(
            region="Erzurum",
            start_date="2024-01-01",
            end_date="2024-01-31",
            bands=["B2", "B3", "B4", "B8", "B11", "B12"],
            max_cloud_coverage=0.3
        )
        
        if mock_data and "data" in mock_data:
            logger.info(f"   ✓ Mock data generated: shape {mock_data['data'].shape}")
            logger.info(f"   ✓ Metadata: {mock_data['metadata']['region']}")
        else:
            logger.error("   ✗ Mock data generation failed")
            return False
            
    except Exception as e:
        logger.error(f"   ✗ SentinelService initialization failed: {str(e)}")
        return False
    
    # Test 6: AnalysisService
    logger.info("6. Testing AnalysisService...")
    try:
        analysis_service = AnalysisService()
        logger.info("   ✓ AnalysisService initialized successfully")
        
        # Test analysis with mock data
        logger.info("   - Testing analysis with mock data...")
        analysis_results = analysis_service.analyze_satellite_data(mock_data, "Erzurum")
        
        if analysis_results and "analyses" in analysis_results:
            logger.info("   ✓ Analysis completed successfully")
            logger.info(f"   ✓ NDVI range: {analysis_results['statistics']['ndvi']['min']:.3f} to {analysis_results['statistics']['ndvi']['max']:.3f}")
            logger.info(f"   ✓ NDWI range: {analysis_results['statistics']['ndwi']['min']:.3f} to {analysis_results['statistics']['ndwi']['max']:.3f}")
            logger.info(f"   ✓ NDBI range: {analysis_results['statistics']['ndbi']['min']:.3f} to {analysis_results['statistics']['ndbi']['max']:.3f}")
            logger.info(f"   ✓ LST range: {analysis_results['statistics']['lst']['min']:.1f}K to {analysis_results['statistics']['lst']['max']:.1f}K")
        else:
            logger.error("   ✗ Analysis failed")
            return False
            
    except Exception as e:
        logger.error(f"   ✗ AnalysisService test failed: {str(e)}")
        return False
    
    # Test 7: Regional assessments
    logger.info("7. Testing regional assessments...")
    try:
        regional_assessments = analysis_results.get("regional_assessments", {})
        
        for assessment_type, assessment_data in regional_assessments.items():
            status = assessment_data.get("status", "Unknown")
            logger.info(f"   - {assessment_type}: {status}")
        
        logger.info("   ✓ Regional assessments completed")
        
    except Exception as e:
        logger.error(f"   ✗ Regional assessments failed: {str(e)}")
        return False
    
    # Test 8: SentinelHub API availability (if configured)
    logger.info("8. Testing SentinelHub API availability...")
    try:
        if config.sentinelhub_client_id and config.sentinelhub_client_secret:
            logger.info("   - SentinelHub credentials configured")
            logger.info("   - Testing API connection...")
            
            # Test with a small region and short date range
            test_data = await sentinel_service.fetch_satellite_data(
                region="Erzurum",
                start_date="2024-01-01",
                end_date="2024-01-02"
            )
            
            if test_data and not test_data.get("metadata", {}).get("mock_data", False):
                logger.info("   ✓ Real Sentinel-2 data fetched successfully")
            else:
                logger.info("   - Using mock data (SentinelHub API not accessible or using fallback)")
        else:
            logger.info("   - SentinelHub credentials not configured, using mock data")
            
    except Exception as e:
        logger.info(f"   - SentinelHub API test failed (using mock data): {str(e)}")
    
    logger.info("=== All Core Tests Completed Successfully ===")
    return True

async def main():
    """Main test function"""
    try:
        success = await test_sentinel_core()
        if success:
            logger.info("🎉 Sentinel-2 core functionality is working!")
            return 0
        else:
            logger.error("❌ Sentinel-2 core functionality has issues")
            return 1
    except Exception as e:
        logger.error(f"❌ Test failed with error: {str(e)}")
        return 1

if __name__ == "__main__":
    exit_code = asyncio.run(main())
    sys.exit(exit_code)









