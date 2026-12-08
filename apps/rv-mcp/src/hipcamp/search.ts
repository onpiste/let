import {
  type HipcampConfig,
  landUrl,
  persistedQuery,
  photoUrl
} from "./client";
import { priceBucket, type RvFilters, toHipcampFilter } from "./filters";

type Money = { format: string; minorAmount: number } | null;

type LandEdge = {
  availableCampsitesCount: number | null;
  totalCampsitesCount: number | null;
  distanceToSearchPlace: string | null;
  pricePerNight: Money;
  totalPrice: Money;
  node: {
    maskedId: string;
    name: string;
    locationSummary: string;
    url: string;
    coordinate: { latitude: number; longitude: number };
    isInstantBookable: boolean;
    recommendsPercentage: number | null;
    recommendsCount: number | null;
    availabilityStatus: string | null;
    topPhotos: { filename: string | null }[] | null;
  };
};

type SearchData = {
  lands: { privateLands: { total: number; edges: LandEdge[] } };
};

export const SORTS = {
  relevance: "relevant",
  distance: "distance",
  price: "price",
  rating: "recommends"
} as const;

const MILES_PER_DEGREE = 69;

/** Enough for a carousel without bloating what the model reads. */
const PHOTOS_PER_PLACE = 5;

/**
 * Hipcamp ranks by relevance across a wide area, so sorting by price or
 * rating alone surfaces places hours away. A box around the origin keeps
 * results within `miles` (the corners reach a little further).
 */
export function boundingBox(lat: number, lng: number, miles: number) {
  const dLat = miles / MILES_PER_DEGREE;
  const cos = Math.max(Math.cos((lat * Math.PI) / 180), 0.01);
  const dLng = miles / (MILES_PER_DEGREE * cos);
  return {
    southwestLatitude: Math.max(lat - dLat, -90),
    southwestLongitude: Math.max(lng - dLng, -180),
    northeastLatitude: Math.min(lat + dLat, 90),
    northeastLongitude: Math.min(lng + dLng, 180)
  };
}

type Point = { latitude: number; longitude: number };

/** Great-circle distance (haversine). */
export function milesBetween(a: Point, b: Point): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.latitude - a.latitude);
  const dLng = rad(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.latitude)) *
      Math.cos(rad(b.latitude)) *
      Math.sin(dLng / 2) ** 2;
  return 2 * 3958.8 * Math.asin(Math.sqrt(h));
}

export type SearchInput = RvFilters & {
  latitude: number;
  longitude: number;
  radius_miles: number;
  max_price_per_night?: number;
  sort?: keyof typeof SORTS;
  limit: number;
  offset: number;
};

export type Campground = {
  id: string;
  name: string;
  location: string;
  distance?: string;
  price_per_night?: string;
  total_price?: string;
  matching_sites?: number;
  instant_book: boolean;
  recommended_percent?: number;
  reviews?: number;
  latitude: number;
  longitude: number;
  photos: string[];
  url: string;
};

export async function searchCampgrounds(
  config: HipcampConfig,
  input: SearchInput
) {
  const origin = { latitude: input.latitude, longitude: input.longitude };
  const landFilter: Record<string, unknown> = {
    q: "",
    merchandisedFilterSlug: "",
    centroid: origin,
    distanceOrigin: origin,
    boundingBox: boundingBox(
      input.latitude,
      input.longitude,
      input.radius_miles
    ),
    ...toHipcampFilter(input)
  };
  const bucket = priceBucket(input.max_price_per_night);
  if (bucket) landFilter.price = bucket;
  if (input.sort && input.sort !== "relevance") {
    landFilter.sortProperty = SORTS[input.sort];
    landFilter.sortOrder = input.sort === "rating" ? "desc" : "asc";
  }
  const data = await persistedQuery<SearchData>(
    config,
    "/graphql/search",
    config.searchHash,
    { landFilter, privateOffset: input.offset, privateLimit: input.limit }
  );
  const { total, edges } = data.lands.privateLands;
  const max = input.max_price_per_night;
  // When an area has few matches Hipcamp widens it past the box; drop those.
  const reach = input.radius_miles * Math.SQRT2;
  const results = edges
    .filter(
      (e) =>
        milesBetween(origin, e.node.coordinate) <= reach &&
        (max === undefined ||
          !e.pricePerNight ||
          e.pricePerNight.minorAmount <= max * 100)
    )
    .map((e) => toCampground(e, input));
  const next = input.offset + edges.length;
  return { total, results, next_offset: next < total ? next : undefined };
}

function toCampground(edge: LandEdge, stay: RvFilters): Campground {
  const n = edge.node;
  const dated = Boolean(stay.arrive && stay.depart);
  return {
    id: n.maskedId,
    name: n.name,
    location: n.locationSummary.trim(),
    distance: edge.distanceToSearchPlace ?? undefined,
    price_per_night: edge.pricePerNight?.format,
    total_price: dated ? edge.totalPrice?.format : undefined,
    matching_sites: edge.availableCampsitesCount ?? undefined,
    instant_book: n.isInstantBookable,
    recommended_percent:
      n.recommendsPercentage === null
        ? undefined
        : Math.round(n.recommendsPercentage),
    reviews: n.recommendsCount ?? undefined,
    latitude: n.coordinate.latitude,
    longitude: n.coordinate.longitude,
    photos: (n.topPhotos ?? [])
      .map((p) => photoUrl(p.filename))
      .filter((u): u is string => u !== undefined)
      .slice(0, PHOTOS_PER_PLACE),
    url: landUrl(n.url, stay)
  };
}
