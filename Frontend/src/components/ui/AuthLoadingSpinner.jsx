/**
 * Neutral full-page placeholder shown while the session is being restored.
 * It deliberately shows no navigation, so the wrong menu or a protected page
 * can never flash before the auth state is known.
 */
export default function AuthLoadingSpinner({ label = 'Loading' }) {
  return (
    <div
      className="flex min-h-screen flex-col items-center justify-center bg-background p-6 text-foreground"
      role="status"
      aria-live="polite"
    >
      <div
        className="h-9 w-9 animate-spin rounded-full border-4 border-border border-t-accent motion-reduce:animate-none"
        aria-hidden="true"
      />
      <p className="mt-4 text-sm font-medium text-foreground-secondary">{label}</p>
    </div>
  );
}
