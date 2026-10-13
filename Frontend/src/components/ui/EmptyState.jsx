import Button from './Button.jsx';
import { Hotel } from 'lucide-react';

export default function EmptyState({
  icon,
  title,
  description,
  actionLabel,
  onAction,
  actionTo,
  className = '',
}) {
  return (
    <div className={`bg-white p-12 text-center rounded-2xl border border-[#EDE6DB] shadow-xs space-y-4 max-w-lg mx-auto my-6 ${className}`}>
      <div className="w-14 h-14 rounded-2xl bg-[#EDE6DB]/60 text-[#23473D] flex items-center justify-center mx-auto text-2xl font-bold">
        {icon || <Hotel className="w-6 h-6 text-[#23473D]" />}
      </div>
      <div className="space-y-1">
        <h3 className="text-base font-bold text-[#252A27]">{title || 'No Items Found'}</h3>
        {description && (
          <p className="text-xs text-[#717A74] max-w-xs mx-auto leading-relaxed">
            {description}
          </p>
        )}
      </div>
      {(actionLabel && (onAction || actionTo)) && (
        <div className="pt-2">
          {actionTo ? (
            <a href={actionTo}>
              <Button type="button" variant="primary" className="text-xs py-2 px-5">
                {actionLabel}
              </Button>
            </a>
          ) : (
            <Button type="button" onClick={onAction} variant="primary" className="text-xs py-2 px-5">
              {actionLabel}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
