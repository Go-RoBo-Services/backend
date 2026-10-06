# PowerShell script to initialize and push the GoRoBo backend to Go-RoBo-Services/backend
$ErrorActionPreference = "Stop"

$repoUrl = "https://github.com/Go-RoBo-Services/backend.git"

Write-Host "==========================================" -ForegroundColor Cyan
Write-Host " Publishing GoRoBo Backend to GitHub      " -ForegroundColor Cyan
Write-Host " Target: $repoUrl" -ForegroundColor Cyan
Write-Host "==========================================" -ForegroundColor Cyan

$backendDir = Split-Path -Parent $PSScriptRoot
Set-Location $backendDir

if (-not (Test-Path ".git")) {
    Write-Host "Initializing git repository..." -ForegroundColor Yellow
    git init
    git branch -M main
}

git add .
git commit -m "feat: initial commit of GoRoBo production backend (Hono + TypeScript + Postgres/SQLite)" -q

Write-Host "Configuring remote..." -ForegroundColor Yellow
git remote remove origin 2>$null
git remote add origin $repoUrl

Write-Host ""
Write-Host "Ready to push! To publish to GitHub, run:" -ForegroundColor Green
Write-Host "  git push -u origin main" -ForegroundColor White
Write-Host ""
