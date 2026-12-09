export function EmptyState({ message }: { message: string }) {
  return (
    <div className="rounded-md border border-dashed border-[#E5E5E5] bg-white px-4 py-12 text-center dark:border-[#262626] dark:bg-[#121212]">
      <p className="font-mono text-xs uppercase tracking-wider text-neutral-500">No results</p>
      <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-400">{message}</p>
    </div>
  );
}
