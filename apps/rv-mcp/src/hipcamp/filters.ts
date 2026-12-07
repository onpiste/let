import { z } from "zod";

/**
 * The RV-side vocabulary the tools accept, and its translation to Hipcamp's
 * LandFilterInput / SiteFilterInput. Hipcamp's enum values were read from its
 * GraphQL validation errors; keep the maps below in step with them.
 */

const RIG_TYPES = {
  class_a: "CLASS_A",
  class_b: "CLASS_B",
  class_c: "CLASS_C",
  travel_trailer: "TRAVEL_TRAILER",
  fifth_wheel: "FIFTH_WHEELER",
  toy_hauler: "TOY_HAULER",
  truck_camper: "TRUCK_CAMPER",
  campervan: "CAMPERVAN",
  popup: "POP_UP_CAMPER"
} as const;

const HOOKUPS = {
  electric: "electricity-hookup",
  water: "water-hookup",
  sewer: "sewage-hookup"
} as const;

const AMENITIES = {
  shower: "shower",
  toilet: "toilet",
  potable_water: "water",
  wifi: "wifi",
  laundry: "laundry",
  trash: "trash",
  campfire: "fire",
  picnic_table: "picnic-table",
  hot_tub: "hot-tub"
} as const;

const ACCESS = {
  pull_through: "PULL_THROUGH",
  back_in: "BACK_IN",
  pull_in: "PULL_IN"
} as const;

const SURFACES = {
  concrete_pad: "CONCRETE_PAD",
  gravel: "LOOSE_GRAVEL",
  grass: "GRASS_OR_FIELD"
} as const;

/** Hipcamp's price filter takes buckets, not a number. */
const PRICE_BUCKETS = [25, 50, 75, 100, 125, 175];

const keys = <T extends Record<string, string>>(map: T) =>
  Object.keys(map) as [keyof T & string, ...(keyof T & string)[]];

const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .describe("YYYY-MM-DD");

/** The stay and the rig, shared by both tools. */
export const rvFilterShape = {
  arrive: date.optional().describe("Check-in date, YYYY-MM-DD"),
  depart: date.optional().describe("Check-out date, YYYY-MM-DD"),
  adults: z.number().int().min(1).max(20).optional(),
  rig_type: z.enum(keys(RIG_TYPES)).optional(),
  rig_length_ft: z
    .number()
    .int()
    .min(10)
    .max(70)
    .optional()
    .describe("Total length of the rig in feet; only sites that fit it"),
  hookups: z
    .array(z.enum(keys(HOOKUPS)))
    .optional()
    .describe("Required hookups; all three means full hookups"),
  site_access: z
    .array(z.enum(keys(ACCESS)))
    .optional()
    .describe("Acceptable ways into the site, e.g. ['pull_through']"),
  two_wheel_drive_road: z
    .boolean()
    .optional()
    .describe("Only sites reachable without 4WD (big rigs usually need this)"),
  surface: z.array(z.enum(keys(SURFACES))).optional(),
  level_site: z
    .boolean()
    .optional()
    .describe("Only sites that need no leveling"),
  pets: z.boolean().optional().describe("Only places that allow pets"),
  amenities: z.array(z.enum(keys(AMENITIES))).optional(),
  instant_book: z.boolean().optional()
};

const rvFilters = z.object(rvFilterShape);
export type RvFilters = z.infer<typeof rvFilters>;

/** Fields LandFilterInput and SiteFilterInput both accept. */
export function toHipcampFilter(input: RvFilters): Record<string, unknown> {
  const amenities: string[] = [
    ...(input.hookups ?? []).map((h) => HOOKUPS[h]),
    ...(input.amenities ?? []).map((a) => AMENITIES[a])
  ];
  if (input.pets) amenities.push("pets");
  const filter: Record<string, unknown> = { accommodations: ["vehicles"] };
  if (amenities.length > 0) filter.amenities = [...new Set(amenities)];
  if (input.rig_type) filter.rvTypes = [RIG_TYPES[input.rig_type]];
  // The API types this as a String; a number fails validation.
  if (input.rig_length_ft) filter.maxRvLength = String(input.rig_length_ft);
  if (input.site_access?.length) {
    filter.rvAccessTypes = input.site_access.map((a) => ACCESS[a]);
  }
  if (input.surface?.length) {
    filter.rvSurfaceTypes = input.surface.map((s) => SURFACES[s]);
  }
  if (input.level_site) filter.rvSurfaceLevelnessTypes = ["FLAT"];
  if (input.two_wheel_drive_road) {
    filter.accessVehicleTypes = ["TWO_WHEEL_DRIVE"];
  }
  if (input.instant_book) filter.isInstantBookable = true;
  if (input.arrive && input.depart) {
    filter.arrive = input.arrive;
    filter.depart = input.depart;
  }
  if (input.adults) filter.adults = String(input.adults);
  return filter;
}

/** The smallest Hipcamp price bucket that still includes `max`, if any. */
export function priceBucket(max: number | undefined): string | undefined {
  if (max === undefined) return undefined;
  const bucket = PRICE_BUCKETS.find((b) => b >= max);
  return bucket === undefined ? undefined : `under-${bucket}`;
}

/** Hookup names for a site's amenity slugs, e.g. ["electric", "water"]. */
export function hookupsOf(slugs: string[]): (keyof typeof HOOKUPS)[] {
  return keys(HOOKUPS).filter((h) => slugs.includes(HOOKUPS[h]));
}
