param(
    [switch]$RunTests = $true,
    [switch]$PackageZip = $true,
    [string]$Version = "0.1.0"
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$distDir = Join-Path $root "dist"
New-Item -ItemType Directory -Force -Path $distDir | Out-Null

if ($RunTests) {
    Write-Host "Running MirageAI Self-Tests..."
    & powershell.exe -Sta -NoProfile -ExecutionPolicy Bypass -File (Join-Path $root "MirageAI.ps1") -SelfTest
    if ($LASTEXITCODE -ne 0) { throw "Self-tests failed with exit code $LASTEXITCODE" }
}

if ($PackageZip) {
    $stageDir = Join-Path $distDir "MirageAI-Portable"
    if (Test-Path $stageDir) { Remove-Item -Recurse -Force $stageDir }
    New-Item -ItemType Directory -Force -Path $stageDir | Out-Null

    Copy-Item (Join-Path $root "MirageAI.vbs") (Join-Path $stageDir "MirageAI.vbs")
    Copy-Item (Join-Path $root "MirageAI.ps1") (Join-Path $stageDir "MirageAI.ps1")
    Copy-Item (Join-Path $root "Install-Desktop-Shortcut.cmd") (Join-Path $stageDir "Install-Desktop-Shortcut.cmd")
    Copy-Item (Join-Path $root "README.md") (Join-Path $stageDir "README.md")
    Copy-Item (Join-Path $root "LICENSE") (Join-Path $stageDir "LICENSE")
    Copy-Item -Recurse (Join-Path $root "src") (Join-Path $stageDir "src")
    Copy-Item -Recurse (Join-Path $root "public") (Join-Path $stageDir "public")

    $zipPath = Join-Path $distDir ("MirageAI-v" + $Version + "-win.zip")
    if (Test-Path $zipPath) { Remove-Item -Force $zipPath }
    Compress-Archive -Path "$stageDir\*" -DestinationPath $zipPath -CompressionLevel Optimal
    Write-Host "Packaged portable ZIP: $zipPath ($((Get-Item $zipPath).Length) bytes)"
}
