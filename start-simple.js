#!/usr/bin/env node

/**
 * Simple Startup Script for EBBApp
 * Starts all three services without complex dependency checking
 */

const { spawn } = require('child_process');
const path = require('path');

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
    env: config.env || { ...process.env },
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

// Service configurations
const services = {
  satellite: {
    name: '🛰️  Satellite System',
    color: colors.cyan,
    command: 'python',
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
    env: { ...process.env, API_PORT: '3000' }
  },
  web: {
    name: '🌐 Frontend',
    color: colors.green,
    command: 'npm',
    args: ['run', 'dev', '--workspace', 'web'],
    cwd: process.cwd(),
    env: { ...process.env, VITE_PORT: '5173' }
  }
};

// Main function
function main() {
  console.log(`${colors.bright}${colors.magenta}🚀 EBBApp Simple Startup System${colors.reset}`);
  console.log(`${colors.cyan}Starting all services...${colors.reset}\n`);
  
  // Start services with delays
  log(null, 'Starting services...', 'info');
  
  // Start satellite system first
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
    console.log(`   🌐 Frontend: http://localhost:5173 (Vite default port)`);
    console.log(`\n${colors.yellow}Press Ctrl+C to stop all services${colors.reset}\n`);
  }, 6000);
  
  // Handle graceful shutdown
  process.on('SIGINT', stopAllServices);
  process.on('SIGTERM', stopAllServices);
}

// Run the main function
if (require.main === module) {
  main();
}

module.exports = { startService, stopAllServices, services };
