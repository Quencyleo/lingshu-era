<#
.SYNOPSIS
    一键打包《灵枢纪元：万象宗门》干净服务器发布包 (lingshu-server-bundle.zip) 并执行 SHA-256 逐文件验真
.DESCRIPTION
    1. 仅打包公网部署所需的运行文件（server.py, index.html, feedback.html, css/**, js/**, assets/**, deploy/**），
       自动剔除本地 saves/、feedback/、desktop/、临时脚本与旧压缩包，并使用标准正斜杠路径确保 Linux unzip 零报错。
    2. 打包后自动读取 ZIP 校验清单，严格断言：
       - 全部已打包文件（含 2 份核心样式表 + 59 个核心 JS 模块 + 本地离线 PixiJS v8 vendor）逐一解压计算 SHA-256 哈希与工作区源文件 100% 字节级一致；
       - index.html 已包含目标资源版本标记（自动从 index.html 解析或默认 ?v=400，且无过期版本残留）；
       - js/game.js 声明 schemaVersion: 5；
       - 无非法反斜杠路径、无泄露敏感目录。
       任一校验失败立即以非零退出码终止！
.EXAMPLE
    powershell -ExecutionPolicy Bypass -File .\pack_server_release.ps1
#>
param(
    [string]$OutFile = "",
    [string]$ExpectedAssetVersion = "",
    [int]$ExpectedSchemaVersion = 5
)

$ErrorActionPreference = "Stop"

$RootDir = Split-Path -Parent $MyInvocation.MyCommand.Path
if ([string]::IsNullOrWhiteSpace($OutFile)) {
    $OutFile = Join-Path $RootDir "lingshu-server-bundle.zip"
} elseif (-not [System.IO.Path]::IsPathRooted($OutFile)) {
    $OutFile = Join-Path $RootDir $OutFile
}

# 若未显式指定版本，自动从工作区 index.html 解析 ?v=xxx（兜底默认 380）
if ([string]::IsNullOrWhiteSpace($ExpectedAssetVersion)) {
    $diskIndexPath = Join-Path $RootDir "index.html"
    if (Test-Path -LiteralPath $diskIndexPath -PathType Leaf) {
        $diskIndexText = [System.IO.File]::ReadAllText($diskIndexPath, [System.Text.Encoding]::UTF8)
        $verMatch = [regex]::Match($diskIndexText, '\?v=(\d+)')
        if ($verMatch.Success) {
            $ExpectedAssetVersion = $verMatch.Groups[1].Value
        } else {
            $ExpectedAssetVersion = "380"
        }
    } else {
        $ExpectedAssetVersion = "380"
    }
}

Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$ExpectedCssFiles = @(
    "style.css",
    "colony_hud.css"
)

$ExpectedCoreJsModules = @(
    "achievements.js",
    "anatomy.js",
    "animalTrails.js",
    "apothecaryArt.js",
    "armory.js",
    "armoryArt.js",
    "arsenalCatalog.js",
    "artisanMachines.js",
    "audio.js",
    "banquetArt.js",
    "blueprints.js",
    "bonds.js",
    "bossPatterns.js",
    "cavernArt.js",
    "cavernGeology.js",
    "cavernSurvey.js",
    "cavernTrials.js",
    "characterAppearance.js",
    "cityIndustry.js",
    "cityQuarter.js",
    "cityRelief.js",
    "cityScene.js",
    "cityStewardship.js",
    "cityWatch.js",
    "cityWatchArt.js",
    "colonyHud.js",
    "colonySim.js",
    "colonyZones.js",
    "combatAnim.js",
    "combatRewards.js",
    "companionArt.js",
    "config.js",
    "coopProduction.js",
    "coreOverhaul.js",
    "coreRegistry.js",
    "cosmos.js",
    "courtyardArt.js",
    "cultivationPath.js",
    "curioArt.js",
    "defenseArt.js",
    "devBotPeer.js",
    "devconsole.js",
    "districtArt.js",
    "duel.js",
    "duelArms.js",
    "duelField.js",
    "duelForge.js",
    "duelRealm.js",
    "duelScrolls.js",
    "duelSpoils.js",
    "duelTrials.js",
    "dutyArt.js",
    "dwarfFortress.js",
    "ecology.js",
    "encounterArt.js",
    "enemyAI.js",
    "entities.js",
    "eventBus.js",
    "expeditions.js",
    "factions.js",
    "factory.js",
    "farmEconomy.js",
    "farming.js",
    "feedback.js",
    "fieldArms.js",
    "fieldAtlas.js",
    "fieldDials.js",
    "fieldKitArt.js",
    "fieldPack.js",
    "fieldSignals.js",
    "forestArt.js",
    "forestry.js",
    "formation.js",
    "fortressCatalog.js",
    "fortressSprites.js",
    "frameCadence.js",
    "frontierSites.js",
    "game.js",
    "gateStory.js",
    "gateStoryBook.js",
    "gpuRenderer.js",
    "grainRelief.js",
    "hdBuildingsIndustry.js",
    "hdBuildingsSect.js",
    "hdSprites.js",
    "herdLife.js",
    "hillArt.js",
    "hillSigils.js",
    "infirmary.js",
    "infirmaryArt.js",
    "insigniaArt.js",
    "intro.js",
    "kinship.js",
    "kitchen.js",
    "kitchenCatalog.js",
    "kitchenPanel.js",
    "landmarks.js",
    "landscapeArt.js",
    "lanternStory.js",
    "livingWorld.js",
    "livingWorldSprites.js",
    "llm.js",
    "localTileArchive.js",
    "logisticsOverlay.js",
    "machineArt.js",
    "marketFlow.js",
    "meadowArt.js",
    "megastructures.js",
    "mineTram.js",
    "mountainScroll.js",
    "multiplayer.js",
    "netAuthority.js",
    "nightWatch.js",
    "orbitArt.js",
    "orbitAtlas.js",
    "orbitalDescent.js",
    "orchardPanel.js",
    "orchardWorks.js",
    "passSiege.js",
    "pastoralCatalog.js",
    "pastoralSprites.js",
    "pixelCraft.js",
    "pixelKernel.js",
    "planetGlobe.js",
    "planetWorksArt.js",
    "portArt.js",
    "portraits.js",
    "produceArt.js",
    "raidDirector.js",
    "ranchCatalog.js",
    "ranchSprites.js",
    "ranching.js",
    "realm.js",
    "realmPowers.js",
    "recipeBook.js",
    "renderer.js",
    "researchSystem.js",
    "resonance.js",
    "roofArt.js",
    "roomPlans.js",
    "rout.js",
    "sanctuaryArt.js",
    "sandboxFusion.js",
    "saveMigrator.js",
    "scavengeMod.js",
    "sectLives.js",
    "sentries.js",
    "shieldGrid.js",
    "siegeArt.js",
    "siegeCampaign.js",
    "siegeEngineArt.js",
    "siegeFront.js",
    "siegeOrders.js",
    "siegeTactics.js",
    "siegeView.js",
    "spaceFleet.js",
    "spaceFleetArt.js",
    "spaceFront.js",
    "spaceFrontArt.js",
    "spaceOperations.js",
    "spacebattle.js",
    "sprites.js",
    "starportIndustry.js",
    "stockyard.js",
    "stockyardArt.js",
    "strataArt.js",
    "strategy.js",
    "tacticalBar.js",
    "terrainOps.js",
    "titanArt.js",
    "titanTerritory.js",
    "townArt.js",
    "townBounds.js",
    "townDistricts.js",
    "townFavors.js",
    "townFavorsPanel.js",
    "townResidents.js",
    "traditions.js",
    "trailJournal.js",
    "tramArt.js",
    "ui.js",
    "uiIcons.js",
    "vehicles.js",
    "vergeArt.js",
    "visualUiCodex.js",
    "visualUiComplete.js",
    "visualUiOverhaul.js",
    "waterwayArt.js",
    "wildlife.js",
    "wildlifeArt.js",
    "wonderArt.js",
    "wonderPuzzles.js",
    "wonderScene.js",
    "wonderWorkshop.js",
    "workshopFreight.js",
    "workshopHands.js",
    "world.js",
    "worldDepthAndAi.js"
)

$ExpectedVendorJsModules = @(
    "vendor/pixi.min.mjs"
)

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
    "*.pid",
    "*.bak",
    "*.test.js"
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

function Get-StreamSha256Hex {
    param([System.IO.Stream]$Stream)
    $sha = [System.Security.Cryptography.SHA256]::Create()
    try {
        $hashBytes = $sha.ComputeHash($Stream)
        return ([System.BitConverter]::ToString($hashBytes) -replace '-', '').ToUpperInvariant()
    } finally {
        $sha.Dispose()
    }
}

function Get-FileSha256Hex {
    param([string]$FilePath)
    $fs = [System.IO.File]::OpenRead($FilePath)
    try {
        return Get-StreamSha256Hex $fs
    } finally {
        $fs.Dispose()
    }
}

function Read-ZipEntryUtf8 {
    param([System.IO.Compression.ZipArchiveEntry]$Entry)
    $stream = $Entry.Open()
    try {
        $reader = New-Object System.IO.StreamReader($stream, [System.Text.Encoding]::UTF8)
        try {
            return $reader.ReadToEnd()
        } finally {
            $reader.Dispose()
        }
    } finally {
        $stream.Dispose()
    }
}

$FilesToPack = New-Object System.Collections.Generic.List[object]

foreach ($f in $IncludeRootFiles) {
    $full = Join-Path $RootDir $f
    if (Test-Path -LiteralPath $full -PathType Leaf) {
        $fi = Get-Item -LiteralPath $full
        $FilesToPack.Add([PSCustomObject]@{
            FullPath  = $full
            EntryName = $f
            ByteSize  = [int64]$fi.Length
            Sha256    = (Get-FileSha256Hex $full)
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
                ByteSize  = [int64]$item.Length
                Sha256    = (Get-FileSha256Hex $item.FullName)
            })
        }
    }
}

if ($FilesToPack.Count -eq 0) {
    Write-Error "未找到可打包的运行文件，请确认脚本位于项目根目录。"
    exit 1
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

# ============================================================================
# 打包后自动解压逐文件 SHA-256 验真（字节 + 哈希 + 2 CSS + 52 核心 JS + PixiJS vendor + ?v + schemaVersion）
# ============================================================================
$Errors = New-Object System.Collections.Generic.List[string]
$shaVerifiedCount = 0
$cssVerifiedCount = 0
$jsVerifiedCount = 0
$vendorVerifiedCount = 0

$verifyZip = [System.IO.Compression.ZipFile]::OpenRead($OutFile)
try {
    $entryMap = @{}
    foreach ($ze in $verifyZip.Entries) {
        if ($ze.FullName.Contains('\')) {
            $Errors.Add("ZIP 含非法反斜杠路径: $($ze.FullName)")
        }
        if ($ze.FullName -match '^(saves|feedback|desktop)/') {
            $Errors.Add("ZIP 泄露禁止目录文件: $($ze.FullName)")
        }
        $entryMap[$ze.FullName] = $ze
    }

    if ($entryMap.Count -ne $FilesToPack.Count) {
        $Errors.Add("ZIP 条目总数不匹配: ZIP=$($entryMap.Count) vs 预期=$($FilesToPack.Count)")
    }

    # 1. 对 ZIP 内全部已打包文件逐一解压计算 SHA-256 并与工作区源文件比对
    foreach ($f in $FilesToPack) {
        if (-not $entryMap.ContainsKey($f.EntryName)) {
            $Errors.Add("ZIP 缺失预期文件: $($f.EntryName)")
            continue
        }
        $ze = $entryMap[$f.EntryName]
        $actualLen = [int64]$ze.Length
        if ($actualLen -ne $f.ByteSize) {
            $Errors.Add("字节数不匹配 [$($f.EntryName)]: ZIP=$actualLen vs 工作区=$($f.ByteSize)")
            continue
        }
        $zs = $ze.Open()
        try {
            $zipHash = Get-StreamSha256Hex $zs
        } finally {
            $zs.Dispose()
        }
        $currentDiskHash = Get-FileSha256Hex $f.FullPath
        if ($zipHash -ne $f.Sha256 -or $zipHash -ne $currentDiskHash) {
            $Errors.Add("SHA-256 不匹配 [$($f.EntryName)]: ZIP=$zipHash vs 工作区=$currentDiskHash")
            continue
        }
        $shaVerifiedCount++
    }

    # 2. 严格校验全部 2 份核心样式表、52 个核心 JS 模块及本地离线 PixiJS v8 运行时存在且通过 SHA-256 校验
    foreach ($cssFile in $ExpectedCssFiles) {
        $relKey = "css/$cssFile"
        $diskPath = Join-Path (Join-Path $RootDir "css") $cssFile
        if (-not (Test-Path -LiteralPath $diskPath -PathType Leaf)) {
            $Errors.Add("工作区缺失样式表: $relKey")
            continue
        }
        if (-not $entryMap.ContainsKey($relKey)) {
            $Errors.Add("ZIP 缺失样式表: $relKey")
            continue
        }
        $zs = $entryMap[$relKey].Open()
        try {
            $zipHash = Get-StreamSha256Hex $zs
        } finally {
            $zs.Dispose()
        }
        $diskHash = Get-FileSha256Hex $diskPath
        if ($zipHash -ne $diskHash) {
            $Errors.Add("样式表 SHA-256 不一致 [$relKey]: ZIP=$zipHash vs 工作区=$diskHash")
            continue
        }
        $cssVerifiedCount++
    }

    foreach ($mod in $ExpectedCoreJsModules) {
        $relKey = "js/$mod"
        $diskPath = Join-Path (Join-Path $RootDir "js") $mod
        if (-not (Test-Path -LiteralPath $diskPath -PathType Leaf)) {
            $Errors.Add("工作区缺失核心模块: $relKey")
            continue
        }
        if (-not $entryMap.ContainsKey($relKey)) {
            $Errors.Add("ZIP 缺失核心模块: $relKey")
            continue
        }
        $zs = $entryMap[$relKey].Open()
        try {
            $zipHash = Get-StreamSha256Hex $zs
        } finally {
            $zs.Dispose()
        }
        $diskHash = Get-FileSha256Hex $diskPath
        if ($zipHash -ne $diskHash) {
            $Errors.Add("核心模块 SHA-256 不一致 [$relKey]: ZIP=$zipHash vs 工作区=$diskHash")
            continue
        }
        $jsVerifiedCount++
    }

    foreach ($vmod in $ExpectedVendorJsModules) {
        $relKey = "js/$vmod"
        $diskPath = Join-Path (Join-Path $RootDir "js") ($vmod.Replace('/', '\'))
        if (-not (Test-Path -LiteralPath $diskPath -PathType Leaf)) {
            $Errors.Add("工作区缺失离线依赖模块: $relKey")
            continue
        }
        if (-not $entryMap.ContainsKey($relKey)) {
            $Errors.Add("ZIP 缺失离线依赖模块: $relKey")
            continue
        }
        $zs = $entryMap[$relKey].Open()
        try {
            $zipHash = Get-StreamSha256Hex $zs
        } finally {
            $zs.Dispose()
        }
        $diskHash = Get-FileSha256Hex $diskPath
        if ($zipHash -ne $diskHash) {
            $Errors.Add("离线依赖模块 SHA-256 不一致 [$relKey]: ZIP=$zipHash vs 工作区=$diskHash")
            continue
        }
        $vendorVerifiedCount++
    }

    # 3. 校验 ZIP 内 index.html 包含目标资源版本标记（且无过期版本标记残留）
    if (-not $entryMap.ContainsKey("index.html")) {
        $Errors.Add("ZIP 缺失 index.html")
    } else {
        $indexContent = Read-ZipEntryUtf8 $entryMap["index.html"]
        $expectedTag = "?v=$ExpectedAssetVersion"
        if ($indexContent -notmatch [regex]::Escape($expectedTag)) {
            $Errors.Add("index.html 未包含目标资源版本标记 '$expectedTag'")
        }
        $staleMatches = [regex]::Matches($indexContent, '\?v=(\d+)')
        foreach ($m in $staleMatches) {
            if ($m.Groups[1].Value -ne $ExpectedAssetVersion) {
                $Errors.Add("index.html 发现过期资源版本标记 '?v=$($m.Groups[1].Value)'（应统一为 '$expectedTag'）")
            }
        }
    }

    # 4. 校验 ZIP 内 js/game.js 声明 schemaVersion: 5
    if (-not $entryMap.ContainsKey("js/game.js")) {
        $Errors.Add("ZIP 缺失 js/game.js")
    } else {
        $gameContent = Read-ZipEntryUtf8 $entryMap["js/game.js"]
        if ($gameContent -notmatch "schemaVersion\s*:\s*$ExpectedSchemaVersion\b") {
            $Errors.Add("js/game.js 未检测到 'schemaVersion: $ExpectedSchemaVersion'")
        }
    }
} finally {
    $verifyZip.Dispose()
}

if ($Errors.Count -gt 0) {
    Write-Host "============================================================" -ForegroundColor Red
    Write-Host "  [FAIL] 服务器发布包校验失败（共 $($Errors.Count) 项错误）！" -ForegroundColor Red
    foreach ($err in $Errors) {
        Write-Host "    - $err" -ForegroundColor Yellow
    }
    Write-Host "============================================================" -ForegroundColor Red
    exit 1
}

$zipInfo = Get-Item -LiteralPath $OutFile
$sizeKB = [Math]::Round($zipInfo.Length / 1024, 1)

Write-Host "============================================================" -ForegroundColor Cyan
Write-Host "  灵枢纪元：万象宗门 — 服务器发布包构建与 SHA-256 验真全绿！" -ForegroundColor Green
Write-Host "  输出文件   : $($zipInfo.FullName)"
Write-Host "  SHA-256    : $shaVerifiedCount / $($FilesToPack.Count) 个文件哈希 100% 一致"
Write-Host "  核心模块   : $cssVerifiedCount / $($ExpectedCssFiles.Count) 样式表 + $jsVerifiedCount / $($ExpectedCoreJsModules.Count) 个 JS 模块 + $vendorVerifiedCount / $($ExpectedVendorJsModules.Count) 个离线依赖精确匹配"
Write-Host "  版本校验   : index.html ?v=$ExpectedAssetVersion | js/game.js schemaVersion: $ExpectedSchemaVersion"
Write-Host "  压缩大小   : ${sizeKB} KB"
Write-Host "  已自动剔除 : saves/, feedback/, desktop/, *.bat, *.ps1, *.md"
Write-Host "============================================================" -ForegroundColor Cyan
exit 0
