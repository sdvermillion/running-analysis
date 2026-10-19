import { describe, expect, it } from "vitest";
import { parseNominatim } from "./geocode";

describe("parseNominatim", () => {
  it("parses coordinates and reorders the bounding box to [w, s, e, n]", () => {
    expect(
      parseNominatim([
        { lat: "51.5", lon: "-0.12", display_name: "London", boundingbox: ["51.3", "51.7", "-0.5", "0.3"] },
      ]),
    ).toEqual([{ name: "London", lat: 51.5, lon: -0.12, bbox: [-0.5, 51.3, 0.3, 51.7] }]);
  });

  it("skips malformed entries and non-arrays", () => {
    expect(parseNominatim([{ lat: "x", lon: "1", display_name: "bad" }, { lat: "1", lon: "2" }])).toEqual([]);
    expect(parseNominatim({ error: "nope" })).toEqual([]);
  });
});
