import { Head, router, useForm, usePage } from '@inertiajs/react';
import { Check, Circle, Download, FileText, Users, X } from 'lucide-react';
import { useState } from 'react';
import { DOCUMENTS, FileDrop } from '../files';
import { date } from '../format';
import { DocumentItem, NavPill, type Document } from '../project-parts';
import type { Member, Person, SharedProps, Unit } from '../types';
import { Avatar, Badge, Button, buttonClass, Card, ConfirmButton, Empty, Field, MoneyInput, PageHeader } from '../ui';

type DraftTask = { id: number; phase: string; title: string; start: string; due: string; assigneeId: number; fits: boolean; others: number };
type Props = {
    project: { id: number; name: string; description: string | null; unitId: number | null; start: string; end: string; budget: number; manager: string; managerId: number; missing: string[] };
    team: Member[];
    candidates: Person[];
    documents: Document[];
    tasks: DraftTask[];
    units: Unit[];
    canEdit: boolean;
    /** Hanya terisi untuk Kepala ICT. */
    managers: Person[];
    returned: { note: string | null; decider: string | null } | null;
};

/** Lima tugas sekaligus sudah dianggap kelebihan beban, sama dengan di halaman Tugas. */
const OVERLOAD = 5;
const FILES = [
    ['PRD', 'Wajib. Formulir dan tugasnya dibaca dari sini.', '.docx'],
    ['SRS', 'Boleh menyusul sebelum proyek berjalan.', DOCUMENTS],
    ['Arsitektur', 'Boleh menyusul sebelum proyek berjalan.', DOCUMENTS],
] as const;

export default function ProjectDraft({ project, team, candidates, documents, tasks, units, canEdit, managers, returned }: Props) {
    const url = `/proyek/${project.id}`;
    const errors = usePage<SharedProps>().props.errors as Record<string, string>;
    const hasPrd = documents.some((d) => d.kind === 'PRD');
    const filled = !project.missing.length && project.budget > 0;
    const checks: [string, boolean][] = [
        ['Tim sudah diundang', team.length > 1],
        ['PRD diunggah', hasPrd],
        ['Isian proyek lengkap', filled],
        ['Tugas sudah dibagikan', tasks.length > 0],
    ];

    return (
        <>
            <Head title={`Draf ${project.name}`} />
            <PageHeader title={project.name} scope="Draf pengajuan">
                Manajer: {project.manager}. Lengkapi berurutan, lalu ajukan ke Kepala ICT.
            </PageHeader>
            <div className="mb-4 flex flex-wrap gap-2">
                <NavPill href="/proyek">Semua proyek</NavPill>
                {managers.length > 0 && (
                    <select className="control w-auto" aria-label="Manajer proyek" value={project.managerId} onChange={(e) => router.patch(`${url}/manajer`, { manager_id: e.target.value }, { preserveScroll: true })}>
                        {managers.map((m) => (
                            <option key={m.id} value={m.id}>
                                Manajer: {m.name}
                            </option>
                        ))}
                    </select>
                )}
            </div>
            {returned && (
                <p role="alert" className="mb-4 rounded-lg bg-warning-soft px-4 py-3 text-warning-soft-foreground">
                    Dikembalikan {returned.decider}: {returned.note ?? 'tanpa catatan.'}
                    <span className="block">Perbaiki, lalu ajukan lagi.</span>
                </p>
            )}
            {!canEdit && <p className="mb-4 rounded-lg bg-secondary px-4 py-3 text-secondary-foreground">Draf ini dilengkapi oleh {project.manager}.</p>}
            {errors.file && (
                <p role="alert" className="mb-4 rounded-lg bg-destructive-soft px-4 py-3 text-destructive-soft-foreground">
                    {errors.file}
                </p>
            )}

            <div className="grid items-start gap-4 lg:grid-cols-2">
                <Team url={url} team={team} candidates={candidates} canEdit={canEdit} managerId={project.managerId} />
                <Card title="Berkas" note="PRD, SRS, dan arsitektur sistem" action={canEdit && <a href="/proyek/templat-prd" className={buttonClass({})}><Download /> Templat PRD</a>} flush>
                    <ul>
                        {FILES.map(([kind, hint, accept]) => {
                            const found = documents.filter((d) => d.kind === kind);
                            return (
                                <li key={kind} className="border-t border-border-faint px-5 py-3 sm:px-6">
                                    <p className="font-medium">{kind}</p>
                                    <p className="mb-2 text-xs text-caption-foreground">{hint}</p>
                                    {found.length > 0 && (
                                        <ul className="mb-2">
                                            {found.map((d) => (
                                                <DocumentItem key={d.id} document={d} />
                                            ))}
                                        </ul>
                                    )}
                                    {canEdit && (
                                        <FileDrop
                                            accept={accept}
                                            megabytes={5}
                                            label={`Unggah ${kind}`}
                                            onPick={([file]) => file && router.post(kind === 'PRD' ? `${url}/draf/prd` : `${url}/dokumen`, { file, name: kind, kind }, { preserveScroll: true, forceFormData: true })}
                                        />
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                </Card>
            </div>

            <div className="mt-4 grid gap-4">
                {/* key: isian dibuat ulang setelah PRD dibaca atau disimpan. */}
                <Details key={JSON.stringify(project)} project={project} units={units} canEdit={canEdit} />
                <Tasks url={url} tasks={tasks} team={team} canEdit={canEdit} />
                <Submit url={url} checks={checks} ready={hasPrd && filled && tasks.length > 0} canEdit={canEdit} />
            </div>
        </>
    );
}

function Team({ url, team, candidates, canEdit, managerId }: { url: string; team: Member[]; candidates: Person[]; canEdit: boolean; managerId: number }) {
    const form = useForm({ user_id: '', duty: '' });
    return (
        <Card title="Tim" note={`${team.length} orang`} flush>
            <ul>
                {team.map((m) => (
                    <li key={m.id} className="flex items-center gap-3 border-t border-border-faint px-5 py-2.5 sm:px-6">
                        <Avatar name={m.name} />
                        <div className="min-w-0 flex-1">
                            <p className="truncate font-medium">{m.name}</p>
                            <p className="text-xs text-caption-foreground">{m.duty ?? m.role}</p>
                        </div>
                        {canEdit && m.id !== managerId && (
                            <ConfirmButton variant="ghost" icon aria-label={`Keluarkan ${m.name}`} url={`${url}/tim/${m.id}`} title="Keluarkan dari tim?" body={`${m.name} tidak lagi ikut proyek ini.`} confirm="Keluarkan">
                                <X />
                            </ConfirmButton>
                        )}
                    </li>
                ))}
            </ul>
            {canEdit && (
                <form
                    className="grid gap-3 border-t border-border-faint px-5 py-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end sm:px-6"
                    onSubmit={(e) => {
                        e.preventDefault();
                        form.post(`${url}/tim`, { preserveScroll: true, onSuccess: () => form.reset() });
                    }}
                >
                    <Field label="Undang anggota" error={form.errors.user_id}>
                        {(p) => (
                            <select {...p} required value={form.data.user_id} onChange={(e) => form.setData('user_id', e.target.value)}>
                                <option value="">Pilih orang</option>
                                {candidates.map((c) => (
                                    <option key={c.id} value={c.id}>
                                        {c.name}
                                    </option>
                                ))}
                            </select>
                        )}
                    </Field>
                    <Field label="Peran di proyek" error={form.errors.duty}>
                        {(p) => <input {...p} maxLength={60} placeholder="Misalnya Pengembang" value={form.data.duty} onChange={(e) => form.setData('duty', e.target.value)} />}
                    </Field>
                    <Button type="submit" variant="outline" disabled={form.processing}>
                        <Users /> Undang
                    </Button>
                </form>
            )}
        </Card>
    );
}

function Details({ project, units, canEdit }: { project: Props['project']; units: Unit[]; canEdit: boolean }) {
    const missing = (key: string) => project.missing.includes(key);
    const form = useForm({
        name: project.name,
        description: project.description ?? '',
        unit_id: String(project.unitId ?? 0),
        start_date: missing('start_date') ? '' : project.start,
        end_date: missing('end_date') ? '' : project.end,
        budget: missing('budget') || !project.budget ? '' : String(project.budget),
    });
    const { data, setData, errors } = form;
    const hint = (key: string) => (missing(key) ? 'Belum terisi. Lengkapi sendiri.' : undefined);
    return (
        <Card title="Isian proyek" note="terisi dari PRD, periksa sebelum disimpan">
            <form
                onSubmit={(e) => {
                    e.preventDefault();
                    form.put(`/proyek/${project.id}/draf`, { preserveScroll: true });
                }}
            >
                <fieldset disabled={!canEdit} className="grid gap-4 md:grid-cols-2">
                    <Field label="Nama proyek" error={errors.name}>
                        {(p) => <input {...p} required maxLength={255} value={data.name} onChange={(e) => setData('name', e.target.value)} />}
                    </Field>
                    <Field label="Unit pengguna" error={errors.unit_id}>
                        {(p) => (
                            <select {...p} value={data.unit_id} onChange={(e) => setData('unit_id', e.target.value)}>
                                <option value="0">Semua unit</option>
                                {units.map((u) => (
                                    <option key={u.id} value={u.id}>
                                        {u.name}
                                    </option>
                                ))}
                            </select>
                        )}
                    </Field>
                    <div className="md:col-span-2">
                        <Field label="Deskripsi singkat" error={errors.description} hint={hint('description')}>
                            {(p) => <textarea {...p} rows={2} maxLength={2000} value={data.description} onChange={(e) => setData('description', e.target.value)} />}
                        </Field>
                    </div>
                    <Field label="Tanggal mulai" error={errors.start_date} hint={hint('start_date')}>
                        {(p) => <input {...p} type="date" required value={data.start_date} onChange={(e) => setData('start_date', e.target.value)} />}
                    </Field>
                    <Field label="Tenggat" error={errors.end_date} hint={hint('end_date')}>
                        {(p) => <input {...p} type="date" required value={data.end_date} onChange={(e) => setData('end_date', e.target.value)} />}
                    </Field>
                    <Field label="Anggaran" error={errors.budget} hint={hint('budget')}>
                        {(p) => <MoneyInput {...p} required value={data.budget} onValue={(v) => setData('budget', v)} />}
                    </Field>
                    {canEdit && (
                        <div className="flex items-end justify-end">
                            <Button type="submit" variant="outline" disabled={form.processing}>
                                Simpan isian
                            </Button>
                        </div>
                    )}
                </fieldset>
            </form>
        </Card>
    );
}

function Tasks({ url, tasks, team, canEdit }: { url: string; tasks: DraftTask[]; team: Member[]; canEdit: boolean }) {
    const [busy, setBusy] = useState(false);
    return (
        <Card
            title="Tugas dan pembagiannya"
            note={tasks.length > 0 && `${tasks.length} tugas`}
            action={
                canEdit &&
                tasks.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                        <NavPill href={`/tugas/proyek/${url.split('/').pop()}`}>Ubah rincian tugas</NavPill>
                        <Button disabled={busy} onClick={() => router.post(`${url}/usulkan-pembagian`, {}, { preserveScroll: true, onStart: () => setBusy(true), onFinish: () => setBusy(false) })}>
                            <Users /> Usulkan pembagian
                        </Button>
                    </div>
                )
            }
            flush
        >
            {tasks.length ? (
                <ul>
                    {tasks.map((t) => (
                        <li key={t.id} className="grid gap-x-5 gap-y-2 border-t border-border-faint px-5 py-3 sm:px-6 md:grid-cols-[minmax(0,1fr)_13rem_15rem] md:items-center">
                            <div className="min-w-0">
                                <p className="font-medium break-words">{t.title}</p>
                                <p className="text-xs text-caption-foreground tabular-nums">
                                    {t.phase}, {date(t.start)} sampai {date(t.due)}
                                </p>
                            </div>
                            <select
                                className="control"
                                aria-label={`Penanggung jawab ${t.title}`}
                                disabled={!canEdit}
                                value={t.assigneeId}
                                onChange={(e) => router.patch(`${url}/draf/pembagian`, { task_id: t.id, assignee_id: e.target.value }, { preserveScroll: true })}
                            >
                                {team.map((m) => (
                                    <option key={m.id} value={m.id}>
                                        {m.name}
                                    </option>
                                ))}
                            </select>
                            <p className="flex flex-wrap items-center gap-2 text-xs text-caption-foreground">
                                {t.fits && <Badge tone="success">Peran cocok</Badge>}
                                {t.others + 1 >= OVERLOAD && <Badge tone="danger">Kelebihan beban</Badge>}
                                <span>{t.others ? `${t.others} tugas lain di rentang ini` : 'tidak ada tugas lain di rentang ini'}</span>
                            </p>
                        </li>
                    ))}
                </ul>
            ) : (
                <div className="border-t border-border-faint">
                    <Empty icon={FileText} title="Belum ada tugas">
                        Unggah PRD, maka tugasnya disusun dan dibagikan otomatis.
                    </Empty>
                </div>
            )}
        </Card>
    );
}

function Submit({ url, checks, ready, canEdit }: { url: string; checks: [string, boolean][]; ready: boolean; canEdit: boolean }) {
    const form = useForm({ reason: '' });
    return (
        <Card title="Ajukan">
            <ul className="mb-4 flex flex-wrap gap-x-6 gap-y-1">
                {checks.map(([label, done]) => (
                    <li key={label} className="flex items-center gap-2">
                        {done ? <Check aria-hidden className="size-4 text-primary-icon" /> : <Circle aria-hidden className="size-4 text-caption-foreground" />}
                        {label}
                        <span className="sr-only">{done ? ', sudah' : ', belum'}</span>
                    </li>
                ))}
            </ul>
            {canEdit && (
                <form
                    onSubmit={(e) => {
                        e.preventDefault();
                        form.post(`${url}/draf/kirim`);
                    }}
                >
                    <Field label="Alasan pengajuan" error={form.errors.reason} hint="Dibaca Kepala ICT saat memutuskan.">
                        {(p) => <textarea {...p} rows={2} required maxLength={1000} value={form.data.reason} onChange={(e) => form.setData('reason', e.target.value)} />}
                    </Field>
                    <div className="mt-3 flex justify-end">
                        <Button type="submit" variant="primary" disabled={!ready || form.processing}>
                            Ajukan ke Kepala ICT
                        </Button>
                    </div>
                </form>
            )}
        </Card>
    );
}
