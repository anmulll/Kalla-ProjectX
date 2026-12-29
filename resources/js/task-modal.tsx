import { useForm } from '@inertiajs/react';
import { useState, type ReactNode } from 'react';
import { dayNumber, fromDayNumber, longDate, shortDate } from './format';
import { priorities } from './project-parts';
import type { Member, Priority, Project, Task, TaskChoice } from './types';
import { Button, CheckList, Field, FormActions, Modal } from './ui';

/** Nilai pilihan "Tahap baru". Lebih panjang dari batas 60 huruf, jadi tidak bisa sama dengan nama tahap. */
const NEW = 'baru'.repeat(16);

/** others: tugas lain di proyek ini yang bisa ditunggu. from: keputusan meeting yang dijadikan tugas. Deskripsi hanya dikirim dari halaman tugas, karena daftar tugas tidak memuatnya. */
export function TaskModal({ project, members, phases, others, task, from, head, onClose }: { head?: ReactNode; project: Pick<Project, 'id' | 'start' | 'end'>; members: Member[]; phases: string[]; others: TaskChoice[]; task?: Task & { description?: string | null }; from?: { eventId: number; decision: string }; onClose: () => void }) {
    const writesDescription = !task || task.description !== undefined;
    const form = useForm<{ phase: string; title: string; assignee_id: string; start_date: string; due_date: string; hours: string; priority: Priority; depends_on: number[]; description?: string; event_id?: number; decision?: string }>({
        phase: task?.phase ?? '',
        title: task?.title ?? from?.decision ?? '',
        assignee_id: String(task?.assigneeId ?? ''),
        start_date: task?.start ?? '',
        due_date: task?.due ?? '',
        hours: String(task?.hours ?? ''),
        priority: task?.priority ?? 'normal',
        depends_on: task?.dependsOn ?? [],
        ...(from && { event_id: from.eventId, decision: from.decision }),
        ...(writesDescription && { description: task?.description ?? '' }),
    });
    const { data, setData, errors } = form;
    const finished = task?.status === 'selesai';
    const url = `/tugas/proyek/${project.id}`;
    const choices = others.filter((t) => t.id !== task?.id);
    // Tugas yang ditunggu tetapi jatuh temponya belum lewat saat tugas ini mulai. Diperingatkan saja, karena jadwalnya bisa memang begitu.
    const clash = data.start_date ? choices.filter((t) => data.depends_on.includes(t.id) && t.status !== 'selesai' && t.due >= data.start_date).sort((a, b) => b.due.localeCompare(a.due))[0] : undefined;
    const after = clash && fromDayNumber(dayNumber(clash.due) + 1);
    // Tahap dipilih dari yang sudah ada di proyek, atau ditulis bila baru.
    const [newPhase, setNewPhase] = useState(!phases.length);
    return (
        <Modal wide title={task ? 'Edit task' : from ? 'Jadikan task' : 'Tambah task'} onClose={onClose}>
            <form
                className="space-y-4"
                onSubmit={(e) => {
                    e.preventDefault();
                    const options = { preserveScroll: true, onSuccess: onClose };
                    if (task) form.put(`/tugas/${task.id}`, options);
                    else form.post(url, options);
                }}
            >
                {head}
                <Field label="Judul task" error={errors.title}>
                    {(p) => <input {...p} required maxLength={255} value={data.title} onChange={(e) => setData('title', e.target.value)} />}
                </Field>
                {writesDescription && (
                    <Field label="Deskripsi (opsional)" error={errors.description}>
                        {(p) => <textarea {...p} rows={3} maxLength={3000} placeholder="Apa yang dikerjakan dan output yang diharapkan" value={data.description} onChange={(e) => setData('description', e.target.value)} />}
                    </Field>
                )}
                <div className="grid gap-4 sm:grid-cols-2">
                    {phases.length > 0 && (
                        <Field label="Phase" error={newPhase ? undefined : errors.phase}>
                            {(p) => (
                                <select
                                    {...p}
                                    required
                                    value={newPhase ? NEW : data.phase}
                                    onChange={(e) => {
                                        setNewPhase(e.target.value === NEW);
                                        setData('phase', e.target.value === NEW ? '' : e.target.value);
                                    }}
                                >
                                    <option value="">Pilih phase</option>
                                    {phases.map((phase) => (
                                        <option key={phase}>{phase}</option>
                                    ))}
                                    <option value={NEW}>Phase baru</option>
                                </select>
                            )}
                        </Field>
                    )}
                    {newPhase && (
                        <Field label="Nama phase baru" error={errors.phase}>
                            {(p) => <input {...p} required maxLength={60} value={data.phase} onChange={(e) => setData('phase', e.target.value)} />}
                        </Field>
                    )}
                    <div className={newPhase && phases.length ? 'sm:col-span-2' : undefined}>
                        <Field label="PIC" error={errors.assignee_id}>
                            {(p) => (
                                <select {...p} required value={data.assignee_id} onChange={(e) => setData('assignee_id', e.target.value)}>
                                    <option value="">Pilih member tim</option>
                                    {members.map((m) => (
                                        <option key={m.id} value={m.id}>
                                            {m.name}, {m.role}
                                        </option>
                                    ))}
                                </select>
                            )}
                        </Field>
                    </div>
                    <Field label="Mulai" error={errors.start_date} hint={data.start_date ? longDate(data.start_date) : undefined}>
                        {(p) => <input {...p} type="date" required min={project.start} max={project.end} value={data.start_date} onChange={(e) => setData('start_date', e.target.value)} />}
                    </Field>
                    <Field
                        label="Deadline"
                        error={errors.due_date}
                        hint={finished ? 'Tetap, karena task-nya sudah done.' : data.due_date ? `${longDate(data.due_date)}${data.start_date && data.due_date >= data.start_date ? `, durasi ${dayNumber(data.due_date) - dayNumber(data.start_date) + 1} hari` : ''}` : undefined}
                    >
                        {(p) => <input {...p} type="date" required disabled={finished} min={data.start_date || project.start} max={project.end} value={data.due_date} onChange={(e) => setData('due_date', e.target.value)} />}
                    </Field>
                    <Field label="Perkiraan jam kerja (opsional)" error={errors.hours} hint="Dibagi rata ke hari kerjanya, untuk menghitung workload tim.">
                        {(p) => <input {...p} type="number" inputMode="numeric" min={1} max={2000} value={data.hours} onChange={(e) => setData('hours', e.target.value)} />}
                    </Field>
                    <Field label="Priority" error={errors.priority}>
                        {(p) => (
                            <select {...p} value={data.priority} onChange={(e) => setData('priority', e.target.value as Priority)}>
                                {Object.entries(priorities).map(([id, label]) => (
                                    <option key={id} value={id}>
                                        {label}
                                    </option>
                                ))}
                            </select>
                        )}
                    </Field>
                </div>
                {choices.length > 0 && (
                    <CheckList
                        legend="Dependency (opsional)"
                        options={choices.map((t) => [t.id, t.title, t.phase])}
                        value={data.depends_on}
                        onChange={(v) => setData('depends_on', v)}
                        error={errors.depends_on ?? Object.entries(errors).find(([key]) => key.startsWith('depends_on.'))?.[1]}
                        hint="Task ini baru bisa dimulai setelah task yang dipilih done."
                    />
                )}
                {clash && after && (
                    <div role="status" className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-lg bg-warning-soft px-3 py-2 text-xs text-warning-soft-foreground">
                        <p className="min-w-0 flex-1 basis-56">
                            Jadwalnya bentrok:  {clash.title} baru due {shortDate(clash.due)}.
                        </p>
                        {after <= project.end && <Button onClick={() => setData('start_date', after)}>Mulai {shortDate(after)}</Button>}
                    </div>
                )}
                <FormActions onCancel={onClose} busy={form.processing}>
                    {task ? 'Simpan perubahan' : 'Tambah task'}
                </FormActions>
            </form>
        </Modal>
    );
}
