import type { User } from "@cot/shared";

import type { Policy } from "./bridge/policy";
import type { Activity } from "./bridge/tools/define";

export type TunnelView =
  | { status: "off" }
  | { status: "starting" }
  | { status: "up"; url: string }
  | { status: "error"; error: string };

export type LinkView =
  | { status: "idle" }
  | { status: "registering" }
  | { status: "registered" }
  | { status: "error"; error: string };

/** Everything a settings screen shows. Secrets never appear in it. */
export type LinkState = {
  origin: string;
  user: User | null;
  /** The token expired or was refused. */
  needsSignIn: boolean;
  tunnel: TunnelView;
  link: LinkView;
  policy: Policy;
  activity: Activity[];
  tunnelHost: string;
  hasTunnelToken: boolean;
  platform: string;
  /** The host is Picot and offers the picot_* tools (see policy.allowPicot). */
  picotControl: boolean;
};
