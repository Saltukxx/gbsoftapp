import asyncio
from satellite.services.database_service import DatabaseService

async def test_fresh_db():
    print('Testing fresh database service...')
    
    # Create a new database service instance
    db = DatabaseService()
    
    # Test with the latest record
    data = await db.get_analysis_results(region_name='Oltu-Erzurum', limit=5)
    print(f'Found {len(data)} records')
    
    for i, record in enumerate(data):
        print(f'Record {i+1}: ID={record["id"]}, Date={record["analysis_date"]}, NDVI={record["ndvi"]["mean"]}, NDWI={record["ndwi"]["mean"]}, NDBI={record["ndbi"]["mean"]}, LST={record["lst"]["mean"]}')

if __name__ == "__main__":
    asyncio.run(test_fresh_db())







