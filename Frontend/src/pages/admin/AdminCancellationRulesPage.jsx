import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { lodgeApi } from '../../api/lodge.api.js';
import { cancellationRuleApi } from '../../api/cancellationRule.api.js';
import { cancellationRuleFormSchema } from '../../schemas/cancellationRule.schema.js';
import { formatHoursDuration } from '../../utils/formatDuration.js';
import Button from '../../components/ui/Button.jsx';
import Input from '../../components/ui/Input.jsx';
import Modal from '../../components/ui/Modal.jsx';
import ConfirmModal from '../../components/ui/ConfirmModal.jsx';
import Card from '../../components/ui/Card.jsx';
import { FileText, Pencil, Trash2, Calculator } from 'lucide-react';

export default function AdminCancellationRulesPage() {
  const queryClient = useQueryClient();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingRule, setEditingRule] = useState(null);
  const [deletingRule, setDeletingRule] = useState(null);
  const [feedback, setFeedback] = useState({ type: null, message: '' });

  // Policy Tester State
  const [testCheckInDate, setTestCheckInDate] = useState('');
  const [testCancellationDate, setTestCancellationDate] = useState('');
  const [testResult, setTestResult] = useState(null);
  const [testError, setTestError] = useState('');

  // 1. Fetch Primary Lodge
  const { data: lodgeData, isLoading: isLodgeLoading } = useQuery({
    // Own key: ['admin-lodges'] is shared with pages that cache a different shape (full response vs first lodge),
    // which left this page without a lodge id (and so without rules) until a refresh
    queryKey: ['admin-primary-lodge'],
    queryFn: async () => {
      const res = await lodgeApi.getAllLodges();
      return res?.data?.[0] || null;
    },
  });

  const lodge = lodgeData;
  const lodgeId = lodge?.id;

  // 2. Fetch Cancellation Rules
  const {
    data: rulesData,
    isLoading: isRulesLoading,
    isError,
    error,
  } = useQuery({
    queryKey: ['cancellation-rules', lodgeId],
    queryFn: () => cancellationRuleApi.getCancellationRules(lodgeId),
    enabled: Boolean(lodgeId),
  });

  // Sort rules from highest threshold to lowest
  const sortedRules = useMemo(() => {
    const rawRules = rulesData?.data || [];
    return [...rawRules].sort((a, b) => b.minHoursBeforeCheckIn - a.minHoursBeforeCheckIn);
  }, [rulesData]);

  // Form Setup
  const {
    register,
    watch,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(cancellationRuleFormSchema),
    defaultValues: {
      minHoursBeforeCheckIn: 24,
      refundPercentage: 100,
    },
  });

  // Create / Update Mutation
  const saveRuleMutation = useMutation({
    mutationFn: ({ id, data }) => {
      if (id) {
        return cancellationRuleApi.updateCancellationRule(id, data);
      }
      return cancellationRuleApi.createCancellationRule(lodgeId, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cancellation-rules', lodgeId] });
      setFeedback({
        type: 'success',
        message: editingRule ? 'Cancellation rule updated successfully.' : 'Cancellation rule created successfully.',
      });
      closeModal();
    },
    onError: (err) => {
      const msg = err?.response?.data?.message || 'Failed to save cancellation rule.';
      setFeedback({ type: 'error', message: msg });
    },
  });

  // Delete Mutation
  const deleteMutation = useMutation({
    mutationFn: (id) => cancellationRuleApi.deleteCancellationRule(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cancellation-rules', lodgeId] });
      setFeedback({ type: 'success', message: 'Cancellation rule deleted successfully.' });
      setDeletingRule(null);
    },
    onError: (err) => {
      const msg = err?.response?.data?.message || 'Failed to delete cancellation rule.';
      setFeedback({ type: 'error', message: msg });
      setDeletingRule(null);
    },
  });

  // Preview / Tester Mutation
  const previewMutation = useMutation({
    mutationFn: ({ checkInDate, cancellationTime }) =>
      cancellationRuleApi.previewCancellationRule(lodgeId, { checkInDate, cancellationTime }),
    onSuccess: (res) => {
      setTestResult(res?.data);
      setTestError('');
    },
    onError: (err) => {
      setTestError(err?.response?.data?.message || 'Failed to evaluate cancellation rule preview.');
      setTestResult(null);
    },
  });

  const openCreateModal = () => {
    setEditingRule(null);
    reset({
      minHoursBeforeCheckIn: 24,
      refundPercentage: 100,
    });
    setIsModalOpen(true);
  };

  // The automatic "below the lowest tier" row is not stored; editing it creates a real 0-hour tier
  const openFallbackModal = () => {
    setEditingRule(null);
    reset({
      minHoursBeforeCheckIn: 0,
      refundPercentage: 0,
    });
    setIsModalOpen(true);
  };

  const openEditModal = (rule) => {
    setEditingRule(rule);
    reset({
      minHoursBeforeCheckIn: rule.minHoursBeforeCheckIn ?? 0,
      refundPercentage: rule.refundPercentage ?? 0,
    });
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingRule(null);
  };

  const onSubmit = (formData) => {
    setFeedback({ type: null, message: '' });
    saveRuleMutation.mutate({
      id: editingRule?.id,
      data: formData,
    });
  };

  const handleTestPolicy = (e) => {
    e.preventDefault();
    if (!testCheckInDate || !testCancellationDate) return;

    previewMutation.mutate({
      checkInDate: new Date(testCheckInDate).toISOString(),
      cancellationTime: new Date(testCancellationDate).toISOString(),
    });
  };

  if (isLodgeLoading) {
    return (
      <Card className="p-12 text-center border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32]">
        <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-[#B77952] border-t-transparent mb-3" />
        <p className="text-xs font-semibold text-[#38444B] dark:text-[#CDD5D8]">Loading lodge policy settings...</p>
      </Card>
    );
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl font-bold text-[#1F3442] dark:text-[#F7F5F0] tracking-tight">Cancellation policy</h1>
          <p className="text-[#38444B] dark:text-[#CDD5D8] text-xs mt-1">
            Set how much of the booking is refunded depending on how early a guest cancels. Changes apply to future cancellations; refund calculations are unchanged.
          </p>
        </div>
        <Button type="button" variant="primary" onClick={openCreateModal} className="sm:self-start">
          <svg className="w-4 h-4 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          Add Policy Tier
        </Button>
      </div>

      {/* Feedback Messages */}
      {feedback.message && (
        <div
          className={`p-4 rounded-xl text-xs font-medium flex items-center justify-between ${
            feedback.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800/60'
              : 'bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200 border border-rose-200 dark:border-rose-900/60'
          }`}
        >
          <span>{feedback.message}</span>
          <button
            type="button"
            onClick={() => setFeedback({ type: null, message: '' })}
            className="text-xs opacity-70 hover:opacity-100"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Rules Table / Cards */}
      {isRulesLoading ? (
        <Card className="p-12 text-center border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32]">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-[#B77952] border-t-transparent mb-3" />
          <p className="text-xs font-semibold text-[#38444B] dark:text-[#CDD5D8]">Loading cancellation rules...</p>
        </Card>
      ) : isError ? (
        <Card className="p-6 border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40">
          <h3 className="font-bold text-base mb-1">Error Loading Rules</h3>
          <p className="text-xs">{error?.response?.data?.message || 'Could not fetch cancellation rules.'}</p>
        </Card>
      ) : sortedRules.length === 0 ? (
        <Card className="p-12 text-center border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[#B77952]/10 text-[#B77952] dark:text-[#D79B72] flex items-center justify-center mx-auto">
            <FileText className="w-6 h-6 text-[#B77952] dark:text-[#D79B72]" />
          </div>
          <div>
            <h3 className="font-serif text-base font-bold text-[#1F3442] dark:text-[#F7F5F0]">No Cancellation Rules Configured</h3>
            <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] max-w-sm mx-auto mt-1">
              Add refund percentage rules based on minimum notice hours prior to check-in (e.g. 168 hrs = 100% refund, 24 hrs = 50% refund).
            </p>
          </div>
          <Button type="button" variant="primary" onClick={openCreateModal}>
            Configure First Policy Rule
          </Button>
        </Card>
      ) : (
        <section className="overflow-hidden rounded-xl border border-[#DCD7CF] bg-white dark:border-[#40515A] dark:bg-[#1B2A32]" aria-labelledby="tiers-heading">
          <div className="border-b border-[#DCD7CF] bg-[#FAF8F4] px-5 py-4 dark:border-[#40515A] dark:bg-[#101A20]">
            <h2 id="tiers-heading" className="text-base font-bold text-[#1F3442] dark:text-[#F7F5F0]">
              Refund tiers ({sortedRules.length})
            </h2>
            <p className="mt-0.5 text-sm text-[#38444B] dark:text-[#CDD5D8]">
              A guest gets the refund of the first tier they meet, counted back from check-in time.
            </p>
          </div>
          <ul className="divide-y divide-[#DCD7CF] dark:divide-[#40515A]">
            {sortedRules.map((rule) => {
              const hours = Number(rule.minHoursBeforeCheckIn);
              const days = hours >= 24 && hours % 24 === 0 ? hours / 24 : null;
              const pct = Number(rule.refundPercentage);
              return (
                <li key={rule.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#1F3442] dark:text-[#F7F5F0]">
                      {hours === 0
                        ? 'Cancelled at any time'
                        : `Cancelled ${hours} ${hours === 1 ? 'hour' : 'hours'} or more before check-in`}
                    </p>
                    {days !== null && (
                      <p className="text-xs text-[#38444B] dark:text-[#CDD5D8]">
                        That is {days} {days === 1 ? 'day' : 'days'} ahead
                      </p>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-3 sm:justify-end">
                    <span
                      className={`inline-flex items-center rounded-md border px-3 py-1 text-sm font-bold ${
                        pct === 0
                          ? 'border-[#DC2626]/30 bg-[#DC2626]/10 text-[#b91c1c] dark:text-[#f87171]'
                          : 'border-[#1EAA64]/30 bg-[#1EAA64]/10 text-[#166534] dark:text-[#4ade80]'
                      }`}
                    >
                      {pct === 0 ? 'No refund' : `${pct}% refund`}
                    </span>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditModal(rule)}
                        className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-[#DCD7CF] px-3 text-sm font-semibold text-[#1F3442] hover:bg-[#F0EBE4] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B77952] dark:border-[#40515A] dark:text-[#F7F5F0] dark:hover:bg-[#243640]"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingRule(rule)}
                        className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-[#DCD7CF] px-3 text-sm font-semibold text-rose-700 hover:bg-rose-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 dark:border-[#40515A] dark:text-rose-300 dark:hover:bg-rose-950/30"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Delete
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
            {Number(sortedRules[sortedRules.length - 1].minHoursBeforeCheckIn) > 0 && (
              <li className="flex items-center justify-between gap-3 bg-[#FAF8F4] px-5 py-4 dark:bg-[#101A20]">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#1F3442] dark:text-[#F7F5F0]">
                    Cancelled less than {Number(sortedRules[sortedRules.length - 1].minHoursBeforeCheckIn)} hours before check-in
                  </p>
                  <p className="text-xs text-[#38444B] dark:text-[#CDD5D8]">
                    Default when no tier above matches. Edit it to save it as your own tier.
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <span className="inline-flex items-center rounded-md border border-[#DC2626]/30 bg-[#DC2626]/10 px-3 py-1 text-sm font-bold text-[#b91c1c] dark:text-[#f87171]">
                    No refund
                  </span>
                  <button
                    type="button"
                    onClick={openFallbackModal}
                    className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-[#DCD7CF] px-3 text-sm font-semibold text-[#1F3442] hover:bg-[#F0EBE4] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B77952] dark:border-[#40515A] dark:text-[#F7F5F0] dark:hover:bg-[#243640]"
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" /> Edit
                  </button>
                </div>
              </li>
            )}
          </ul>
        </section>
      )}

      {/* Interactive Policy Preview Tester Tool */}
      <Card className="p-6 space-y-4">
        <div>
          <h2 className="text-base font-bold text-[#1F3442] dark:text-[#F7F5F0] flex items-center gap-2">
            <Calculator className="w-4 h-4 text-[#B77952]" aria-hidden="true" /> Refund calculator
          </h2>
          <p className="text-sm text-[#38444B] dark:text-[#CDD5D8] mt-0.5">
            Try a check-in date and a cancellation time to see what refund your tiers would give. This only previews; nothing is changed.
          </p>
        </div>

        <form onSubmit={handleTestPolicy} className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
          <Input
            label="Scheduled Check-in Date & Time *"
            type="datetime-local"
            value={testCheckInDate}
            onChange={(e) => setTestCheckInDate(e.target.value)}
            
          />
          <Input
            label="Cancellation Request Date & Time *"
            type="datetime-local"
            value={testCancellationDate}
            onChange={(e) => setTestCancellationDate(e.target.value)}
            
          />
          <Button
            type="submit"
            variant="primary"
            isLoading={previewMutation.isPending}
            className="w-full"
          >
            Calculate Refund Policy
          </Button>
        </form>

        {testError && <p className="text-sm text-rose-700 dark:text-rose-300 font-semibold">{testError}</p>}

        {testResult && (
          <div className="bg-[#F7F5F0] dark:bg-[#101A20] p-4 rounded-xl border border-[#DCD7CF] dark:border-[#40515A] text-sm space-y-2">
            <div className="flex items-center justify-between text-[#38444B] dark:text-[#CDD5D8]">
              <span>Notice Window:</span>
              <span className="font-bold text-[#1F3442] dark:text-[#F7F5F0]">
                {testResult.hoursBeforeCheckIn !== undefined
                  ? `${testResult.hoursBeforeCheckIn.toFixed(1)} Hours`
                  : 'N/A'}
              </span>
            </div>
            <div className="flex items-center justify-between text-[#38444B] dark:text-[#CDD5D8]">
              <span>Applicable Refund Percentage:</span>
              <span className="font-bold text-[#166534] dark:text-[#4ade80]">
                {testResult.refundPercentage !== undefined ? `${testResult.refundPercentage}% Refund` : '0%'}
              </span>
            </div>
            {testResult.applicableRule && (
              <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] pt-2 border-t border-[#DCD7CF] dark:border-[#40515A]">
                Matched Rule Tier: Minimum {testResult.applicableRule.minHoursBeforeCheckIn} hrs notice for{' '}
                {testResult.applicableRule.refundPercentage}% refund.
              </p>
            )}
          </div>
        )}
      </Card>

      {/* Create / Edit Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={closeModal}
        title={editingRule ? 'Edit Cancellation Rule' : 'Create Cancellation Rule'}
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Input
            label="Minimum Hours Before Check-in *"
            type="number"
            placeholder="e.g. 168 (7 days), 24 (1 day), 0 (same day)"
            error={errors.minHoursBeforeCheckIn?.message}
            {...register('minHoursBeforeCheckIn')}
          />
          <p className="text-sm text-[#38444B] dark:text-[#CDD5D8] -mt-2">
            Means:{' '}
            <strong className="text-[#1F3442] dark:text-[#F7F5F0]">
              {formatHoursDuration(Number(watch('minHoursBeforeCheckIn')) || 0)}
            </strong>
          </p>

          <Input
            label="Refund Percentage (0 - 100) *"
            type="number"
            step="1"
            placeholder="e.g. 100, 75, 50, 0"
            error={errors.refundPercentage?.message}
            {...register('refundPercentage')}
          />

          <div className="flex justify-end gap-3 pt-4 border-t border-[#DCD7CF] dark:border-[#40515A]">
            <Button type="button" variant="secondary" onClick={closeModal}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={saveRuleMutation.isPending}>
              {editingRule ? 'Save Changes' : 'Create Rule'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation */}
      <ConfirmModal
        isOpen={!!deletingRule}
        onClose={() => setDeletingRule(null)}
        onConfirm={() => deleteMutation.mutate(deletingRule.id)}
        title="Delete Cancellation Rule"
        message={`Are you sure you want to delete the rule requiring ${deletingRule?.minHoursBeforeCheckIn} hours notice?`}
        confirmText="Delete Rule"
        variant="danger"
        isLoading={deleteMutation.isPending}
      />
    </div>
  );
}

