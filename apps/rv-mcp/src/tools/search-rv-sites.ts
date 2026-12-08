import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

import { geocode } from "../geocode";
import type { HipcampConfig } from "../hipcamp/client";
import { rvFilterShape } from "../hipcamp/filters";
import { searchCampgrounds, SORTS } from "../hipcamp/search";
import { campgroundsToolMeta } from "../widget/register";
import { cards, failure } from "./result";

const PAGE_MAX = 42;

const input = z.object({
  location: z
    .string()
    .optional()
    .describe(
      "Where to search, e.g. 'Moab, UT'. Prefer latitude/longitude when known."
    ),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  radius_miles: z
    .number()
    .min(5)
    .max(300)
    .default(50)
    .describe("How far from the location to look"),
  ...rvFilterShape,
  // min(1), not positive(): exclusiveMinimum breaks some function-calling APIs.
  max_price_per_night: z.number().min(1).optional().describe("USD"),
  sort: z.enum(Object.keys(SORTS) as [keyof typeof SORTS]).optional(),
  limit: z.number().int().min(1).max(PAGE_MAX).default(10),
  offset: z
    .number()
    .int()
    .min(0)
    .max(1000)
    .default(0)
    .describe("Pass next_offset from the previous result for more")
});

const DESCRIPTION = `Search Hipcamp for campgrounds with RV sites near a place.
Filters on what matters for an RV: rig type and length (only sites it fits), \
hookups, pull-through access, 2WD road access, surface and leveling. With \
arrive/depart dates, only campgrounds with an RV site free for the whole stay \
are returned, priced for the stay. Results link to Hipcamp, where the person \
books; this tool cannot book. The person sees each result as a card with \
photos, so don't list photo URLs back to them. Use get_rv_sites for one campground's sites.`;

export function registerSearchRvSites(
  server: McpServer,
  config: HipcampConfig
) {
  server.registerTool(
    "search_rv_sites",
    {
      title: "Search RV campsites",
      description: DESCRIPTION,
      inputSchema: input,
      annotations: { readOnlyHint: true, openWorldHint: true },
      _meta: campgroundsToolMeta
    },
    async (args) => {
      try {
        let { latitude, longitude } = args;
        let place: string | undefined;
        if (latitude === undefined || longitude === undefined) {
          if (!args.location) {
            return failure(
              "search_rv_sites",
              "Give a location or latitude and longitude."
            );
          }
          const found = await geocode(args.location);
          if (!found)
            return failure(
              "search_rv_sites",
              `Could not find "${args.location}".`
            );
          ({ latitude, longitude } = found);
          place = found.label;
        }
        const result = await searchCampgrounds(config, {
          ...args,
          latitude,
          longitude
        });
        return cards(
          { searched_near: place ?? `${latitude},${longitude}`, ...result },
          "results",
          result.results
        );
      } catch (error) {
        return failure("search_rv_sites", error);
      }
    }
  );
}
