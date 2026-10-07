import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useParams, Link } from 'react-router-dom';
import { roomApi } from '../../api/room.api.js';
import { imageApi } from '../../api/image.api.js';
import { cancellationRuleApi } from '../../api/cancellationRule.api.js';
import { formatCurrency } from '../../utils/formatCurrency.js';
import { formatHoursDuration } from '../../utils/formatDuration.js';
import Button from '../../components/ui/Button.jsx';
import Card from '../../components/ui/Card.jsx';
import Badge from '../../components/ui/Badge.jsx';
import Modal from '../../components/ui/Modal.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';

export default function PublicRoomDetailsPage() {
  const { roomId } = useParams();
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [showAvailabilityModal, setShowAvailabilityModal] = useState(false);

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
          icon="🚪"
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
      {/* Breadcrumb Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[#EDE6DB] pb-6">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-bold text-[#B78A50]">
            <Link to="/rooms" className="hover:underline">
              Browse Rooms
            </Link>
            <span>/</span>
            <span className="text-[#717A74]">Room {room.roomNumber}</span>
          </div>
          <h1 className="text-3xl font-extrabold text-[#252A27] tracking-tight font-serif">
            Room {room.roomNumber} — {room.name}
          </h1>
          <p className="text-[#717A74] text-xs font-medium">
            Category: {room.roomType?.name || 'Standard Room'} • Floor {room.floor || 1}
          </p>
        </div>

        <div className="flex items-center gap-4 bg-[#23473D]/5 p-4 rounded-2xl border border-[#23473D]/10 sm:self-start">
          <div>
            <span className="text-2xl font-black text-[#23473D]">{formatCurrency(room.pricePerNight)}</span>
            <span className="text-xs text-[#717A74]"> / night</span>
          </div>
          <Button
            type="button"
            variant="gold"
            onClick={() => setShowAvailabilityModal(true)}
            className="py-2.5 px-5 text-xs shadow-md shadow-[#B78A50]/20"
          >
            Check Availability
          </Button>
        </div>
      </div>

      {/* Main Grid: Gallery + Specifications */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Column: Photo Gallery Viewer (7 cols) */}
        <div className="lg:col-span-7 space-y-4">
          <div className="aspect-4/3 w-full rounded-3xl overflow-hidden bg-[#252A27] border border-[#EDE6DB] shadow-md">
            {activeImage ? (
              <img
                src={activeImage.url}
                alt={room.name}
                className="w-full h-full object-cover transition-all duration-300"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center text-[#717A74]">
                <svg className="w-12 h-12 text-[#B78A50]/60" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
                <span className="text-xs font-semibold mt-2">No photo available</span>
              </div>
            )}
          </div>

          {/* Gallery Thumbnails list */}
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

        {/* Right Column: Room Info & Amenities (5 cols) */}
        <div className="lg:col-span-5 space-y-6">
          {/* Room Description */}
          <Card className="space-y-3">
            <h3 className="text-base font-bold text-[#252A27] font-serif">Room Overview</h3>
            <p className="text-xs text-[#717A74] leading-relaxed">
              {room.description || 'This physical room offers high quality furnishings, daily housekeeping support, and comfortable sleeping arrangements for guests.'}
            </p>
          </Card>

          {/* Key Specifications */}
          <Card className="space-y-3">
            <h3 className="text-base font-bold text-[#252A27] font-serif">Room Details &amp; Capacity</h3>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 bg-[#FAF8F4] rounded-xl border border-[#EDE6DB]">
                <p className="text-[#717A74] font-semibold uppercase text-[10px]">Bed Configuration</p>
                <p className="font-bold text-[#252A27] mt-0.5">{room.bedConfiguration || '1 King Bed'}</p>
              </div>
              <div className="p-3 bg-[#FAF8F4] rounded-xl border border-[#EDE6DB]">
                <p className="text-[#717A74] font-semibold uppercase text-[10px]">Max Occupancy</p>
                <p className="font-bold text-[#252A27] mt-0.5">{room.maxOccupancy} Persons</p>
              </div>
              <div className="p-3 bg-[#FAF8F4] rounded-xl border border-[#EDE6DB]">
                <p className="text-[#717A74] font-semibold uppercase text-[10px]">Adult Capacity</p>
                <p className="font-bold text-[#252A27] mt-0.5">{room.maxAdults} Adults</p>
              </div>
              <div className="p-3 bg-[#FAF8F4] rounded-xl border border-[#EDE6DB]">
                <p className="text-[#717A74] font-semibold uppercase text-[10px]">Child Capacity</p>
                <p className="font-bold text-[#252A27] mt-0.5">{room.maxChildren} Children</p>
              </div>
            </div>
          </Card>

          {/* Room Amenities Checklist */}
          {roomAmenities.length > 0 && (
            <Card className="space-y-3">
              <h3 className="text-base font-bold text-[#252A27] font-serif">In-Room Amenities</h3>
              <div className="grid grid-cols-2 gap-2 text-xs">
                {roomAmenities.map((amenity) => (
                  <div
                    key={amenity.id || amenity.amenityId}
                    className="flex items-center gap-2 p-2 rounded-lg bg-[#23473D]/5 text-[#23473D] font-bold"
                  >
                    <span>✨</span>
                    <span>{amenity.name || amenity.amenity?.name || 'Amenity'}</span>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      </div>

      {/* Cancellation Rules Section */}
      {sortedCancellationRules.length > 0 && (
        <Card className="space-y-4 p-8">
          <h3 className="text-lg font-bold text-[#252A27] font-serif">Lodge Cancellation Policy for this Room</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {sortedCancellationRules.map((rule) => (
              <div key={rule.id} className="p-4 rounded-xl bg-[#FAF8F4] border border-[#EDE6DB] text-xs space-y-1">
                <p className="font-bold text-[#23473D]">{formatHoursDuration(rule.minHoursBeforeCheckIn)}</p>
                <p className="text-[#252A27] font-extrabold text-base">{rule.refundPercentage}% Refund</p>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Availability Modal / Notice */}
      <Modal
        isOpen={showAvailabilityModal}
        onClose={() => setShowAvailabilityModal(false)}
        title="Check Date Availability"
      >
        <div className="space-y-4 text-center py-2">
          <div className="w-14 h-14 rounded-2xl bg-[#EDE6DB]/60 text-[#23473D] flex items-center justify-center mx-auto text-2xl font-bold">
            📅
          </div>
          <div>
            <h3 className="text-base font-bold text-[#252A27]">Online Date Search &amp; Booking Engine Notice</h3>
            <p className="text-xs text-[#717A74] max-w-sm mx-auto mt-2 leading-relaxed">
              Date-based availability checking, calendar booking submission, and instant payment checkout will be connected in Day 3.
            </p>
          </div>
          <div className="pt-4 border-t border-[#EDE6DB]/60 flex justify-center">
            <Button type="button" variant="primary" onClick={() => setShowAvailabilityModal(false)}>
              Understood
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
