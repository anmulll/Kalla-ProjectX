import { Head, useForm, usePage } from '@inertiajs/react';
import clsx from 'clsx';
import { Check, ExternalLink, FileText, ListChecks, MessageSquare, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { date, dateTime, daysBetween, rupiah, rupiahShort, shortDate } from '../format';
import { FeedbackForm } from '../feedback-form';
import { TaskStatusControl } from '../task-status';
import { Timeline, type Bar } from '../timeline';
import type { Approval, Member, Person, Project, SharedProps, Task } from '../types';
import { Avatar, AvatarStack, Badge, Button, Card, ConfirmButton, Empty, Field, FormActions, Modal, MoneyInput, PageHeader, Progress, projectState, Tabs, taskStates, teamLabel } from '../ui';

type Document = { id: number; name: string; kind: string; url: string; adder: string; at: string };
type Feedback = { id: number; body: string; author: string; role: string; at: string };
type Props = {
    project: Project & { description: string | null; managerId: number };
    tasks: Task[];
    documents: Document[];
    feedback: Feedback[];
    pending: Approval['type'][];
    candidates: Person[];
    kinds: string[];
    canManage: boolean;
};
const TABS = ['timeline', 'tugas', 'tim', 'dokumen', 'feedback'] as const;
type Tab = (typeof TABS)[number];

const PENDING = { proyek_baru: 'proyek baru', jadwal: 'perubahan jadwal', anggaran: 'perubahan anggaran' };

export default function ProjectPage({ project, tasks, documents, feedback, pending, candidates, kinds, canManage }: Props) {
    const { url, props } = usePage<SharedProps>();
    const today = props.today;
    // Tautan seperti /proyek/22#tim langsung membuka tabnya. Saat halaman dimuat penuh, url belum memuat bagian setelah #.
    const [tab, setTab] = useState<Tab>(TABS.find((t) => t === (url.split('#')[1] ?? window.location.hash.slice(1))) ?? 'timeline');
    const [modal, setModal] = useState<'change' | 'spent' | 'task' | 'document' | Task | null>(null);
    const close = () => setModal(null);
    const state = projectState(project);
    const allDone = tasks.length > 0 && tasks.every((t) => t.status === 'selesai');
    const addTask = canManage && (
        <Button variant="outline" onClick={() => setModal('task')}>
            <Plus /> Tambah tugas
        </Button>
    );

    return (
        <>
            <Head title={project.name} />
            <PageHeader
                title={project.name}
                actions={
                    canManage && (
                        <>
                            <Button variant="outline" onClick={() => setModal('change')}>
                                Ajukan perubahan
                            </Button>
                            {allDone && (
                                <ConfirmButton
                                    variant="primary"
                                    method="post"
                                    url={`/proyek/${project.id}/selesai`}
                                    title="Tandai proyek selesai?"
                                    body="Setelah ditutup, tugas, tim, dan anggaran proyek ini tidak bisa diubah lagi."
                                    confirm="Tandai selesai"
                                >
                                    <Check /> Tandai selesai
                                </ConfirmButton>
                            )}
                        </>
                    )
                }
            >
                {project.unit}, dikelola {project.manager}
            </PageHeader>

            <Card className="mb-5">
                <div className="mb-4 flex flex-wrap items-center gap-2">
                    <Badge tone={state.tone}>{state.label}</Badge>
                    {project.blocked > 0 && <Badge tone="warning">{project.blocked} tugas terhambat</Badge>}
                    {project.overBudget && <Badge tone="danger">Melebihi anggaran</Badge>}
                    {pending.map((type) => (
                        <Badge key={type} tone="info">
                            Pengajuan {PENDING[type]} menunggu keputusan
                        </Badge>
                    ))}
                </div>
                {project.description && <p className="mb-5 max-w-[70ch]">{project.description}</p>}
                <dl className="grid gap-x-8 gap-y-5 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)_auto_auto]">
                    <div>
                        <dt className="text-xs text-caption-foreground">Progres</dt>
                        <dd>
                            <span className="font-semibold tabular-nums">{project.progress}%</span>{' '}
                            <span className="text-caption-foreground">
                                {project.done} dari {project.tasks} tugas selesai
                            </span>
                            <Progress value={project.progress} label="Progres proyek" className="mt-2" />
                        </dd>
                    </div>
                    <div>
                        <dt className="text-xs text-caption-foreground">Realisasi anggaran</dt>
                        <dd>
                            <span className="flex items-center justify-between gap-2">
                                <span>
                                    <span className={clsx('font-semibold tabular-nums', project.overBudget && 'text-destructive-text')}>{rupiahShort(project.spent)}</span>{' '}
                                    <span className="text-caption-foreground tabular-nums">dari {rupiahShort(project.budget)}</span>
                                </span>
                                {canManage && (
                                    <button type="button" onClick={() => setModal('spent')} className="-my-2 rounded-md px-1 py-2 text-sm font-medium text-primary-text underline-offset-4 hover:underline">
                                        Perbarui
                                    </button>
                                )}
                            </span>
                            <Progress value={Math.round((project.spent / project.budget) * 100)} tone={project.overBudget ? 'danger' : 'success'} label="Anggaran terpakai" className="mt-2" />
                        </dd>
                    </div>
                    <div>
                        <dt className="text-xs text-caption-foreground">Jadwal</dt>
                        <dd className="font-semibold tabular-nums">
                            {date(project.start)} – {date(project.end)}
                        </dd>
                        {project.status === 'berjalan' && (
                            <dd className="text-caption-foreground">
                                {daysBetween(today, project.end) >= 0 ? `${daysBetween(today, project.end)} hari menuju tenggat` : `${daysBetween(project.end, today)} hari melewati tenggat`}
                            </dd>
                        )}
                    </div>
                    <div>
                        <dt className="text-xs text-caption-foreground">Tim</dt>
                        <dd className="mt-1">
                            <button
                                type="button"
                                aria-label={teamLabel(project)}
                                className="rounded-full"
                                onClick={() => {
                                    setTab('tim');
                                    document.getElementById('tab-tim')!.focus();
                                }}
                            >
                                <AvatarStack people={project.team} />
                            </button>
                        </dd>
                    </div>
                </dl>
            </Card>

            <Tabs<Tab>
                label="Bagian proyek"
                value={tab}
                onChange={setTab}
                tabs={[
                    { id: 'timeline', label: 'Timeline' },
                    { id: 'tugas', label: 'Tugas', count: tasks.length },
                    { id: 'tim', label: 'Tim', count: project.team.length },
                    { id: 'dokumen', label: 'Dokumen', count: documents.length },
                    { id: 'feedback', label: 'Feedback', count: feedback.length },
                ]}
            />
            <div role="tabpanel" id="panel" aria-labelledby={`tab-${tab}`} className="mt-4">
                {tab === 'timeline' && <TimelineTab project={project} tasks={tasks} today={today} action={addTask} />}
                {tab === 'tugas' && <TasksTab project={project} tasks={tasks} today={today} canManage={canManage} action={addTask} onEdit={setModal} />}
                {tab === 'tim' && <TeamTab project={project} tasks={tasks} today={today} candidates={candidates} canManage={canManage} />}
                {tab === 'dokumen' && (
                    <Card
                        title="Dokumen"
                        flush
                        action={
                            canManage && (
                                <Button variant="outline" onClick={() => setModal('document')}>
                                    <Plus /> Tambah tautan
                                </Button>
                            )
                        }
                    >
                        {documents.length ? (
                            <ul>
                                {documents.map((d) => (
                                    <li key={d.id} className="flex items-center gap-4 border-t border-border-faint px-5 py-3 sm:px-6">
                                        <FileText aria-hidden className="size-5 shrink-0 text-muted-foreground" />
                                        <div className="min-w-0 flex-1">
                                            <a href={d.url} target="_blank" rel="noopener noreferrer" className="inline-flex max-w-full items-center gap-1.5 font-medium underline-offset-4 hover:underline">
                                                <span className="truncate">{d.name}</span>
                                                <ExternalLink aria-label="buka di tab baru" className="size-3.5 shrink-0" />
                                            </a>
                                            <p className="text-xs text-caption-foreground">
                                                {d.kind}, ditambahkan {d.adder}, {date(d.at)}
                                            </p>
                                        </div>
                                        {canManage && (
                                            <ConfirmButton variant="ghost" icon aria-label={`Hapus ${d.name}`} url={`/proyek/${project.id}/dokumen/${d.id}`} title="Hapus tautan dokumen?" body={`"${d.name}" tidak lagi tampil di proyek ini. Berkas aslinya tidak ikut terhapus.`} confirm="Hapus tautan">
                                                <Trash2 />
                                            </ConfirmButton>
                                        )}
                                    </li>
                                ))}
                            </ul>
                        ) : (
                            <Empty icon={FileText} title="Belum ada dokumen">
                                Tautan kontrak, gambar, dan laporan proyek akan terkumpul di sini.
                            </Empty>
                        )}
                    </Card>
                )}
                {tab === 'feedback' && <FeedbackTab project={project} feedback={feedback} />}
            </div>

            {modal === 'change' && <ChangeModal project={project} pending={pending} onClose={close} />}
            {modal === 'spent' && <SpentModal project={project} onClose={close} />}
            {modal === 'document' && <DocumentModal projectId={project.id} kinds={kinds} onClose={close} />}
            {modal === 'task' && <TaskModal project={project} members={project.team} phases={phasesOf(tasks)} onClose={close} />}
            {modal && typeof modal === 'object' && <TaskModal project={project} members={project.team} phases={phasesOf(tasks)} task={modal} onClose={close} />}
        </>
    );
}

const phasesOf = (tasks: Task[]) => [...new Set(tasks.map((t) => t.phase))];

function NoTasks({ status }: { status: Project['status'] }) {
    return (
        <Empty icon={ListChecks} title="Belum ada tugas">
            {status === 'diajukan' ? 'Tugas bisa ditambahkan setelah Direksi menyetujui proyek ini.' : 'Tugas yang ditambahkan manajer proyek akan muncul di sini.'}
        </Empty>
    );
}

function TimelineTab({ project, tasks, today, action }: { project: Project; tasks: Task[]; today: string; action: React.ReactNode }) {
    const bar = (t: Task): Bar => {
        const late = t.status !== 'selesai' && t.due < today;
        const state = taskStates[t.status];
        return {
            id: t.id,
            label: t.title,
            note: `${t.assignee}, ${late ? `lewat ${daysBetween(t.due, today)} hari` : state.label.toLowerCase()}`,
            start: t.start,
            end: t.due,
            tone: state.tone,
            state: state.label,
            progress: t.status === 'selesai' ? 100 : 0,
            lateSince: late ? t.due : undefined,
            alert: t.reason,
        };
    };
    return (
        <Card title="Timeline" action={action}>
            {tasks.length ? <Timeline today={today} deadline={project.end} groups={phasesOf(tasks).map((name) => ({ name, bars: tasks.filter((t) => t.phase === name).map(bar) }))} /> : <NoTasks status={project.status} />}
        </Card>
    );
}

function TasksTab({ project, tasks, today, canManage, action, onEdit }: { project: Project; tasks: Task[]; today: string; canManage: boolean; action: React.ReactNode; onEdit: (t: Task) => void }) {
    return (
        <Card title="Tugas" action={action} flush>
            {tasks.length ? (
                <ul>
                    {tasks.map((t) => {
                        const late = t.status !== 'selesai' && t.due < today;
                        return (
                            <li key={t.id} className="grid gap-x-5 gap-y-2 border-t border-border-faint px-5 py-3 sm:px-6 md:grid-cols-[minmax(0,1fr)_10rem_9.5rem_auto] md:items-center">
                                <div className="min-w-0">
                                    <p className="font-medium">{t.title}</p>
                                    <p className="text-xs text-caption-foreground">
                                        {t.phase}, {t.assignee}
                                    </p>
                                    {t.reason && <p className="mt-1 text-xs text-warning-soft-foreground">Terhambat: {t.reason}</p>}
                                </div>
                                <p className={clsx('text-xs tabular-nums', late ? 'font-semibold text-destructive-text' : 'text-caption-foreground')}>
                                    {shortDate(t.start)} – {shortDate(t.due)}
                                    {late && <span className="block">Lewat {daysBetween(t.due, today)} hari</span>}
                                </p>
                                <div>
                                    <TaskStatusControl task={t} />
                                </div>
                                {canManage && (
                                    <div className="flex gap-1 md:justify-end">
                                        <Button variant="ghost" icon aria-label={`Ubah ${t.title}`} onClick={() => onEdit(t)}>
                                            <Pencil />
                                        </Button>
                                        <ConfirmButton variant="ghost" icon aria-label={`Hapus ${t.title}`} url={`/proyek/${project.id}/tugas/${t.id}`} title="Hapus tugas?" body={`"${t.title}" akan hilang dari proyek dan dari daftar tugas ${t.assignee}.`} confirm="Hapus tugas">
                                            <Trash2 />
                                        </ConfirmButton>
                                    </div>
                                )}
                            </li>
                        );
                    })}
                </ul>
            ) : (
                <NoTasks status={project.status} />
            )}
        </Card>
    );
}

function TeamTab({ project, tasks, today, candidates, canManage }: { project: Props['project']; tasks: Task[]; today: string; candidates: Person[]; canManage: boolean }) {
    const form = useForm({ user_id: '', duty: '' });
    const [editing, setEditing] = useState<Member | null>(null);
    return (
        <Card title="Tim" note={`${project.team.length} orang`} flush>
            {canManage && candidates.length > 0 && (
                <form
                    className="flex flex-wrap items-end gap-3 px-5 pb-5 sm:px-6 [&_.control]:h-[42px]"
                    onSubmit={(e) => {
                        e.preventDefault();
                        form.post(`/proyek/${project.id}/tim`, { preserveScroll: true, onSuccess: () => form.reset() });
                    }}
                >
                    <div className="min-w-0 flex-1 basis-56">
                        <Field label="Tambah anggota" error={form.errors.user_id}>
                            {(p) => (
                                <select {...p} required value={form.data.user_id} onChange={(e) => form.setData('user_id', e.target.value)}>
                                    <option value="">Pilih orang</option>
                                    {candidates.map((c) => (
                                        <option key={c.id} value={c.id}>
                                            {c.name}, {c.role}
                                        </option>
                                    ))}
                                </select>
                            )}
                        </Field>
                    </div>
                    <div className="min-w-0 flex-1 basis-56">
                        <Field label="Peran di proyek (opsional)" error={form.errors.duty}>
                            {(p) => <input {...p} maxLength={60} placeholder="Misalnya Pengawas lapangan" value={form.data.duty} onChange={(e) => form.setData('duty', e.target.value)} />}
                        </Field>
                    </div>
                    <Button type="submit" variant="outline" className="min-h-[42px]" disabled={form.processing}>
                        <Plus /> Tambah
                    </Button>
                </form>
            )}
            <ul>
                {project.team.map((m) => (
                    <MemberRow key={m.id} member={m} project={project} tasks={tasks.filter((t) => t.assigneeId === m.id)} today={today} onEdit={canManage && m.id !== project.managerId ? () => setEditing(m) : undefined} />
                ))}
            </ul>
            {editing && <DutyModal projectId={project.id} member={editing} onClose={() => setEditing(null)} />}
        </Card>
    );
}

/** onEdit hanya ada bila pengguna boleh mengubah atau mengeluarkan anggota ini. */
function MemberRow({ member: m, project, tasks, today, onEdit }: { member: Member; project: Project; tasks: Task[]; today: string; onEdit?: () => void }) {
    const done = tasks.filter((t) => t.status === 'selesai').length;
    const waiting = tasks.filter((t) => t.status === 'belum' && t.due >= today).length;
    const now = tasks.filter((t) => t.status !== 'selesai' && (t.status !== 'belum' || t.due < today));
    const rest = [waiting && `${waiting} tugas belum mulai`, done && `${done} tugas selesai`].filter(Boolean).join(', ');
    return (
        <li className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-5 gap-y-3 border-t border-border-faint px-5 py-4 sm:px-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)_5rem]">
            <div className="flex items-center gap-3 self-start">
                <Avatar name={m.name} />
                <div className="min-w-0">
                    <p className="font-medium">{m.name}</p>
                    <p className="text-xs text-caption-foreground">{m.role}</p>
                </div>
            </div>
            <div className="col-span-2 row-start-2 space-y-2 md:col-span-1 md:col-start-2 md:row-start-1">
                {now.map((t) => {
                    const late = t.due < today;
                    return (
                        <div key={t.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                            <div className="min-w-0">
                                <p>{t.title}</p>
                                <p className={clsx('text-xs tabular-nums', late ? 'font-semibold text-destructive-text' : 'text-caption-foreground')}>
                                    Tenggat {shortDate(t.due)}
                                    {late && `, lewat ${daysBetween(t.due, today)} hari`}
                                </p>
                            </div>
                            <Badge tone={taskStates[t.status].tone}>{taskStates[t.status].label}</Badge>
                        </div>
                    );
                })}
                <p className="text-xs text-caption-foreground">
                    {!now.length && (tasks.length ? 'Tidak ada yang sedang dikerjakan. ' : 'Belum memegang tugas.')}
                    {rest && `${rest}.`}
                </p>
            </div>
            {onEdit && (
                <div className="col-start-2 row-start-1 flex justify-end gap-1 self-start md:col-start-3">
                    <Button variant="ghost" icon aria-label={`Ubah peran ${m.name}`} onClick={onEdit}>
                        <Pencil />
                    </Button>
                    <ConfirmButton variant="ghost" icon aria-label={`Keluarkan ${m.name}`} url={`/proyek/${project.id}/tim/${m.id}`} errorKey="member" title="Keluarkan dari tim?" body={`${m.name} tidak lagi melihat proyek ini.`} confirm="Keluarkan">
                        <Trash2 />
                    </ConfirmButton>
                </div>
            )}
        </li>
    );
}

function DutyModal({ projectId, member, onClose }: { projectId: number; member: Member; onClose: () => void }) {
    const form = useForm({ duty: member.duty ?? '' });
    return (
        <Modal title={`Peran ${member.name}`} onClose={onClose}>
            <form
                className="space-y-4"
                onSubmit={(e) => {
                    e.preventDefault();
                    form.patch(`/proyek/${projectId}/tim/${member.id}`, { preserveScroll: true, onSuccess: onClose });
                }}
            >
                <Field label="Peran di proyek ini" error={form.errors.duty} hint="Boleh berbeda di proyek lain.">
                    {(p) => <input {...p} maxLength={60} placeholder="Misalnya Pengawas lapangan" value={form.data.duty} onChange={(e) => form.setData('duty', e.target.value)} />}
                </Field>
                <FormActions onCancel={onClose} busy={form.processing}>
                    Simpan peran
                </FormActions>
            </form>
        </Modal>
    );
}

function FeedbackTab({ project, feedback }: { project: Project; feedback: Feedback[] }) {
    return (
        <Card title="Feedback" flush>
            <div className="px-5 pb-5 sm:px-6">
                <FeedbackForm projectId={project.id} />
            </div>
            {feedback.length ? (
                <ul>
                    {feedback.map((f) => (
                        <li key={f.id} className="flex gap-3 border-t border-border-faint px-5 py-4 sm:px-6">
                            <Avatar name={f.author} />
                            <div className="min-w-0">
                                <p>
                                    <span className="font-semibold">{f.author}</span>{' '}
                                    <span className="text-xs text-caption-foreground">
                                        {f.role}, {dateTime(f.at)}
                                    </span>
                                </p>
                                <p className="mt-0.5 max-w-[70ch] break-words whitespace-pre-line">{f.body}</p>
                            </div>
                        </li>
                    ))}
                </ul>
            ) : (
                <div className="border-t border-border-faint">
                    <Empty icon={MessageSquare} title="Belum ada feedback">
                        Yang ditulis di sini terbaca oleh semua yang bisa melihat proyek ini.
                    </Empty>
                </div>
            )}
        </Card>
    );
}

function TaskModal({ project, members, phases, task, onClose }: { project: Project; members: Member[]; phases: string[]; task?: Task; onClose: () => void }) {
    const form = useForm({ phase: task?.phase ?? '', title: task?.title ?? '', assignee_id: String(task?.assigneeId ?? ''), start_date: task?.start ?? '', due_date: task?.due ?? '' });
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

function ChangeModal({ project, pending, onClose }: { project: Project; pending: Approval['type'][]; onClose: () => void }) {
    const form = useForm({ type: pending.includes('jadwal') && !pending.includes('anggaran') ? 'anggaran' : 'jadwal', new_value: '', reason: '' });
    const { data, setData, errors } = form;
    return (
        <Modal title="Ajukan perubahan" onClose={onClose}>
            <form
                className="space-y-4"
                onSubmit={(e) => {
                    e.preventDefault();
                    form.post(`/proyek/${project.id}/pengajuan`, { preserveScroll: true, onSuccess: onClose });
                }}
            >
                <Field label="Yang diubah" error={errors.type}>
                    {(p) => (
                        <select {...p} value={data.type} onChange={(e) => setData({ ...data, type: e.target.value, new_value: '' })}>
                            <option value="jadwal">Jadwal</option>
                            <option value="anggaran">Anggaran</option>
                        </select>
                    )}
                </Field>
                {data.type === 'jadwal' ? (
                    <Field label="Tenggat baru" error={errors.new_value} hint={`Tenggat sekarang ${date(project.end)}. Tugas yang belum selesai ikut mundur.`}>
                        {(p) => <input {...p} type="date" required value={data.new_value} onChange={(e) => setData('new_value', e.target.value)} />}
                    </Field>
                ) : (
                    <Field label="Anggaran baru" error={errors.new_value} hint={`Anggaran sekarang ${rupiah(project.budget)}`}>
                        {(p) => <MoneyInput {...p} required value={data.new_value} onValue={(v) => setData('new_value', v)} />}
                    </Field>
                )}
                <Field label="Alasan" error={errors.reason} hint="Dibaca Kepala Unit saat memutuskan.">
                    {(p) => <textarea {...p} rows={3} required maxLength={1000} value={data.reason} onChange={(e) => setData('reason', e.target.value)} />}
                </Field>
                <FormActions onCancel={onClose} busy={form.processing}>
                    Kirim pengajuan
                </FormActions>
            </form>
        </Modal>
    );
}

function SpentModal({ project, onClose }: { project: Project; onClose: () => void }) {
    const form = useForm({ spent: String(project.spent) });
    return (
        <Modal title="Perbarui realisasi" onClose={onClose}>
            <form
                className="space-y-4"
                onSubmit={(e) => {
                    e.preventDefault();
                    form.patch(`/proyek/${project.id}/realisasi`, { preserveScroll: true, onSuccess: onClose });
                }}
            >
                <Field label="Total yang sudah terpakai" error={form.errors.spent} hint={`Anggaran ${rupiah(project.budget)}`}>
                    {(p) => <MoneyInput {...p} required value={form.data.spent} onValue={(v) => form.setData('spent', v)} />}
                </Field>
                <FormActions onCancel={onClose} busy={form.processing}>
                    Simpan realisasi
                </FormActions>
            </form>
        </Modal>
    );
}

function DocumentModal({ projectId, kinds, onClose }: { projectId: number; kinds: string[]; onClose: () => void }) {
    const form = useForm({ name: '', kind: kinds[0], url: '' });
    const { data, setData, errors } = form;
    return (
        <Modal title="Tambah tautan dokumen" onClose={onClose}>
            <form
                className="space-y-4"
                onSubmit={(e) => {
                    e.preventDefault();
                    form.post(`/proyek/${projectId}/dokumen`, { preserveScroll: true, onSuccess: onClose });
                }}
            >
                <Field label="Nama dokumen" error={errors.name}>
                    {(p) => <input {...p} required maxLength={255} value={data.name} onChange={(e) => setData('name', e.target.value)} />}
                </Field>
                <Field label="Jenis" error={errors.kind}>
                    {(p) => (
                        <select {...p} value={data.kind} onChange={(e) => setData('kind', e.target.value)}>
                            {kinds.map((k) => (
                                <option key={k}>{k}</option>
                            ))}
                        </select>
                    )}
                </Field>
                <Field label="Tautan" error={errors.url} hint="Alamat berkas di OneDrive, Google Drive, atau tempat lain.">
                    {(p) => <input {...p} type="url" required placeholder="https://" value={data.url} onChange={(e) => setData('url', e.target.value)} />}
                </Field>
                <FormActions onCancel={onClose} busy={form.processing}>
                    Tambah tautan
                </FormActions>
            </form>
        </Modal>
    );
}
