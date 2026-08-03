<#
.SYNOPSIS
  Pull production SQLite to local backend/prod.db via a safe remote .backup + scp.

.DESCRIPTION
  Run from backend/:  npm run db:pull-prod

  Requires: ssh, scp, and sqlite3 on the VPS. Optional sqlite3 locally for post-check.
  Close local API/dev processes using prod.db before pull, or the script saves prod.db.incoming-* and exits with a hint.

.PARAMETER HostName
  Droplet IP (default matches deploy-dist.ps1).

.PARAMETER RemoteDbPath
  Live DB path on VPS. If omitted, reads DATABASE_URL from RemoteEnvFile on the server.

.EXAMPLE
  npm run db:pull-prod

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts/pull-prod-db.ps1 `
    -RemoteDbPath "/var/lib/mobile-cloud-pos/mobile-cloud-pos.db"
#>
param(
  [string]$HostName = "157.245.144.232",
  [string]$User = "root",
  [string]$RemoteDbPath = "/var/lib/mobile-cloud-pos/mobile-cloud-pos.db",
  [string]$RemoteEnvFile = "/var/www/mobile-cloud-pos-api/.env",
  [string]$LocalDbPath = "prod.db",
  [switch]$SkipLocalBackup
)

$ErrorActionPreference = "Stop"

$MinBackupBytes = 51200

function Run-Step {
  param(
    [string]$Label,
    [scriptblock]$Command
  )

  Write-Host ""
  Write-Host "==> $Label" -ForegroundColor Cyan
  & $Command
}

function Require-Command {
  param([string]$Name)

  if (-not (Get-Command $Name -ErrorAction SilentlyContinue)) {
    throw "Required command '$Name' was not found. Install it or add it to PATH."
  }
}

Require-Command "ssh"
Require-Command "scp"

$BackendRoot = Split-Path -Parent $PSScriptRoot
$LocalDbFull = Join-Path $BackendRoot $LocalDbPath
$remote = "$User@$HostName"
$timestamp = Get-Date -Format "yyyyMMdd-HHmmss"
$remoteTemp = "/tmp/mobile-cloud-pos-pull-$timestamp.db"

$resolvedRemoteDb = $RemoteDbPath
if (-not $PSBoundParameters.ContainsKey("RemoteDbPath")) {
  Run-Step "Detect DATABASE_URL on VPS" {
    $line = ssh $remote "grep -E '^DATABASE_URL=' '$RemoteEnvFile' 2>/dev/null | head -n1"
    if ($line -match 'file:(.+)') {
      $fromEnv = $Matches[1].Trim().Trim('"').Trim("'")
      if ($fromEnv.Length -gt 0) {
        $script:resolvedRemoteDb = $fromEnv
        Write-Host "Using $fromEnv from $RemoteEnvFile"
      }
    } else {
      Write-Host "Could not parse DATABASE_URL; using default $resolvedRemoteDb"
    }
  }
} else {
  Write-Host "Using RemoteDbPath: $resolvedRemoteDb"
}

Run-Step "Create consistent backup on VPS" {
  # Pipe .backup to sqlite3 to avoid fragile quoting through Windows ssh → remote shell.
  ssh $remote "echo "".backup '$remoteTemp'"" | sqlite3 '$resolvedRemoteDb'"
}

Run-Step "Verify remote backup" {
  $sizeRaw = ssh $remote "test -f '$remoteTemp' && stat -c%s '$remoteTemp' || echo MISSING"
  $sizeLine = (($sizeRaw | Out-String).Trim() -split "`r?`n")[0]
  if ($sizeLine -eq "MISSING" -or [string]::IsNullOrWhiteSpace($sizeLine)) {
    throw "Remote backup file not found at $remoteTemp (backup step may have failed)."
  }
  $sizeBytes = [long]($sizeLine -replace '\D', '')
  if ($sizeBytes -lt $MinBackupBytes) {
    throw "Remote backup is only $sizeBytes bytes (expected at least $MinBackupBytes). Wrong DATABASE_URL or empty DB?"
  }
  Write-Host "Backup size: $sizeBytes bytes"

  $integrity = (ssh $remote "sqlite3 '$remoteTemp' 'PRAGMA integrity_check;'").Trim()
  if ($integrity -ne "ok") {
    throw "Remote backup integrity check failed: $integrity"
  }
  Write-Host "Integrity: ok"

  $productCount = (ssh $remote "sqlite3 '$remoteTemp' 'SELECT COUNT(*) FROM Product;'").Trim()
  Write-Host "Product count: $productCount"
}

$script:localDbWasLocked = $false
$script:pulledDbPath = $null

if ((Test-Path -LiteralPath $LocalDbFull) -and -not $SkipLocalBackup) {
  $bakPath = "$LocalDbFull.bak-$timestamp"
  Run-Step "Backup local $LocalDbPath" {
    try {
      Move-Item -LiteralPath $LocalDbFull -Destination $bakPath -Force -ErrorAction Stop
      Write-Host "Previous DB saved to $bakPath"
    } catch [System.IO.IOException] {
      Copy-Item -LiteralPath $LocalDbFull -Destination $bakPath -Force
      Write-Host "Local $LocalDbPath is in use; copied previous DB to $bakPath (original left in place until download completes)."
      $script:localDbWasLocked = $true
    }
  }
} elseif (-not (Test-Path -LiteralPath $LocalDbFull)) {
  Write-Host ""
  Write-Host "Local $LocalDbPath does not exist yet; will create." -ForegroundColor Yellow
}

if ((Test-Path -LiteralPath $LocalDbFull) -and $script:localDbWasLocked) {
  $downloadTarget = "$LocalDbFull.incoming-$timestamp"
} else {
  $downloadTarget = $LocalDbFull
}

Run-Step "Download to local prod.db" {
  scp "${remote}:$remoteTemp" $downloadTarget
  if ($downloadTarget -ne $LocalDbFull) {
    try {
      Remove-Item -LiteralPath $LocalDbFull -Force -ErrorAction Stop
      Move-Item -LiteralPath $downloadTarget -Destination $LocalDbFull -Force
      Write-Host "Replaced locked $LocalDbPath with downloaded copy."
      $script:pulledDbPath = $LocalDbFull
    } catch {
      $script:pulledDbPath = $downloadTarget
      Write-Host ""
      Write-Host "Download saved to $downloadTarget" -ForegroundColor Yellow
      Write-Host "Stop apps using $LocalDbPath, then: Move-Item -Force '$downloadTarget' '$LocalDbFull'" -ForegroundColor Yellow
    }
  } else {
    $script:pulledDbPath = $LocalDbFull
  }
}

Run-Step "Remove remote temp backup" {
  ssh $remote "rm -f '$remoteTemp'"
}

Run-Step "Local verification" {
  $verifyPath = if ($script:pulledDbPath) { $script:pulledDbPath } else { $LocalDbFull }
  if (-not (Test-Path -LiteralPath $verifyPath)) {
    throw "Download failed: $verifyPath not found"
  }
  $localSize = (Get-Item -LiteralPath $verifyPath).Length
  Write-Host "Local file: $verifyPath ($localSize bytes)"

  if (Get-Command sqlite3 -ErrorAction SilentlyContinue) {
    $localIntegrity = (sqlite3 $verifyPath "PRAGMA integrity_check;").Trim()
    if ($localIntegrity -ne "ok") {
      throw "Local integrity check failed: $localIntegrity"
    }
    Write-Host "Local integrity: ok"
  } else {
    Write-Host "sqlite3 not on PATH; skipped local integrity check." -ForegroundColor Yellow
  }
}

if ($script:pulledDbPath -and $script:pulledDbPath -ne $LocalDbFull) {
  Write-Host ""
  Write-Host "Pull complete (manual swap needed). Production DB is at $script:pulledDbPath" -ForegroundColor Yellow
  exit 2
}

Write-Host ""
Write-Host "Done. Production DB copied to $LocalDbFull" -ForegroundColor Green
Write-Host "Point DATABASE_URL at file:./$LocalDbPath for local analysis." -ForegroundColor Green
