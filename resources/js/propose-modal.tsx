import { useForm, usePage } from '@inertiajs/react';
import { templateNote, TemplateOptions } from './templates';
import type { Person, Project, ProjectTemplate, SharedProps } from './types';
import { Field, FormActions, Modal, MoneyInput } from './ui';

type Draft = Pick<Project, 'id' | 'name' | 'start' | 'end' | 'budget'> & { description: string | null; managerId: number; reason: string; templateId: number | null };

/** draft: proyek yang ditolak atau ditarik, untuk diperbaiki dan diajukan lagi. templateId: template yang sudah dipilih di halaman Template. */
export function ProposeModal({ managers, picksManager, draft, templates, templateId, onClose }: { managers: Person[]; picksManager: boolean; draft?: Draft; templates: ProjectTemplate[]; templateId?: number; onClose: () => void }) {
    const { today } = usePage<SharedProps>().props;
    const initial = templates.find((t) => t.id === (draft?.templateId ?? templateId));
    const form = useForm({
        name: draft?.name ?? '',
        description: draft?.description ?? '',
        start_date: draft?.start ?? '',
        end_date: draft?.end ?? '',
        budget: draft ? String(draft.budget) : '',
        manager_id: managers.some((m) => m.id === draft?.managerId) ? String(draft!.managerId) : '',
        reason: draft?.reason ?? '',
        template_id: String(initial?.id ?? ''),
    });
    const { data, setData, errors } = form;
    const template = templates.find((t) => String(t.id) === data.template_id);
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
                <Field label="Template (opsional)" error={errors.template_id} hint={template ? `${templateNote(template)} Dibuat otomatis setelah disetujui, jadwalnya mengikuti tanggal di bawah.` : 'Tugas, rincian anggaran, dan risiko terisi otomatis setelah disetujui.'}>
                    {(p) => (
                        <select {...p} value={data.template_id} onChange={(e) => setData('template_id', e.target.value)}>
                            <option value="">Tanpa template</option>
                            <TemplateOptions templates={templates} />
                        </select>
                    )}
                </Field>
                <Field label="Deskripsi singkat" error={errors.description}>
                    {(p) => <textarea {...p} rows={2} maxLength={2000} value={data.description} onChange={(e) => setData('description', e.target.value)} />}
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Tanggal mulai" error={errors.start_date}>
                        {(p) => <input {...p} type="date" required value={data.start_date} onChange={(e) => setData('start_date', e.target.value)} />}
                    </Field>
                    <Field label="Tenggat" error={errors.end_date}>
                        {(p) => <input {...p} type="date" required min={data.start_date > today ? data.start_date : today} value={data.end_date} onChange={(e) => setData('end_date', e.target.value)} />}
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
