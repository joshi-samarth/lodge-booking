import { useState, useRef, useEffect } from 'react';

/**
 * OtpInput - 6-box individual digit input for verification codes.
 *
 * Features:
 * - 6 individual single-digit inputs
 * - Auto-advances to the next box upon typing a digit
 * - Backspace navigates to the previous box and clears
 * - Full 6-digit paste support (extracts first 6 digits and distributes them)
 * - Arrow key navigation (Left/Right)
 * - Mobile-friendly numeric keypad (inputMode="numeric", pattern="[0-9]*")
 * - Urban Boutique styling with high-contrast active and focus states
 */
export default function OtpInput({
  value = '',
  onChange,
  length = 6,
  disabled = false,
  error = '',
  autoFocus = true,
  id = 'otp-input',
}) {
  const inputRefs = useRef([]);

  // Normalize initial digits array from value
  const digits = Array.from({ length }, (_, i) => value[i] || '');

  useEffect(() => {
    if (autoFocus && inputRefs.current[0] && !disabled) {
      inputRefs.current[0].focus();
    }
  }, [autoFocus, disabled]);

  const updateCombinedValue = (newDigits) => {
    const combined = newDigits.join('');
    if (onChange) {
      onChange(combined);
    }
  };

  const handleChange = (e, index) => {
    const rawVal = e.target.value;
    // Keep only numeric characters
    const numericChars = rawVal.replace(/\D/g, '');

    if (!numericChars) {
      const nextDigits = [...digits];
      nextDigits[index] = '';
      updateCombinedValue(nextDigits);
      return;
    }

    // Handle single digit input
    const char = numericChars[numericChars.length - 1]; // take latest typed digit
    const nextDigits = [...digits];
    nextDigits[index] = char;
    updateCombinedValue(nextDigits);

    // Auto-advance to next input
    if (index < length - 1) {
      inputRefs.current[index + 1]?.focus();
      inputRefs.current[index + 1]?.select();
    }
  };

  const handleKeyDown = (e, index) => {
    if (e.key === 'Backspace') {
      if (!digits[index] && index > 0) {
        // If current box is already empty, move to previous box and clear it
        e.preventDefault();
        const nextDigits = [...digits];
        nextDigits[index - 1] = '';
        updateCombinedValue(nextDigits);
        inputRefs.current[index - 1]?.focus();
      }
    } else if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault();
      inputRefs.current[index - 1]?.focus();
      inputRefs.current[index - 1]?.select();
    } else if (e.key === 'ArrowRight' && index < length - 1) {
      e.preventDefault();
      inputRefs.current[index + 1]?.focus();
      inputRefs.current[index + 1]?.select();
    }
  };

  const handlePaste = (e) => {
    e.preventDefault();
    const pastedData = e.clipboardData.getData('text');
    const pastedDigits = pastedData.replace(/\D/g, '').slice(0, length);

    if (pastedDigits.length > 0) {
      const nextDigits = Array.from({ length }, (_, i) => pastedDigits[i] || '');
      updateCombinedValue(nextDigits);

      // Focus the next empty box or the last box
      const targetIndex = Math.min(pastedDigits.length, length - 1);
      inputRefs.current[targetIndex]?.focus();
      inputRefs.current[targetIndex]?.select();
    }
  };

  return (
    <div className="space-y-2">
      <div
        className="flex items-center justify-between gap-2 sm:gap-3 max-w-sm mx-auto"
        onPaste={handlePaste}
      >
        {Array.from({ length }).map((_, index) => {
          const isFilled = Boolean(digits[index]);
          return (
            <input
              key={index}
              ref={(el) => (inputRefs.current[index] = el)}
              id={`${id}-${index}`}
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={1}
              autoComplete={index === 0 ? 'one-time-code' : 'off'}
              disabled={disabled}
              value={digits[index]}
              onChange={(e) => handleChange(e, index)}
              onKeyDown={(e) => handleKeyDown(e, index)}
              onFocus={(e) => e.target.select()}
              aria-label={`Digit ${index + 1} of ${length}`}
              className={`w-11 h-14 sm:w-13 sm:h-16 text-center font-mono text-xl sm:text-2xl font-bold rounded-xl border transition-all duration-200 shadow-xs outline-none select-none ${
                error
                  ? 'border-rose-400 dark:border-rose-600 bg-rose-50/50 dark:bg-rose-950/20 text-rose-900 dark:text-rose-100 focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500'
                  : isFilled
                  ? 'border-[#B77952] dark:border-[#D79B72] bg-[#F7F5F0] dark:bg-[#1B2A32] text-[#1F3442] dark:text-[#F7F5F0] ring-1 ring-[#B77952]/30'
                  : 'border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#101A20] text-[#1F3442] dark:text-[#F7F5F0] hover:border-[#B77952]/60'
              } focus:border-[#B77952] dark:focus:border-[#D79B72] focus:ring-2 focus:ring-[#B77952]/20 dark:focus:ring-[#D79B72]/20 disabled:opacity-50 disabled:cursor-not-allowed`}
            />
          );
        })}
      </div>

      {error && (
        <p className="text-xs text-rose-600 dark:text-rose-400 text-center font-medium mt-1">
          {error}
        </p>
      )}
    </div>
  );
}
