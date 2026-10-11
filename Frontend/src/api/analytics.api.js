import { apiClient } from './axios.js';

export const analyticsApi = {
  /**
   * Fetch core KPI overview metrics.
   * @param {{ startDate: string, endDate: string, lodgeId?: string, roomTypeId?: string }} params
   */
  async getOverview(params) {
    const response = await apiClient.get('/admin/analytics/overview', { params });
    return response.data;
  },

  /**
   * Fetch booking status conversions and state transitions.
   * @param {{ startDate: string, endDate: string, lodgeId?: string, roomTypeId?: string }} params
   */
  async getBookingStatus(params) {
    const response = await apiClient.get('/admin/analytics/booking-status', { params });
    return response.data;
  },

  /**
   * Fetch continuous revenue time series (captured, refunded, net).
   * @param {{ startDate: string, endDate: string, granularity?: 'day'|'week'|'month', lodgeId?: string, roomTypeId?: string }} params
   */
  async getRevenueTrends(params) {
    const response = await apiClient.get('/admin/analytics/revenue-trends', { params });
    return response.data;
  },

  /**
   * Fetch continuous booking trends (creation & state transitions).
   * @param {{ startDate: string, endDate: string, granularity?: 'day'|'week'|'month', lodgeId?: string, roomTypeId?: string }} params
   */
  async getBookingTrends(params) {
    const response = await apiClient.get('/admin/analytics/booking-trends', { params });
    return response.data;
  },

  /**
   * Fetch room performance (physical rooms and room types occupancy, inventory, ADR).
   * @param {{ startDate: string, endDate: string, view?: 'all'|'rooms'|'room-types', sortBy?: string, sortOrder?: 'asc'|'desc', lodgeId?: string, roomTypeId?: string }} params
   */
  async getRoomPerformance(params) {
    const response = await apiClient.get('/admin/analytics/room-performance', { params });
    return response.data;
  },

  /**
   * Fetch cancellation trends, cancellation rate, reasons, and refund breakdown.
   * @param {{ startDate: string, endDate: string, granularity?: 'day'|'week'|'month', lodgeId?: string, roomTypeId?: string }} params
   */
  async getCancellationReport(params) {
    const response = await apiClient.get('/admin/analytics/cancellation-report', { params });
    return response.data;
  },

  /**
   * Fetch refund trends, status breakdown, and completion events.
   * @param {{ startDate: string, endDate: string, granularity?: 'day'|'week'|'month', lodgeId?: string, roomTypeId?: string }} params
   */
  async getRefundReport(params) {
    const response = await apiClient.get('/admin/analytics/refund-report', { params });
    return response.data;
  },

  /**
   * Stream and download RFC 4180 CSV export report as a Blob.
   * @param {{ reportType: 'revenue'|'bookings'|'room-performance'|'cancellations'|'refunds', startDate: string, endDate: string, granularity?: 'day'|'week'|'month', lodgeId?: string, roomTypeId?: string }} params
   */
  async exportReport(params) {
    const response = await apiClient.get('/admin/analytics/export', {
      params,
      responseType: 'blob',
    });
    return response;
  },
};
