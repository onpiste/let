import { isPortInUse, killProcessOnPort } from "@/utils/port";
import { WebSocketServer } from "ws";

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function createWebSocketServer(
  port = 19667
): Promise<WebSocketServer> {
  killProcessOnPort(port);
  // Wait until the port is free
  while (await isPortInUse(port)) {
    await wait(100);
  }
  return new WebSocketServer({ port });
}
