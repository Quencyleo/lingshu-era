[CmdletBinding()]
param([switch]$Offline,[switch]$Player,[string]$Editor="E:\Unity\Hub\Editor\6000.7.1f1\Editor\Unity.exe")
$ErrorActionPreference='Stop'
$root=(Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
Push-Location $root
try {
    $env:DOTNET_CLI_HOME=Join-Path $root 'native\.dotnet'
    $env:NUGET_PACKAGES=Join-Path $env:DOTNET_CLI_HOME 'packages'
    $env:DOTNET_CLI_TELEMETRY_OPTOUT='1'
    $env:DOTNET_NOLOGO='1'
    $project='native\unity-check\PlayCheck.csproj'
    if(!$Offline){
        dotnet restore $project -s https://api.nuget.org/v3/index.json
        if ($LASTEXITCODE) {throw "Restore failed: $LASTEXITCODE"}
    }
    dotnet build $project --no-restore -c Release
    if ($LASTEXITCODE) {throw "Build failed: $LASTEXITCODE"}
    dotnet native\unity-check\bin\Release\net10.0\PlayCheck.dll
    if ($LASTEXITCODE) {throw "Rules check failed: $LASTEXITCODE"}
    $target=Join-Path $root 'unity\Assets\Plugins\LingShu.World.dll'
    $check=Get-FileHash 'native\unity-check\bin\Release\net10.0\LingShu.World.dll'
    if((Get-FileHash $target).Hash -ne $check.Hash){throw 'DLL does not match check'}
    Write-Output "Tested world $($check.Hash)"
    if($Player) {
        if (!(Test-Path -LiteralPath $Editor)) {throw 'Editor missing; provide -Editor with full path'}
        $projectPath=Join-Path $root 'unity'
        $logDir=Join-Path $projectPath 'Logs'
        New-Item -ItemType Directory -Path $logDir -Force | Out-Null
        $log=Join-Path $logDir 'export.log'
        $argList=@('-batchmode','-quit','-nographics','-projectPath',('"'+$projectPath+'"'),'-executeMethod','LingShu.PlayerTools.MakePlayer.Build','-logFile',('"'+$log+'"'))
        $proc=Start-Process -FilePath $Editor -ArgumentList $argList -WindowStyle Hidden -Wait -PassThru
        if ($proc.ExitCode -ne 0 -or !(Select-String -Path $log -Quiet -Pattern 'FIELD BUILD OK') -or (Select-String -Path $log -Quiet -Pattern 'Shader error in|error CS[0-9]+:')){throw "Player export failed. See $log"}
        Get-FileHash 'unity\Build\Windows\LingShu.exe'
    }
} finally { Pop-Location }
