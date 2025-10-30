# EBBApp Unified Startup Script for PowerShell
# Starts all three services: Frontend, Backend API, and Satellite System

param(
    [switch]$SkipChecks,
    [switch]$Verbose,
    [string]$SatellitePort = "8001",
    [string]$ApiPort = "3000",
    [string]$WebPort = "3001"
)

# Colors for output
$Colors = @{
    Reset = "`e[0m"
    Red = "`e[31m"
    Green = "`e[32m"
    Yellow = "`e[33m"
    Blue = "`e[34m"
    Magenta = "`e[35m"
    Cyan = "`e[36m"
    Bright = "`e[1m"
}

function Write-ColorOutput {
    param(
        [string]$Message,
        [string]$Color = "Reset",
        [string]$Service = ""
    )
    
    $timestamp = Get-Date -Format "HH:mm:ss"
    $servicePrefix = if ($Service) { "[$timestamp] $Service: " } else { "[$timestamp] " }
    $coloredMessage = "$($Colors.$Color)$Message$($Colors.Reset)"
    
    Write-Host "$servicePrefix$coloredMessage"
}

function Test-Dependencies {
    Write-ColorOutput "Checking dependencies..." "Blue"
    
    # Check Python
    try {
        $pythonVersion = python --version 2>&1
        if ($LASTEXITCODE -ne 0) {
            throw "Python not found"
        }
        Write-ColorOutput "✓ Python: $pythonVersion" "Green"
    }
    catch {
        Write-ColorOutput "✗ Python is not installed or not in PATH" "Red"
        Write-ColorOutput "Please install Python 3.7+ and add it to your PATH" "Yellow"
        return $false
    }
    
    # Check Node.js/npm
    try {
        $npmVersion = npm --version 2>&1
        if ($LASTEXITCODE -ne 0) {
            throw "npm not found"
        }
        Write-ColorOutput "✓ npm: v$npmVersion" "Green"
    }
    catch {
        Write-ColorOutput "✗ Node.js/npm is not installed or not in PATH" "Red"
        Write-ColorOutput "Please install Node.js and npm" "Yellow"
        return $false
    }
    
    # Check if we're in the right directory
    if (-not (Test-Path "package.json")) {
        Write-ColorOutput "✗ package.json not found" "Red"
        Write-ColorOutput "Please run this script from the project root directory" "Yellow"
        return $false
    }
    
    Write-ColorOutput "All dependencies are available" "Green"
    return $true
}

function Start-Service {
    param(
        [string]$Name,
        [string]$Command,
        [string[]]$Arguments,
        [string]$WorkingDirectory = $PWD,
        [string]$Color = "Reset"
    )
    
    Write-ColorOutput "Starting $Name..." "Blue"
    
    $processInfo = New-Object System.Diagnostics.ProcessStartInfo
    $processInfo.FileName = $Command
    $processInfo.Arguments = $Arguments -join " "
    $processInfo.WorkingDirectory = $WorkingDirectory
    $processInfo.UseShellExecute = $false
    $processInfo.RedirectStandardOutput = $true
    $processInfo.RedirectStandardError = $true
    $processInfo.CreateNoWindow = $false
    
    $process = New-Object System.Diagnostics.Process
    $process.StartInfo = $processInfo
    
    # Handle output
    $process.Add_OutputDataReceived({
        if ($EventArgs.Data) {
            Write-ColorOutput $EventArgs.Data $Color $Name
        }
    })
    
    $process.Add_ErrorDataReceived({
        if ($EventArgs.Data -and $EventArgs.Data -notmatch "DeprecationWarning") {
            Write-ColorOutput $EventArgs.Data "Yellow" $Name
        }
    })
    
    $process.EnableRaisingEvents = $true
    $process.Start() | Out-Null
    $process.BeginOutputReadLine()
    $process.BeginErrorReadLine()
    
    Write-ColorOutput "Started successfully" "Green" $Name
    return $process
}

function Stop-AllServices {
    param([hashtable]$Processes)
    
    Write-ColorOutput "Stopping all services..." "Yellow"
    
    foreach ($service in $Processes.Keys) {
        $process = $Processes[$service]
        if ($process -and -not $process.HasExited) {
            Write-ColorOutput "Stopping $service..." "Yellow"
            try {
                $process.Kill()
            }
            catch {
                Write-ColorOutput "Error stopping $service`: $($_.Exception.Message)" "Red"
            }
        }
    }
    
    # Wait a bit for graceful shutdown
    Start-Sleep -Seconds 3
    
    # Force kill if still running
    foreach ($service in $Processes.Keys) {
        $process = $Processes[$service]
        if ($process -and -not $process.HasExited) {
            Write-ColorOutput "Force killing $service..." "Red"
            try {
                $process.Kill($true)
            }
            catch {
                # Ignore errors during force kill
            }
        }
    }
}

function Show-ServiceUrls {
    Write-ColorOutput "`n✅ All services started!" "Green" ""
    Write-ColorOutput "📊 Service URLs:" "Cyan" ""
    Write-ColorOutput "   🛰️  Satellite API: http://localhost:$SatellitePort" "Cyan" ""
    Write-ColorOutput "   🔧 Backend API: http://localhost:$ApiPort" "Cyan" ""
    Write-ColorOutput "   🌐 Frontend: http://localhost:$WebPort" "Cyan" ""
    Write-ColorOutput "`nPress Ctrl+C to stop all services`n" "Yellow" ""
}

# Main execution
try {
    Write-ColorOutput "🚀 EBBApp Unified Startup System" "Magenta" ""
    Write-ColorOutput "Starting all services...`n" "Cyan" ""
    
    # Check dependencies unless skipped
    if (-not $SkipChecks) {
        if (-not (Test-Dependencies)) {
            exit 1
        }
    }
    
    # Initialize process tracking
    $processes = @{}
    
    # Start services with delays
    Write-ColorOutput "Starting services..." "Blue" ""
    
    # Start satellite system first
    $satelliteProcess = Start-Service -Name "🛰️  Satellite System" -Command "python" -Arguments @("-m", "satellite.main", "api", "--host", "0.0.0.0", "--port", $SatellitePort) -Color "Cyan"
    $processes["satellite"] = $satelliteProcess
    
    # Start API after delay
    Start-Sleep -Seconds 2
    $apiProcess = Start-Service -Name "🔧 Backend API" -Command "npm" -Arguments @("run", "start", "--workspace", "api") -Color "Blue"
    $processes["api"] = $apiProcess
    
    # Start frontend after delay
    Start-Sleep -Seconds 2
    $webProcess = Start-Service -Name "🌐 Frontend" -Command "npm" -Arguments @("run", "dev", "--workspace", "web") -Color "Green"
    $processes["web"] = $webProcess
    
    # Show service URLs after all are started
    Start-Sleep -Seconds 4
    Show-ServiceUrls
    
    # Wait for user interruption
    try {
        while ($true) {
            Start-Sleep -Seconds 1
            
            # Check if any process has exited unexpectedly
            foreach ($service in $processes.Keys) {
                $process = $processes[$service]
                if ($process -and $process.HasExited -and $process.ExitCode -ne 0) {
                    Write-ColorOutput "$service exited with code $($process.ExitCode)" "Red" $service
                }
            }
        }
    }
    catch [System.Management.Automation.PipelineStoppedException] {
        # User pressed Ctrl+C
        Write-ColorOutput "`nShutdown requested..." "Yellow" ""
    }
}
catch {
    Write-ColorOutput "Startup error: $($_.Exception.Message)" "Red" ""
    exit 1
}
finally {
    # Cleanup
    Stop-AllServices -Processes $processes
    Write-ColorOutput "All services stopped." "Green" ""
}
