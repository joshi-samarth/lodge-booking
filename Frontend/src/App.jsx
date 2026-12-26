import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { GoogleOAuthProvider } from '@react-oauth/google';
import { AuthProvider } from './context/AuthContext.jsx';
import AuthLayout from './layouts/AuthLayout.jsx';
import AdminLayout from './layouts/AdminLayout.jsx';
import PublicLayout from './layouts/PublicLayout.jsx';
import RouteLoadingFallback from './components/ui/RouteLoadingFallback.jsx';
import ScrollToTop from './components/navigation/ScrollToTop.jsx';

// Public Customer Website Pages (Code-split with React.lazy)
const HomePage = lazy(() => import('./pages/public/HomePage.jsx'));
const LodgeDetailsPage = lazy(() => import('./pages/public/LodgeDetailsPage.jsx'));
const PublicRoomsPage = lazy(() => import('./pages/public/PublicRoomsPage.jsx'));
const PublicRoomDetailsPage = lazy(() => import('./pages/public/PublicRoomDetailsPage.jsx'));
const CheckoutPage = lazy(() => import('./pages/public/CheckoutPage.jsx'));
const BookingConfirmationPage = lazy(() => import('./pages/public/BookingConfirmationPage.jsx'));

// Guest Auth Pages
const RegisterPage = lazy(() => import('./pages/auth/RegisterPage.jsx'));
const VerifyEmailPage = lazy(() => import('./pages/auth/VerifyEmailPage.jsx'));
const LoginPage = lazy(() => import('./pages/auth/LoginPage.jsx'));
const ForgotPasswordPage = lazy(() => import('./pages/auth/ForgotPasswordPage.jsx'));
const ResetPasswordPage = lazy(() => import('./pages/auth/ResetPasswordPage.jsx'));

// Authenticated User Pages
const ProfilePage = lazy(() => import('./pages/user/ProfilePage.jsx'));
const MyBookingsPage = lazy(() => import('./pages/user/MyBookingsPage.jsx'));
const BookingDetailsPage = lazy(() => import('./pages/user/BookingDetailsPage.jsx'));

// Admin Management & Operations Pages
const AdminDashboardPage = lazy(() => import('./pages/admin/AdminDashboardPage.jsx'));
const AdminAnalyticsDashboardPage = lazy(() => import('./pages/admin/AdminAnalyticsDashboardPage.jsx'));
const AdminReportsPage = lazy(() => import('./pages/admin/AdminReportsPage.jsx'));
const AdminBookingsPage = lazy(() => import('./pages/admin/AdminBookingsPage.jsx'));
const AdminStayOperationsPage = lazy(() => import('./pages/admin/AdminStayOperationsPage.jsx'));
const AdminBookingDetailsPage = lazy(() => import('./pages/admin/AdminBookingDetailsPage.jsx'));
const AdminLodgesOverviewPage = lazy(() => import('./pages/admin/AdminLodgesOverviewPage.jsx'));
const AdminLodgeCreatePage = lazy(() => import('./pages/admin/AdminLodgeCreatePage.jsx'));
const AdminLodgePage = lazy(() => import('./pages/admin/AdminLodgePage.jsx'));
const AdminLodgeImagesPage = lazy(() => import('./pages/admin/AdminLodgeImagesPage.jsx'));
const AdminRoomTypesPage = lazy(() => import('./pages/admin/AdminRoomTypesPage.jsx'));
const AdminRoomsPage = lazy(() => import('./pages/admin/AdminRoomsPage.jsx'));
const AdminRoomCreatePage = lazy(() => import('./pages/admin/AdminRoomCreatePage.jsx'));
const AdminRoomImagesPage = lazy(() => import('./pages/admin/AdminRoomImagesPage.jsx'));
const AdminRoomMaintenancePage = lazy(() => import('./pages/admin/AdminRoomMaintenancePage.jsx'));
const AdminAmenitiesPage = lazy(() => import('./pages/admin/AdminAmenitiesPage.jsx'));
const AdminMaintenancePage = lazy(() => import('./pages/admin/AdminMaintenancePage.jsx'));
const AdminCancellationRulesPage = lazy(() => import('./pages/admin/AdminCancellationRulesPage.jsx'));
const AdminProfilePage = lazy(() => import('./pages/admin/AdminProfilePage.jsx'));
const AdminStaffPage = lazy(() => import('./pages/admin/AdminStaffPage.jsx'));

// Front Desk (Receptionist + Admin) Pages
const FrontDeskPage = lazy(() => import('./pages/frontDesk/FrontDeskPage.jsx'));
const WalkInBookingPage = lazy(() => import('./pages/frontDesk/WalkInBookingPage.jsx'));

import ProtectedRoute from './components/routes/ProtectedRoute.jsx';
import RoleRoute from './components/routes/RoleRoute.jsx';
import GuestRoute from './components/routes/GuestRoute.jsx';

import { BookingProvider } from './context/BookingContext.jsx';
import { ThemeProvider } from './context/ThemeContext.jsx';
import { ToastProvider } from './context/ToastContext.jsx';
import { ROLES, STAFF_ROLES } from './utils/roles.js';

const ADMIN_ONLY = [ROLES.ADMIN];

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000,
      gcTime: 30 * 60 * 1000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

const googleClientId = (import.meta.env.VITE_GOOGLE_CLIENT_ID || '').replace(/^["']|["']$/g, '').trim();

export default function App() {
  return (
    <GoogleOAuthProvider clientId={googleClientId}>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <ToastProvider>
            <AuthProvider>
              <BookingProvider>
                <BrowserRouter>
                  <ScrollToTop />
                  <Suspense fallback={<RouteLoadingFallback />}>
                    <Routes>
                      {/* Public Customer Website Routes */}
                      <Route element={<PublicLayout />}>
                        <Route path="/" element={<HomePage />} />
                        <Route path="/lodge" element={<LodgeDetailsPage />} />
                        <Route path="/rooms" element={<PublicRoomsPage />} />
                        <Route path="/rooms/:roomId" element={<PublicRoomDetailsPage />} />
                        <Route path="/checkout" element={<CheckoutPage />} />
                        <Route path="/booking-confirmation/:bookingId" element={<BookingConfirmationPage />} />
                      </Route>

                      {/* Guest-only Auth Routes */}
                      <Route element={<GuestRoute />}>
                        <Route element={<AuthLayout />}>
                          <Route path="/register" element={<RegisterPage />} />
                          <Route path="/verify-email" element={<VerifyEmailPage />} />
                          <Route path="/login" element={<LoginPage />} />
                        </Route>
                      </Route>

                      {/* Password Recovery Routes (accessible whether guest or logged in) */}
                      <Route element={<AuthLayout />}>
                        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                        <Route path="/reset-password" element={<ResetPasswordPage />} />
                      </Route>

                      {/* Protected User Routes */}
                      <Route element={<ProtectedRoute />}>
                        <Route element={<PublicLayout />}>
                          <Route path="/profile" element={<ProfilePage />} />
                          <Route path="/my-bookings" element={<MyBookingsPage />} />
                          <Route path="/my-bookings/:bookingId" element={<BookingDetailsPage />} />
                        </Route>
                      </Route>

                      {/* Back-office routes (AdminLayout). Staff = ADMIN + RECEPTIONIST; nested guard narrows to ADMIN. */}
                      <Route element={<RoleRoute roles={STAFF_ROLES} />}>
                        <Route element={<AdminLayout />}>
                          {/* Front desk: receptionists and admins */}
                          <Route path="/admin/front-desk" element={<FrontDeskPage />} />
                          <Route path="/admin/walk-in" element={<WalkInBookingPage />} />
                          <Route path="/admin/stays" element={<AdminStayOperationsPage />} />
                          <Route path="/admin/bookings" element={<AdminBookingsPage />} />
                          <Route path="/admin/bookings/:bookingId" element={<AdminBookingDetailsPage />} />
                          <Route path="/admin/profile" element={<AdminProfilePage />} />

                          {/* Admin only: configuration, money and insights */}
                          <Route element={<RoleRoute roles={ADMIN_ONLY} />}>
                            <Route path="/admin" element={<AdminDashboardPage />} />
                            <Route path="/admin/analytics" element={<AdminAnalyticsDashboardPage />} />
                            <Route path="/admin/reports" element={<AdminReportsPage />} />
                            <Route path="/admin/staff" element={<AdminStaffPage />} />
                            <Route path="/admin/lodges" element={<AdminLodgesOverviewPage />} />
                            <Route path="/admin/lodges/new" element={<AdminLodgeCreatePage />} />
                            <Route path="/admin/lodge" element={<AdminLodgePage />} />
                            <Route path="/admin/lodge/images" element={<AdminLodgeImagesPage />} />
                            <Route path="/admin/room-types" element={<AdminRoomTypesPage />} />
                            <Route path="/admin/rooms" element={<AdminRoomsPage />} />
                            <Route path="/admin/rooms/new" element={<AdminRoomCreatePage />} />
                            <Route path="/admin/rooms/:roomId/edit" element={<AdminRoomCreatePage />} />
                            <Route path="/admin/rooms/:roomId/images" element={<AdminRoomImagesPage />} />
                            <Route path="/admin/rooms/:roomId/maintenance" element={<AdminRoomMaintenancePage />} />
                            <Route path="/admin/amenities" element={<AdminAmenitiesPage />} />
                            <Route path="/admin/maintenance" element={<AdminMaintenancePage />} />
                            <Route path="/admin/cancellation-rules" element={<AdminCancellationRulesPage />} />
                          </Route>
                        </Route>
                      </Route>
                    </Routes>
                  </Suspense>

          </BrowserRouter>
        </BookingProvider>
      </AuthProvider>
    </ToastProvider>
  </ThemeProvider>
</QueryClientProvider>
    </GoogleOAuthProvider>
  );
}
