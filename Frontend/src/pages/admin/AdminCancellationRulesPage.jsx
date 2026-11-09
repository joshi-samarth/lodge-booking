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
    queryKey: ['admin-lodges'],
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
          <h1 className="font-serif text-2xl font-bold text-[#1F3442] dark:text-[#F7F5F0] tracking-tight">Cancellation Policy & Refund Rules</h1>
          <p className="text-[#38444B] dark:text-[#CDD5D8] text-xs mt-1">
            Configure tiered refund percentages based on notice duration before guest check-in.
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
        <Card className="border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#DCD7CF] dark:border-[#40515A] flex items-center justify-between bg-[#FAF8F4] dark:bg-[#101A20]">
            <h2 className="text-sm font-bold text-[#1F3442] dark:text-[#F7F5F0]">Configured Refund Tiers ({sortedRules.length})</h2>
            <span className="text-[10px] text-[#38444B] dark:text-[#CDD5D8] uppercase tracking-wider font-semibold">Sorted by Notice Threshold</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#1F3442] dark:bg-[#101A20] text-[#F7F5F0] text-[11px] uppercase tracking-wider font-semibold border-b border-[#DCD7CF] dark:border-[#40515A]">
                  <th className="py-3.5 px-4">Minimum Notice</th>
                  <th className="py-3.5 px-4">Duration Threshold</th>
                  <th className="py-3.5 px-4">Refund Percentage</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCD7CF]/60 dark:divide-[#40515A]/60 text-xs text-[#1F3442] dark:text-[#F7F5F0]">
                {sortedRules.map((rule) => (
                  <tr key={rule.id} className="hover:bg-[#FAF8F4] dark:hover:bg-[#243640] transition-colors">
                    <td className="py-4 px-4 font-mono font-bold text-[#1F3442] dark:text-[#F7F5F0]">
                      {rule.minHoursBeforeCheckIn} Hours
                    </td>
                    <td className="py-4 px-4 font-semibold text-[#B77952] dark:text-[#C7B6A0]">
                      {formatHoursDuration(rule.minHoursBeforeCheckIn)}
                    </td>
                    <td className="py-4 px-4">
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-bold bg-[#1EAA64]/10 text-[#1EAA64] border border-[#1EAA64]/30">
                        {rule.refundPercentage}% Refund
                      </span>
                    </td>
                    <td className="py-4 px-4 text-right space-x-1">
                      <button
                        type="button"
                        onClick={() => openEditModal(rule)}
                        className="p-1.5 text-[#38444B] dark:text-[#CDD5D8] hover:text-[#1F3442] dark:hover:text-[#F7F5F0] hover:bg-[#FAF8F4] dark:hover:bg-[#243640] rounded transition-colors cursor-pointer"
                        title="Edit Rule"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingRule(rule)}
                        className="p-1.5 text-[#38444B] dark:text-[#CDD5D8] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded transition-colors cursor-pointer"
                        title="Delete Rule"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Interactive Policy Preview Tester Tool */}
      <Card className="bg-[#1F3442] dark:bg-[#1B2A32] text-ivory p-6 border-[#40515A] space-y-4">
        <div>
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <Calculator className="w-4 h-4 text-copper-light" /> Interactive Refund Calculator
          </h2>
          <p className="text-xs text-sand/80 mt-0.5">
            Test how check-in date and cancellation timestamps calculate refundable percentages under your configured rules.
          </p>
        </div>

        <form onSubmit={handleTestPolicy} className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
          <Input
            label="Scheduled Check-in Date & Time *"
            type="datetime-local"
            value={testCheckInDate}
            onChange={(e) => setTestCheckInDate(e.target.value)}
            labelClassName="text-ivory dark:text-ivory"
            className="bg-[#101A20] dark:bg-[#101A20] text-ivory dark:text-ivory border-[#40515A] dark:border-[#40515A] [color-scheme:dark]"
          />
          <Input
            label="Cancellation Request Date & Time *"
            type="datetime-local"
            value={testCancellationDate}
            onChange={(e) => setTestCancellationDate(e.target.value)}
            labelClassName="text-ivory dark:text-ivory"
            className="bg-[#101A20] dark:bg-[#101A20] text-ivory dark:text-ivory border-[#40515A] dark:border-[#40515A] [color-scheme:dark]"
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

        {testError && <p className="text-xs text-rose-400 font-semibold">{testError}</p>}

        {testResult && (
          <div className="bg-[#101A20] p-4 rounded-xl border border-[#40515A] text-xs space-y-2">
            <div className="flex items-center justify-between text-sand/80">
              <span>Notice Window:</span>
              <span className="font-bold text-ivory font-mono">
                {testResult.hoursBeforeCheckIn !== undefined
                  ? `${testResult.hoursBeforeCheckIn.toFixed(1)} Hours`
                  : 'N/A'}
              </span>
            </div>
            <div className="flex items-center justify-between text-sand/80">
              <span>Applicable Refund Percentage:</span>
              <span className="font-bold text-[#1EAA64] text-sm">
                {testResult.refundPercentage !== undefined ? `${testResult.refundPercentage}% Refund` : '0%'}
              </span>
            </div>
            {testResult.applicableRule && (
              <p className="text-[11px] text-copper-light pt-1 border-t border-[#40515A]">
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
          <p className="text-[11px] text-[#38444B] dark:text-[#CDD5D8] -mt-2">
            Duration preview:{' '}
            <strong className="text-[#B77952] dark:text-[#D79B72]">
              {formatHoursDuration(Number(register('minHoursBeforeCheckIn').value || 0))}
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

