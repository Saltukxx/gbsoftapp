import asyncio
import requests
from satellite.services.database_service import DatabaseService

async def comprehensive_test():
    print("=== Comprehensive Sentinel-2 Integration Test ===")
    
    # 1. Test database service directly
    print("\n1. Testing database service...")
    db = DatabaseService()
    data = await db.get_analysis_results(region_name='Oltu-Erzurum', limit=3)
    print(f"Database service: {len(data)} records")
    if data:
        latest = data[0]
        print(f"Latest: ID={latest['id']}, NDVI={latest['ndvi']['mean']}, NDWI={latest['ndwi']['mean']}, NDBI={latest['ndbi']['mean']}, LST={latest['lst']['mean']}")
    
    # 2. Test API endpoints
    print("\n2. Testing API endpoints...")
    try:
        # Test regions
        regions_response = requests.get("http://localhost:8001/api/satellite/regions")
        print(f"Regions API: {regions_response.status_code} - {len(regions_response.json())} regions")
        
        # Test analysis
        analysis_response = requests.get("http://localhost:8001/api/satellite/analysis/Oltu-Erzurum?limit=3")
        print(f"Analysis API: {analysis_response.status_code} - {len(analysis_response.json())} records")
        
        if analysis_response.status_code == 200:
            analysis_data = analysis_response.json()
            if analysis_data:
                print(f"API Sample: ID={analysis_data[0]['id']}, NDVI={analysis_data[0]['ndvi_mean']}, NDWI={analysis_data[0]['ndwi_mean']}")
            else:
                print("API returned empty data")
        else:
            print(f"API error: {analysis_response.text}")
            
    except Exception as e:
        print(f"API test error: {e}")
    
    # 3. Test frontend data format
    print("\n3. Testing frontend data format...")
    if data:
        frontend_data = {
            "id": latest["id"],
            "region_name": latest["region_name"],
            "analysis_date": latest["analysis_date"],
            "ndvi_mean": latest["ndvi"]["mean"],
            "ndwi_mean": latest["ndwi"]["mean"],
            "ndbi_mean": latest["ndbi"]["mean"],
            "lst_mean": latest["lst"]["mean"],
            "vegetation_status": latest["status"]["vegetation"],
            "water_status": latest["status"]["water"],
            "urbanization_status": latest["status"]["urbanization"],
            "temperature_status": latest["status"]["temperature"]
        }
        print(f"Frontend data: {frontend_data}")
    
    print("\n=== Test Complete ===")

if __name__ == "__main__":
    asyncio.run(comprehensive_test())







