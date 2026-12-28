import { useForm } from '@inertiajs/react';
import type { Project, ProjectTemplate } from './types';
import { Field, FormActions, Modal } from './ui';

export const templateNote = (t: ProjectTemplate) => `${t.tasks} tugas dalam ${t.phases.length} tahap: ${t.phases.map((p) => p.name).join(', ')}.`;

/** Pilihan template, milik unit sendiri lebih dulu. */
export function TemplateOptions({ templates }: { templates: ProjectTemplate[] }) {
    return [
        ['Unit Anda', templates.filter((t) => t.unit)] as const,
        ['Semua unit', templates.filter((t) => !t.unit)] as const,
    ].map(
        ([label, list]) =>
            list.length > 0 && (
                <optgroup key={label} label={label}>
                    {list.map((t) => (
                        <option key={t.id} value={t.id}>
                            {t.name}
                        </option>
                    ))}
                </optgroup>
            ),
    );
}

/** Mengisi proyek berjalan yang belum punya tugas. */
export function ApplyTemplateModal({ project, templates, onClose }: { project: Project; templates: ProjectTemplate[]; onClose: () => void }) {
    const form = useForm({ template_id: '' });
    const chosen = templates.find((t) => String(t.id) === form.data.template_id);
    return (
        <Modal title="Pakai template" onClose={onClose}>
            <form
                className="space-y-4"
                onSubmit={(e) => {
                    e.preventDefault();
                    form.post(`/proyek/${project.id}/pakai-template`, { preserveScroll: true, onSuccess: onClose });
                }}
            >
                <Field label="Template" error={form.errors.template_id} hint={chosen && templateNote(chosen)}>
                    {(p) => (
                        <select {...p} required value={form.data.template_id} onChange={(e) => form.setData('template_id', e.target.value)}>
                            <option value="">Pilih template</option>
                            <TemplateOptions templates={templates} />
                        </select>
                    )}
                </Field>
                <p className="text-secondary-foreground">Jadwal tugas menyesuaikan tenggat proyek. Semua tugas Anda pegang dulu sampai dibagikan. Rincian anggaran dan risiko ikut diisi bila masih kosong.</p>
                <FormActions onCancel={onClose} busy={form.processing}>
                    Buat tugas
                </FormActions>
            </form>
        </Modal>
    );
}

export function SaveTemplateModal({ project, onClose }: { project: Project; onClose: () => void }) {
    const form = useForm({ name: project.name, description: '' });
    return (
        <Modal title="Simpan sebagai template" onClose={onClose}>
            <form
                className="space-y-4"
                onSubmit={(e) => {
                    e.preventDefault();
                    form.post(`/proyek/${project.id}/template`, { preserveScroll: true, onSuccess: onClose });
                }}
            >
                <p className="text-secondary-foreground">
                    Yang disimpan: {project.tasks} tugas beserta tahap, lama, dan urutannya, pembagian anggaran, serta risiko. Orang, status, dan nilai rupiahnya tidak ikut. Template bisa dipakai semua manajer di {project.unit}.
                </p>
                <Field label="Nama template" error={form.errors.name}>
                    {(p) => <input {...p} required maxLength={255} value={form.data.name} onChange={(e) => form.setData('name', e.target.value)} />}
                </Field>
                <Field label="Untuk proyek seperti apa (opsional)" error={form.errors.description}>
                    {(p) => <textarea {...p} rows={2} maxLength={500} value={form.data.description} onChange={(e) => form.setData('description', e.target.value)} />}
                </Field>
                <FormActions onCancel={onClose} busy={form.processing}>
                    Simpan template
                </FormActions>
            </form>
        </Modal>
    );
}
