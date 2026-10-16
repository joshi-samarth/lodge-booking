import { Check, Sparkles, Wifi, Coffee, Wind, Mountain, Zap, Bell, Car, Waves, Tv, Shield } from 'lucide-react';

// Map icon keys to accessible Lucide React icons
function getAmenityIcon(iconKey) {
  const key = (iconKey || '').toLowerCase();
  if (key.includes('wifi')) return Wifi;
  if (key.includes('pool') || key.includes('swim')) return Waves;
  if (key.includes('coffee') || key.includes('tea') || key.includes('kettle')) return Coffee;
  if (key.includes('air') || key.includes('ac') || key.includes('wind')) return Wind;
  if (key.includes('mountain') || key.includes('view')) return Mountain;
  if (key.includes('zap') || key.includes('power') || key.includes('backup')) return Zap;
  if (key.includes('bell') || key.includes('room') || key.includes('service')) return Bell;
  if (key.includes('car') || key.includes('parking')) return Car;
  if (key.includes('tv')) return Tv;
  if (key.includes('shield') || key.includes('security')) return Shield;
  return Sparkles;
}

export default function AmenitySelector({
  amenities = [],
  selectedIds = [],
  onChange,
  disabled = false,
  gridCols = 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3',
}) {
  const handleToggle = (id) => {
    if (disabled) return;
    if (selectedIds.includes(id)) {
      onChange(selectedIds.filter((item) => item !== id));
    } else {
      onChange([...selectedIds, id]);
    }
  };

  if (amenities.length === 0) {
    return (
      <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] py-4 italic">
        No amenities available to select.
      </p>
    );
  }

  return (
    <div className={`grid ${gridCols} gap-3`}>
      {amenities.map((amenity) => {
        const isSelected = selectedIds.includes(amenity.id);
        const IconComponent = getAmenityIcon(amenity.icon || amenity.name);

        return (
          <button
            key={amenity.id}
            type="button"
            disabled={disabled}
            onClick={() => handleToggle(amenity.id)}
            role="checkbox"
            aria-checked={isSelected}
            className={`group flex items-center gap-3 p-3.5 rounded-xl border text-left text-xs font-semibold transition-all cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#B77952]/40 disabled:opacity-50 disabled:cursor-not-allowed ${
              isSelected
                ? 'bg-[#F0EBE4] dark:bg-[#2B3D47] border-[#1F3442] dark:border-[#D79B72] text-[#1F3442] dark:text-[#F7F5F0] shadow-xs'
                : 'bg-white dark:bg-[#1B2A32] border-[#DCD7CF] dark:border-[#40515A] text-[#1F3442] dark:text-[#F7F5F0] hover:border-[#1F3442]/50 dark:hover:border-[#D79B72]/60 hover:bg-[#F7F5F0] dark:hover:bg-[#243640]'
            }`}
          >
            {/* Custom Checkbox Indicator */}
            <div
              className={`w-5 h-5 rounded-md flex items-center justify-center border text-xs transition-colors shrink-0 ${
                isSelected
                  ? 'bg-[#1F3442] dark:bg-[#B77952] border-[#1F3442] dark:border-[#B77952] text-white dark:text-[#101A20]'
                  : 'bg-white dark:bg-[#101A20] border-[#DCD7CF] dark:border-[#40515A] text-transparent'
              }`}
              aria-hidden="true"
            >
              {isSelected && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
            </div>

            {/* Amenity Icon */}
            <div
              className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 border transition-colors ${
                isSelected
                  ? 'bg-[#1F3442]/10 dark:bg-[#B77952]/20 border-[#1F3442]/20 dark:border-[#B77952]/30 text-[#1F3442] dark:text-[#D79B72]'
                  : 'bg-[#F7F5F0] dark:bg-[#101A20] border-[#DCD7CF] dark:border-[#40515A] text-[#B77952] dark:text-[#D79B72]'
              }`}
              aria-hidden="true"
            >
              <IconComponent className="w-3.5 h-3.5" />
            </div>

            {/* Amenity Label */}
            <span className="truncate flex-1 font-medium text-xs tracking-tight">
              {amenity.name}
            </span>
          </button>
        );
      })}
    </div>
  );
}
