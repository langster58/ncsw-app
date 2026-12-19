import { Platform } from "react-native";
import type { BuilderSettings } from "./packages";
export const endpoint =
  (Platform.OS === "web" && process.env.NODE_ENV === "production"
    ? ""
    : "https://northcoastsoundworks.com") + "/api/builder";
export async function settings(): Promise<BuilderSettings> {
  const response = await fetch(endpoint);
  if (!response.ok) throw Error("Could not check installation profiles");
  return response.json();
}
export const controls = [
  [
    "Tweeter installation",
    [
      ["factory-location", "Factory grille"],
      ["post-mount", "Post mount"],
      ["custom-a-pillars", "Custom A-pillars"],
    ],
  ],
  [
    "Bass installation",
    [
      ["noib", "Exclude infinite baffle"],
      ["sealed", "Sealed only"],
      ["ported", "Ported only"],
    ],
  ],
  [
    "Cargo space",
    [
      ["clear", "Keep load floor clear"],
      ["shared", "Allow some cargo space loss"],
    ],
  ],
  [
    "Bass finish",
    [
      ["integrated", "Integrated"],
      ["show", "Show finish"],
      ["standard", "Standard box"],
    ],
  ],
  [
    "Vehicle changes",
    [
      ["nocut", "No body cutting"],
      ["original", "Retain original panels"],
    ],
  ],
  ["Seating", [["seats", "Keep seats in place without a lift"]]],
] as const;
export function parseFilters(raw: unknown) {
  const values = typeof raw === "string" ? raw.split(",") : [];
  return controls.flatMap(([, opts]) =>
    opts
      .filter(([k]) => values.includes(k))
      .slice(0, 1)
      .map(([k]) => String(k)),
  );
}
export function filterQuery(filters: string[]) {
  return filters.length
    ? "&install=" + encodeURIComponent(filters.join(","))
    : "";
}
