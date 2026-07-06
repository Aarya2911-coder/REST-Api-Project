# Azure REST API + Key Vault (Managed Identity) Project

A Node.js/Express REST API that deploys to Azure App Service, with:

- App Insights monitoring & filesystem logging
- CPU-based autoscaling
- Secrets pulled from Azure Key Vault at runtime using the App Service's
  **System Assigned Managed Identity** — no keys or connection strings for
  Key Vault itself are ever stored anywhere.

## Project structure

```
azure-rest-api/
├── server.js              # entry point
├── appInsights.js          # App Insights bootstrap (loaded first)
├── config/
│   └── keyvault.js         # Key Vault client using DefaultAzureCredential
├── routes/
│   ├── health.js
│   ├── items.js             # sample CRUD-style REST resource
│   └── secrets.js           # proves Key Vault retrieval end-to-end
├── package.json
├── .env.example
├── .gitignore
└── deploy.sh                # full Azure CLI script (both use cases)
```

## Prerequisites

- Node.js 18+ and npm installed locally
- Azure CLI installed and logged in: `az login`
- An active Azure subscription

---

## Step 1 — Run locally first (sanity check)

```bash
cd azure-rest-api
npm install
cp .env.example .env
npm start
```

Visit `http://localhost:8080/health` and `http://localhost:8080/api/items`.
(The `/api/secrets` route will fail locally until you've created a Key Vault
and are logged in via `az login` — that's expected at this stage.)

---

## Step 2 — Provision App Service, deploy, App Insights, autoscale

All of this is scripted in `deploy.sh`. Review the CONFIG section at the top
(resource group name, region, SKU, etc.), then run it from the project root:

```bash
chmod +x deploy.sh
./deploy.sh
```

This performs, in order:

1. **Resource group** — logical container for all resources
2. **App Service Plan** (Linux, SKU `B1`) — `B1` or higher is required because
   the Free/Shared tiers don't support autoscale
3. **Web App** — Node 20 LTS runtime
4. **Code deployment** — zips the project and pushes it with
   `az webapp deploy --type zip`
5. **Application Insights** — creates the component and wires the connection
   string into the app as an environment variable; also enables filesystem
   logging via `az webapp log config`
6. **App settings (env vars)** — `NODE_ENV`, `APPLICATIONINSIGHTS_CONNECTION_STRING`,
   `KEY_VAULT_NAME`
7. **Autoscale rules** — min 1 / max 3 instances; scale out when average CPU
   > 70% for 5 minutes, scale in when average CPU < 30% for 5 minutes

If you only want this first use case (no Key Vault yet), stop after this
step — everything up to here is fully self-contained.

---

## Step 3 — Key Vault + Managed Identity (Use Case 4)

Still inside `deploy.sh`, the remaining steps:

8. **Create the Key Vault**
9. **Add a secret** (`SampleApiKey`)
10. **Enable System Assigned Managed Identity** on the Web App —
    `az webapp identity assign`
11. **Grant access** — using Azure RBAC, the script assigns the
    **Key Vault Secrets User** role to the Web App's managed identity,
    scoped to just that vault

No client ID, tenant ID, secret, or key ever appears in app settings or code.
The app authenticates purely via its Azure identity.

---

## Step 4 — Verify everything end-to-end

```bash
# Health check
curl https://<your-app-name>.azurewebsites.net/health

# Sample REST resource
curl https://<your-app-name>.azurewebsites.net/api/items

# Prove Key Vault access works via managed identity (names only, no values)
curl https://<your-app-name>.azurewebsites.net/api/secrets

# Retrieve an actual secret value (demo endpoint — lock this down/remove in production)
curl https://<your-app-name>.azurewebsites.net/api/secrets/SampleApiKey
```

Then check:

- **App Insights** → Azure Portal → your App Insights resource → *Live Metrics* /
  *Transaction search* to see incoming requests
- **Autoscale** → App Service Plan → *Scale out (App Service plan)* to see the
  configured rules
- **Managed Identity** → Web App → *Identity* blade → should show "On" with an
  Object (principal) ID
- **Key Vault access** → Key Vault → *Access control (IAM)* → should list the
  Web App's identity with the "Key Vault Secrets User" role

## Step 5 — Verify no hardcoded credentials

Search the codebase — you'll find no API keys, connection strings, or
Key Vault secrets anywhere in source:

```bash
grep -rniE "vault-uri|clientsecret|accountkey|password=" --exclude-dir=node_modules .
```

The only things stored in App Settings are non-secret pointers
(`KEY_VAULT_NAME`, the App Insights connection string — which is not
a secret, just a routing identifier). The actual secret value never leaves
Key Vault except in-memory, at request time, authenticated by managed identity.

---

## Cleanup

```bash
az group delete --name rg-rest-api-demo --yes --no-wait
```
