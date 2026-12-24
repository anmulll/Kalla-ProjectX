import { Head, useForm, usePage } from '@inertiajs/react';
import clsx from 'clsx';
import { ArrowLeft, MessageSquare, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { daysBetween, shortDate } from '../format';
import { FeedbackForm } from '../feedback-form';
import { DocumentModal } from '../document-modal';
import { EventModal } from '../event-modal';
import { DocumentItem, FeedbackItem, isCurrent, LogItem, MeetingItem, meetingUrl, NavPill, NoDocuments, NoLogs, NoMeetings, NoTasks, phasesOf, TaskLink, taskUrl, tomorrow, type Document, type Feedback, type ProjectProps, type Section } from '../project-parts';
import { TaskModal } from '../task-modal';
import { TaskStatusControl } from '../task-status';
import { Timeline, type Bar } from '../timeline';
import type { CalendarEvent, Member, Person, Project, ProjectLog, SharedProps, Task } from '../types';
import { Avatar, Badge, Button, Card, ConfirmButton, Empty, Field, FormActions, Modal, PageHeader, Pill, taskStates } from '../ui';

/** Halaman detail satu bagian proyek: /proyek/22/tugas dan seterusnya. */
export default function ProjectSection({ section, project, tasks, documents, feedback, meetings, logs, logCount, people, canSchedule, candidates, kinds, canManage, canAnswer }: ProjectProps & { section: Section }) {
    const { today } = usePage<SharedProps>().props;
    const [modal, setModal] = useState<'task' | 'document' | Task | null>(null);
    const [meeting, setMeeting] = useState<string | CalendarEvent | null>(null);
    const close = () => setModal(null);
    const addTask = canManage && (
        <Button variant="outline" onClick={() => setModal('task')}>
            <Plus /> Tambah tugas
        </Button>
    );
    const sections: Record<Section, [string, number?]> = {
        timeline: ['Timeline'],
        tugas: ['Tugas', tasks.length],
        meeting: ['Meeting', meetings.length],
        tim: ['Tim', project.team.length],
        dokumen: ['Dokumen', documents.length],
        feedback: ['Feedback', feedback.length],
        riwayat: ['Riwayat', logCount],
    };

    return (
        <>
            <Head title={`${sections[section][0]} ${project.name}`} />
            <PageHeader title={project.name} scope={sections[section][0]}>
                {project.unit}, dikelola {project.manager}
            </PageHeader>
            <nav aria-label="Bagian proyek" className="mb-4 flex flex-wrap gap-2">
                <NavPill href={`/proyek/${project.id}`}>
                    <ArrowLeft aria-hidden className="size-4" /> Ringkasan proyek
                </NavPill>
                {Object.entries(sections).map(([id, [label, count]]) => (
                    <NavPill key={id} href={`/proyek/${project.id}/${id}`} active={id === section}>
                        {label}
                        {count !== undefined && <span className="tabular-nums">{count}</span>}
                    </NavPill>
                ))}
            </nav>

            {section === 'timeline' && <TimelineCard project={project} tasks={tasks} today={today} action={addTask} />}
            {section === 'tugas' && <TasksCard project={project} tasks={tasks} today={today} canManage={canManage} action={addTask} onEdit={setModal} />}
            {section === 'meeting' && <MeetingsCard project={project} meetings={meetings} today={today} onAdd={canSchedule ? () => setMeeting(tomorrow(today)) : undefined} onEdit={setMeeting} />}
            {section === 'tim' && <TeamCard project={project} tasks={tasks} today={today} candidates={candidates} canManage={canManage} />}
            {section === 'dokumen' && <DocumentsCard project={project} documents={documents} canManage={canManage} onAdd={() => setModal('document')} />}
            {section === 'feedback' && <FeedbackCard project={project} feedback={feedback} canAnswer={canAnswer} />}

            {section === 'riwayat' && <HistoryCard logs={logs} />}

            {meeting && <EventModal project={project} people={people} on={meeting} onClose={() => setMeeting(null)} />}
            {modal === 'document' && <DocumentModal url={`/proyek/${project.id}/dokumen`} kinds={kinds} onClose={close} />}
            {modal === 'task' && <TaskModal project={project} members={project.team} phases={phasesOf(tasks)} onClose={close} />}
            {modal && typeof modal === 'object' && <TaskModal project={project} members={project.team} phases={phasesOf(tasks)} task={modal} onClose={close} />}
        </>
    );
}

function TimelineCard({ project, tasks, today, action }: { project: Project; tasks: Task[]; today: string; action: ReactNode }) {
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
            href: taskUrl(t),
        };
    };
    return (
        <Card title="Timeline" action={action}>
            {tasks.length ? <Timeline today={today} deadline={project.end} groups={phasesOf(tasks).map((name) => ({ name, bars: tasks.filter((t) => t.phase === name).map(bar) }))} /> : <NoTasks status={project.status} />}
        </Card>
    );
}

function TasksCard({ project, tasks, today, canManage, action, onEdit }: { project: Project; tasks: Task[]; today: string; canManage: boolean; action: ReactNode; onEdit: (t: Task) => void }) {
    return (
        <Card title="Tugas" action={action} flush>
            {tasks.length ? (
                <ul>
                    {tasks.map((t) => {
                        const late = t.status !== 'selesai' && t.due < today;
                        return (
                            <li key={t.id} className="grid gap-x-5 gap-y-2 border-t border-border-faint px-5 py-3 sm:px-6 md:grid-cols-[minmax(0,1fr)_10rem_9.5rem_auto] md:items-center">
                                <div className="min-w-0">
                                    <TaskLink task={t} />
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
                                        <ConfirmButton variant="ghost" icon aria-label={`Hapus ${t.title}`} url={`/proyek/${project.id}/tugas/${t.id}`} title="Hapus tugas?" body={`"${t.title}" beserta bukti dan riwayatnya akan hilang dari proyek dan dari daftar tugas ${t.assignee}.`} confirm="Hapus tugas">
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

function TeamCard({ project, tasks, today, candidates, canManage }: { project: ProjectProps['project']; tasks: Task[]; today: string; candidates: Person[]; canManage: boolean }) {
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
    const now = tasks.filter((t) => isCurrent(t, today));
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

function MeetingsCard({ project, meetings, today, onAdd, onEdit }: { project: Project; meetings: CalendarEvent[]; today: string; onAdd?: () => void; onEdit: (meeting: CalendarEvent) => void }) {
    const next = meetings.filter((m) => !m.past);
    const past = meetings.filter((m) => m.past).reverse();
    const list = (items: CalendarEvent[]) => (
        <ul>
            {items.map((m) => (
                <MeetingItem key={m.id} meeting={m} href={meetingUrl(project.id, m.id)} today={today} names>
                    {(m.canUpdate || m.canDelete) && (
                        <div className="flex gap-1 max-sm:ml-auto sm:-my-1.5">
                            {m.canUpdate && (
                                <Button variant="ghost" icon aria-label={`Ubah ${m.title}`} onClick={() => onEdit(m)}>
                                    <Pencil />
                                </Button>
                            )}
                            {m.canDelete && (
                                <ConfirmButton variant="ghost" icon aria-label={`Hapus ${m.title}`} url={`/kalender/${m.id}`} title="Hapus meeting?" body={`"${m.title}" akan hilang dari proyek ini dan dari kalender semua peserta.`} confirm="Hapus meeting">
                                    <Trash2 />
                                </ConfirmButton>
                            )}
                        </div>
                    )}
                </MeetingItem>
            ))}
        </ul>
    );
    return (
        <div className="space-y-4">
            <Card
                title="Akan datang"
                note={next.length > 0 && `${next.length} meeting`}
                flush
                action={
                    onAdd && (
                        <Button variant="outline" onClick={onAdd}>
                            <Plus /> Jadwalkan meeting
                        </Button>
                    )
                }
            >
                {next.length ? list(next) : <NoMeetings status={project.status} />}
            </Card>
            {past.length > 0 && (
                <Card title="Sudah lewat" note={`${past.length} meeting`} flush>
                    {list(past)}
                </Card>
            )}
        </div>
    );
}

const LOG_KINDS: Record<ProjectLog['kind'], string> = { pengajuan: 'Pengajuan', status: 'Status', anggaran: 'Realisasi', tugas: 'Tugas', meeting: 'Meeting', tim: 'Tim', dokumen: 'Dokumen', feedback: 'Feedback' };

function HistoryCard({ logs }: { logs: ProjectLog[] }) {
    const [kind, setKind] = useState<ProjectLog['kind'] | null>(null);
    const kinds = (Object.keys(LOG_KINDS) as ProjectLog['kind'][]).filter((k) => logs.some((l) => l.kind === k));
    return (
        <Card title="Riwayat" flush>
            {kinds.length > 1 && (
                <div role="group" aria-label="Saring riwayat" className="flex flex-wrap gap-2 px-5 pb-4 sm:px-6">
                    <Pill on={!kind} count={logs.length} onClick={() => setKind(null)}>
                        Semua
                    </Pill>
                    {kinds.map((k) => (
                        <Pill key={k} on={kind === k} count={logs.filter((l) => l.kind === k).length} onClick={() => setKind(kind === k ? null : k)}>
                            {LOG_KINDS[k]}
                        </Pill>
                    ))}
                </div>
            )}
            {logs.length ? (
                <ul>
                    {logs
                        .filter((l) => !kind || l.kind === kind)
                        .map((l) => (
                            <LogItem key={l.id} log={l} />
                        ))}
                </ul>
            ) : (
                <NoLogs />
            )}
        </Card>
    );
}

function DocumentsCard({ project, documents, canManage, onAdd }: { project: Project; documents: Document[]; canManage: boolean; onAdd: () => void }) {
    return (
        <Card
            title="Dokumen"
            flush
            action={
                canManage && (
                    <Button variant="outline" onClick={onAdd}>
                        <Plus /> Tambah tautan
                    </Button>
                )
            }
        >
            {documents.length ? (
                <ul>
                    {documents.map((d) => (
                        <DocumentItem key={d.id} document={d}>
                            {canManage && (
                                <ConfirmButton variant="ghost" icon aria-label={`Hapus ${d.name}`} url={`/proyek/${project.id}/dokumen/${d.id}`} title="Hapus tautan dokumen?" body={`"${d.name}" tidak lagi tampil di proyek ini. Berkas aslinya tidak ikut terhapus.`} confirm="Hapus tautan">
                                    <Trash2 />
                                </ConfirmButton>
                            )}
                        </DocumentItem>
                    ))}
                </ul>
            ) : (
                <NoDocuments />
            )}
        </Card>
    );
}

function FeedbackCard({ project, feedback, canAnswer }: { project: Project; feedback: Feedback[]; canAnswer: boolean }) {
    return (
        <Card title="Feedback" flush>
            <div className="px-5 pb-5 sm:px-6">
                <FeedbackForm projectId={project.id} />
            </div>
            {feedback.length ? (
                <ul>
                    {feedback.map((f) => (
                        <FeedbackItem key={f.id} feedback={f} answerUrl={canAnswer ? `/proyek/${project.id}/feedback` : undefined} />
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
