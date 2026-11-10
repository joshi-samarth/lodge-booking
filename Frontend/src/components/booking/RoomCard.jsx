import { Link } from 'react-router-dom';
import { BedDouble, Users, Check, X, Maximize2 } from 'lucide-react';
import { formatCurrency } from '../../utils/formatCurrency.js';
import { getOptimizedImageUrl } from '../../utils/imageOptimizer.js';
import { getRoomCapacity } from '../../utils/bookingFlow.js';

const MAX_AMENITY_CHIPS = 3;

/**
 * One room in the selection grid. Only real API data is rendered; fields the
 * backend did not supply are simply omitted.
 *
 * The card is not itself a button. The photo and title link to details, and a
 * single toggle button handles selection, so there are no nested interactive controls.
 */
export default function RoomCard({
  room,
  nights = 1,
  hasDates = true,
  isSelected = false,
  fitsParty = null,
  detailsUrl,
  onToggle,
}) {
  const image =
    room.primaryImage?.url ||
    room.images?.find((img) => img.isPrimary)?.url ||
    room.images?.[0]?.url ||
    null;

  const nightly = Number(room.pricePerNight) || 0;
  const total = Number(room.estimatedSubtotal) || nightly * nights;
  const capacity = getRoomCapacity(room);
  const amenities = (room.amenities || []).filter((a) => a?.name);
  const shownAmenities = amenities.slice(0, MAX_AMENITY_CHIPS);
  const extraAmenities = amenities.length - shownAmenities.length;

  return (
    <article
      className={`flex flex-col overflow-hidden rounded-xl border bg-surface transition-colors ${
        isSelected ? 'border-accent ring-2 ring-accent/40' : 'border-border'
      }`}
    >
      <Link
        to={detailsUrl}
        className="group relative block aspect-4/3 overflow-hidden bg-surface-secondary focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
        aria-label={`View details for ${room.name}`}
      >
        {image ? (
          <img
            src={getOptimizedImageUrl(image, { width: 640 })}
            alt=""
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-foreground-secondary">
            <BedDouble className="h-7 w-7 opacity-60" aria-hidden="true" />
            <span className="text-xs font-medium">No photo yet</span>
          </div>
        )}
        {isSelected && (
          <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-accent px-2.5 py-1 text-xs font-bold text-accent-foreground">
            <Check className="h-3.5 w-3.5" aria-hidden="true" /> Selected
          </span>
        )}
      </Link>

      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="space-y-1">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-accent">
            {room.roomType?.name ? `${room.roomType.name} · ` : ''}Room {room.roomNumber}
          </p>
          <h3 className="text-base font-bold leading-snug text-foreground">
            <Link to={detailsUrl} className="hover:underline focus:outline-none focus-visible:underline">
              {room.name}
            </Link>
          </h3>
        </div>

        <ul className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-foreground-secondary">
          {capacity > 0 && (
            <li className="inline-flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
              Up to {capacity} {capacity === 1 ? 'guest' : 'guests'}
            </li>
          )}
          {room.bedConfiguration && (
            <li className="inline-flex items-center gap-1.5">
              <BedDouble className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
              {room.bedConfiguration}
            </li>
          )}
          {room.floor !== null && room.floor !== undefined && room.floor !== '' && (
            <li className="inline-flex items-center gap-1.5">
              <Maximize2 className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
              Floor {room.floor}
            </li>
          )}
        </ul>

        {shownAmenities.length > 0 && (
          <ul className="flex flex-wrap gap-1.5" aria-label="Room amenities">
            {shownAmenities.map((a) => (
              <li
                key={a.id || a.name}
                className="rounded-md bg-surface-secondary px-2 py-1 text-[11px] font-medium text-foreground-secondary"
              >
                {a.name}
              </li>
            ))}
            {extraAmenities > 0 && (
              <li className="rounded-md px-1 py-1 text-[11px] font-medium text-foreground-secondary">
                +{extraAmenities} more
              </li>
            )}
          </ul>
        )}

        {fitsParty === false && (
          <p className="text-xs text-foreground-secondary">
            Does not fit your whole party alone. Combine with another room.
          </p>
        )}

        <div className="mt-auto space-y-3 border-t border-border pt-3">
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="text-lg font-bold leading-none text-foreground">
                {formatCurrency(nightly)}
                <span className="text-xs font-medium text-foreground-secondary"> / night</span>
              </p>
              {hasDates && nights > 0 && (
                <p className="mt-1 text-xs text-foreground-secondary">
                  {formatCurrency(total)} for {nights} {nights === 1 ? 'night' : 'nights'}
                </p>
              )}
            </div>
          </div>

          {hasDates ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onToggle}
                aria-pressed={isSelected}
                className={`inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface ${
                  isSelected
                    ? 'border border-accent bg-surface text-foreground hover:bg-surface-secondary'
                    : 'bg-primary text-primary-foreground hover:opacity-90'
                }`}
              >
                {isSelected ? (
                  <>
                    <Check className="h-4 w-4 text-accent" aria-hidden="true" /> Selected
                  </>
                ) : (
                  'Select room'
                )}
              </button>
              {isSelected && (
                <button
                  type="button"
                  onClick={onToggle}
                  className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-lg border border-border text-foreground-secondary hover:bg-surface-secondary focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  aria-label={`Remove ${room.name} from your selection`}
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
          ) : (
            <p className="text-xs text-foreground-secondary">Choose dates above to select this room.</p>
          )}
        </div>
      </div>
    </article>
  );
}
