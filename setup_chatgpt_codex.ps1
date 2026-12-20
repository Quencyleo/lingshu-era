# 灵枢纪元 · 一键配置 ChatGPT Pro (OpenAI 官方 Codex CLI) 协同脚本
# 运行方式：右键“使用 PowerShell 运行”，或在终端执行 .\setup_chatgpt_codex.ps1
$ErrorActionPreference = "Stop"

Write-Host "=================================================" -ForegroundColor Cyan
Write-Host "  配置 OpenAI 官方 Codex CLI（支持 ChatGPT Pro 订阅）" -ForegroundColor Yellow
Write-Host "=================================================" -ForegroundColor Cyan

# 1. 检查 Node.js（顺带也解锁游戏 Steam Electron 打包能力！）
$nodeCmd = Get-Command node -ErrorAction SilentlyContinue
if (-not $nodeCmd) {
    Write-Host "[1/3] 未检测到 Node.js，正在通过 winget 安装 Node.js LTS..." -ForegroundColor Yellow
    winget install OpenJS.NodeJS.LTS --accept-package-agreements --accept-source-agreements
    $env:Path = [System.Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [System.Environment]::GetEnvironmentVariable("Path", "User")
} else {
    Write-Host "[1/3] 已检测到 Node.js: $($nodeCmd.Source)" -ForegroundColor Green
}

# 2. 安装官方 @openai/codex CLI
Write-Host "[2/3] 正在安装 OpenAI 官方 @openai/codex CLI..." -ForegroundColor Yellow
npm install -g @openai/codex

# 3. 弹出浏览器用你的 ChatGPT Pro 账号登录授权
Write-Host "[3/3] 正在启动官方登录，请在浏览器中使用你的 ChatGPT Pro 账号完成授权..." -ForegroundColor Green
codex login

Write-Host ""
Write-Host "✅ 配置完成！现在你可以：" -ForegroundColor Green
Write-Host "  1. 在游戏内 [E] -> 天道与设置 -> 选择「本机 Codex CLI (ChatGPT Pro)」直接让你的 ChatGPT Pro 当天道智脑！" -ForegroundColor White
Write-Host "  2. 告诉我已登录完成，我在终端里也能直接调用 codex 协同开发《灵枢纪元》！" -ForegroundColor White
Pause
