import { useForm } from '@inertiajs/react';
import { useState } from 'react';
import type { Member, Project, Task } from './types';
import { Field, FormActions, Modal } from './ui';

/** Nilai pilihan "Tahap baru". Lebih panjang dari batas 60 huruf, jadi tidak bisa sama dengan nama tahap. */
const NEW = 'baru'.repeat(16);

/** from: keputusan meeting yang dijadikan tugas. Deskripsi hanya dikirim dari halaman tugas, karena daftar tugas tidak memuatnya. */
export function TaskModal({ project, members, phases, task, from, onClose }: { project: Pick<Project, 'id' | 'start' | 'end'>; members: Member[]; phases: string[]; task?: Task & { description?: string | null }; from?: { eventId: number; decision: string }; onClose: () => void }) {
    const writesDescription = !task || task.description !== undefined;
    const form = useForm<{ phase: string; title: string; assignee_id: string; start_date: string; due_date: string; description?: string; event_id?: number; decision?: string }>({
        phase: task?.phase ?? '',
        title: task?.title ?? from?.decision ?? '',
        assignee_id: String(task?.assigneeId ?? ''),
        start_date: task?.start ?? '',
        due_date: task?.due ?? '',
        ...(from && { event_id: from.eventId, decision: from.decision }),
        ...(writesDescription && { description: task?.description ?? '' }),
    });
    const { data, setData, errors } = form;
    const url = `/proyek/${project.id}/tugas`;
    // Tahap dipilih dari yang sudah ada di proyek, atau ditulis bila baru.
    const [newPhase, setNewPhase] = useState(!phases.length);
    return (
        <Modal title={task ? 'Ubah tugas' : from ? 'Jadikan tugas' : 'Tambah tugas'} onClose={onClose}>
            <form
                className="space-y-4"
                onSubmit={(e) => {
                    e.preventDefault();
                    const options = { preserveScroll: true, onSuccess: onClose };
                    if (task) form.put(`${url}/${task.id}`, options);
                    else form.post(url, options);
                }}
            >
                <Field label="Judul tugas" error={errors.title}>
                    {(p) => <input {...p} required maxLength={255} value={data.title} onChange={(e) => setData('title', e.target.value)} />}
                </Field>
                {writesDescription && (
                    <Field label="Deskripsi (opsional)" error={errors.description}>
                        {(p) => <textarea {...p} rows={4} maxLength={3000} placeholder="Apa yang dikerjakan dan hasil yang diharapkan" value={data.description} onChange={(e) => setData('description', e.target.value)} />}
                    </Field>
                )}
                <div className="grid gap-4 sm:grid-cols-2">
                    {phases.length > 0 && (
                        <Field label="Tahap" error={newPhase ? undefined : errors.phase}>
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
                                    <option value="">Pilih tahap</option>
                                    {phases.map((phase) => (
                                        <option key={phase}>{phase}</option>
                                    ))}
                                    <option value={NEW}>Tahap baru</option>
                                </select>
                            )}
                        </Field>
                    )}
                    {newPhase && (
                        <Field label="Nama tahap baru" error={errors.phase}>
                            {(p) => <input {...p} required maxLength={60} value={data.phase} onChange={(e) => setData('phase', e.target.value)} />}
                        </Field>
                    )}
                    <div className={newPhase && phases.length ? 'sm:col-span-2' : undefined}>
                        <Field label="Penanggung jawab" error={errors.assignee_id}>
                            {(p) => (
                                <select {...p} required value={data.assignee_id} onChange={(e) => setData('assignee_id', e.target.value)}>
                                    <option value="">Pilih anggota tim</option>
                                    {members.map((m) => (
                                        <option key={m.id} value={m.id}>
                                            {m.name}, {m.role}
                                        </option>
                                    ))}
                                </select>
                            )}
                        </Field>
                    </div>
                    <Field label="Mulai" error={errors.start_date}>
                        {(p) => <input {...p} type="date" required min={project.start} max={project.end} value={data.start_date} onChange={(e) => setData('start_date', e.target.value)} />}
                    </Field>
                    <Field label="Tenggat" error={errors.due_date}>
                        {(p) => <input {...p} type="date" required min={data.start_date || project.start} max={project.end} value={data.due_date} onChange={(e) => setData('due_date', e.target.value)} />}
                    </Field>
                </div>
                <FormActions onCancel={onClose} busy={form.processing}>
                    {task ? 'Simpan perubahan' : 'Tambah tugas'}
                </FormActions>
            </form>
        </Modal>
    );
}
