export default function RouteLoadingFallback() {
  return (
    <div className="min-h-[50vh] flex flex-col justify-center items-center p-8">
      <div className="w-8 h-8 border-3 border-[#DCD7CF] dark:border-[#40515A] border-t-[#B77952] rounded-full animate-spin" aria-label="Loading page content" />
    </div>
  );
}
