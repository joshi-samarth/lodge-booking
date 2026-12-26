import { useQuery } from '@tanstack/react-query';
import { useParams, useSearchParams, Link, useNavigate } from 'react-router-dom';
import { roomApi } from '../../api/room.api.js';
import { lodgeApi } from '../../api/lodge.api.js';
import { imageApi } from '../../api/image.api.js';
import { cancellationRuleApi } from '../../api/cancellationRule.api.js';
import { availabilityApi } from '../../api/availability.api.js';
import { formatCurrency } from '../../utils/formatCurrency.js';
import { formatHoursDuration } from '../../utils/formatDuration.js';
import { calculateNights, isValidCalendarDate } from '../../utils/dateValidation.js';
import { getAmenityIconComponent } from '../../utils/amenityIcons.js';
import PhotoShowcase from '../../components/image/PhotoShowcase.jsx';
import { useBooking } from '../../hooks/useBooking.js';
import Button from '../../components/ui/Button.jsx';
import Card from '../../components/ui/Card.jsx';
import Badge from '../../components/ui/Badge.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import BookingSearch from '../../components/booking/BookingSearch.jsx';
import SelectionPanel from '../../components/booking/SelectionPanel.jsx';
import { estimateTotal } from '../../utils/bookingFlow.js';
import {
  DoorOpen,
  CheckCircle2,
  AlertCircle,
  Clock,
  Sparkles,
  Building,
  Check,
  ArrowLeft,
  ShieldCheck,
} from 'lucide-react';

export default function PublicRoomDetailsPage() {
  const { roomId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const checkInParam = searchParams.get('checkIn') || '';
  const checkOutParam = searchParams.get('checkOut') || '';
  const adultsParam = searchParams.get('adults') || '2';
  const childrenParam = searchParams.get('children') || '0';

  const {
    selectedRooms,
    toggleRoomSelection,
    isRoomSelected,
    removeRoomSelection,
    clearRoomSelection,
    setSearchCriteria,
  } = useBooking();

  const hasValidDates =
    isValidCalendarDate(checkInParam) &&
    isValidCalendarDate(checkOutParam) &&
    checkOutParam > checkInParam;

  const nights = hasValidDates ? calculateNights(checkInParam, checkOutParam) : 0;

  // 1. Fetch Room details
  const {
    data: roomData,
    isLoading: isRoomLoading,
    isError,
  } = useQuery({
    queryKey: ['public-room', roomId],
    queryFn: () => roomApi.getRoomById(roomId),
    enabled: Boolean(roomId),
  });

  const room = roomData?.data;
  const lodgeId = room?.lodgeId;

  // 2. Fetch Room Gallery Images
  const { data: imagesData } = useQuery({
    queryKey: ['public-room-images', roomId],
    queryFn: () => imageApi.getRoomImages(roomId),
    enabled: Boolean(roomId),
  });

  const images = imagesData?.data || [];

  // 3. Fetch Assigned Room Amenities (Dedicated In-Room)
  const { data: roomAmenitiesData } = useQuery({
    queryKey: ['public-room-amenities', roomId],
    queryFn: () => roomApi.getRoomAmenities(roomId),
    enabled: Boolean(roomId),
  });

  const roomAmenities = roomAmenitiesData?.data || [];

  // 3b. Fetch Common Lodge Amenities fallback if not directly included
  const { data: lodgeAmenitiesFallback } = useQuery({
    queryKey: ['public-lodge-amenities', lodgeId],
    queryFn: () => lodgeApi.getLodgeAmenities(lodgeId),
    enabled: Boolean(lodgeId && (!room?.lodgeAmenities || room.lodgeAmenities.length === 0)),
  });

  const effectiveLodgeAmenities =
    room?.lodgeAmenities && room.lodgeAmenities.length > 0
      ? room.lodgeAmenities
      : lodgeAmenitiesFallback?.data || [];

  // 4. Fetch Lodge Cancellation Rules
  const { data: cancellationData } = useQuery({
    queryKey: ['public-cancellation-rules', lodgeId],
    queryFn: () => cancellationRuleApi.getCancellationRules(lodgeId),
    enabled: Boolean(lodgeId),
  });

  const cancellationRules = cancellationData?.data || [];
  const sortedCancellationRules = [...cancellationRules].sort(
    (a, b) => b.minHoursBeforeCheckIn - a.minHoursBeforeCheckIn
  );

  // 5. Query Availability for this specific room when stay dates are provided.
  // Searched by dates only (same as the rooms list): passing the party size would make the backend drop every
  // room smaller than the whole party, and this page would then wrongly say the room is "booked or blocked"
  // for guests who plan to book several rooms. Capacity is checked across the selection at checkout.
  const { data: availabilityData, isFetching: isCheckingAvailability, isError: availabilityError, refetch: retryAvailability } = useQuery({
    queryKey: ['public-room-availability', roomId, lodgeId, checkInParam, checkOutParam],
    queryFn: () =>
      availabilityApi.getAvailability({
        lodgeId,
        checkIn: checkInParam,
        checkOut: checkOutParam,
        roomIds: roomId,
      }),
    enabled: Boolean(hasValidDates && lodgeId),
  });

  const availableRoomsList = availabilityData?.data?.rooms || [];
  const isRoomAvailableForDates = hasValidDates && availabilityData && !availabilityError && !isCheckingAvailability
    ? availableRoomsList.some((r) => r.id === roomId)
    : null;

  const isSelected = isRoomSelected(roomId);
  const pricePerNightNum = Number(room?.pricePerNight) || 0;
  const estimatedStaySubtotal = hasValidDates ? pricePerNightNum * nights : pricePerNightNum;

  const currentQueryString = searchParams.toString();

  // Checkout itself asks for sign-in at the point it is needed, so guests keep their progress.
  const goToCheckout = () => {
    if (hasValidDates) {
      setSearchCriteria({
        checkIn: checkInParam,
        checkOut: checkOutParam,
        adults: Number(adultsParam),
        children: Number(childrenParam),
      });
    }
    navigate('/checkout');
  };

  const handleReserveRoom = () => {
    if (!hasValidDates) {
      const searchEl = document.getElementById('room-booking-search');
      if (searchEl) searchEl.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    if (hasValidDates && !isRoomAvailableForDates) return;

    if (!isSelected) {
      toggleRoomSelection({
        ...room,
        pricePerNight: pricePerNightNum,
        estimatedSubtotal: estimatedStaySubtotal,
      });
    }

    goToCheckout();
  };

  if (isRoomLoading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-20 space-y-6">
        <Skeleton variant="text" className="h-8 w-1/3" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7">
            <Skeleton variant="rect" className="h-96" />
          </div>
          <div className="lg:col-span-5 space-y-4">
            <Skeleton variant="card" count={2} />
          </div>
        </div>
      </div>
    );
  }

  if (isError || !room) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-20 text-center">
        <EmptyState
          icon={<DoorOpen className="w-8 h-8 text-[#B77952]" />}
          title="Physical Room Not Found"
          description="The room you are looking for is unavailable or has been unlisted."
          actionLabel="Back to Rooms Listing"
          actionTo="/rooms"
        />
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-6">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-xs font-semibold text-[#B77952] dark:text-[#D79B72]">
        <Link to={`/rooms${currentQueryString ? `?${currentQueryString}` : ''}`} className="hover:underline inline-flex items-center gap-1">
          <ArrowLeft className="w-3.5 h-3.5" /> View all rooms
        </Link>
        <span>/</span>
        <span className="text-[#38444B] dark:text-[#CDD5D8]">Room {room.roomNumber}</span>
      </div>

      {/* Product-page layout: photos first, then the details and the booking panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 lg:grid-rows-[auto_1fr] gap-8 items-start">
        {/* Left Column: auto-rotating photo gallery  */}
        <div className="lg:col-span-7 lg:col-start-1 lg:row-start-1">
          <PhotoShowcase
            images={images}
            alt={`Room ${room.roomNumber} — ${room.name}`}
            thumbsPosition="left"
            aspectClassName="aspect-4/3"
          />

        </div>

        {/* Right Column: title, price, booking, then details (5 cols) */}
        <div className="lg:col-span-5 lg:col-start-8 lg:row-start-1 lg:row-span-2 space-y-6">
          <div className="space-y-3">
            <Badge variant="copper">{room.roomType?.name || 'Standard Room'}</Badge>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#1F3442] dark:text-[#F7F5F0] tracking-tight">
              Room {room.roomNumber} — {room.name}
            </h1>
            <p className="text-[#38444B] dark:text-[#CDD5D8] text-xs font-medium">
              {room.floor !== null && room.floor !== undefined && room.floor !== '' ? `Floor ${room.floor} • ` : ''}Up to {room.maxOccupancy} guests ({room.maxAdults} adults, {room.maxChildren} children)
            </p>
          </div>

          {/* Pricing & Fast Action Panel */}
          <div className="space-y-4 bg-[#F0EBE4] dark:bg-[#1B2A32] p-5 rounded-2xl border border-[#DCD7CF] dark:border-[#40515A] shadow-xs">
            <div>
              <span className="text-3xl font-bold text-[#1F3442] dark:text-[#F7F5F0]">{formatCurrency(pricePerNightNum)}</span>
              <span className="text-sm text-[#38444B] dark:text-[#CDD5D8]"> / night</span>
              {hasValidDates && (
                <p className="text-xs font-semibold text-[#B77952] dark:text-[#D79B72] mt-1">
                  Stay Total ({nights} {nights === 1 ? 'night' : 'nights'}): {formatCurrency(estimatedStaySubtotal)}
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <Button
                type="button"
                variant={isSelected ? 'secondary' : 'outline'}
                disabled={hasValidDates && !isRoomAvailableForDates}
                onClick={() =>
                  toggleRoomSelection({
                    ...room,
                    pricePerNight: pricePerNightNum,
                    estimatedSubtotal: estimatedStaySubtotal,
                  })
                }
                className="py-3 px-4 text-sm font-semibold"
              >
                {isSelected ? (
                  <span className="inline-flex items-center gap-1.5"><Check className="w-4 h-4" /> Selected</span>
                ) : (
                  '+ Select Room'
                )}
              </Button>

              <Button
                type="button"
                variant="primary"
                disabled={hasValidDates && !isRoomAvailableForDates}
                onClick={handleReserveRoom}
                className="py-3 px-4 text-sm font-bold shadow-xs"
              >
                {hasValidDates && isCheckingAvailability ? 'Checking availability…' : availabilityError ? 'Availability unknown' : hasValidDates && isRoomAvailableForDates === false
                  ? 'Unavailable'
                  : 'Reserve Room'}
              </Button>
            </div>
          </div>

          {/* Embedded Date Search Box */}
          <div id="room-booking-search">
            <BookingSearch
              initialCheckIn={checkInParam}
              initialCheckOut={checkOutParam}
              initialAdults={Number(adultsParam)}
              initialChildren={Number(childrenParam)}
              onSearch={(searchData) => {
                setSearchParams(new URLSearchParams(searchData.queryString));
              }}
              variant="card"
              compact
            />
          </div>

          {/* A failed lookup says nothing about whether this room is occupied. */}
          {hasValidDates && availabilityError && (
            <div role="alert" className="p-4 rounded-xl border border-amber-300 text-sm">
              Could not check availability. <button type="button" className="underline" onClick={() => retryAvailability()}>Try again</button>
            </div>
          )}
          {hasValidDates && !availabilityError && (
            <div
              className={`p-4 rounded-xl border text-xs font-semibold flex items-center justify-between gap-4 shadow-xs ${
                isCheckingAvailability
                  ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200'
                  : isRoomAvailableForDates
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                  : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-200'
              }`}
            >
              <div className="flex items-center gap-3">
                <span className="p-2 rounded-lg bg-white/80 dark:bg-[#1B2A32] shadow-xs shrink-0">
                  {isCheckingAvailability ? (
                    <Clock className="w-5 h-5 text-amber-600 animate-spin" />
                  ) : isRoomAvailableForDates ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                  ) : (
                    <AlertCircle className="w-5 h-5 text-rose-600" />
                  )}
                </span>
                <div>
                  <p className="font-bold text-sm">
                    {isCheckingAvailability
                      ? 'Checking room availability...'
                      : isRoomAvailableForDates
                      ? `Room ${room.roomNumber} is available for ${checkInParam} to ${checkOutParam} (${nights} ${nights === 1 ? 'night' : 'nights'}).`
                      : `Room ${room.roomNumber} is unavailable for ${checkInParam} to ${checkOutParam}.`}
                  </p>
                  <p className="text-xs opacity-90 mt-0.5">
                    {isRoomAvailableForDates
                      ? `Stay subtotal: ${formatCurrency(estimatedStaySubtotal)}`
                      : 'This room is booked or blocked during these dates. Pick different dates above.'}
                  </p>
                </div>
              </div>
            </div>
          )}
          {/* Amenities Sections with Strict Separation */}
          <div className="space-y-4">
            {/* Dedicated In-Room Amenities */}
            {roomAmenities.length > 0 && (
              <Card className="space-y-3 border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] shadow-xs">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#B77952]" />
                  <h3 className="text-base font-bold text-[#1F3442] dark:text-[#F7F5F0]">In-Room Amenities</h3>
                </div>
                <p className="text-[11px] text-[#38444B] dark:text-[#CDD5D8]">Dedicated facilities located strictly inside this physical room</p>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {roomAmenities.map((amenity) => {
                    const IconComp = getAmenityIconComponent(amenity.icon, amenity.name || amenity.amenity?.name);
                    return (
                      <div
                        key={amenity.id || amenity.amenityId}
                        className="flex items-center gap-2 p-2 rounded-lg bg-[#F0EBE4] dark:bg-[#101A20] text-[#1F3442] dark:text-[#F7F5F0] font-semibold border border-[#DCD7CF] dark:border-[#40515A]"
                      >
                        <IconComp className="w-4 h-4 text-[#B77952] shrink-0" />
                        <span>{amenity.name || amenity.amenity?.name || 'Amenity'}</span>
                      </div>
                    );
                  })}
                </div>
              </Card>
            )}

            {/* Common Lodge Amenities */}
            {effectiveLodgeAmenities && effectiveLodgeAmenities.length > 0 && (
              <Card className="space-y-3 bg-white dark:bg-[#1B2A32] border-[#DCD7CF] dark:border-[#40515A] shadow-xs">
                <div className="flex items-center gap-2">
                  <Building className="w-4 h-4 text-[#B77952]" />
                  <h3 className="text-base font-bold text-[#1F3442] dark:text-[#F7F5F0]">Common Property Amenities</h3>
                </div>
                <p className="text-[11px] text-[#38444B] dark:text-[#CDD5D8]">Shared property-wide facilities available to all lodge guests</p>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {effectiveLodgeAmenities.map((amenity) => {
                    const IconComp = getAmenityIconComponent(amenity.icon, amenity.name || amenity.amenity?.name);
                    return (
                      <div
                        key={amenity.id || amenity.amenityId}
                        className="flex items-center gap-2 p-2 rounded-lg bg-[#F7F5F0] dark:bg-[#101A20] border border-[#DCD7CF] dark:border-[#40515A] text-[#1F3442] dark:text-[#F7F5F0] font-medium"
                      >
                        <IconComp className="w-4 h-4 text-[#1EAA64] shrink-0" />
                        <span>{amenity.name || amenity.amenity?.name || 'Amenity'}</span>
                      </div>
                    );
                  })}
                </div>
              </Card>
            )}
          </div>

          {/* Selected Reservation Summary */}
          {selectedRooms.length > 0 && (
            <SelectionPanel
              rooms={selectedRooms}
              checkIn={checkInParam}
              checkOut={checkOutParam}
              nights={nights || 1}
              adults={Number(adultsParam)}
              children={Number(childrenParam)}
              total={estimateTotal(selectedRooms, nights || 1)}
              onRemove={removeRoomSelection}
              onClear={clearRoomSelection}
              onContinue={goToCheckout}
              continueLabel="Continue to details"
              disabled={!hasValidDates}
            />
          )}
        </div>
        {/* Details under the photos on large screens; after the booking panel on phones */}
        <div className="lg:col-span-7 lg:col-start-1 lg:row-start-2 space-y-6">
            {/* Room Overview */}
            <Card className="space-y-3 border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] shadow-xs">
              <h3 className="text-base font-bold text-[#1F3442] dark:text-[#F7F5F0]">Room Overview</h3>
              <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] leading-relaxed">
                {room.description || 'This physical room offers high quality furnishings, daily housekeeping support, and comfortable sleeping arrangements for guests.'}
              </p>
            </Card>

            {/* Specifications */}
            <Card className="space-y-3 border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] shadow-xs">
              <h3 className="text-base font-bold text-[#1F3442] dark:text-[#F7F5F0]">Room Details &amp; Capacity</h3>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 bg-[#F7F5F0] dark:bg-[#101A20] rounded-lg border border-[#DCD7CF] dark:border-[#40515A]">
                  <p className="text-[#38444B] dark:text-[#CDD5D8] font-semibold uppercase text-[10px]">Bed Configuration</p>
                  <p className="font-bold text-[#1F3442] dark:text-[#F7F5F0] mt-0.5">{room.bedConfiguration || '1 King Bed'}</p>
                </div>
                <div className="p-3 bg-[#F7F5F0] dark:bg-[#101A20] rounded-lg border border-[#DCD7CF] dark:border-[#40515A]">
                  <p className="text-[#38444B] dark:text-[#CDD5D8] font-semibold uppercase text-[10px]">Max Occupancy</p>
                  <p className="font-bold text-[#1F3442] dark:text-[#F7F5F0] mt-0.5">{room.maxOccupancy} Persons</p>
                </div>
                <div className="p-3 bg-[#F7F5F0] dark:bg-[#101A20] rounded-lg border border-[#DCD7CF] dark:border-[#40515A]">
                  <p className="text-[#38444B] dark:text-[#CDD5D8] font-semibold uppercase text-[10px]">Adult Capacity</p>
                  <p className="font-bold text-[#1F3442] dark:text-[#F7F5F0] mt-0.5">{room.maxAdults} Adults</p>
                </div>
                <div className="p-3 bg-[#F7F5F0] dark:bg-[#101A20] rounded-lg border border-[#DCD7CF] dark:border-[#40515A]">
                  <p className="text-[#38444B] dark:text-[#CDD5D8] font-semibold uppercase text-[10px]">Child Capacity</p>
                  <p className="font-bold text-[#1F3442] dark:text-[#F7F5F0] mt-0.5">{room.maxChildren} Children</p>
                </div>
              </div>
            </Card>
        </div>
      </div>

      {/* Cancellation Rules Section */}
      {sortedCancellationRules.length > 0 && (
        <Card className="space-y-4 p-6 sm:p-8 border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] shadow-xs">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#B77952]" />
            <h3 className="text-lg font-bold text-[#1F3442] dark:text-[#F7F5F0]">
              Lodge Cancellation Policy for this Room
            </h3>
          </div>
          <p className="text-xs text-[#38444B] dark:text-[#CDD5D8]">
            Refund amounts depend on how far in advance the cancellation is requested before check-in.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {sortedCancellationRules.map((rule) => (
              <div
                key={rule.id}
                className="p-4 rounded-xl bg-[#F0EBE4] dark:bg-[#101A20] border border-[#DCD7CF] dark:border-[#40515A] text-xs space-y-1"
              >
                <p className="font-semibold text-[#B77952] dark:text-[#D79B72]">
                  {formatHoursDuration(rule.minHoursBeforeCheckIn)}
                </p>
                <p className="text-[#1F3442] dark:text-[#F7F5F0] font-bold text-base">
                  {rule.refundPercentage}% Refund
                </p>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
