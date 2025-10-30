# 🚀 EBBApp Unified Startup System

This system provides multiple ways to start all three services (Frontend, Backend API, and Satellite System) with a single command.

## 📋 Available Startup Methods

### 1. **Node.js Script (Recommended)**
```bash
# Start all services (with dependency checking)
npm run start:all
# or
npm run dev:all
# or
node start-all.js

# Simple startup (bypasses dependency checking)
npm run start:simple
# or
node start-simple.js
```

### 2. **Windows Batch File**
```cmd
# Double-click or run from command prompt
start-all.bat
```

### 3. **PowerShell Script (Advanced)**
```powershell
# Basic usage
.\start-all.ps1

# Advanced usage with parameters
.\start-all.ps1 -SkipChecks -Verbose -SatellitePort 8001 -ApiPort 3000 -WebPort 3001
```

## 🛠️ Individual Service Commands

### Satellite System
```bash
# Start satellite API
npm run start:satellite

# Start satellite scheduler
npm run start:satellite:scheduler

# Test satellite system
npm run test:satellite

# Manual satellite update
npm run update:satellite
```

### Backend API
```bash
# Start API only
npm run dev:api
```

### Frontend
```bash
# Start frontend only
npm run dev:web
```

## 🌐 Service URLs

When all services are running, you can access:

- **🛰️ Satellite API**: http://localhost:8001
  - API Documentation: http://localhost:8001/api/docs
  - Health Check: http://localhost:8001/health

- **🔧 Backend API**: http://localhost:3000 (or check console output)
  - Health Check: http://localhost:3000/health

- **🌐 Frontend**: http://localhost:3001 (or check console output)

## 🔧 Prerequisites

### Required Software
- **Node.js** (v14 or higher)
- **Python** (v3.7 or higher)
- **npm** (comes with Node.js)

### Python Dependencies
```bash
# Install Python dependencies
pip install -r requirements.txt
```

### Node.js Dependencies
```bash
# Install Node.js dependencies
npm install
```

## 🚨 Troubleshooting

### Python Not Found
```bash
# Check Python installation
python --version

# If not found, install Python 3.7+ from python.org
# Make sure to add Python to your PATH during installation
```

### Node.js/npm Not Found
```bash
# Check Node.js installation
node --version
npm --version

# If not found, install Node.js from nodejs.org
```

### Port Conflicts
If you get port conflicts, you can:
1. Stop other services using the same ports
2. Use the PowerShell script with custom ports:
   ```powershell
   .\start-all.ps1 -SatellitePort 8002 -ApiPort 3001 -WebPort 3002
   ```

### Permission Issues (PowerShell)
```powershell
# If you get execution policy errors, run:
Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser
```

## 📊 Service Status

The startup system provides colored output to show the status of each service:

- 🟢 **Green**: Service started successfully
- 🟡 **Yellow**: Warning messages
- 🔴 **Red**: Error messages
- 🔵 **Blue**: Information messages
- 🟣 **Magenta**: System messages

## 🛑 Stopping Services

To stop all services:
- Press `Ctrl+C` in the terminal where you started the services
- The system will gracefully shutdown all services

## 🔄 Development Workflow

### Quick Start (All Services)
```bash
npm run start:all
```

### Development (API + Frontend Only)
```bash
npm run dev
```

### Satellite System Only
```bash
npm run start:satellite
```

## 📝 Notes

- The satellite system takes the longest to initialize (database setup, API initialization)
- Services are started with delays to avoid port conflicts
- All services run in parallel once started
- The system automatically checks for required dependencies
- Logs are color-coded for easy identification of each service

## 🆘 Support

If you encounter issues:
1. Check that all prerequisites are installed
2. Ensure you're running from the project root directory
3. Check that no other services are using the required ports
4. Review the console output for specific error messages
