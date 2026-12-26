#Requires -Version 5.1
# Sets up these dotfiles on Windows: checks Developer Mode, checks git, installs Bun if it's
# missing, clones or updates the repo, then runs `dots install`.
#
# Install with (PowerShell 7 or Windows PowerShell 5.1):
#   irm https://raw.githubusercontent.com/RealStr1ke/dotfiles/main/install.ps1 | iex
# From a clone:
#   .\install.ps1 [-Headless | -Interactive] [-DryRun] [-Force] [-Detailed]
#
# Environment:
#   DOTFILES_DIR     where the repo lives (default: ~\.dotfiles)
#   DOTFILES_BRANCH  branch to clone and pull (default: main)
#   BUN_VERSION      optional Bun release to install, e.g. 1.4.5 (default: latest)

[CmdletBinding()]
param(
    [switch]$Headless,
    [switch]$Interactive,
    [switch]$DryRun,
    [switch]$Force,
    [switch]$Detailed
)

$ErrorActionPreference = 'Stop'

$RepoUrl = 'https://github.com/RealStr1ke/dotfiles.git'
$DotfilesDir = if ($env:DOTFILES_DIR) { $env:DOTFILES_DIR } else { Join-Path $HOME '.dotfiles' }
$Branch = if ($env:DOTFILES_BRANCH) { $env:DOTFILES_BRANCH } else { 'main' }
$BunVersion = $env:BUN_VERSION

function Stop-Install([string]$Message) {
    Write-Host "Error: $Message" -ForegroundColor Red
    exit 1
}

function Test-DeveloperMode {
    # Developer Mode lets a normal user create symlinks, which dots needs
    try {
        $value = Get-ItemPropertyValue -Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\AppModelUnlock' -Name 'AllowDevelopmentWithoutDevLicense'
        return ($value -eq 1)
    } catch {
        return $false
    }
}

# ----- options (checked before anything is touched) -----
if ($Headless -and $Interactive) { Stop-Install '-Headless and -Interactive are mutually exclusive' }
$mode = if ($Interactive) { 'interactive' } else { 'headless' }

if ($env:OS -ne 'Windows_NT') { Stop-Install 'this installer is for Windows. Use install.sh on Linux.' }

# ----- Developer Mode -----
if (-not (Test-DeveloperMode)) {
    $msg = 'Developer Mode is off. Symlinks need it. Turn it on in Settings > System > For developers, then run this again.'
    if ($DryRun) { Write-Host "Warning: $msg (a real run will stop until it's on)" -ForegroundColor Yellow }
    else { Stop-Install $msg }
}

# ----- git -----
if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
    Stop-Install 'git is required. Install it first (for example: winget install --id Git.Git -e), then run this again.'
}

# ----- repo -----
if (Test-Path (Join-Path $DotfilesDir '.git')) {
    if ($DryRun) {
        Write-Host "Would update $DotfilesDir (git pull --ff-only, branch $Branch)"
    } else {
        Write-Host "Updating $DotfilesDir..."
        git -C $DotfilesDir pull --ff-only
        if ($LASTEXITCODE -ne 0) { Stop-Install 'git pull failed' }
    }
} elseif (Test-Path $DotfilesDir) {
    Stop-Install "$DotfilesDir exists but isn't a git repo. Move it aside, or set DOTFILES_DIR."
} else {
    if ($DryRun) {
        Write-Host "Would clone $RepoUrl (branch $Branch) to $DotfilesDir"
        Write-Host "Nothing to check yet, since the repo isn't here. Run without -DryRun first."
        exit 0
    }
    Write-Host "Cloning $RepoUrl to $DotfilesDir..."
    git clone --branch $Branch $RepoUrl $DotfilesDir
    if ($LASTEXITCODE -ne 0) { Stop-Install 'git clone failed' }
}

$CoreDir = Join-Path $DotfilesDir 'core'

# ----- Bun -----
if (-not (Get-Command bun -ErrorAction SilentlyContinue)) {
    $bunBin = Join-Path $HOME '.bun\bin'
    if ($DryRun) {
        Write-Host "Would install Bun ($(if ($BunVersion) { $BunVersion } else { 'latest' })). Not installed, so the dry run stops here."
        exit 0
    }
    Write-Host "Installing Bun ($(if ($BunVersion) { $BunVersion } else { 'latest' }))..."
    # The installer script isn't checksummed, so this trusts bun.sh over HTTPS.
    $bunArgs = @()
    if ($BunVersion) { $bunArgs = @('-Version', $BunVersion) }
    & ([scriptblock]::Create((Invoke-RestMethod 'https://bun.sh/install.ps1'))) @bunArgs
    $env:Path = "$bunBin;$env:Path"
    if (-not (Get-Command bun -ErrorAction SilentlyContinue)) {
        Stop-Install "Bun installed, but it isn't on PATH. Open a new terminal and run this again."
    }
}

# ----- dependencies -----
$hasModules = Test-Path (Join-Path $CoreDir 'node_modules')
if ($DryRun -and -not $hasModules) {
    Write-Host "Would run bun install in $CoreDir"
    Write-Host "Dependencies aren't installed, so the dots dry run is skipped. Run without -DryRun to install them."
    exit 0
}
if ($DryRun) {
    Write-Host 'Dependencies already installed; skipping bun install on a dry run.'
} else {
    Write-Host 'Installing dependencies...'
    Push-Location $CoreDir
    try { bun install; if ($LASTEXITCODE -ne 0) { Stop-Install 'bun install failed' } }
    finally { Pop-Location }
}

# ----- run dots -----
$dotsArgs = @('install', "--$mode")
if ($DryRun) { $dotsArgs += '--dry-run' }
if ($Force) { $dotsArgs += '--force' }
if ($Detailed) { $dotsArgs += '--verbose' }

Write-Host "Running: bun run main.ts $($dotsArgs -join ' ')"
Push-Location $CoreDir
try {
    bun run main.ts @dotsArgs
    if ($LASTEXITCODE -ne 0) { Stop-Install "dots exited with code $LASTEXITCODE" }
} finally {
    Pop-Location
}
