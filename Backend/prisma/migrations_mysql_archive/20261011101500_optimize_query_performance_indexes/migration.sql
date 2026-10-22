-- CreateIndex
CREATE INDEX `Booking_userId_status_createdAt_idx` ON `Booking`(`userId`, `status`, `createdAt`);

-- CreateIndex
CREATE INDEX `Booking_status_checkInDate_checkOutDate_idx` ON `Booking`(`status`, `checkInDate`, `checkOutDate`);

-- CreateIndex
CREATE INDEX `Booking_stayStatus_createdAt_idx` ON `Booking`(`stayStatus`, `createdAt`);

-- CreateIndex
CREATE INDEX `Booking_createdAt_idx` ON `Booking`(`createdAt`);

-- CreateIndex
CREATE INDEX `Booking_cancelledAt_idx` ON `Booking`(`cancelledAt`);

-- CreateIndex
CREATE INDEX `Payment_status_capturedAt_idx` ON `Payment`(`status`, `capturedAt`);

-- CreateIndex
CREATE INDEX `Refund_status_completedAt_idx` ON `Refund`(`status`, `completedAt`);

-- CreateIndex
CREATE INDEX `NotificationOutbox_eventType_createdAt_idx` ON `NotificationOutbox`(`eventType`, `createdAt`);
