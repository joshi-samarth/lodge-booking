import app from "./app.js";
import { prisma } from "./config/prisma.js";
import { config, validateConfig } from "./config/index.js";
import { emailService } from "./services/email.service.js";
import { holdExpirationWorker } from "./services/holdExpirationWorker.js";
import { notificationWorker } from "./services/notificationWorker.js";
import { notificationOutboxService } from "./services/notificationOutbox.service.js";
import { logger } from "./utils/logger.js";

const PORT = config.port;

async function startServer() {
  try {
    validateConfig();

    await prisma.$connect();
    logger.info("Successfully connected to PostgreSQL database via Prisma.");

    // Perform SMTP diagnostic check on startup
    await emailService.verifyConnection();

    // Start background hold expiration cleanup worker
    holdExpirationWorker.start();

    // Start background notification outbox worker
    notificationWorker.start();

    // In worker-less mode, recover any due/interrupted notifications once on startup
    if (!notificationWorker.isRunning) {
      setTimeout(() => {
        notificationOutboxService.recoverStaleDirectDispatches().catch(() => {});
      }, 2000).unref?.();
    }

    app.listen(PORT, "0.0.0.0", () => {
      logger.info({ port: PORT, env: config.nodeEnv }, `Server is running on http://0.0.0.0:${PORT}`);
    });
  } catch (error) {
    logger.error({ err: error }, "Failed to start server");
    process.exit(1);
  }
}

async function gracefulShutdown(signal) {
  logger.info({ signal }, "Received shutdown signal, disconnecting database...");
  try {
    notificationWorker.stop();
    holdExpirationWorker.stop();
    await prisma.$disconnect();
    logger.info("Database connection closed cleanly.");
    process.exit(0);
  } catch (err) {
    logger.error({ err }, "Error during database disconnection");
    process.exit(1);
  }
}

process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
process.on("SIGINT", () => gracefulShutdown("SIGINT"));

startServer();