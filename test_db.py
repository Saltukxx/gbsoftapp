import asyncio
from satellite.services.database_service import DatabaseService

async def test_db():
    db = DatabaseService()
    data = await db.get_analysis_results(region_name='Oltu-Erzurum')
    print(f'Found {len(data)} records for Oltu-Erzurum')
    if data:
        print('Latest record:')
        print(f'  ID: {data[0]["id"]}')
        print(f'  Region: {data[0]["region_name"]}')
        print(f'  Date: {data[0]["analysis_date"]}')
        print(f'  NDVI: {data[0]["ndvi"]["mean"]}')
        print(f'  NDWI: {data[0]["ndwi"]["mean"]}')
        print(f'  NDBI: {data[0]["ndbi"]["mean"]}')
        print(f'  LST: {data[0]["lst"]["mean"]}')

if __name__ == "__main__":
    asyncio.run(test_db())







