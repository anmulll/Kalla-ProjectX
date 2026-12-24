import { Head, useForm, usePage } from '@inertiajs/react';
import clsx from 'clsx';
import { Check, CheckCircle2, MessageSquare } from 'lucide-react';
import { useState } from 'react';
import { date, daysBetween, rupiah, rupiahShort, shortDate } from '../format';
import { FeedbackForm } from '../feedback-form';
import { EventModal } from '../event-modal';
import { DocumentItem, FeedbackItem, isCurrent, isLate, MeetingItem, NoDocuments, NoMeetings, NoTasks, phasesOf, SectionLink, tomorrow, type Document, type Feedback, type ProjectProps } from '../project-parts';
import { TaskStatusControl } from '../task-status';
import { Timeline, type Bar } from '../timeline';
import type { Approval, CalendarEvent, Project, SharedProps, Task } from '../types';
import { Avatar, Badge, Button, Card, ConfirmButton, Empty, Field, Figure, FormActions, Modal, MoneyInput, PageHeader, Progress, projectState, StepBar, StepLegend, taskStates } from '../ui';

// Letak kartu di grid. Layar lebar: kiri dan kanan berpasangan per baris. Tablet: yang lebar satu baris, yang lain berdua.
const WIDE = 'col-span-2 md:col-span-6 xl:col-span-2 xl:col-start-1';
const LEFT = 'col-span-2 md:col-span-3 xl:col-span-2 xl:col-start-1';
const RIGHT = 'col-span-2 md:col-span-3 xl:col-span-2 xl:col-start-3';

const PENDING = { proyek_baru: 'proyek baru', jadwal: 'perubahan jadwal', anggaran: 'perubahan anggaran' };

/** Ringkasan satu proyek. Setiap kartu menampilkan yang terpenting dan menuju halaman detailnya. */
export default function ProjectPage({ project, tasks, documents, feedback, meetings, people, canSchedule, pending, canManage }: ProjectProps) {
    const { today } = usePage<SharedProps>().props;
    const [modal, setModal] = useState<'change' | 'spent' | 'meeting' | null>(null);
    const close = () => setModal(null);
    const allDone = tasks.length > 0 && tasks.every((t) => t.status === 'selesai');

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

            {/* Satu grid untuk semua kartu, supaya garis kolom dan tinggi baris sama. dense mengisi tempat Timeline bila proyek belum punya tugas. */}
            <div className="grid grid-flow-dense grid-cols-2 gap-4 md:grid-cols-6 xl:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))]">
                <StateCard project={project} pending={pending} />
                <ProgressCard project={project} />
                <BudgetCard project={project} onUpdate={canManage ? () => setModal('spent') : undefined} />
                <ScheduleCard project={project} today={today} />
                {tasks.length > 0 && <PhaseCard project={project} tasks={tasks} today={today} />}
                <MeetingCard project={project} meetings={meetings} today={today} onAdd={canSchedule ? () => setModal('meeting') : undefined} />
                <TaskCard project={project} tasks={tasks} today={today} />
                <TeamCard project={project} tasks={tasks} today={today} />
                <FeedbackCard project={project} feedback={feedback} tall={tasks.length === 0} />
                <DocumentCard project={project} documents={documents} />
            </div>

            {modal === 'change' && <ChangeModal project={project} pending={pending} onClose={close} />}
            {modal === 'spent' && <SpentModal project={project} onClose={close} />}
            {modal === 'meeting' && <EventModal project={project} people={people} on={tomorrow(today)} onClose={close} />}
        </>
    );
}

function StateCard({ project, pending }: { project: ProjectProps['project']; pending: Approval['type'][] }) {
    const notes = [
        project.blocked > 0 && (['warning', `${project.blocked} tugas terhambat`] as const),
        project.overBudget && (['danger', 'Melebihi anggaran'] as const),
        ...pending.map((type) => ['info', `Pengajuan ${PENDING[type]} menunggu keputusan`] as const),
    ].filter((n) => !!n);
    return (
        <Figure label="Kondisi" value={projectState(project).label} className="col-span-2 md:col-span-6 xl:col-span-1">
            {project.description && <p className="max-w-[70ch] grow text-secondary-foreground">{project.description}</p>}
            {notes.length > 0 && (
                <div className="flex flex-wrap gap-2">
                    {notes.map(([tone, text]) => (
                        <Badge key={text} tone={tone}>
                            {text}
                        </Badge>
                    ))}
                </div>
            )}
        </Figure>
    );
}

function ProgressCard({ project }: { project: Project }) {
    const plan = project.tasks ? Math.floor((project.planned / project.tasks) * 100) : 0;
    return (
        <Figure label="Tugas selesai" value={`${project.progress}%`} className="md:col-span-2 xl:col-span-1">
            <div className="grow text-xs text-caption-foreground tabular-nums">
                <StepBar steps={project.steps} plan={plan} label="Tugas selesai" className="mb-3" />
                <p className="text-secondary-foreground">
                    {project.done} dari {project.tasks} tugas
                </p>
                <p className="mt-1">Rencana hari ini {plan}%</p>
                <StepLegend steps={project.steps} className="mt-2" />
            </div>
        </Figure>
    );
}

/** onUpdate hanya ada bila pengguna boleh memperbarui realisasi. */
function BudgetCard({ project, onUpdate }: { project: Project; onUpdate?: () => void }) {
    const value = Math.round((project.spent / project.budget) * 100);
    const left = project.budget - project.spent;
    return (
        <Figure label="Anggaran terpakai" value={`${value}%`} className="md:col-span-2 xl:col-span-1">
            <div className="grow text-xs text-caption-foreground tabular-nums">
                <Progress value={value} tone={project.overBudget ? 'danger' : 'info'} label="Anggaran terpakai" className="mb-3" />
                <p className="text-balance text-secondary-foreground">
                    {rupiahShort(project.spent)} dari {rupiahShort(project.budget)}
                </p>
                <p className={clsx('mt-1', left < 0 && 'text-destructive-text')}>{left < 0 ? `Lebih ${rupiahShort(-left)}` : `Sisa ${rupiahShort(left)}`}</p>
                {onUpdate && (
                    <button type="button" onClick={onUpdate} className="-mb-2 rounded-md py-2 font-medium text-primary-text underline-offset-4 hover:underline">
                        Perbarui realisasi
                    </button>
                )}
            </div>
        </Figure>
    );
}

function ScheduleCard({ project, today }: { project: Project; today: string }) {
    const running = project.status === 'berjalan';
    const left = daysBetween(today, project.end);
    const length = daysBetween(project.start, project.end);
    const passed = Math.min(100, Math.max(0, Math.floor((daysBetween(project.start, today) / length) * 100)));
    return (
        <Figure label={!running ? 'Lama proyek' : left < 0 ? 'Lewat tenggat' : 'Sisa waktu'} value={`${running ? Math.abs(left) : length} hari`} className="col-span-2 xl:col-span-1">
            <div className="grow text-xs text-caption-foreground tabular-nums">
                {running && <Progress value={passed} tone={left < 0 ? 'danger' : 'info'} label="Waktu terpakai" className="mb-3" />}
                <p className="text-secondary-foreground">Mulai {date(project.start)}</p>
                <p className="mt-1 text-secondary-foreground">Tenggat {date(project.end)}</p>
            </div>
        </Figure>
    );
}

/** Satu batang per tahap. Tugas satu per satu ada di halaman Timeline. */
function PhaseCard({ project, tasks, today }: { project: Project; tasks: Task[]; today: string }) {
    const bars = phasesOf(tasks).map((name, id): Bar => {
        const list = tasks.filter((t) => t.phase === name);
        const done = list.filter((t) => t.status === 'selesai').length;
        const blocked = list.filter((t) => t.status === 'terhambat').length;
        const late = list
            .filter((t) => isLate(t, today))
            .map((t) => t.due)
            .sort()[0];
        const started = list.some((t) => t.status !== 'belum');
        const [tone, state]: [Bar['tone'], string] =
            done === list.length
                ? ['success', 'Selesai']
                : late
                  ? ['danger', `Lewat ${daysBetween(late, today)} hari`]
                  : blocked
                    ? ['warning', 'Terhambat']
                    : started
                      ? ['info', 'Berjalan']
                      : ['neutral', 'Belum mulai'];
        return {
            id,
            label: name,
            note: `${done} dari ${list.length} tugas, ${state.toLowerCase()}`,
            start: list.map((t) => t.start).sort()[0],
            end: list.map((t) => t.due).sort().at(-1)!,
            tone,
            state,
            tip: `${done} dari ${list.length} tugas selesai${blocked ? `, ${blocked} terhambat` : ''}`,
            progress: Math.floor((done / list.length) * 100),
            steps: list,
            lateSince: late,
            href: `/proyek/${project.id}/timeline`,
        };
    });
    return (
        <Card
            title="Timeline"
            className={WIDE}
            note="per tahap"
            action={
                <SectionLink project={project} section="timeline">
                    Lihat per tugas
                </SectionLink>
            }
        >
            <Timeline percent today={today} deadline={project.end} groups={[{ bars }]} />
        </Card>
    );
}

const SHOWN = 5;

function TaskCard({ project, tasks, today }: { project: Project; tasks: Task[]; today: string }) {
    const count = (status: Task['status']) => tasks.filter((t) => t.status === status).length;
    const note = (['terhambat', 'berjalan', 'belum', 'selesai'] as const).flatMap((s) => (count(s) ? `${count(s)} ${taskStates[s].label.toLowerCase()}` : [])).join(', ');
    // Yang lewat tenggat, lalu terhambat, lalu berjalan, lalu belum mulai.
    const rank = (t: Task) => (isLate(t, today) ? 0 : ['terhambat', 'berjalan', 'belum'].indexOf(t.status) + 1);
    const open = tasks.filter((t) => t.status !== 'selesai').sort((a, b) => rank(a) - rank(b) || a.due.localeCompare(b.due));
    return (
        <Card
            title="Tugas"
            className={WIDE}
            note={note}
            flush
            action={
                <SectionLink project={project} section="tugas">
                    Lihat semua tugas
                </SectionLink>
            }
        >
            {open.length ? (
                <ul>
                    {open.slice(0, SHOWN).map((t) => (
                        <li key={t.id} className="grid gap-x-5 gap-y-2 border-t border-border-faint px-5 py-3 sm:grid-cols-[minmax(0,1fr)_7rem_9rem] sm:items-center sm:px-6">
                            <div className="min-w-0">
                                <p className="font-medium">{t.title}</p>
                                <p className="text-xs text-caption-foreground">{t.assignee}</p>
                                {t.reason && <p className="mt-1 text-xs text-warning-soft-foreground">Terhambat: {t.reason}</p>}
                            </div>
                            <p className={clsx('text-xs tabular-nums', isLate(t, today) ? 'font-semibold text-destructive-text' : 'text-caption-foreground')}>
                                Tenggat {shortDate(t.due)}
                                {isLate(t, today) && <span className="block">Lewat {daysBetween(t.due, today)} hari</span>}
                            </p>
                            <div>
                                <TaskStatusControl task={t} />
                            </div>
                        </li>
                    ))}
                    {open.length > SHOWN && <li className="border-t border-border-faint px-5 py-3 text-xs text-caption-foreground sm:px-6">{open.length - SHOWN} tugas lain belum selesai.</li>}
                </ul>
            ) : tasks.length ? (
                <Empty icon={CheckCircle2} title="Semua tugas sudah selesai" />
            ) : (
                <NoTasks status={project.status} />
            )}
        </Card>
    );
}

function MeetingCard({ project, meetings, today, onAdd }: { project: Project; meetings: CalendarEvent[]; today: string; onAdd?: () => void }) {
    const next = meetings.filter((m) => !m.past);
    // Bila hanya satu yang akan datang, meeting terakhir ikut ditampilkan.
    const shown = next.length === 1 ? [...next, ...meetings.filter((m) => m.past).slice(-1)] : next.slice(0, 3);
    return (
        <Card
            title="Meeting"
            className={RIGHT}
            footer={onAdd && <Button onClick={onAdd}>Jadwalkan meeting</Button>}
            note={next.length > 0 && `${next.length} akan datang`}
            flush
            action={
                <SectionLink project={project} section="meeting">
                    Lihat jadwal
                </SectionLink>
            }
        >
            {next.length ? (
                <ul>
                    {shown.map((m) => (
                        <MeetingItem key={m.id} meeting={m} today={today} />
                    ))}
                </ul>
            ) : (
                <NoMeetings status={project.status} />
            )}
        </Card>
    );
}

function TeamCard({ project, tasks, today }: { project: Project; tasks: Task[]; today: string }) {
    const shown = project.team.slice(0, SHOWN);
    return (
        <Card
            title="Tim"
            className={RIGHT}
            note={`${project.team.length} orang`}
            flush
            action={
                <SectionLink project={project} section="tim">
                    Lihat tim
                </SectionLink>
            }
        >
            <ul>
                {shown.map((m) => {
                    const now = tasks.filter((t) => t.assigneeId === m.id && isCurrent(t, today));
                    return (
                        <li key={m.id} className="flex gap-3 border-t border-border-faint px-5 py-3 sm:px-6">
                            <Avatar name={m.name} />
                            <div className="min-w-0 text-xs text-caption-foreground">
                                <p className="text-sm font-medium text-foreground">{m.name}</p>
                                <p>{m.role}</p>
                                {now.map((t) => (
                                    <p key={t.id} className={clsx('mt-1', isLate(t, today) ? 'text-destructive-text' : t.status === 'terhambat' ? 'text-warning-soft-foreground' : 'text-secondary-foreground')}>
                                        {t.title}, {[isLate(t, today) && `lewat ${daysBetween(t.due, today)} hari`, t.status !== 'belum' && taskStates[t.status].label.toLowerCase()].filter(Boolean).join(', ')}
                                    </p>
                                ))}
                            </div>
                        </li>
                    );
                })}
                {project.team.length > SHOWN && <li className="border-t border-border-faint px-5 py-3 text-xs text-caption-foreground sm:px-6">{project.team.length - SHOWN} orang lainnya.</li>}
            </ul>
        </Card>
    );
}

/** tall: setinggi Tim dan Dokumen di sebelahnya, untuk proyek tanpa Timeline. */
function FeedbackCard({ project, feedback, tall }: { project: Project; feedback: Feedback[]; tall: boolean }) {
    const [writing, setWriting] = useState(false);
    return (
        <Card
            title="Feedback"
            className={clsx(LEFT, tall && 'xl:row-span-2')}
            footer={writing ? <FeedbackForm projectId={project.id} onCancel={() => setWriting(false)} onSent={() => setWriting(false)} /> : <Button onClick={() => setWriting(true)}>Beri feedback</Button>}
            note={feedback.length > 0 && `${feedback.length} pesan`}
            flush
            action={
                <SectionLink project={project} section="feedback">
                    Lihat semua feedback
                </SectionLink>
            }
        >
            {feedback.length ? (
                <ul>
                    {feedback.slice(0, 2).map((f) => (
                        <FeedbackItem key={f.id} feedback={f} />
                    ))}
                </ul>
            ) : tall ? (
                <Empty icon={MessageSquare} title="Belum ada feedback" />
            ) : (
                <p className="border-t border-border-faint px-5 py-4 text-caption-foreground sm:px-6">Belum ada feedback. Pesan untuk tim proyek akan muncul di sini.</p>
            )}
        </Card>
    );
}

function DocumentCard({ project, documents }: { project: Project; documents: Document[] }) {
    return (
        <Card
            title="Dokumen"
            className={RIGHT}
            note={documents.length > 0 && `${documents.length} tautan`}
            flush
            action={
                <SectionLink project={project} section="dokumen">
                    Lihat semua dokumen
                </SectionLink>
            }
        >
            {documents.length ? (
                <ul>
                    {documents.slice(0, 3).map((d) => (
                        <DocumentItem key={d.id} document={d} />
                    ))}
                </ul>
            ) : (
                <NoDocuments />
            )}
        </Card>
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
