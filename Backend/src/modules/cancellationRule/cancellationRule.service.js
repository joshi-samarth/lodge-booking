import { prisma } from "../../config/prisma.js";
import { AppError } from "../../utils/appError.js";
import { logger } from "../../utils/logger.js";

export class CancellationRuleService {
  /**
   * Get cancellation rules configured for a lodge (Public)
   * @param {string} lodgeId
   */
  async getCancellationRulesByLodge(lodgeId) {
    const lodge = await prisma.lodge.findUnique({
      where: { id: lodgeId },
    });

    if (!lodge) {
      throw new AppError("Lodge not found", 404);
    }

    return await prisma.cancellationRule.findMany({
      where: { lodgeId },
      orderBy: { minHoursBeforeCheckIn: "desc" },
    });
  }

  /**
   * Create a new cancellation rule for a lodge (ADMIN only)
   * @param {string} lodgeId
   * @param {Object} input - { minHoursBeforeCheckIn, refundPercentage }
   */
  async createCancellationRule(lodgeId, input) {
    const lodge = await prisma.lodge.findUnique({
      where: { id: lodgeId },
    });

    if (!lodge) {
      throw new AppError("Lodge not found", 404);
    }

    const minHours = Number(input.minHoursBeforeCheckIn);
    const existingRule = await prisma.cancellationRule.findUnique({
      where: {
        lodgeId_minHoursBeforeCheckIn: {
          lodgeId,
          minHoursBeforeCheckIn: minHours,
        },
      },
    });

    if (existingRule) {
      throw new AppError(
        `A cancellation rule with threshold of ${minHours} hours already exists for this lodge`,
        400
      );
    }

    const rule = await prisma.cancellationRule.create({
      data: {
        lodgeId,
        minHoursBeforeCheckIn: minHours,
        refundPercentage: String(input.refundPercentage),
      },
    });

    logger.info(
      { event: "cancellation.rule.created", ruleId: rule.id, lodgeId, minHours, refundPercentage: rule.refundPercentage },
      "Cancellation rule created successfully."
    );

    return rule;
  }

  /**
   * Update an existing cancellation rule (ADMIN only)
   * @param {string} id
   * @param {Object} input - { minHoursBeforeCheckIn, refundPercentage }
   */
  async updateCancellationRule(id, input) {
    const existing = await prisma.cancellationRule.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new AppError("Cancellation rule not found", 404);
    }

    const updateData = {};

    if (input.minHoursBeforeCheckIn !== undefined) {
      const minHours = Number(input.minHoursBeforeCheckIn);
      if (minHours !== existing.minHoursBeforeCheckIn) {
        const duplicate = await prisma.cancellationRule.findFirst({
          where: {
            lodgeId: existing.lodgeId,
            minHoursBeforeCheckIn: minHours,
            NOT: { id },
          },
        });

        if (duplicate) {
          throw new AppError(
            `A cancellation rule with threshold of ${minHours} hours already exists for this lodge`,
            400
          );
        }

        updateData.minHoursBeforeCheckIn = minHours;
      }
    }

    if (input.refundPercentage !== undefined) {
      updateData.refundPercentage = String(input.refundPercentage);
    }

    const updated = await prisma.cancellationRule.update({
      where: { id },
      data: updateData,
    });

    logger.info(
      { event: "cancellation.rule.updated", ruleId: id, lodgeId: existing.lodgeId },
      "Cancellation rule updated successfully."
    );

    return updated;
  }

  /**
   * Delete a cancellation rule (ADMIN only)
   * @param {string} id
   */
  async deleteCancellationRule(id) {
    const existing = await prisma.cancellationRule.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new AppError("Cancellation rule not found", 404);
    }

    await prisma.cancellationRule.delete({
      where: { id },
    });

    logger.info(
      { event: "cancellation.rule.deleted", ruleId: id, lodgeId: existing.lodgeId },
      "Cancellation rule deleted successfully."
    );

    return {
      message: "Cancellation rule deleted successfully",
    };
  }

  /**
   * Evaluate which cancellation rule applies for a given lodge, check-in date, and cancellation timestamp
   * @param {string} lodgeId
   * @param {string|Date} checkInDate
   * @param {string|Date} [cancellationTime]
   */
  async evaluateCancellationRule(lodgeId, checkInDate, cancellationTime = new Date()) {
    const lodge = await prisma.lodge.findUnique({
      where: { id: lodgeId },
    });

    if (!lodge) {
      throw new AppError("Lodge not found", 404);
    }

    const checkInDateObj = new Date(checkInDate);
    const cancelTimeObj = new Date(cancellationTime);

    if (isNaN(checkInDateObj.getTime()) || isNaN(cancelTimeObj.getTime())) {
      throw new AppError("Invalid date/time provided for evaluation", 400);
    }

    // The lodge's check-in time ("14:00") is a wall-clock time in the lodge's timezone (IST), exactly as the real
    // cancellation flow treats it (booking.service.js). Reading it as UTC made this preview off by 5.5 hours,
    // enough to show a different refund tier than the guest would actually receive.
    const checkInDateStr =
      typeof checkInDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(checkInDate.trim())
        ? checkInDate.trim()
        : checkInDateObj.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
    const [hStr, mStr] = (lodge.checkInTime || "14:00").trim().split(":");
    const hours = String(parseInt(hStr, 10) || 14).padStart(2, "0");
    const minutes = String(parseInt(mStr, 10) || 0).padStart(2, "0");
    const targetCheckIn = new Date(`${checkInDateStr}T${hours}:${minutes}:00+05:30`);

    // Calculate hours remaining until check-in time
    const remainingMs = targetCheckIn.getTime() - cancelTimeObj.getTime();
    const remainingHours = remainingMs / (1000 * 60 * 60);

    // If cancellation is after check-in time, conservative policy: 0% refund
    if (remainingHours < 0) {
      return {
        lodgeId,
        checkInTime: targetCheckIn.toISOString(),
        cancellationTime: cancelTimeObj.toISOString(),
        remainingHours: Math.round(remainingHours * 100) / 100,
        applicableRule: null,
        refundPercentage: "0.00",
        status: "AFTER_CHECK_IN",
      };
    }

    // Fetch all rules for lodge ordered by threshold descending
    const rules = await prisma.cancellationRule.findMany({
      where: { lodgeId },
      orderBy: { minHoursBeforeCheckIn: "desc" },
    });

    // Select threshold: maximum minHoursBeforeCheckIn <= remainingHours
    const matchedRule = rules.find((rule) => rule.minHoursBeforeCheckIn <= remainingHours);

    if (matchedRule) {
      return {
        lodgeId,
        checkInTime: targetCheckIn.toISOString(),
        cancellationTime: cancelTimeObj.toISOString(),
        remainingHours: Math.round(remainingHours * 100) / 100,
        applicableRule: matchedRule,
        refundPercentage: String(matchedRule.refundPercentage),
        status: "APPLICABLE_RULE_FOUND",
      };
    }

    // Conservative default if remainingHours is lower than lowest configured rule
    return {
      lodgeId,
      checkInTime: targetCheckIn.toISOString(),
      cancellationTime: cancelTimeObj.toISOString(),
      remainingHours: Math.round(remainingHours * 100) / 100,
      applicableRule: null,
      refundPercentage: "0.00",
      status: "NO_MATCHING_THRESHOLD",
    };
  }
}

export const cancellationRuleService = new CancellationRuleService();
