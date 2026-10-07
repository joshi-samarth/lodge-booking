import { forwardRef } from 'react';

const Textarea = forwardRef(({ label, error, rows = 3, className = '', ...props }, ref) => {
  return (
    <div className="space-y-1.5 w-full">
      {label && <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wide">{label}</label>}
      <textarea
        ref={ref}
        rows={rows}
        className={`w-full px-3.5 py-2.5 bg-slate-50 border rounded-xl text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500 focus:bg-white transition-all ${
          error ? 'border-red-300 focus:ring-red-500 bg-red-50/20' : 'border-slate-200 hover:border-slate-300'
        } ${className}`}
        {...props}
      />
      {error && <p className="text-xs text-red-600 font-medium mt-1">{error}</p>}
    </div>
  );
});

Textarea.displayName = 'Textarea';
export default Textarea;
