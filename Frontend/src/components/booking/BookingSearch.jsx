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
import { Calendar, Users, Moon, ArrowRight } from 'lucide-react';

export default function BookingSearch({
  initialCheckIn = '',
  initialCheckOut = '',
  initialAdults = 2,
  initialChildren = 0,
  initialRoomTypeId = '',
  onSearch = null,
  className = '',
  variant = 'hero', // 'card' | 'hero' | 'bar'
}) {
  const navigate = useNavigate();

  const todayStr = useMemo(() => getTodayDateString('Asia/Kolkata'), []);
  const defaultCheckIn = initialCheckIn || todayStr;
  const defaultCheckOut = initialCheckOut || getNextDayString(defaultCheckIn);

  const [checkIn, setCheckIn] = useState(defaultCheckIn);
  const [checkOut, setCheckOut] = useState(defaultCheckOut);
  const [adults, setAdults] = useState(initialAdults);
  const [children, setChildren] = useState(initialChildren);
  const [roomTypeId, setRoomTypeId] = useState(initialRoomTypeId);
  const [errors, setErrors] = useState({});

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

  const nights = useMemo(() => calculateNights(checkIn, checkOut), [checkIn, checkOut]);

  return (
    <div
      className={`bg-white dark:bg-[#1B2A32] rounded-xl sm:rounded-2xl border border-[#DCD7CF] dark:border-[#40515A] shadow-lg p-3 sm:p-4 text-[#1F3442] dark:text-[#F7F5F0] transition-colors ${className}`}
    >
      <form onSubmit={handleSubmit} className="flex flex-col lg:flex-row items-stretch lg:items-center gap-3">
        {/* Check In Column */}
        <div className="flex-1 flex items-center gap-3 px-3.5 py-2.5 rounded-lg bg-[#F7F5F0] dark:bg-[#101A20] border border-[#DCD7CF] dark:border-[#40515A]">
          <Calendar className="w-5 h-5 text-[#B77952] shrink-0" />
          <div className="flex-1 min-w-0">
            <span className="block text-[10px] font-bold text-[#38444B] dark:text-[#CDD5D8] uppercase tracking-wider">
              Check In
            </span>
            <input
              type="date"
              value={checkIn}
              min={todayStr}
              onChange={handleCheckInChange}
              className="w-full bg-transparent text-xs font-semibold text-[#1F3442] dark:text-[#F7F5F0] focus:outline-none cursor-pointer"
              required
            />
          </div>
        </div>

        {/* Check Out Column */}
        <div className="flex-1 flex items-center gap-3 px-3.5 py-2.5 rounded-lg bg-[#F7F5F0] dark:bg-[#101A20] border border-[#DCD7CF] dark:border-[#40515A]">
          <Calendar className="w-5 h-5 text-[#B77952] shrink-0" />
          <div className="flex-1 min-w-0">
            <span className="block text-[10px] font-bold text-[#38444B] dark:text-[#CDD5D8] uppercase tracking-wider">
              Check Out
            </span>
            <input
              type="date"
              value={checkOut}
              min={checkIn ? getNextDayString(checkIn) : todayStr}
              onChange={handleCheckOutChange}
              className="w-full bg-transparent text-xs font-semibold text-[#1F3442] dark:text-[#F7F5F0] focus:outline-none cursor-pointer"
              required
            />
          </div>
        </div>

        {/* Guests Column */}
        <div className="flex-1 flex items-center gap-3 px-3.5 py-2.5 rounded-lg bg-[#F7F5F0] dark:bg-[#101A20] border border-[#DCD7CF] dark:border-[#40515A]">
          <Users className="w-5 h-5 text-[#B77952] shrink-0" />
          <div className="flex-1 min-w-0">
            <span className="block text-[10px] font-bold text-[#38444B] dark:text-[#CDD5D8] uppercase tracking-wider">
              Guests
            </span>
            <div className="flex items-center gap-1.5 text-xs font-semibold">
              <select
                value={adults}
                onChange={(e) => setAdults(Number(e.target.value))}
                className="bg-transparent text-xs font-semibold text-[#1F3442] dark:text-[#F7F5F0] focus:outline-none cursor-pointer"
                aria-label="Number of adults"
              >
                {[1, 2, 3, 4, 5, 6].map((num) => (
                  <option key={num} value={num} className="bg-white dark:bg-[#1B2A32]">
                    {num} {num === 1 ? 'Adult' : 'Adults'}
                  </option>
                ))}
              </select>
              <span className="text-[#38444B]/40 dark:text-[#CDD5D8]/40">/</span>
              <select
                value={children}
                onChange={(e) => setChildren(Number(e.target.value))}
                className="bg-transparent text-xs font-semibold text-[#1F3442] dark:text-[#F7F5F0] focus:outline-none cursor-pointer"
                aria-label="Number of children"
              >
                {[0, 1, 2, 3, 4].map((num) => (
                  <option key={num} value={num} className="bg-white dark:bg-[#1B2A32]">
                    {num} {num === 1 ? 'Child' : 'Children'}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Search Rooms Action Button */}
        <div className="shrink-0 flex items-center gap-2">
          <Button
            type="submit"
            variant="primary"
            className="w-full lg:w-auto py-3.5 px-6 font-bold text-xs uppercase tracking-wider justify-center shadow-sm"
          >
            <span>Search Rooms</span>
          </Button>
        </div>
      </form>

      {/* Errors or Stay duration indicator */}
      {(errors.checkIn || errors.checkOut || errors.adults) && (
        <div className="mt-2 text-[11px] font-medium text-[#DC2626] px-2">
          {errors.checkIn || errors.checkOut || errors.adults}
        </div>
      )}
      {nights > 0 && !errors.checkIn && !errors.checkOut && (
        <div className="mt-2 px-2 flex items-center justify-between text-[11px] text-[#38444B] dark:text-[#CDD5D8]">
          <span className="flex items-center gap-1 font-medium">
            <Moon className="w-3 h-3 text-[#B77952]" /> {nights} {nights === 1 ? 'Night' : 'Nights'} stay
          </span>
          <span className="text-[10px] text-[#38444B]/70 dark:text-[#CDD5D8]/70">
            Real-time availability verification
          </span>
        </div>
      )}
    </div>
  );
}
