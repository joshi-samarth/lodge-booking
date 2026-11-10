export default function RouteLoadingFallback() {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center p-8" role="status" aria-live="polite">
      <div
        className="h-8 w-8 animate-spin rounded-full border-[3px] border-border border-t-accent motion-reduce:animate-none"
        aria-hidden="true"
      />
      <span className="sr-only">Loading page content</span>
    </div>
  );
}
