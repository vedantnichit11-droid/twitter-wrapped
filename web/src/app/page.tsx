import { loadWrapped } from "@/lib/load-data";
import { WrappedApp } from "@/components/wrapped-app";

export default function Page() {
  const { data, isSample } = loadWrapped();
  return <WrappedApp data={data} isSample={isSample} />;
}
