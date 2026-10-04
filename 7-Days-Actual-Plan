# 🏨 Lodge Booking & Management System

A production-oriented **Lodge Booking and Management System** built for a real-world lodge business. The system allows customers to discover rooms, check real-time availability, make bookings, complete online payments, and manage their reservations.

Administrators can manage rooms, room images, pricing, availability, bookings, customers, payments, maintenance status, and business analytics through an administrative dashboard.

The primary engineering focus of this project is **booking correctness, concurrency handling, payment reliability, security, and maintainable backend architecture** rather than simply implementing CRUD operations.

---

## 📌 Table of Contents

* [Project Overview](#-project-overview)
* [Problem Statement](#-problem-statement)
* [Goals](#-goals)
* [Key Features](#-key-features)
* [Engineering Challenges](#-engineering-challenges)
* [System Architecture](#-system-architecture)
* [Technology Stack](#-technology-stack)
* [Architecture Decisions](#-architecture-decisions)
* [Application Modules](#-application-modules)
* [User Roles](#-user-roles)
* [Booking Flow](#-booking-flow)
* [Payment Flow](#-payment-flow)
* [Concurrency & Double-Booking Prevention](#-concurrency--double-booking-prevention)
* [Database Design](#-database-design)
* [Authentication & Authorization](#-authentication--authorization)
* [Image Management](#-image-management)
* [Pricing System](#-pricing-system)
* [Cancellation & Refunds](#-cancellation--refunds)
* [Security](#-security)
* [Validation & Error Handling](#-validation--error-handling)
* [Idempotency](#-idempotency)
* [Testing Strategy](#-testing-strategy)
* [Load Testing](#-load-testing)
* [Docker](#-docker)
* [CI/CD](#-cicd)
* [AWS Deployment](#-aws-deployment)
* [API Documentation](#-api-documentation)
* [Project Structure](#-project-structure)
* [Local Development Setup](#-local-development-setup)
* [Environment Variables](#-environment-variables)
* [API Overview](#-api-overview)
* [Important Engineering Decisions](#-important-engineering-decisions)
* [Failure Scenarios](#-failure-scenarios)
* [Scalability Considerations](#-scalability-considerations)
* [Testing Results](#-testing-results)
* [Future Improvements](#-future-improvements)
* [Project Status](#-project-status)
* [Author](#-author)

---

# 📖 Project Overview

The Lodge Booking & Management System is a full-stack web application designed to digitize the booking and operational workflow of a small lodge.

Customers can:

* Browse available rooms
* View room details and images
* Check room availability for selected dates
* Calculate booking prices
* Make online payments
* Receive booking confirmation
* View booking history
* Cancel bookings according to the cancellation policy
* Request refunds where applicable
* Submit reviews after completing a stay

Administrators can:

* Manage lodge information
* Create, update and remove rooms
* Upload and manage room images
* Configure room pricing
* Manage room availability
* Mark rooms as under maintenance
* Manage customer bookings
* Manage cancellations and refunds
* Monitor payments
* View occupancy and revenue statistics
* Review customer information
* Track important administrative actions

---

# 🎯 Problem Statement

Small lodges often manage their reservations using manual processes, phone calls, messaging applications, spreadsheets, or disconnected systems.

This creates several problems:

1. Customers may not know the current availability of rooms.
2. Administrators have to manually track bookings.
3. Multiple customers may attempt to book the same room for the same dates.
4. Payment and booking status may become inconsistent.
5. Room information and images may be difficult to maintain.
6. Cancellation and refund processes may require manual work.
7. There may be no centralized dashboard for managing the property.
8. Business owners may have limited visibility into occupancy and revenue.

This project addresses these problems by providing a centralized booking and management platform.

---

# 🎯 Project Goals

The main goals of the system are:

### 1. Reliable Booking

Ensure that two customers cannot successfully book the same room for overlapping dates.

### 2. Accurate Availability

Availability should always be calculated from the backend and database rather than trusted from frontend state.

### 3. Secure Payments

Integrate online payments and correctly handle payment confirmation through verified webhooks.

### 4. Administrative Control

Provide administrators with complete control over rooms, pricing, availability, bookings, and property information.

### 5. Production-Oriented Backend

Build the backend using proper:

* Authentication
* Authorization
* Validation
* Transactions
* Error handling
* Security
* Testing
* Logging
* API design

### 6. Maintainable Architecture

Use a modular architecture that can evolve as the business grows.

---

# ✨ Key Features

## 👤 Customer Features

### Authentication

* User registration
* User login
* JWT-based authentication
* Access tokens
* Refresh tokens
* Logout
* Password hashing
* Protected routes

### Lodge Discovery

* View lodge information
* View available rooms
* View room details
* View room images
* View amenities
* View room capacity
* View pricing

### Availability

Users can select:

```text
Check-in date
Check-out date
Number of guests
```

The backend then determines which rooms are available.

### Booking

Customers can:

* Select a room
* Select dates
* View price breakdown
* Confirm booking
* Complete payment
* Receive confirmation
* View booking details

### Booking Management

Customers can:

* View upcoming bookings
* View previous bookings
* View booking status
* Cancel eligible bookings
* View payment status
* View refund status

### Reviews

Customers can submit reviews after completing an eligible stay.

---

# 👨‍💼 Admin Features

## Dashboard

The admin dashboard provides information such as:

* Total rooms
* Available rooms
* Occupied rooms
* Rooms under maintenance
* Upcoming check-ins
* Upcoming check-outs
* Total bookings
* Revenue
* Occupancy rate

## Lodge Management

Admins can:

* Update lodge name
* Update description
* Update address
* Update contact information
* Manage amenities
* Manage lodge images

## Room Management

Admins can:

* Create rooms
* Update rooms
* Delete rooms
* Change room price
* Change room type
* Change room capacity
* Activate/deactivate rooms
* Mark rooms under maintenance

## Image Management

Admins can:

* Upload room images
* Delete images
* Set primary image
* Reorder images

## Booking Management

Admins can:

* View all bookings
* Search bookings
* Filter bookings
* View booking details
* View customer information
* View payment information
* Cancel bookings where appropriate
* Manage refunds

---

# 🧠 Engineering Challenges

This project focuses on solving real backend engineering problems.

## 1. Concurrent Booking

Two users may attempt to book the same room at almost exactly the same time.

Example:

```text
User A ───────┐
              ├──> Room 101
User B ───────┘
```

Both requests may see the room as available.

The system must ensure that only one valid booking succeeds.

---

## 2. Booking Overlap

Existing booking:

```text
10 Oct ───────── 13 Oct
```

Requested booking:

```text
12 Oct ───────── 15 Oct
```

These bookings overlap.

The system must reject the second booking.

---

## 3. Payment Reliability

A payment can succeed while the application server temporarily fails.

For example:

```text
Customer pays
      ↓
Payment succeeds
      ↓
Application crashes
```

The booking system must still eventually reach the correct state.

This is why payment webhooks are used.

---

## 4. Duplicate Webhooks

Payment providers may retry webhook events.

Therefore:

```text
Webhook 1 → received
Webhook 2 → received
Webhook 3 → received
```

must not create duplicate effects.

The system uses idempotent processing.

---

## 5. Backend Price Authority

The frontend must never be trusted to determine the final booking amount.

The backend recalculates the amount using:

```text
Room price
× Number of nights
+ Taxes
- Discounts
= Final amount
```

---

# 🏗️ System Architecture

The application follows a **modular monolith architecture**.

```text
                         ┌──────────────────┐
                         │     Customer     │
                         │     Browser      │
                         └────────┬─────────┘
                                  │
                                  │ HTTPS
                                  ▼
                         ┌──────────────────┐
                         │     Next.js      │
                         │    Frontend      │
                         └────────┬─────────┘
                                  │
                                  │ REST API
                                  ▼
                         ┌──────────────────┐
                         │ Node.js/Express  │
                         │     Backend      │
                         └────────┬─────────┘
                                  │
              ┌───────────────────┼───────────────────┐
              │                   │                   │
              ▼                   ▼                   ▼
       ┌──────────────┐    ┌──────────────┐    ┌──────────────┐
       │ PostgreSQL   │    │   AWS S3     │    │   Razorpay   │
       │   Database   │    │    Images    │    │   Payments   │
       └──────────────┘    └──────────────┘    └──────────────┘
```

---

# 🧱 Why Modular Monolith?

The application uses a modular monolith rather than microservices.

The backend is logically divided into independent modules:

```text
Authentication
Users
Rooms
Bookings
Payments
Reviews
Coupons
Admin
```

However, they are deployed as one backend application.

This provides:

* Simpler development
* Easier deployment
* Easier debugging
* Lower operational complexity
* Clear module boundaries
* A path toward future service extraction if necessary

For a lodge with approximately 15 rooms, introducing microservices would add complexity without providing meaningful benefits.

---

# 🛠️ Technology Stack

## Frontend

* Next.js
* TypeScript
* Tailwind CSS

## Backend

* Node.js
* Express.js
* TypeScript

## Database

* PostgreSQL
* Prisma ORM

## Authentication

* JWT
* Refresh Tokens
* Argon2/bcrypt

## Validation

* Zod

## File Storage

* AWS S3

## Payment

* Razorpay

## Testing

* Jest/Vitest
* Supertest

## API Documentation

* Swagger / OpenAPI

## DevOps

* Docker
* GitHub Actions
* AWS

## Load Testing

* k6

---

# 🧩 Application Modules

The backend is organized into modules.

```text
src/
│
├── modules/
│   │
│   ├── auth/
│   │   ├── auth.controller.ts
│   │   ├── auth.service.ts
│   │   ├── auth.routes.ts
│   │   └── auth.validation.ts
│   │
│   ├── users/
│   │
│   ├── rooms/
│   │
│   ├── bookings/
│   │
│   ├── payments/
│   │
│   ├── reviews/
│   │
│   ├── coupons/
│   │
│   └── admin/
│
├── middleware/
├── config/
├── utils/
├── db/
├── app.ts
└── server.ts
```

Each module contains its own business logic rather than placing everything into one large controller.

---

# 👥 User Roles

The system currently supports two primary roles.

## CUSTOMER

A customer can:

* Browse rooms
* Check availability
* Create bookings
* Make payments
* View bookings
* Cancel bookings
* Submit reviews

## ADMIN

An administrator can:

* Manage lodge
* Manage rooms
* Manage images
* Manage pricing
* Manage bookings
* Manage users
* Manage payments
* Manage maintenance
* View analytics

Authorization is enforced on the backend.

---

# 🔄 Booking Flow

The complete booking process is:

```text
Customer
   │
   ▼
Select Dates
   │
   ▼
Check Availability
   │
   ▼
Select Room
   │
   ▼
Calculate Price
   │
   ▼
Create Booking / Payment Order
   │
   ▼
Complete Payment
   │
   ▼
Payment Provider Webhook
   │
   ▼
Verify Webhook
   │
   ▼
Confirm Booking
   │
   ▼
Send Confirmation
```

---

# 💳 Payment Flow

The payment system uses Razorpay.

```text
Customer
    │
    ▼
Backend
    │
    ▼
Create Razorpay Order
    │
    ▼
Customer Pays
    │
    ▼
Razorpay
    │
    ▼
Webhook
    │
    ▼
Backend
    │
    ├── Verify Signature
    │
    ├── Check Idempotency
    │
    └── Update Payment
              │
              ▼
       Confirm Booking
```

The application does not blindly trust the frontend payment response.

---

# 🔒 Concurrency & Double-Booking Prevention

One of the most important engineering problems in this project is preventing double booking.

Consider:

```text
Room 101
10 Oct → 13 Oct
```

Two users send requests simultaneously:

```text
Request A ──────┐
                ├──> Room 101
Request B ──────┘
```

A naive implementation could result in:

```text
Booking A → SUCCESS
Booking B → SUCCESS
```

which would create an invalid state.

The system therefore performs availability checking and booking creation within a controlled database operation using PostgreSQL transactions and appropriate concurrency protection.

The database is treated as the final source of truth.

### Important principle

> Availability shown by the frontend is informational. The final booking decision is made by the backend/database.

---

# 🗄️ Database Design

The initial database contains the following entities:

```text
User
Lodge
Room
RoomImage
Booking
Payment
Review
Coupon
AuditLog
RefreshToken
```

## User

```text
id
name
email
passwordHash
role
createdAt
updatedAt
```

## Lodge

```text
id
name
description
address
latitude
longitude
createdAt
updatedAt
```

## Room

```text
id
lodgeId
roomNumber
type
capacity
basePrice
status
createdAt
updatedAt
```

## RoomImage

```text
id
roomId
url
isPrimary
displayOrder
createdAt
```

## Booking

```text
id
userId
roomId
checkIn
checkOut
guests
status
totalAmount
createdAt
updatedAt
```

## Payment

```text
id
bookingId
provider
providerOrderId
providerPaymentId
amount
status
createdAt
updatedAt
```

## Review

```text
id
userId
roomId
bookingId
rating
comment
createdAt
```

## Coupon

```text
id
code
discountType
discountValue
expiresAt
isActive
```

## AuditLog

```text
id
adminId
action
resource
resourceId
oldValue
newValue
ipAddress
createdAt
```

---

# 🔐 Authentication & Authorization

The application uses JWT-based authentication.

## Login

```text
User
 ↓
Email + Password
 ↓
Backend
 ↓
Verify Password
 ↓
Access Token + Refresh Token
```

The access token is used for authenticated API requests.

The refresh token is used to obtain a new access token when the access token expires.

---

# 🔑 Password Security

Passwords are never stored in plain text.

Instead:

```text
Password
   ↓
Argon2/bcrypt
   ↓
Password Hash
   ↓
Database
```

During login:

```text
Password
   ↓
Hash Verification
   ↓
Match?
```

---

# 🖼️ Image Management

Images are stored in AWS S3 rather than PostgreSQL.

Architecture:

```text
Admin
  │
  ▼
Frontend
  │
  ▼
Backend
  │
  ▼
AWS S3
  │
  ▼
Image URL
  │
  ▼
PostgreSQL
```

PostgreSQL stores metadata such as:

```text
URL
Room ID
Primary Image
Display Order
```

This keeps the database focused on structured application data.

---

# 💰 Pricing System

The backend calculates the final booking price.

Basic calculation:

```text
Number of Nights
        ×
Room Price
        +
Taxes
        -
Discount
        =
Final Amount
```

Example:

```text
Room price = ₹2,500

Check-in  = 10 Oct
Check-out = 13 Oct

Nights = 3

Room cost = ₹2,500 × 3
          = ₹7,500
```

The frontend does not determine the final payable amount.

---

# ❌ Cancellation & Refunds

Customers can cancel bookings according to the configured cancellation policy.

Example flow:

```text
Confirmed Booking
       │
       ▼
Cancellation Request
       │
       ▼
Check Cancellation Policy
       │
       ▼
Calculate Refund
       │
       ▼
Process Refund
       │
       ▼
Update Booking
       │
       ▼
Update Payment
```

Actual cancellation rules are configurable according to the lodge's business requirements.

---

# 🛡️ Security

The application implements multiple security practices.

## Authentication

* JWT authentication
* Refresh tokens
* Secure password hashing

## Authorization

* Role-based access control
* Backend authorization checks
* Protected admin routes

## Input Validation

All important request bodies and parameters are validated.

## HTTP Security

Security headers are configured using Helmet.

## CORS

Only trusted frontend origins are allowed.

## Rate Limiting

Sensitive endpoints such as login and authentication-related APIs are protected against excessive requests.

## Secrets

Sensitive credentials are stored in environment variables.

Never commit:

```text
.env
AWS secrets
JWT secrets
Razorpay secrets
Database credentials
```

---

# ✅ Validation & Error Handling

The API validates:

* Request body
* Query parameters
* Route parameters
* Dates
* Email addresses
* Room IDs
* Guest count
* Payment information

The backend uses consistent error responses.

Example:

```json
{
  "success": false,
  "message": "Room is not available for the selected dates"
}
```

Errors are handled centrally using Express middleware.

---

# 🔁 Idempotency

Idempotency is important for payment processing and other operations where the same request/event may be received multiple times.

Example:

```text
Payment Webhook
       │
       ▼
Already processed?
    /       \
  YES       NO
   │         │
Ignore     Process
             │
             ▼
          Confirm
```

Payment provider identifiers are stored so duplicate webhook events do not create duplicate effects.

---

# 🧪 Testing Strategy

Testing is divided into multiple levels.

## Unit Testing

Business logic is tested independently.

Examples:

* Price calculation
* Date validation
* Discount calculation
* Cancellation rules
* Booking validation

## Integration Testing

Tests interactions between:

```text
API
 ↓
Service
 ↓
Database
```

Examples:

* Register
* Login
* Create room
* Check availability
* Create booking
* Cancel booking
* Payment webhook

## Concurrency Testing

Multiple booking requests are sent for the same room and dates.

Expected result:

```text
Only valid booking(s)
No double booking
No inconsistent database state
```

---

# ⚡ Load Testing

The application will be tested using k6.

Important metrics:

* Requests per second
* Average response time
* p95 latency
* p99 latency
* Error rate
* Successful booking count

Example test:

```text
100 concurrent users
        ↓
Same room
Same dates
        ↓
Booking API
```

The primary objective is to verify that the system maintains booking correctness under concurrent load.

---

# 🐳 Docker

Docker is used to create consistent development and deployment environments.

Development environment:

```text
┌──────────────┐
│   Frontend   │
└──────────────┘

┌──────────────┐
│   Backend    │
└──────────────┘

┌──────────────┐
│ PostgreSQL   │
└──────────────┘
```

Docker reduces environment-specific problems and makes deployment more reproducible.

---

# 🔄 CI/CD

GitHub Actions is used for continuous integration.

Expected pipeline:

```text
Developer pushes code
        ↓
GitHub
        ↓
Install dependencies
        ↓
Lint
        ↓
Run tests
        ↓
Build
        ↓
Deploy
```

The pipeline helps ensure that broken code is detected before deployment.

---

# ☁️ AWS Deployment

The application is deployed using AWS services.

The architecture is intentionally kept simple for the current business scale.

Possible deployment architecture:

```text
                 Internet
                    │
                    ▼
              ┌───────────┐
              │ Frontend  │
              └─────┬─────┘
                    │
                    ▼
              ┌───────────┐
              │ Backend   │
              └─────┬─────┘
                    │
       ┌────────────┼────────────┐
       ▼            ▼            ▼
 PostgreSQL       AWS S3      Razorpay
 Database         Images       Payments
```

---

# 📚 API Documentation

The REST API is documented using Swagger/OpenAPI.

API documentation will include:

* Endpoint
* HTTP method
* Authentication requirements
* Request body
* Query parameters
* Response body
* Error responses
* Example requests

Swagger documentation will be available at:

```text
/api/docs
```

---

# 📁 Project Structure

## Backend

```text
backend/
│
├── src/
│   │
│   ├── config/
│   │
│   ├── db/
│   │
│   ├── middleware/
│   │
│   ├── modules/
│   │   ├── auth/
│   │   ├── users/
│   │   ├── rooms/
│   │   ├── bookings/
│   │   ├── payments/
│   │   ├── reviews/
│   │   ├── coupons/
│   │   └── admin/
│   │
│   ├── utils/
│   │
│   ├── app.ts
│   └── server.ts
│
├── prisma/
│   └── schema.prisma
│
├── tests/
│
├── Dockerfile
├── package.json
└── tsconfig.json
```

## Frontend

```text
frontend/
│
├── app/
├── components/
├── lib/
├── hooks/
├── services/
├── types/
├── public/
│
├── Dockerfile
├── package.json
└── tsconfig.json
```

---

# 🚀 Local Development Setup

## Prerequisites

Install:

* Node.js
* npm
* PostgreSQL
* Git
* Docker (recommended)

---

## 1. Clone Repository

```bash
git clone <YOUR_REPOSITORY_URL>
cd lodge-booking-system
```

---

## 2. Install Backend Dependencies

```bash
cd backend
npm install
```

---

## 3. Configure Environment Variables

Create:

```text
.env
```

and configure the required variables.

---

## 4. Setup Database

Run Prisma migrations:

```bash
npx prisma migrate dev
```

Generate Prisma Client:

```bash
npx prisma generate
```

---

## 5. Start Backend

```bash
npm run dev
```

Backend will run on:

```text
http://localhost:5000
```

---

## 6. Start Frontend

```bash
cd frontend
npm install
npm run dev
```

Frontend will run on:

```text
http://localhost:3000
```

---

# 🔐 Environment Variables

Example:

```env
# Server
PORT=5000
NODE_ENV=development

# Database
DATABASE_URL="postgresql://USER:PASSWORD@localhost:5432/lodge_db"

# Authentication
JWT_ACCESS_SECRET=
JWT_REFRESH_SECRET=
ACCESS_TOKEN_EXPIRES_IN=
REFRESH_TOKEN_EXPIRES_IN=

# AWS
AWS_REGION=
AWS_ACCESS_KEY_ID=
AWS_SECRET_ACCESS_KEY=
AWS_BUCKET_NAME=

# Razorpay
RAZORPAY_KEY_ID=
RAZORPAY_KEY_SECRET=
RAZORPAY_WEBHOOK_SECRET=

# Frontend
FRONTEND_URL=
```

Actual secret values must never be committed to Git.

---

# 🌐 API Overview

## Authentication

```text
POST /api/auth/register
POST /api/auth/login
POST /api/auth/refresh
POST /api/auth/logout
GET  /api/auth/me
```

## Rooms

```text
GET    /api/rooms
GET    /api/rooms/:id
GET    /api/rooms/available
POST   /api/rooms
PATCH  /api/rooms/:id
DELETE /api/rooms/:id
```

## Room Images

```text
POST   /api/rooms/:id/images
DELETE /api/rooms/:id/images/:imageId
PATCH  /api/rooms/:id/images/:imageId
```

## Bookings

```text
POST /api/bookings
GET  /api/bookings/:id
GET  /api/bookings/my
POST /api/bookings/:id/cancel
```

## Payments

```text
POST /api/payments/create-order
POST /api/payments/webhook
GET  /api/payments/:id
```

## Reviews

```text
POST /api/reviews
GET  /api/rooms/:id/reviews
PATCH /api/reviews/:id
DELETE /api/reviews/:id
```

## Admin

```text
GET /api/admin/dashboard
GET /api/admin/bookings
GET /api/admin/users
GET /api/admin/revenue
GET /api/admin/occupancy
```

The exact API structure may evolve during implementation.

---

# 🧠 Important Engineering Decisions

This project intentionally avoids adding technologies simply to make the stack look impressive.

## Why PostgreSQL?

The system contains strongly related transactional data:

```text
Users
Bookings
Payments
Rooms
Reviews
```

Booking and payment operations require strong consistency and transactional guarantees.

Therefore PostgreSQL is a natural fit.

---

## Why not MongoDB?

MongoDB could be used, but the application's core business operations are highly relational.

For example:

```text
User
 ↓
Booking
 ↓
Room
 ↓
Payment
```

PostgreSQL provides strong relational modeling, transactions, constraints, and mature concurrency mechanisms.

---

## Why not Redis?

Redis is useful for:

* Caching
* Distributed rate limiting
* Sessions
* Queues
* High-throughput temporary state

However, this lodge currently has approximately 15 rooms.

Introducing Redis purely for caching would add operational complexity without a strong business requirement.

If traffic or requirements increase significantly, Redis could be introduced later.

---

## Why not microservices?

The current system is small enough that microservices would create unnecessary complexity.

A modular monolith provides:

* Clear boundaries
* Simple deployment
* Simple debugging
* Lower infrastructure cost

If individual modules eventually require independent scaling, they can be extracted into services later.

---

## Why AWS S3?

Images are binary objects and should not unnecessarily consume database storage.

S3 provides durable object storage designed for files and media.

The database stores image metadata and URLs.

---

## Why Razorpay?

The project is designed for an Indian business, making Razorpay a practical payment provider for the current implementation.

---

# ⚠️ Failure Scenarios

The system is designed to handle important failure scenarios.

## Scenario 1 — Two users book the same room

```text
User A ─┐
        ├──> Booking API
User B ─┘
```

Database-level concurrency protection ensures the system does not create conflicting confirmed bookings.

---

## Scenario 2 — Payment succeeds but server crashes

```text
Payment succeeds
       ↓
Server crashes
       ↓
Webhook arrives later
       ↓
Payment verified
       ↓
Booking confirmed
```

---

## Scenario 3 — Duplicate webhook

```text
Webhook
   ↓
Already processed?
   ↓
YES
   ↓
Ignore
```

No duplicate booking/payment state transition is created.

---

## Scenario 4 — Room becomes unavailable

If an administrator marks a room as:

```text
MAINTENANCE
```

the room should not appear as bookable.

---

## Scenario 5 — Invalid user input

Example:

```text
checkIn = 20 Oct
checkOut = 15 Oct
```

The API rejects the request.

---

# 📈 Scalability Considerations

The current architecture is intentionally optimized for the current business requirements.

If the business grows significantly, the architecture can evolve.

Possible future improvements:

```text
                    ┌─────────────┐
                    │ Load Balancer│
                    └──────┬──────┘
                           │
              ┌────────────┼────────────┐
              ▼            ▼            ▼
           API #1       API #2       API #3
              │            │            │
              └────────────┼────────────┘
                           │
                       PostgreSQL
                           │
                        Redis
                           │
                         Queue
                           │
                         Workers
```

Potential additions:

* Redis caching
* Distributed rate limiting
* Background job processing
* Queue-based notifications
* Horizontal backend scaling
* Read replicas
* CDN for images
* Observability
* Centralized logging
* Message queues

These technologies would be introduced based on actual requirements rather than added prematurely.

---

# 🧪 Testing Results

Testing results will be documented here after implementation.

Example:

```text
Total Tests: XX
Passed: XX
Failed: XX

API Tests:
XX passed

Concurrency Tests:
XX requests
Successful bookings: XX
Conflicting bookings prevented: XX

Load Test:
Concurrent Users: XX
Requests/sec: XX
Average Latency: XX ms
p95 Latency: XX ms
p99 Latency: XX ms
Error Rate: XX%
```

---

# 📊 Performance Goals

The initial system aims to provide:

* Correct booking behavior under concurrent requests
* Consistent database state
* Reliable payment processing
* Low API latency under normal workload
* Predictable error handling
* Safe authentication and authorization

Actual performance numbers will be measured rather than claimed.

---

# 🔮 Future Improvements

Possible future improvements include:

* Redis caching
* Background job processing
* Email queue
* WhatsApp notifications
* Advanced pricing rules
* Seasonal pricing
* Holiday pricing
* Coupon management
* Loyalty system
* Multi-property support
* Multi-language support
* Multi-currency support
* Advanced analytics
* CDN
* Distributed tracing
* Centralized logging
* Horizontal scaling

These features are intentionally outside the initial implementation unless they become necessary for the actual business requirements.

---

# 📋 Project Status

## Phase 1 — Foundation

* [ ] Project initialization
* [ ] TypeScript configuration
* [ ] PostgreSQL setup
* [ ] Prisma setup
* [ ] Database schema
* [ ] Authentication
* [ ] Authorization

## Phase 2 — Lodge & Rooms

* [ ] Lodge management
* [ ] Room CRUD
* [ ] Room images
* [ ] AWS S3
* [ ] Room details
* [ ] Amenities

## Phase 3 — Booking

* [ ] Availability checking
* [ ] Date validation
* [ ] Price calculation
* [ ] Booking creation
* [ ] Transaction handling
* [ ] Concurrency protection
* [ ] Booking cancellation

## Phase 4 — Payments

* [ ] Razorpay integration
* [ ] Payment order
* [ ] Payment verification
* [ ] Webhooks
* [ ] Idempotency
* [ ] Refunds

## Phase 5 — User Experience

* [ ] User dashboard
* [ ] Admin dashboard
* [ ] Booking history
* [ ] Reviews
* [ ] Notifications

## Phase 6 — Production

* [ ] Security hardening
* [ ] Unit tests
* [ ] Integration tests
* [ ] Concurrency tests
* [ ] Docker
* [ ] CI/CD
* [ ] AWS deployment
* [ ] Swagger documentation
* [ ] Load testing

---

# 🗓️ Development Plan

The project is being developed in a focused 7-day implementation cycle.

### Day 1

**Foundation + Authentication**

* Architecture
* Repository setup
* TypeScript
* Express
* PostgreSQL
* Prisma
* Database schema
* Authentication
* Authorization

### Day 2

**Lodge + Room Management**

* Lodge CRUD
* Room CRUD
* Room images
* AWS S3
* Room details
* Frontend room pages

### Day 3

**Booking Engine**

* Availability
* Date overlap detection
* Price calculation
* Booking creation
* Transactions
* Concurrency protection

### Day 4

**Payments + Reliability**

* Razorpay
* Payment orders
* Webhooks
* Signature verification
* Idempotency
* Cancellation
* Refunds

### Day 5

**Dashboards + User Experience**

* Admin dashboard
* User dashboard
* Booking management
* Maintenance status
* Reviews
* Notifications

### Day 6

**Production Engineering**

* Security
* Validation
* Error handling
* Unit tests
* Integration tests
* Concurrency tests
* Docker
* CI/CD

### Day 7

**Deployment + Performance + Documentation**

* AWS deployment
* Production configuration
* Swagger
* Load testing
* Concurrency testing
* README
* Architecture diagrams
* Final polish

---

# 🎓 Interview Preparation

This project is designed to provide strong backend interview discussion points.

Important topics covered include:

### Backend

* REST APIs
* HTTP
* Middleware
* Authentication
* Authorization
* Validation
* Error handling

### Database

* PostgreSQL
* Relational modeling
* Indexes
* Transactions
* ACID
* Isolation
* Concurrency
* Constraints

### Distributed Systems Concepts

* Idempotency
* Webhooks
* Eventual consistency
* Failure recovery
* Race conditions

### Security

* Password hashing
* JWT
* Refresh tokens
* RBAC
* CORS
* Rate limiting
* Input validation
* Secrets management

### Cloud

* AWS
* S3
* Deployment
* Environment configuration

### DevOps

* Docker
* CI/CD
* GitHub Actions

### Performance

* Load testing
* Concurrent requests
* Latency
* Throughput
* p95/p99

---

# 💬 Key Interview Question

A central question this project should be able to answer is:

> **"What actual engineering problem did you solve?"**

The answer is not:

> "I created a website where users can book rooms."

Instead:

> **"I built a production-oriented booking system where the primary engineering challenge was maintaining correct room availability and booking state under concurrent requests, while also keeping payment processing reliable and idempotent."**

The project demonstrates how business requirements translate into backend engineering decisions.

---

# 🧠 Engineering Philosophy

The project follows one important principle:

> **Use the simplest architecture that correctly solves the current problem.**

Technology is not added simply because it is popular.

For example:

```text
Need transactional booking?
        ↓
PostgreSQL transaction

Need object storage?
        ↓
S3

Need online payment?
        ↓
Razorpay

Need authentication?
        ↓
JWT + Refresh Token

Need high-scale caching?
        ↓
Redis — only when justified

Need background processing?
        ↓
Queue — only when justified

Need independent service scaling?
        ↓
Microservices — only when justified
```

This keeps the system maintainable while leaving room for future growth.

---

# 📸 Screenshots

Screenshots will be added after the frontend implementation.

### Home Page

Coming soon.

### Room Details

Coming soon.

### Booking Page

Coming soon.

### User Dashboard

Coming soon.

### Admin Dashboard

Coming soon.

---

# 🎥 Demo

Live demo:

```text
Coming soon
```

---

# 👨‍💻 Author

**Samarth Joshi**

Software Engineering Student
Backend Engineering & System Design Enthusiast

---

# ⭐ Project Highlights

This project demonstrates practical understanding of:

```text
✔ Full-stack development
✔ Node.js backend engineering
✔ REST API design
✔ PostgreSQL
✔ Prisma
✔ Authentication
✔ Authorization
✔ Transactions
✔ Concurrency
✔ Race-condition handling
✔ Payment integration
✔ Webhooks
✔ Idempotency
✔ AWS S3
✔ Docker
✔ CI/CD
✔ Automated testing
✔ Load testing
✔ Cloud deployment
✔ Production-oriented architecture
```

---

# 📜 License

This project is developed for educational, portfolio, and real-world business use.

License details will be added based on the final deployment and client requirements.
