# 🛰️ EBBApp - Erzurum Akıllı Temizlik Yönetim Platformu

Comprehensive fleet management and satellite data analysis platform for Erzurum smart city management.

## 📋 Features

### Core Features
- 🚗 **Vehicle Fleet Management** - Real-time GPS tracking and route optimization
- 🗺️ **AI-Powered Route Optimization** - Google Maps integration with intelligent route planning
- 👥 **Personnel Management** - Worker scheduling and shift management
- 📊 **Operations Dashboard** - Comprehensive analytics and reporting

### Satellite System
- 🛰️ **Sentinel-2 Integration** - Satellite data processing via SentinelHub API
- 🌿 **Environmental Analysis** - NDVI, NDWI, NDBI, LST, EVI, MNDWI, NBR, MSAVI, NDMI, GNDVI indices
- 📈 **Temporal Analysis** - Historical data tracking and trend analysis
- 🗺️ **Geographic Visualization** - Interactive maps with Leaflet

### Technical Stack
- **Frontend**: React, Vite, TailwindCSS, Leaflet
- **Backend**: Node.js, Express, TypeScript
- **Satellite API**: Python, FastAPI, SentinelHub
- **Database**: PostgreSQL (with PostGIS for spatial data)
- **Real-time**: WebSocket for live vehicle tracking

## 🚀 Quick Start

### Prerequisites
- Node.js (v14+)
- Python (v3.7+)
- PostgreSQL (optional, for satellite data)

### Installation

```bash
# Install Node.js dependencies
npm install

# Install Python dependencies
pip3 install -r requirements.txt
```

### Running the Application

```bash
# Start all services (Frontend + Backend + Satellite API)
npm run start:all

# Or start individually:
npm run dev:api          # Backend API only
npm run dev:web          # Frontend only
npm run start:satellite   # Satellite API only
```

### Access Points
- **Frontend**: http://localhost:3001 (or http://localhost:5173)
- **Backend API**: http://localhost:3000
- **Satellite API**: http://localhost:8001
- **API Docs**: http://localhost:8001/api/docs

## 📁 Project Structure

```
ebbapp/
├── api/              # Backend API (Node.js/Express)
├── web/              # Frontend (React/Vite)
├── satellite/        # Satellite data processing (Python/FastAPI)
├── backend/          # Additional backend services
├── database/         # Database schemas and migrations
├── docs/             # Documentation
└── scripts/          # Utility scripts
```

## 🔧 Configuration

### Environment Variables

Create `.env` files in:
- `api/.env` - Backend API configuration
- `web/.env` - Frontend configuration
- `.env` - Satellite system configuration

See `.env.example` files for required variables.

### Satellite System

The satellite system requires:
- SentinelHub API credentials (optional - uses mock data if not provided)
- PostgreSQL database (optional - works without database)

## 📊 Satellite System Features

### Available Indices
- **NDVI** - Vegetation Health Index
- **NDWI** - Water Detection Index
- **NDBI** - Urbanization Index
- **LST** - Land Surface Temperature
- **EVI** - Enhanced Vegetation Index
- **MNDWI** - Modified Water Index
- **NBR** - Burn Ratio (Fire Detection)
- **MSAVI** - Modified Soil-Adjusted Vegetation Index
- **NDMI** - Moisture Index
- **GNDVI** - Green Normalized Difference Vegetation Index

### Supported Regions
- Erzurum
- Oltu-Erzurum
- Istanbul
- Ankara

## 📚 Documentation

- [Satellite System Analysis](docs/SATELLITE_SYSTEM_ANALYSIS.md)
- [Additional Spectral Indices](docs/ADDITIONAL_SPECTRAL_INDICES.md)
- [New Indices Implementation](docs/NEW_INDICES_IMPLEMENTATION.md)
- [Startup Guide](README-STARTUP.md)
- [Quick Start Guide](QUICK_START.md)
- [Troubleshooting](TROUBLESHOOTING.md)

## 🛠️ Development

### Running Tests
```bash
npm test              # Frontend tests
npm run test:satellite # Satellite system tests
```

### Code Quality
```bash
npm run lint          # Check code style
npm run lint:fix      # Fix code style issues
npm run format        # Format code
```

## 📝 License

[Add your license here]

## 👥 Contributors

[Add contributors here]

## 🆘 Support

For issues and questions:
1. Check [TROUBLESHOOTING.md](TROUBLESHOOTING.md)
2. Review documentation in `docs/` folder
3. Check existing issues on GitHub

## 🔗 Related Links

- [SentinelHub API](https://www.sentinel-hub.com/)
- [FastAPI Documentation](https://fastapi.tiangolo.com/)
- [React Documentation](https://react.dev/)

