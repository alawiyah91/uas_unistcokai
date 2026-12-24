# ============================================================================
# UniStock AI — bagikan aplikasi lokal ke internet (URL publik HTTPS sementara)
# ============================================================================
# Menjalankan Cloudflare Quick Tunnel (tanpa akun) yang meneruskan
# http://localhost:3000 ke URL publik https://<acak>.trycloudflare.com
# sehingga aplikasi bisa dibuka dari perangkat mana pun (HP, tablet, PC lain).
#
# Prasyarat : server lokal sudah berjalan (npm run start / npm run dev)
# Pemakaian : npm run share
# Berhenti   : Ctrl+C (URL publik langsung tidak berlaku)
#
# Catatan keamanan: URL publik dapat diakses siapa saja yang mengetahui
# alamatnya. Halaman yang terlindungi tetap memerlukan login, tetapi akun
# demo di README sebaiknya tidak dipakai untuk data sungguhan.
# ============================================================================
$ErrorActionPreference = "Stop"

$port = if ($env:PORT) { $env:PORT } else { "3000" }
$target = "http://localhost:$port"
$toolsDir = Join-Path $env:USERPROFILE ".local\cloudflared"
$exe = Join-Path $toolsDir "cloudflared.exe"

# 1) Pastikan server lokal merespons
try {
  $null = Invoke-WebRequest -Uri "$target/api/health" -UseBasicParsing -TimeoutSec 5
} catch {
  Write-Host "[UniStock AI] Server lokal belum berjalan di $target." -ForegroundColor Yellow
  Write-Host "Jalankan dulu di terminal lain: npm run start  (atau npm run dev)" -ForegroundColor Yellow
  exit 1
}

# 2) Unduh cloudflared sekali saja (portable, tanpa admin)
if (-not (Test-Path $exe)) {
  New-Item -ItemType Directory -Force -Path $toolsDir | Out-Null
  $url = "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe"
  Write-Host "[UniStock AI] Mengunduh cloudflared ke $exe ..." -ForegroundColor Cyan
  Invoke-WebRequest -Uri $url -OutFile $exe -UseBasicParsing
}

$sizeMb = [math]::Round((Get-Item $exe).Length / 1MB, 1)
Write-Host "[UniStock AI] cloudflared siap ($sizeMb MB). Membuat URL publik untuk $target ..." -ForegroundColor Cyan
Write-Host "[UniStock AI] Bagikan alamat https://*.trycloudflare.com yang muncul di bawah ini." -ForegroundColor Cyan
Write-Host "[UniStock AI] Tekan Ctrl+C untuk menghentikan dan menutup URL publik." -ForegroundColor DarkGray

& $exe tunnel --no-autoupdate --url $target
