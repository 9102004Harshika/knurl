import { GoogleAuth, ExternalAccountClient } from "google-auth-library";
import { getVercelOidcToken } from "@vercel/oidc";

const projectId = process.env.GCP_PROJECT_ID?.trim();

async function createGoogleAuthClient() {
  // Production: Vercel OIDC -> Google Workload Identity Federation
  if (process.env.VERCEL === "1") {
    const {
      GCP_PROJECT_NUMBER,
      GCP_SERVICE_ACCOUNT_EMAIL,
      GCP_WORKLOAD_IDENTITY_POOL_ID,
      GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID,
      GCP_AUDIENCE,
    } = process.env;

    const missingVars = [
      ["GCP_PROJECT_NUMBER", GCP_PROJECT_NUMBER],
      ["GCP_SERVICE_ACCOUNT_EMAIL", GCP_SERVICE_ACCOUNT_EMAIL],
      ["GCP_WORKLOAD_IDENTITY_POOL_ID", GCP_WORKLOAD_IDENTITY_POOL_ID],
      ["GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID", GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID],
      ["GCP_AUDIENCE", GCP_AUDIENCE],
    ].filter(([, v]) => !v?.trim());

    if (missingVars.length > 0) {
      throw new Error(
        `Missing required environment variables for Vercel WIF: ${missingVars.map(([k]) => k).join(", ")}`
      );
    }

    const authClient = ExternalAccountClient.fromJSON({
      type: "external_account",
      audience:
        `//iam.googleapis.com/projects/${GCP_PROJECT_NUMBER!}` +
        `/locations/global/workloadIdentityPools/` +
        `${GCP_WORKLOAD_IDENTITY_POOL_ID!}/providers/` +
        `${GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID!}`,
      subject_token_type: "urn:ietf:params:oauth:token-type:jwt",
      token_url: "https://sts.googleapis.com/v1/token",
      service_account_impersonation_url:
        `https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/` +
        `${GCP_SERVICE_ACCOUNT_EMAIL!}:generateAccessToken`,
      subject_token_supplier: {
        getSubjectToken: () =>
          getVercelOidcToken({
            audience: GCP_AUDIENCE!,
          }),
      },
    });

    if (!authClient) {
      throw new Error("Unable to initialize Vercel WIF credentials");
    }

    return authClient;
  }

  // Local development: Google Cloud ADC
  const auth = new GoogleAuth({
    scopes: ["https://www.googleapis.com/auth/cloud-platform"],
  });

  return auth.getClient();
}

export async function getFcmAccessToken(): Promise<string> {
  if (!projectId) {
    throw new Error("GCP_PROJECT_ID is missing");
  }

  const client = await createGoogleAuthClient();
  const result = await client.getAccessToken();

  const accessToken = typeof result === "string" ? result : result?.token;

  if (!accessToken) {
    throw new Error("Google authentication returned no access token");
  }

  return accessToken;
}