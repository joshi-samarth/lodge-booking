import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import Badge from '../ui/Badge.jsx';
import Button from '../ui/Button.jsx';
import { AlertTriangle, Clock, RefreshCw } from 'lucide-react';

export default function HoldCountdown({
  expiresAt,
  onExpire = null,
  isVerifying = false,
  onCheckAvailabilityAgain = null,
}) {
  const navigate = useNavigate();
  const [timeLeftMs, setTimeLeftMs] = useState(0);

  // Callers usually pass an inline function (new on every render). Keeping the latest one in a ref means the
  // timer effect does not restart on every render, and onExpire cannot trigger itself in a loop
  // (expire -> refetch -> re-render -> new callback -> expire ...), which hammered the API.
  const onExpireRef = useRef(onExpire);
  useEffect(() => {
    onExpireRef.current = onExpire;
  }, [onExpire]);
  const expiredNotifiedFor = useRef(null);

  useEffect(() => {
    if (!expiresAt) return undefined;

    const calcRemaining = () => {
      const expMs = new Date(expiresAt).getTime();
      const nowMs = Date.now();
      const diff = Math.max(0, expMs - nowMs);
      setTimeLeftMs(diff);

      // Tell the parent once per hold, as soon as it is no longer being verified
      if (diff <= 0 && !isVerifying && expiredNotifiedFor.current !== expiresAt) {
        expiredNotifiedFor.current = expiresAt;
        onExpireRef.current?.();
      }
    };

    calcRemaining();
    const interval = setInterval(calcRemaining, 1000);

    return () => clearInterval(interval);
  }, [expiresAt, isVerifying]);

  if (!expiresAt) return null;

  const totalSecs = Math.floor(timeLeftMs / 1000);
  const minutes = Math.floor(totalSecs / 60);
  const seconds = totalSecs % 60;
  const isExpired = timeLeftMs <= 0;

  const formattedTime = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;

  const handleCheckAvailability = () => {
    if (onCheckAvailabilityAgain) {
      onCheckAvailabilityAgain();
    } else {
      navigate('/rooms');
    }
  };

  // Distinct verification/reconciliation state when payment is in flight at expiration boundary
  if (isVerifying) {
    return (
      <div className="p-3.5 bg-blue-50 dark:bg-blue-950/30 border border-blue-300 dark:border-blue-700 rounded-xl text-xs font-semibold text-blue-900 dark:text-blue-200 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <RefreshCw className="w-4 h-4 animate-spin text-blue-600 flex-shrink-0" />
          <div>
            <p className="font-bold text-xs">Payment verification in progress...</p>
            <p className="text-[11px] opacity-85">Reconciling with payment gateway. Please do not close or refresh this window.</p>
          </div>
        </div>
        <Badge variant="outline" className="border-blue-400 text-blue-700 dark:text-blue-300">Verifying</Badge>
      </div>
    );
  }

  if (isExpired) {
    return (
      <div className="p-4 bg-red-50 dark:bg-red-950/30 border border-red-300 dark:border-red-800 rounded-xl text-xs font-semibold text-red-900 dark:text-red-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-2">
          <AlertTriangle className="w-5 h-5 text-red-600 flex-shrink-0" />
          <div>
            <p className="font-bold text-sm">Your room hold has expired. Please check availability again.</p>
            <p className="text-[11px] opacity-85">Rooms are no longer reserved and have been released back to general availability.</p>
          </div>
        </div>
        <Button
          type="button"
          variant="outline"
          onClick={handleCheckAvailability}
          className="whitespace-nowrap py-2 px-3.5 text-xs font-bold border-red-300 dark:border-red-700 text-red-800 dark:text-red-200 hover:bg-red-100 dark:hover:bg-red-900/40"
        >
          Check Availability Again
        </Button>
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
            {`Room held for ${formattedTime}`}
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
