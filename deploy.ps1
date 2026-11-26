# Builds src/ -> Scoutcamp_BP/scripts/main.js and copies both packs into Minecraft's development pack folders.
#   .\deploy.ps1             build + copy once
#   .\deploy.ps1 -SkipBuild  copy only
#   .\deploy.ps1 -Watch      keep running: on every save, rebuild (if src changed) and copy again
# The com.mojang folder is read from $env:MCB_COM_MOJANG; when unset, the default Windows (UWP) location is used.
# In-game: /reload after script changes; leave and re-enter the world after JSON / resource changes.
param([switch]$SkipBuild, [switch]$Watch)
$ErrorActionPreference = "Stop"
$root = $PSScriptRoot
$dev = $env:MCB_COM_MOJANG
if (-not $dev) { $dev = Join-Path $env:APPDATA "Minecraft Bedrock\Users\Shared\games\com.mojang" }
if (-not (Test-Path $dev)) { $dev = Join-Path $env:LOCALAPPDATA "Packages\Microsoft.MinecraftUWP_8wekyb3d8bbwe\LocalState\games\com.mojang" }
if (-not (Test-Path $dev)) { throw "Minecraft com.mojang folder not found. Set MCB_COM_MOJANG to it (see README)." }

$packs = @{
  "Scoutcamp_BP" = Join-Path $dev "development_behavior_packs\Scoutcamp_BP"
  "Scoutcamp_RP" = Join-Path $dev "development_resource_packs\Scoutcamp_RP"
}

function Invoke-Build([switch]$Fast) {
  Push-Location $root
  try {
    if ($Fast) { npx esbuild src/main.ts --bundle --format=esm --target=es2022 --external:@minecraft/server --outfile=Scoutcamp_BP/scripts/main.js --log-level=warning }
    else { npm run build }
    if ($LASTEXITCODE -ne 0) { throw "build failed" }
  } finally { Pop-Location }
}

function Copy-Packs {
  foreach ($name in $packs.Keys) {
    $dst = $packs[$name]
    if (Test-Path $dst) { Remove-Item $dst -Recurse -Force }
    Copy-Item (Join-Path $root $name) $dst -Recurse
  }
  Write-Host ("[{0}] packs copied to {1}" -f (Get-Date -Format "HH:mm:ss"), $dev)
}

if (-not $SkipBuild) { Invoke-Build }
Copy-Packs
if (-not $Watch) { return }

Write-Host "watching src, Scoutcamp_BP and Scoutcamp_RP (Ctrl+C to stop)"
$watcher = [System.IO.FileSystemWatcher]::new($root)
$watcher.IncludeSubdirectories = $true
$watcher.EnableRaisingEvents = $true
$watcher.NotifyFilter = [System.IO.NotifyFilters]::LastWrite -bor [System.IO.NotifyFilters]::FileName

while ($true) {
  $change = $watcher.WaitForChanged([System.IO.WatcherChangeTypes]::All, 1000)
  if ($change.TimedOut) { continue }
  $path = $change.Name
  if ($path -notmatch '^(src|Scoutcamp_BP|Scoutcamp_RP)[\\/]' -or $path -like 'Scoutcamp_BP\scripts\*') { continue }
  Start-Sleep -Milliseconds 300
  try {
    if ($path -like 'src\*') { Invoke-Build -Fast }
    Copy-Packs
  } catch { Write-Host "  $_" -ForegroundColor Red }
}
