import type { PushDevice } from "@runlet/shared";

import { log } from "../../log/logger";
import type { PushAlert } from "../push";
import type { ApnsConfig } from "./config";
import { providerToken } from "./jwt";

/** "gone" means the token is dead and should be forgotten. */
type PushResult = "sent" | "gone" | "failed";

const GATEWAYS = {
  production: "https://api.push.apple.com",
  sandbox: "https://api.sandbox.push.apple.com"
} as const;

/** Sends one alert to one device through APNs. */
export async function sendPush(
  config: ApnsConfig,
  device: PushDevice,
  alert: PushAlert
): Promise<PushResult> {
  const response = await fetch(
    `${GATEWAYS[device.environment]}/3/device/${device.token}`,
    {
      method: "POST",
      headers: {
        authorization: `bearer ${await providerToken(config)}`,
        "apns-topic": config.topic,
        "apns-push-type": "alert",
        "apns-priority": "10",
        "content-type": "application/json"
      },
      // `path` rides outside `aps`, where iOS hands custom keys to the app
      // (Push.swift opens it on tap).
      body: JSON.stringify({
        aps: {
          alert: { title: alert.title, body: alert.body },
          sound: "default"
        },
        ...(alert.path ? { path: alert.path } : {})
      })
    }
  );
  const who = describeDevice(device);
  if (response.ok) {
    log.info("apns", "Push sent", { device: who });
    return "sent";
  }
  const reason = await response.text();
  log.warn("apns", "Push rejected", {
    device: who,
    status: response.status,
    reason
  });
  // 410: the app was deleted or signed out. BadDeviceToken: a token from the
  // other environment, which re-registering from the right build replaces.
  if (response.status === 410 || reason.includes("BadDeviceToken")) {
    return "gone";
  }
  return "failed";
}

/** Enough of a token to tell devices apart in the logs. */
export function describeDevice(device: PushDevice) {
  return `…${device.token.slice(-8)} (${device.environment})`;
}
