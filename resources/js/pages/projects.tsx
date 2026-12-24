import { Head, Link, useForm, usePage } from '@inertiajs/react';
import clsx from 'clsx';
import { FolderKanban, Plus, SearchX } from 'lucide-react';
import { useState } from 'react';
import { date, rupiahShort } from '../format';
import type { Person, Project, SharedProps } from '../types';
import { Badge, Button, Card, Empty, Field, FormActions, Modal, MoneyInput, PageHeader, Progress, projectState } from '../ui';

const CONDITIONS: Record<string, [string, (p: Project) => boolean]> = {
    '': ['Semua kondisi', () => true],
    berjalan: ['Berjalan', (p) => p.status === 'berjalan'],
    terlambat: ['Terlambat', (p) => p.condition === 'terlambat'],
    berisiko: ['Berisiko', (p) => p.condition === 'berisiko'],
    sesuai: ['Sesuai jadwal', (p) => p.condition === 'sesuai'],
    anggaran: ['Melebihi anggaran', (p) => p.overBudget && p.status === 'berjalan'],
    diajukan: ['Menunggu persetujuan', (p) => p.status === 'diajukan'],
    selesai: ['Selesai', (p) => p.status === 'selesai'],
    ditolak: ['Ditolak', (p) => p.status === 'ditolak'],
};

export default function Projects({ projects, managers }: { projects: Project[]; managers: Person[] }) {
    const { url, props } = usePage<SharedProps>();
    const asked = new URLSearchParams(url.split('?')[1]).get('kondisi') ?? '';
    const [condition, setCondition] = useState(asked in CONDITIONS ? asked : '');
    const [unit, setUnit] = useState('');
    const [proposing, setProposing] = useState(false);

    const units = [...new Set(projects.map((p) => p.unit))].sort();
    const shown = projects.filter((p) => CONDITIONS[condition][1](p) && (!unit || p.unit === unit));

    return (
        <>
            <Head title="Proyek" />
            <PageHeader
                title="Proyek"
                actions={
                    props.user!.canPropose && (
                        <Button variant="primary" onClick={() => setProposing(true)}>
                            <Plus /> Ajukan proyek
                        </Button>
                    )
                }
            >
                {shown.length} dari {projects.length} proyek
            </PageHeader>

            <div className="mb-4 flex flex-wrap gap-3">
                <select aria-label="Saring menurut kondisi" className="control w-auto!" value={condition} onChange={(e) => setCondition(e.target.value)}>
                    {Object.entries(CONDITIONS).map(([key, [label]]) => (
                        <option key={key} value={key}>
                            {label}
                        </option>
                    ))}
                </select>
                {units.length > 1 && (
                    <select aria-label="Saring menurut unit bisnis" className="control w-auto!" value={unit} onChange={(e) => setUnit(e.target.value)}>
                        <option value="">Semua unit bisnis</option>
                        {units.map((u) => (
                            <option key={u}>{u}</option>
                        ))}
                    </select>
                )}
            </div>

            <Card flush>
                {shown.length ? (
                    <ul>
                        {shown.map((p) => {
                            const state = projectState(p);
                            return (
                                <li key={p.id} className="border-t border-border-faint first:border-t-0">
                                    <Link href={`/proyek/${p.id}`} className="grid gap-x-6 gap-y-2 px-5 py-4 transition-colors hover:bg-secondary sm:px-6 md:grid-cols-[minmax(0,2fr)_12rem_9rem_minmax(0,1.2fr)] md:items-center">
                                        <span className="min-w-0">
                                            <span className="block font-semibold">{p.name}</span>
                                            <span className="block text-xs text-caption-foreground">
                                                {p.unit}, {p.manager}
                                            </span>
                                        </span>
                                        <span>
                                            <Badge tone={state.tone}>{state.label}</Badge>
                                        </span>
                                        <span className="flex items-center gap-3">
                                            <Progress value={p.progress} label={`Progres ${p.name}`} className="flex-1" />
                                            <span className="w-9 text-right text-xs tabular-nums">{p.progress}%</span>
                                        </span>
                                        <span className="text-xs text-caption-foreground tabular-nums md:text-right">
                                            <span className="block">
                                                {date(p.start)} – {date(p.end)}
                                            </span>
                                            <span className={clsx('block', p.overBudget && 'font-semibold text-destructive-text')}>
                                                {rupiahShort(p.spent)} dari {rupiahShort(p.budget)}
                                            </span>
                                        </span>
                                    </Link>
                                </li>
                            );
                        })}
                    </ul>
                ) : projects.length ? (
                    <Empty
                        icon={SearchX}
                        title="Tidak ada proyek yang cocok"
                        action={
                            <Button
                                onClick={() => {
                                    setCondition('');
                                    setUnit('');
                                }}
                            >
                                Hapus saringan
                            </Button>
                        }
                    >
                        Coba kondisi atau unit bisnis lain.
                    </Empty>
                ) : (
                    <Empty icon={FolderKanban} title="Belum ada proyek">
                        Proyek yang Anda ikuti akan muncul di sini.
                    </Empty>
                )}
            </Card>

            {proposing && <ProposeModal managers={managers} picksManager={props.user!.role === 'kepala_unit'} onClose={() => setProposing(false)} />}
        </>
    );
}

function ProposeModal({ managers, picksManager, onClose }: { managers: Person[]; picksManager: boolean; onClose: () => void }) {
    const form = useForm({ name: '', description: '', start_date: '', end_date: '', budget: '', manager_id: '', reason: '' });
    const { data, setData, errors } = form;
    return (
        <Modal title="Ajukan proyek baru" onClose={onClose}>
            <form
                className="space-y-4"
                onSubmit={(e) => {
                    e.preventDefault();
                    form.post('/proyek');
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
                <Field label="Alasan pengajuan" error={errors.reason} hint="Dibaca Direksi saat memutuskan.">
                    {(p) => <textarea {...p} rows={3} required maxLength={1000} value={data.reason} onChange={(e) => setData('reason', e.target.value)} />}
                </Field>
                <FormActions onCancel={onClose} busy={form.processing}>
                    Ajukan ke Direksi
                </FormActions>
            </form>
        </Modal>
    );
}
