import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { GoogleOAuthProvider } from '@react-oauth/google';
import { AuthProvider } from './context/AuthContext.jsx';
import AuthLayout from './layouts/AuthLayout.jsx';
import AdminLayout from './layouts/AdminLayout.jsx';
import PublicLayout from './layouts/PublicLayout.jsx';

import HomePage from './pages/public/HomePage.jsx';
import LodgeDetailsPage from './pages/public/LodgeDetailsPage.jsx';
import PublicRoomsPage from './pages/public/PublicRoomsPage.jsx';
import PublicRoomDetailsPage from './pages/public/PublicRoomDetailsPage.jsx';
import CheckoutPage from './pages/public/CheckoutPage.jsx';
import BookingConfirmationPage from './pages/public/BookingConfirmationPage.jsx';

import RegisterPage from './pages/auth/RegisterPage.jsx';
import VerifyEmailPage from './pages/auth/VerifyEmailPage.jsx';
import LoginPage from './pages/auth/LoginPage.jsx';
import ForgotPasswordPage from './pages/auth/ForgotPasswordPage.jsx';
import ResetPasswordPage from './pages/auth/ResetPasswordPage.jsx';

import ProfilePage from './pages/user/ProfilePage.jsx';
import MyBookingsPage from './pages/user/MyBookingsPage.jsx';
import BookingDetailsPage from './pages/user/BookingDetailsPage.jsx';
import AdminDashboardPage from './pages/admin/AdminDashboardPage.jsx';
import AdminAnalyticsDashboardPage from './pages/admin/AdminAnalyticsDashboardPage.jsx';
import AdminReportsPage from './pages/admin/AdminReportsPage.jsx';
import AdminBookingsPage from './pages/admin/AdminBookingsPage.jsx';
import AdminStayOperationsPage from './pages/admin/AdminStayOperationsPage.jsx';
import AdminBookingDetailsPage from './pages/admin/AdminBookingDetailsPage.jsx';
import AdminLodgePage from './pages/admin/AdminLodgePage.jsx';
import AdminLodgesOverviewPage from './pages/admin/AdminLodgesOverviewPage.jsx';
import AdminLodgeCreatePage from './pages/admin/AdminLodgeCreatePage.jsx';
import AdminLodgeImagesPage from './pages/admin/AdminLodgeImagesPage.jsx';
import AdminRoomTypesPage from './pages/admin/AdminRoomTypesPage.jsx';
import AdminRoomsPage from './pages/admin/AdminRoomsPage.jsx';
import AdminRoomCreatePage from './pages/admin/AdminRoomCreatePage.jsx';
import AdminRoomImagesPage from './pages/admin/AdminRoomImagesPage.jsx';
import AdminRoomMaintenancePage from './pages/admin/AdminRoomMaintenancePage.jsx';
import AdminAmenitiesPage from './pages/admin/AdminAmenitiesPage.jsx';
import AdminMaintenancePage from './pages/admin/AdminMaintenancePage.jsx';
import AdminCancellationRulesPage from './pages/admin/AdminCancellationRulesPage.jsx';
import AdminProfilePage from './pages/admin/AdminProfilePage.jsx';

import ProtectedRoute from './components/routes/ProtectedRoute.jsx';
import AdminRoute from './components/routes/AdminRoute.jsx';
import GuestRoute from './components/routes/GuestRoute.jsx';

import { BookingProvider } from './context/BookingContext.jsx';
import { ThemeProvider } from './context/ThemeContext.jsx';
import { ToastProvider } from './context/ToastContext.jsx';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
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

              {/* Admin-Only Routes wrapped in AdminLayout */}
              <Route element={<AdminRoute />}>
                <Route element={<AdminLayout />}>
                  <Route path="/admin" element={<AdminDashboardPage />} />
                  <Route path="/admin/analytics" element={<AdminAnalyticsDashboardPage />} />
                  <Route path="/admin/reports" element={<AdminReportsPage />} />
                  <Route path="/admin/stays" element={<AdminStayOperationsPage />} />
                  <Route path="/admin/bookings" element={<AdminBookingsPage />} />
                  <Route path="/admin/bookings/:bookingId" element={<AdminBookingDetailsPage />} />
                  <Route path="/admin/lodges" element={<AdminLodgesOverviewPage />} />
                  <Route path="/admin/lodges/new" element={<AdminLodgeCreatePage />} />
                  <Route path="/admin/lodge" element={<AdminLodgePage />} />
                  <Route path="/admin/lodge/images" element={<AdminLodgeImagesPage />} />
                  <Route path="/admin/room-types" element={<AdminRoomTypesPage />} />
                  <Route path="/admin/rooms" element={<AdminRoomsPage />} />
                  <Route path="/admin/rooms/new" element={<AdminRoomCreatePage />} />
                  <Route path="/admin/rooms/:roomId/images" element={<AdminRoomImagesPage />} />
                  <Route path="/admin/rooms/:roomId/maintenance" element={<AdminRoomMaintenancePage />} />
                  <Route path="/admin/amenities" element={<AdminAmenitiesPage />} />
                  <Route path="/admin/maintenance" element={<AdminMaintenancePage />} />
                  <Route path="/admin/cancellation-rules" element={<AdminCancellationRulesPage />} />
                  <Route path="/admin/profile" element={<AdminProfilePage />} />
                </Route>
              </Route>
            </Routes>

          </BrowserRouter>
        </BookingProvider>
      </AuthProvider>
    </ToastProvider>
  </ThemeProvider>
</QueryClientProvider>
    </GoogleOAuthProvider>
  );
}
