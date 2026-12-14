# Deploying the IFoundU backend to Azure

The backend runs on **Azure Container Apps**. GitHub Actions builds the Docker image for free and stores it in GitHub Container Registry (ghcr.io), so Docker is not needed on your PC and no Azure Container Registry is paid for. Supabase stays as the database, photo storage and login.

```
git push  ->  GitHub Actions builds image  ->  ghcr.io/ahmadfawwaz0899/ifoundu-api
Phone / browser  ->  Vercel (frontend)  ->  Azure Container Apps (backend + AI)  ->  Supabase
```

## One-time setup

### 1. Azure for Students account

Sign up at **azure.microsoft.com/free/students** with your university email. No credit card. You get USD 100 credit per year.

### 2. Install the Azure CLI

```powershell
winget install -e --id Microsoft.AzureCLI
```

Close and reopen PowerShell afterwards, then check:

```powershell
az version
```

### 3. Log in

```powershell
az login
```

A browser window opens; sign in with the Azure for Students account. If you have more than one subscription, pick "Azure for Students".

### 4. Build the image on GitHub

1. Commit and push to `main` (including `.github/workflows/backend-image.yml`).
2. On GitHub open the repository > **Actions** > **Backend image**. Wait for the green tick (10-15 minutes the first time, faster later thanks to caching).
3. Make the image public (one time only): GitHub profile > **Packages** > **ifoundu-api** > **Package settings** > **Change visibility** > **Public**. The image has the code and AI models but no secrets (`.env` is excluded).

## Deploy (and redeploy)

From the repository root, with `backend\.env` filled in and the GitHub build green:

```powershell
.\backend\deploy\azure.ps1
```

If PowerShell refuses to run scripts, allow it for this window only:

```powershell
Set-ExecutionPolicy -Scope Process Bypass
```

The first run takes 5-10 minutes. At the end it prints the API address, for example `https://ifoundu-api.<random>.malaysiawest.azurecontainerapps.io`.

To deploy new code: push to `main`, wait for the green tick in **Actions**, then run the same command again.

### Check it works

Open `https://<your-api>/health`. Expect:

```json
{"status":"ok","ml_available":true,"trained_adapter":false}
```

The first request after the app has been idle can take 1-2 minutes (the app sleeps when unused to save credit).

### Tell your friend

Your friend sets in `frontend/.env.local` (and later in Vercel's settings):

```
VITE_API_BASE_URL=https://<your-api>
VITE_USE_MOCKS=false
```

### After the frontend is on Vercel

1. Allow the Vercel address to call the API:

   ```powershell
   .\backend\deploy\azure.ps1 -CorsOrigins "http://localhost:5173,https://<your-app>.vercel.app"
   ```

2. In Supabase: **Authentication > URL Configuration**, add `https://<your-app>.vercel.app` as Site URL (or Redirect URL) so signup emails link to the live site.

## Demo day: keep it awake

The app sleeps when idle, so the first scan would be slow. A day before the demo:

```powershell
az containerapp update -n ifoundu-api -g ifoundu-rg --min-replicas 1
```

After the presentation, let it sleep again (saves credit):

```powershell
az containerapp update -n ifoundu-api -g ifoundu-rg --min-replicas 0
```

## Logs and troubleshooting

```powershell
az containerapp logs show -n ifoundu-api -g ifoundu-rg --follow
```

- `/health` works but data calls fail: check `DATABASE_URL` in `backend\.env`, then rerun the script.
- Browser shows a CORS error: add the frontend address with `-CorsOrigins` and rerun.
- Deploy fails with an image pull error: the ghcr.io package is still private, or the GitHub build has not finished.
- `RequestDisallowedByAzure` / region not allowed: Azure for Students allows only malaysiawest, indonesiacentral, centralindia, koreacentral and uaenorth. Pass one with `-Location`.
- Out of memory in the logs: raise memory to 3 GB: `az containerapp update -n ifoundu-api -g ifoundu-rg --cpu 1.5 --memory 3.0Gi`.

## Cost

- GitHub Actions and GitHub Container Registry (public image): free.
- Container Apps: a monthly free allowance; sleeping when idle keeps the cost at or near zero.
- Check spending: Azure Portal > Cost Management.

When the FYP is finished, delete everything in one command:

```powershell
az group delete --name ifoundu-rg
```
