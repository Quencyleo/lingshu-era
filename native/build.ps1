[CmdletBinding()]
param([switch]$Offline,[switch]$WindowCheck,[switch]$Courtyard,[switch]$Shipyard,[switch]$Voyage,[switch]$Horizon)
$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
try {
    $env:DOTNET_CLI_HOME = Join-Path $PSScriptRoot '.dotnet'
    $env:NUGET_PACKAGES = Join-Path $PSScriptRoot '.dotnet\packages'
    $env:DOTNET_CLI_TELEMETRY_OPTOUT='1'
    $env:DOTNET_NOLOGO='1'
    New-Item -ItemType Directory -Path qa -Force | Out-Null
    function Step([string]$name,[string]$exe,[string[]]$params) {
        $file=Join-Path $PSScriptRoot "qa\$name.log"
        "$exe $params" | Tee-Object -FilePath $file
        & $exe @params 2>&1 | Tee-Object -FilePath $file -Append
        $code=$LASTEXITCODE
        "exit=$code" | Tee-Object -FilePath $file -Append
        if ($code -ne 0) {throw "$name failed with $code"}
    }
    Step 'build' 'dotnet' @('build','LingShu.slnx','-c','Release','-v','minimal')
    Step 'trial' 'dotnet' @('checks\Trial\bin\Release\net10.0\Trial.dll','sample\Spring\bin\Release\net10.0\Spring.dll')
    $target = if ($Horizon) {'out\horizon'} elseif ($Voyage) {'out\voyage'} elseif ($Shipyard) {'out\shipyard'} elseif ($Courtyard) {'out\courtyard'} else {'out\win-x64'}
    $flags=@('publish','src\LingShu.Desktop\LingShu.Desktop.csproj','-c','Release','-r','win-x64','--self-contained','true',
      '-p:PublishSingleFile=true','-p:IncludeNativeLibrariesForSelfExtract=true','-p:EnableCompressionInSingleFile=true',
      '-p:DebugType=None','-o',$target,'-v','minimal')
    if (!$Offline) {$flags+='-p:RestoreSources=https://api.nuget.org/v3/index.json'}
    Step 'publish' 'dotnet' $flags
    $exe=Join-Path (Join-Path $PSScriptRoot $target) 'LingShu.exe'
    if ($Shipyard) {Copy-Item -LiteralPath 'tools\shipyard.cmd' -Destination $target}
    if ($Courtyard) {Copy-Item -LiteralPath 'tools\showcase.cmd' -Destination $target}
    Step 'offscreen' $exe @('--smoke','qa')
    if ($WindowCheck) {Step 'window' $exe @('--window-check','qa')}
    Get-FileHash -Algorithm SHA256 -LiteralPath $exe | Format-List | Tee-Object -FilePath qa\release.sha256
} finally { Pop-Location }
