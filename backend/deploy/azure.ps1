<#
.SYNOPSIS
Deploy the IFoundU backend to Azure Container Apps.

.DESCRIPTION
- Runs the image that GitHub Actions builds (.github/workflows/backend-image.yml) and
  stores in GitHub Container Registry. No Azure Container Registry, so no registry cost.
- Creates the Container App the first time, then updates it to the newest image.
- Copies DATABASE_URL and SUPABASE_SERVICE_ROLE_KEY from backend\.env into Azure as
  encrypted Container App secrets. The values are never printed.

Run from the repository root after `az login`, once the GitHub build is green and the
ifoundu-api package is Public. Run it again to deploy a new version.

.EXAMPLE
.\backend\deploy\azure.ps1
.\backend\deploy\azure.ps1 -CorsOrigins "http://localhost:5173,https://ifoundu.vercel.app"
#>
param(
    [string]$ResourceGroup = "ifoundu-rg",
    # Azure for Students only allows: malaysiawest, indonesiacentral, centralindia, koreacentral, uaenorth
    [string]$Location = "malaysiawest",
    [string]$AppName = "ifoundu-api",
    [string]$Image = "ghcr.io/ahmadfawwaz0899/ifoundu-api:latest",
    [string]$CorsOrigins = "http://localhost:5173,https://ifoundu.vercel.app"
)

$ErrorActionPreference = "Stop"
$backend = Split-Path -Parent $PSScriptRoot
$envFile = Join-Path $backend ".env"
if (-not (Test-Path $envFile)) { throw "backend\.env not found" }

$cfg = @{}
Get-Content $envFile | ForEach-Object {
    if ($_ -match '^\s*([A-Z_]+)\s*=\s*(.*?)\s*$') { $cfg[$Matches[1]] = $Matches[2] }
}
foreach ($k in "DATABASE_URL", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY") {
    if (-not $cfg[$k] -or $cfg[$k] -match "PASTE_") { throw "$k is missing in backend\.env" }
}

function Invoke-Az {
    az @args
    if ($LASTEXITCODE -ne 0) { throw "Command failed: az $($args[0]) $($args[1])" }
}

function Resolve-ImageDigest([string]$Ref) {
    # Azure keeps a cached copy of a tag such as :latest, so a redeploy can silently run old
    # code. Deploying the exact digest (ghcr.io/owner/name@sha256:...) always gets the new image.
    if ($Ref -notmatch '^ghcr\.io/([^:@]+):([^:@]+)$') { return $Ref }
    $repo = $Matches[1]; $tag = $Matches[2]
    $token = (Invoke-RestMethod -TimeoutSec 30 "https://ghcr.io/token?scope=repository:${repo}:pull").token
    $r = Invoke-WebRequest -UseBasicParsing -TimeoutSec 30 -Method Head "https://ghcr.io/v2/$repo/manifests/$tag" `
        -Headers @{ Authorization = "Bearer $token"; Accept = "application/vnd.oci.image.index.v1+json" }
    $digest = [string]$r.Headers["Docker-Content-Digest"]
    if ($digest -notmatch '^sha256:[0-9a-f]{64}$') { throw "Could not read the image digest of $Ref" }
    return "ghcr.io/$repo@$digest"
}

# Stop if GitHub is still building: the newest image would not be ready yet.
$runs = $null
try {
    $runs = Invoke-RestMethod -TimeoutSec 30 "https://api.github.com/repos/ahmadfawwaz0899/IFoundUSystem/actions/workflows/backend-image.yml/runs?per_page=1&branch=main"
} catch { Write-Warning "Could not check the GitHub build. Make sure it is green in Actions." }
if ($runs -and $runs.workflow_runs) {
    $run = $runs.workflow_runs[0]
    if ($run.status -ne "completed") { throw "GitHub is still building the image. Wait for the green tick in Actions, then run this again." }
    if ($run.conclusion -ne "success") { throw "The last GitHub build did not succeed ($($run.conclusion)). Check the Actions tab." }
}
$Image = Resolve-ImageDigest $Image
Write-Host "Image: $Image"

Write-Host "1/5 Preparing Azure (Container Apps extension and providers)..."
Invoke-Az extension add --name containerapp --upgrade --only-show-errors
foreach ($p in "Microsoft.App", "Microsoft.OperationalInsights") {
    Invoke-Az provider register --namespace $p --wait --only-show-errors
}

Write-Host "2/5 Resource group $ResourceGroup in $Location..."
# An existing group keeps its own location; the app itself still goes to $Location.
if ((az group exists --name $ResourceGroup) -ne "true") {
    Invoke-Az group create --name $ResourceGroup --location $Location --only-show-errors --output none
}

$exists = az containerapp list --resource-group $ResourceGroup --query "[?name=='$AppName'].name" -o tsv
if (-not $exists) {
    Write-Host "3/5 Creating the Container App from $Image (5-10 minutes the first time)..."
    Invoke-Az containerapp up --name $AppName --resource-group $ResourceGroup --location $Location `
        --image $Image --ingress external --target-port 8000
} else {
    Write-Host "3/5 Container App exists; the new image is pulled in step 4."
}

Write-Host "4/5 Secrets, settings and newest image..."
Invoke-Az containerapp secret set --name $AppName --resource-group $ResourceGroup `
    --secrets "db-url=$($cfg.DATABASE_URL)" "sb-secret=$($cfg.SUPABASE_SERVICE_ROLE_KEY)" --output none
Invoke-Az containerapp update --name $AppName --resource-group $ResourceGroup `
    --image $Image `
    --cpu 1.0 --memory 2.0Gi --min-replicas 0 --max-replicas 1 `
    --set-env-vars "DATABASE_URL=secretref:db-url" "SUPABASE_SERVICE_ROLE_KEY=secretref:sb-secret" `
    "SUPABASE_URL=$($cfg.SUPABASE_URL)" "STORAGE_BACKEND=supabase" "SUPABASE_STORAGE_BUCKET=ifoundu" `
    "CORS_ORIGINS=$CorsOrigins" "PRELOAD_MODELS=true" --output none

$fqdn = az containerapp show --name $AppName --resource-group $ResourceGroup `
    --query properties.configuration.ingress.fqdn -o tsv
Write-Host ""
Write-Host "5/5 Deployed."
Write-Host "  API:    https://$fqdn"
Write-Host "  Health: https://$fqdn/health   (first request after idle can take 1-2 minutes)"
Write-Host "  Docs:   https://$fqdn/docs"
