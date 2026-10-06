export default function Alert({ type = 'error', message }) {
  if (!message) return null;

  const styles = {
    error: 'bg-rose-50 text-rose-800 border-rose-200',
    success: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    info: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  };

  return (
    <div className={`p-3.5 rounded-lg border text-sm font-medium ${styles[type] || styles.error}`}>
      {message}
    </div>
  );
}
