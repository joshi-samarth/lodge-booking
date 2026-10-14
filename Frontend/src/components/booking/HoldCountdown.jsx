import { useState, useEffect } from 'react';
import Badge from '../ui/Badge.jsx';
import { AlertTriangle, Clock } from 'lucide-react';

export default function HoldCountdown({ expiresAt, onExpire = null, isVerifying = false }) {
  const [timeLeftMs, setTimeLeftMs] = useState(0);

  useEffect(() => {
    if (!expiresAt) return;

    const calcRemaining = () => {
      const expMs = new Date(expiresAt).getTime();
      const nowMs = Date.now();
      const diff = Math.max(0, expMs - nowMs);
      setTimeLeftMs(diff);

      if (diff <= 0 && onExpire && !isVerifying) {
        onExpire();
      }
    };

    calcRemaining();
    const interval = setInterval(calcRemaining, 1000);

    return () => clearInterval(interval);
  }, [expiresAt, onExpire, isVerifying]);

  if (!expiresAt) return null;

  const totalSecs = Math.floor(timeLeftMs / 1000);
  const minutes = Math.floor(totalSecs / 60);
  const seconds = totalSecs % 60;
  const isExpired = timeLeftMs <= 0;

  const formattedTime = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;

  if (isExpired) {
    return (
      <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs font-semibold text-red-800 flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5">
          <AlertTriangle className="w-4 h-4 text-red-600" />
          <span>Reservation hold expired ({formattedTime})</span>
        </span>
        <Badge variant="danger">Expired</Badge>
      </div>
    );
  }

  const isUrgent = totalSecs < 180; // Less than 3 minutes remaining

  return (
    <div
      className={`p-3.5 rounded-xl border text-xs font-semibold flex items-center justify-between gap-3 transition-colors ${
        isUrgent
          ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 animate-pulse'
          : 'bg-sand-light/50 dark:bg-navy-850 border-border dark:border-navy-700 text-navy dark:text-ivory'
      }`}
    >
      <div className="flex items-center gap-2">
        <Clock className="w-4 h-4 flex-shrink-0" />
        <div>
          <p className="font-bold text-xs">
            {isUrgent ? 'Hold expiring soon!' : 'Temporary Reservation Hold Active'}
          </p>
          <p className="text-[11px] opacity-85">
            Complete Razorpay payment to lock in your physical room reservation.
          </p>
        </div>
      </div>

      <div className="text-right flex-shrink-0">
        <span className="text-base font-mono font-extrabold block">
          {formattedTime}
        </span>
        <span className="text-[10px] uppercase font-bold tracking-wider opacity-75">
          Remaining
        </span>
      </div>
    </div>
  );
}
