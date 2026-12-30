import { Head, router, useForm, usePage } from '@inertiajs/react';
import { Check, Circle, Download, FileText, Trash2, TriangleAlert, Users, X } from 'lucide-react';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { DOCUMENTS, FileDrop } from '../files';
import { date } from '../format';
import { DocumentItem, NavPill, SuggestButton, type Document } from '../project-parts';
import type { Member, Person, SharedProps, Unit } from '../types';
import { Avatar, Badge, Button, buttonClass, Card, ConfirmButton, Empty, Field, Modal, MoneyInput, PageHeader } from '../ui';

type DraftTask = { id: number; phase: string; title: string; start: string; due: string; assigneeId: number; fits: boolean; others: number };
type Props = {
    project: { id: number; name: string; description: string | null; unitId: number | null; start: string; end: string; budget: number; manager: string; managerId: number; missing: string[] };
    team: Member[];
    candidates: Person[];
    documents: Document[];
    /** null bila belum ada PRD Word. */
    prdReport: { read: string[]; problems: string[] } | null;
    tasks: DraftTask[];
    units: Unit[];
    canEdit: boolean;
    canDelete: boolean;
    /** Hanya terisi untuk Kepala ICT. */
    managers: Person[];
    returned: { note: string | null; decider: string | null } | null;
};

/** Lima tugas sekaligus sudah dianggap kelebihan beban, sama dengan di halaman Tugas. */
const OVERLOAD = 5;
const FILES = [
    ['PRD', 'Wajib. Form dan task-nya di-generate dari sini.', '.docx'],
    ['SRS', 'Boleh menyusul sebelum project in progress.', DOCUMENTS],
    ['Arsitektur', 'Boleh menyusul sebelum project in progress.', DOCUMENTS],
] as const;

export default function ProjectDraft({ project, team, candidates, documents, prdReport, tasks, units, canEdit, canDelete, managers, returned }: Props) {
    // Isian yang sedang diketik, ikut dikirim saat mengajukan.
    const details = useRef<Fields>(null);
    const [replacement, setReplacement] = useState<File | null>(null);
    const [uploading, setUploading] = useState(false);
    const url = `/proyek/${project.id}`;
    const errors = usePage<SharedProps>().props.errors as Record<string, string>;
    const hasPrd = documents.some((d) => d.kind === 'PRD');
    const filled = !project.missing.length && project.budget > 0;
    const upload = (kind: string, file: File) =>
        router.post(kind === 'PRD' ? `${url}/draf/prd` : `${url}/dokumen`, { file, name: kind, kind }, { preserveScroll: true, forceFormData: true, onStart: () => setUploading(true), onFinish: () => setUploading(false), onSuccess: () => setReplacement(null), onError: () => setReplacement(null) });
    const checks: [string, boolean][] = [
        ['Tim sudah di-invite', team.length > 1],
        ['PRD sudah di-upload', hasPrd],
        ['Data project lengkap', filled],
        ['Task sudah di-assign', tasks.length > 0],
    ];

    return (
        <>
            <Head title={`Draft ${project.name}`} />
            <PageHeader title={project.name} scope="Draft request">
                PM:  {project.manager}. Lengkapi berurutan, lalu submit ke Kepala ICT.
            </PageHeader>
            <div className="mb-4 flex flex-wrap gap-2">
                <NavPill href="/proyek">Semua project</NavPill>
                {managers.length > 0 && (
                    <select className="control w-auto" aria-label="Project Manager" value={project.managerId} onChange={(e) => router.patch(`${url}/manajer`, { manager_id: e.target.value }, { preserveScroll: true })}>
                        {managers.map((m) => (
                            <option key={m.id} value={m.id}>
                                PM:  {m.name}
                            </option>
                        ))}
                    </select>
                )}
                {canDelete && (
                    <ConfirmButton url={`${url}/draf`} title="Hapus draft?" body={`"${project.name}" beserta file dan task-nya akan dihapus permanen.`} confirm="Hapus draft">
                        <Trash2 /> Hapus draft
                    </ConfirmButton>
                )}
            </div>
            {returned && (
                <p role="alert" className="mb-4 rounded-lg bg-warning-soft px-4 py-3 text-warning-soft-foreground">
                    Perlu revisi {returned.decider}: {returned.note ?? 'tanpa catatan.'}
                    <span className="block">Perbaiki, lalu submit lagi.</span>
                </p>
            )}
            {!canEdit && <p className="mb-4 rounded-lg bg-secondary px-4 py-3 text-secondary-foreground">Draft ini dilengkapi oleh  {project.manager}.</p>}
            {errors.file && (
                <p role="alert" className="mb-4 rounded-lg bg-destructive-soft px-4 py-3 text-destructive-soft-foreground">
                    {errors.file}
                </p>
            )}

            <div className="grid items-start gap-4 lg:grid-cols-2">
                <Team url={url} team={team} candidates={candidates} canEdit={canEdit} managerId={project.managerId} />
                <Card title="File" note="PRD, SRS, dan arsitektur sistem" action={canEdit && <a href="/proyek/templat-prd" className={buttonClass({})}><Download /> Template PRD</a>} flush>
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
                                    {kind === 'PRD' && prdReport && (
                                        <div role="status" className="mb-2 rounded-lg bg-secondary px-3 py-2 text-xs">
                                            <p className="font-medium">Hasil baca PRD</p>
                                            <p className="text-secondary-foreground">Terbaca: {prdReport.read.join(', ') || 'tidak ada'}.</p>
                                            {prdReport.problems.length > 0 && (
                                                <ul className="mt-1 text-secondary-foreground">
                                                    {prdReport.problems.map((problem) => (
                                                        <li key={problem} className="flex gap-1.5">
                                                            <TriangleAlert aria-hidden className="mt-0.5 size-3.5 shrink-0 text-warning-soft-foreground" />
                                                            <span className="min-w-0 break-words">{problem}</span>
                                                        </li>
                                                    ))}
                                                </ul>
                                            )}
                                        </div>
                                    )}
                                    {canEdit && (
                                        <FileDrop
                                            accept={accept}
                                            megabytes={5}
                                            label={`Upload ${kind}`}
                                            disabled={uploading}
                                            onPick={([file]) => file && (kind === 'PRD' && (tasks.length > 0 || filled) ? setReplacement(file) : upload(kind, file))}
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
                <Details key={JSON.stringify(project)} latest={details} project={project} units={units} canEdit={canEdit} />
                <Tasks url={url} tasks={tasks} team={team} canEdit={canEdit} />
                <Submit url={url} details={details} checks={checks} ready={hasPrd && filled && tasks.length > 0} canEdit={canEdit} />
            </div>
            {replacement && (
                <Modal title="Generate ulang dari PRD?" onClose={() => setReplacement(null)}>
                    <p className="mb-4 text-caption-foreground">Data project,  {tasks.length} task, dan assignment yang sudah ada akan diganti dengan isi "{replacement.name}". Nama project tetap.</p>
                    <div className="flex justify-end gap-2">
                        <Button onClick={() => setReplacement(null)}>Batal</Button>
                        <Button variant="primary" disabled={uploading} onClick={() => upload('PRD', replacement)}>
                            Ganti
                        </Button>
                    </div>
                </Modal>
            )}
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
                            <ConfirmButton variant="ghost" icon aria-label={`Remove ${m.name}`} url={`${url}/tim/${m.id}`} title="Remove dari tim?" body={`${m.name} tidak lagi ikut project ini.`} confirm="Remove">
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
                    <Field label="Invite member" error={form.errors.user_id}>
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
                    <Field label="Role di project" error={form.errors.duty}>
                        {(p) => <input {...p} maxLength={60} placeholder="Misalnya Developer" value={form.data.duty} onChange={(e) => form.setData('duty', e.target.value)} />}
                    </Field>
                    <Button type="submit" variant="outline" disabled={form.processing}>
                        <Users /> Invite
                    </Button>
                </form>
            )}
        </Card>
    );
}

type Fields = { name: string; description: string; unit_id: string; start_date: string; end_date: string; budget: string };

function Details({ latest, project, units, canEdit }: { latest: RefObject<Fields | null>; project: Props['project']; units: Unit[]; canEdit: boolean }) {
    const missing = (key: string) => project.missing.includes(key);
    const form = useForm<Fields>({
        name: project.name,
        description: project.description ?? '',
        unit_id: String(project.unitId ?? 0),
        start_date: missing('start_date') ? '' : project.start,
        end_date: missing('end_date') ? '' : project.end,
        budget: missing('budget') || !project.budget ? '' : String(project.budget),
    });
    const { data, setData, errors } = form;
    useEffect(() => {
        latest.current = data;
    }, [data, latest]);
    const hint = (key: string) => (missing(key) ? 'Belum terisi. Lengkapi manual.' : undefined);
    return (
        <Card title="Data project" note="terisi dari PRD, review sebelum disimpan">
            <form
                onSubmit={(e) => {
                    e.preventDefault();
                    form.put(`/proyek/${project.id}/draf`, { preserveScroll: true });
                }}
            >
                <fieldset disabled={!canEdit} className="grid gap-4 md:grid-cols-2">
                    <Field label="Nama project" error={errors.name}>
                        {(p) => <input {...p} required maxLength={255} value={data.name} onChange={(e) => setData('name', e.target.value)} />}
                    </Field>
                    <Field label="Unit user" error={errors.unit_id}>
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
                    <Field label="Deadline" error={errors.end_date} hint={hint('end_date')}>
                        {(p) => <input {...p} type="date" required value={data.end_date} onChange={(e) => setData('end_date', e.target.value)} />}
                    </Field>
                    <Field label="Budget" error={errors.budget} hint={hint('budget')}>
                        {(p) => <MoneyInput {...p} required value={data.budget} onValue={(v) => setData('budget', v)} />}
                    </Field>
                    {canEdit && (
                        <div className="flex items-end justify-end">
                            <Button type="submit" variant="outline" disabled={form.processing}>
                                Simpan data
                            </Button>
                        </div>
                    )}
                </fieldset>
            </form>
        </Card>
    );
}

function Tasks({ url, tasks, team, canEdit }: { url: string; tasks: DraftTask[]; team: Member[]; canEdit: boolean }) {
    const taskUrl = `/tugas/proyek/${url.split('/').pop()}`;
    return (
        <Card
            title="Task dan assignment"
            note={tasks.length > 0 && `${tasks.length} task`}
            action={
                canEdit && (
                    <div className="flex flex-wrap gap-2">
                        <NavPill href={taskUrl}>{tasks.length ? 'Edit detail task' : 'Tambah task manual'}</NavPill>
                        {tasks.length > 0 && <SuggestButton url={url} />}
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
                                aria-label={`PIC ${t.title}`}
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
                                {t.fits && <Badge tone="success">Role cocok</Badge>}
                                {t.others + 1 >= OVERLOAD && <Badge tone="danger">Overload</Badge>}
                                <span>{t.others ? `${t.others} task lain di rentang ini` : 'tidak ada task lain di rentang ini'}</span>
                            </p>
                        </li>
                    ))}
                </ul>
            ) : (
                <div className="border-t border-border-faint">
                    <Empty icon={FileText} title="Belum ada task">
                        Upload PRD, maka task-nya di-generate dan di-assign otomatis. Bila tabelnya tidak terbaca, tambahkan manual.
                    </Empty>
                </div>
            )}
        </Card>
    );
}

function Submit({ url, details, checks, ready, canEdit }: { url: string; details: RefObject<Fields | null>; checks: [string, boolean][]; ready: boolean; canEdit: boolean }) {
    const form = useForm({ reason: '' });
    // Isian proyek yang salah ditolak di sini juga, jadi pesannya ikut ditampilkan.
    const error = Object.values(form.errors)[0];
    return (
        <Card title="Submit">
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
                        form.transform((data) => ({ ...data, ...details.current }));
                        form.post(`${url}/draf/kirim`, { preserveScroll: true });
                    }}
                >
                    <Field label="Alasan request" error={error} hint="Dibaca Kepala ICT saat approval.">
                        {(p) => <textarea {...p} rows={2} required maxLength={1000} value={form.data.reason} onChange={(e) => form.setData('reason', e.target.value)} />}
                    </Field>
                    <div className="mt-3 flex justify-end">
                        <Button type="submit" variant="primary" disabled={!ready || form.processing}>
                            Submit ke Kepala ICT
                        </Button>
                    </div>
                </form>
            )}
        </Card>
    );
}
