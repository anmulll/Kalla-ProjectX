import { useForm } from '@inertiajs/react';
import type { Person, Project } from './types';
import { Field, FormActions, Modal, MoneyInput } from './ui';

type Draft = Pick<Project, 'id' | 'name' | 'start' | 'end' | 'budget'> & { description: string | null; managerId: number; reason: string };

/** draft: proyek yang ditolak atau ditarik, untuk diperbaiki dan diajukan lagi. */
export function ProposeModal({ managers, picksManager, draft, onClose }: { managers: Person[]; picksManager: boolean; draft?: Draft; onClose: () => void }) {
    const form = useForm({
        name: draft?.name ?? '',
        description: draft?.description ?? '',
        start_date: draft?.start ?? '',
        end_date: draft?.end ?? '',
        budget: draft ? String(draft.budget) : '',
        manager_id: managers.some((m) => m.id === draft?.managerId) ? String(draft!.managerId) : '',
        reason: draft?.reason ?? '',
    });
    const { data, setData, errors } = form;
    return (
        <Modal title={draft ? 'Perbaiki dan ajukan ulang' : 'Ajukan proyek baru'} onClose={onClose}>
            <form
                className="space-y-4"
                onSubmit={(e) => {
                    e.preventDefault();
                    form.post(draft ? `/proyek/${draft.id}/ajukan-ulang` : '/proyek', { onSuccess: onClose });
                }}
            >
                <Field label="Nama proyek" error={errors.name}>
                    {(p) => <input {...p} required maxLength={255} value={data.name} onChange={(e) => setData('name', e.target.value)} />}
                </Field>
                <Field label="Deskripsi singkat" error={errors.description}>
                    {(p) => <textarea {...p} rows={2} maxLength={2000} value={data.description} onChange={(e) => setData('description', e.target.value)} />}
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Tanggal mulai" error={errors.start_date}>
                        {(p) => <input {...p} type="date" required value={data.start_date} onChange={(e) => setData('start_date', e.target.value)} />}
                    </Field>
                    <Field label="Tenggat" error={errors.end_date}>
                        {(p) => <input {...p} type="date" required min={data.start_date} value={data.end_date} onChange={(e) => setData('end_date', e.target.value)} />}
                    </Field>
                </div>
                <Field label="Anggaran" error={errors.budget}>
                    {(p) => <MoneyInput {...p} required value={data.budget} onValue={(v) => setData('budget', v)} />}
                </Field>
                {picksManager && (
                    <Field label="Manajer proyek" error={errors.manager_id}>
                        {(p) => (
                            <select {...p} required value={data.manager_id} onChange={(e) => setData('manager_id', e.target.value)}>
                                <option value="">Pilih manajer</option>
                                {managers.map((m) => (
                                    <option key={m.id} value={m.id}>
                                        {m.name}
                                    </option>
                                ))}
                            </select>
                        )}
                    </Field>
                )}
                <Field label="Alasan pengajuan" error={errors.reason} hint={picksManager ? 'Dibaca Direksi saat memutuskan.' : 'Dibaca Kepala Unit, lalu Direksi, saat memutuskan.'}>
                    {(p) => <textarea {...p} rows={3} required maxLength={1000} value={data.reason} onChange={(e) => setData('reason', e.target.value)} />}
                </Field>
                <FormActions onCancel={onClose} busy={form.processing}>
                    {picksManager ? 'Ajukan ke Direksi' : 'Ajukan ke Kepala Unit'}
                </FormActions>
            </form>
        </Modal>
    );
}
