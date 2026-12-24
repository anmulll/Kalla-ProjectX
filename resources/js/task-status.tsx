import { router, useForm } from '@inertiajs/react';
import clsx from 'clsx';
import { Check } from 'lucide-react';
import { useState } from 'react';
import type { Task, TaskStatus } from './types';
import { Badge, Field, FormActions, Modal, taskStates } from './ui';

/** Tugas yang masih menunggu tugas lain belum bisa dimulai atau diselesaikan. */
const waits = (task: Task, status: TaskStatus) => task.waitingFor.length > 0 && status !== task.status && (status === 'berjalan' || status === 'selesai');

/** Status yang bisa diubah di tempat. "Terhambat" meminta alasan lebih dulu. */
export function TaskStatusControl({ task }: { task: Task }) {
    const { change, busy, modal } = useStatusChange(task);
    const state = taskStates[task.status];
    if (!task.canUpdate) return <Badge tone={state.tone}>{state.label}</Badge>;
    return (
        <>
            <select aria-label={`Status ${task.title}`} disabled={busy} className="control w-36! rounded-md! py-2!" value={task.status} onChange={(e) => change(e.target.value as TaskStatus)}>
                {Object.entries(taskStates).map(([key, { label }]) => (
                    <option key={key} value={key} disabled={waits(task, key as TaskStatus)}>
                        {label}
                    </option>
                ))}
            </select>
            {modal}
        </>
    );
}

/** Semua pilihan status langsung terlihat, untuk halaman tugas. Menekan "Terhambat" lagi mengubah alasannya. */
export function TaskStatusPicker({ task }: { task: Task }) {
    const { change, busy, modal } = useStatusChange(task);
    return (
        <>
            <div role="group" aria-label="Ubah status" className="flex flex-wrap gap-2">
                {(Object.keys(taskStates) as TaskStatus[]).map((status) => (
                    <button
                        key={status}
                        type="button"
                        aria-pressed={status === task.status}
                        disabled={busy || waits(task, status)}
                        onClick={() => (status !== task.status || status === 'terhambat') && change(status)}
                        className={clsx(
                            'inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium whitespace-nowrap transition-colors disabled:opacity-50',
                            status === task.status ? 'border-primary-soft-border bg-primary-soft text-primary-text' : 'border-border-control bg-secondary text-caption-foreground hover:bg-muted-hover hover:text-foreground',
                        )}
                    >
                        {status === task.status && <Check aria-hidden className="size-4" />}
                        {taskStates[status].label}
                    </button>
                ))}
            </div>
            {modal}
        </>
    );
}

function useStatusChange(task: Task) {
    const [blocking, setBlocking] = useState(false);
    const [busy, setBusy] = useState(false);
    const url = `/proyek/${task.projectId}/tugas/${task.id}/status`;
    const change = (status: TaskStatus) =>
        status === 'terhambat'
            ? setBlocking(true)
            : router.patch(url, { status }, { preserveScroll: true, onStart: () => setBusy(true), onFinish: () => setBusy(false) });
    return { change, busy, modal: blocking && <BlockedModal url={url} task={task} onClose={() => setBlocking(false)} /> };
}

function BlockedModal({ url, task, onClose }: { url: string; task: Task; onClose: () => void }) {
    const form = useForm({ status: 'terhambat', blocked_reason: task.reason ?? '' });
    return (
        <Modal title="Apa yang menghambat?" onClose={onClose}>
            <form
                className="space-y-4"
                onSubmit={(e) => {
                    e.preventDefault();
                    form.patch(url, { preserveScroll: true, onSuccess: onClose });
                }}
            >
                <Field label={`Alasan "${task.title}" terhambat`} error={form.errors.blocked_reason} hint="Terlihat oleh semua yang memantau proyek ini.">
                    {(p) => <textarea {...p} rows={3} required maxLength={500} value={form.data.blocked_reason} onChange={(e) => form.setData('blocked_reason', e.target.value)} />}
                </Field>
                <FormActions onCancel={onClose} busy={form.processing}>
                    {task.status === 'terhambat' ? 'Simpan alasan' : 'Tandai terhambat'}
                </FormActions>
            </form>
        </Modal>
    );
}
