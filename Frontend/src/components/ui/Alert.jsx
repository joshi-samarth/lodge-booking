export default function Alert({ type = 'error', message, children }) {
  if (!message && !children) return null;

  const styles = {
    error: 'bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200 border-rose-200 dark:border-rose-900/60',
    success: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800/60',
    info: 'bg-blue-50 dark:bg-blue-950/40 text-blue-800 dark:text-blue-200 border-blue-200 dark:border-blue-900/60',
    warning: 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 border-amber-200 dark:border-amber-900/60',
  };

  return (
    <div role="alert" className={`p-3.5 rounded-lg border text-xs sm:text-sm font-medium ${styles[type] || styles.error}`}>
      {message || children}
    </div>
  );
}
