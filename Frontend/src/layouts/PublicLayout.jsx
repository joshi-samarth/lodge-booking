import { Link, Outlet } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Hotel, Phone, Mail, MapPin, Clock } from 'lucide-react';
import PublicNavbar from '../components/navigation/PublicNavbar.jsx';
import SessionExpiredBanner from '../components/navigation/SessionExpiredBanner.jsx';
import { lodgeApi } from '../api/lodge.api.js';
import { formatClockTime } from '../utils/formatDateTime.js';

function buildAddress(lodge) {
  return [lodge?.addressLine, lodge?.city, lodge?.state, [lodge?.country, lodge?.pincode].filter(Boolean).join(' ')]
    .filter(Boolean)
    .join(', ');
}

const FOOTER_LINKS = [
  ['/', 'Home'],
  ['/rooms', 'View rooms'],
  ['/my-bookings', 'My bookings'],
  ['/lodge', 'About the lodge'],
];

export default function PublicLayout() {
  const { data: lodge } = useQuery({
    queryKey: ['public-lodge'],
    queryFn: async () => (await lodgeApi.getAllLodges())?.data?.[0] || null,
  });
  const brand = lodge?.name || 'City Lodge';
  const address = buildAddress(lodge);

  return (
    <div className="flex min-h-screen flex-col bg-background font-sans text-foreground transition-colors duration-200">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground"
      >
        Skip to main content
      </a>
      <PublicNavbar />
      <SessionExpiredBanner />

      <main id="main-content" className="flex-1">
        <Outlet />
      </main>

      <footer id="contact" className="mt-16 border-t border-border bg-navy text-ivory/80 dark:bg-navy-dark">
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-10 px-4 py-12 text-sm sm:px-6 md:grid-cols-3 lg:px-8">
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                <Hotel className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="text-base font-bold text-white">{brand}</span>
            </div>
            {lodge?.description && <p className="line-clamp-3 leading-relaxed text-ivory/70">{lodge.description}</p>}
          </div>

          <div>
            <h2 className="mb-3 text-xs font-bold uppercase tracking-wider text-white">Explore</h2>
            <ul className="space-y-1">
              {FOOTER_LINKS.map(([to, label]) => (
                <li key={to}>
                  <Link
                    to={to}
                    className="inline-flex min-h-9 items-center text-ivory/70 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-copper-light"
                  >
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h2 className="mb-3 text-xs font-bold uppercase tracking-wider text-white">Contact</h2>
            <ul className="space-y-2.5 text-ivory/70">
              {address && (
                <li className="flex items-start gap-2.5">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-copper-light" aria-hidden="true" />
                  {lodge?.googleMapsUrl ? (
                    <a href={lodge.googleMapsUrl} target="_blank" rel="noopener noreferrer" className="hover:text-white">
                      {address}
                    </a>
                  ) : (
                    <span>{address}</span>
                  )}
                </li>
              )}
              {lodge?.phone && (
                <li className="flex items-center gap-2.5">
                  <Phone className="h-4 w-4 shrink-0 text-copper-light" aria-hidden="true" />
                  <a href={`tel:${lodge.phone}`} className="hover:text-white">
                    {lodge.phone}
                  </a>
                </li>
              )}
              {lodge?.email && (
                <li className="flex items-center gap-2.5">
                  <Mail className="h-4 w-4 shrink-0 text-copper-light" aria-hidden="true" />
                  <a href={`mailto:${lodge.email}`} className="break-all hover:text-white">
                    {lodge.email}
                  </a>
                </li>
              )}
              {(lodge?.checkInTime || lodge?.checkOutTime) && (
                <li className="flex items-center gap-2.5">
                  <Clock className="h-4 w-4 shrink-0 text-copper-light" aria-hidden="true" />
                  <span>
                    {lodge?.checkInTime && `Check-in ${formatClockTime(lodge.checkInTime)}`}
                    {lodge?.checkInTime && lodge?.checkOutTime && ' · '}
                    {lodge?.checkOutTime && `Check-out ${formatClockTime(lodge.checkOutTime)}`}
                  </span>
                </li>
              )}
            </ul>
          </div>
        </div>
        <div className="border-t border-white/10 px-4 py-4 text-center text-xs text-ivory/60">
          &copy; {new Date().getFullYear()} {brand}. All rights reserved.
        </div>
      </footer>
    </div>
  );
}
