import { describe, expect, it } from "vitest";

import { photoUrl } from "./client";
import { hookupsOf, priceBucket, toHipcampFilter } from "./filters";
import { boundingBox, milesBetween } from "./search";

describe("milesBetween", () => {
  it("measures great-circle miles", () => {
    const moab = { latitude: 38.5733, longitude: -109.5498 };
    const slc = { latitude: 40.7608, longitude: -111.891 };
    expect(milesBetween(moab, slc)).toBeGreaterThan(195);
    expect(milesBetween(moab, slc)).toBeLessThan(200);
    expect(milesBetween(moab, moab)).toBe(0);
  });
});
import { landIdOf } from "./sites";

describe("boundingBox", () => {
  it("spans the radius each way, wider in longitude away from the equator", () => {
    const box = boundingBox(60, 10, 69);
    expect(box.northeastLatitude - box.southwestLatitude).toBeCloseTo(2);
    expect(box.northeastLongitude - box.southwestLongitude).toBeCloseTo(4);
  });

  it("stays on the globe near the poles", () => {
    expect(boundingBox(89.9, 0, 300).northeastLatitude).toBe(90);
  });
});

describe("photoUrl", () => {
  it("resizes Cloudinary ids and keeps full paths as they are", () => {
    expect(photoUrl("v1/land-photos/a.jpg")).toBe(
      "https://img.hipcamp.com/image/upload/c_limit,f_auto,q_60,w_800/v1/land-photos/a.jpg"
    );
    expect(photoUrl("images/v1/x/a.jpg")).toBe(
      "https://img.hipcamp.com/images/v1/x/a.jpg"
    );
  });
});

describe("toHipcampFilter", () => {
  it("always asks for RV sites", () => {
    expect(toHipcampFilter({})).toEqual({ accommodations: ["vehicles"] });
  });

  it("maps a rig to Hipcamp's enums and string length", () => {
    expect(
      toHipcampFilter({
        rig_type: "fifth_wheel",
        rig_length_ft: 38,
        hookups: ["electric", "water", "sewer"],
        site_access: ["pull_through"],
        two_wheel_drive_road: true,
        surface: ["gravel"],
        level_site: true,
        pets: true,
        amenities: ["shower"]
      })
    ).toEqual({
      accommodations: ["vehicles"],
      amenities: [
        "electricity-hookup",
        "water-hookup",
        "sewage-hookup",
        "shower",
        "pets"
      ],
      rvTypes: ["FIFTH_WHEELER"],
      maxRvLength: "38",
      rvAccessTypes: ["PULL_THROUGH"],
      rvSurfaceTypes: ["LOOSE_GRAVEL"],
      rvSurfaceLevelnessTypes: ["FLAT"],
      accessVehicleTypes: ["TWO_WHEEL_DRIVE"]
    });
  });

  it("sends dates only as a pair", () => {
    expect(toHipcampFilter({ arrive: "2027-04-10" })).not.toHaveProperty(
      "arrive"
    );
    expect(
      toHipcampFilter({ arrive: "2027-04-10", depart: "2027-04-12", adults: 2 })
    ).toMatchObject({
      arrive: "2027-04-10",
      depart: "2027-04-12",
      adults: "2"
    });
  });
});

describe("priceBucket", () => {
  it("rounds up to the next bucket", () => {
    expect(priceBucket(40)).toBe("under-50");
    expect(priceBucket(50)).toBe("under-50");
    expect(priceBucket(140)).toBe("under-175");
  });

  it("drops the filter above the top bucket", () => {
    expect(priceBucket(300)).toBeUndefined();
    expect(priceBucket(undefined)).toBeUndefined();
  });
});

describe("hookupsOf", () => {
  it("names the hookups present", () => {
    expect(hookupsOf(["fire", "water-hookup", "electricity-hookup"])).toEqual([
      "electric",
      "water"
    ]);
  });
});

describe("landIdOf", () => {
  it("accepts an id or a land URL", () => {
    expect(landIdOf("j29hyq7j")).toBe("j29hyq7j");
    expect(
      landIdOf(
        "https://www.hipcamp.com/en-US/land/utah-sun-outdoors-north-moab-j29hyq7j?arrive=2027-04-10"
      )
    ).toBe("j29hyq7j");
  });

  it("rejects anything else", () => {
    expect(() => landIdOf("not an id!")).toThrow();
  });
});
