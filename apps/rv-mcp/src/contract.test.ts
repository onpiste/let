import { Client } from "@modelcontextprotocol/client";
import { InMemoryTransport } from "@modelcontextprotocol/server";
import { describe, expect, it } from "vitest";

import { buildServer } from "./server";

/**
 * What ChatGPT may hold in a cached tool list. It refreshes the list only
 * when the person refreshes the app, so it keeps calling these names with
 * these arguments after a deploy. Only add to this contract: a removed or
 * renamed tool, parameter or enum value, a new required parameter or a
 * renamed widget breaks every chat that still has the old list. See
 * "Changing the tools" in README.md.
 */
const RIG_TYPES = [
  "class_a",
  "class_b",
  "class_c",
  "travel_trailer",
  "fifth_wheel",
  "toy_hauler",
  "truck_camper",
  "campervan",
  "popup"
];
const RV_FILTERS = {
  arrive: [],
  depart: [],
  adults: [],
  rig_type: RIG_TYPES,
  rig_length_ft: [],
  hookups: ["electric", "water", "sewer"],
  site_access: ["pull_through", "back_in", "pull_in"],
  two_wheel_drive_road: [],
  surface: ["concrete_pad", "gravel", "grass"],
  level_site: [],
  pets: [],
  amenities: [
    "shower",
    "toilet",
    "potable_water",
    "wifi",
    "laundry",
    "trash",
    "campfire",
    "picnic_table",
    "hot_tub"
  ],
  instant_book: []
};

/** Per tool: the parameters (with enum values), required ones and widget. */
const PUBLISHED: Record<
  string,
  { params: Record<string, string[]>; required: string[]; widget: string }
> = {
  search_rv_sites: {
    params: {
      location: [],
      latitude: [],
      longitude: [],
      radius_miles: [],
      ...RV_FILTERS,
      max_price_per_night: [],
      sort: ["relevance", "distance", "price", "rating"],
      limit: [],
      offset: []
    },
    required: [],
    widget: "campgrounds"
  },
  get_rv_sites: {
    params: { campground: [], ...RV_FILTERS },
    required: ["campground"],
    widget: "rv-sites"
  }
};

type PropertySchema = { enum?: unknown[]; items?: { enum?: unknown[] } };

async function listTools() {
  const server = buildServer(
    { apiKey: "", searchHash: "", sitesHash: "" },
    "https://rv-mcp.test"
  );
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await server.connect(serverSide);
  const client = new Client({ name: "test", version: "0" });
  await client.connect(clientSide);
  return (await client.listTools()).tools;
}

describe("published tool contract", () => {
  it.each(Object.entries(PUBLISHED))(
    "%s keeps its name, parameters, enum values and widget",
    async (name, published) => {
      const tool = (await listTools()).find((t) => t.name === name);
      expect(tool, `tool ${name} was removed or renamed`).toBeDefined();
      if (!tool) return;

      // Trust boundary: the SDK types properties as unknown JSON Schema.
      const properties = (tool.inputSchema.properties ?? {}) as Record<
        string,
        PropertySchema
      >;
      for (const [param, values] of Object.entries(published.params)) {
        const schema = properties[param];
        expect(schema, `${name}.${param} was removed or renamed`).toBeDefined();
        const allowed = schema?.enum ?? schema?.items?.enum ?? [];
        for (const value of values) {
          expect(allowed, `${name}.${param} lost "${value}"`).toContain(value);
        }
      }

      for (const param of tool.inputSchema.required ?? []) {
        expect(
          published.required,
          `${name}.${param} became required`
        ).toContain(param);
      }

      // oxlint-disable-next-line no-underscore-dangle -- `_meta` is the MCP spec's field name.
      const meta = tool._meta as { ui?: { resourceUri?: string } };
      const uri = meta.ui?.resourceUri;
      expect(uri, `${name}'s widget was renamed`).toMatch(
        new RegExp(`^ui://widget/${published.widget}-v\\d+\\.html$`)
      );
    }
  );
});

/**
 * Keywords that some function-calling APIs (Gemini, OpenAI-compatible
 * gateways) reject, which makes the whole tool list unusable there. Use
 * min/max instead, and keep integers within a safe range.
 */
const UNPORTABLE = ["exclusiveMinimum", "exclusiveMaximum", "oneOf", "allOf"];

function walk(schema: unknown, visit: (node: Record<string, unknown>) => void) {
  if (typeof schema !== "object" || schema === null) return;
  visit(schema as Record<string, unknown>);
  for (const child of Object.values(schema)) walk(child, visit);
}

describe("portable tool schemas", () => {
  it("use only keywords every function-calling API accepts", async () => {
    for (const tool of await listTools()) {
      walk(tool.inputSchema, (node) => {
        for (const keyword of UNPORTABLE) {
          expect(node, `${tool.name} uses ${keyword}`).not.toHaveProperty(
            keyword
          );
        }
        if (typeof node.maximum === "number") {
          expect(node.maximum, `${tool.name} has a huge maximum`).toBeLessThan(
            2 ** 31
          );
        }
      });
    }
  });
});
