/**
 * Public address of this installation: `APP_URL`, or else the address Vercel gives the project, so that whoever hosts
 * Pica has nothing to set.
 */
export function appUrl(env: Record<string, string | undefined> = process.env): string {
  if (env.APP_URL) {
    return env.APP_URL.replace(/\/+$/, "");
  }
  const host = env.VERCEL_PROJECT_PRODUCTION_URL;
  return host ? `https://${host}` : "http://localhost:3000";
}
