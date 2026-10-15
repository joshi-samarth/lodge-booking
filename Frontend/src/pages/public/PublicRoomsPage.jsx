import { useEffect, useState } from 'react';
import { useSearchParams, Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { lodgeApi } from '../../api/lodge.api.js';
import { roomApi } from '../../api/room.api.js';
import { availabilityApi } from '../../api/availability.api.js';
import { formatCurrency } from '../../utils/formatCurrency.js';
import { calculateNights, isValidCalendarDate } from '../../utils/dateValidation.js';
import { useBooking } from '../../hooks/useBooking.js';
import Button from '../../components/ui/Button.jsx';
import Card from '../../components/ui/Card.jsx';
import Badge from '../../components/ui/Badge.jsx';
import PageHeader from '../../components/ui/PageHeader.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import Modal from '../../components/ui/Modal.jsx';
import BookingSearch from '../../components/booking/BookingSearch.jsx';
import BookingSummary from '../../components/booking/BookingSummary.jsx';
import { AlertTriangle, DoorOpen, CheckCircle2, Sparkles, X, Check, BedDouble } from 'lucide-react';

export default function PublicRoomsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const {
    searchCriteria,
    setSearchCriteria,
    selectedRooms,
    toggleRoomSelection,
    removeRoomSelection,
    clearRoomSelection,
    isRoomSelected,
    totalEstimatedSubtotal,
  } = useBooking();

  const checkInParam = searchParams.get('checkIn') || searchCriteria.checkIn || '';
  const checkOutParam = searchParams.get('checkOut') || searchCriteria.checkOut || '';
  const adultsParam = searchParams.get('adults') || String(searchCriteria.adults || 2);
  const childrenParam = searchParams.get('children') || String(searchCriteria.children || 0);
  const roomTypeIdParam = searchParams.get('roomTypeId') || searchCriteria.roomTypeId || '';
  const pageParam = Number(searchParams.get('page')) || 1;

  const hasValidDates =
    isValidCalendarDate(checkInParam) &&
    isValidCalendarDate(checkOutParam) &&
    checkOutParam > checkInParam;

  const nights = hasValidDates ? calculateNights(checkInParam, checkOutParam) : 1;

  const [showNextStepModal, setShowNextStepModal] = useState(false);

  // Sync search criteria to context
  useEffect(() => {
    if (hasValidDates) {
      if (
        searchCriteria.checkIn !== checkInParam ||
        searchCriteria.checkOut !== checkOutParam ||
        searchCriteria.adults !== Number(adultsParam) ||
        searchCriteria.children !== Number(childrenParam) ||
        searchCriteria.roomTypeId !== roomTypeIdParam
      ) {
        setSearchCriteria({
          checkIn: checkInParam,
          checkOut: checkOutParam,
          adults: Number(adultsParam),
          children: Number(childrenParam),
          roomTypeId: roomTypeIdParam,
        });
      }
    }
  }, [checkInParam, checkOutParam, adultsParam, childrenParam, roomTypeIdParam, hasValidDates, searchCriteria, setSearchCriteria]);

  // 1. Fetch Primary Lodge
  const { data: lodgeData } = useQuery({
    queryKey: ['public-lodge'],
    queryFn: async () => {
      const res = await lodgeApi.getAllLodges();
      return res?.data?.[0] || null;
    },
  });

  const lodge = lodgeData;

  // 2. Fetch Availability OR Public Rooms Catalog
  const {
    data: availabilityData,
    isLoading: isAvailabilityLoading,
    isError: isAvailabilityError,
    error: availabilityError,
  } = useQuery({
    queryKey: [
      'public-availability',
      lodge?.id,
      checkInParam,
      checkOutParam,
      adultsParam,
      childrenParam,
      roomTypeIdParam,
      pageParam,
    ],
    queryFn: () =>
      availabilityApi.getAvailability({
        lodgeId: lodge?.id,
        checkIn: checkInParam,
        checkOut: checkOutParam,
        adults: Number(adultsParam),
        children: Number(childrenParam),
        roomTypeId: roomTypeIdParam || undefined,
        page: pageParam,
        limit: 12,
      }),
    enabled: Boolean(hasValidDates),
  });

  // Fallback public room catalog query (when no stay dates selected)
  const {
    data: roomsCatalogData,
    isLoading: isCatalogLoading,
    isError: isCatalogError,
    error: catalogError,
  } = useQuery({
    queryKey: ['public-rooms-catalog', lodge?.id, roomTypeIdParam],
    queryFn: () =>
      roomApi.getRooms({
        lodgeId: lodge?.id,
        roomTypeId: roomTypeIdParam || undefined,
      }),
    enabled: !hasValidDates,
  });

  const isLoading = hasValidDates ? isAvailabilityLoading : isCatalogLoading;
  const isError = hasValidDates ? isAvailabilityError : isCatalogError;
  const error = hasValidDates ? availabilityError : catalogError;

  const roomsList = hasValidDates
    ? availabilityData?.data?.rooms || []
    : roomsCatalogData?.data || [];

  const pagination = availabilityData?.data?.pagination;

  const handleClearDates = () => {
    setSearchParams({});
    clearRoomSelection();
  };

  const currentQueryString = searchParams.toString();

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10">
      {/* Page Title Header */}
      <PageHeader
        title={hasValidDates ? 'Available Physical Rooms' : 'Physical Accommodations & Rates'}
        subtitle={
          hasValidDates
            ? `Showing available rooms at ${lodge?.name || 'our lodge'} for ${checkInParam} to ${checkOutParam} (${nights} ${nights === 1 ? 'Night' : 'Nights'}).`
            : `Explore physical room choices at ${lodge?.name || 'our lodge'}. Enter stay dates above to check real-time availability.`
        }
      />

      {/* Date Search Bar Component */}
      <BookingSearch
        initialCheckIn={checkInParam}
        initialCheckOut={checkOutParam}
        initialAdults={Number(adultsParam)}
        initialChildren={Number(childrenParam)}
        initialRoomTypeId={roomTypeIdParam}
        variant="card"
      />

      {/* Active Stay Filter Banner */}
      {hasValidDates && (
        <div className="p-4 bg-white dark:bg-[#1B2A32] border border-[#DCD7CF] dark:border-[#40515A] rounded-xl flex flex-wrap items-center justify-between gap-4 text-xs font-semibold text-[#1F3442] dark:text-[#F7F5F0] shadow-xs">
          <div className="flex items-center gap-3">
            <Sparkles className="w-5 h-5 text-[#B77952] shrink-0" />
            <div>
              <p className="font-bold text-[#1F3442] dark:text-[#F7F5F0] text-sm">
                Stay Filter Active: {checkInParam} → {checkOutParam} ({nights} {nights === 1 ? 'Night' : 'Nights'})
              </p>
              <p className="text-[#38444B] dark:text-[#CDD5D8] text-xs">
                Guests: {adultsParam} Adults{Number(childrenParam) > 0 ? `, ${childrenParam} Children` : ''} • Real physical room inventory verified
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClearDates}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#F7F5F0] dark:bg-[#243640] hover:bg-[#F0EBE4] dark:hover:bg-[#2B3D47] border border-[#DCD7CF] dark:border-[#40515A] text-[#1F3442] dark:text-[#F7F5F0] rounded-lg font-semibold text-xs shadow-xs transition-colors cursor-pointer"
          >
            Clear Date Search <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main Grid: Rooms Catalog + Summary Sidebar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: Physical Room Cards (8 cols if selection active, 12 if empty) */}
        <div className={selectedRooms.length > 0 ? 'lg:col-span-8 space-y-6' : 'lg:col-span-12 space-y-6'}>
          {isLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              <Skeleton variant="card" count={6} />
            </div>
          ) : isError ? (
            <EmptyState
              icon={<AlertTriangle className="w-8 h-8 text-[#DC2626]" />}
              title="Could Not Fetch Availability"
              description={error?.response?.data?.message || error?.message || 'Unable to retrieve physical room listings.'}
            />
          ) : roomsList.length === 0 ? (
            <EmptyState
              icon={<DoorOpen className="w-8 h-8 text-[#1F3442] dark:text-[#D79B72]" />}
              title={hasValidDates ? 'No Rooms Available For Selected Dates' : 'No Rooms Found'}
              description={
                hasValidDates
                  ? 'All physical rooms are either reserved or scheduled for maintenance during these exact dates. Try modifying check-in or check-out dates.'
                  : 'No active physical rooms found matching your criteria.'
              }
              actionLabel="Change Search Dates"
              onAction={handleClearDates}
            />
          ) : (
            <div
              className={`grid grid-cols-1 sm:grid-cols-2 ${
                selectedRooms.length > 0 ? 'lg:grid-cols-2' : 'lg:grid-cols-3'
              } gap-6`}
            >
              {roomsList.map((room) => {
                const isSelected = isRoomSelected(room.id);

                // Derived data
                const primaryImg =
                  room.primaryImage?.url ||
                  room.images?.find((img) => img.isPrimary)?.url ||
                  room.images?.[0]?.url;

                const roomTypeName = room.roomType?.name || 'Standard Room';

                const nightlyPrice = Number(room.pricePerNight) || 0;
                const estimatedSubtotal = room.estimatedSubtotal || (hasValidDates ? nightlyPrice * nights : nightlyPrice);

                return (
                  <Card
                    key={room.id}
                    hoverable
                    className={`group p-0 overflow-hidden flex flex-col justify-between transition-all duration-200 border-[#DCD7CF] dark:border-[#40515A] ${
                      isSelected
                        ? 'ring-2 ring-[#B77952] border-[#B77952] bg-white dark:bg-[#1B2A32]'
                        : ''
                    }`}
                  >
                    {/* Primary Room Image */}
                    <div className="relative aspect-4/3 w-full bg-[#F0EBE4] dark:bg-[#101A20] overflow-hidden flex items-center justify-center">
                      {primaryImg ? (
                        <img
                          src={primaryImg}
                          alt={room.name}
                          loading="lazy"
                          onError={(e) => {
                            e.target.style.display = 'none';
                            const fallback = e.target.parentElement.querySelector('.image-fallback-placeholder');
                            if (fallback) fallback.style.display = 'flex';
                          }}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      ) : null}
                      <div className={`image-fallback-placeholder w-full h-full flex flex-col items-center justify-center text-[#38444B] dark:text-[#CDD5D8] ${primaryImg ? 'hidden' : 'flex'}`}>
                        <BedDouble className="w-8 h-8 text-[#B77952] mb-1.5 opacity-60" />
                        <span className="text-xs font-semibold">Room Preview</span>
                      </div>

                      {/* Room Number Badge */}
                      <div className="absolute top-3 left-3 bg-[#1F3442]/90 text-white px-2.5 py-1 rounded text-xs font-semibold font-mono shadow-xs">
                        Room {room.roomNumber}
                      </div>

                      {/* Category Badge */}
                      <div className="absolute bottom-3 left-3">
                        <Badge variant="copper">{roomTypeName}</Badge>
                      </div>

                      {/* Selection Checked Badge */}
                      {isSelected && (
                        <div className="absolute top-3 right-3 bg-[#B77952] text-white px-3 py-1 rounded-full text-xs font-bold shadow-md flex items-center gap-1">
                          <Check className="w-3.5 h-3.5" /> Selected
                        </div>
                      )}
                    </div>

                    {/* Content Area */}
                    <div className="p-5 space-y-4 flex-1 flex flex-col justify-between">
                      <div>
                        <h3 className="text-base font-bold text-[#1F3442] dark:text-[#F7F5F0] transition-colors">
                          {room.name}
                        </h3>
                        <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] mt-1 line-clamp-2">
                          {room.description || 'Comfortable physical room with high quality bedding and amenities.'}
                        </p>
                      </div>

                      {/* Capacity & Price */}
                      <div className="space-y-3 pt-3 border-t border-[#DCD7CF] dark:border-[#40515A]">
                        <div className="flex items-center justify-between text-xs text-[#38444B] dark:text-[#CDD5D8]">
                          <span>Max Capacity:</span>
                          <span className="font-semibold text-[#1F3442] dark:text-[#F7F5F0]">
                            {room.maxAdults} Adults{room.maxChildren > 0 ? `, ${room.maxChildren} Children` : ''}
                          </span>
                        </div>

                        {/* Estimated Stay Total Display */}
                        <div className="bg-[#F0EBE4] dark:bg-[#101A20] p-3 rounded-lg border border-[#DCD7CF] dark:border-[#40515A] space-y-1">
                          <div className="flex items-baseline justify-between">
                            <span className="text-xs text-[#38444B] dark:text-[#CDD5D8]">Nightly Rate:</span>
                            <span className="text-xs font-bold text-[#1F3442] dark:text-[#F7F5F0]">
                              {formatCurrency(nightlyPrice)} / night
                            </span>
                          </div>

                          {hasValidDates && (
                            <div className="flex items-baseline justify-between border-t border-[#DCD7CF] dark:border-[#40515A] pt-1 font-bold text-xs text-[#1F3442] dark:text-[#F7F5F0]">
                              <span>Stay Subtotal ({nights} {nights === 1 ? 'night' : 'nights'}):</span>
                              <span className="text-base font-extrabold">{formatCurrency(estimatedSubtotal)}</span>
                            </div>
                          )}
                        </div>

                        {/* Card Buttons */}
                        <div className="grid grid-cols-2 gap-2 pt-1">
                          <Link
                            to={`/rooms/${room.id}${currentQueryString ? `?${currentQueryString}` : ''}`}
                            className="w-full"
                          >
                            <Button type="button" variant="outline" className="w-full text-xs py-2">
                              View Details
                            </Button>
                          </Link>

                          <Button
                            type="button"
                            variant={isSelected ? 'secondary' : 'primary'}
                            onClick={() => toggleRoomSelection({ ...room, pricePerNight: nightlyPrice, estimatedSubtotal })}
                            className="w-full text-xs py-2 shadow-xs"
                          >
                            {isSelected ? 'Deselect' : '+ Select Room'}
                          </Button>
                        </div>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )} 

          {/* Pagination Controls */}
          {hasValidDates && pagination && pagination.totalPages > 1 && (
            <div className="flex items-center justify-between pt-6 border-t border-[#EDE6DB]">
              <span className="text-xs font-semibold text-[#717A74]">
                Page {pagination.page} of {pagination.totalPages} ({pagination.totalItems} total physical rooms)
              </span>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={!pagination.hasPrevPage}
                  onClick={() => {
                    searchParams.set('page', String(pagination.page - 1));
                    setSearchParams(searchParams);
                  }}
                  className="text-xs py-1.5 px-3"
                >
                  ← Prev
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  disabled={!pagination.hasNextPage}
                  onClick={() => {
                    searchParams.set('page', String(pagination.page + 1));
                    setSearchParams(searchParams);
                  }}
                  className="text-xs py-1.5 px-3"
                >
                  Next →
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Persistent Booking Summary Sidebar (4 cols when rooms selected) */}
        {selectedRooms.length > 0 && (
          <div className="lg:col-span-4 sticky top-24">
            <BookingSummary
              selectedRooms={selectedRooms}
              checkIn={checkInParam}
              checkOut={checkOutParam}
              nights={nights}
              adults={Number(adultsParam)}
              children={Number(childrenParam)}
              totalEstimatedSubtotal={totalEstimatedSubtotal}
              onRemoveRoom={removeRoomSelection}
              onClearSelection={clearRoomSelection}
              onProceed={() => navigate('/checkout')}
            />
          </div>
        )}
      </div>

      {/* Next Step Readiness Modal (F2 Handoff) */}
      <Modal
        isOpen={showNextStepModal}
        onClose={() => setShowNextStepModal(false)}
        title="Ready for Guest Booking Creation"
      >
        <div className="space-y-4 text-center py-2">
          <div className="w-14 h-14 rounded-2xl bg-sand-light dark:bg-navy-800 text-copper flex items-center justify-center mx-auto border border-border dark:border-navy-700">
            <CheckCircle2 className="w-8 h-8 text-success" />
          </div>
          <div>
            <h3 className="text-base font-bold text-navy dark:text-ivory">Physical Room Selection Complete</h3>
            <p className="text-xs text-slate dark:text-slate-light max-w-sm mx-auto mt-2 leading-relaxed">
              You have selected <strong>{selectedRooms.length} {selectedRooms.length === 1 ? 'room' : 'rooms'}</strong> for {nights} {nights === 1 ? 'night' : 'nights'} ({checkInParam} to {checkOutParam}).
            </p>
            <p className="text-xs text-copper dark:text-copper-light font-bold mt-2">
              Estimated Total: {formatCurrency(totalEstimatedSubtotal)}
            </p>
          </div>
          <div className="p-3 bg-sand-light/50 dark:bg-navy-850 border border-border dark:border-navy-700 rounded-xl text-left text-xs text-slate dark:text-slate-light">
            <p className="font-semibold text-navy dark:text-ivory">Guest Checkout Ready:</p>
            <p className="mt-1">
              Guest details submission, atomic transaction reservation hold, and secure checkout are ready.
            </p>
          </div>
          <div className="pt-4 border-t border-[#EDE6DB]/60 flex justify-center">
            <Button type="button" variant="gold" onClick={() => setShowNextStepModal(false)}>
              Back to Room Listings
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
