// config/keyvault.js
//
// Retrieves secrets from Azure Key Vault WITHOUT any hard-coded credentials.
//
// DefaultAzureCredential automatically tries, in order:
//   1. Environment variables (not used here — we skip this on purpose)
//   2. Managed Identity (used when running in Azure App Service)
//   3. Azure CLI login (used for local development via `az login`)
//   4. Other credential sources (VS Code, Azure PowerShell, etc.)
//
// This means the SAME code works both locally (using your `az login` session)
// and in Azure (using the App Service's System Assigned Managed Identity) —
// with zero secrets or keys stored in code or config.

const { DefaultAzureCredential } = require("@azure/identity");
const { SecretClient } = require("@azure/keyvault-secrets");

const KEY_VAULT_NAME = process.env.KEY_VAULT_NAME;

let secretClient = null;

function getSecretClient() {
  if (!KEY_VAULT_NAME) {
    throw new Error(
      "KEY_VAULT_NAME environment variable is not set. " +
        "Set it as an App Service app setting (or in .env locally)."
    );
  }

  if (!secretClient) {
    const vaultUri = `https://${KEY_VAULT_NAME}.vault.azure.net`;
    const credential = new DefaultAzureCredential();
    secretClient = new SecretClient(vaultUri, credential);
  }

  return secretClient;
}

/**
 * Fetch a secret's value by name from Key Vault.
 * @param {string} secretName
 * @returns {Promise<string>} the secret value
 */
async function getSecret(secretName) {
  const client = getSecretClient();
  const secret = await client.getSecret(secretName);
  return secret.value;
}

/**
 * List secret names available in the vault (values are NOT returned).
 * Useful for a health/diagnostic endpoint that proves connectivity
 * without ever exposing secret values.
 */
async function listSecretNames() {
  const client = getSecretClient();
  const names = [];
  for await (const props of client.listPropertiesOfSecrets()) {
    names.push(props.name);
  }
  return names;
}

module.exports = { getSecret, listSecretNames };
