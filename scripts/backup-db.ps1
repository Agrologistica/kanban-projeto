param(
  [string]$SourceFile = "server/data/db.json",
  [string]$BackupDir = "backups"
)

$ErrorActionPreference = "Stop"

if (!(Test-Path -LiteralPath $SourceFile)) {
  throw "Arquivo de origem nao encontrado: $SourceFile"
}

if (!(Test-Path -LiteralPath $BackupDir)) {
  New-Item -ItemType Directory -Path $BackupDir | Out-Null
}

$timestamp = Get-Date -Format "yyyyMMdd-HHmmss"
$backupFile = Join-Path $BackupDir "db-$timestamp.json"
$hashFile = "$backupFile.sha256.txt"

Copy-Item -LiteralPath $SourceFile -Destination $backupFile -Force

$hash = Get-FileHash -Algorithm SHA256 -LiteralPath $backupFile
"$($hash.Algorithm) $($hash.Hash) $backupFile" | Set-Content -Path $hashFile

Write-Output "Backup criado: $backupFile"
Write-Output "Hash salvo: $hashFile"
