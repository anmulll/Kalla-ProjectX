import { Head, Link, useForm, usePage } from '@inertiajs/react';
import clsx from 'clsx';
import { Check, CheckCircle2, CircleDashed, Clock, FileSpreadsheet, Info, Play, Printer, ShieldCheck, TriangleAlert, Users } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { CostList, ExpenseModal } from '../costs';
import { Curve, curveNote } from '../curve';
import { date, dayNumber, daysBetween, dueIn, fromDayNumber, rupiah, rupiahShort, shortDate, time } from '../format';
import { FeedbackForm } from '../feedback-form';
import { heldBy } from '../flow';
import { GithubCard } from '../github';
import { EventModal } from '../event-modal';
import { DocumentItem, FeedbackItem, FULL, GRID, isBehind, isLate, LEFT, LogItem, meetingUrl, NoDocuments, NoLogs, NoMeetings, NoTasks, RIGHT, SectionLink, sectionUrl, TaskLink, tomorrow, WIDE, type Document, type Feedback, type ProjectProps, taskUrl } from '../project-parts';
import { Schedule } from '../schedule';
import { TaskStatusControl } from '../task-status';
import { byUrgency, NoRisks, openRisks, RiskItem } from '../risks';
import type { CalendarEvent, Closing, Person, Project, ProjectBudget, Risk, SharedProps, Task } from '../types';
import { hours as hoursText } from '../workload';
import { Avatar, Badge, Button, buttonClass, Card, ConfirmButton, Empty, Field, Figure, FormActions, LinkButton, Modal, MoneyInput, PageHeader, Progress, projectState, projectStatuses, StepBar } from '../ui';

const PENDING = { proyek_baru: 'Project baru', jadwal: 'Perubahan jadwal', anggaran: 'Perubahan budget', status: 'Perubahan status', serah_terima: 'Handover' };

/** Ringkasan satu proyek. Setiap kartu menampilkan yang terpenting dan menuju halaman detailnya. */
export default function ProjectPage({
    project,
    tasks,
    documents,
    feedback,
    meetings,
    logs,
    logCount,
    budget,
    curve,
    forecast,
    risks,
    people,
    canSchedule,
    pending,
    closing,
    startProblem,
    canManage,
    canRun,
    pausedAt,
    canAnswer,
    nextStatuses,
    canAssignManager,
    managers,
    repo,
    canLinkRepo,
    github,
    hours,
}: ProjectProps) {
    const { today, weekStart } = usePage<SharedProps>().props;
    const [modal, setModal] = useState<'change' | 'expense' | 'meeting' | 'manager' | 'close' | null>(null);
    const close = () => setModal(null);
    const allDone = tasks.length > 0 && tasks.every((t) => t.status === 'selesai');

    return (
        <>
            <Head title={project.name} />
            <div className={GRID}>
                    <div className={clsx(FULL, '-mb-4')}>
                        <PageHeader
                            title={project.name}
                            actions={
                                <>
                                    <a href={`/proyek/${project.id}/laporan`} className={buttonClass({})}>
                                        <Printer /> Print report
                                    </a>
                                    <a href={`/proyek/${project.id}/ekspor`} className={buttonClass({})}>
                                        <FileSpreadsheet /> Export Excel
                                    </a>
                                    {canAssignManager && (
                                        <Button variant="outline" onClick={() => setModal('manager')}>
                                            Ganti PM
                                        </Button>
                                    )}
                                    {nextStatuses.length > 0 && (
                                        <Button variant="outline" onClick={() => setModal('change')}>
                                            {canManage ? 'Request perubahan' : 'Request perubahan status'}
                                        </Button>
                                    )}
                                    {canManage && project.status === 'persiapan' && (
                                        <ConfirmButton
                                            variant="primary"
                                            method="post"
                                            url={`/proyek/${project.id}/mulai`}
                                            title="Start project?"
                                            body="Project langsung in progress, lalu Kepala ICT dan setiap PIC task diberi notif. Delay diukur dari plan saat ini."
                                            confirm="Start project"
                                        >
                                            <Play /> Start project
                                        </ConfirmButton>
                                    )}
                                    {closing && allDone && !pending.includes('serah_terima') && (
                                        <Button variant="primary" onClick={() => setModal('close')}>
                                            <Check /> Submit handover
                                        </Button>
                                    )}
                                </>
                            }
                        >
                            {project.description && <p className="max-w-[70ch] text-secondary-foreground">{project.description}</p>}
                            <p>
                                Unit user:  {project.unit}. PM:  {project.manager}
                            </p>
                        </PageHeader>
                    </div>
                        <StateCard
                            project={project}
                            tasks={tasks}
                            today={today}
                            problem={tasks.find((t) => t.id === project.problem?.id)}
                            expected={forecast.end}
                            pending={pending}
                            startProblem={startProblem}
                            highRisks={openRisks(risks).filter((r) => r.level === 'tinggi').length}
                            openFeedback={feedback.filter((f) => f.open).length}
                        />
                        <div className={clsx(FULL, 'grid gap-4 md:grid-cols-2', hours ? 'xl:grid-cols-4' : 'xl:grid-cols-3')}>
                            <ProgressCard project={project} />
                            {hours && <HoursCard hours={hours} />}
                            <BudgetCard project={project} />
                            <ScheduleCard project={project} initialEnd={project.initialEnd} today={today} />
                        </div>
                        {tasks.length > 0 && (
                            <div className={clsx(FULL, 'min-w-0')}>
                                <Schedule title="Plan" projects={[project]} tasks={tasks} today={today} weekStart={weekStart} />
                            </div>
                        )}
                        <TaskCard project={project} tasks={tasks} today={today} />
                        <TeamCard project={project} tasks={tasks} today={today} hours={hours} />
                        {curve.length > 0 && (
                            <Card
                                title="S-Curve"
                                note={project.status === 'berjalan' && curveNote(curve)}
                                className={LEFT}
                                fill
                                action={
                                    <SectionLink project={project} section="timeline">
                                        Lihat angkanya
                                    </SectionLink>
                                }
                            >
                                <Curve points={curve} today={today} />
                            </Card>
                        )}
                        <CostCard project={project} budget={budget} alone={curve.length === 0} onAdd={canRun ? () => setModal('expense') : undefined} />
                        <RiskCard project={project} risks={risks} />
                        <Card
                            title="History"
                            className={LEFT}
                            note={logCount > 0 && `${logCount} aktivitas`}
                            flush
                            action={
                                <SectionLink project={project} section="riwayat">
                                    Lihat semua history
                                </SectionLink>
                            }
                        >
                            {logs.length ? (
                                <ul>
                                    {logs.map((l) => (
                                        <LogItem key={l.id} log={l} />
                                    ))}
                                </ul>
                            ) : (
                                <NoLogs />
                            )}
                        </Card>
                        <div className={clsx(RIGHT, 'flex flex-col gap-4 *:flex-1')}>
                            <DocumentCard project={project} documents={documents} />
                            <MeetingCard project={project} meetings={meetings} today={today} onAdd={canSchedule ? () => setModal('meeting') : undefined} />
                        </div>
                        <FeedbackCard project={project} feedback={feedback} canAnswer={canAnswer} />
                        {repo !== undefined && <GithubCard project={project} repo={repo} github={github} canLink={!!canLinkRepo} today={today} />}
            </div>

            {modal === 'change' && <ChangeModal project={project} pending={pending} types={canManage ? ['jadwal', 'anggaran', 'status'] : ['status']} nextStatuses={nextStatuses} pausedAt={pausedAt} onClose={close} />}

            {modal === 'close' && closing && <CloseModal project={project} closing={closing} onClose={close} />}
            {modal === 'manager' && <ManagerModal project={project} managers={managers} onClose={close} />}
            {modal === 'expense' && <ExpenseModal project={project} categories={budget.categories} today={today} onClose={close} />}
            {modal === 'meeting' && <EventModal project={project} people={people} on={tomorrow(today)} onClose={close} />}
        </>
    );
}

const HEADLINES = {
    danger: [Clock, 'text-destructive-text'],
    warning: [TriangleAlert, 'text-warning-soft-foreground'],
    success: [CheckCircle2, 'text-primary-text'],
    info: [Info, 'text-info-soft-foreground'],
    neutral: [CircleDashed, 'text-foreground'],
} as const;

/** Kesimpulan proyek: kondisinya, lalu penyebab, akibat, dan siapa yang menangani. problem: tugas penyebabnya. rejection: catatan penolakan. */
function StateCard({
    project,
    tasks,
    today,
    problem,
    expected,
    pending,
    startProblem,
    highRisks,
    openFeedback,
}: {
    project: ProjectProps['project'];
    tasks: Task[];
    today: string;
    problem?: Task;
    expected: string | null;
    pending: ProjectProps['pending'];
    startProblem: string | null;
    highRisks: number;
    openFeedback: number;
}) {
    const state = projectState(project);
    const [Icon, color] = HEADLINES[state.tone];
    const running = project.status === 'berjalan';
    const others = running ? tasks.filter((t) => t !== problem && (isBehind(t, today) || t.status === 'terhambat')).length : 0;
    const late = expected && `Project diestimasi selesai ${daysBetween(project.end, expected)} hari melewati deadline`;
    const notes = [
        others > 0 && (['warning', `${others} task lain bermasalah`] as const),
        project.overBudget && (['danger', 'Over budget'] as const),
        highRisks > 0 && (['danger', `${highRisks} high risk`] as const),
        ...pending.map((type) => ['info', `${PENDING[type]} pending`] as const),
        openFeedback > 0 && (['warning', `${openFeedback} feedback belum di-follow up`] as const),
    ].filter((n) => !!n);
    const next = running && !problem && tasks.filter((t) => t.status !== 'selesai').sort((a, b) => a.due.localeCompare(b.due))[0];
    const held = problem ? heldBy(tasks, problem.id).length : 0;
    const message =
        project.status === 'persiapan'
            ? startProblem ?? 'Semua requirement sudah lengkap. PM bisa start project ini.'
              : running && !tasks.length
                ? 'Belum ada task, jadi progress-nya belum bisa diukur.'
                : running && !problem && !next
                  ? 'Semua task sudah done. Project tinggal di-handover.'
                  : null;
    return (
        // Tinggi barisnya mengikuti isi kartu ini.
        <Card className={clsx(FULL, 'fit:*:basis-auto!')}>
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
                <h2 className={clsx('flex items-center gap-3 text-metric font-bold tracking-tight fit:text-metric-sm', color)}>
                    <Icon aria-hidden className="size-7 shrink-0" /> {state.label}
                </h2>
                {(notes.length > 0 || problem) && (
                    <div className="flex flex-wrap items-center gap-2">
                        {notes.map(([tone, text]) => (
                            <Badge key={text} tone={tone}>
                                {text}
                            </Badge>
                        ))}
                        {problem && (
                            <LinkButton href={taskUrl(problem)} className="sm:ml-2">
                                Buka task penyebab
                            </LinkButton>
                        )}
                    </div>
                )}
            </div>
            {message && <p className="mt-3 max-w-[70ch] text-base text-secondary-foreground">{message}</p>}
            {(problem || next) && (
                <dl className="mt-5 grid gap-x-8 gap-y-5 border-t border-border-faint pt-5 fit:mt-2 fit:gap-x-5 fit:pt-2 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1.4fr)_minmax(0,1fr)]">
                    {problem ? (
                        <>
                            <Point label="Root cause" value={<TaskLink task={problem} />}>
                                {problem.reason ??
                                    (problem.waitingFor.length
                                        ? `Menunggu ${problem.waitingFor.join(', ')}`
                                        : problem.status === 'belum' && problem.start < today
                                          ? `Seharusnya dimulai ${shortDate(problem.start)}, sekarang belum in progress`
                                          : problem.due > project.end
                                            ? 'Deadline-nya melewati deadline project'
                                            : 'Belum done, alasannya belum dicatat')}
                            </Point>
                            <Point
                                label="Impact"
                                value={
                                    held ? (
                                        <Link href={sectionUrl(project.id, 'tugas')} className="underline-offset-4 hover:text-primary-text hover:underline">
                                            {held} task lain ter-block
                                        </Link>
                                    ) : (
                                        'Tidak blocking task lain'
                                    )
                                }
                            >
                                {late || 'Deadline project masih bisa dicapai'}
                            </Point>
                            <Point label="PIC" value={problem.assignee}>
                                {isLate(problem, today) ? `Overdue ${daysBetween(problem.due, today)} hari` : `Deadline ${shortDate(problem.due)}`}
                            </Point>
                        </>
                    ) : (
                        next && (
                            <>
                                <Point label="Task berikutnya" value={<TaskLink task={next} />} />
                                <Point label="Deadline-nya" value={dueIn(today, next.due)} />
                                <Point label="PIC" value={next.assignee} />
                            </>
                        )
                    )}
                </dl>
            )}
        </Card>
    );
}

function Point({ label, value, children }: { label: string; value: ReactNode; children?: ReactNode }) {
    return (
        <div>
            <dt className="text-sm fit:text-xs text-caption-foreground">{label}</dt>
            <dd className="mt-1 text-base font-semibold fit:mt-0 fit:text-sm">{value}</dd>
            {children && <dd className="mt-0.5 text-sm text-secondary-foreground fit:text-xs">{children}</dd>}
        </div>
    );
}

function ProgressCard({ project }: { project: Project }) {
    const plan = project.tasks ? Math.floor((project.planned / project.tasks) * 100) : 0;
    const running = project.status === 'berjalan';
    return (
        <Figure label="Task done" value={`${project.done} dari ${project.tasks}`}>
            <StepBar steps={project.steps} plan={running ? plan : undefined} label="Task done" className="h-2.5!" />
            <p className="text-sm text-secondary-foreground tabular-nums">{!running ? `${project.progress}% dari semua task` : project.planned > project.done ? `Seharusnya sudah ${project.planned}` : 'Sesuai plan hari ini'}</p>
        </Figure>
    );
}

function BudgetCard({ project }: { project: Project }) {
    const value = Math.round((project.spent / project.budget) * 100);
    const left = project.budget - project.spent;
    return (
        <Figure label="Budget terpakai" value={`${value}%`}>
            <Progress value={value} tone={project.overBudget ? 'danger' : 'success'} label="Budget terpakai" className="h-2.5!" />
            <p className={clsx('text-sm tabular-nums', left < 0 ? 'font-semibold text-destructive-text' : 'text-secondary-foreground')}>
                {left < 0 ? `Over ${rupiahShort(-left)}` : `Sisa ${rupiahShort(left)}`} dari {rupiahShort(project.budget)}
            </p>
        </Figure>
    );
}

function ScheduleCard({ project, initialEnd, today }: { project: Project; initialEnd: string; today: string }) {
    const running = project.status === 'berjalan';
    const left = daysBetween(today, project.end);
    const length = daysBetween(project.start, project.end);
    const passed = Math.min(100, Math.max(0, Math.floor((daysBetween(project.start, today) / length) * 100)));
    return (
        <Figure label={!running ? 'Durasi project' : left < 0 ? 'Overdue' : 'Sisa waktu'} value={`${running ? Math.abs(left) : length} hari`}>
            {running && <Progress value={passed} tone={left < 0 ? 'danger' : 'success'} label="Waktu terpakai" className="h-2.5!" />}
            <p className="text-sm text-secondary-foreground tabular-nums">
                {running ? `Deadline ${date(project.end)}` : `${date(project.start)} – ${date(project.end)}`}
                {project.end > initialEnd && `, mundur ${daysBetween(initialEnd, project.end)} hari dari plan awal`}
            </p>
        </Figure>
    );
}

function HoursCard({ hours }: { hours: Record<number, number> }) {
    const booked = Object.values(hours).filter((h) => h > 0);
    return (
        <Figure label="Jam terpakai" value={hoursText(booked.reduce((a, b) => a + b, 0))}>
            <p className="text-sm text-secondary-foreground">Lima hari kerja ke depan, {booked.length} orang</p>
        </Figure>
    );
}

const SHOWN = 5;

function TaskCard({ project, tasks, today }: { project: Project; tasks: Task[]; today: string }) {
    // Yang lewat tenggat, lalu terhambat, lalu berjalan, lalu belum mulai.
    const rank = (t: Task) => (isLate(t, today) || isBehind(t, today) ? 0 : ['terhambat', 'berjalan', 'belum'].indexOf(t.status) + 1);
    const open = tasks.filter((t) => t.status !== 'selesai').sort((a, b) => rank(a) - rank(b) || a.due.localeCompare(b.due));
    return (
        <Card
            title="Task"
            className={WIDE}
            note={open.length > 0 && `${open.length} belum done`}
            flush
            action={
                <SectionLink project={project} section="tugas">
                    Lihat semua task
                </SectionLink>
            }
        >
            {open.length ? (
                <ul>
                    {open.slice(0, SHOWN).map((t) => (
                        <li key={t.id} className="grid gap-x-5 gap-y-2 border-t border-border-faint px-5 py-3 sm:grid-cols-[minmax(0,1fr)_7rem_9rem] sm:items-center sm:px-6 fit:grid-cols-[minmax(0,1fr)_5rem_8rem] fit:gap-x-3">
                            <div className="min-w-0">
                                <TaskLink task={t} />
                                <p className="text-sm text-caption-foreground">{t.assignee}</p>
                            </div>
                            <p className={clsx('text-sm tabular-nums', isLate(t, today) ? 'font-semibold text-destructive-text' : 'text-caption-foreground')}>{isLate(t, today) ? `Overdue ${daysBetween(t.due, today)} hari` : shortDate(t.due)}</p>
                            <div>
                                <TaskStatusControl task={t} />
                            </div>
                        </li>
                    ))}
                    {open.length > SHOWN && <li className="border-t border-border-faint px-5 py-3 text-xs text-caption-foreground sm:px-6">{open.length - SHOWN} task lain belum done.</li>}
                </ul>
            ) : tasks.length ? (
                <Empty icon={CheckCircle2} title="Semua task sudah done" />
            ) : (
                <NoTasks status={project.status} />
            )}
        </Card>
    );
}

function MeetingCard({ project, meetings, today, onAdd }: { project: Project; meetings: CalendarEvent[]; today: string; onAdd?: () => void }) {
    const next = meetings.filter((m) => !m.past);
    return (
        <Card
            title="Meeting"
            className={RIGHT}
            footer={onAdd && <Button onClick={onAdd}>Jadwalkan meeting</Button>}
            note={next.length > 0 && `${next.length} upcoming`}
            flush
            action={
                <SectionLink project={project} section="meeting">
                    Lihat jadwal
                </SectionLink>
            }
        >
            {next.length ? (
                <ul>
                    {next.slice(0, 3).map((m) => (
                        <li key={m.id} className="border-t border-border-faint px-5 py-3 sm:px-6">
                            <Link href={meetingUrl(project.id, m.id)} className="font-medium underline-offset-4 hover:text-primary-text hover:underline">
                                {m.title}
                            </Link>
                            <p className="text-sm text-caption-foreground tabular-nums">
                                {m.start.slice(0, 10) <= today ? 'Hari ini' : dueIn(today, m.start)}, {time(m.start)}
                            </p>
                        </li>
                    ))}
                </ul>
            ) : (
                <NoMeetings status={project.status} />
            )}
        </Card>
    );
}

function TeamCard({ project, tasks, today, hours }: { project: Project; tasks: Task[]; today: string; hours: ProjectProps['hours'] }) {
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
                    const held = tasks.filter((t) => t.assigneeId === m.id);
                    const late = held.filter((t) => isLate(t, today)).length;
                    return (
                        <li key={m.id} className="flex items-center gap-3 border-t border-border-faint px-5 py-3 sm:px-6">
                            <Avatar name={m.name} />
                            <div className="min-w-0 flex-1">
                                <p className="font-medium">{m.name}</p>
                                <p className="text-sm text-caption-foreground">
                                    {m.role}
                                    {hours && <span className="tabular-nums">, {hoursText(hours[m.id] ?? 0)}</span>}
                                </p>
                            </div>
                            {held.length > 0 && (
                                <div className="w-32 shrink-0 text-right text-sm tabular-nums">
                                    <StepBar steps={held} label={`Task done ${m.name}`} className="mb-2 h-2!" />
                                    {late ? <span className="font-semibold text-destructive-text">{late} overdue</span> : <span className="text-caption-foreground">{`${held.filter((t) => t.status === 'selesai').length} dari ${held.length} done`}</span>}
                                </div>
                            )}
                        </li>
                    );
                })}
                {project.team.length > SHOWN && <li className="border-t border-border-faint px-5 py-3 text-xs text-caption-foreground sm:px-6">{project.team.length - SHOWN} orang lainnya.</li>}
            </ul>
        </Card>
    );
}

function FeedbackCard({ project, feedback, canAnswer }: { project: Project; feedback: Feedback[]; canAnswer: boolean }) {
    const [writing, setWriting] = useState(false);
    return (
        <Card
            title="Feedback"
            className={FULL}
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
                        <FeedbackItem key={f.id} feedback={f} answerUrl={canAnswer ? `/proyek/${project.id}/feedback` : undefined} />
                    ))}
                </ul>
            ) : (
                <p className="border-t border-border-faint px-5 py-4 text-caption-foreground sm:px-6">Belum ada feedback. Pesan untuk tim project akan muncul di sini.</p>
            )}
        </Card>
    );
}

/** onAdd hanya ada bila pengguna boleh mencatat pengeluaran. alone: tanpa Kurva-S di sebelahnya, kartunya selebar halaman. */
function CostCard({ project, budget, alone, onAdd }: { project: Project; budget: ProjectBudget; alone: boolean; onAdd?: () => void }) {
    return (
        <Card
            title="Breakdown budget"
            className={alone ? FULL : RIGHT}
            footer={onAdd && <Button onClick={onAdd}>Catat expense</Button>}
            flush
            action={
                <SectionLink project={project} section="anggaran">
                    Lihat expense
                </SectionLink>
            }
        >
            <CostList project={project} budget={budget} />
        </Card>
    );
}

function RiskCard({ project, risks }: { project: Project; risks: Risk[] }) {
    const open = byUrgency(openRisks(risks));
    return (
        <Card
            title="Risk"
            className={FULL}
            note={open.length > 0 && `${open.length} open`}
            flush
            action={
                <SectionLink project={project} section="risiko">
                    Lihat semua risk
                </SectionLink>
            }
        >
            {open.length ? (
                <ul>
                    {open.slice(0, 3).map((r) => (
                        <RiskItem key={r.id} risk={r} />
                    ))}
                </ul>
            ) : risks.length ? (
                <Empty icon={ShieldCheck} title="Semua risk sudah closed" />
            ) : (
                <NoRisks />
            )}
        </Card>
    );
}

function DocumentCard({ project, documents }: { project: Project; documents: Document[] }) {
    return (
        <Card
            title="Dokumen"
            // Di tablet kartu ini tidak berpasangan, jadi memakai satu baris penuh.
            className={clsx(RIGHT, 'md:max-xl:col-span-6')}
            note={documents.length > 0 && `${documents.length} dokumen`}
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

const CHANGES = { jadwal: 'Jadwal', anggaran: 'Budget', status: 'Status project' };
/** Akibat setiap status, dibaca manajer sebelum mengajukan. */
const EFFECTS: Partial<Record<Project['status'], string>> = {
    berjalan: 'Bila di-approve, task dan tim bisa dikerjakan lagi.',
    ditunda: 'Task, tim, dan budget tidak bisa di-edit selama on hold. Deadline tidak ikut berubah.',
    dibatalkan: 'Project berhenti, dan request lain yang masih pending ikut di-withdraw.',
};
type Change = keyof typeof CHANGES;

function ChangeModal({ project, pending, types, nextStatuses, pausedAt, onClose }: { project: ProjectProps['project']; pending: ProjectProps['pending']; types: Change[]; nextStatuses: Project['status'][]; pausedAt: string | null; onClose: () => void }) {
    const { today } = usePage<SharedProps>().props;
    const form = useForm({ type: types.find((t) => !pending.includes(t)) ?? types[0], new_value: '', new_end_date: '', reason: '' });
    // Diusulkan mundur selama proyeknya berhenti.
    const stopped = pausedAt ? daysBetween(pausedAt, today) : 0;
    const suggested = stopped > 0 ? fromDayNumber(dayNumber(project.end) + stopped) : '';
    const { data, setData, errors } = form;
    return (
        <Modal title={types.length > 1 ? 'Request perubahan' : 'Request perubahan status'} onClose={onClose}>
            <form
                className="space-y-4"
                onSubmit={(e) => {
                    e.preventDefault();
                    form.post(`/proyek/${project.id}/pengajuan`, { preserveScroll: true, onSuccess: onClose });
                }}
            >
                {types.length > 1 && (
                    <Field label="Yang diubah" error={errors.type}>
                        {(p) => (
                            <select {...p} value={data.type} onChange={(e) => setData({ ...data, type: e.target.value as Change, new_value: '' })}>
                                {types.map((t) => (
                                    <option key={t} value={t}>
                                        {CHANGES[t]}
                                    </option>
                                ))}
                            </select>
                        )}
                    </Field>
                )}
                {data.type === 'jadwal' ? (
                    <Field label="Deadline baru" error={errors.new_value} hint={`Deadline sekarang ${date(project.end)}. Task yang belum done ikut mundur.`}>
                        {(p) => <input {...p} type="date" required value={data.new_value} onChange={(e) => setData('new_value', e.target.value)} />}
                    </Field>
                ) : data.type === 'status' ? (
                    <Field label="Status baru" error={errors.new_value} hint={EFFECTS[data.new_value as Project['status']] ?? `Status sekarang ${projectStatuses[project.status].toLowerCase()}.`}>
                        {(p) => (
                            <select {...p} required value={data.new_value} onChange={(e) => setData({ ...data, new_value: e.target.value, new_end_date: e.target.value === 'berjalan' ? suggested : '' })}>
                                <option value="">Pilih status</option>
                                {nextStatuses.map((s) => (
                                    <option key={s} value={s}>
                                        {projectStatuses[s]}
                                    </option>
                                ))}
                            </select>
                        )}
                    </Field>
                ) : (
                    <Field label="Budget baru" error={errors.new_value} hint={`Budget sekarang ${rupiah(project.budget)}.`}>
                        {(p) => <MoneyInput {...p} required value={data.new_value} onValue={(v) => setData('new_value', v)} />}
                    </Field>
                )}
                {data.type === 'status' && data.new_value === 'berjalan' && (
                    <Field label="Deadline baru (opsional)" error={errors.new_end_date} hint={`Deadline sekarang ${date(project.end)}.${stopped > 0 ? ` Project berhenti ${stopped} hari.` : ''} Task yang belum done ikut mundur.`}>
                        {(p) => <input {...p} type="date" value={data.new_end_date} onChange={(e) => setData('new_end_date', e.target.value)} />}
                    </Field>
                )}
                <Field label="Alasan" error={errors.reason} hint="Dibaca Kepala ICT saat approval.">
                    {(p) => <textarea {...p} rows={3} required maxLength={1000} value={data.reason} onChange={(e) => setData('reason', e.target.value)} />}
                </Field>
                <FormActions onCancel={onClose} busy={form.processing}>
                    Submit request
                </FormActions>
            </form>
        </Modal>
    );
}

/** Syarat serah terima, urutannya sama dengan pesan dari server. Tautannya ke tempat membereskannya. */
const CHECKS: [Exclude<keyof Closing, 'unproven'>, string, string, (projectId: number) => string][] = [
    ['tasks', 'Semua task done', 'belum done', (id) => sectionUrl(id, 'tugas')],
    ['unchecked', 'Semua hasil sudah di-review', 'belum di-review', () => '/tugas'],
    ['risks', 'Semua risk closed', 'belum di-close', (id) => `/proyek/${id}/risiko`],
    ['feedback', 'Semua feedback sudah dibalas', 'belum dibalas', (id) => `/proyek/${id}/feedback`],
    ['pending', 'Tidak ada request lain yang pending', 'pending', () => '/persetujuan'],
];

function CloseModal({ project, closing, onClose }: { project: ProjectProps['project']; closing: Closing; onClose: () => void }) {
    const form = useForm({ reason: '' });
    const errors: Record<string, string | undefined> = form.errors;
    const ready = CHECKS.every(([key]) => !closing[key]);
    return (
        <Modal title="Submit handover" onClose={onClose}>
            <form
                className="space-y-4"
                onSubmit={(e) => {
                    e.preventDefault();
                    form.post(`/proyek/${project.id}/selesai`, { preserveScroll: true, onSuccess: onClose });
                }}
            >
                <ul className="space-y-2">
                    {CHECKS.map(([key, label, left, url]) => (
                        <li key={key} className="flex items-start gap-2.5">
                            {closing[key] ? <TriangleAlert aria-label="Belum" className="mt-0.5 size-4 shrink-0 text-accent-text" /> : <CheckCircle2 aria-label="Beres" className="mt-0.5 size-4 shrink-0 text-primary-icon" />}
                            <span className="min-w-0 flex-1">
                                {label}
                                {closing[key] > 0 && <span className="block text-xs text-warning-soft-foreground">{`${closing[key]} ${left}`}</span>}
                            </span>
                            {closing[key] > 0 && (
                                <Link href={url(project.id)} className="text-xs font-medium text-primary-text underline-offset-4 hover:underline">
                                    Fix
                                </Link>
                            )}
                        </li>
                    ))}
                </ul>
                <p className="text-xs text-caption-foreground">
                    Final cost {rupiahShort(project.spent)} dari budget {rupiahShort(project.budget)}.{closing.unproven > 0 && ` ${closing.unproven} task done tanpa evidence, dan Kepala ICT ikut melihatnya.`}
                </p>
                {ready && (
                    <Field label="Output project" error={errors.reason ?? errors.project ?? errors.type} hint="Dibaca Kepala ICT saat review. Setelah di-approve, project ini tidak bisa di-edit lagi.">
                        {(p) => <textarea {...p} rows={3} required maxLength={1000} value={form.data.reason} onChange={(e) => form.setData('reason', e.target.value)} />}
                    </Field>
                )}
                {ready ? (
                    <FormActions onCancel={onClose} busy={form.processing}>
                        Submit handover
                    </FormActions>
                ) : (
                    <div className="flex justify-end">
                        <Button onClick={onClose}>Tutup</Button>
                    </div>
                )}
            </form>
        </Modal>
    );
}

function ManagerModal({ project, managers, onClose }: { project: ProjectProps['project']; managers: Person[]; onClose: () => void }) {
    const form = useForm({ manager_id: '' });
    const others = managers.filter((m) => m.id !== project.managerId);
    if (!others.length)
        return (
            <Modal title="Ganti PM" onClose={onClose}>
                <Empty icon={Users} title="Belum ada PM lain">
                    Departemen ICT baru punya satu Project Manager.
                </Empty>
            </Modal>
        );
    return (
        <Modal title="Ganti PM" onClose={onClose}>
            <form
                className="space-y-4"
                onSubmit={(e) => {
                    e.preventDefault();
                    form.patch(`/proyek/${project.id}/manajer`, { preserveScroll: true, onSuccess: onClose });
                }}
            >
                <Field label="PM baru" error={form.errors.manager_id} hint={`${project.manager} tetap di tim sebagai member, bersama task yang masih dipegangnya.`}>
                    {(p) => (
                        <select {...p} required value={form.data.manager_id} onChange={(e) => form.setData('manager_id', e.target.value)}>
                            <option value="">Pilih PM</option>
                            {others.map((m) => (
                                <option key={m.id} value={m.id}>
                                    {m.name}
                                </option>
                            ))}
                        </select>
                    )}
                </Field>
                <FormActions onCancel={onClose} busy={form.processing}>
                    Ganti PM
                </FormActions>
            </form>
        </Modal>
    );
}
