import { reviewService } from "./review.service.js";

export class ReviewController {
  async createReview(req, res, next) {
    try {
      const review = await reviewService.createReview(req.user, req.body);
      return res.status(201).json({
        status: "success",
        message: "Thank you for your review!",
        data: review,
      });
    } catch (err) {
      next(err);
    }
  }

  async updateReview(req, res, next) {
    try {
      const review = await reviewService.updateReview(req.user, req.params.id, req.body);
      return res.status(200).json({
        status: "success",
        message: "Review updated successfully",
        data: review,
      });
    } catch (err) {
      next(err);
    }
  }

  async deleteReview(req, res, next) {
    try {
      const result = await reviewService.deleteReview(req.user, req.params.id);
      return res.status(200).json({
        status: "success",
        message: result.message,
      });
    } catch (err) {
      next(err);
    }
  }

  async getUserReviews(req, res, next) {
    try {
      const reviews = await reviewService.getUserReviews(req.user.id);
      return res.status(200).json({
        status: "success",
        data: reviews,
      });
    } catch (err) {
      next(err);
    }
  }

  async getLodgeReviews(req, res, next) {
    try {
      const result = await reviewService.getLodgeReviews(req.params.lodgeId, req.query);
      return res.status(200).json({
        status: "success",
        data: result,
      });
    } catch (err) {
      next(err);
    }
  }

  async getLodgeRatingSummary(req, res, next) {
    try {
      const summary = await reviewService.getLodgeRatingSummary(req.params.lodgeId);
      return res.status(200).json({
        status: "success",
        data: summary,
      });
    } catch (err) {
      next(err);
    }
  }

  async getAdminReviews(req, res, next) {
    try {
      const result = await reviewService.getAdminReviews(req.query);
      return res.status(200).json({
        status: "success",
        data: result,
      });
    } catch (err) {
      next(err);
    }
  }

  async moderateReview(req, res, next) {
    try {
      const updated = await reviewService.moderateReview(req.user.id, req.params.id, req.body);
      return res.status(200).json({
        status: "success",
        message: updated.isPublished ? "Review published" : "Review hidden",
        data: updated,
      });
    } catch (err) {
      next(err);
    }
  }
}

export const reviewController = new ReviewController();
