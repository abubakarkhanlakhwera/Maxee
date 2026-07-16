#Requires -Version 5.1
<#
.SYNOPSIS
  Build a Microsoft Store MSIX for the maxee (IMAx) desktop app.

.DESCRIPTION
  Reproduces the packaged-Win32 (Tauri) MSIX pipeline in one command:
    frontend build -> tauri build -> assemble layout -> makeappx pack -> (optional) sign.

  The Store package identity (Name / Publisher / PublisherDisplayName) is fixed in
  AppxManifest.template.xml and MUST match Partner Center. For each Store update you
  only bump -Version (4-part, strictly greater than the last shipped version).
  Last shipped: 0.1.3.0  ->  next: 0.1.4.0.

  Requirements to build the app: Rust toolchain (https://rustup.rs) + Visual Studio
  C++ Build Tools (MSVC), plus Node/npm. makeappx/signtool come from the Windows SDK.

.EXAMPLE
  ./build-msix.ps1 -Version 0.1.4.0
      Full build: rebuild the app (incl. current code) and package it.

.EXAMPLE
  ./build-msix.ps1 -Version 0.1.4.0 -SkipAppBuild
      Package the EXISTING target\release\imax.exe without rebuilding
      (use only if the exe is already current; otherwise it ships stale code).

.EXAMPLE
  ./build-msix.ps1 -Version 0.1.4.0 -Sign
      Also self-sign for local sideload test-install. The Store re-signs on
      submission, so signing is NOT required for the Partner Center upload.
#>
[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)]
  [ValidatePattern('^\d+\.\d+\.\d+\.\d+$')]
  [string]$Version,

  [switch]$SkipAppBuild,
  [switch]$Sign,
  [string]$CertPath,
  [string]$CertPassword
)

$ErrorActionPreference = 'Stop'

# --- Paths -------------------------------------------------------------------
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path      # ...\src-tauri\msix
$TauriDir  = Split-Path -Parent $ScriptDir                        # ...\src-tauri
$AppDir    = Split-Path -Parent $TauriDir                         # ...\IMAx
$Release   = Join-Path $TauriDir 'target\release'
$OutDir    = Join-Path $Release  'bundle\msix'
$Layout    = Join-Path $OutDir   "layout-$Version"
$ExeName   = 'imax.exe'                                           # Cargo [package] name
$PkgExe    = 'MuhammadAbubakarSiddique.Maxee.exe'                 # renamed inside the package
$MsixName  = "MuhammadAbubakarSiddique.Maxee_${Version}_x64.msix"
$MsixPath  = Join-Path $OutDir $MsixName

function Find-SdkTool([string]$name) {
  $root = 'C:\Program Files (x86)\Windows Kits\10\bin'
  $tool = Get-ChildItem $root -Recurse -Filter $name -ErrorAction SilentlyContinue |
          Where-Object { $_.FullName -match '\\x64\\' } |
          Sort-Object FullName -Descending | Select-Object -First 1
  if (-not $tool) { throw "$name not found under $root. Install the Windows 10/11 SDK." }
  return $tool.FullName
}

$makeappx = Find-SdkTool 'makeappx.exe'
Write-Host "==> maxee MSIX build   version = $Version" -ForegroundColor Cyan
Write-Host "    makeappx: $makeappx"

# --- 1. Build the app (frontend + Tauri exe) unless skipped ------------------
if (-not $SkipAppBuild) {
  if (-not (Get-Command cargo -ErrorAction SilentlyContinue)) {
    throw ("cargo/Rust not found on PATH. Install rustup (https://rustup.rs) + the VS C++ " +
           "Build Tools, then re-run. To package the already-built exe instead, pass -SkipAppBuild.")
  }
  Push-Location $AppDir
  try {
    Write-Host "==> npm run build (frontend)" -ForegroundColor Cyan
    & npm run build
    if ($LASTEXITCODE) { throw "frontend build failed ($LASTEXITCODE)" }

    Write-Host "==> npm run tauri build --no-bundle (release exe)" -ForegroundColor Cyan
    & npm run tauri build -- --no-bundle
    if ($LASTEXITCODE) { throw "tauri build failed ($LASTEXITCODE)" }
  }
  finally { Pop-Location }
}

$builtExe = Join-Path $Release $ExeName
if (-not (Test-Path $builtExe)) {
  throw ("Built exe not found: $builtExe. Run without -SkipAppBuild to build it, " +
         "or confirm the Cargo package name matches `$ExeName.")
}
$exeInfo = Get-Item $builtExe
Write-Host ("    exe: {0} ({1} MB, modified {2})" -f $builtExe, [math]::Round($exeInfo.Length/1MB,1), $exeInfo.LastWriteTime)

# --- 2. Assemble the package layout from the committed template + built exe --
if (Test-Path $Layout) { Remove-Item $Layout -Recurse -Force }
New-Item -ItemType Directory -Path $Layout | Out-Null

Copy-Item (Join-Path $ScriptDir 'Assets')        (Join-Path $Layout 'Assets') -Recurse
Copy-Item (Join-Path $ScriptDir 'priconfig.xml') $Layout
Copy-Item (Join-Path $ScriptDir 'pri.resfiles')  $Layout
Get-ChildItem $ScriptDir -Filter 'resources*.pri' | ForEach-Object { Copy-Item $_.FullName $Layout }
Copy-Item $builtExe (Join-Path $Layout $PkgExe)

# --- 3. Render the manifest with this version (UTF-8, no BOM) ----------------
$manifest = (Get-Content (Join-Path $ScriptDir 'AppxManifest.template.xml') -Raw).Replace('{{VERSION}}', $Version)
[System.IO.File]::WriteAllText(
  (Join-Path $Layout 'AppxManifest.xml'),
  $manifest,
  (New-Object System.Text.UTF8Encoding($false))
)
Write-Host "==> layout ready: $Layout"

# --- 4. Pack the MSIX --------------------------------------------------------
Write-Host "==> makeappx pack -> $MsixName" -ForegroundColor Cyan
& $makeappx pack /o /d $Layout /p $MsixPath
if ($LASTEXITCODE) { throw "makeappx pack failed ($LASTEXITCODE)" }

# --- 5. Optional local signing (Store re-signs; sideload test-install only) --
if ($Sign) {
  $signtool = Find-SdkTool 'signtool.exe'
  if (-not $CertPath) { $CertPath = Join-Path $OutDir 'MuhammadAbubakarSiddique.Maxee_cert.pfx' }
  if (-not (Test-Path $CertPath)) { throw "Signing cert not found: $CertPath (pass -CertPath)." }
  $signArgs = @('sign', '/fd', 'SHA256', '/a', '/f', $CertPath)
  if ($CertPassword) { $signArgs += @('/p', $CertPassword) }
  $signArgs += $MsixPath
  Write-Host "==> signtool sign (local test-install only)" -ForegroundColor Cyan
  & $signtool @signArgs
  if ($LASTEXITCODE) { throw "signtool sign failed ($LASTEXITCODE)" }
}

Write-Host ""
Write-Host "DONE  ->  $MsixPath" -ForegroundColor Green
Write-Host ""
Write-Host "Upload this .msix to Partner Center as a new submission for the existing app"
Write-Host "(store listing: https://apps.microsoft.com/detail/9pfnf12xmp04)."
Write-Host "The Store re-signs it. It must keep:"
Write-Host "  Identity Name : MuhammadAbubakarSiddique.Maxee"
Write-Host "  Publisher     : CN=5E87CE74-7FFF-42A6-A39C-B92A1D2881BF"
Write-Host "  Version       : $Version  (must be greater than the previously published version)"
