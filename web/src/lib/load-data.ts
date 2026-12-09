import fs from "node:fs";
import path from "node:path";
import type { Wrapped } from "./types";

export interface LoadedData {
  data: Wrapped;
  isSample: boolean;
}

function isWrapped(value: unknown): value is Wrapped {
  if (!value || typeof value !== "object") return false;
  const v = value as Partial<Wrapped>;
  return (
    !!v.meta &&
    typeof v.meta === "object" &&
    typeof v.meta.year === "number" &&
    Array.isArray(v.tweets) &&
    v.tweets.every(
      (t) => t && typeof t.id === "string" && typeof t.text === "string" && !!t.metrics,
    )
  );
}

/** Build-time loader: prefers the generated document, falls back to the sample. */
export function loadWrapped(): LoadedData {
  const dir = path.join(process.cwd(), "src", "data");
  const live = path.join(dir, "wrapped_2026.json");

  try {
    const parsed: unknown = JSON.parse(fs.readFileSync(live, "utf8"));
    if (isWrapped(parsed)) return { data: parsed, isSample: false };
    console.warn("wrapped_2026.json is not a valid Wrapped document; using sample data.");
  } catch {
    // No generated document yet — the site still has to build and render.
  }

  const sample: unknown = JSON.parse(
    fs.readFileSync(path.join(dir, "wrapped_2026.sample.json"), "utf8"),
  );
  if (!isWrapped(sample)) throw new Error("wrapped_2026.sample.json is invalid");
  return { data: sample, isSample: true };
}
