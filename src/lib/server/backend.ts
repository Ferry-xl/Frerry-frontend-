/** Base URL of the Relay backend API, server-side only. Defaults to the local mock. */
export function backendUrl(path: string): string {
  const base = (process.env.RELAY_API_URL ?? "http://localhost:9090/v1").replace(/\/$/, "");
  return `${base}${path}`;
}
