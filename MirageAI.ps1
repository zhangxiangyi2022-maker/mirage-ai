param(
    [switch]$SelfTest,
    [string]$RenderPreview = ""
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$env:MIRAGEAI_ROOT = $root
$env:MIRAGEAI_PUBLIC_DIR = Join-Path $root "public"

$refs = @(
    "System.dll",
    "System.Core.dll",
    "System.Drawing.dll",
    "System.Windows.Forms.dll",
    "System.Web.Extensions.dll",
    "WindowsBase",
    "PresentationCore",
    "PresentationFramework",
    "System.Xaml"
)

Add-Type -AssemblyName System.Windows.Forms,System.Drawing,System.Web.Extensions,WindowsBase,PresentationCore,PresentationFramework,System.Xaml

$csNames = @(
    "src\Models.cs",
    "src\SettingsStore.cs",
    "src\WallpaperScanner.cs",
    "src\DesktopWindowEngine.cs",
    "src\StageBackdropWindow.cs",
    "src\MirageStudioWindow.cs",
    "src\TrayController.cs",
    "src\SelfTests.cs",
    "src\Program.cs"
)

$paths = @()
foreach ($n in $csNames) {
    $paths += (Join-Path $root $n)
}

Add-Type -Path $paths -ReferencedAssemblies $refs

$cliArgs = New-Object System.Collections.Generic.List[string]
if ($SelfTest) { $cliArgs.Add("--self-test") }
if (-not [string]::IsNullOrEmpty($RenderPreview)) {
    $cliArgs.Add("--render-preview")
    $cliArgs.Add($RenderPreview)
}

try {
    $code = [MirageAI.Program]::Main($cliArgs.ToArray())
    exit $code
} catch {
    $logDir = Join-Path $env:LOCALAPPDATA "MirageAI"
    if (-not (Test-Path $logDir)) { New-Item -ItemType Directory -Force -Path $logDir | Out-Null }
    $msg = "$(Get-Date -Format o)`n$($_.Exception.ToString())"
    Set-Content -Path (Join-Path $logDir "last-error.log") -Value $msg -Encoding UTF8
    if ($SelfTest) { Write-Error $msg }
    exit 1
}
