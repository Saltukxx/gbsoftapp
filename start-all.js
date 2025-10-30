#!/usr/bin/env node

/**
 * Unified Startup Script for EBBApp
 * Starts all three services: Frontend, Backend API, and Satellite System
 */

const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

// Colors for console output
const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  cyan: '\x1b[36m'
};

// Service configurations (will be updated with detected Python command)
let pythonCommand = 'python'; // Default, will be detected

const services = {
  satellite: {
    name: '🛰️  Satellite System',
    color: colors.cyan,
    get command() { return pythonCommand; },
    args: ['-m', 'satellite.main', 'api', '--host', '0.0.0.0'],
    cwd: process.cwd(),
    env: { ...process.env, SATELLITE_PORT: '8001' }
  },
  api: {
    name: '🔧 Backend API',
    color: colors.blue,
    command: 'npm',
    args: ['run', 'start:postgresql', '--workspace', 'api'],
    cwd: process.cwd(),
    env: { ...process.env }
  },
  web: {
    name: '🌐 Frontend',
    color: colors.green,
    command: 'npm',
    args: ['run', 'dev', '--workspace', 'web'],
    cwd: process.cwd(),
    env: { ...process.env }
  }
};

// Track running processes
const processes = new Map();

// Logging function
function log(service, message, type = 'info') {
  const timestamp = new Date().toLocaleTimeString();
  const serviceName = service ? `${service.color}${service.name}${colors.reset}` : '';
  const prefix = serviceName ? `[${timestamp}] ${serviceName}:` : `[${timestamp}]`;
  
  let color = colors.reset;
  if (type === 'error') color = colors.red;
  if (type === 'success') color = colors.green;
  if (type === 'warning') color = colors.yellow;
  
  console.log(`${prefix} ${color}${message}${colors.reset}`);
}

// Start a service
function startService(serviceName, config) {
  log(null, `Starting ${config.name}...`, 'info');
  
  const process = spawn(config.command, config.args, {
    cwd: config.cwd,
    env: config.env,
    stdio: 'pipe',
    shell: true,
    windowsHide: false
  });
  
  // Handle stdout
  process.stdout.on('data', (data) => {
    const output = data.toString().trim();
    if (output) {
      log(config, output);
    }
  });
  
  // Handle stderr
  process.stderr.on('data', (data) => {
    const output = data.toString().trim();
    if (output && !output.includes('DeprecationWarning')) {
      log(config, output, 'warning');
    }
  });
  
  // Handle process exit
  process.on('exit', (code) => {
    if (code !== 0) {
      log(config, `Process exited with code ${code}`, 'error');
    } else {
      log(config, 'Process stopped', 'info');
    }
    processes.delete(serviceName);
  });
  
  // Handle process error
  process.on('error', (error) => {
    log(config, `Failed to start: ${error.message}`, 'error');
    processes.delete(serviceName);
  });
  
  processes.set(serviceName, process);
  log(config, 'Started successfully', 'success');
  
  return process;
}

// Stop all services
function stopAllServices() {
  log(null, 'Stopping all services...', 'warning');
  
  processes.forEach((process, serviceName) => {
    log(null, `Stopping ${serviceName}...`, 'info');
    process.kill('SIGTERM');
  });
  
  setTimeout(() => {
    processes.forEach((process, serviceName) => {
      if (!process.killed) {
        log(null, `Force killing ${serviceName}...`, 'warning');
        process.kill('SIGKILL');
      }
    });
    process.exit(0);
  }, 5000);
}

// Check if Python is available (tries both 'python' and 'python3')
async function checkPython() {
  // Try 'python' first
  const pythonCheck = new Promise((resolve) => {
    const python = spawn('python', ['--version'], { stdio: 'pipe' });
    python.on('exit', (code) => {
      resolve(code === 0 ? 'python' : null);
    });
    python.on('error', () => {
      resolve(null);
    });
  });
  
  const pythonResult = await pythonCheck;
  if (pythonResult) return pythonResult;
  
  // If 'python' not found, try 'python3'
  return new Promise((resolve) => {
    const python3 = spawn('python3', ['--version'], { stdio: 'pipe' });
    python3.on('exit', (code) => {
      resolve(code === 0 ? 'python3' : null);
    });
    python3.on('error', () => {
      resolve(null);
    });
  });
}

// Check if npm is available
function checkNpm() {
  return new Promise((resolve) => {
    const npm = spawn('npm', ['--version'], { 
      stdio: 'pipe',
      shell: true,
      env: { ...process.env }
    });
    npm.on('exit', (code) => {
      resolve(code === 0);
    });
    npm.on('error', () => {
      resolve(false);
    });
  });
}

// Main function
async function main() {
  console.log(`${colors.bright}${colors.magenta}🚀 EBBApp Unified Startup System${colors.reset}`);
  console.log(`${colors.cyan}Starting all services...${colors.reset}\n`);
  
  // Check dependencies
  log(null, 'Checking dependencies...', 'info');
  
  const pythonCommandFound = await checkPython();
  const npmAvailable = await checkNpm();
  
  if (!pythonCommandFound) {
    log(null, 'Python is not available. Please install Python 3.7+', 'error');
    log(null, 'Tried: python and python3', 'info');
    log(null, 'Install: sudo apt-get install python3 python3-pip', 'info');
    process.exit(1);
  }
  
  // Update Python command for services
  pythonCommand = pythonCommandFound;
  log(null, `Python found: ${pythonCommandFound}`, 'success');
  
  if (!npmAvailable) {
    log(null, 'npm is not available. Please install Node.js and npm', 'error');
    log(null, 'Note: If you can run npm commands manually, this might be a detection issue.', 'warning');
    log(null, 'The services will still attempt to start...', 'info');
  } else {
    log(null, 'All dependencies are available', 'success');
  }
  
  // Start services with delays to avoid conflicts
  log(null, 'Starting services...', 'info');
  
  // Start satellite system first (takes longest to initialize)
  startService('satellite', services.satellite);
  
  // Wait a bit before starting API
  setTimeout(() => {
    startService('api', services.api);
  }, 2000);
  
  // Wait a bit before starting frontend
  setTimeout(() => {
    startService('web', services.web);
  }, 4000);
  
  // Show status after all services are started
  setTimeout(() => {
    console.log(`\n${colors.bright}${colors.green}✅ All services started!${colors.reset}`);
    console.log(`${colors.cyan}📊 Service URLs:${colors.reset}`);
    console.log(`   🛰️  Satellite API: http://localhost:8001`);
    console.log(`   🔧 Backend API: http://localhost:3000 (or check console output)`);
    console.log(`   🌐 Frontend: http://localhost:3001 (or check console output)`);
    console.log(`\n${colors.yellow}Press Ctrl+C to stop all services${colors.reset}\n`);
  }, 6000);
  
  // Handle graceful shutdown
  process.on('SIGINT', stopAllServices);
  process.on('SIGTERM', stopAllServices);
}

// Run the main function
if (require.main === module) {
  main().catch((error) => {
    log(null, `Startup error: ${error.message}`, 'error');
    process.exit(1);
  });
}

module.exports = { startService, stopAllServices, services };
