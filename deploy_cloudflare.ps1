param(
    [string]$ProjectName = "lingshu-era",
    [switch]$SkipDeploy
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$CfRoot = Join-Path $Root "cloudflare_deploy"
$PublicDir = Join-Path $CfRoot "public"
$FuncDir = Join-Path $CfRoot "functions\api"
$NodeBin = "$env:USERPROFILE\.local\nodejs\node-v22.24.0-win-x64"
if (Test-Path $NodeBin) { $env:Path = "$NodeBin;$env:Path" }

$Utf8NoBom = New-Object System.Text.UTF8Encoding($false)

Write-Host "=== 1. Building clean Cloudflare Pages project at $CfRoot ==="
if (Test-Path $CfRoot) { Remove-Item $CfRoot -Recurse -Force }
New-Item -ItemType Directory -Force -Path (Join-Path $PublicDir "css") | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $PublicDir "js") | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $PublicDir "js\vendor") | Out-Null
New-Item -ItemType Directory -Force -Path $FuncDir | Out-Null

# Copy exact runtime assets (index.html + style.css + colony_hud.css + all 59 core JS + js/vendor/pixi.min.mjs + favicon.ico)
Copy-Item (Join-Path $Root "index.html") (Join-Path $PublicDir "index.html") -Force
Copy-Item (Join-Path $Root "css\style.css") (Join-Path $PublicDir "css\style.css") -Force
Copy-Item (Join-Path $Root "css\colony_hud.css") (Join-Path $PublicDir "css\colony_hud.css") -Force
if (Test-Path (Join-Path $Root "desktop\build\icon.ico")) {
    Copy-Item (Join-Path $Root "desktop\build\icon.ico") (Join-Path $PublicDir "favicon.ico") -Force
}

$CoreJs = @(
    "achievements.js","anatomy.js","animalTrails.js","apothecaryArt.js","armory.js","armoryArt.js","arsenalCatalog.js","artisanMachines.js","audio.js",
    "banquetArt.js","blueprints.js","bonds.js","bossPatterns.js","cavernArt.js","cavernGeology.js","cavernSurvey.js","cavernTrials.js","characterAppearance.js",
    "cityIndustry.js","cityQuarter.js","cityRelief.js","cityScene.js","cityStewardship.js","cityWatch.js","cityWatchArt.js","colonyHud.js","colonySim.js",
    "colonyZones.js","combatAnim.js","combatRewards.js","companionArt.js","config.js","coopProduction.js","coreOverhaul.js","coreRegistry.js","cosmos.js",
    "courtyardArt.js","cultivationPath.js","curioArt.js","defenseArt.js","devBotPeer.js","devconsole.js","districtArt.js","duel.js","duelArms.js",
    "duelField.js","duelForge.js","duelRealm.js","duelScrolls.js","duelSpoils.js","duelTrials.js","dutyArt.js","dwarfFortress.js","ecology.js",
    "encounterArt.js","enemyAI.js","entities.js","eventBus.js","expeditions.js","factions.js","factory.js","farmEconomy.js","farming.js",
    "feedback.js","fieldArms.js","fieldAtlas.js","fieldDials.js","fieldKitArt.js","fieldPack.js","fieldSignals.js","forestArt.js","forestry.js",
    "formation.js","fortressCatalog.js","fortressSprites.js","frameCadence.js","frontierSites.js","game.js","gateStory.js","gateStoryBook.js","gpuRenderer.js",
    "grainRelief.js","hdBuildingsIndustry.js","hdBuildingsSect.js","hdSprites.js","herdLife.js","hillArt.js","hillSigils.js","infirmary.js","infirmaryArt.js",
    "insigniaArt.js","intro.js","kinship.js","kitchen.js","kitchenCatalog.js","kitchenPanel.js","landmarks.js","landscapeArt.js","lanternStory.js",
    "livingWorld.js","livingWorldSprites.js","llm.js","localTileArchive.js","logisticsOverlay.js","machineArt.js","marketFlow.js","meadowArt.js","megastructures.js",
    "mineTram.js","mountainScroll.js","multiplayer.js","netAuthority.js","nightWatch.js","orbitArt.js","orbitAtlas.js","orbitalDescent.js","orchardPanel.js",
    "orchardWorks.js","passSiege.js","pastoralCatalog.js","pastoralSprites.js","pixelCraft.js","pixelKernel.js","planetGlobe.js","planetWorksArt.js","portArt.js",
    "portraits.js","produceArt.js","raidDirector.js","ranchCatalog.js","ranchSprites.js","ranching.js","realm.js","realmPowers.js","recipeBook.js",
    "renderer.js","researchSystem.js","resonance.js","roofArt.js","roomPlans.js","rout.js","sanctuaryArt.js","sandboxFusion.js","saveMigrator.js",
    "scavengeMod.js","sectLives.js","sentries.js","shieldGrid.js","siegeArt.js","siegeCampaign.js","siegeEngineArt.js","siegeFront.js","siegeOrders.js",
    "siegeTactics.js","siegeView.js","spaceFleet.js","spaceFleetArt.js","spaceFront.js","spaceFrontArt.js","spaceOperations.js","spacebattle.js","sprites.js",
    "starportIndustry.js","stockyard.js","stockyardArt.js","strataArt.js","strategy.js","tacticalBar.js","terrainOps.js","titanArt.js","titanTerritory.js",
    "townArt.js","townBounds.js","townDistricts.js","townFavors.js","townFavorsPanel.js","townResidents.js","traditions.js","trailJournal.js","tramArt.js",
    "ui.js","uiIcons.js","vehicles.js","vergeArt.js","visualUiCodex.js","visualUiComplete.js","visualUiOverhaul.js","waterwayArt.js","wildlife.js",
    "wildlifeArt.js","wonderArt.js","wonderPuzzles.js","wonderScene.js","wonderWorkshop.js","workshopFreight.js","workshopHands.js","world.js","worldDepthAndAi.js"
)
foreach ($f in $CoreJs) {
    $src = Join-Path $Root "js\$f"
    if (-not (Test-Path $src)) { throw "Missing core JS module: $src" }
    Copy-Item $src (Join-Path $PublicDir "js\$f") -Force
}

$VendorJs = @(
    "vendor\pixi.min.mjs"
)
foreach ($vf in $VendorJs) {
    $src = Join-Path $Root "js\$vf"
    if (-not (Test-Path $src)) { throw "Missing vendor JS module: $src" }
    Copy-Item $src (Join-Path $PublicDir "js\$vf") -Force
}

# Write _headers (UTF-8 no BOM) for optimal Cloudflare CDN caching & security
$HeadersContent = @"
/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin

/index.html
  Cache-Control: public, max-age=60, must-revalidate

/js/*
  Cache-Control: no-cache, must-revalidate

/js/vendor/*.mjs
  Content-Type: application/javascript; charset=utf-8
  Cache-Control: public, max-age=604800, immutable

/css/*
  Cache-Control: no-cache, must-revalidate
"@
[System.IO.File]::WriteAllText((Join-Path $PublicDir "_headers"), $HeadersContent, $Utf8NoBom)

# Write Cloudflare Pages Function to cleanly handle /api/* without 404 console noise
$FuncContent = @"
export async function onRequest(context) {
  const { request, params } = context;
  const rawPath = Array.isArray(params.path) ? params.path.join('/') : (params.path || '');
  const method = request.method.toUpperCase();
  const json = (obj, status = 200) =>
    new Response(JSON.stringify(obj), {
      status,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    });

  if (rawPath === 'health' && method === 'GET') {
    return json({ ok: true, mode: 'cloudflare-pages', version: '6.2.4', coreJsCount: 198, vendorJsCount: 1, schemaVersion: 5, storage: 'browser-localStorage' });
  }
  if (rawPath === 'saves' && method === 'GET') {
    return json({ ok: true, slots: [], staticHost: true });
  }
  if (rawPath.startsWith('load/') && method === 'GET') {
    return json({ ok: false, notFound: true, staticHost: true }, 200);
  }
  if (rawPath === 'save' && method === 'POST') {
    return json({ ok: true, localSaved: false, staticHost: true, message: 'Saved in browser localStorage' });
  }
  if ((rawPath.startsWith('delete/') || rawPath === 'delete' || rawPath.startsWith('saves/')) && (method === 'DELETE' || method === 'POST')) {
    return json({ ok: true, deleted: true, staticHost: true });
  }
  if (rawPath === 'feedback' && method === 'POST') {
    const storage = context.env?.FEEDBACK;
    if (typeof storage?.put !== 'function') {
      return json({ ok: false, staticHost: true, error: '反馈存储未配置，请复制报告。' }, 501);
    }
    if (Number(request.headers.get('content-length')) > 32768) return json({ ok: false, error: '反馈过长' }, 413);
    let data;
    try {
      const bytes = await request.arrayBuffer();
      if (bytes.byteLength > 32768) return json({ ok: false, error: '反馈过长' }, 413);
      data = JSON.parse(new TextDecoder().decode(bytes));
    } catch {
      return json({ ok: false, error: '反馈格式错误' }, 400);
    }
    const content = typeof data?.content === 'string' ? data.content.trim() : '';
    if (!content || content.length > 4000) return json({ ok: false, error: '请填写 1 到 4000 字的反馈' }, 400);
    const id = 'cf-' + crypto.randomUUID();
    const record = {
      id, content, time: new Date().toISOString(), nickname: String(data.nickname || '').slice(0, 32),
      category: String(data.category || 'gameplay').slice(0, 32), contact: String(data.contact || '').slice(0, 80),
      rating: Math.max(1, Math.min(5, Math.floor(Number(data.rating) || 5))),
      snapshot: data.snapshot && typeof data.snapshot === 'object' ? data.snapshot : {},
    };
    try {
      await storage.put('feedback:' + id, JSON.stringify(record));
    } catch {
      return json({ ok: false, error: '反馈保存失败，请复制报告或稍后重试。' }, 503);
    }
    return json({ ok: true, persisted: true, id });
  }
  if (rawPath === 'dev/auth') return json({ ok: false, error: 'disabled' }, 403);
  if (rawPath === 'llm') {
    return json({ ok: false, error: 'llm_disabled_on_public_host' }, 403);
  }
  return json({ ok: false, error: 'not_found' }, 404);
}
"@
[System.IO.File]::WriteAllText((Join-Path $FuncDir "[[path]].js"), $FuncContent, $Utf8NoBom)

Write-Host "[OK] Cloudflare Pages project ready: 198/198 JS modules + js/vendor/pixi.min.mjs + favicon.ico + _headers + Pages Function!"
if ($SkipDeploy) { exit 0 }

Set-Location $CfRoot
Write-Host "=== 2. Creating/checking Cloudflare Pages project '$ProjectName' ==="
$prevEap = $ErrorActionPreference
$ErrorActionPreference = "Continue"
wrangler pages project create $ProjectName --production-branch main 2>&1 | Out-Null
$ErrorActionPreference = $prevEap
Write-Host "=== 3. Deploying to Cloudflare Pages '$ProjectName' ==="
wrangler pages deploy public --project-name $ProjectName --branch main --commit-dirty=true
if ($LASTEXITCODE -ne 0) { throw "wrangler pages deploy failed" }
