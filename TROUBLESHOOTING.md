# 🔧 EBBApp Troubleshooting Guide

## Common Issues and Solutions

### 1. **Port Already in Use (Error 10048)**
**Problem**: `[Errno 10048] error while attempting to bind on address ('0.0.0.0', 8001)`

**Solution**:
```bash
# Find what's using the port
netstat -ano | findstr :8001

# Kill the process (replace PID with actual process ID)
taskkill /PID <PID> /F

# Or restart your computer to clear all ports
```

### 2. **'vite' is not recognized**
**Problem**: `'vite' is not recognized as an internal or external command`

**Solution**:
```bash
# Install dependencies
npm install

# If that doesn't work, try:
npm install --force
```

### 3. **Python Not Found**
**Problem**: `Command 'python' not found`

**Solution**:
```bash
# Use python3 instead
python3 -m satellite.main api --host 0.0.0.0 --port 8001

# Or install Python from python.org and add to PATH
```

### 4. **PowerShell Execution Policy**
**Problem**: `Execution of scripts is disabled on this system`

**Solution**:
```powershell
# Run as Administrator
Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser
```

### 5. **Dependencies Not Found**
**Problem**: Various "command not found" errors

**Solution**:
```bash
# Clean install
rm -rf node_modules package-lock.json
npm install

# For Python dependencies
pip install -r requirements.txt
```

## 🚀 Quick Fixes

### Reset Everything
```bash
# Stop all services (Ctrl+C)
# Then run:
npm run start:all
```

### Individual Service Testing
```bash
# Test satellite only
npm run start:satellite

# Test API only  
npm run dev:api

# Test frontend only
npm run dev:web
```

### Check Service Status
```bash
# Check what's running on ports
netstat -ano | findstr :8001  # Satellite
netstat -ano | findstr :3000  # API
netstat -ano | findstr :3001  # Frontend
```

## 📊 Service URLs

- **🛰️ Satellite API**: http://localhost:8001
- **🔧 Backend API**: http://localhost:3000
- **🌐 Frontend**: http://localhost:3001

## 🆘 Still Having Issues?

1. **Check Console Output**: Look for specific error messages
2. **Verify Dependencies**: Make sure Python and Node.js are installed
3. **Port Conflicts**: Use different ports if needed
4. **Permissions**: Run as Administrator if needed
5. **Restart**: Sometimes a simple restart fixes everything

## 🔄 Alternative Startup Methods

### Method 1: NPM Commands
```bash
npm run start:all
```

### Method 2: Direct Script
```bash
node start-all.js
```

### Method 3: Windows Batch
```cmd
start-all.bat
```

### Method 4: PowerShell
```powershell
.\start-all.ps1
```

### Method 5: Individual Services
```bash
# Terminal 1: Satellite
npm run start:satellite

# Terminal 2: API
npm run dev:api

# Terminal 3: Frontend
npm run dev:web
```
