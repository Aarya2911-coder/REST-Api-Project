// appInsights.js
// Must be required BEFORE express (and before anything else) so that
// Application Insights can auto-instrument HTTP requests, dependencies, etc.
//
// In Azure, set the app setting APPLICATIONINSIGHTS_CONNECTION_STRING and the
// SDK will pick it up automatically. Locally, you can set it in .env for testing,
// or simply leave it unset — the app will run fine without telemetry.

const appInsights = require("applicationinsights");

const connectionString = process.env.APPLICATIONINSIGHTS_CONNECTION_STRING;

if (connectionString) {
  appInsights
    .setup(connectionString)
    .setAutoDependencyCorrelation(true)
    .setAutoCollectRequests(true)
    .setAutoCollectPerformance(true, true)
    .setAutoCollectExceptions(true)
    .setAutoCollectDependencies(true)
    .setAutoCollectConsole(true, true)
    .setUseDiskRetryCaching(true)
    .setSendLiveMetrics(true)
    .start();

  console.log("[appInsights] Application Insights telemetry started.");
} else {
  console.log(
    "[appInsights] APPLICATIONINSIGHTS_CONNECTION_STRING not set — telemetry disabled."
  );
}

module.exports = appInsights;
