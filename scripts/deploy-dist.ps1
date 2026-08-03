param(
  [string]$HostName = "157.245.144.232",
  [string]$User = "root",
  [string]$RemoteDir = "/var/www/mobile-cloud-pos-api",
  [string]$RemoteDbDir = "/var/lib/mobile-cloud-pos",
  [string]$Pm2Name = "mobile-cloud-pos-api",
  [switch]$NoBuild,
  [switch]$NoRestart
)

$ErrorActionPreference = "Stop"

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

$remote = "$User@$HostName"
$archive = Join-Path $env:TEMP "mobile-cloud-pos-dist.tar.gz"

Require-Command "ssh"
Require-Command "scp"
Require-Command "tar"

if (-not $NoBuild) {
  Require-Command "npm.cmd"
  Run-Step "Typecheck" { npm.cmd run typecheck }
  Run-Step "Build local dist" { npm.cmd run build }
}

if (-not (Test-Path -LiteralPath "dist\src\index.js")) {
  throw "dist\src\index.js was not found. Run npm run build first, or remove -NoBuild."
}

if (Test-Path -LiteralPath $archive) {
  Remove-Item -LiteralPath $archive -Force
}

Run-Step "Create dist archive" {
  tar -czf $archive dist
}

Run-Step "Upload archive to VPS" {
  scp $archive "${remote}:/tmp/mobile-cloud-pos-dist.tar.gz"
}

Run-Step "Replace remote dist" {
  ssh $remote "mkdir -p '$RemoteDir' '$RemoteDbDir' && cd '$RemoteDir' && rm -rf dist && tar -xzf /tmp/mobile-cloud-pos-dist.tar.gz && rm /tmp/mobile-cloud-pos-dist.tar.gz"
}

if (-not $NoRestart) {
  Run-Step "Restart PM2 app" {
    ssh $remote "pm2 restart '$Pm2Name' || pm2 start 'npm run start:prod' --name '$Pm2Name' --cwd '$RemoteDir'"
  }
}

Write-Host ""
Write-Host "Done. dist was deployed to ${remote}:$RemoteDir" -ForegroundColor Green
