import { formatCurrency } from '../../utils/formatCurrency.js';
import Button from '../ui/Button.jsx';
import Badge from '../ui/Badge.jsx';
import Card from '../ui/Card.jsx';
import { BedDouble } from 'lucide-react';

export default function BookingSummary({
  selectedRooms = [],
  checkIn = '',
  checkOut = '',
  nights = 0,
  adults = 2,
  children = 0,
  totalEstimatedSubtotal = 0,
  onRemoveRoom = null,
  onClearSelection = null,
  onProceed = null,
  className = '',
}) {
  if (selectedRooms.length === 0) {
    return (
      <Card className={`p-6 bg-[#FAF8F4] border border-[#EDE6DB] text-center space-y-3 ${className}`}>
        <div className="w-12 h-12 rounded-2xl bg-[#EDE6DB]/60 text-[#23473D] flex items-center justify-center mx-auto">
          <BedDouble className="w-6 h-6 text-[#23473D]" />
        </div>
        <h4 className="font-bold text-[#252A27] text-sm font-serif">No Rooms Selected</h4>
        <p className="text-xs text-[#717A74] max-w-xs mx-auto">
          Select one or more available physical rooms above to build your stay reservation summary.
        </p>
      </Card>
    );
  }

  const effectiveNights = nights || 1;

  return (
    <Card className={`p-6 bg-[#FAF8F4] border border-[#EDE6DB] shadow-lg space-y-5 ${className}`}>
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[#EDE6DB] pb-3">
        <div>
          <span className="text-[10px] font-bold text-[#B78A50] uppercase tracking-widest">Reservation Draft</span>
          <h3 className="font-bold text-[#252A27] text-lg font-serif">Booking Summary</h3>
        </div>
        {onClearSelection && (
          <button
            type="button"
            onClick={onClearSelection}
            className="text-xs font-semibold text-red-600 hover:underline"
          >
            Clear All
          </button>
        )}
      </div>

      {/* Stay Details Banner */}
      <div className="p-3.5 bg-white rounded-xl border border-[#EDE6DB] space-y-2 text-xs">
        <div className="flex items-center justify-between font-bold text-[#23473D]">
          <span>Stay Dates:</span>
          <Badge variant="forest">
            {checkIn || 'Dates Not Set'} → {checkOut || ''}
          </Badge>
        </div>
        <div className="flex items-center justify-between text-[#717A74]">
          <span>Stay Duration:</span>
          <span className="font-bold text-[#252A27]">{effectiveNights} {effectiveNights === 1 ? 'Night' : 'Nights'}</span>
        </div>
        <div className="flex items-center justify-between text-[#717A74]">
          <span>Guests:</span>
          <span className="font-bold text-[#252A27]">
            {adults} Adults{children > 0 ? `, ${children} Children` : ''}
          </span>
        </div>
      </div>

      {/* Selected Physical Rooms List */}
      <div className="space-y-3">
        <h4 className="text-xs font-bold text-[#252A27] uppercase tracking-wider">
          Selected Rooms ({selectedRooms.length})
        </h4>

        <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
          {selectedRooms.map((room) => {
            const nightlyPrice = Number(room.pricePerNight) || 0;
            const roomSubtotal = nightlyPrice * effectiveNights;

            return (
              <div
                key={room.id}
                className="p-3 bg-white rounded-xl border border-[#EDE6DB] flex items-center justify-between gap-3 text-xs"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-[#23473D] bg-[#23473D]/10 px-1.5 py-0.5 rounded text-[11px]">
                      Room {room.roomNumber}
                    </span>
                    <span className="font-bold text-[#252A27] truncate">{room.name}</span>
                  </div>
                  <p className="text-[11px] text-[#717A74]">
                    {formatCurrency(nightlyPrice)} / night × {effectiveNights} {effectiveNights === 1 ? 'night' : 'nights'}
                  </p>
                </div>

                <div className="flex items-center gap-3 flex-shrink-0">
                  <span className="font-extrabold text-[#23473D] text-sm">
                    {formatCurrency(roomSubtotal)}
                  </span>

                  {onRemoveRoom && (
                    <button
                      type="button"
                      onClick={() => onRemoveRoom(room.id)}
                      className="text-red-500 hover:text-red-700 font-bold text-base px-1"
                      title="Remove room from selection"
                    >
                      ×
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Pricing Calculation & Disclaimer */}
      <div className="pt-3 border-t border-[#EDE6DB] space-y-2">
        <div className="flex items-center justify-between text-sm">
          <span className="font-bold text-[#252A27]">Estimated Total Subtotal:</span>
          <span className="text-2xl font-black text-[#23473D]">
            {formatCurrency(totalEstimatedSubtotal)}
          </span>
        </div>

        <p className="text-[11px] text-[#717A74] italic leading-tight">
          * Estimated amount derived from physical room rate snapshots. Final price and taxes will be confirmed by backend on booking creation.
        </p>
      </div>

      {/* Action CTA */}
      <Button
        type="button"
        variant="gold"
        onClick={onProceed}
        className="w-full py-3 text-xs font-bold uppercase tracking-wider shadow-md shadow-[#B78A50]/20"
      >
        Continue with Selected Stay ({selectedRooms.length} {selectedRooms.length === 1 ? 'Room' : 'Rooms'}) →
      </Button>
    </Card>
  );
}
