import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

import type { HipcampConfig } from "../hipcamp/client";
import { rvFilterShape } from "../hipcamp/filters";
import { campgroundSites } from "../hipcamp/sites";
import { sitesToolMeta } from "../widget/register";
import { cards, failure } from "./result";

const input = z.object({
  campground: z
    .string()
    .describe("The id from search_rv_sites, or a hipcamp.com/land/... URL"),
  ...rvFilterShape
});

const DESCRIPTION = `List the RV sites at one Hipcamp campground: max rig \
length, hookups, road and access, price, and (with arrive/depart dates) \
whether each is free for the stay and the total with fees. Pass the same rig \
filters as the search to see only sites that fit. The overview often states \
amperage (30/50 amp), pad size and pull-through details. The person sees \
each site as a card with photos, so don't list photo URLs back to them.`;

export function registerGetRvSites(server: McpServer, config: HipcampConfig) {
  server.registerTool(
    "get_rv_sites",
    {
      title: "RV sites at a campground",
      description: DESCRIPTION,
      inputSchema: input,
      annotations: { readOnlyHint: true, openWorldHint: true },
      _meta: sitesToolMeta
    },
    async ({ campground, ...filters }) => {
      try {
        const result = await campgroundSites(config, campground, filters);
        return cards(result, "sites", result.sites);
      } catch (error) {
        return failure("get_rv_sites", error);
      }
    }
  );
}
