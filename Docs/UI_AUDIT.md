# LODGE BOOKING SYSTEM — COMPLETE UI CONTRAST & ACCESSIBILITY AUDIT CHECKLIST

Authoritative route and component inventory generated directly from application source code (`App.jsx`, layout wrappers, and modal dialogs).

## Design System Target: Urban Boutique
- **Typography:** DM Sans across all headings, body, controls, and tables.
- **Icons:** Lucide React only (no emojis).
- **Target Accessibility:** WCAG 2.2 AA (Normal text >= 4.5:1, Large text >= 3:1, UI boundaries & icons >= 3:1).
- **Palette Specification:**
  - **Light Mode:**
    - Background: `#F7F5F0` (Warm Ivory)
    - Surface / Cards: `#FFFFFF`
    - Secondary Surface / Muted: `#F0EBE4`
    - Primary Text: `#1F3442` (Deep Navy)
    - Secondary / Body Text: `#38444B` (Slate)
    - Primary Action: `#1F3442` (Deep Navy)
    - Primary Action Text: `#FFFFFF`
    - Borders: `#DCD7CF`
    - Accent: `#B77952` (Copper)
  - **Dark Mode:**
    - Background: `#101A20` (Dark Navy Base)
    - Surface / Cards: `#1B2A32` (Surface Navy)
    - Secondary Surface: `#243640`
    - Elevated Surface: `#2B3D47`
    - Primary Text: `#F7F5F0` (Warm Ivory)
    - Secondary / Body Text: `#CDD5D8` (Cool Muted Slate)
    - Primary Action: `#B77952` (Warm Copper)
    - Primary Action Text: `#101A20` (Dark Navy for 7.2:1 contrast)
    - Borders: `#40515A`
    - Accent: `#D79B72` (Light Copper)

---

## 1. Route Inventory & Audit Matrix

| ID | Route Path | Component | Layout | Light Mode | Dark Mode | Interactive States | Status |
|:---|:---|:---|:---|:---:|:---:|:---:|:---:|
| **P01** | `/` | `HomePage` | `PublicLayout` | [ ] | [ ] | Hero search, filters, room cards, reviews, facilities | PENDING |
| **P02** | `/rooms` | `PublicRoomsPage` | `PublicLayout` | [ ] | [ ] | Search bar, price filters, date picker, room cards | PENDING |
| **P03** | `/rooms/:roomId` | `PublicRoomDetailsPage` | `PublicLayout` | [ ] | [ ] | Gallery, amenities grid, pricing summary, date picker, booking form | PENDING |
| **P04** | `/checkout` | `CheckoutPage` | `PublicLayout` | [ ] | [ ] | 10-min countdown timer, price breakdown, guest form, payment button | PENDING |
| **P05** | `/booking-confirmation/:bookingId` | `BookingConfirmationPage` | `PublicLayout` | [ ] | [ ] | Confirmation badge, summary card, actions | PENDING |
| **A01** | `/register` | `RegisterPage` | `AuthLayout` | [ ] | [ ] | Form inputs, validation errors, Google OAuth, submit button | PENDING |
| **A02** | `/verify-email` | `VerifyEmailPage` | `AuthLayout` | [ ] | [ ] | OTP input boxes, timer, resend button | PENDING |
| **A03** | `/login` | `LoginPage` | `AuthLayout` | [ ] | [ ] | Email/password fields, Google sign-in, links | PENDING |
| **A04** | `/forgot-password` | `ForgotPasswordPage` | `AuthLayout` | [ ] | [ ] | Email input, reset submission | PENDING |
| **A05** | `/reset-password` | `ResetPasswordPage` | `AuthLayout` | [ ] | [ ] | Token & new password inputs | PENDING |
| **U01** | `/profile` | `ProfilePage` | `PublicLayout` | [ ] | [ ] | User details, profile edit inputs, save button | PENDING |
| **U02** | `/my-bookings` | `MyBookingsPage` | `PublicLayout` | [ ] | [ ] | Booking status badges, refund status labels, cards | PENDING |
| **U03** | `/my-bookings/:bookingId` | `BookingDetailsPage` | `PublicLayout` | [ ] | [ ] | Customer refund status section, cancellation modal | PENDING |
| **AD01** | `/admin` | `AdminDashboardPage` | `AdminLayout` | [ ] | [ ] | Metric cards, quick actions, recent reservations table | PENDING |
| **AD02** | `/admin/analytics` | `AdminAnalyticsDashboardPage` | `AdminLayout` | [ ] | [ ] | Date range picker, charts, revenue cards | PENDING |
| **AD03** | `/admin/reports` | `AdminReportsPage` | `AdminLayout` | [ ] | [ ] | Report tabs, refund table, export buttons | PENDING |
| **AD04** | `/admin/stays` | `AdminStayOperationsPage` | `AdminLayout` | [ ] | [ ] | Tabs, search filter, stay status badges, check-in/out buttons | PENDING |
| **AD05** | `/admin/bookings` | `AdminBookingsPage` | `AdminLayout` | [ ] | [ ] | Filter controls, status pills, booking table | PENDING |
| **AD06** | `/admin/bookings/:bookingId` | `AdminBookingDetailsPage` | `AdminLayout` | [ ] | [ ] | Guest info, ledger, refund modal, cancellation modal | PENDING |
| **AD07** | `/admin/lodges` | `AdminLodgesOverviewPage` | `AdminLayout` | [ ] | [ ] | Lodge list cards, edit/view buttons | PENDING |
| **AD08** | `/admin/lodges/new` | `AdminLodgeCreatePage` | `AdminLayout` | [ ] | [ ] | Multi-section lodge form, common amenities grid | PENDING |
| **AD09** | `/admin/lodge` | `AdminLodgePage` | `AdminLayout` | [ ] | [ ] | Lodge settings, property-wide amenities selection cards | PENDING |
| **AD10** | `/admin/lodge/images` | `AdminLodgeImagesPage` | `AdminLayout` | [ ] | [ ] | Upload area, image gallery cards, delete buttons | PENDING |
| **AD11** | `/admin/room-types` | `AdminRoomTypesPage` | `AdminLayout` | [ ] | [ ] | Room type list, create/edit modal | PENDING |
| **AD12** | `/admin/rooms` | `AdminRoomsPage` | `AdminLayout` | [ ] | [ ] | Physical rooms grid, maintenance pills, room cards | PENDING |
| **AD13** | `/admin/rooms/new` | `AdminRoomCreatePage` | `AdminLayout` | [ ] | [ ] | Physical room creation form, amenities selection | PENDING |
| **AD14** | `/admin/rooms/:roomId/images` | `AdminRoomImagesPage` | `AdminLayout` | [ ] | [ ] | Room photo manager, upload dropzone | PENDING |
| **AD15** | `/admin/rooms/:roomId/maintenance` | `AdminRoomMaintenancePage` | `AdminLayout` | [ ] | [ ] | Room-level block table, add block modal | PENDING |
| **AD16** | `/admin/amenities` | `AdminAmenitiesPage` | `AdminLayout` | [ ] | [ ] | Amenity catalog cards, add/edit modal, delete confirm | PENDING |
| **AD17** | `/admin/maintenance` | `AdminMaintenancePage` | `AdminLayout` | [ ] | [ ] | Lodge-wide blocks table, filter, create modal | PENDING |
| **AD18** | `/admin/cancellation-rules` | `AdminCancellationRulesPage` | `AdminLayout` | [ ] | [ ] | Tiered refund rules table, refund calculator, modal | PENDING |

---

## 2. Shared Overlays & Dialogs Inventory

1. **Admin Refund Dialog** (`AdminBookingDetailsPage`):
   - Background: Dark modal overlay `bg-black/60` -> Surface `dark:bg-[#1B2A32]`.
   - Read-only monetary summary card: `bg-[#F7F5F0]/80 dark:bg-[#243640]/80`.
   - Preset dropdown & custom reason input: `text-[#1F3442] dark:text-[#F7F5F0]`.
   - Buttons: Secondary Cancel & Primary Full Refund (`bg-[#B77952] text-[#101A20]`).
2. **Admin Cancellation Dialog** (`AdminBookingDetailsPage`):
   - Header & text: `text-[#1F3442] dark:text-[#F7F5F0]`.
   - Reason textarea: high-contrast dark background `dark:bg-[#243640]` with light text `dark:text-[#F7F5F0]`.
3. **Guest Check-In / Check-Out / No-Show Modals** (`AdminStayOperationsPage`):
   - Room selection checkboxes, keys, guest confirmation summary.
4. **Amenity Create / Edit / Delete Modals** (`AdminAmenitiesPage`):
   - Input fields, icon preview, confirm deletion modal.
5. **Room Type & Room Maintenance Modals** (`AdminRoomTypesPage`, `AdminMaintenancePage`):
   - Form inputs, date pickers, reason inputs.

---

## 3. Shared Component Token Verification

- `Card`: Background `bg-white dark:bg-[#1B2A32]`, Border `border-[#DCD7CF] dark:border-[#40515A]`, Text `text-[#1F3442] dark:text-[#F7F5F0]`.
- `Modal`: Overlay `bg-black/60 dark:bg-black/80`, Container `bg-white dark:bg-[#1B2A32]`, Header `bg-[#F7F5F0]/70 dark:bg-[#243640]/70`.
- `Button`: Primary (`bg-[#1F3442] text-white` in light, `bg-[#B77952] text-[#101A20]` in dark), Secondary (`bg-[#F0EBE4] dark:bg-[#243640]`), Outline, Danger.
- `Input` / `Select` / `Textarea`: Background `bg-white dark:bg-[#101A20]`, Border `border-[#DCD7CF] dark:border-[#40515A]`, Text `text-[#1F3442] dark:text-[#F7F5F0]`.
- `FormField`: Label `text-[#1F3442] dark:text-[#F7F5F0]`, HelpText `text-[#38444B] dark:text-[#CDD5D8]`.
- `Badge`: Semantic status tokens for Active, Warning, Danger, Accent, Navy, Info with dedicated light/dark text contrast.
- `AmenitySelectorCard`: Reusable high-contrast card for both unselected and selected states in Light & Dark modes.
