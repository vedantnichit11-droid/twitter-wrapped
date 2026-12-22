export function EmptyState({ message }: { message: string }) {
  return (
    <div className="rounded-card border border-dashed border-line-strong px-6 py-14 text-center">
      <p className="kicker text-blue">No results</p>
      <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-muted">{message}</p>
    </div>
  );
}
