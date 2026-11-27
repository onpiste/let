import { getCloudflareContext } from "@opennextjs/cloudflare";

export async function getCloudflareRuntimeContext() {
  return getCloudflareContext({ async: true });
}

export async function getCloudflareEnv() {
  const { env } = await getCloudflareRuntimeContext();
  return env as CloudflareEnv;
}
