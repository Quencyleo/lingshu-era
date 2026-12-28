# Build a local-only player. Never bundle saves, git data or test captures.
[CmdletBinding()]
param([Parameter(Mandatory=$true)][string]$Destination)
$ErrorActionPreference='Stop'
$base = (Resolve-Path -LiteralPath "$PSScriptRoot\..\..").Path
$player = Join-Path $base 'unity\Build\Windows'
if (!(Test-Path -LiteralPath "$player\LingShu.exe")) { throw 'Build the player first.' }
if (Test-Path -LiteralPath $Destination) { throw 'Choose a new output directory; no upgrade in place.' }
$null = Get-Command node.exe
$py = (Get-Command python.exe).Source
$out = (New-Item -ItemType Directory -Path $Destination).FullName
Get-ChildItem -LiteralPath $player | ForEach-Object {Copy-Item -LiteralPath $_.FullName -Destination $out -Recurse}
$rt = (New-Item -ItemType Directory -Path "$out\Runtime").FullName
$null = New-Item -ItemType Directory -Path "$rt\native\wanxiang"
foreach ($f in 'index.html','manifest.json','server.py','js','css') {
    Copy-Item -LiteralPath "$base\$f" -Destination $rt -Recurse
}
foreach ($f in 'host.cjs','surface.cjs') {
    Copy-Item -LiteralPath "$PSScriptRoot\$f" -Destination "$rt\native\wanxiang"
}
[IO.File]::WriteAllText("$out\python-path.txt",$py,[Text.UTF8Encoding]::new($false))
function Launcher($name,$mode) {
    $body='@echo off' + "`r`n" + 'start "" /D "%~dp0" "%~dp0LingShu.exe" -force-vulkan -screen-fullscreen 0 -screen-width 1440 -screen-height 900 ' + $mode + "`r`n"
    [IO.File]::WriteAllText((Join-Path $out $name),$body,[Text.Encoding]::ASCII)
}
Launcher '01-继续我的宗门.cmd' '-ls-wanxiang'
Launcher '02-参观已完工双坊.cmd' '-ls-wanxiang -ls-workshops'
Launcher '03-独立新局.cmd' '-ls-wanxiang -ls-new'
Write-Host "Staged $out. Progress is intentionally not included."
