import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { FileText, AlertCircle, RefreshCw, CheckCircle2 } from 'lucide-react';
import Button from '../../components/ui/Button.jsx';
import ReportTabs from '../../components/reports/ReportTabs.jsx';
import ReportFilters from '../../components/reports/ReportFilters.jsx';
import RevenueReportTable from '../../components/reports/RevenueReportTable.jsx';
import BookingReportTable from '../../components/reports/BookingReportTable.jsx';
import RoomPerformanceTable from '../../components/reports/RoomPerformanceTable.jsx';
import CancellationReportTable from '../../components/reports/CancellationReportTable.jsx';
import RefundReportTable from '../../components/reports/RefundReportTable.jsx';
import { analyticsApi } from '../../api/analytics.api.js';
import {
  getReportingPeriodDates,
  extractCsvFilename,
  downloadBlobFile,
} from '../../utils/analyticsFormatters.js';

export default function AdminReportsPage() {
  const initialDates = getReportingPeriodDates('last-30-days');

  const [activeTab, setActiveTab] = useState('revenue');
  const [startDate, setStartDate] = useState(initialDates.startDate);
  const [endDate, setEndDate] = useState(initialDates.endDate);
  const [granularity, setGranularity] = useState('day');
  const [roomView, setRoomView] = useState('all');
  const [roomSortBy, setRoomSortBy] = useState('occupancy');
  const [roomSortOrder, setRoomSortOrder] = useState('desc');

  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState(null);
  const [exportSuccessMessage, setExportSuccessMessage] = useState(null);

  // TanStack Query for the currently selected report
  const {
    data: reportData,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: [
      'admin-report',
      activeTab,
      startDate,
      endDate,
      activeTab !== 'room-performance' ? granularity : `${roomView}-${roomSortBy}-${roomSortOrder}`,
    ],
    queryFn: async () => {
      if (activeTab === 'revenue') {
        const res = await analyticsApi.getRevenueTrends({ startDate, endDate, granularity });
        return res.data;
      }
      if (activeTab === 'bookings') {
        const res = await analyticsApi.getBookingTrends({ startDate, endDate, granularity });
        return res.data;
      }
      if (activeTab === 'room-performance') {
        const res = await analyticsApi.getRoomPerformance({
          startDate,
          endDate,
          view: roomView,
          sortBy: roomSortBy,
          sortOrder: roomSortOrder,
        });
        return res.data;
      }
      if (activeTab === 'cancellations') {
        const res = await analyticsApi.getCancellationReport({ startDate, endDate, granularity });
        return res.data;
      }
      if (activeTab === 'refunds') {
        const res = await analyticsApi.getRefundReport({ startDate, endDate, granularity });
        return res.data;
      }
      return null;
    },
  });

  const handleDateChange = (newStart, newEnd) => {
    setStartDate(newStart);
    setEndDate(newEnd);
    setExportError(null);
    setExportSuccessMessage(null);
  };

  const handleExportCsv = async () => {
    if (isExporting) return;

    try {
      setIsExporting(true);
      setExportError(null);
      setExportSuccessMessage(null);

      const params = {
        reportType: activeTab,
        startDate,
        endDate,
        ...(activeTab !== 'room-performance' ? { granularity } : {}),
      };

      const response = await analyticsApi.exportReport(params);

      // Extract filename from header or fallback
      const disposition = response.headers?.['content-disposition'] ||
        (typeof response.headers?.get === 'function' ? response.headers.get('content-disposition') : null);

      const fallbackName = `${activeTab}-report-${startDate}-to-${endDate}.csv`;
      const filename = extractCsvFilename(disposition, fallbackName);

      downloadBlobFile(response.data, filename);

      setExportSuccessMessage(`Successfully downloaded ${filename}`);
      setTimeout(() => setExportSuccessMessage(null), 5000);
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Failed to download CSV export. Please try again.';
      setExportError(msg);
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-[#1F3442] dark:bg-[#B77952] text-white dark:text-[#101A20] flex items-center justify-center shadow-xs">
              <FileText className="w-4 h-4" />
            </div>
            <h1 className="font-serif text-2xl font-bold text-[#1F3442] dark:text-[#F7F5F0]">
              Lodge Reporting & Exports
            </h1>
          </div>
          <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] mt-1">
            Generate authoritative financial, reservation, and room inventory reports with official RFC 4180 CSV exports.
          </p>
        </div>
      </div>

      {/* Export Notifications */}
      {exportSuccessMessage && (
        <div
          role="status"
          aria-live="polite"
          className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-lg text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2 shadow-xs"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
          <span>{exportSuccessMessage}</span>
        </div>
      )}

      {exportError && (
        <div
          role="alert"
          className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-lg text-xs text-rose-800 dark:text-rose-200 flex items-center justify-between shadow-xs"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 flex-shrink-0" />
            <span>{exportError}</span>
          </div>
          <button
            type="button"
            onClick={() => setExportError(null)}
            className="text-rose-700 dark:text-rose-300 hover:text-rose-900 dark:hover:text-rose-100 font-semibold px-2 py-0.5 text-xs"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Tabs & Filter Bar Container */}
      <div>
        <ReportTabs activeTab={activeTab} onTabChange={setActiveTab} />
        <ReportFilters
          activeTab={activeTab}
          startDate={startDate}
          endDate={endDate}
          onDateChange={handleDateChange}
          granularity={granularity}
          onGranularityChange={setGranularity}
          roomView={roomView}
          onRoomViewChange={setRoomView}
          roomSortBy={roomSortBy}
          onRoomSortByChange={setRoomSortBy}
          roomSortOrder={roomSortOrder}
          onRoomSortOrderChange={setRoomSortOrder}
          onExportCsv={handleExportCsv}
          isExporting={isExporting}
        />
      </div>

      {/* Data Error Banner with Retry */}
      {isError && (
        <div
          role="alert"
          className="p-4 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-xl text-xs text-rose-800 dark:text-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs"
        >
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 flex-shrink-0" />
            <div>
              <p className="font-semibold text-rose-900 dark:text-rose-100">Unable to load report data</p>
              <p className="text-rose-700 dark:text-rose-300 mt-0.5">
                {error?.response?.data?.message || error?.message || 'Server connection error occurred.'}
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={() => refetch()}
            className="text-xs py-1.5 px-3 border-rose-300 dark:border-rose-700 hover:bg-rose-100/60 dark:hover:bg-rose-900/40 text-rose-900 dark:text-rose-200 flex items-center gap-1.5 self-start sm:self-auto"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry Query</span>
          </Button>
        </div>
      )}

      {/* Active Report Table Container */}
      <section
        id={`report-panel-${activeTab}`}
        role="tabpanel"
        aria-labelledby={`report-tab-${activeTab}`}
        className="focus:outline-none"
      >
        {activeTab === 'revenue' && (
          <RevenueReportTable report={reportData} isLoading={isLoading} />
        )}
        {activeTab === 'bookings' && (
          <BookingReportTable report={reportData} isLoading={isLoading} />
        )}
        {activeTab === 'room-performance' && (
          <RoomPerformanceTable report={reportData} isLoading={isLoading} currentView={roomView} />
        )}
        {activeTab === 'cancellations' && (
          <CancellationReportTable report={reportData} isLoading={isLoading} />
        )}
        {activeTab === 'refunds' && (
          <RefundReportTable report={reportData} isLoading={isLoading} />
        )}
      </section>
    </div>
  );
}
