import { useForm } from '@inertiajs/react';
import type { Member, Project, Task } from './types';
import { Field, FormActions, Modal } from './ui';

/** Deskripsi hanya dikirim dari halaman tugas, karena daftar tugas tidak memuatnya. */
export function TaskModal({ project, members, phases, task, onClose }: { project: Pick<Project, 'id' | 'start' | 'end'>; members: Member[]; phases: string[]; task?: Task & { description?: string | null }; onClose: () => void }) {
    const writesDescription = !task || task.description !== undefined;
    const form = useForm<{ phase: string; title: string; assignee_id: string; start_date: string; due_date: string; description?: string }>({
        phase: task?.phase ?? '',
        title: task?.title ?? '',
        assignee_id: String(task?.assigneeId ?? ''),
        start_date: task?.start ?? '',
        due_date: task?.due ?? '',
        ...(writesDescription && { description: task?.description ?? '' }),
    });
    const { data, setData, errors } = form;
    const url = `/proyek/${project.id}/tugas`;
    return (
        <Modal title={task ? 'Ubah tugas' : 'Tambah tugas'} onClose={onClose}>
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
                    <Field label="Tahap" error={errors.phase}>
                        {(p) => (
                            <>
                                <input {...p} list="tahap" required maxLength={60} value={data.phase} onChange={(e) => setData('phase', e.target.value)} />
                                <datalist id="tahap">
                                    {phases.map((phase) => (
                                        <option key={phase} value={phase} />
                                    ))}
                                </datalist>
                            </>
                        )}
                    </Field>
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
