<#
.SYNOPSIS
    一键打包《灵枢纪元：万象宗门》干净服务器发布包 (lingshu-server-bundle.zip)
.DESCRIPTION
    仅打包公网部署所需的运行文件（server.py, index.html, feedback.html, css/**, js/**, assets/**, deploy/**），
    自动剔除本地 saves/、feedback/、desktop/、临时脚本与旧压缩包，并使用标准正斜杠路径确保 Linux unzip 零报错。
.EXAMPLE
    powershell -ExecutionPolicy Bypass -File .\pack_server_release.ps1
#>
param(
    [string]$OutFile = ""
)

$ErrorActionPreference = "Stop"

$RootDir = Split-Path -Parent $MyInvocation.MyCommand.Path
if ([string]::IsNullOrWhiteSpace($OutFile)) {
    $OutFile = Join-Path $RootDir "lingshu-server-bundle.zip"
} elseif (-not [System.IO.Path]::IsPathRooted($OutFile)) {
    $OutFile = Join-Path $RootDir $OutFile
}

Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$IncludeRootFiles = @(
    "server.py",
    "index.html",
    "feedback.html",
    "favicon.ico"
)

$IncludeDirs = @(
    "css",
    "js",
    "assets",
    "deploy"
)

$ExcludePatterns = @(
    "__pycache__",
    ".DS_Store",
    "Thumbs.db",
    "*.pyc",
    "*.pyo",
    "*.tmp",
    "*.log",
    "*.pid"
)

function Test-ShouldExclude {
    param([string]$RelativePath)
    $segments = $RelativePath -split '[\\/]'
    foreach ($seg in $segments) {
        if ($seg.StartsWith(".") -or $seg -eq "__pycache__") { return $true }
        foreach ($pat in $ExcludePatterns) {
            if ($seg -like $pat) { return $true }
        }
    }
    return $false
}

$FilesToPack = New-Object System.Collections.Generic.List[object]

foreach ($f in $IncludeRootFiles) {
    $full = Join-Path $RootDir $f
    if (Test-Path -LiteralPath $full -PathType Leaf) {
        $FilesToPack.Add([PSCustomObject]@{
            FullPath  = $full
            EntryName = $f
        })
    }
}

foreach ($d in $IncludeDirs) {
    $dirFull = Join-Path $RootDir $d
    if (Test-Path -LiteralPath $dirFull -PathType Container) {
        $items = Get-ChildItem -LiteralPath $dirFull -Recurse -File
        foreach ($item in $items) {
            $rel = $item.FullName.Substring($RootDir.Length).TrimStart('\', '/')
            if (Test-ShouldExclude $rel) { continue }
            $entry = $rel.Replace('\', '/')
            $FilesToPack.Add([PSCustomObject]@{
                FullPath  = $item.FullName
                EntryName = $entry
            })
        }
    }
}

if ($FilesToPack.Count -eq 0) {
    throw "未找到可打包的运行文件，请确认脚本位于项目根目录。"
}

if (Test-Path -LiteralPath $OutFile) {
    Remove-Item -LiteralPath $OutFile -Force
}

$zip = [System.IO.Compression.ZipFile]::Open($OutFile, [System.IO.Compression.ZipArchiveMode]::Create)
try {
    foreach ($entry in $FilesToPack) {
        [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile(
            $zip,
            $entry.FullPath,
            $entry.EntryName,
            [System.IO.Compression.CompressionLevel]::Optimal
        ) | Out-Null
    }
} finally {
    $zip.Dispose()
}

$zipInfo = Get-Item -LiteralPath $OutFile
$sizeKB = [Math]::Round($zipInfo.Length / 1024, 1)

Write-Host "============================================================" -ForegroundColor Cyan
Write-Host "  灵枢纪元：万象宗门 — 服务器发布包构建完成！" -ForegroundColor Green
Write-Host "  输出文件 : $($zipInfo.FullName)"
Write-Host "  文件总数 : $($FilesToPack.Count) 个"
Write-Host "  压缩大小 : ${sizeKB} KB"
Write-Host "  已自动剔除: saves/, feedback/, desktop/, *.bat, *.ps1, *.md"
Write-Host "============================================================" -ForegroundColor Cyan
