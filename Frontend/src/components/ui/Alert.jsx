export default function Alert({ type = 'error', message, children }) {
  if (!message && !children) return null;

  const styles = {
    error: 'bg-rose-50 text-rose-800 border-rose-200',
    success: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    info: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    warning: 'bg-amber-50 text-amber-800 border-amber-200',
  };

  return (
    <div role="alert" className={`p-3.5 rounded-lg border text-sm font-medium ${styles[type] || styles.error}`}>
      {message || children}
    </div>
  );
}
