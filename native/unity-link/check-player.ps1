[CmdletBinding()]
param([string]$OutputDirectory,[int]$TimeoutSeconds=60,[switch]$ShowGame)
$ErrorActionPreference='Stop'
$root=(Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$exe=Join-Path $root 'unity\Build\Windows\LingShu.exe'
if(!(Test-Path -LiteralPath $exe -PathType Leaf)){throw "Export player first: $exe"}
if(!$OutputDirectory){$OutputDirectory=Join-Path $root ('unity\Logs\check-'+(Get-Date -Format 'yyyyMMdd-HHmmss-fff'))}
if(Test-Path -LiteralPath $OutputDirectory){throw 'Provide a new output directory to keep earlier results intact.'}
$folder=(New-Item -ItemType Directory -Path $OutputDirectory -ErrorAction Stop).FullName
$log=Join-Path $folder 'player.log'
$proof=Join-Path $folder 'unity-play.txt'
$arguments=@('-force-vulkan','-screen-fullscreen','0','-screen-width','1440','-screen-height','900',
    '-logFile',('"'+$log+'"'),'-ls-check',('"'+$folder+'"'))
Get-FileHash -LiteralPath $exe
Write-Output ('check: '+($arguments -join ' '))
$style=if($ShowGame){'Normal'}else{'Hidden'}
$p=Start-Process -FilePath $exe -WorkingDirectory (Split-Path $exe) -ArgumentList $arguments -WindowStyle $style -PassThru
if(!$p.WaitForExit($TimeoutSeconds*1000)){
    throw "Test timed out (PID $($p.Id)). Inspect $log"
}
Write-Output "Exit=$($p.ExitCode)"
if(!(Test-Path $proof)){throw "Missing test log. Inspect $log"}
$lines=Get-Content -Encoding UTF8 -LiteralPath $proof
$lines
if($p.ExitCode -ne 0 -or $lines -match '^FAIL' -or $lines[-1] -ne 'DONE' -or !($lines -match '^PASS Vulkan graphics device')){
    throw "Player check failed. Inspect $log"
}
if(Select-String -Path $log -Quiet -Pattern '(^|\s)\w+Exception:|Shader error|is not supported on this GPU|MissingReferenceException'){
    throw "Runtime error. Inspect $log"
}
foreach($n in 'start','roof','dawn','sky','courier','opened','portrait','side','back','roster','craft','earth','banquet','ward','ship','lunar','port','treaty','plots','construction','gap','rooms','interior','exterior','apothecary','assembly','reverse','breach','finish','products','night-work','night-roofs'){
    $file=Get-Item -LiteralPath (Join-Path $folder ($n+'.png'))
    if($file.Length -lt 4096){throw "Bad capture: $n"}
    Get-FileHash -LiteralPath $file.FullName
}
Write-Output "PASS field check: $folder"
