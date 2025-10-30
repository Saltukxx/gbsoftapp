import requests
import json

def test_api():
    base_url = "http://localhost:8001"
    
    # Test root endpoint
    print("Testing root endpoint...")
    try:
        response = requests.get(f"{base_url}/")
        print(f"Root: {response.status_code} - {response.json()}")
    except Exception as e:
        print(f"Root error: {e}")
    
    # Test regions endpoint
    print("\nTesting regions endpoint...")
    try:
        response = requests.get(f"{base_url}/api/satellite/regions")
        print(f"Regions: {response.status_code} - {len(response.json())} regions")
    except Exception as e:
        print(f"Regions error: {e}")
    
    # Test analysis endpoint
    print("\nTesting analysis endpoint...")
    try:
        response = requests.get(f"{base_url}/api/satellite/analysis/Oltu-Erzurum?limit=5")
        print(f"Analysis: {response.status_code}")
        if response.status_code == 200:
            data = response.json()
            print(f"Analysis data: {len(data)} records")
            if data:
                print(f"Sample record: {data[0]}")
        else:
            print(f"Analysis error: {response.text}")
    except Exception as e:
        print(f"Analysis error: {e}")

if __name__ == "__main__":
    test_api()







