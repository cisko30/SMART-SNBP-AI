# Script sinkronisasi otomatis ke GitHub (SMART-SNBP-AI)
param (
    [string]$pesan = "chore: update SMART-SNBP-AI codebase"
)

Write-Host ">>> Memeriksa status perubahan..." -ForegroundColor Cyan
git status --short

Write-Host ">>> Menambahkan seluruh perubahan..." -ForegroundColor Cyan
git add .

Write-Host ">>> Melakukan commit..." -ForegroundColor Cyan
git commit -m "$pesan"

Write-Host ">>> Mendorong (push) ke GitHub origin/main..." -ForegroundColor Cyan
git push origin main

Write-Host ">>> Berhasil tersinkronisasi ke GitHub!" -ForegroundColor Green
