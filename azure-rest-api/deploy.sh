#!/usr/bin/env bash
# ==============================================================================
# End-to-end deployment script
#   Use Case: Node.js REST API -> Azure App Service (App Insights + Autoscale)
#   Use Case 4: Azure Key Vault + Managed Identity secret retrieval
#
# Run section by section (recommended) or the whole script at once.
# Requires: Azure CLI (az) logged in -> `az login`
# ==============================================================================
set -euo pipefail

# ---------- 0. CONFIG — edit these ----------
RESOURCE_GROUP="rg-rest-api-demo"
LOCATION="eastus"
APP_SERVICE_PLAN="asp-rest-api-demo"
WEB_APP_NAME="rest-api-demo-$RANDOM"        # must be globally unique
SKU="B1"                                    # B1 supports autoscale; F1 (free) does not
RUNTIME="NODE:20-lts"
APP_INSIGHTS_NAME="appi-rest-api-demo"
KEY_VAULT_NAME="kv-restapi-$RANDOM"         # must be globally unique, 3-24 chars
SECRET_NAME="SampleApiKey"
SECRET_VALUE="super-secret-value-123"
AUTOSCALE_NAME="autoscale-rest-api-demo"

echo "Web App name:   $WEB_APP_NAME"
echo "Key Vault name: $KEY_VAULT_NAME"

# ---------- 1. Resource Group ----------
az group create \
  --name "$RESOURCE_GROUP" \
  --location "$LOCATION"

# ---------- 2. App Service Plan (Linux, supports autoscale on B1+) ----------
az appservice plan create \
  --name "$APP_SERVICE_PLAN" \
  --resource-group "$RESOURCE_GROUP" \
  --location "$LOCATION" \
  --sku "$SKU" \
  --is-linux

# ---------- 3. Web App ----------
az webapp create \
  --name "$WEB_APP_NAME" \
  --resource-group "$RESOURCE_GROUP" \
  --plan "$APP_SERVICE_PLAN" \
  --runtime "$RUNTIME"

# ---------- 4. Deploy code via Azure CLI (zip deploy) ----------
# Run this from the project root (where package.json lives).
echo "Zipping project..."
rm -f app.zip
zip -r app.zip . -x "node_modules/*" ".git/*" ".env"

az webapp deploy \
  --resource-group "$RESOURCE_GROUP" \
  --name "$WEB_APP_NAME" \
  --src-path app.zip \
  --type zip

# Ensure App Service installs dependencies on deploy (Linux Node apps)
az webapp config appsettings set \
  --resource-group "$RESOURCE_GROUP" \
  --name "$WEB_APP_NAME" \
  --settings SCM_DO_BUILD_DURING_DEPLOYMENT=true WEBSITE_NODE_DEFAULT_VERSION=~20

# ---------- 5. Application Insights ----------
az extension add -n application-insights --upgrade -y || true

az monitor app-insights component create \
  --app "$APP_INSIGHTS_NAME" \
  --location "$LOCATION" \
  --resource-group "$RESOURCE_GROUP" \
  --application-type web

APPINSIGHTS_CONNECTION_STRING=$(az monitor app-insights component show \
  --app "$APP_INSIGHTS_NAME" \
  --resource-group "$RESOURCE_GROUP" \
  --query connectionString -o tsv)

# Also enable App Service's built-in filesystem logging
az webapp log config \
  --name "$WEB_APP_NAME" \
  --resource-group "$RESOURCE_GROUP" \
  --application-logging filesystem \
  --level information

# ---------- 6. App Settings (environment variables) ----------
az webapp config appsettings set \
  --resource-group "$RESOURCE_GROUP" \
  --name "$WEB_APP_NAME" \
  --settings \
    NODE_ENV=production \
    APPLICATIONINSIGHTS_CONNECTION_STRING="$APPINSIGHTS_CONNECTION_STRING" \
    KEY_VAULT_NAME="$KEY_VAULT_NAME"

# ---------- 7. Autoscale rules based on CPU ----------
az monitor autoscale create \
  --resource-group "$RESOURCE_GROUP" \
  --resource "$APP_SERVICE_PLAN" \
  --resource-type "Microsoft.Web/serverfarms" \
  --name "$AUTOSCALE_NAME" \
  --min-count 1 \
  --max-count 3 \
  --count 1

# Scale OUT when average CPU > 70% for 5 minutes
az monitor autoscale rule create \
  --resource-group "$RESOURCE_GROUP" \
  --autoscale-name "$AUTOSCALE_NAME" \
  --condition "Percentage CPU > 70 avg 5m" \
  --scale out 1

# Scale IN when average CPU < 30% for 5 minutes
az monitor autoscale rule create \
  --resource-group "$RESOURCE_GROUP" \
  --autoscale-name "$AUTOSCALE_NAME" \
  --condition "Percentage CPU < 30 avg 5m" \
  --scale in 1

# ==============================================================================
#  USE CASE 4: Key Vault + Managed Identity
# ==============================================================================

# ---------- 8. Create Key Vault ----------
az keyvault create \
  --name "$KEY_VAULT_NAME" \
  --resource-group "$RESOURCE_GROUP" \
  --location "$LOCATION"

# ---------- 9. Add a secret ----------
az keyvault secret set \
  --vault-name "$KEY_VAULT_NAME" \
  --name "$SECRET_NAME" \
  --value "$SECRET_VALUE"

# ---------- 10. Enable System Assigned Managed Identity on the Web App ----------
az webapp identity assign \
  --name "$WEB_APP_NAME" \
  --resource-group "$RESOURCE_GROUP"

PRINCIPAL_ID=$(az webapp identity show \
  --name "$WEB_APP_NAME" \
  --resource-group "$RESOURCE_GROUP" \
  --query principalId -o tsv)

echo "Web App managed identity principalId: $PRINCIPAL_ID"

# ---------- 11. Grant the Web App access to Key Vault ----------
# Option A (RBAC — recommended for new vaults):
az keyvault update \
  --name "$KEY_VAULT_NAME" \
  --resource-group "$RESOURCE_GROUP" \
  --enable-rbac-authorization true

az role assignment create \
  --assignee "$PRINCIPAL_ID" \
  --role "Key Vault Secrets User" \
  --scope "$(az keyvault show --name "$KEY_VAULT_NAME" --resource-group "$RESOURCE_GROUP" --query id -o tsv)"

# Option B (legacy access policies — use ONLY if RBAC above is not desired):
# az keyvault set-policy \
#   --name "$KEY_VAULT_NAME" \
#   --object-id "$PRINCIPAL_ID" \
#   --secret-permissions get list

echo "=============================================="
echo "Deployment complete."
echo "Web App URL: https://$WEB_APP_NAME.azurewebsites.net"
echo "Try: curl https://$WEB_APP_NAME.azurewebsites.net/health"
echo "Try: curl https://$WEB_APP_NAME.azurewebsites.net/api/secrets/$SECRET_NAME"
echo "=============================================="
