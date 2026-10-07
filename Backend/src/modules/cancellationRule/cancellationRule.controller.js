import { asyncHandler } from "../../utils/asyncHandler.js";
import { cancellationRuleService } from "./cancellationRule.service.js";

export class CancellationRuleController {
  /**
   * GET /lodges/:lodgeId/cancellation-rules — List cancellation rules for a lodge (Public)
   */
  getCancellationRulesByLodge = asyncHandler(async (req, res) => {
    const rules = await cancellationRuleService.getCancellationRulesByLodge(req.params.lodgeId);
    res.status(200).json({
      success: true,
      data: rules,
    });
  });

  /**
   * POST /lodges/:lodgeId/cancellation-rules — Create a cancellation rule (ADMIN)
   */
  createCancellationRule = asyncHandler(async (req, res) => {
    const rule = await cancellationRuleService.createCancellationRule(req.params.lodgeId, req.body);
    res.status(201).json({
      success: true,
      message: "Cancellation rule created successfully",
      data: rule,
    });
  });

  /**
   * PATCH /cancellation-rules/:id — Update a cancellation rule (ADMIN)
   */
  updateCancellationRule = asyncHandler(async (req, res) => {
    const rule = await cancellationRuleService.updateCancellationRule(req.params.id, req.body);
    res.status(200).json({
      success: true,
      message: "Cancellation rule updated successfully",
      data: rule,
    });
  });

  /**
   * DELETE /cancellation-rules/:id — Delete a cancellation rule (ADMIN)
   */
  deleteCancellationRule = asyncHandler(async (req, res) => {
    const result = await cancellationRuleService.deleteCancellationRule(req.params.id);
    res.status(200).json({
      success: true,
      message: result.message,
    });
  });

  /**
   * POST /lodges/:lodgeId/cancellation-rules/preview — Evaluate policy threshold for testing (ADMIN)
   */
  previewCancellationRule = asyncHandler(async (req, res) => {
    const evaluation = await cancellationRuleService.evaluateCancellationRule(
      req.params.lodgeId,
      req.body.checkInDate,
      req.body.cancellationTime
    );
    res.status(200).json({
      success: true,
      data: evaluation,
    });
  });
}

export const cancellationRuleController = new CancellationRuleController();
