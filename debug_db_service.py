import asyncio
from satellite.services.database_service import DatabaseService

async def debug_db_service():
    print('Debugging database service...')
    
    db = DatabaseService()
    
    # Test direct database query
    print('Testing direct database query...')
    import psycopg2
    conn = psycopg2.connect(
        host='localhost',
        port=5432,
        database='ebbapp',
        user='postgres',
        password='Saltukalp123'
    )
    cur = conn.cursor()
    cur.execute('SELECT id, region_name, ndvi_mean, ndwi_mean, ndbi_mean, lst_mean FROM analysis_results WHERE region_name = %s ORDER BY id DESC LIMIT 1', ('Oltu-Erzurum',))
    row = cur.fetchone()
    print(f'Direct query: ID={row[0]}, NDVI={row[2]}, NDWI={row[3]}, NDBI={row[4]}, LST={row[5]}')
    cur.close()
    conn.close()
    
    # Test database service
    print('Testing database service...')
    data = await db.get_analysis_results(region_name='Oltu-Erzurum', limit=1)
    print(f'Service returns {len(data)} records')
    if data:
        record = data[0]
        print(f'Service record: ID={record["id"]}, NDVI={record["ndvi"]["mean"]}, NDWI={record["ndwi"]["mean"]}, NDBI={record["ndbi"]["mean"]}, LST={record["lst"]["mean"]}')

if __name__ == "__main__":
    asyncio.run(debug_db_service())







