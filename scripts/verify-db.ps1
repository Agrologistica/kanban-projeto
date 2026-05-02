param(
  [string]$DbFile = "server/data/db.json"
)

$ErrorActionPreference = "Stop"

if (!(Test-Path -LiteralPath $DbFile)) {
  throw "Arquivo nao encontrado: $DbFile"
}

$raw = Get-Content -LiteralPath $DbFile -Raw
$db = $raw | ConvertFrom-Json

$requiredKeys = @("activationCodes", "companies", "users", "invites", "atividades", "responsaveis", "auditLogs")
$missing = @()
foreach ($key in $requiredKeys) {
  if ($null -eq $db.$key) {
    $missing += $key
  }
}

if ($missing.Count -gt 0) {
  throw "Chaves ausentes no db.json: $($missing -join ', ')"
}

$summary = [PSCustomObject]@{
  companies = @($db.companies).Count
  users = @($db.users).Count
  atividades = @($db.atividades).Count
  responsaveis = @($db.responsaveis).Count
  invites = @($db.invites).Count
  activationCodes = @($db.activationCodes).Count
  auditLogs = @($db.auditLogs).Count
}

Write-Output "Validacao OK."
$summary | Format-List
