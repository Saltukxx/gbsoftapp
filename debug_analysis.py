import asyncio
from satellite.services.sentinel_service import SentinelService
from satellite.services.analysis_service import AnalysisService
from datetime import datetime

async def debug_analysis():
    print('Debugging analysis results structure...')
    
    # Initialize services
    sentinel_service = SentinelService()
    analysis_service = AnalysisService()
    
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
            print('Analysis completed!')
            print('Analysis results keys:', list(analysis_results.keys()))
            
            if 'statistics' in analysis_results:
                stats = analysis_results['statistics']
                print('Statistics keys:', list(stats.keys()))
                
                for key, value in stats.items():
                    print(f'{key}: {type(value)} - {value}')
            else:
                print('No statistics found in analysis results')
        else:
            print('Analysis failed')
    else:
        print('Failed to fetch satellite data')

if __name__ == "__main__":
    asyncio.run(debug_analysis())







