import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useParams, useSearchParams, Link, useNavigate } from 'react-router-dom';
import { roomApi } from '../../api/room.api.js';
import { imageApi } from '../../api/image.api.js';
import { cancellationRuleApi } from '../../api/cancellationRule.api.js';
import { availabilityApi } from '../../api/availability.api.js';
import { formatCurrency } from '../../utils/formatCurrency.js';
import { formatHoursDuration } from '../../utils/formatDuration.js';
import { calculateNights, isValidCalendarDate } from '../../utils/dateValidation.js';
import { useBooking } from '../../hooks/useBooking.js';
import Button from '../../components/ui/Button.jsx';
import Card from '../../components/ui/Card.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import BookingSearch from '../../components/booking/BookingSearch.jsx';
import BookingSummary from '../../components/booking/BookingSummary.jsx';
import { DoorOpen, CheckCircle2, AlertCircle, Clock, Sparkles, Building, Check, ArrowLeft, BedDouble } from 'lucide-react';

export default function PublicRoomDetailsPage() {
  const { roomId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const checkInParam = searchParams.get('checkIn') || '';
  const checkOutParam = searchParams.get('checkOut') || '';
  const adultsParam = searchParams.get('adults') || '2';
  const childrenParam = searchParams.get('children') || '0';

  const [selectedImageIndex, setSelectedImageIndex] = useState(0);

  const {
    selectedRooms,
    toggleRoomSelection,
    isRoomSelected,
    removeRoomSelection,
    clearRoomSelection,
    totalEstimatedSubtotal,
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
  const activeImage = images[selectedImageIndex] || images[0];

  // 3. Fetch Assigned Room Amenities
  const { data: roomAmenitiesData } = useQuery({
    queryKey: ['public-room-amenities', roomId],
    queryFn: () => roomApi.getRoomAmenities(roomId),
    enabled: Boolean(roomId),
  });

  const roomAmenities = roomAmenitiesData?.data || [];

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

  // 5. Query Availability for this specific room when stay dates are provided
  const { data: availabilityData, isLoading: isCheckingAvailability } = useQuery({
    queryKey: ['public-room-availability', lodgeId, checkInParam, checkOutParam, adultsParam, childrenParam],
    queryFn: () =>
      availabilityApi.getAvailability({
        lodgeId,
        checkIn: checkInParam,
        checkOut: checkOutParam,
        adults: Number(adultsParam),
        children: Number(childrenParam),
        limit: 100,
      }),
    enabled: Boolean(hasValidDates && lodgeId),
  });

  const availableRoomsList = availabilityData?.data?.rooms || [];
  const isRoomAvailableForDates = hasValidDates
    ? availableRoomsList.some((r) => r.id === roomId)
    : null;

  const isSelected = isRoomSelected(roomId);
  const pricePerNightNum = Number(room?.pricePerNight) || 0;
  const estimatedStaySubtotal = hasValidDates ? pricePerNightNum * nights : pricePerNightNum;

  const currentQueryString = searchParams.toString();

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
          icon={<DoorOpen className="w-8 h-8 text-[#B78A50]" />}
          title="Physical Room Not Found"
          description="The room you are looking for is unavailable or has been unlisted."
          actionLabel="Back to Rooms Listing"
          actionTo="/rooms"
        />
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10">
      {/* Header Breadcrumb */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[#DCD7CF] dark:border-[#40515A] pb-6">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#B77952] dark:text-[#D79B72]">
            <Link to={`/rooms${currentQueryString ? `?${currentQueryString}` : ''}`} className="hover:underline inline-flex items-center gap-1">
              <ArrowLeft className="w-3.5 h-3.5" /> Browse All Rooms
            </Link>
            <span>/</span>
            <span className="text-[#38444B] dark:text-[#CDD5D8]">Room {room.roomNumber}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#1F3442] dark:text-[#F7F5F0] tracking-tight">
            Room {room.roomNumber} — {room.name}
          </h1>
          <p className="text-[#38444B] dark:text-[#CDD5D8] text-xs font-medium">
            Category: {room.roomType?.name || 'Standard Room'} • Floor {room.floor || 1}
          </p>
        </div>

        {/* Pricing Badge Banner */}
        <div className="flex items-center gap-4 bg-[#F0EBE4] dark:bg-[#1B2A32] p-4 rounded-xl border border-[#DCD7CF] dark:border-[#40515A] sm:self-start">
          <div>
            <span className="text-xl font-bold text-[#1F3442] dark:text-[#F7F5F0]">{formatCurrency(pricePerNightNum)}</span>
            <span className="text-xs text-[#38444B] dark:text-[#CDD5D8]"> / night</span>
            {hasValidDates && (
              <p className="text-xs font-semibold text-[#1F3442] dark:text-[#F7F5F0] mt-0.5">
                Subtotal ({nights} {nights === 1 ? 'night' : 'nights'}): {formatCurrency(estimatedStaySubtotal)}
              </p>
            )}
          </div>

          <Button
            type="button"
            variant={isSelected ? 'secondary' : 'primary'}
            disabled={hasValidDates && isRoomAvailableForDates === false}
            onClick={() =>
              toggleRoomSelection({
                ...room,
                pricePerNight: pricePerNightNum,
                estimatedSubtotal: estimatedStaySubtotal,
              })
            }
            className="py-2.5 px-5 text-xs shadow-xs font-bold"
          >
            {isSelected ? (
              <span className="inline-flex items-center gap-1.5"><Check className="w-3.5 h-3.5" /> Selected</span>
            ) : hasValidDates && isRoomAvailableForDates === false ? (
              'Unavailable for Dates'
            ) : (
              '+ Select Room'
            )}
          </Button>
        </div>
      </div>

      {/* Embedded Date Search Box */}
      <BookingSearch
        initialCheckIn={checkInParam}
        initialCheckOut={checkOutParam}
        initialAdults={Number(adultsParam)}
        initialChildren={Number(childrenParam)}
        onSearch={(searchData) => {
          setSearchParams(new URLSearchParams(searchData.queryString));
        }}
      />

      {/* Date Availability Indicator Banner */}
      {hasValidDates && (
        <div
          className={`p-4 rounded-2xl border text-xs font-semibold flex items-center justify-between gap-4 ${
            isCheckingAvailability
              ? 'bg-amber-50 border-amber-200 text-amber-800'
              : isRoomAvailableForDates
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-3">
            <span className="p-2 rounded-xl bg-white/80 shadow-xs">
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
                  ? 'Checking availability status...'
                  : isRoomAvailableForDates
                  ? `Room ${room.roomNumber} is AVAILABLE for ${checkInParam} to ${checkOutParam} (${nights} ${nights === 1 ? 'Night' : 'Nights'}).`
                  : `Room ${room.roomNumber} is UNAVAILABLE for ${checkInParam} to ${checkOutParam}.`}
              </p>
              <p className="text-xs opacity-90 mt-0.5">
                {isRoomAvailableForDates
                  ? `Stay Subtotal: ${formatCurrency(estimatedStaySubtotal)} for ${nights} ${nights === 1 ? 'night' : 'nights'}`
                  : 'This room is either booked or blocked for maintenance during these dates. Select different dates above.'}
              </p>
            </div>
          </div>

          {isRoomAvailableForDates && (
            <Button
              type="button"
              variant={isSelected ? 'forest' : 'gold'}
              onClick={() =>
                toggleRoomSelection({
                  ...room,
                  pricePerNight: pricePerNightNum,
                  estimatedSubtotal: estimatedStaySubtotal,
                })
              }
              className="text-xs py-2 px-4 flex-shrink-0"
            >
              {isSelected ? (
                <span className="inline-flex items-center gap-1.5"><Check className="w-3.5 h-3.5" /> In Selection</span>
              ) : (
                'Select Room'
              )}
            </Button>
          )}
        </div>
      )}

      {/* Main Grid: Gallery + Specifications */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: Photo Gallery (7 cols) */}
        <div className="lg:col-span-7 space-y-4">
          <div className="aspect-4/3 w-full rounded-3xl overflow-hidden bg-[#252A27] border border-[#EDE6DB] dark:border-[#40515A] shadow-md flex items-center justify-center">
            {activeImage ? (
              <img
                src={activeImage.url}
                alt={room.name}
                onError={(e) => {
                  e.target.style.display = 'none';
                  const fallback = e.target.parentElement.querySelector('.image-fallback-placeholder');
                  if (fallback) fallback.style.display = 'flex';
                }}
                className="w-full h-full object-cover transition-all duration-300"
              />
            ) : null}
            <div className={`image-fallback-placeholder w-full h-full flex flex-col items-center justify-center text-[#717A74] ${activeImage ? 'hidden' : 'flex'}`}>
              <BedDouble className="w-12 h-12 text-[#B77952] mb-2 opacity-50" />
              <span className="text-xs font-semibold">No photo available</span>
            </div>
          </div>

          {/* Thumbnails */}
          {images.length > 1 && (
            <div className="flex items-center gap-3 overflow-x-auto pb-2">
              {images.map((img, idx) => (
                <button
                  key={img.id}
                  type="button"
                  onClick={() => setSelectedImageIndex(idx)}
                  className={`relative w-20 h-20 rounded-xl overflow-hidden border-2 transition-all flex-shrink-0 cursor-pointer ${
                    selectedImageIndex === idx
                      ? 'border-[#B78A50] ring-2 ring-[#B78A50]/30 scale-105'
                      : 'border-transparent opacity-70 hover:opacity-100'
                  }`}
                >
                  <img src={img.url} alt={`Thumbnail ${idx + 1}`} className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right Column: Room Details & Summary Sidebar (5 cols) */}
        <div className="lg:col-span-5 space-y-6">
          {/* Room Overview */}
          <Card className="space-y-3 border-[#DCD7CF] dark:border-[#40515A]">
            <h3 className="text-base font-bold text-[#1F3442] dark:text-[#F7F5F0]">Room Overview</h3>
            <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] leading-relaxed">
              {room.description || 'This physical room offers high quality furnishings, daily housekeeping support, and comfortable sleeping arrangements for guests.'}
            </p>
          </Card>

          {/* Specifications */}
          <Card className="space-y-3 border-[#DCD7CF] dark:border-[#40515A]">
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

          {/* Amenities Sections */}
          <div className="space-y-4">
            {/* In-Room Amenities */}
            {roomAmenities.length > 0 && (
              <Card className="space-y-3 border-[#DCD7CF] dark:border-[#40515A]">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#B77952]" />
                  <h3 className="text-base font-bold text-[#1F3442] dark:text-[#F7F5F0]">In-Room Amenities</h3>
                </div>
                <p className="text-[11px] text-[#38444B] dark:text-[#CDD5D8]">Dedicated facilities inside this physical room</p>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {roomAmenities.map((amenity) => (
                    <div
                      key={amenity.id || amenity.amenityId}
                      className="flex items-center gap-2 p-2 rounded-lg bg-[#F0EBE4] dark:bg-[#101A20] text-[#1F3442] dark:text-[#F7F5F0] font-semibold border border-[#DCD7CF] dark:border-[#40515A]"
                    >
                      <Check className="w-3.5 h-3.5 text-[#1EAA64] shrink-0" />
                      <span>{amenity.name || amenity.amenity?.name || 'Amenity'}</span>
                    </div>
                  ))}
                </div>
              </Card>
            )}

            {/* Common Lodge Amenities */}
            {room?.lodgeAmenities && room.lodgeAmenities.length > 0 && (
              <Card className="space-y-3 bg-white dark:bg-[#1B2A32] border-[#DCD7CF] dark:border-[#40515A]">
                <div className="flex items-center gap-2">
                  <Building className="w-4 h-4 text-[#B77952]" />
                  <h3 className="text-base font-bold text-[#1F3442] dark:text-[#F7F5F0]">Common Property Amenities</h3>
                </div>
                <p className="text-[11px] text-[#38444B] dark:text-[#CDD5D8]">Shared property-wide facilities available to all lodge guests</p>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {room.lodgeAmenities.map((amenity) => (
                    <div
                      key={amenity.id || amenity.amenityId}
                      className="flex items-center gap-2 p-2 rounded-lg bg-[#F7F5F0] dark:bg-[#101A20] border border-[#DCD7CF] dark:border-[#40515A] text-[#1F3442] dark:text-[#F7F5F0] font-medium"
                    >
                      <Check className="w-3.5 h-3.5 text-[#1EAA64] shrink-0" />
                      <span>{amenity.name || amenity.amenity?.name || 'Amenity'}</span>
                    </div>
                  ))}
                </div>
              </Card>
            )}
          </div>

          {/* Selected Reservation Summary */}
          {selectedRooms.length > 0 && (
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
          )}
        </div>
      </div>

      {/* Cancellation Rules Section */}
      {sortedCancellationRules.length > 0 && (
        <Card className="space-y-4 p-6 sm:p-8">
          <h3 className="text-lg font-bold text-navy dark:text-ivory">Lodge Cancellation Policy for this Room</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {sortedCancellationRules.map((rule) => (
              <div key={rule.id} className="p-4 rounded-xl bg-sand-light/50 dark:bg-navy-900/60 border border-border dark:border-navy-700 text-xs space-y-1">
                <p className="font-semibold text-copper dark:text-copper-light">{formatHoursDuration(rule.minHoursBeforeCheckIn)}</p>
                <p className="text-navy dark:text-ivory font-bold text-base">{rule.refundPercentage}% Refund</p>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
