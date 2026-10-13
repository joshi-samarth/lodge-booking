import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { roomTypeApi } from '../../api/roomType.api.js';
import { lodgeApi } from '../../api/lodge.api.js';
import {
  getTodayDateString,
  getNextDayString,
  validateStayDates,
  calculateNights,
} from '../../utils/dateValidation.js';
import Button from '../ui/Button.jsx';
import Select from '../ui/Select.jsx';
import Alert from '../ui/Alert.jsx';
import { ShieldCheck, CalendarDays, Moon } from 'lucide-react';

export default function BookingSearch({
  initialCheckIn = '',
  initialCheckOut = '',
  initialAdults = 2,
  initialChildren = 0,
  initialRoomTypeId = '',
  onSearch = null,
  className = '',
  variant = 'card', // 'card' | 'hero' | 'bar'
}) {
  const navigate = useNavigate();

  const todayStr = useMemo(() => getTodayDateString('Asia/Kolkata'), []);
  const defaultCheckIn = initialCheckIn || todayStr;
  const defaultCheckOut = initialCheckOut || getNextDayString(defaultCheckIn);

  const [prevProps, setPrevProps] = useState({
    initialCheckIn,
    initialCheckOut,
    initialAdults,
    initialChildren,
    initialRoomTypeId,
  });

  const [checkIn, setCheckIn] = useState(defaultCheckIn);
  const [checkOut, setCheckOut] = useState(defaultCheckOut);
  const [adults, setAdults] = useState(initialAdults);
  const [children, setChildren] = useState(initialChildren);
  const [roomTypeId, setRoomTypeId] = useState(initialRoomTypeId);
  const [errors, setErrors] = useState({});

  if (
    prevProps.initialCheckIn !== initialCheckIn ||
    prevProps.initialCheckOut !== initialCheckOut ||
    prevProps.initialAdults !== initialAdults ||
    prevProps.initialChildren !== initialChildren ||
    prevProps.initialRoomTypeId !== initialRoomTypeId
  ) {
    setPrevProps({
      initialCheckIn,
      initialCheckOut,
      initialAdults,
      initialChildren,
      initialRoomTypeId,
    });
    if (initialCheckIn) setCheckIn(initialCheckIn);
    if (initialCheckOut) setCheckOut(initialCheckOut);
    if (initialAdults) setAdults(initialAdults);
    if (initialChildren !== undefined) setChildren(initialChildren);
    if (initialRoomTypeId !== undefined) setRoomTypeId(initialRoomTypeId);
  }

  // Fetch Lodge for RoomTypes
  const { data: lodgeData } = useQuery({
    queryKey: ['public-lodge'],
    queryFn: async () => {
      const res = await lodgeApi.getAllLodges();
      return res?.data?.[0] || null;
    },
  });

  const lodgeId = lodgeData?.id;

  // Fetch Room Types for optional filter dropdown
  const { data: roomTypesData } = useQuery({
    queryKey: ['public-room-types', lodgeId],
    queryFn: () => roomTypeApi.getRoomTypesByLodge(lodgeId),
    enabled: Boolean(lodgeId),
  });

  const roomTypes = roomTypesData?.data || [];

  const nights = useMemo(() => calculateNights(checkIn, checkOut), [checkIn, checkOut]);

  // Auto-adjust checkOut if checkIn moves past checkOut
  const handleCheckInChange = (e) => {
    const val = e.target.value;
    setCheckIn(val);
    setErrors((prev) => ({ ...prev, checkIn: undefined }));

    if (val && checkOut && val >= checkOut) {
      setCheckOut(getNextDayString(val));
      setErrors((prev) => ({ ...prev, checkOut: undefined }));
    }
  };

  const handleCheckOutChange = (e) => {
    const val = e.target.value;
    setCheckOut(val);
    setErrors((prev) => ({ ...prev, checkOut: undefined }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();

    const validation = validateStayDates({
      checkIn,
      checkOut,
      adults: Number(adults),
      children: Number(children),
    });

    if (!validation.isValid) {
      setErrors(validation.errors);
      return;
    }

    setErrors({});

    const params = new URLSearchParams();
    params.set('checkIn', checkIn);
    params.set('checkOut', checkOut);
    params.set('adults', String(adults));
    params.set('children', String(children));
    if (roomTypeId) params.set('roomTypeId', roomTypeId);

    if (onSearch) {
      onSearch({
        checkIn,
        checkOut,
        adults: Number(adults),
        children: Number(children),
        roomTypeId,
        queryString: params.toString(),
      });
    } else {
      navigate(`/rooms?${params.toString()}`);
    }
  };

  const isHero = variant === 'hero';

  return (
    <div
      className={`bg-[#FAF8F4] border border-[#EDE6DB] rounded-3xl shadow-xl transition-all ${
        isHero
          ? 'p-6 sm:p-8 bg-[#FAF8F4]/95 backdrop-blur-md max-w-5xl mx-auto ring-1 ring-[#B78A50]/30'
          : 'p-6'
      } ${className}`}
    >
      <div className="flex items-center justify-between mb-4 pb-3 border-b border-[#EDE6DB]">
        <div className="flex items-center gap-2">
          <CalendarDays className="w-5 h-5 text-[#23473D] flex-shrink-0" />
          <div>
            <h3 className="font-serif font-bold text-[#252A27] text-base sm:text-lg">
              Check Date Availability &amp; Rates
            </h3>
            <p className="text-xs text-[#717A74]">
              Select stay dates to view available physical rooms &amp; accurate pricing
            </p>
          </div>
        </div>

        {nights > 0 && (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#23473D] text-[#FAF8F4] shadow-xs">
            <Moon className="w-3.5 h-3.5 text-[#B78A50]" />
            <span>{nights} {nights === 1 ? 'Night' : 'Nights'}</span>
          </span>
        )}
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 items-start">
          {/* Check In */}
          <div className="space-y-1">
            <label className="block text-xs font-bold text-[#252A27] uppercase tracking-wider">
              Check-In Date <span className="text-[#B78A50]">*</span>
            </label>
            <input
              type="date"
              value={checkIn}
              min={todayStr}
              onChange={handleCheckInChange}
              className={`w-full px-3.5 py-2.5 bg-white border text-xs font-semibold text-[#252A27] rounded-xl focus:outline-none focus:ring-2 transition-all ${
                errors.checkIn
                  ? 'border-red-500 focus:ring-red-200'
                  : 'border-[#EDE6DB] focus:border-[#23473D] focus:ring-[#23473D]/20'
              }`}
              required
            />
            {errors.checkIn && (
              <p className="text-[11px] font-semibold text-red-600 mt-1">{errors.checkIn}</p>
            )}
          </div>

          {/* Check Out */}
          <div className="space-y-1">
            <label className="block text-xs font-bold text-[#252A27] uppercase tracking-wider">
              Check-Out Date <span className="text-[#B78A50]">*</span>
            </label>
            <input
              type="date"
              value={checkOut}
              min={checkIn ? getNextDayString(checkIn) : todayStr}
              onChange={handleCheckOutChange}
              className={`w-full px-3.5 py-2.5 bg-white border text-xs font-semibold text-[#252A27] rounded-xl focus:outline-none focus:ring-2 transition-all ${
                errors.checkOut
                  ? 'border-red-500 focus:ring-red-200'
                  : 'border-[#EDE6DB] focus:border-[#23473D] focus:ring-[#23473D]/20'
              }`}
              required
            />
            {errors.checkOut && (
              <p className="text-[11px] font-semibold text-red-600 mt-1">{errors.checkOut}</p>
            )}
          </div>

          {/* Adults */}
          <div className="space-y-1">
            <label className="block text-xs font-bold text-[#252A27] uppercase tracking-wider">
              Adults
            </label>
            <select
              value={adults}
              onChange={(e) => {
                setAdults(Number(e.target.value));
                setErrors((prev) => ({ ...prev, adults: undefined }));
              }}
              className="w-full px-3.5 py-2.5 bg-white border border-[#EDE6DB] text-xs font-semibold text-[#252A27] rounded-xl focus:outline-none focus:border-[#23473D] focus:ring-2 focus:ring-[#23473D]/20"
            >
              {[1, 2, 3, 4, 5, 6].map((num) => (
                <option key={num} value={num}>
                  {num} {num === 1 ? 'Adult' : 'Adults'}
                </option>
              ))}
            </select>
            {errors.adults && (
              <p className="text-[11px] font-semibold text-red-600 mt-1">{errors.adults}</p>
            )}
          </div>

          {/* Children */}
          <div className="space-y-1">
            <label className="block text-xs font-bold text-[#252A27] uppercase tracking-wider">
              Children
            </label>
            <select
              value={children}
              onChange={(e) => {
                setChildren(Number(e.target.value));
                setErrors((prev) => ({ ...prev, children: undefined }));
              }}
              className="w-full px-3.5 py-2.5 bg-white border border-[#EDE6DB] text-xs font-semibold text-[#252A27] rounded-xl focus:outline-none focus:border-[#23473D] focus:ring-2 focus:ring-[#23473D]/20"
            >
              {[0, 1, 2, 3, 4].map((num) => (
                <option key={num} value={num}>
                  {num} {num === 1 ? 'Child' : 'Children'}
                </option>
              ))}
            </select>
            {errors.children && (
              <p className="text-[11px] font-semibold text-red-600 mt-1">{errors.children}</p>
            )}
          </div>

          {/* Room Category Optional Filter */}
          <div className="space-y-1">
            <Select
              label="Category (Optional)"
              value={roomTypeId}
              onChange={(e) => setRoomTypeId(e.target.value)}
              options={[
                { value: '', label: 'All Room Types' },
                ...roomTypes.map((rt) => ({ value: rt.id, label: rt.name })),
              ]}
              className="py-2 text-xs"
            />
          </div>
        </div>

        {/* Action Button & Global Error */}
        {Object.keys(errors).length > 0 && (
          <Alert type="error" message="Please correct the highlighted stay dates above." />
        )}

        <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-[#EDE6DB]/60">
          <div className="text-xs text-[#717A74] flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#23473D] flex-shrink-0" />
            <span>Real-time date check excludes maintenance blocks &amp; existing bookings</span>
          </div>

          <Button
            type="submit"
            variant="gold"
            className="w-full sm:w-auto py-3 px-8 text-xs shadow-lg shadow-[#B78A50]/20 font-bold uppercase tracking-wider"
          >
            Search Available Rooms →
          </Button>
        </div>
      </form>
    </div>
  );
}
