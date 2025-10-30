#!/usr/bin/env node

/**
 * Smart Startup Script for EBBApp
 * Handles port conflicts and uses PostgreSQL
 */

const { spawn } = require('child_process');
const net = require('net');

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

// Track running processes and per-service state (ports, retries, etc.)
const processes = new Map();
const serviceStates = new Map();

// Check if port is available
function isPortAvailable(port) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.listen(port, () => {
      server.once('close', () => {
        resolve(true);
      });
      server.close();
    });
    server.on('error', () => {
      resolve(false);
    });
  });
}

// Find available port starting from a base port
async function findAvailablePort(basePort) {
  for (let port = basePort; port < basePort + 100; port++) {
    if (await isPortAvailable(port)) {
      return port;
    }
  }
  throw new Error(`No available ports found starting from ${basePort}`);
}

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

function getServiceState(serviceName, config) {
  const existing = serviceStates.get(serviceName) || {};
  const state = {
    currentPort:
      existing.currentPort ?? config.port ?? null,
    retries: existing.retries ?? 0,
    maxRetries: config.maxRetries ?? existing.maxRetries ?? 3,
    conflictDetected: false,
    conflictRegex: config.conflictRegex ?? existing.conflictRegex ?? null,
    portKey: config.portKey ?? existing.portKey ?? null,
    basePort: config.port ?? existing.basePort ?? null
  };
  serviceStates.set(serviceName, state);
  return state;
}

function applyServiceEnv(config, state) {
  const env = { ...process.env, ...(config.env || {}) };
  if (state.portKey && state.currentPort != null) {
    env[state.portKey] = String(state.currentPort);
  }
  return env;
}

// Start a service
function startService(serviceName, config) {
  const state = getServiceState(serviceName, config);
  state.conflictDetected = false;
  serviceStates.set(serviceName, state);

  log(null, `Starting ${config.name}${state.currentPort != null ? ` on port ${state.currentPort}` : ''}...`, 'info');

  const childProcess = spawn(config.command, config.args, {
    cwd: config.cwd,
    env: applyServiceEnv(config, state),
    stdio: 'pipe',
    shell: true,
    windowsHide: false
  });

  const detectPortConflict = (output) => {
    if (!output) return;
    if (state.conflictRegex && state.conflictRegex.test(output)) {
      state.conflictDetected = true;
    }
  };

  // Handle stdout
  childProcess.stdout.on('data', (data) => {
    const output = data.toString().trim();
    if (output) {
      detectPortConflict(output);
      log(config, output);
    }
  });

  // Handle stderr
  childProcess.stderr.on('data', (data) => {
    const output = data.toString().trim();
    if (output && !output.includes('DeprecationWarning')) {
      detectPortConflict(output);
      log(config, output, 'warning');
    }
  });

  // Handle process exit
  childProcess.on('exit', async (code) => {
    processes.delete(serviceName);

    if (
      code !== 0 &&
      state.conflictDetected &&
      state.portKey &&
      state.retries < state.maxRetries
    ) {
      log(config, `Port ${state.currentPort} is busy. Retrying with a new port...`, 'warning');
      try {
        const nextPort = await findAvailablePort((state.currentPort || state.basePort || 0) + 1);
        state.retries += 1;
        state.currentPort = nextPort;
        state.conflictDetected = false;
        serviceStates.set(serviceName, state);
        log(config, `Restarting on port ${nextPort} (attempt ${state.retries}/${state.maxRetries})`, 'info');
        startService(serviceName, config);
        return;
      } catch (error) {
        log(config, `Failed to recover from port conflict: ${error.message}`, 'error');
      }
    }

    if (code !== 0) {
      log(config, `Process exited with code ${code}`, 'error');
    } else {
      log(config, 'Process stopped', 'info');
    }
  });

  // Handle process error
  childProcess.on('error', (error) => {
    log(config, `Failed to start: ${error.message}`, 'error');
    processes.delete(serviceName);
  });

  processes.set(serviceName, childProcess);
  log(config, 'Started successfully', 'success');

  return childProcess;
}

// Stop all services
function stopAllServices() {
  log(null, 'Stopping all services...', 'warning');
  
  processes.forEach((childProcess, serviceName) => {
    log(null, `Stopping ${serviceName}...`, 'info');
    childProcess.kill('SIGTERM');
  });
  
  setTimeout(() => {
    processes.forEach((childProcess, serviceName) => {
      if (!childProcess.killed) {
        log(null, `Force killing ${serviceName}...`, 'warning');
        childProcess.kill('SIGKILL');
      }
    });
    process.exit(0);
  }, 5000);
}

// Main function
async function main() {
  console.log(`${colors.bright}${colors.magenta}🚀 EBBApp Smart Startup System${colors.reset}`);
  console.log(`${colors.cyan}Starting all services with port conflict resolution...${colors.reset}\n`);
  
  // Find available ports
  log(null, 'Checking for available ports...', 'info');
  
  let satellitePort, apiPort, webPort;
  
  try {
    satellitePort = await findAvailablePort(8001);
    apiPort = await findAvailablePort(3000);
    webPort = await findAvailablePort(5173);
    
    log(null, `Found available ports: Satellite=${satellitePort}, API=${apiPort}, Web=${webPort}`, 'success');
  } catch (error) {
    log(null, `Port resolution failed: ${error.message}`, 'error');
    process.exit(1);
  }
  
  // Service configurations with dynamic ports
  const services = {
    satellite: {
      name: '🛰️  Satellite System',
      color: colors.cyan,
      command: 'python',
      args: ['-m', 'satellite.main', 'api', '--host', '0.0.0.0'],
      cwd: process.cwd(),
      env: {},
      port: satellitePort,
      portKey: 'SATELLITE_PORT',
      conflictRegex: /error while attempting to bind on address/i,
      maxRetries: 5
    },
    api: {
      name: '🔧 Backend API (PostgreSQL)',
      color: colors.blue,
      command: 'npm',
      args: ['run', 'start:postgresql', '--workspace', 'api'],
      cwd: process.cwd(),
      env: {},
      port: apiPort,
      portKey: 'API_PORT'
    },
    web: {
      name: '🌐 Frontend',
      color: colors.green,
      command: 'npm',
      args: ['run', 'dev', '--workspace', 'web'],
      cwd: process.cwd(),
      env: {},
      port: webPort,
      portKey: 'VITE_PORT'
    }
  };
  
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
    const satelliteState = serviceStates.get('satellite');
    const apiState = serviceStates.get('api');
    const webState = serviceStates.get('web');
    const currentSatellitePort = satelliteState?.currentPort ?? satellitePort;
    const currentApiPort = apiState?.currentPort ?? apiPort;
    const currentWebPort = webState?.currentPort ?? webPort;

    console.log(`\n${colors.bright}${colors.green}✅ All services started!${colors.reset}`);
    console.log(`${colors.cyan}📊 Service URLs:${colors.reset}`);
    console.log(`   🛰️  Satellite API: http://localhost:${currentSatellitePort}`);
    console.log(`   🔧 Backend API: http://localhost:${currentApiPort} (PostgreSQL)`);
    console.log(`   🌐 Frontend: http://localhost:${currentWebPort} (Vite will auto-assign)`);
    console.log(`\n${colors.yellow}Press Ctrl+C to stop all services${colors.reset}\n`);
  }, 6000);
  
  // Handle graceful shutdown
  process.on('SIGINT', stopAllServices);
  process.on('SIGTERM', stopAllServices);
}

// Run the main function
if (require.main === module) {
  main().catch((error) => {
    console.error(`${colors.red}Startup error: ${error.message}${colors.reset}`);
    process.exit(1);
  });
}

module.exports = { startService, stopAllServices };
