import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { UserPlus, KeyRound, Power, ShieldCheck, Pencil, Trash2 } from 'lucide-react';
import { staffApi } from '../../api/staff.api.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import Card from '../../components/ui/Card.jsx';
import Button from '../../components/ui/Button.jsx';
import Input from '../../components/ui/Input.jsx';
import Alert from '../../components/ui/Alert.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import Modal from '../../components/ui/Modal.jsx';
import { formatDateTime } from '../../utils/formatDateTime.js';

const PASSWORD_HINT = 'At least 8 characters, with a letter and a number.';
const isStrongPassword = (p) => p.length >= 8 && /[A-Za-z]/.test(p) && /\d/.test(p);

function apiErrorMessage(err) {
  const data = err?.response?.data;
  if (Array.isArray(data?.errors) && data.errors.length > 0) return data.errors.map((e) => e.message).join(' · ');
  return data?.message || err?.message || 'Something went wrong.';
}

const EMPTY_FORM = { name: '', email: '', phone: '', password: '' };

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
      refresh();
    },
    onError: (err) => setFeedback({ type: 'danger', message: apiErrorMessage(err) }),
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
      refresh();
    },
    // 409 = has booking/payment history: the message tells the admin to deactivate instead
    onError: (err) => setFeedback({ type: 'danger', message: apiErrorMessage(err) }),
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

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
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
            <ul className="-mx-2 divide-y divide-[#DCD7CF]/60 dark:divide-[#40515A]/60">
              {staff.map((m) => (
                <li key={m.id} className="flex flex-col gap-2 px-2 py-3 sm:flex-row sm:items-center">
                  <div className="min-w-0 flex-1 text-sm">
                    <p className="flex items-center gap-2 font-semibold">
                      <span className="truncate">{m.name}</span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                          m.isActive
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                        }`}
                      >
                        {m.isActive ? 'Active' : 'Deactivated'}
                      </span>
                    </p>
                    <p className="truncate text-xs text-[#38444B] dark:text-[#CDD5D8]">
                      {m.email}
                      {m.phone ? ` · ${m.phone}` : ''} · last sign-in: {m.lastLoginAt ? formatDateTime(m.lastLoginAt) : 'never'}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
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
                    <Button
                      variant={m.isActive ? 'danger' : 'secondary'}
                      className="gap-1.5"
                      disabled={toggleMutation.isPending}
                      onClick={() => {
                        if (m.isActive && !window.confirm(`Deactivate ${m.name}? They will be signed out immediately.`)) return;
                        toggleMutation.mutate({ id: m.id, isActive: !m.isActive });
                      }}
                    >
                      <Power className="h-3.5 w-3.5" aria-hidden="true" /> {m.isActive ? 'Deactivate' : 'Reactivate'}
                    </Button>
                    <Button
                      variant="ghost"
                      className="gap-1.5 text-rose-700 dark:text-rose-400"
                      disabled={deleteMutation.isPending}
                      title="Permanently delete (only for accounts that never handled a booking or payment)"
                      onClick={() => {
                        if (!window.confirm(`Permanently remove ${m.name}'s account? This cannot be undone.`)) return;
                        deleteMutation.mutate(m.id);
                      }}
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
