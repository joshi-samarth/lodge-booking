import { useState, useMemo, useEffect } from 'react';
import { calculateNights, getTodayDateString, getNextDayString, isValidCalendarDate } from '../utils/dateValidation.js';
import { BookingContext } from './BookingContextObject.js';

function getDefaultSearchCriteria() {
  const today = getTodayDateString();
  const tomorrow = getNextDayString(today);
  try {
    const saved = sessionStorage.getItem('lodge_search_criteria');
    if (saved) {
      const parsed = JSON.parse(saved);
      if (
        parsed.checkIn &&
        parsed.checkOut &&
        isValidCalendarDate(parsed.checkIn) &&
        isValidCalendarDate(parsed.checkOut) &&
        parsed.checkOut > parsed.checkIn
      ) {
        return parsed;
      }
    }
  } catch {
    // Fallback to default dates on storage errors
  }
  return {
    checkIn: today,
    checkOut: tomorrow,
    adults: 2,
    children: 0,
    roomTypeId: '',
  };
}

export function BookingProvider({ children }) {
  const [searchCriteria, setSearchCriteriaState] = useState(getDefaultSearchCriteria);

  const [selectedRooms, setSelectedRooms] = useState([]);

  const nights = useMemo(() => {
    if (!searchCriteria.checkIn || !searchCriteria.checkOut) return 1;
    const calc = calculateNights(searchCriteria.checkIn, searchCriteria.checkOut);
    return calc > 0 ? calc : 1;
  }, [searchCriteria.checkIn, searchCriteria.checkOut]);

  const updateSearchCriteria = (newCriteria) => {
    setSearchCriteriaState((prev) => {
      const updated = {
        ...prev,
        ...newCriteria,
      };
      try {
        sessionStorage.setItem('lodge_search_criteria', JSON.stringify(updated));
      } catch {
        // Ignore storage errors
      }
      return updated;
    });
  };

  const addRoomSelection = (room) => {
    setSelectedRooms((prev) => {
      if (prev.some((r) => r.id === room.id)) {
        return prev;
      }
      return [...prev, room];
    });
  };

  const removeRoomSelection = (roomId) => {
    setSelectedRooms((prev) => prev.filter((r) => r.id !== roomId));
  };

  const toggleRoomSelection = (room) => {
    setSelectedRooms((prev) => {
      const exists = prev.some((r) => r.id === room.id);
      if (exists) {
        return prev.filter((r) => r.id !== room.id);
      }
      return [...prev, room];
    });
  };

  const clearRoomSelection = () => {
    setSelectedRooms([]);
  };

  const isRoomSelected = (roomId) => {
    return selectedRooms.some((r) => r.id === roomId);
  };

  const totalEstimatedSubtotal = useMemo(() => {
    const activeNights = nights || 1;
    return selectedRooms.reduce((acc, room) => {
      const rate = Number(room.pricePerNight) || 0;
      return acc + rate * activeNights;
    }, 0);
  }, [selectedRooms, nights]);

  const value = {
    searchCriteria,
    setSearchCriteria: updateSearchCriteria,
    selectedRooms,
    addRoomSelection,
    removeRoomSelection,
    toggleRoomSelection,
    clearRoomSelection,
    isRoomSelected,
    nights,
    totalEstimatedSubtotal,
  };

  return <BookingContext.Provider value={value}>{children}</BookingContext.Provider>;
}

