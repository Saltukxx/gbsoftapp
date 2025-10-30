import asyncio
from satellite.services.sentinel_service import SentinelService
from satellite.services.analysis_service import AnalysisService
from satellite.services.database_service import DatabaseService
from datetime import datetime

async def create_oltu_analysis():
    print('Creating new Oltu-Erzurum analysis with fixed calculations...')
    
    # Initialize services
    sentinel_service = SentinelService()
    analysis_service = AnalysisService()
    database_service = DatabaseService()
    
    # Fetch satellite data for Oltu-Erzurum
    print('Fetching satellite data...')
    satellite_data = await sentinel_service.fetch_satellite_data(
        region='Oltu-Erzurum',
        start_date='2024-01-01',
        end_date='2024-01-31'
    )
    
    if satellite_data:
        print('Data fetched successfully, analyzing...')
        analysis_results = analysis_service.analyze_satellite_data(satellite_data, 'Oltu-Erzurum')
        
        if analysis_results:
            print('Analysis completed, saving to database...')
            record_id = await database_service.save_analysis_results(
                region_name='Oltu-Erzurum',
                analysis_date=datetime.now().strftime('%Y-%m-%d'),
                analysis_type='comprehensive_analysis_v2',
                analysis_results=analysis_results
            )
            print(f'Analysis saved with ID: {record_id}')
            
            # Print some sample results
            stats = analysis_results.get('statistics', {})
            print(f'NDVI: {stats.get("ndvi", {}).get("mean", "N/A")}')
            print(f'NDWI: {stats.get("ndwi", {}).get("mean", "N/A")}')
            print(f'NDBI: {stats.get("ndbi", {}).get("mean", "N/A")}')
            print(f'LST: {stats.get("lst", {}).get("mean", "N/A")}')
        else:
            print('Analysis failed')
    else:
        print('Failed to fetch satellite data')

if __name__ == "__main__":
    asyncio.run(create_oltu_analysis())

