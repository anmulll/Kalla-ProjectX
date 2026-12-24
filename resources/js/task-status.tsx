import { router, useForm } from '@inertiajs/react';
import { useState } from 'react';
import type { Task, TaskStatus } from './types';
import { Badge, Field, FormActions, Modal, taskStates } from './ui';

/** Status yang bisa diubah di tempat. "Terhambat" meminta alasan lebih dulu. */
export function TaskStatusControl({ task }: { task: Task }) {
    const [blocking, setBlocking] = useState(false);
    const [busy, setBusy] = useState(false);
    const state = taskStates[task.status];
    if (!task.canUpdate) return <Badge tone={state.tone}>{state.label}</Badge>;

    const url = `/proyek/${task.projectId}/tugas/${task.id}/status`;
    const change = (status: TaskStatus) =>
        status === 'terhambat'
            ? setBlocking(true)
            : router.patch(url, { status }, { preserveScroll: true, onStart: () => setBusy(true), onFinish: () => setBusy(false) });
    return (
        <>
            <select aria-label={`Status ${task.title}`} disabled={busy} className="control w-36! py-1.5!" value={task.status} onChange={(e) => change(e.target.value as TaskStatus)}>
                {Object.entries(taskStates).map(([key, { label }]) => (
                    <option key={key} value={key}>
                        {label}
                    </option>
                ))}
            </select>
            {blocking && <BlockedModal url={url} title={task.title} onClose={() => setBlocking(false)} />}
        </>
    );
}

function BlockedModal({ url, title, onClose }: { url: string; title: string; onClose: () => void }) {
    const form = useForm({ status: 'terhambat', blocked_reason: '' });
    return (
        <Modal title="Apa yang menghambat?" onClose={onClose}>
            <form
                className="space-y-4"
                onSubmit={(e) => {
                    e.preventDefault();
                    form.patch(url, { preserveScroll: true, onSuccess: onClose });
                }}
            >
                <Field label={`Alasan "${title}" terhambat`} error={form.errors.blocked_reason} hint="Terlihat oleh semua yang memantau proyek ini.">
                    {(p) => <textarea {...p} rows={3} required maxLength={500} value={form.data.blocked_reason} onChange={(e) => form.setData('blocked_reason', e.target.value)} />}
                </Field>
                <FormActions onCancel={onClose} busy={form.processing}>
                    Tandai terhambat
                </FormActions>
            </form>
        </Modal>
    );
}
