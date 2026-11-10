import { Check, Lock, Building2, Sparkles } from 'lucide-react';
import { getAmenityIconComponent } from '../../utils/amenityIcons.js';

export default function AmenitySelector({
  amenities = [],
  selectedIds = [],
  onChange,
  inheritedIds = [],
  disabled = false,
  gridCols = 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3',
}) {
  const inheritedSet = new Set(inheritedIds);

  const handleToggle = (id) => {
    if (disabled) return;
    // Rule B3.4: An admin cannot remove an inherited lodge amenity from a physical room
    if (inheritedSet.has(id)) {
      return;
    }

    if (selectedIds.includes(id)) {
      onChange(selectedIds.filter((item) => item !== id));
    } else {
      onChange([...selectedIds, id]);
    }
  };

  if (amenities.length === 0) {
    return (
      <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] py-4 italic">
        No amenities available in the catalog.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {inheritedSet.size > 0 && (
        <div className="flex items-center gap-2 text-[11px] text-[#B77952] dark:text-[#D79B72] bg-[#B77952]/10 dark:bg-[#B77952]/20 border border-[#B77952]/30 px-3 py-2 rounded-xl">
          <Building2 className="w-3.5 h-3.5 shrink-0" />
          <span>
            <strong>{inheritedSet.size} Lodge-Wide Facilities</strong> automatically apply to this room (Read-Only). Room-specific amenities below can be configured independently.
          </span>
        </div>
      )}

      <div className={`grid ${gridCols} gap-3.5 sm:gap-4`}>
        {amenities.map((amenity) => {
          const isInherited = inheritedSet.has(amenity.id);
          const isSelected = isInherited || selectedIds.includes(amenity.id);
          const IconComponent = getAmenityIconComponent(amenity.icon, amenity.name);

          return (
            <button
              key={amenity.id}
              type="button"
              disabled={disabled || isInherited}
              onClick={() => handleToggle(amenity.id)}
              role="checkbox"
              aria-checked={isSelected}
              aria-disabled={isInherited}
              title={
                isInherited
                  ? 'Inherited from Lodge property facilities (Read-Only). To edit, visit Lodge Amenities.'
                  : `Toggle ${amenity.name}`
              }
              className={`group flex items-center gap-3.5 p-4 rounded-xl border text-left text-xs font-semibold transition-all focus:outline-none focus:ring-2 focus:ring-[#B77952]/40 focus:ring-offset-1 ${
                isInherited
                  ? 'bg-[#F7F5F0]/80 dark:bg-[#243640]/70 border-[#B77952]/50 dark:border-[#D79B72]/50 text-[#1F3442] dark:text-[#F7F5F0] opacity-90 cursor-not-allowed shadow-2xs'
                  : isSelected
                  ? 'bg-[#F0EBE4] dark:bg-[#2B3D47] border-[#1F3442] dark:border-[#D79B72] text-[#1F3442] dark:text-[#F7F5F0] shadow-xs cursor-pointer'
                  : 'bg-white dark:bg-[#1B2A32] border-[#DCD7CF] dark:border-[#40515A] text-[#1F3442] dark:text-[#F7F5F0] hover:border-[#1F3442]/50 dark:hover:border-[#D79B72]/60 hover:bg-[#F7F5F0] dark:hover:bg-[#243640] cursor-pointer'
              }`}
            >
              {/* Checkbox Indicator */}
              <div
                className={`w-5 h-5 rounded-md flex items-center justify-center border text-xs transition-colors shrink-0 ${
                  isInherited
                    ? 'bg-[#B77952] border-[#B77952] text-white dark:bg-[#D79B72] dark:text-[#101A20]'
                    : isSelected
                    ? 'bg-[#1F3442] dark:bg-[#B77952] border-[#1F3442] dark:border-[#B77952] text-white dark:text-[#101A20]'
                    : 'bg-white dark:bg-[#101A20] border-[#DCD7CF] dark:border-[#40515A] text-transparent'
                }`}
                aria-hidden="true"
              >
                {isInherited ? (
                  <Lock className="w-3 h-3 stroke-[2.5]" />
                ) : isSelected ? (
                  <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                ) : null}
              </div>

              {/* Amenity Icon */}
              <div
                className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 border transition-colors ${
                  isInherited
                    ? 'bg-[#B77952]/20 dark:bg-[#B77952]/30 border-[#B77952]/40 text-[#B77952] dark:text-[#D79B72]'
                    : isSelected
                    ? 'bg-[#1F3442]/10 dark:bg-[#B77952]/20 border-[#1F3442]/20 dark:border-[#B77952]/30 text-[#1F3442] dark:text-[#D79B72]'
                    : 'bg-[#F7F5F0] dark:bg-[#101A20] border-[#DCD7CF] dark:border-[#40515A] text-[#B77952] dark:text-[#D79B72]'
                }`}
                aria-hidden="true"
              >
                <IconComponent className="w-3.5 h-3.5" />
              </div>

              {/* Amenity Label & Scope Badge */}
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-xs tracking-tight text-[#1F3442] dark:text-[#F7F5F0]">
                  {amenity.name}
                </p>
                {isInherited ? (
                  <span className="text-[10px] font-semibold text-[#B77952] dark:text-[#D79B72] flex items-center gap-0.5 mt-0.5">
                    <Building2 className="w-2.5 h-2.5" /> Inherited (Lodge)
                  </span>
                ) : isSelected ? (
                  <span className="text-xs font-semibold text-[#166534] dark:text-[#4ade80] mt-0.5 block">
                    In-Room Feature
                  </span>
                ) : null}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
