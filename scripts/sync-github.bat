@echo off
set "MSG=%~1"
if "%MSG%"=="" set "MSG=chore: update SMART-SNBP-AI codebase"

echo [1/3] Menambahkan file yang diperbarui...
git add .

echo [2/3] Menyimpan commit...
git commit -m "%MSG%"

echo [3/3] Mengunggah ke GitHub origin main...
git push origin main

echo =======================================
echo Berhasil tersinkronisasi ke GitHub!
echo =======================================
