import { useForm, usePage } from '@inertiajs/react';
import { templateNote, TemplateOptions } from './templates';
import type { Person, Project, ProjectTemplate, SharedProps, Unit } from './types';
import { Field, FormActions, Modal, MoneyInput } from './ui';

type Draft = Pick<Project, 'id' | 'name' | 'start' | 'end' | 'budget'> & { description: string | null; managerId: number; unitId: number | null; reason: string; templateId: number | null };

/** draft: proyek yang ditolak atau ditarik, untuk diperbaiki dan diajukan lagi. templateId: template yang sudah dipilih di halaman Template. */
export function ProposeModal({ managers, units, draft, templates, templateId, onClose }: { managers: Person[]; units: Unit[]; draft?: Draft; templates: ProjectTemplate[]; templateId?: number; onClose: () => void }) {
    const { today, user } = usePage<SharedProps>().props;
    // Kepala ICT memilih manajernya, dan proyeknya tidak menunggu persetujuan.
    const decides = user!.role === 'kepala_ict';
    const initial = templates.find((t) => t.id === (draft?.templateId ?? templateId));
    const form = useForm({
        name: draft?.name ?? '',
        description: draft?.description ?? '',
        start_date: draft?.start ?? '',
        end_date: draft?.end ?? '',
        budget: draft ? String(draft.budget) : '',
        manager_id: managers.some((m) => m.id === draft?.managerId) ? String(draft!.managerId) : '',
        // 0 berarti semua unit.
        unit_id: draft ? String(draft.unitId ?? 0) : '',
        reason: draft?.reason ?? '',
        template_id: String(initial?.id ?? ''),
    });
    const { data, setData, errors } = form;
    const template = templates.find((t) => String(t.id) === data.template_id);
    return (
        <Modal title={draft ? 'Perbaiki dan ajukan ulang' : 'Draf proyek baru'} onClose={onClose}>
            <form
                className="space-y-4"
                onSubmit={(e) => {
                    e.preventDefault();
                    form.post(draft ? `/proyek/${draft.id}/ajukan-ulang` : '/proyek', { onSuccess: onClose });
                }}
            >
                {!draft && <p className="text-secondary-foreground">Buat drafnya dulu. Setelah itu undang tim, unggah PRD, periksa hasilnya, lalu ajukan.</p>}
                <Field label="Nama proyek" error={errors.name}>
                    {(p) => <input {...p} required maxLength={255} value={data.name} onChange={(e) => setData('name', e.target.value)} />}
                </Field>
                <Field label="Unit pengguna" error={errors.unit_id} hint="Unit yang akan memakai hasilnya. Orang dari unit ini bisa melihat proyek setelah disetujui.">
                    {(p) => (
                        <select {...p} required value={data.unit_id} onChange={(e) => setData('unit_id', e.target.value)}>
                            <option value="">Pilih unit</option>
                            <option value="0">Semua unit</option>
                            {units.map((u) => (
                                <option key={u.id} value={u.id}>
                                    {u.name}
                                </option>
                            ))}
                        </select>
                    )}
                </Field>
                <Field label="Template (opsional)" error={errors.template_id} hint={template ? `${templateNote(template)} Rincian anggaran dan risikonya ditambahkan setelah disetujui. Tugasnya dari PRD.` : 'Rincian anggaran dan risiko terisi otomatis setelah disetujui.'}>
                    {(p) => (
                        <select {...p} value={data.template_id} onChange={(e) => setData('template_id', e.target.value)}>
                            <option value="">Tanpa template</option>
                            <TemplateOptions templates={templates} />
                        </select>
                    )}
                </Field>
                {draft && (
                    <>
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
                    </>
                )}
                {decides && (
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
                {draft && (
                <Field label={decides ? 'Alasan' : 'Alasan pengajuan'} error={errors.reason} hint={decides ? 'Dicatat di riwayat proyek.' : 'Dibaca Kepala ICT saat memutuskan.'}>
                    {(p) => <textarea {...p} rows={3} required maxLength={1000} value={data.reason} onChange={(e) => setData('reason', e.target.value)} />}
                </Field>
                )}
                <FormActions onCancel={onClose} busy={form.processing}>
                    {!draft ? 'Buat draf' : decides ? 'Buat proyek' : 'Ajukan ke Kepala ICT'}
                </FormActions>
            </form>
        </Modal>
    );
}
