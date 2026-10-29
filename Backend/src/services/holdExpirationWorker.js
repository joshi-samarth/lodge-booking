import { bookingService } from "../modules/booking/booking.service.js";
import { config } from "../config/index.js";
import { logger } from "../utils/logger.js";

export class HoldExpirationWorker {
  constructor() {
    this.timerId = null;
    this.isRunning = false;
    this.isProcessing = false;
    this.intervalMs = 30000; // 30 seconds
  }

  /**
   * Starts periodic expiration worker
   */
  start(intervalMs = 30000) {
    const enabled = config.workers?.holdExpirationEnabled || config.workers?.enabled;
    if (!enabled) {
      logger.info({ event: "hold_expiration_worker.disabled" }, "Hold expiration worker is disabled by configuration.");
      return;
    }

    if (this.isRunning) return;

    this.intervalMs = intervalMs;
    this.isRunning = true;

    logger.info(
      { event: "hold_expiration_worker.started", intervalMs: this.intervalMs },
      `Hold expiration worker started (interval: ${this.intervalMs / 1000}s)`
    );

    // Run an initial sweep immediately
    this.processBatch().catch((err) => {
      logger.error({ event: "hold_expiration_worker.initial_sweep_error", error: err.message }, "Error during initial hold expiration sweep");
    });

    this.timerId = setInterval(() => {
      this.processBatch().catch((err) => {
        logger.error({ event: "hold_expiration_worker.sweep_error", error: err.message }, "Error during scheduled hold expiration sweep");
      });
    }, this.intervalMs);

    if (this.timerId && typeof this.timerId.unref === "function") {
      this.timerId.unref();
    }
  }

  /**
   * Stops periodic worker
   */
  stop() {
    if (this.timerId) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
    this.isRunning = false;
    logger.info({ event: "hold_expiration_worker.stopped" }, "Hold expiration worker stopped");
  }

  /**
   * Process a batch of expired pending holds idempotently
   */
  async processBatch(referenceTime = new Date()) {
    if (this.isProcessing) {
      logger.debug({ event: "hold_expiration_worker.already_running" }, "Sweep already in progress, skipping tick");
      return { skipped: true };
    }

    this.isProcessing = true;
    try {
      const result = await bookingService.expirePendingHolds(referenceTime);
      if (result.expiredCount > 0) {
        logger.info(
          {
            event: "hold_expiration_worker.processed",
            count: result.expiredCount,
            bookingIds: result.expiredBookingIds,
          },
          `Hold expiration worker successfully released ${result.expiredCount} expired booking hold(s)`
        );
      }
      return result;
    } finally {
      this.isProcessing = false;
    }
  }
}

export const holdExpirationWorker = new HoldExpirationWorker();
