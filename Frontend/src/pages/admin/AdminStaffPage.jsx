import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { UserPlus, KeyRound, Power, ShieldCheck, Pencil, Trash2, Mail, Phone, Clock } from 'lucide-react';
import { staffApi } from '../../api/staff.api.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import Card from '../../components/ui/Card.jsx';
import Button from '../../components/ui/Button.jsx';
import Input from '../../components/ui/Input.jsx';
import Alert from '../../components/ui/Alert.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import Modal from '../../components/ui/Modal.jsx';
import ConfirmModal from '../../components/ui/ConfirmModal.jsx';
import { formatDateTime } from '../../utils/formatDateTime.js';

const PASSWORD_HINT = 'At least 8 characters, with a letter and a number.';
const isStrongPassword = (p) => p.length >= 8 && /[A-Za-z]/.test(p) && /\d/.test(p);

function apiErrorMessage(err) {
  const data = err?.response?.data;
  if (Array.isArray(data?.errors) && data.errors.length > 0) return data.errors.map((e) => e.message).join(' · ');
  return data?.message || err?.message || 'Something went wrong.';
}

const EMPTY_FORM = { name: '', email: '', phone: '', password: '' };

const initials = (name = '') =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('') || '?';

/** Admin: create and manage receptionist (front desk) accounts. */
export default function AdminStaffPage() {
  const queryClient = useQueryClient();
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [feedback, setFeedback] = useState(null);
  const [resetTarget, setResetTarget] = useState(null);
  const [newPassword, setNewPassword] = useState('');
  const [editTarget, setEditTarget] = useState(null);
  const [editForm, setEditForm] = useState({ name: '', phone: '' });
  // { type: 'deactivate' | 'remove', member } — drives the in-app confirmation dialog
  const [confirmAction, setConfirmAction] = useState(null);

  const staffQuery = useQuery({ queryKey: ['admin-staff'], queryFn: () => staffApi.listStaff() });
  const staff = staffQuery.data?.data || [];
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['admin-staff'] });

  const createMutation = useMutation({
    mutationFn: (data) => staffApi.createStaff(data),
    onSuccess: (res) => {
      setForm(EMPTY_FORM);
      setFeedback({ type: 'success', message: `${res.data.name} can now sign in at the front desk with ${res.data.email}.` });
      refresh();
    },
    onError: (err) => setFormError(apiErrorMessage(err)),
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, isActive }) => staffApi.updateStaff(id, { isActive }),
    onSuccess: (res) => {
      setFeedback({
        type: 'success',
        message: res.data.isActive
          ? `${res.data.name} has been reactivated.`
          : `${res.data.name} has been deactivated and signed out of all devices.`,
      });
      setConfirmAction(null);
      refresh();
    },
    onError: (err) => {
      setConfirmAction(null);
      setFeedback({ type: 'danger', message: apiErrorMessage(err) });
    },
  });

  const resetMutation = useMutation({
    mutationFn: ({ id, password }) => staffApi.resetPassword(id, password),
    onSuccess: (res) => {
      setFeedback({ type: 'success', message: res.message });
      setResetTarget(null);
      setNewPassword('');
    },
  });

  const editMutation = useMutation({
    mutationFn: ({ id, data }) => staffApi.updateStaff(id, data),
    onSuccess: (res) => {
      setFeedback({ type: 'success', message: `${res.data.name}'s details were updated.` });
      setEditTarget(null);
      refresh();
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => staffApi.deleteStaff(id),
    onSuccess: (res) => {
      setFeedback({ type: 'success', message: res.message });
      setConfirmAction(null);
      refresh();
    },
    // 409 = has booking/payment history: the message tells the admin to deactivate instead
    onError: (err) => {
      setConfirmAction(null);
      setFeedback({ type: 'danger', message: apiErrorMessage(err) });
    },
  });

  const handleCreate = (e) => {
    e.preventDefault();
    setFormError('');
    if (!form.name.trim() || !form.email.trim()) return setFormError('Name and email are required.');
    if (!isStrongPassword(form.password)) return setFormError(`Password: ${PASSWORD_HINT}`);
    createMutation.mutate({
      name: form.name.trim(),
      email: form.email.trim(),
      phone: form.phone.trim() || null,
      password: form.password,
    });
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader
        title="Staff accounts"
        subtitle="Receptionists can create walk-in bookings, record desk payments (cash, UPI, card, bank transfer), check guests in and out, and look up bookings. They cannot issue refunds, change prices, rooms or policies, or see analytics. To remove someone's access, deactivate the account; it can only be deleted if it never handled a booking or payment."
      />

      {feedback && (
        <Alert variant={feedback.type} onClose={() => setFeedback(null)}>
          {feedback.message}
        </Alert>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3 lg:items-start">
        <Card
          className="lg:col-span-1"
          header={<span className="flex items-center gap-2"><UserPlus className="h-4 w-4 text-[#B77952]" aria-hidden="true" /> Add receptionist</span>}
        >
          <form onSubmit={handleCreate} className="space-y-3">
            <Input label="Full name" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} required />
            <Input label="Work email" type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} required autoComplete="off" />
            <Input label="Phone (optional)" type="tel" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} />
            <Input
              label="Temporary password"
              type="password"
              value={form.password}
              onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
              helperText={`${PASSWORD_HINT} Share it in person; they can change it from their profile.`}
              autoComplete="new-password"
              required
            />
            {formError && <Alert variant="danger">{formError}</Alert>}
            <Button type="submit" className="w-full" isLoading={createMutation.isPending}>
              Create account
            </Button>
          </form>
        </Card>

        <Card className="lg:col-span-2" header={<span className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-[#B77952]" aria-hidden="true" /> Receptionists</span>}>
          {staffQuery.isLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : staffQuery.isError ? (
            <Alert variant="danger">{apiErrorMessage(staffQuery.error)}</Alert>
          ) : staff.length === 0 ? (
            <p className="text-sm text-[#38444B] dark:text-[#CDD5D8]">No receptionist accounts yet.</p>
          ) : (
            <ul className="space-y-3">
              {staff.map((m) => (
                <li
                  key={m.id}
                  className={`rounded-xl border p-4 transition-colors ${
                    m.isActive
                      ? 'border-[#DCD7CF] bg-white dark:border-[#40515A] dark:bg-[#1B2A32]'
                      : 'border-dashed border-[#DCD7CF] bg-[#F7F5F0] dark:border-[#40515A] dark:bg-[#101A20]'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <span
                      aria-hidden="true"
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                        m.isActive ? 'bg-[#1F3442] text-white dark:bg-[#B77952] dark:text-[#101A20]' : 'bg-[#DCD7CF] text-[#38444B]'
                      }`}
                    >
                      {initials(m.name)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <p className="break-words text-sm font-semibold text-[#1F3442] dark:text-[#F7F5F0]">{m.name}</p>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                            m.isActive
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                          }`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${m.isActive ? 'bg-emerald-600' : 'bg-rose-600'}`} />
                          {m.isActive ? 'Active' : 'Deactivated'}
                        </span>
                      </div>
                      <dl className="mt-1.5 grid grid-cols-1 gap-x-4 gap-y-1 text-xs text-[#38444B] sm:grid-cols-2 dark:text-[#CDD5D8]">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <dt className="sr-only">Email</dt>
                          <Mail className="h-3.5 w-3.5 shrink-0 text-[#B77952]" aria-hidden="true" />
                          <dd className="break-all">{m.email}</dd>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <dt className="sr-only">Phone</dt>
                          <Phone className="h-3.5 w-3.5 shrink-0 text-[#B77952]" aria-hidden="true" />
                          <dd>{m.phone || 'No phone'}</dd>
                        </div>
                        <div className="flex items-center gap-1.5 sm:col-span-2">
                          <dt className="sr-only">Last sign-in</dt>
                          <Clock className="h-3.5 w-3.5 shrink-0 text-[#B77952]" aria-hidden="true" />
                          <dd>Last sign-in: {m.lastLoginAt ? formatDateTime(m.lastLoginAt) : 'never'}</dd>
                        </div>
                      </dl>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#DCD7CF]/70 pt-3 dark:border-[#40515A]/70">
                    <Button
                      variant="outline"
                      className="gap-1.5"
                      onClick={() => {
                        editMutation.reset();
                        setEditForm({ name: m.name, phone: m.phone || '' });
                        setEditTarget(m);
                      }}
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" /> Edit
                    </Button>
                    <Button
                      variant="outline"
                      className="gap-1.5"
                      onClick={() => {
                        resetMutation.reset();
                        setNewPassword('');
                        setResetTarget(m);
                      }}
                    >
                      <KeyRound className="h-3.5 w-3.5" aria-hidden="true" /> Reset password
                    </Button>
                    <span className="hidden flex-1 sm:block" />
                    {m.isActive ? (
                      <Button
                        variant="outline"
                        className="gap-1.5 border-amber-300 text-amber-800 hover:border-amber-500 hover:bg-amber-50 dark:border-amber-700 dark:text-amber-300 dark:hover:bg-amber-950/40"
                        onClick={() => setConfirmAction({ type: 'deactivate', member: m })}
                      >
                        <Power className="h-3.5 w-3.5" aria-hidden="true" /> Deactivate
                      </Button>
                    ) : (
                      <Button
                        variant="secondary"
                        className="gap-1.5"
                        isLoading={toggleMutation.isPending && toggleMutation.variables?.id === m.id}
                        onClick={() => toggleMutation.mutate({ id: m.id, isActive: true })}
                      >
                        <Power className="h-3.5 w-3.5" aria-hidden="true" /> Reactivate
                      </Button>
                    )}
                    <Button
                      variant="outline"
                      className="gap-1.5 border-rose-200 text-rose-700 hover:border-rose-500 hover:bg-rose-50 dark:border-rose-900/60 dark:text-rose-400 dark:hover:bg-rose-950/40"
                      title="Permanently delete (only for accounts that never handled a booking or payment)"
                      onClick={() => setConfirmAction({ type: 'remove', member: m })}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Remove
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <ConfirmModal
        isOpen={Boolean(confirmAction)}
        onClose={() => {
          if (!toggleMutation.isPending && !deleteMutation.isPending) setConfirmAction(null);
        }}
        title={
          confirmAction?.type === 'remove'
            ? `Remove ${confirmAction?.member.name}?`
            : `Deactivate ${confirmAction?.member.name}?`
        }
        message={
          confirmAction?.type === 'remove'
            ? 'The account is deleted permanently and cannot be restored. This only works for staff who never handled a booking or payment; otherwise you will be asked to deactivate instead.'
            : 'They will be signed out on all devices straight away and will not be able to sign in. Their name stays on the bookings and payments they handled. You can reactivate the account at any time.'
        }
        confirmText={confirmAction?.type === 'remove' ? 'Remove permanently' : 'Deactivate'}
        cancelText="Keep account"
        isLoading={toggleMutation.isPending || deleteMutation.isPending}
        onConfirm={() => {
          if (!confirmAction) return;
          if (confirmAction.type === 'remove') deleteMutation.mutate(confirmAction.member.id);
          else toggleMutation.mutate({ id: confirmAction.member.id, isActive: false });
        }}
      />

      <Modal isOpen={Boolean(editTarget)} onClose={() => setEditTarget(null)} title={`Edit ${editTarget?.name || ''}`} maxWidth="max-w-md">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!editForm.name.trim()) return;
            editMutation.mutate({
              id: editTarget.id,
              data: { name: editForm.name.trim(), phone: editForm.phone.trim() || null },
            });
          }}
        >
          <Input label="Full name" value={editForm.name} onChange={(e) => setEditForm((f) => ({ ...f, name: e.target.value }))} required />
          <Input label="Phone" type="tel" value={editForm.phone} onChange={(e) => setEditForm((f) => ({ ...f, phone: e.target.value }))} />
          <p className="text-xs text-[#38444B] dark:text-[#CDD5D8]">The sign-in email cannot be changed. Create a new account if it is wrong.</p>
          {editMutation.isError && <Alert variant="danger">{apiErrorMessage(editMutation.error)}</Alert>}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setEditTarget(null)}>Cancel</Button>
            <Button type="submit" isLoading={editMutation.isPending}>Save</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={Boolean(resetTarget)} onClose={() => setResetTarget(null)} title={`Reset password for ${resetTarget?.name || ''}`} maxWidth="max-w-md">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!isStrongPassword(newPassword)) return;
            resetMutation.mutate({ id: resetTarget.id, password: newPassword });
          }}
        >
          <Input
            label="New password"
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            helperText={`${PASSWORD_HINT} They will be signed out of all devices.`}
            error={newPassword && !isStrongPassword(newPassword) ? PASSWORD_HINT : undefined}
            autoComplete="new-password"
            required
          />
          {resetMutation.isError && <Alert variant="danger">{apiErrorMessage(resetMutation.error)}</Alert>}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setResetTarget(null)}>Cancel</Button>
            <Button type="submit" isLoading={resetMutation.isPending} disabled={!isStrongPassword(newPassword)}>
              Set password
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
