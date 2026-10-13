import Badge from '../ui/Badge.jsx';
import {
  CreditCard,
  Clock,
  AlertCircle,
  RotateCcw,
  Hotel,
  Key,
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  XCircle,
} from 'lucide-react';

/**
 * Maps Booking and Payment status enums to customer-friendly badges with semantic styling
 */
export default function BookingStatusBadge({ status, type = 'booking', className = '' }) {
  if (!status) return null;

  const normalizedStatus = String(status).toUpperCase();

  if (type === 'payment') {
    switch (normalizedStatus) {
      case 'PAID':
      case 'SUCCESS':
        return (
          <Badge variant="forest" className={`gap-1 items-center ${className}`}>
            <CreditCard className="w-3.5 h-3.5" /> Paid
          </Badge>
        );
      case 'UNPAID_HOLD':
      case 'CREATED':
      case 'PENDING':
        return (
          <Badge variant="gold" className={`gap-1 items-center ${className}`}>
            <Clock className="w-3.5 h-3.5" /> Unpaid Hold
          </Badge>
        );
      case 'FAILED':
        return (
          <Badge variant="danger" className={`gap-1 items-center ${className}`}>
            <AlertCircle className="w-3.5 h-3.5" /> Payment Failed
          </Badge>
        );
      case 'REFUNDED':
        return (
          <Badge variant="info" className={`gap-1 items-center ${className}`}>
            <RotateCcw className="w-3.5 h-3.5" /> Refunded
          </Badge>
        );
      default:
        return (
          <Badge variant="neutral" className={className}>
            {normalizedStatus}
          </Badge>
        );
    }
  }

  if (type === 'stay') {
    switch (normalizedStatus) {
      case 'CHECKED_IN':
        return (
          <Badge variant="forest" className={`gap-1 font-bold items-center ${className}`}>
            <Hotel className="w-3.5 h-3.5" /> Checked In
          </Badge>
        );
      case 'CHECKED_OUT':
        return (
          <Badge variant="info" className={`gap-1 font-bold items-center ${className}`}>
            <Key className="w-3.5 h-3.5" /> Checked Out
          </Badge>
        );
      case 'NO_SHOW':
        return (
          <Badge variant="danger" className={`gap-1 font-bold items-center ${className}`}>
            <AlertTriangle className="w-3.5 h-3.5" /> No-Show
          </Badge>
        );
      case 'NOT_CHECKED_IN':
      default:
        return (
          <Badge variant="gold" className={`gap-1 font-bold items-center ${className}`}>
            <CalendarDays className="w-3.5 h-3.5" /> Not Checked In
          </Badge>
        );
    }
  }

  // Booking Status Badge
  switch (normalizedStatus) {
    case 'CONFIRMED':
      return (
        <Badge variant="forest" className={`gap-1 font-bold items-center ${className}`}>
          <CheckCircle2 className="w-3.5 h-3.5" /> Confirmed
        </Badge>
      );
    case 'PENDING':
      return (
        <Badge variant="gold" className={`gap-1 font-bold items-center ${className}`}>
          <Clock className="w-3.5 h-3.5" /> Awaiting Payment
        </Badge>
      );
    case 'CANCELLED':
      return (
        <Badge variant="danger" className={`gap-1 font-bold items-center ${className}`}>
          <XCircle className="w-3.5 h-3.5" /> Cancelled
        </Badge>
      );
    case 'EXPIRED':
      return (
        <Badge variant="neutral" className={`gap-1 font-bold items-center ${className}`}>
          <Clock className="w-3.5 h-3.5" /> Expired
        </Badge>
      );
    case 'COMPLETED':
      return (
        <Badge variant="info" className={`gap-1 font-bold items-center ${className}`}>
          <Hotel className="w-3.5 h-3.5" /> Stay Completed
        </Badge>
      );
    default:
      return (
        <Badge variant="neutral" className={className}>
          {normalizedStatus}
        </Badge>
      );
  }
}
