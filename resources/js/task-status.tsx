import { router, useForm } from '@inertiajs/react';
import clsx from 'clsx';
import { Check, TriangleAlert, Undo2 } from 'lucide-react';
import { useState } from 'react';
import type { Task, TaskStatus } from './types';
import { Badge, badgeTones, Button, Field, FormActions, Modal, taskStates } from './ui';

/** Tugas yang masih menunggu tugas lain belum bisa dimulai atau diselesaikan. */
const waits = (task: Task, status: TaskStatus) => task.waitingFor.length > 0 && status !== task.status && (status === 'berjalan' || status === 'selesai');

const NEXT: Partial<Record<TaskStatus, [TaskStatus, string]>> = { belum: ['berjalan', 'Mulai'], berjalan: ['selesai', 'Selesaikan'], terhambat: ['berjalan', 'Lanjutkan'] };

/** Status yang bisa diubah di tempat. "Terhambat" meminta alasan lebih dulu. quick: ditambah satu tombol untuk langkah berikutnya. */
export function TaskStatusControl({ task, quick }: { task: Task; quick?: boolean }) {
    const { change, busy, after } = useStatusChange(task);
    const state = taskStates[task.status];
    if (!task.canUpdate) return <Badge tone={state.tone}>{state.label}</Badge>;
    const next = quick ? NEXT[task.status] : undefined;
    const select = (
        <select aria-label={`Status ${task.title}`} disabled={busy} className="control w-36! rounded-md! py-2!" value={task.status} onChange={(e) => change(e.target.value as TaskStatus)}>
            {Object.entries(taskStates).map(([key, { label }]) => (
                <option key={key} value={key} disabled={waits(task, key as TaskStatus)}>
                    {label}
                </option>
            ))}
        </select>
    );
    return (
        <>
            {next && !waits(task, next[0]) ? (
                <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                    {select}
                    <Button variant="outline" className="min-h-[38px] w-28" disabled={busy} aria-label={`${next[1]} ${task.title}`} onClick={() => change(next[0])}>
                        {next[1]}
                    </Button>
                </div>
            ) : quick ? (
                // Lebar yang sama dengan baris bertombol, supaya pilihannya lurus dari atas ke bawah.
                <div className="sm:w-[16.5rem]">{select}</div>
            ) : (
                select
            )}
            {after}
        </>
    );
}

/** Semua pilihan status langsung terlihat, untuk halaman tugas. Menekan "Terhambat" lagi mengubah alasannya. */
export function TaskStatusPicker({ task }: { task: Task }) {
    const { change, busy, after } = useStatusChange(task);
    return (
        <>
            <div role="group" aria-label="Ubah status" className="flex flex-wrap gap-2">
                {(Object.keys(taskStates) as TaskStatus[]).map((status) => {
                    const on = status === task.status;
                    const Icon = status === 'terhambat' ? TriangleAlert : Check;
                    return (
                        <button
                            key={status}
                            type="button"
                            aria-pressed={on}
                            disabled={busy || waits(task, status)}
                            onClick={() => (!on || status === 'terhambat') && change(status)}
                            className={clsx(
                                'inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-medium whitespace-nowrap transition-colors disabled:opacity-50',
                                on ? ['border-current/30', badgeTones[taskStates[status].tone]] : 'border-border-control bg-secondary text-caption-foreground hover:bg-muted-hover hover:text-foreground',
                            )}
                        >
                            {on && <Icon aria-hidden className="size-3.5" />}
                            {taskStates[status].label}
                        </button>
                    );
                })}
            </div>
            {after}
        </>
    );
}

/** after: pesan kesalahan dan dialog, ditaruh setelah kendalinya. */
function useStatusChange(task: Task) {
    const [asking, setAsking] = useState<'blocked' | 'back' | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string>();
    const url = `/proyek/${task.projectId}/tugas/${task.id}/status`;
    const close = () => setAsking(null);
    const change = (status: TaskStatus) => {
        setError(undefined);
        if (status === 'terhambat') return setAsking('blocked');
        // Pekerjaan orang lain yang sudah selesai dikembalikan dengan alasan, bukan sekadar diganti statusnya.
        if (task.canSendBack) return setAsking('back');
        router.patch(url, { status }, { preserveScroll: true, onStart: () => setBusy(true), onFinish: () => setBusy(false), onError: (errors) => setError(Object.values(errors)[0]) });
    };
    const after = (
        <>
            {error && (
                <p role="alert" className="mt-1.5 text-xs text-destructive-text">
                    {error}
                </p>
            )}
            {asking === 'blocked' && <BlockedModal url={url} task={task} onClose={close} />}
            {asking === 'back' && <SendBackModal task={task} onClose={close} />}
        </>
    );
    return { change, busy, after };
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
                <Field label={`Alasan "${task.title}" terhambat`} error={form.errors.blocked_reason} hint="Tulis juga bantuan yang dibutuhkan. Bila lama belum teratasi, Kepala Unit lalu Direksi ikut dikabari.">
                    {(p) => <textarea {...p} rows={3} required maxLength={500} value={form.data.blocked_reason} onChange={(e) => form.setData('blocked_reason', e.target.value)} />}
                </Field>
                <FormActions onCancel={onClose} busy={form.processing}>
                    {task.status === 'terhambat' ? 'Simpan alasan' : 'Tandai terhambat'}
                </FormActions>
            </form>
        </Modal>
    );
}

/** Terima atau kembalikan hasil tugas yang sudah selesai. */
export function CheckButtons({ task }: { task: Task }) {
    const [busy, setBusy] = useState(false);
    return (
        <div className="flex flex-wrap items-center gap-2">
            {task.canCheck && (
                <Button
                    variant="primary"
                    disabled={busy}
                    aria-label={`Terima ${task.title}`}
                    onClick={() => router.post(`/proyek/${task.projectId}/tugas/${task.id}/terima`, {}, { preserveScroll: true, onStart: () => setBusy(true), onFinish: () => setBusy(false) })}
                >
                    <Check /> Terima
                </Button>
            )}
            {task.canSendBack && <SendBackButton task={task} />}
        </div>
    );
}

function SendBackButton({ task }: { task: Task }) {
    const [open, setOpen] = useState(false);
    return (
        <>
            <Button variant="outline" onClick={() => setOpen(true)}>
                <Undo2 /> Kembalikan
            </Button>
            {open && <SendBackModal task={task} onClose={() => setOpen(false)} />}
        </>
    );
}

function SendBackModal({ task, onClose }: { task: Task; onClose: () => void }) {
    const form = useForm({ reason: '' });
    return (
        <Modal title={`Kembalikan ke ${task.assignee}?`} onClose={onClose}>
            <form
                className="space-y-4"
                onSubmit={(e) => {
                    e.preventDefault();
                    form.post(`/proyek/${task.projectId}/tugas/${task.id}/kembalikan`, { preserveScroll: true, onSuccess: onClose });
                }}
            >
                <p className="text-caption-foreground">"{task.title}" kembali berjalan. Tugas lain yang menunggunya ikut diberi tahu.</p>
                <Field label="Apa yang masih kurang?" error={form.errors.reason} hint={`Dikirim ke ${task.assignee} dan tampil di tugasnya sampai selesai lagi.`}>
                    {(p) => <textarea {...p} rows={3} required maxLength={500} value={form.data.reason} onChange={(e) => form.setData('reason', e.target.value)} />}
                </Field>
                <FormActions onCancel={onClose} busy={form.processing}>
                    Kembalikan tugas
                </FormActions>
            </form>
        </Modal>
    );
}
