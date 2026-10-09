import Badge from '../ui/Badge.jsx';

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
          <Badge variant="forest" className={`gap-1 ${className}`}>
            <span>💳</span> Paid
          </Badge>
        );
      case 'UNPAID_HOLD':
      case 'CREATED':
      case 'PENDING':
        return (
          <Badge variant="gold" className={`gap-1 ${className}`}>
            <span>⏳</span> Unpaid Hold
          </Badge>
        );
      case 'FAILED':
        return (
          <Badge variant="danger" className={`gap-1 ${className}`}>
            <span>❌</span> Payment Failed
          </Badge>
        );
      case 'REFUNDED':
        return (
          <Badge variant="info" className={`gap-1 ${className}`}>
            <span>↩️</span> Refunded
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

  // Booking Status Badge
  switch (normalizedStatus) {
    case 'CONFIRMED':
      return (
        <Badge variant="forest" className={`gap-1 font-bold ${className}`}>
          <span>✓</span> Confirmed
        </Badge>
      );
    case 'PENDING':
      return (
        <Badge variant="gold" className={`gap-1 font-bold ${className}`}>
          <span>⏳</span> Awaiting Payment
        </Badge>
      );
    case 'CANCELLED':
      return (
        <Badge variant="danger" className={`gap-1 font-bold ${className}`}>
          <span>🚫</span> Cancelled
        </Badge>
      );
    case 'EXPIRED':
      return (
        <Badge variant="neutral" className={`gap-1 font-bold ${className}`}>
          <span>⌛</span> Expired
        </Badge>
      );
    case 'COMPLETED':
      return (
        <Badge variant="info" className={`gap-1 font-bold ${className}`}>
          <span>🏡</span> Stay Completed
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
