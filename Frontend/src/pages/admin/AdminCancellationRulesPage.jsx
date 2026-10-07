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
      <div className="bg-white p-12 text-center rounded-2xl border border-slate-200 shadow-xs">
        <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-purple-500 border-t-transparent mb-3" />
        <p className="text-sm font-semibold text-slate-600">Loading lodge policy settings...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Cancellation Policy Management</h1>
          <p className="text-slate-500 text-sm mt-1">
            Configure tiered refund policies based on minimum notice hours prior to guest check-in.
          </p>
        </div>
        <Button type="button" onClick={openCreateModal} className="sm:self-start">
          <svg className="w-4 h-4 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          Add Rule Tier
        </Button>
      </div>

      {/* Feedback Messages */}
      {feedback.message && (
        <div
          className={`p-4 rounded-xl text-sm font-medium flex items-center justify-between ${
            feedback.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              : 'bg-rose-50 text-rose-800 border border-rose-200'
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

      {/* Informational Policy Warning Banner */}
      <div className="bg-amber-50 border border-amber-200/80 p-4 rounded-2xl text-xs text-amber-900 flex items-start gap-3">
        <svg className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
          />
        </svg>
        <div>
          <p className="font-bold text-amber-950">Important Policy Note</p>
          <p className="mt-0.5 text-amber-800">
            Changes to cancellation rules apply to future requests. Historical booking policy preservation must be handled by the booking system.
          </p>
        </div>
      </div>

      {/* Rules Table / Cards */}
      {isRulesLoading ? (
        <div className="bg-white p-12 text-center rounded-2xl border border-slate-200 shadow-xs">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-purple-500 border-t-transparent mb-3" />
          <p className="text-sm font-semibold text-slate-600">Loading cancellation rules...</p>
        </div>
      ) : isError ? (
        <div className="bg-rose-50 p-6 rounded-2xl border border-rose-200 text-rose-700">
          <h3 className="font-bold text-base mb-1">Error Loading Rules</h3>
          <p className="text-sm">{error?.response?.data?.message || 'Could not fetch cancellation rules.'}</p>
        </div>
      ) : sortedRules.length === 0 ? (
        <div className="bg-white p-12 text-center rounded-2xl border border-slate-200 shadow-xs space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-purple-50 text-purple-600 flex items-center justify-center mx-auto">
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-800">No Cancellation Rules Configured</h3>
            <p className="text-sm text-slate-500 max-w-sm mx-auto mt-1">
              Add refund percentage rules based on minimum notice hours prior to check-in (e.g. 168 hrs = 100% refund, 24 hrs = 50% refund).
            </p>
          </div>
          <Button type="button" onClick={openCreateModal}>
            Configure First Policy Rule
          </Button>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">Configured Policy Tiers ({sortedRules.length})</h2>
            <span className="text-xs text-slate-400 font-medium">Sorted from strictest notice to immediate</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] uppercase tracking-wider font-bold text-slate-500">
                  <th className="py-3.5 px-4">Minimum Notice</th>
                  <th className="py-3.5 px-4">Readable Threshold</th>
                  <th className="py-3.5 px-4">Refund Percentage</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
                {sortedRules.map((rule) => (
                  <tr key={rule.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-4 px-4 font-bold text-slate-900 font-mono">
                      {rule.minHoursBeforeCheckIn} Hours
                    </td>
                    <td className="py-4 px-4 font-semibold text-purple-700">
                      {formatHoursDuration(rule.minHoursBeforeCheckIn)}
                    </td>
                    <td className="py-4 px-4">
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        {rule.refundPercentage}% Refund
                      </span>
                    </td>
                    <td className="py-4 px-4 text-right space-x-2">
                      <button
                        type="button"
                        onClick={() => openEditModal(rule)}
                        className="p-1.5 text-slate-400 hover:text-purple-600 hover:bg-purple-50 rounded-lg transition-colors"
                        title="Edit Rule"
                      >
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
                          />
                        </svg>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingRule(rule)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                        title="Delete Rule"
                      >
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                          />
                        </svg>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Interactive Policy Preview Tester Tool */}
      <div className="bg-slate-900 text-white p-6 rounded-2xl border border-slate-800 shadow-lg space-y-4">
        <div>
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <span className="text-purple-400">⚡</span> Policy Evaluator &amp; Preview Tool
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Test how check-in date and cancellation timestamps calculate refundable percentages under your rules.
          </p>
        </div>

        <form onSubmit={handleTestPolicy} className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
          <Input
            label="Scheduled Check-in Date & Time *"
            type="datetime-local"
            value={testCheckInDate}
            onChange={(e) => setTestCheckInDate(e.target.value)}
            className="bg-slate-950 text-white border-slate-700"
          />
          <Input
            label="Cancellation Request Date & Time *"
            type="datetime-local"
            value={testCancellationDate}
            onChange={(e) => setTestCancellationDate(e.target.value)}
            className="bg-slate-950 text-white border-slate-700"
          />
          <Button
            type="submit"
            isLoading={previewMutation.isPending}
            className="w-full bg-purple-600 hover:bg-purple-500 border-none"
          >
            Evaluate Refund Policy
          </Button>
        </form>

        {testError && <p className="text-xs text-rose-400 font-semibold">{testError}</p>}

        {testResult && (
          <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 text-xs space-y-2">
            <div className="flex items-center justify-between text-slate-300">
              <span>Evaluated Notice Window:</span>
              <span className="font-bold text-white font-mono">
                {testResult.hoursBeforeCheckIn !== undefined
                  ? `${testResult.hoursBeforeCheckIn.toFixed(1)} Hours`
                  : 'N/A'}
              </span>
            </div>
            <div className="flex items-center justify-between text-slate-300">
              <span>Applicable Policy Refund:</span>
              <span className="font-bold text-emerald-400 text-sm">
                {testResult.refundPercentage !== undefined ? `${testResult.refundPercentage}% Refund` : '0%'}
              </span>
            </div>
            {testResult.applicableRule && (
              <p className="text-[11px] text-purple-400 pt-1 border-t border-slate-800">
                Matched Rule Tier: Minimum {testResult.applicableRule.minHoursBeforeCheckIn} hrs notice for{' '}
                {testResult.applicableRule.refundPercentage}% refund.
              </p>
            )}
          </div>
        )}
      </div>

      {/* Create / Edit Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={closeModal}
        title={editingRule ? 'Edit Cancellation Rule' : 'Create Cancellation Rule'}
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Input
            label="Minimum Hours Before Check-in (minHoursBeforeCheckIn) *"
            type="number"
            placeholder="e.g. 168 for 7 days, 24 for 1 day, 0 for same day"
            error={errors.minHoursBeforeCheckIn?.message}
            {...register('minHoursBeforeCheckIn')}
          />
          <p className="text-[11px] text-slate-400 -mt-2">
            Readable duration preview:{' '}
            <strong className="text-purple-600">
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

          <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
            <Button type="button" variant="secondary" onClick={closeModal}>
              Cancel
            </Button>
            <Button type="submit" isLoading={saveRuleMutation.isPending}>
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
