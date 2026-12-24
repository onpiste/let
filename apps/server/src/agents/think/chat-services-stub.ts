import type { ChatServices } from "./chat-services";

/** The assistant's services for one of its chats, over DO RPC. */
export function chatServicesOf(
  env: Env,
  owner: string,
  chatId: string
): ChatServices {
  const assistant = env.Assistant.getByName(owner);
  // The RPC stub of an RpcTarget behaves like the class itself; TS can't
  // map its recursive JSON types through Rpc.Stub, so it is typed as one.
  return (
    assistant as unknown as { chatServices(id: string): ChatServices }
  ).chatServices(chatId);
}

/**
 * The services for tools, which run later in the turn: each call takes a
 * fresh stub, so none depends on one an earlier call may have released.
 */
export function freshServices(services: () => ChatServices): ChatServices {
  // Every property the tools read is a ChatServices method.
  return new Proxy({} as ChatServices, {
    get:
      (_, method: keyof ChatServices) =>
      (...args: unknown[]) =>
        (services()[method] as (...a: unknown[]) => unknown)(...args)
  });
}
