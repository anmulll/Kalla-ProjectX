import { useForm } from '@inertiajs/react';
import { ShieldAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Member, Project, Risk } from './types';
import { Badge, Empty, Field, FormActions, Modal, type Tone } from './ui';

const LEVELS: Record<Risk['level'], [Tone, string]> = { tinggi: ['danger', 'Risiko tinggi'], sedang: ['warning', 'Risiko sedang'], rendah: ['neutral', 'Risiko rendah'] };
const SCALE = { 1: 'Rendah', 2: 'Sedang', 3: 'Tinggi' };
const STATUSES: Record<Risk['status'], string> = { terbuka: 'Belum terjadi', terjadi: 'Sudah terjadi', ditutup: 'Ditutup' };

export const openRisks = (risks: Risk[]) => risks.filter((r) => r.status !== 'ditutup');

/** Yang sudah terjadi lebih dulu, lalu yang paling tinggi. Yang ditutup di akhir. */
export const byUrgency = (risks: Risk[]) => {
    const rank = (r: Risk) => ({ terjadi: 100, terbuka: 50, ditutup: 0 })[r.status] + r.likelihood * r.impact;
    return [...risks].sort((a, b) => rank(b) - rank(a) || a.id - b.id);
};

export function RiskItem({ risk: r, children }: { risk: Risk; children?: ReactNode }) {
    const [tone, label] = LEVELS[r.level];
    return (
        <li className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-6 gap-y-2 border-t border-border-faint px-5 py-3 sm:px-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_9rem_auto]">
            <div className="min-w-0">
                <p className="font-medium break-words">{r.title}</p>
                <p className="text-xs text-caption-foreground">{r.owner}</p>
            </div>
            <p className="col-span-2 row-start-2 max-w-[70ch] text-xs break-words whitespace-pre-line text-secondary-foreground md:col-span-1 md:col-start-2 md:row-start-1">{r.mitigation}</p>
            <div className="col-span-2 flex flex-wrap items-start gap-1.5 md:col-span-1 md:flex-col">
                {r.status === 'ditutup' ? <Badge>Ditutup</Badge> : <Badge tone={tone}>{label}</Badge>}
                <p className="text-xs text-caption-foreground">{r.status === 'terjadi' ? <span className="font-semibold text-destructive-text">Sudah terjadi</span> : r.status === 'terbuka' && `Kemungkinan ${SCALE[r.likelihood].toLowerCase()}, dampak ${SCALE[r.impact].toLowerCase()}`}</p>
            </div>
            {children && <div className="col-start-2 row-start-1 flex justify-end gap-1 md:col-start-4">{children}</div>}
        </li>
    );
}

export function NoRisks() {
    return (
        <Empty icon={ShieldAlert} title="Belum ada risiko">
            Hal yang mungkin mengganggu proyek dan cara menanganinya akan muncul di sini.
        </Empty>
    );
}

export function RiskModal({ project, members, risk, onClose }: { project: Project; members: Member[]; risk?: Risk; onClose: () => void }) {
    const form = useForm({
        title: risk?.title ?? '',
        likelihood: String(risk?.likelihood ?? ''),
        impact: String(risk?.impact ?? ''),
        owner_id: String(risk?.ownerId ?? ''),
        mitigation: risk?.mitigation ?? '',
        ...(risk && { status: risk.status }),
    });
    const { data, setData, errors } = form;
    const scale = (label: string, key: 'likelihood' | 'impact', hint: string) => (
        <Field label={label} error={errors[key]} hint={hint}>
            {(p) => (
                <select {...p} required value={data[key]} onChange={(e) => setData(key, e.target.value)}>
                    <option value="">Pilih tingkat</option>
                    {Object.entries(SCALE).map(([value, name]) => (
                        <option key={value} value={value}>
                            {name}
                        </option>
                    ))}
                </select>
            )}
        </Field>
    );
    return (
        <Modal title={risk ? 'Ubah risiko' : 'Tambah risiko'} onClose={onClose}>
            <form
                className="space-y-4"
                onSubmit={(e) => {
                    e.preventDefault();
                    const options = { preserveScroll: true, onSuccess: onClose };
                    if (risk) form.patch(`/proyek/${project.id}/risiko/${risk.id}`, options);
                    else form.post(`/proyek/${project.id}/risiko`, options);
                }}
            >
                <Field label="Apa yang mungkin terjadi" error={errors.title}>
                    {(p) => <input {...p} required maxLength={255} placeholder="Misalnya material terlambat tiba" value={data.title} onChange={(e) => setData('title', e.target.value)} />}
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                    {scale('Kemungkinan', 'likelihood', 'Seberapa mungkin terjadi.')}
                    {scale('Dampak', 'impact', 'Pengaruhnya ke jadwal atau biaya.')}
                </div>
                <Field label="Cara mencegah atau menanganinya" error={errors.mitigation}>
                    {(p) => <textarea {...p} rows={3} required maxLength={1000} value={data.mitigation} onChange={(e) => setData('mitigation', e.target.value)} />}
                </Field>
                <Field label="Penanggung jawab" error={errors.owner_id}>
                    {(p) => (
                        <select {...p} required value={data.owner_id} onChange={(e) => setData('owner_id', e.target.value)}>
                            <option value="">Pilih anggota tim</option>
                            {members.map((m) => (
                                <option key={m.id} value={m.id}>
                                    {m.name}, {m.role}
                                </option>
                            ))}
                        </select>
                    )}
                </Field>
                {risk && (
                    <Field label="Status" error={errors.status} hint="Tutup risiko bila sudah tidak mungkin terjadi atau dampaknya sudah selesai ditangani.">
                        {(p) => (
                            <select {...p} value={data.status} onChange={(e) => setData('status', e.target.value as Risk['status'])}>
                                {Object.entries(STATUSES).map(([value, name]) => (
                                    <option key={value} value={value}>
                                        {name}
                                    </option>
                                ))}
                            </select>
                        )}
                    </Field>
                )}
                <FormActions onCancel={onClose} busy={form.processing}>
                    {risk ? 'Simpan perubahan' : 'Tambah risiko'}
                </FormActions>
            </form>
        </Modal>
    );
}
