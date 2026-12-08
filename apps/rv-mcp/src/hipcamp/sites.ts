import {
  type HipcampConfig,
  HipcampError,
  landUrl,
  persistedQuery,
  photoUrl
} from "./client";
import { hookupsOf, type RvFilters, toHipcampFilter } from "./filters";

type Money = { format: string } | null;

type SiteEdge = {
  isAvailable: boolean;
  isExactMatch: boolean;
  availableSites: number | null;
  minNights: number | null;
  bookingRestrictionReason: string | null;
  totalNightsPrice: Money;
  totalPrice: Money;
  pricePerNightBase: { minorAmount: number } | null;
  pricePerNight: { minorAmount: number } | null;
  node: {
    id: string;
    name: string;
    accommodationType: string;
    overview: string | null;
    rvMaxLength: { formatShort: string } | null;
    maxCapacity: number | null;
    maxNights: number | null;
    isInstantBookable: boolean;
    siteAmenities: { slug: string; state: string }[] | null;
    photos: { edges: { node: { filename: string | null } }[] } | null;
    campsitesConfiguration: {
      accessType: string | null;
      accessVehicleType: string | null;
    } | null;
  };
};

type SitesData = {
  land: { sites: { edges: SiteEdge[] } } | null;
};

const OVERVIEW_MAX = 400;

/** Enough for a carousel without bloating what the model reads. */
const PHOTOS_PER_SITE = 5;

/** Accepts a Hipcamp id ("j29hyq7j") or any hipcamp.com land URL. */
export function landIdOf(campground: string): string {
  const trimmed = campground.trim();
  const fromUrl = /\/land\/(?:[^/?#]*-)?([a-z0-9]+)(?:[/?#]|$)/i.exec(trimmed);
  const id = fromUrl?.[1] ?? trimmed;
  if (!/^[a-z0-9]+$/i.test(id)) {
    throw new HipcampError(`"${campground}" is not a Hipcamp id or URL.`);
  }
  return id;
}

export async function campgroundSites(
  config: HipcampConfig,
  campground: string,
  filters: RvFilters
) {
  const landId = landIdOf(campground);
  const data = await persistedQuery<SitesData>(
    config,
    "/graphql/camper",
    config.sitesHash,
    {
      landId,
      landIdType: "MASKED",
      siteFilter: toHipcampFilter(filters),
      includeUnmatchedResults: false
    }
  );
  if (!data.land) throw new HipcampError(`No campground with id ${landId}.`);
  const dated = Boolean(filters.arrive && filters.depart);
  const sites = data.land.sites.edges
    .filter((e) => e.node.accommodationType === "vehicles")
    .map((e) => toSite(e, dated));
  return {
    campground_id: landId,
    url: landUrl(`/en-US/land/${landId}`, filters),
    sites
  };
}

function toSite(edge: SiteEdge, dated: boolean) {
  const n = edge.node;
  const present = (n.siteAmenities ?? [])
    .filter((a) => a.state === "PRESENT")
    .map((a) => a.slug);
  const config = n.campsitesConfiguration;
  const perNight = edge.pricePerNight?.minorAmount;
  return {
    id: n.id,
    name: n.name,
    max_rig_length: n.rvMaxLength?.formatShort ?? "not listed",
    hookups: hookupsOf(present),
    amenities: present,
    road: config?.accessVehicleType?.toLowerCase() ?? "not listed",
    access: config?.accessType?.toLowerCase() ?? "not listed",
    max_guests: n.maxCapacity ?? undefined,
    instant_book: n.isInstantBookable,
    price_per_night:
      perNight === undefined ? undefined : `$${(perNight / 100).toFixed(2)}`,
    ...(dated
      ? {
          available: edge.isAvailable,
          sites_left: edge.availableSites ?? undefined,
          nights_total: edge.totalNightsPrice?.format,
          total_with_fees: edge.totalPrice?.format,
          restriction:
            edge.bookingRestrictionReason === "NONE"
              ? undefined
              : (edge.bookingRestrictionReason ?? undefined)
        }
      : {}),
    min_nights: edge.minNights ?? undefined,
    max_nights: n.maxNights ?? undefined,
    overview: n.overview?.slice(0, OVERVIEW_MAX),
    photos: (n.photos?.edges ?? [])
      .map((e) => photoUrl(e.node.filename))
      .filter((u): u is string => u !== undefined)
      .slice(0, PHOTOS_PER_SITE)
  };
}
