ALTER TABLE "Refund"
  ADD COLUMN "requiresApproval" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "approvedAt" TIMESTAMP(3),
  ADD COLUMN "payoutReference" TEXT;

-- Hold legacy staff cancellations until an administrator explicitly submits them.
UPDATE "Refund" r SET "requiresApproval" = true
FROM "Payment" p JOIN "Booking" b ON b.id = p."bookingId"
WHERE r."paymentId" = p.id AND r.status = 'PENDING' AND r."providerRefundId" IS NULL
  AND b."cancellationPolicySnapshot"->>'cancellationActor' IN ('ADMIN', 'RECEPTIONIST');
