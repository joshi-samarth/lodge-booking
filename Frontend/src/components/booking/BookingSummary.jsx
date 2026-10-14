import { formatCurrency } from '../../utils/formatCurrency.js';
import Button from '../ui/Button.jsx';
import Badge from '../ui/Badge.jsx';
import Card from '../ui/Card.jsx';
import { BedDouble, X } from 'lucide-react';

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
      <Card className={`p-6 bg-white dark:bg-[#1B2A32] border border-[#DCD7CF] dark:border-[#40515A] text-center space-y-3 ${className}`}>
        <div className="w-12 h-12 rounded-xl bg-[#F0EBE4] dark:bg-[#243640] text-[#1F3442] dark:text-[#D79B72] flex items-center justify-center mx-auto">
          <BedDouble className="w-6 h-6 text-[#1F3442] dark:text-[#D79B72]" />
        </div>
        <h4 className="font-bold text-[#1F3442] dark:text-[#F7F5F0] text-sm">No Rooms Selected</h4>
        <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] max-w-xs mx-auto">
          Select one or more available physical rooms to build your stay reservation summary.
        </p>
      </Card>
    );
  }

  const effectiveNights = nights || 1;

  return (
    <Card className={`p-6 bg-white dark:bg-[#1B2A32] border border-[#DCD7CF] dark:border-[#40515A] shadow-md space-y-5 text-[#1F3442] dark:text-[#F7F5F0] ${className}`}>
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[#DCD7CF] dark:border-[#40515A] pb-3">
        <div>
          <span className="text-[10px] font-bold text-[#B77952] dark:text-[#D79B72] uppercase tracking-wider">Reservation Draft</span>
          <h3 className="font-bold text-[#1F3442] dark:text-[#F7F5F0] text-base">Booking Summary</h3>
        </div>
        {onClearSelection && (
          <button
            type="button"
            onClick={onClearSelection}
            className="text-xs font-semibold text-[#DC2626] hover:underline cursor-pointer"
          >
            Clear All
          </button>
        )}
      </div>

      {/* Stay Details Banner */}
      <div className="p-3.5 bg-[#F7F5F0] dark:bg-[#101A20] rounded-lg border border-[#DCD7CF] dark:border-[#40515A] space-y-2 text-xs">
        <div className="flex items-center justify-between font-semibold text-[#1F3442] dark:text-[#F7F5F0]">
          <span>Stay Dates:</span>
          <Badge variant="navy">
            {checkIn || 'Dates Not Set'} → {checkOut || ''}
          </Badge>
        </div>
        <div className="flex items-center justify-between text-[#38444B] dark:text-[#CDD5D8]">
          <span>Stay Duration:</span>
          <span className="font-bold text-[#1F3442] dark:text-[#F7F5F0]">{effectiveNights} {effectiveNights === 1 ? 'Night' : 'Nights'}</span>
        </div>
        <div className="flex items-center justify-between text-[#38444B] dark:text-[#CDD5D8]">
          <span>Guests:</span>
          <span className="font-bold text-[#1F3442] dark:text-[#F7F5F0]">
            {adults} Adults{children > 0 ? `, ${children} Children` : ''}
          </span>
        </div>
      </div>

      {/* Selected Physical Rooms List */}
      <div className="space-y-3">
        <h4 className="text-xs font-bold text-[#1F3442] dark:text-[#F7F5F0] uppercase tracking-wider">
          Selected Rooms ({selectedRooms.length})
        </h4>

        <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
          {selectedRooms.map((room) => {
            const nightlyPrice = Number(room.pricePerNight) || 0;
            const roomSubtotal = nightlyPrice * effectiveNights;

            return (
              <div
                key={room.id}
                className="p-3 bg-[#F7F5F0] dark:bg-[#101A20] rounded-lg border border-[#DCD7CF] dark:border-[#40515A] flex items-center justify-between gap-3 text-xs"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-[#1F3442] dark:text-[#F7F5F0] bg-white dark:bg-[#243640] px-1.5 py-0.5 rounded text-[11px] border border-[#DCD7CF] dark:border-[#40515A]">
                      Room {room.roomNumber}
                    </span>
                    <span className="font-semibold text-[#1F3442] dark:text-[#F7F5F0] truncate">{room.name}</span>
                  </div>
                  <p className="text-[11px] text-[#38444B] dark:text-[#CDD5D8]">
                    {formatCurrency(nightlyPrice)} / night × {effectiveNights} {effectiveNights === 1 ? 'night' : 'nights'}
                  </p>
                </div>

                <div className="flex items-center gap-3 flex-shrink-0">
                  <span className="font-bold text-[#1F3442] dark:text-[#F7F5F0] text-sm">
                    {formatCurrency(roomSubtotal)}
                  </span>

                  {onRemoveRoom && (
                    <button
                      type="button"
                      onClick={() => onRemoveRoom(room.id)}
                      className="text-[#DC2626] hover:text-red-700 p-1 rounded hover:bg-white dark:hover:bg-[#243640] cursor-pointer"
                      title="Remove room from selection"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Pricing Calculation & Disclaimer */}
      <div className="pt-3 border-t border-[#DCD7CF] dark:border-[#40515A] space-y-2">
        <div className="flex items-center justify-between text-sm">
          <span className="font-bold text-[#1F3442] dark:text-[#F7F5F0]">Estimated Total Subtotal:</span>
          <span className="text-xl font-bold text-[#1F3442] dark:text-[#F7F5F0]">
            {formatCurrency(totalEstimatedSubtotal)}
          </span>
        </div>

        <p className="text-[11px] text-[#38444B] dark:text-[#CDD5D8] leading-tight">
          * Estimated amount derived from room rate snapshots. Taxes will be confirmed on booking creation.
        </p>
      </div>

      {/* Action CTA */}
      <Button
        type="button"
        variant="primary"
        onClick={onProceed}
        className="w-full py-3 text-xs font-bold uppercase tracking-wider shadow-sm"
      >
        Continue with Selected Stay ({selectedRooms.length} {selectedRooms.length === 1 ? 'Room' : 'Rooms'}) →
      </Button>
    </Card>
  );
}
