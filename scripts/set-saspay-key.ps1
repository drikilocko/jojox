# Configure la cle API SasPay pour l'app.
#   Usage :  npm run saspay:key
#
# La cle secrete (sk_live_... ou sk_test_...) est stockee dans les SECRETS Supabase,
# jamais dans l'app : elle n'est lue que par la fonction Edge "saspay-checkout".
# Ou trouver la cle : https://app.saspay.me/dashboard/developpeur (scope PAYIN ou BOTH).

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

# 1. Projet Supabase (lu dans .env.local)
$envLocal = Join-Path $root '.env.local'
$url = (Get-Content $envLocal | Where-Object { $_ -match '^EXPO_PUBLIC_SUPABASE_URL=' } | Select-Object -First 1) -replace '^EXPO_PUBLIC_SUPABASE_URL=', ''
if ($url -notmatch 'https://([a-z0-9]+)\.supabase\.co') { throw "EXPO_PUBLIC_SUPABASE_URL introuvable ou invalide dans .env.local" }
$projectRef = $Matches[1]
Write-Host "Projet Supabase : $projectRef" -ForegroundColor Cyan

# 2. Saisie masquee de la cle
$secure = Read-Host -AsSecureString 'Colle ta cle secrete SasPay (sk_live_... ou sk_test_...)'
$key = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)).Trim()
if ($key -notmatch '^sk_(live|test)_\S+$') { throw "Cle invalide : elle doit commencer par sk_live_ ou sk_test_." }
$mode = if ($key.StartsWith('sk_test_')) { 'SANDBOX (test)' } else { 'LIVE (vrais paiements)' }
Write-Host "Mode : $mode" -ForegroundColor Yellow

# 3. Fichier local pour 'supabase functions serve' (ignore par git)
$fnEnv = Join-Path $root 'supabase\functions\.env'
$lines = @()
if (Test-Path $fnEnv) { $lines = Get-Content $fnEnv | Where-Object { $_ -notmatch '^SASPAY_SECRET_KEY=' } }
$lines += "SASPAY_SECRET_KEY=$key"
Set-Content -Path $fnEnv -Value $lines -Encoding ascii
Write-Host "Cle ecrite dans supabase\functions\.env" -ForegroundColor Green

# 4. Envoi vers Supabase + deploiement de la fonction
Write-Host "`nConnexion a Supabase (une fenetre de navigateur peut s'ouvrir la premiere fois)..."
npx --yes supabase login
if ($LASTEXITCODE -ne 0) { throw "Connexion Supabase echouee." }

npx --yes supabase secrets set --project-ref $projectRef --env-file $fnEnv
if ($LASTEXITCODE -ne 0) { throw "Impossible d'enregistrer le secret." }

npx --yes supabase functions deploy saspay-checkout --project-ref $projectRef --no-verify-jwt
if ($LASTEXITCODE -ne 0) { throw "Deploiement de la fonction echoue." }

# 5. Test : liste des reseaux disponibles sur ton compte SasPay
Write-Host "`nTest de la cle..." -ForegroundColor Cyan
try {
    $r = Invoke-RestMethod -Method Post -Uri "$url/functions/v1/saspay-checkout" -ContentType 'application/json' -Body '{"action":"list-networks"}'
    Write-Host "OK - mode $($r.mode). Reseaux disponibles :" -ForegroundColor Green
    $r.networks | Format-Table code, name, country, active -AutoSize
} catch {
    Write-Host "Le test a echoue : $($_.ErrorDetails.Message)" -ForegroundColor Red
}
