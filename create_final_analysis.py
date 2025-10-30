import asyncio
from satellite.services.sentinel_service import SentinelService
from satellite.services.analysis_service import AnalysisService
from satellite.services.database_service import DatabaseService
from datetime import datetime

async def create_final_analysis():
    print('Creating final Oltu-Erzurum analysis...')
    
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
            print('Statistics:', analysis_results.get('statistics', {}))
            
            record_id = await database_service.save_analysis_results(
                region_name='Oltu-Erzurum',
                analysis_date=datetime.now().strftime('%Y-%m-%d'),
                analysis_type='final_analysis',
                analysis_results=analysis_results
            )
            print(f'Analysis saved with ID: {record_id}')
            
            # Verify the data was saved correctly
            print('Verifying saved data...')
            saved_data = await database_service.get_analysis_results(region_name='Oltu-Erzurum', limit=1)
            if saved_data:
                latest = saved_data[0]
                print(f'Latest record NDVI: {latest["ndvi"]["mean"]}')
                print(f'Latest record NDWI: {latest["ndwi"]["mean"]}')
                print(f'Latest record NDBI: {latest["ndbi"]["mean"]}')
                print(f'Latest record LST: {latest["lst"]["mean"]}')
        else:
            print('Analysis failed')
    else:
        print('Failed to fetch satellite data')

if __name__ == "__main__":
    asyncio.run(create_final_analysis())







