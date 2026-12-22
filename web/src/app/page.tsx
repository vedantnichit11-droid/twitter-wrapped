import { loadWrapped } from "@/lib/load-data";
import { WrappedApp } from "@/components/wrapped-app";

export default function Page() {
  const { data, isSample } = loadWrapped();
  // Only lightweight cover data goes into the HTML; the full tweet archive is
  // fetched as a cached JSON asset so the page shell paints immediately.
  const peak = data.tweets.reduce((max, t) => Math.max(max, t.metrics.likes), 0);
  return <WrappedApp meta={data.meta} peak={peak} isSample={isSample} />;
}
