import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import clsx from 'clsx';
import { ArrowLeft, CheckCircle2, FileText, FileUp, History, Pencil, Plus, Trash2, Unlink, X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { DocumentModal } from '../document-modal';
import { DOCUMENTS, FileDrop, fileIcon } from '../files';
import { date, dateTime, daysBetween, dueIn, fileSize, shortDate } from '../format';
import { Mention, Mentioned } from '../mention';
import { DocumentItem, GRID, isLate, meetingUrl, NavPill, priorities, RIGHT, sectionUrl, taskUrl, WIDE, WIDE_RIGHT, type Document } from '../project-parts';
import { TaskModal } from '../task-modal';
import { CheckButtons, TaskStatusPicker } from '../task-status';
import type { Delay, Member, Person, SharedProps, Task, TaskChoice, TaskStatus } from '../types';
import { Avatar, Badge, Button, Card, ConfirmButton, Empty, Field, Figure, PageHeader, Progress, taskStates } from '../ui';

type Evidence = { id: number; name: string; mime: string; size: number; note: string | null; user: string; at: string; canDelete: boolean };
type Log = { id: number; type: 'status' | 'catatan' | 'bukti' | 'hapus' | 'ubah' | 'kembali' | 'terima'; status: TaskStatus | null; body: string | null; user: string; at: string };
type Item = { id: number; text: string; done: boolean };
type FullTask = Task & { description: string | null; meeting: { id: number; title: string } | null };
type Linked = { id: number; title: string; done: boolean };
type Props = {
    task: FullTask;
    project: { id: number; name: string; unit: string; manager: string; start: string; end: string; team: Member[] };
    items: Item[];
    canEditItems: boolean;
    files: Evidence[];
    logs: Log[];
    /** Yang bisa disebut dengan @ di catatan. */
    mentionable: Person[];
    documents: Document[];
    available: { id: number; name: string }[];
    kinds: string[];
    phaseTasks: Task[];
    phases: string[];
    /** Tugas yang ditunggu tugas ini, dan yang menunggunya. */
    before: Linked[];
    after: Linked[];
    forecast: Delay | null;
    others: TaskChoice[];
    canManage: boolean;
};

/** Satu tugas: /tugas/7. Grid dan urutannya sama dengan halaman proyek. */
export default function TaskPage({ task, project, items, canEditItems, files, logs, mentionable, documents, available, kinds, phaseTasks, phases, before, after, forecast, others, canManage }: Props) {
    const { today } = usePage<SharedProps>().props;
    const [modal, setModal] = useState<'edit' | 'document' | null>(null);
    const close = () => setModal(null);
    const url = taskUrl(task);

    return (
        <>
            <Head title={task.title} />
            <PageHeader
                title={task.title}
                actions={
                    canManage && (
                        <>
                            <Button variant="outline" onClick={() => setModal('edit')}>
                                <Pencil /> Edit task
                            </Button>
                            <ConfirmButton icon aria-label="Hapus task" url={url} title="Hapus task?" body={`"${task.title}" beserta evidence dan history-nya akan hilang dari project dan dari task list ${task.assignee}.`} confirm="Hapus task">
                                <Trash2 />
                            </ConfirmButton>
                        </>
                    )
                }
            >
                Phase {task.phase},{' '}
                <Link href={`/proyek/${project.id}`} className="text-primary-text underline-offset-4 hover:underline">
                    {project.name}
                </Link>
            </PageHeader>

            <nav aria-label="Navigasi task" className="mb-4 flex flex-wrap gap-2">
                <NavPill href="/tugas">
                    <ArrowLeft aria-hidden className="size-3.5" /> Task
                </NavPill>
                <NavPill href={sectionUrl(project.id, 'tugas')}>Semua task project</NavPill>
            </nav>

            <div className={GRID}>
                <StatusCard task={task} hasEvidence={files.length > 0} />
                {/* Layar lebar: kiri dan kanan bertumpuk sendiri-sendiri, supaya kartu pendek tidak ikut setinggi pasangannya. Di layar kecil pembungkusnya hilang. */}
                <div className="contents xl:col-span-2 xl:col-start-1 xl:row-start-2 xl:flex xl:flex-col xl:gap-4">
                    {/* Bukti tepat setelah status, supaya di ponsel tidak perlu digulir jauh. */}
                    <EvidenceCard url={url} files={files} canUpload={task.canUpdate} />
                    <ChecklistCard url={url} items={items} canEdit={canEditItems} />
                    <HistoryCard url={url} logs={logs} people={mentionable} canWrite={usePage<SharedProps>().props.user!.role !== 'pengguna'} />
                </div>
                <TimeCard task={task} today={today} delay={forecast} />
                <AssigneeCard task={task} project={project} />
                <div className="contents xl:col-span-2 xl:col-start-3 xl:row-start-2 xl:flex xl:flex-col xl:gap-4">
                    <DetailCard task={task} project={project} before={before} after={after} />
                    <Card
                        title="Dokumen terkait"
                        note={documents.length > 0 && `${documents.length} link`}
                        className={RIGHT}
                        flush
                        footer={task.canUpdate && <Button onClick={() => setModal('document')}>Tambah dokumen</Button>}
                    >
                        {documents.length ? (
                            <ul>
                                {documents.map((d) => (
                                    <DocumentItem key={d.id} document={d}>
                                        {task.canUpdate && (
                                            <ConfirmButton variant="ghost" icon aria-label={`Detach ${d.name}`} url={`${url}/dokumen/${d.id}`} title="Detach dokumen dari task?" body={`"${d.name}" tidak lagi tampil di task ini, tetapi tetap ada di Dokumen project.`} confirm="Detach dokumen">
                                                <Unlink />
                                            </ConfirmButton>
                                        )}
                                    </DocumentItem>
                                ))}
                            </ul>
                        ) : (
                            <Empty icon={FileText} title="Belum ada dokumen terkait">
                                Gambar kerja, kontrak, atau report yang dipakai untuk task ini akan muncul di sini.
                            </Empty>
                        )}
                    </Card>
                    <PhaseCard task={task} tasks={phaseTasks} today={today} />
                </div>
            </div>

            {modal === 'edit' && <TaskModal project={project} members={project.team} phases={phases} others={others} task={task} onClose={close} />}
            {modal === 'document' && <DocumentModal url={`${url}/dokumen`} kinds={kinds} available={available} onClose={close} />}
        </>
    );
}

function StatusCard({ task, hasEvidence }: { task: FullTask; hasEvidence: boolean }) {
    return (
        <Figure label="Status" value={taskStates[task.status].label} className="col-span-2 md:col-span-6 xl:col-span-2">
            {task.reason && <p className="max-w-[70ch] grow text-warning-soft-foreground">{`${task.blockedDays ? `${task.blockedDays} hari. ` : ''}${task.reason}`}</p>}
            {task.startOverdue && <p className="max-w-[70ch] grow font-medium text-warning-soft-foreground">Seharusnya mulai {task.startOverdue} hari lalu.</p>}
            {task.quietDays && <p className="max-w-[70ch] grow text-secondary-foreground">Belum ada update {task.quietDays} hari.{task.canUpdate && ' Tulis catatan singkat tentang progress-nya.'}</p>}
            {task.returned && <p className="max-w-[70ch] grow text-warning-soft-foreground">Revisi dari PM:  {task.returned}</p>}
            {task.status === 'selesai' && task.waitingFor.length > 0 && <p className="max-w-[70ch] grow text-warning-soft-foreground">{`Perlu dicek lagi, karena ${task.waitingFor.join(', ')} belum done.`}</p>}
            {task.status !== 'selesai' && task.waitingFor.length > 0 && <p className="max-w-[70ch] grow text-secondary-foreground">{`Menunggu ${task.waitingFor.join(', ')}. Task ini bisa dimulai setelah itu done.`}</p>}
            {task.status === 'selesai' && !task.canSendBack && !task.canCheck && <p className="grow text-secondary-foreground">{task.checked ? (hasEvidence ? 'Hasilnya sudah di-approve PM.' : 'Di-approve, tanpa evidence.') : 'Menunggu review PM.'}</p>}
            {task.canUpdate && (
                <div className="space-y-2.5">
                    {!hasEvidence && task.status === 'selesai' && !task.checked && <p className="text-xs text-caption-foreground">Belum ada evidence. Upload evidence supaya hasilnya bisa di-review.</p>}
                    {task.canSendBack ? (
                        <div className="flex flex-wrap items-center gap-3">
                            <CheckButtons task={task} />
                            <p className="min-w-0 flex-1 basis-48 text-xs text-caption-foreground">{task.canCheck ? `Approve bila hasilnya cukup, atau minta revisi ke ${task.assignee} dengan alasannya.` : `${hasEvidence ? 'Hasilnya sudah di-approve.' : 'Di-approve, tanpa evidence.'} Bila ternyata kurang, minta revisi ke ${task.assignee} dengan alasannya.`}</p>
                        </div>
                    ) : (
                        <>
                            <TaskStatusPicker task={task} />
                            {task.canCheck && <CheckButtons task={task} />}
                        </>
                    )}
                </div>
            )}
            {/* Di ponsel uraiannya di sini, supaya terbaca sebelum kotak bukti. */}
            {task.description && <p className="border-t border-border-faint pt-3 break-words whitespace-pre-line md:hidden">{task.description}</p>}
        </Figure>
    );
}

/** Langkah kecil di dalam tugas. Tidak mengubah status tugasnya. */
function ChecklistCard({ url, items, canEdit }: { url: string; items: Item[]; canEdit: boolean }) {
    const form = useForm({ text: '' });
    const done = items.filter((i) => i.done).length;
    if (!items.length && !canEdit) return null;
    return (
        <Card title="Checklist" note={items.length > 0 && `${done} dari ${items.length} step done`} className={WIDE}>
            {items.length > 0 && (
                <>
                    <Progress value={Math.round((done / items.length) * 100)} label="Step done" className="mb-3" />
                    <ul>
                        {items.map((i) => (
                            <li key={i.id} className="flex items-center gap-2 border-t border-border-faint first:border-t-0">
                                <label className={clsx('flex min-w-0 flex-1 items-center gap-2.5 py-2.5', canEdit && 'cursor-pointer')}>
                                    <input type="checkbox" className="checkbox" disabled={!canEdit} checked={i.done} onChange={(e) => router.patch(`${url}/ceklis/${i.id}`, { done: e.target.checked }, { preserveScroll: true })} />
                                    <span className={clsx('min-w-0 break-words', i.done && 'text-caption-foreground line-through')}>{i.text}</span>
                                </label>
                                {canEdit && (
                                    <Button variant="ghost" icon aria-label={`Hapus step ${i.text}`} onClick={() => router.delete(`${url}/ceklis/${i.id}`, { preserveScroll: true })}>
                                        <X />
                                    </Button>
                                )}
                            </li>
                        ))}
                    </ul>
                </>
            )}
            {canEdit && (
                <form
                    className="mt-3 flex items-start gap-2"
                    onSubmit={(e) => {
                        e.preventDefault();
                        form.post(`${url}/ceklis`, { preserveScroll: true, onSuccess: () => form.reset() });
                    }}
                >
                    <div className="min-w-0 flex-1">
                        <Field label="Step baru" error={form.errors.text}>
                            {(p) => <input {...p} required maxLength={255} value={form.data.text} onChange={(e) => form.setData('text', e.target.value)} />}
                        </Field>
                    </div>
                    <Button type="submit" disabled={form.processing} className="mt-6.5 min-h-10.5!">
                        <Plus /> Tambah
                    </Button>
                </form>
            )}
        </Card>
    );
}

function TimeCard({ task, today, delay }: { task: Task; today: string; delay: Delay | null }) {
    const done = task.status === 'selesai';
    const late = isLate(task, today);
    const length = Math.max(1, daysBetween(task.start, task.due));
    const left = daysBetween(today, task.due);
    const waiting = daysBetween(today, task.start);
    const passed = Math.min(100, Math.max(0, Math.floor((daysBetween(task.start, today) / length) * 100)));
    return (
        <Figure label={done ? 'Durasi task' : late ? 'Overdue' : 'Sisa waktu'} value={`${done ? length : Math.abs(left)} hari`} className="md:col-span-3 xl:col-span-1">
            <div className="grow text-xs text-caption-foreground tabular-nums">
                {!done && <Progress value={passed} tone={late ? 'danger' : 'success'} label="Waktu terpakai" className="mb-3" />}
                <p className="text-secondary-foreground">Mulai {date(task.start)}</p>
                <p className={clsx('mt-1', late ? 'font-semibold text-destructive-text' : 'text-secondary-foreground')}>Deadline {date(task.due)}</p>
                {task.due > task.plannedDue && (
                    <p className="mt-1">
                        Plan {date(task.plannedDue)}, mundur {daysBetween(task.plannedDue, task.due)} hari
                    </p>
                )}
                {delay && (
                    <p className="mt-1 font-semibold text-warning-soft-foreground">
                        Estimasi selesai {shortDate(delay.due)}, mundur {delay.days} hari
                    </p>
                )}
                {!done && waiting > 0 && <p className="mt-1">Dimulai {dueIn(today, task.start).toLowerCase()}</p>}
            </div>
        </Figure>
    );
}

function AssigneeCard({ task, project }: { task: Task; project: Props['project'] }) {
    const member = project.team.find((m) => m.id === task.assigneeId);
    return (
        <section aria-label="PIC" className="flex flex-col gap-3 rounded-xl border bg-card p-4 sm:p-5 md:col-span-3 xl:col-span-1">
            <h2 className="text-sm font-medium text-caption-foreground">PIC</h2>
            <Avatar name={task.assignee} />
            <div>
                <p className="font-semibold">{task.assignee}</p>
                {member && <p className="text-xs text-caption-foreground">{member.role}</p>}
            </div>
            <Link href={`/tugas#orang-${task.assigneeId}`} className="-my-1 w-fit rounded-md py-1 text-xs font-medium text-primary-text underline-offset-4 hover:underline">
                Lihat semua task-nya
            </Link>
        </section>
    );
}

function DetailCard({ task, project, before, after }: { task: FullTask; project: Props['project']; before: Linked[]; after: Linked[] }) {
    const links = (list: Linked[]) => (
        <ul className="space-y-1">
            {list.map((t) => (
                <li key={t.id}>
                    <Link href={taskUrl(t)} className="text-primary-text underline-offset-4 hover:underline">
                        {t.title}
                    </Link>
                    {t.done && <span className="text-caption-foreground">, done</span>}
                </li>
            ))}
        </ul>
    );
    const rows: [string, ReactNode][] = [
        ['Project', project.name],
        ['Unit user', project.unit],
        ['Phase', task.phase],
        ['Project Manager', project.manager],
        ['Priority', priorities[task.priority]],
        ['Estimasi', task.hours ? `${task.hours} jam kerja` : 'Belum diestimasi'],
    ];
    if (before.length) rows.push(['Dependency', links(before)]);
    if (after.length) rows.push(['Blocking', links(after)]);
    if (task.meeting) {
        rows.push([
            'Keputusan dari',
            <Link href={meetingUrl(project.id, task.meeting.id)} className="text-primary-text underline-offset-4 hover:underline">
                {task.meeting.title}
            </Link>,
        ]);
    }
    return (
        <Card title="Detail" className={WIDE_RIGHT}>
            <p className={clsx('break-words whitespace-pre-line', task.description ? 'max-md:hidden' : 'text-caption-foreground')}>{task.description ?? 'Belum ada deskripsi. PM bisa menambahkannya lewat Edit task.'}</p>
            <dl className={clsx('grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-2 border-border-faint md:mt-5 md:border-t md:pt-4', !task.description && 'mt-5 border-t pt-4')}>
                {rows.map(([label, value]) => (
                    <div key={label} className="col-span-2 grid grid-cols-subgrid">
                        <dt className="text-caption-foreground">{label}</dt>
                        <dd>{value}</dd>
                    </div>
                ))}
            </dl>
        </Card>
    );
}

const MAX_FILES = 5;

function EvidenceCard({ url, files, canUpload }: { url: string; files: Evidence[]; canUpload: boolean }) {
    const images = files.filter((f) => f.mime.startsWith('image/'));
    const others = files.filter((f) => !f.mime.startsWith('image/'));
    const remove = (f: Evidence) =>
        f.canDelete && (
            <ConfirmButton variant="ghost" icon className="shrink-0" aria-label={`Hapus ${f.name}`} url={`${url}/bukti/${f.id}`} title="Hapus evidence?" body={`"${f.name}" akan dihapus permanen.`} confirm="Hapus evidence">
                <Trash2 />
            </ConfirmButton>
        );
    const about = (f: Evidence) => (
        <>
            {f.note && <p className="text-xs break-words text-secondary-foreground">{f.note}</p>}
            <p className="text-xs text-caption-foreground">
                {f.user}, {date(f.at)}, {fileSize(f.size)}
            </p>
        </>
    );
    return (
        <Card title="Evidence" note={files.length > 0 && `${files.length} file`} className={WIDE} flush>
            {canUpload && <UploadForm url={url} />}
            {/* shortcut: gambar tampil dari berkas aslinya, buat gambar kecil terpisah bila satu tugas punya puluhan foto besar. */}
            {images.length > 0 && (
                <ul className="grid grid-cols-2 gap-4 border-t border-border-faint px-5 py-4 sm:grid-cols-3 sm:px-6">
                    {images.map((f) => (
                        <li key={f.id} className="min-w-0">
                            <a href={`${url}/bukti/${f.id}`} target="_blank" rel="noopener" className="group block rounded-lg">
                                <img src={`${url}/bukti/${f.id}`} alt={f.note ?? f.name} loading="lazy" className="aspect-4/3 w-full rounded-lg border bg-muted object-cover transition-opacity group-hover:opacity-85" />
                            </a>
                            <div className="mt-2 flex items-start gap-1">
                                <div className="min-w-0 flex-1">
                                    <p className="truncate text-xs font-medium" title={f.name}>
                                        {f.name}
                                    </p>
                                    {about(f)}
                                </div>
                                {remove(f)}
                            </div>
                        </li>
                    ))}
                </ul>
            )}
            {others.length > 0 && (
                <ul>
                    {others.map((f) => {
                        const Icon = fileIcon(f.mime);
                        return (
                            <li key={f.id} className="flex items-center gap-4 border-t border-border-faint px-5 py-3 sm:px-6">
                                <Icon aria-hidden className="size-5 shrink-0 text-muted-foreground" />
                                <div className="min-w-0 flex-1">
                                    <a href={`${url}/bukti/${f.id}`} target="_blank" rel="noopener" className="block w-fit max-w-full truncate font-medium underline-offset-4 hover:underline">
                                        {f.name}
                                    </a>
                                    {about(f)}
                                </div>
                                {remove(f)}
                            </li>
                        );
                    })}
                </ul>
            )}
            {files.length === 0 && (
                <div className={clsx(canUpload && 'border-t border-border-faint')}>
                    {canUpload ? <p className="px-5 py-4 text-caption-foreground sm:px-6">Belum ada evidence yang di-upload.</p> : <Empty icon={FileUp} title="Belum ada evidence">Foto atau report hasil kerja yang di-upload PIC akan muncul di sini.</Empty>}
                </div>
            )}
        </Card>
    );
}

function UploadForm({ url }: { url: string }) {
    const form = useForm<{ files: File[]; note: string }>({ files: [], note: '' });
    const [problem, setProblem] = useState<string>();
    const { files, note } = form.data;

    const error = problem ?? Object.values(form.errors as Record<string, string>)[0];

    return (
        <form
            className="space-y-3 px-5 pb-5 sm:px-6"
            onSubmit={(e) => {
                e.preventDefault();
                setProblem(undefined);
                form.post(`${url}/bukti`, { preserveScroll: true, onSuccess: () => form.reset() });
            }}
        >
            <FileDrop
                accept={DOCUMENTS}
                megabytes={10}
                multiple
                label="File evidence"
                disabled={form.processing}
                onPick={(picked, message) => {
                    const next = [...files, ...picked];
                    setProblem(message ?? (next.length > MAX_FILES ? `Maksimal ${MAX_FILES} file sekali upload.` : undefined));
                    form.clearErrors();
                    form.setData('files', next.slice(0, MAX_FILES));
                }}
            />
            {error && (
                <p role="alert" className="text-xs text-destructive-text">
                    {error}
                </p>
            )}
            {files.length > 0 && (
                <>
                    <ul className="space-y-1">
                        {files.map((f, i) => (
                            <li key={i} className="flex items-center gap-2 text-xs">
                                <span className="min-w-0 truncate font-medium">{f.name}</span>
                                <span className="shrink-0 text-caption-foreground">{fileSize(f.size)}</span>
                                <Button variant="ghost" icon className="ml-auto size-8!" aria-label={`Batalkan ${f.name}`} disabled={form.processing} onClick={() => form.setData('files', files.filter((_, n) => n !== i))}>
                                    <X />
                                </Button>
                            </li>
                        ))}
                    </ul>
                    <Field label="Keterangan (opsional)">{(p) => <input {...p} maxLength={255} placeholder="Misalnya bentang 1 sampai 4 sudah terpasang" value={note} onChange={(e) => form.setData('note', e.target.value)} />}</Field>
                    <div className="flex justify-end">
                        <Button type="submit" variant="primary" disabled={form.processing}>
                            {form.processing ? `Uploading… ${form.progress?.percentage ?? 0}%` : `Upload ${files.length} file`}
                        </Button>
                    </div>
                </>
            )}
        </form>
    );
}

const SHOWN = 6;

function HistoryCard({ url, logs, people, canWrite }: { url: string; logs: Log[]; people: Person[]; canWrite: boolean }) {
    const form = useForm({ body: '' });
    const [all, setAll] = useState(false);
    return (
        <Card title="Catatan dan history" className={clsx(WIDE, 'max-xl:order-1')} flush>
            {canWrite && (
                <form
                    className="space-y-3 px-5 pb-5 sm:px-6"
                    onSubmit={(e) => {
                        e.preventDefault();
                        form.post(`${url}/catatan`, { preserveScroll: true, onSuccess: () => form.reset() });
                    }}
                >
                    <Field label="Tulis catatan" error={form.errors.body}>
                        {(p) => (
                            <Mention people={people} value={form.data.body} onChange={(body) => form.setData('body', body)}>
                                {(aria) => <textarea {...p} {...aria} rows={2} required maxLength={2000} placeholder="Progress, pertanyaan, atau arahan. Ketik @ untuk menyebut orang." value={form.data.body} onChange={(e) => form.setData('body', e.target.value)} />}
                            </Mention>
                        )}
                    </Field>
                    <div className="flex justify-end">
                        <Button type="submit" variant="outline" disabled={form.processing}>
                            <Plus /> Tambah catatan
                        </Button>
                    </div>
                </form>
            )}
            {logs.length ? (
                <ol>
                    {logs.slice(0, all ? undefined : SHOWN).map((l) => (
                        <LogItem key={l.id} log={l} people={people} />
                    ))}
                </ol>
            ) : (
                <div className="border-t border-border-faint">
                    <Empty icon={History} title="Belum ada history">
                        Perubahan status, evidence, dan catatan akan tercatat di sini.
                    </Empty>
                </div>
            )}
            {logs.length > SHOWN && (
                <div className="border-t border-border-faint px-5 py-2 sm:px-6">
                    <Button variant="ghost" className="w-full text-xs" aria-expanded={all} onClick={() => setAll(!all)}>
                        {all ? 'Tampilkan lebih sedikit' : `Tampilkan ${logs.length - SHOWN} history lainnya`}
                    </Button>
                </div>
            )}
        </Card>
    );
}

const ACTIONS: Record<Log['type'], string> = { status: 'mengubah status', catatan: 'menulis catatan', bukti: 'meng-upload evidence', hapus: 'menghapus evidence', ubah: 'meng-edit detail', kembali: 'meminta revisi task', terima: 'approve hasil task' };

function LogItem({ log: l, people }: { log: Log; people: Person[] }) {
    const note = l.type === 'catatan';
    return (
        <li className="flex gap-3 border-t border-border-faint px-5 py-3 sm:px-6">
            <Avatar name={l.user} />
            <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span>
                        <span className="font-semibold">{l.user}</span> <span className="text-caption-foreground">{ACTIONS[l.type]}</span>
                    </span>
                    {l.status && <Badge tone={taskStates[l.status].tone}>{taskStates[l.status].label}</Badge>}
                </p>
                {l.body && <p className={clsx('mt-0.5 max-w-[70ch] break-words whitespace-pre-line', !note && 'text-xs text-secondary-foreground')}>{note ? <Mentioned text={l.body} people={people} /> : l.body}</p>}
                <p className="mt-0.5 text-xs text-caption-foreground tabular-nums">{dateTime(l.at)}</p>
            </div>
        </li>
    );
}

function PhaseCard({ task, tasks, today }: { task: Task; tasks: Task[]; today: string }) {
    const done = tasks.filter((t) => t.status === 'selesai').length;
    return (
        <Card title={`Phase ${task.phase}`} note={`${done} dari ${tasks.length} done`} className={clsx(RIGHT, 'overflow-hidden max-xl:order-2')} flush>
            <ul>
                {tasks.map((t) => {
                    const current = t.id === task.id;
                    return (
                        <li key={t.id} className="border-t border-border-faint">
                            <Link href={taskUrl(t)} aria-current={current ? 'page' : undefined} className={clsx('flex items-center gap-3 px-5 py-3 transition-colors hover:bg-muted-hover focus-visible:-outline-offset-2 sm:px-6', current && 'bg-secondary')}>
                                <span className="min-w-0 flex-1">
                                    <span className="block font-medium">{t.title}</span>
                                    <span className="block text-xs text-caption-foreground">
                                        {current ? 'Sedang dibuka' : t.assignee},{' '}
                                        <span className={clsx(isLate(t, today) && 'font-semibold text-destructive-text')}>{isLate(t, today) ? `overdue ${daysBetween(t.due, today)} hari` : `deadline ${shortDate(t.due)}`}</span>
                                    </span>
                                </span>
                                {t.status === 'selesai' ? <CheckCircle2 role="img" aria-label="Done" className="size-5 text-primary-icon" /> : <Badge tone={taskStates[t.status].tone}>{taskStates[t.status].label}</Badge>}
                            </Link>
                        </li>
                    );
                })}
            </ul>
        </Card>
    );
}
