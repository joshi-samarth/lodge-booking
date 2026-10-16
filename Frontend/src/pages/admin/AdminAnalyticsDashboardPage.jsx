import { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { RefreshCw, BarChart3, ShieldCheck } from 'lucide-react';
import { analyticsApi } from '../../api/analytics.api.js';
import { getReportingPeriodDates } from '../../utils/analyticsFormatters.js';

import PeriodSelector from '../../components/analytics/PeriodSelector.jsx';
import KpiCardsGrid from '../../components/analytics/KpiCardsGrid.jsx';
import RevenueTrendsChart from '../../components/analytics/RevenueTrendsChart.jsx';
import BookingTrendsChart from '../../components/analytics/BookingTrendsChart.jsx';
import OccupancyVisualizer from '../../components/analytics/OccupancyVisualizer.jsx';
import RoomTypePerformanceSummary from '../../components/analytics/RoomTypePerformanceSummary.jsx';
import Button from '../../components/ui/Button.jsx';
import Alert from '../../components/ui/Alert.jsx';

export default function AdminAnalyticsDashboardPage() {
  const [activePreset, setActivePreset] = useState('last-30-days');
  const [granularity, setGranularity] = useState('day');

  // Compute reporting boundaries based on active preset
  const { startDate, endDate } = useMemo(() => {
    return getReportingPeriodDates(activePreset);
  }, [activePreset]);

  // Query 1: Core KPI Overview
  const {
    data: overviewData,
    isLoading: overviewLoading,
    error: overviewError,
    refetch: refetchOverview,
    isFetching: overviewFetching,
  } = useQuery({
    queryKey: ['admin-analytics-overview', { startDate, endDate }],
    queryFn: () => analyticsApi.getOverview({ startDate, endDate }),
  });

  // Query 2: Revenue Trends (Captured, Refunded, Net)
  const {
    data: revenueTrendsData,
    isLoading: revenueLoading,
    error: revenueError,
    refetch: refetchRevenue,
    isFetching: revenueFetching,
  } = useQuery({
    queryKey: ['admin-revenue-trends', { startDate, endDate, granularity }],
    queryFn: () => analyticsApi.getRevenueTrends({ startDate, endDate, granularity }),
  });

  // Query 3: Booking Trends (Created vs Transitions)
  const {
    data: bookingTrendsData,
    isLoading: bookingLoading,
    error: bookingError,
    refetch: refetchBookings,
    isFetching: bookingFetching,
  } = useQuery({
    queryKey: ['admin-booking-trends', { startDate, endDate, granularity }],
    queryFn: () => analyticsApi.getBookingTrends({ startDate, endDate, granularity }),
  });

  // Query 4: Room Performance (Occupancy & Inventory by Room Type)
  const {
    data: roomPerformanceData,
    isLoading: roomPerfLoading,
    error: roomPerfError,
    refetch: refetchRoomPerf,
    isFetching: roomPerfFetching,
  } = useQuery({
    queryKey: ['admin-room-performance', { startDate, endDate }],
    queryFn: () => analyticsApi.getRoomPerformance({ startDate, endDate, view: 'all' }),
  });

  const isRefreshingAny =
    overviewFetching || revenueFetching || bookingFetching || roomPerfFetching;

  const handleRefreshAll = () => {
    refetchOverview();
    refetchRevenue();
    refetchBookings();
    refetchRoomPerf();
  };

  const hasAnyError =
    Boolean(overviewError || revenueError || bookingError || roomPerfError);

  const errorMessage =
    overviewError?.response?.data?.message ||
    revenueError?.response?.data?.message ||
    bookingError?.response?.data?.message ||
    roomPerfError?.response?.data?.message ||
    'One or more analytics queries failed to load.';

  return (
    <div className="space-y-8 max-w-7xl mx-auto pb-12">
      {/* Editorial Dashboard Header */}
      <div className="bg-[#1F3442] dark:bg-[#1B2A32] rounded-xl p-6 sm:p-8 text-ivory shadow-xs border border-[#40515A] relative overflow-hidden">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 relative z-10">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-copper/20 text-copper-light border border-copper/30 text-[10px] font-bold uppercase tracking-widest">
              <BarChart3 className="w-3.5 h-3.5" />
              Executive Business Intelligence
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
              Lodge Analytics & Performance
            </h1>
            <p className="text-sand/80 text-xs sm:text-sm leading-relaxed">
              Authoritative revenue trends, reservation conversions, and physical room occupancy in Asia/Kolkata timezone.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <Button
              type="button"
              variant="secondary"
              onClick={handleRefreshAll}
              disabled={isRefreshingAny}
              className="bg-[#243640] hover:bg-[#2B3D47] text-white border-[#40515A] text-xs py-2 px-4 shadow-xs"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 mr-2 ${isRefreshingAny ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              {isRefreshingAny ? 'Refreshing...' : 'Refresh Metrics'}
            </Button>
          </div>
        </div>
      </div>

      {/* Partial or Global Error Notification */}
      {hasAnyError && (
        <Alert variant="danger" title="Analytics Synchronization Warning">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <span>{errorMessage}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleRefreshAll}
              className="border-rose-300 dark:border-rose-700 text-rose-800 dark:text-rose-200 bg-white dark:bg-rose-950/60 hover:bg-rose-50 dark:hover:bg-rose-900/40"
            >
              Retry Failed Requests
            </Button>
          </div>
        </Alert>
      )}

      {/* Reporting Period Selector */}
      <PeriodSelector
        activePreset={activePreset}
        onSelectPreset={setActivePreset}
        granularity={granularity}
        onSelectGranularity={setGranularity}
        startDate={startDate}
        endDate={endDate}
        timeZone="Asia/Kolkata (UTC+05:30)"
      />

      {/* Section 1: KPI Summary Cards Grid */}
      <section aria-labelledby="kpi-heading" className="space-y-3">
        <h2 id="kpi-heading" className="sr-only">Key Performance Indicators</h2>
        <KpiCardsGrid
          overview={overviewData?.data}
          isLoading={overviewLoading}
        />
      </section>

      {/* Section 2: Trends Charts Grid */}
      <section aria-labelledby="trends-heading" className="space-y-4">
        <h2 id="trends-heading" className="sr-only">Financial and Booking Trends</h2>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <RevenueTrendsChart
            trends={revenueTrendsData?.data}
            isLoading={revenueLoading}
          />
          <BookingTrendsChart
            trends={bookingTrendsData?.data}
            isLoading={bookingLoading}
          />
        </div>
      </section>

      {/* Section 3: Room Inventory & Performance Summary */}
      <section aria-labelledby="inventory-heading" className="space-y-4">
        <h2 id="inventory-heading" className="sr-only">Inventory and Room Performance</h2>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <OccupancyVisualizer
            overview={overviewData?.data}
            isLoading={overviewLoading}
          />
          <RoomTypePerformanceSummary
            performance={roomPerformanceData?.data}
            isLoading={roomPerfLoading}
          />
        </div>
      </section>

      {/* Governance & Accounting Standards Disclosures */}
      <div className="rounded-xl border border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] p-5 text-xs text-[#38444B] dark:text-[#CDD5D8] space-y-2 mb-6">
        <div className="flex items-center gap-2 font-semibold text-[#1F3442] dark:text-[#F7F5F0]">
          <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          <span>Accounting & Analytics Standards Note</span>
        </div>
        <p className="leading-relaxed">
          Financial metrics are computed on a strict cash basis using provider-confirmed execution timestamps in integer paise precision. Net cash collected reflects actual gross captured receipts less completed refunds during the window, and does not substitute recognized accrual accounting profit. Occupancy denominators reflect active physical room capacity minus scheduled maintenance blocks.
        </p>
      </div>
    </div>
  );
}
