import Button from './Button.jsx';
import { Hotel } from 'lucide-react';
import { Link } from 'react-router-dom';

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
    <div className={`bg-white dark:bg-[#1B2A32] p-10 text-center rounded-xl border border-[#DCD7CF] dark:border-[#40515A] shadow-xs space-y-4 max-w-lg mx-auto my-6 text-[#1F3442] dark:text-[#F7F5F0] ${className}`}>
      <div className="w-12 h-12 rounded-xl bg-[#F0EBE4] dark:bg-[#243640] text-[#1F3442] dark:text-[#D79B72] flex items-center justify-center mx-auto text-xl font-bold">
        {icon || <Hotel className="w-6 h-6 text-[#1F3442] dark:text-[#D79B72]" />}
      </div>
      <div className="space-y-1">
        <h3 className="text-sm sm:text-base font-bold text-[#1F3442] dark:text-[#F7F5F0]">{title || 'No Items Found'}</h3>
        {description && (
          <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] max-w-xs mx-auto leading-relaxed">
            {description}
          </p>
        )}
      </div>
      {(actionLabel && (onAction || actionTo)) && (
        <div className="pt-2">
          {actionTo ? (
            <Link to={actionTo}>
              <Button type="button" variant="primary" className="text-xs py-2 px-5">
                {actionLabel}
              </Button>
            </Link>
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
