import {
  Wifi,
  CarFront,
  Wind,
  Zap,
  GlassWater,
  Tv,
  ArrowUpDown,
  Coffee,
  Cctv,
  ConciergeBell,
  Utensils,
  Sparkles,
  Flame,
  Bath,
  BedDouble,
  Waves,
  Shield,
  Clock,
  Check,
} from 'lucide-react';

export const PERMITTED_AMENITY_ICONS = [
  { id: 'Wifi', label: 'Wi-Fi', icon: Wifi },
  { id: 'CarFront', label: 'Parking', icon: CarFront },
  { id: 'Wind', label: 'Air Conditioning', icon: Wind },
  { id: 'Zap', label: 'Power Backup', icon: Zap },
  { id: 'GlassWater', label: 'Drinking Water', icon: GlassWater },
  { id: 'Tv', label: 'Television', icon: Tv },
  { id: 'Flame', label: 'Hot Water / Geyser', icon: Flame },
  { id: 'ArrowUpDown', label: 'Elevator', icon: ArrowUpDown },
  { id: 'ConciergeBell', label: 'Reception / Service', icon: ConciergeBell },
  { id: 'Coffee', label: 'Breakfast', icon: Coffee },
  { id: 'Cctv', label: 'CCTV Security', icon: Cctv },
  { id: 'Bath', label: 'Attached Bath', icon: Bath },
  { id: 'BedDouble', label: 'Bedding', icon: BedDouble },
  { id: 'Utensils', label: 'Dining', icon: Utensils },
  { id: 'Waves', label: 'Swimming Pool', icon: Waves },
  { id: 'Shield', label: 'Security', icon: Shield },
  { id: 'Sparkles', label: 'General Facility', icon: Sparkles },
];

export const PREDEFINED_AMENITY_CATALOG = [
  { name: 'Wi-Fi', icon: 'Wifi', category: 'Connectivity' },
  { name: 'Parking', icon: 'CarFront', category: 'Transport' },
  { name: 'Air Conditioning', icon: 'Wind', category: 'Comfort' },
  { name: 'Power Backup', icon: 'Zap', category: 'Utilities' },
  { name: 'Drinking Water', icon: 'GlassWater', category: 'Utilities' },
  { name: 'Television', icon: 'Tv', category: 'Entertainment' },
  { name: 'Hot Water', icon: 'Flame', category: 'Bathroom' },
  { name: 'Elevator', icon: 'ArrowUpDown', category: 'Accessibility' },
  { name: 'Room Service', icon: 'ConciergeBell', category: 'Hospitality' },
  { name: 'Breakfast', icon: 'Coffee', category: 'Dining' },
  { name: 'CCTV', icon: 'Cctv', category: 'Security' },
  { name: 'Reception', icon: 'ConciergeBell', category: 'Hospitality' },
];

const ICON_MAP = {
  wifi: Wifi,
  carfront: CarFront,
  car: CarFront,
  parking: CarFront,
  wind: Wind,
  airconditioning: Wind,
  ac: Wind,
  zap: Zap,
  powerbackup: Zap,
  glasswater: GlassWater,
  water: GlassWater,
  drinkingwater: GlassWater,
  tv: Tv,
  television: Tv,
  flame: Flame,
  hotwater: Flame,
  geyser: Flame,
  arrowupdown: ArrowUpDown,
  elevator: ArrowUpDown,
  lift: ArrowUpDown,
  coffee: Coffee,
  breakfast: Coffee,
  cctv: Cctv,
  camera: Cctv,
  conciergebell: ConciergeBell,
  reception: ConciergeBell,
  roomservice: ConciergeBell,
  bell: ConciergeBell,
  bath: Bath,
  bathroom: Bath,
  beddouble: BedDouble,
  bed: BedDouble,
  utensils: Utensils,
  food: Utensils,
  restaurant: Utensils,
  dining: Utensils,
  waves: Waves,
  pool: Waves,
  swimmingpool: Waves,
  shield: Shield,
  security: Shield,
  sparkles: Sparkles,
};

/**
 * Returns the corresponding Lucide React Icon component for a given icon identifier or name.
 * Falls back safely to Sparkles if no exact match is found.
 */
export function getAmenityIconComponent(iconIdentifier, amenityName = '') {
  if (iconIdentifier) {
    const directNormalized = String(iconIdentifier).trim().toLowerCase().replace(/[\s-_]/g, '');
    if (ICON_MAP[directNormalized]) {
      return ICON_MAP[directNormalized];
    }
  }

  if (amenityName) {
    const nameNormalized = String(amenityName).trim().toLowerCase();
    if (nameNormalized.includes('wi-fi') || nameNormalized.includes('wifi') || nameNormalized.includes('internet')) return Wifi;
    if (nameNormalized.includes('park') || nameNormalized.includes('car')) return CarFront;
    if (nameNormalized.includes('air condition') || nameNormalized.includes('ac') || nameNormalized.includes('cooling')) return Wind;
    if (nameNormalized.includes('power') || nameNormalized.includes('generator') || nameNormalized.includes('backup') || nameNormalized.includes('zap')) return Zap;
    if (nameNormalized.includes('water') && (nameNormalized.includes('drink') || nameNormalized.includes('mineral') || nameNormalized.includes('ro'))) return GlassWater;
    if (nameNormalized.includes('hot water') || nameNormalized.includes('geyser') || nameNormalized.includes('flame') || nameNormalized.includes('heater')) return Flame;
    if (nameNormalized.includes('tv') || nameNormalized.includes('television') || nameNormalized.includes('cable')) return Tv;
    if (nameNormalized.includes('elevator') || nameNormalized.includes('lift')) return ArrowUpDown;
    if (nameNormalized.includes('breakfast') || nameNormalized.includes('coffee') || nameNormalized.includes('tea')) return Coffee;
    if (nameNormalized.includes('cctv') || nameNormalized.includes('surveillance') || nameNormalized.includes('camera')) return Cctv;
    if (nameNormalized.includes('reception') || nameNormalized.includes('front desk') || nameNormalized.includes('room service') || nameNormalized.includes('bell')) return ConciergeBell;
    if (nameNormalized.includes('bath') || nameNormalized.includes('shower')) return Bath;
    if (nameNormalized.includes('bed') || nameNormalized.includes('linen')) return BedDouble;
    if (nameNormalized.includes('pool') || nameNormalized.includes('swim')) return Waves;
    if (nameNormalized.includes('dine') || nameNormalized.includes('dining') || nameNormalized.includes('food') || nameNormalized.includes('restaurant')) return Utensils;
    if (nameNormalized.includes('security') || nameNormalized.includes('guard')) return Shield;
  }

  return Sparkles;
}
