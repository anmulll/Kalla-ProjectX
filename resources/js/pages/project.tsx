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
import { DocumentItem, FeedbackItem, FULL, GRID, isBehind, isLate, LEFT, LogItem, meetingUrl, NoDocuments, NoLogs, NoMeetings, NoTasks, phasesOf, RIGHT, SectionLink, sectionUrl, TaskLink, tomorrow, WIDE, type Document, type Feedback, type ProjectProps, taskUrl } from '../project-parts';
import { TaskStatusControl } from '../task-status';
import { ApplyTemplateModal } from '../templates';
import { Timeline, type Bar } from '../timeline';
import { ProposeModal } from '../propose-modal';
import { byUrgency, NoRisks, openRisks, RiskItem } from '../risks';
import type { CalendarEvent, Closing, Person, Project, ProjectBudget, Risk, SharedProps, Task } from '../types';
import { Avatar, Badge, Button, buttonClass, Card, Empty, Field, Figure, FormActions, LinkButton, Modal, MoneyInput, PageHeader, Progress, projectState, projectStatuses, StepBar } from '../ui';

const PENDING = { proyek_baru: 'Proyek baru', jadwal: 'Perubahan jadwal', anggaran: 'Perubahan anggaran', status: 'Perubahan status', serah_terima: 'Serah terima', rencana: 'Rencana proyek' };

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
    canManage,
    canRun,
    pausedAt,
    canAnswer,
    nextStatuses,
    canResubmit,
    canAssignManager,
    managers,
    units,
    proposal,
    template,
    templates,
    repo,
    canLinkRepo,
    github,
}: ProjectProps) {
    const { today } = usePage<SharedProps>().props;
    const [modal, setModal] = useState<'change' | 'expense' | 'meeting' | 'resubmit' | 'manager' | 'template' | 'close' | 'start' | null>(null);
    const close = () => setModal(null);
    const allDone = tasks.length > 0 && tasks.every((t) => t.status === 'selesai');

    return (
        <>
            <Head title={project.name} />
            <PageHeader
                title={project.name}
                actions={
                    <>
                        <a href={`/proyek/${project.id}/laporan`} className={buttonClass({})}>
                            <Printer /> Cetak laporan
                        </a>
                        <a href={`/proyek/${project.id}/ekspor`} className={buttonClass({})}>
                            <FileSpreadsheet /> Ekspor Excel
                        </a>
                        {canAssignManager && (
                            <Button variant="outline" onClick={() => setModal('manager')}>
                                Ganti manajer
                            </Button>
                        )}
                        {canResubmit && (
                            <Button variant="primary" onClick={() => setModal('resubmit')}>
                                Perbaiki dan ajukan ulang
                            </Button>
                        )}
                        {nextStatuses.length > 0 && (
                            <Button variant="outline" onClick={() => setModal('change')}>
                                {canManage ? 'Ajukan perubahan' : 'Ajukan perubahan status'}
                            </Button>
                        )}
                        {canManage && project.status === 'persiapan' && !pending.includes('rencana') && (
                            <Button variant="primary" onClick={() => setModal('start')}>
                                <Play /> Ajukan rencana
                            </Button>
                        )}
                        {closing && allDone && !pending.includes('serah_terima') && (
                            <Button variant="primary" onClick={() => setModal('close')}>
                                <Check /> Ajukan serah terima
                            </Button>
                        )}
                    </>
                }
            >
                {project.description && <p className="max-w-[70ch] text-secondary-foreground">{project.description}</p>}
                <p>
                    Pengguna: {project.unit}. Manajer: {project.manager}
                </p>
            </PageHeader>

            {/* Satu grid untuk semua kartu, supaya garis kolom dan tinggi baris sama. dense mengisi tempat Timeline bila proyek belum punya tugas. */}
            <div className={GRID}>
                <StateCard
                    project={project}
                    tasks={tasks}
                    today={today}
                    problem={tasks.find((t) => t.id === project.problem?.id)}
                    expected={forecast.end}
                    pending={pending}
                    highRisks={openRisks(risks).filter((r) => r.level === 'tinggi').length}
                    openFeedback={feedback.filter((f) => f.open).length}
                    rejection={project.status === 'ditolak' ? proposal : null}
                />
                <div className={clsx(FULL, 'grid gap-4 md:grid-cols-3')}>
                    <ProgressCard project={project} />
                    <BudgetCard project={project} />
                    <ScheduleCard project={project} initialEnd={project.initialEnd} today={today} />
                </div>
                {tasks.length > 0 && <PhaseCard project={project} tasks={tasks} today={today} />}
                <MeetingCard project={project} meetings={meetings} today={today} onAdd={canSchedule ? () => setModal('meeting') : undefined} />
                {curve.length > 0 && (
                    <Card
                        title="Kurva-S"
                        note={project.status === 'berjalan' && curveNote(curve)}
                        className={WIDE}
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
                <CostCard project={project} budget={budget} left={tasks.length === 0} onAdd={canRun ? () => setModal('expense') : undefined} />
                <TaskCard project={project} tasks={tasks} today={today} template={template?.name} onTemplate={canManage ? () => setModal('template') : undefined} />
                <TeamCard project={project} tasks={tasks} today={today} />
                <RiskCard project={project} risks={risks} />
                <FeedbackCard project={project} feedback={feedback} canAnswer={canAnswer} />
                <DocumentCard project={project} documents={documents} />
                {repo !== undefined && <GithubCard project={project} repo={repo} github={github} canLink={!!canLinkRepo} today={today} />}
                <Card
                    title="Riwayat"
                    className={FULL}
                    note={logCount > 0 && `${logCount} kejadian`}
                    flush
                    action={
                        <SectionLink project={project} section="riwayat">
                            Lihat semua riwayat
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
            </div>

            {modal === 'change' && <ChangeModal project={project} pending={pending} types={canManage ? ['jadwal', 'anggaran', 'status'] : ['status']} nextStatuses={nextStatuses} pausedAt={pausedAt} onClose={close} />}
            {modal === 'start' && <StartModal project={project} tasks={tasks} risks={risks} budget={budget} today={today} onClose={close} />}
            {modal === 'close' && closing && <CloseModal project={project} closing={closing} onClose={close} />}
            {modal === 'manager' && <ManagerModal project={project} managers={managers} onClose={close} />}
            {modal === 'resubmit' && <ProposeModal managers={managers} units={units} templates={templates} draft={{ ...project, reason: proposal?.reason ?? '', templateId: template?.id ?? null }} onClose={close} />}
            {modal === 'template' && <ApplyTemplateModal project={project} templates={templates} onClose={close} />}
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
    highRisks,
    openFeedback,
    rejection,
}: {
    project: ProjectProps['project'];
    tasks: Task[];
    today: string;
    problem?: Task;
    expected: string | null;
    pending: ProjectProps['pending'];
    highRisks: number;
    openFeedback: number;
    rejection: ProjectProps['proposal'];
}) {
    const state = projectState(project);
    const [Icon, color] = HEADLINES[state.tone];
    const running = project.status === 'berjalan';
    const others = running ? tasks.filter((t) => t !== problem && (isBehind(t, today) || t.status === 'terhambat')).length : 0;
    const late = expected && `Proyek diperkirakan selesai ${daysBetween(project.end, expected)} hari lewat tenggat`;
    const notes = [
        others > 0 && (['warning', `${others} tugas lain bermasalah`] as const),
        project.overBudget && (['danger', 'Melebihi anggaran'] as const),
        highRisks > 0 && (['danger', `${highRisks} risiko tinggi`] as const),
        ...pending.map((type) => ['info', `${PENDING[type]} menunggu`] as const),
        openFeedback > 0 && (['warning', `${openFeedback} feedback belum ditindaklanjuti`] as const),
    ].filter((n) => !!n);
    const next = running && !problem && tasks.filter((t) => t.status !== 'selesai').sort((a, b) => a.due.localeCompare(b.due))[0];
    const held = problem ? heldBy(tasks, problem.id).length : 0;
    const message =
        project.status === 'persiapan' && !pending.includes('rencana')
            ? 'Tugas, tim, dan rincian anggaran sedang disusun. Proyek berjalan setelah rencananya disetujui.'
            : rejection?.note
              ? `Catatan ${rejection.decider}: ${rejection.note}`
              : running && !tasks.length
                ? 'Belum ada tugas, jadi kemajuannya belum bisa diukur.'
                : running && !problem && !next
                  ? 'Semua tugas sudah selesai. Proyek tinggal diserahterimakan.'
                  : null;
    return (
        <Card className={FULL}>
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
                <h2 className={clsx('flex items-center gap-3 text-metric font-bold tracking-tight', color)}>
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
                                Buka tugas penyebab
                            </LinkButton>
                        )}
                    </div>
                )}
            </div>
            {message && <p className="mt-3 max-w-[70ch] text-base text-secondary-foreground">{message}</p>}
            {(problem || next) && (
                <dl className="mt-5 grid gap-x-8 gap-y-5 border-t border-border-faint pt-5 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1.4fr)_minmax(0,1fr)]">
                    {problem ? (
                        <>
                            <Point label="Penyebab" value={<TaskLink task={problem} />}>
                                {problem.reason ??
                                    (problem.waitingFor.length
                                        ? `Menunggu ${problem.waitingFor.join(', ')}`
                                        : problem.status === 'belum' && problem.start < today
                                          ? `Seharusnya dimulai ${shortDate(problem.start)}, sekarang belum berjalan`
                                          : problem.due > project.end
                                            ? 'Tenggatnya melewati tenggat proyek'
                                            : 'Belum selesai, alasannya belum dicatat')}
                            </Point>
                            <Point
                                label="Akibat"
                                value={
                                    held ? (
                                        <Link href={sectionUrl(project.id, 'tugas')} className="underline-offset-4 hover:text-primary-text hover:underline">
                                            {held} tugas lain tertahan
                                        </Link>
                                    ) : (
                                        'Tidak menahan tugas lain'
                                    )
                                }
                            >
                                {late || 'Tenggat proyek masih bisa dicapai'}
                            </Point>
                            <Point label="Ditangani" value={problem.assignee}>
                                {isLate(problem, today) ? `Lewat tenggat ${daysBetween(problem.due, today)} hari` : `Tenggat ${shortDate(problem.due)}`}
                            </Point>
                        </>
                    ) : (
                        next && (
                            <>
                                <Point label="Tugas berikutnya" value={<TaskLink task={next} />} />
                                <Point label="Tenggatnya" value={dueIn(today, next.due)} />
                                <Point label="Ditangani" value={next.assignee} />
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
            <dt className="text-sm text-caption-foreground">{label}</dt>
            <dd className="mt-1 text-base font-semibold">{value}</dd>
            {children && <dd className="mt-0.5 text-sm text-secondary-foreground">{children}</dd>}
        </div>
    );
}

function ProgressCard({ project }: { project: Project }) {
    const plan = project.tasks ? Math.floor((project.planned / project.tasks) * 100) : 0;
    const running = project.status === 'berjalan';
    return (
        <Figure label="Tugas selesai" value={`${project.done} dari ${project.tasks}`}>
            <StepBar steps={project.steps} plan={running ? plan : undefined} label="Tugas selesai" className="h-2.5!" />
            <p className="text-sm text-secondary-foreground tabular-nums">{!running ? `${project.progress}% dari semua tugas` : project.planned > project.done ? `Seharusnya sudah ${project.planned}` : 'Sesuai rencana hari ini'}</p>
        </Figure>
    );
}

function BudgetCard({ project }: { project: Project }) {
    const value = Math.round((project.spent / project.budget) * 100);
    const left = project.budget - project.spent;
    return (
        <Figure label="Anggaran terpakai" value={`${value}%`}>
            <Progress value={value} tone={project.overBudget ? 'danger' : 'info'} label="Anggaran terpakai" className="h-2.5!" />
            <p className={clsx('text-sm tabular-nums', left < 0 ? 'font-semibold text-destructive-text' : 'text-secondary-foreground')}>
                {left < 0 ? `Lebih ${rupiahShort(-left)}` : `Sisa ${rupiahShort(left)}`} dari {rupiahShort(project.budget)}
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
        <Figure label={!running ? 'Lama proyek' : left < 0 ? 'Lewat tenggat' : 'Sisa waktu'} value={`${running ? Math.abs(left) : length} hari`}>
            {running && <Progress value={passed} tone={left < 0 ? 'danger' : 'info'} label="Waktu terpakai" className="h-2.5!" />}
            <p className="text-sm text-secondary-foreground tabular-nums">
                {running ? `Tenggat ${date(project.end)}` : `${date(project.start)} – ${date(project.end)}`}
                {project.end > initialEnd && `, mundur ${daysBetween(initialEnd, project.end)} hari dari rencana awal`}
            </p>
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
        const [tone, state]: [Bar['tone'], string] = done === list.length ? ['success', 'Selesai'] : late ? ['danger', `Lewat ${daysBetween(late, today)} hari`] : blocked ? ['warning', 'Terhambat'] : started ? ['info', 'Berjalan'] : ['neutral', 'Belum mulai'];
        return {
            id,
            label: name,
            note: `${done} dari ${list.length} tugas, ${state.toLowerCase()}`,
            start: list.map((t) => t.start).sort()[0],
            end: list
                .map((t) => t.due)
                .sort()
                .at(-1)!,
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

function TaskCard({ project, tasks, today, template, onTemplate }: { project: Project; tasks: Task[]; today: string; template?: string; onTemplate?: () => void }) {
    // Yang lewat tenggat, lalu terhambat, lalu berjalan, lalu belum mulai.
    const rank = (t: Task) => (isLate(t, today) || isBehind(t, today) ? 0 : ['terhambat', 'berjalan', 'belum'].indexOf(t.status) + 1);
    const open = tasks.filter((t) => t.status !== 'selesai').sort((a, b) => rank(a) - rank(b) || a.due.localeCompare(b.due));
    return (
        <Card
            title="Tugas"
            className={WIDE}
            note={open.length > 0 && `${open.length} belum selesai`}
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
                                <TaskLink task={t} />
                                <p className="text-sm text-caption-foreground">{t.assignee}</p>
                            </div>
                            <p className={clsx('text-sm tabular-nums', isLate(t, today) ? 'font-semibold text-destructive-text' : 'text-caption-foreground')}>{isLate(t, today) ? `Lewat ${daysBetween(t.due, today)} hari` : shortDate(t.due)}</p>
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
                <NoTasks status={project.status} template={template} onTemplate={onTemplate} />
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
                    const held = tasks.filter((t) => t.assigneeId === m.id);
                    const late = held.filter((t) => isLate(t, today)).length;
                    return (
                        <li key={m.id} className="flex items-center gap-3 border-t border-border-faint px-5 py-3 sm:px-6">
                            <Avatar name={m.name} />
                            <div className="min-w-0 flex-1">
                                <p className="font-medium">{m.name}</p>
                                <p className="text-sm text-caption-foreground">{m.role}</p>
                            </div>
                            {held.length > 0 && (
                                <div className="w-32 shrink-0 text-right text-sm tabular-nums">
                                    <StepBar steps={held} label={`Tugas selesai ${m.name}`} className="mb-2 h-2!" />
                                    {late ? <span className="font-semibold text-destructive-text">{late} lewat tenggat</span> : <span className="text-caption-foreground">{`${held.filter((t) => t.status === 'selesai').length} dari ${held.length} selesai`}</span>}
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
            className={LEFT}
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
                <p className="border-t border-border-faint px-5 py-4 text-caption-foreground sm:px-6">Belum ada feedback. Pesan untuk tim proyek akan muncul di sini.</p>
            )}
        </Card>
    );
}

/** onAdd hanya ada bila pengguna boleh mencatat pengeluaran. left: proyek tanpa tugas belum punya Kurva-S, jadi kartu ini berpasangan dengan tim. */
function CostCard({ project, budget, left, onAdd }: { project: Project; budget: ProjectBudget; left: boolean; onAdd?: () => void }) {
    return (
        <Card
            title="Rincian anggaran"
            className={left ? LEFT : RIGHT}
            footer={onAdd && <Button onClick={onAdd}>Catat pengeluaran</Button>}
            flush
            action={
                <SectionLink project={project} section="anggaran">
                    Lihat pengeluaran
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
            title="Risiko"
            className={FULL}
            note={open.length > 0 && `${open.length} terbuka`}
            flush
            action={
                <SectionLink project={project} section="risiko">
                    Lihat semua risiko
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
                <Empty icon={ShieldCheck} title="Semua risiko sudah ditutup" />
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

const CHANGES = { jadwal: 'Jadwal', anggaran: 'Anggaran', status: 'Status proyek' };
/** Akibat setiap status, dibaca manajer sebelum mengajukan. */
const EFFECTS: Partial<Record<Project['status'], string>> = {
    berjalan: 'Bila disetujui, tugas dan tim bisa dikerjakan lagi.',
    ditunda: 'Tugas, tim, dan anggaran tidak bisa diubah selama ditunda. Tenggat tidak ikut berubah.',
    dibatalkan: 'Proyek berhenti, dan pengajuan lain yang masih menunggu ikut ditarik.',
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
        <Modal title={types.length > 1 ? 'Ajukan perubahan' : 'Ajukan perubahan status'} onClose={onClose}>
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
                    <Field label="Tenggat baru" error={errors.new_value} hint={`Tenggat sekarang ${date(project.end)}. Tugas yang belum selesai ikut mundur.`}>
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
                    <Field label="Anggaran baru" error={errors.new_value} hint={`Anggaran sekarang ${rupiah(project.budget)}.`}>
                        {(p) => <MoneyInput {...p} required value={data.new_value} onValue={(v) => setData('new_value', v)} />}
                    </Field>
                )}
                {data.type === 'status' && data.new_value === 'berjalan' && (
                    <Field label="Tenggat baru (opsional)" error={errors.new_end_date} hint={`Tenggat sekarang ${date(project.end)}.${stopped > 0 ? ` Proyek berhenti ${stopped} hari.` : ''} Tugas yang belum selesai ikut mundur.`}>
                        {(p) => <input {...p} type="date" value={data.new_end_date} onChange={(e) => setData('new_end_date', e.target.value)} />}
                    </Field>
                )}
                <Field label="Alasan" error={errors.reason} hint="Dibaca Kepala ICT saat memutuskan.">
                    {(p) => <textarea {...p} rows={3} required maxLength={1000} value={data.reason} onChange={(e) => setData('reason', e.target.value)} />}
                </Field>
                <FormActions onCancel={onClose} busy={form.processing}>
                    Kirim pengajuan
                </FormActions>
            </form>
        </Modal>
    );
}

function StartModal({ project, tasks, risks, budget, today, onClose }: { project: ProjectProps['project']; tasks: Task[]; risks: ProjectProps['risks']; budget: ProjectProps['budget']; today: string; onClose: () => void }) {
    const form = useForm({ reason: '' });
    const errors: Record<string, string | undefined> = form.errors;
    const late = tasks.filter((t) => t.due < today).length;
    const planned = Object.values(budget.plan).reduce((a, b) => a + b, 0);
    const ready = tasks.length > 0 && !late;
    const facts: [string, string][] = [
        ['Tugas', tasks.length ? `${tasks.length} tugas, ${new Set(tasks.map((t) => t.assigneeId)).size} orang` : 'Belum ada'],
        ['Anggaran dirinci', `${Math.round((planned / project.budget) * 100)}% dari ${rupiahShort(project.budget)}`],
        ['Risiko dicatat', risks.length ? `${risks.length} risiko` : 'Belum ada'],
    ];
    return (
        <Modal title="Ajukan rencana" onClose={onClose}>
            <form
                className="space-y-4"
                onSubmit={(e) => {
                    e.preventDefault();
                    form.post(`/proyek/${project.id}/mulai`, { preserveScroll: true, onSuccess: onClose });
                }}
            >
                <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-3">
                    {facts.map(([label, value]) => (
                        <div key={label}>
                            <dt className="text-xs text-caption-foreground">{label}</dt>
                            <dd className="font-semibold tabular-nums">{value}</dd>
                        </div>
                    ))}
                </dl>
                <p className="text-xs text-caption-foreground">Setelah disetujui, proyek berjalan dan setiap penanggung jawab dikabari. Keterlambatan proyek diukur dari rencana ini, juga bila tenggat tugasnya digeser kemudian.</p>
                {ready ? (
                    <>
                        <Field label="Catatan" error={errors.reason ?? errors.project ?? errors.type} hint="Dibaca Kepala ICT saat memutuskan.">
                            {(p) => <textarea {...p} rows={3} required maxLength={1000} value={form.data.reason} onChange={(e) => form.setData('reason', e.target.value)} />}
                        </Field>
                        <FormActions onCancel={onClose} busy={form.processing}>
                            Ajukan rencana
                        </FormActions>
                    </>
                ) : (
                    <>
                        <p role="alert" className="text-warning-soft-foreground">
                            {late ? `${late} tugas sudah lewat tenggat sebelum proyek dimulai. Atur ulang tanggalnya lebih dulu.` : 'Tambahkan minimal satu tugas lebih dulu.'}
                        </p>
                        <div className="flex justify-end">
                            <Button onClick={onClose}>Tutup</Button>
                        </div>
                    </>
                )}
            </form>
        </Modal>
    );
}

/** Syarat serah terima, urutannya sama dengan pesan dari server. Tautannya ke tempat membereskannya. */
const CHECKS: [Exclude<keyof Closing, 'unproven'>, string, string, (projectId: number) => string][] = [
    ['tasks', 'Semua tugas selesai', 'belum selesai', (id) => sectionUrl(id, 'tugas')],
    ['unchecked', 'Semua hasil sudah diperiksa', 'belum diperiksa', () => '/tugas'],
    ['risks', 'Semua risiko ditutup', 'belum ditutup', (id) => `/proyek/${id}/risiko`],
    ['feedback', 'Semua feedback dijawab', 'belum dijawab', (id) => `/proyek/${id}/feedback`],
    ['pending', 'Tidak ada pengajuan lain yang menunggu', 'menunggu', () => '/persetujuan'],
];

function CloseModal({ project, closing, onClose }: { project: ProjectProps['project']; closing: Closing; onClose: () => void }) {
    const form = useForm({ reason: '' });
    const errors: Record<string, string | undefined> = form.errors;
    const ready = CHECKS.every(([key]) => !closing[key]);
    return (
        <Modal title="Ajukan serah terima" onClose={onClose}>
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
                                    Bereskan
                                </Link>
                            )}
                        </li>
                    ))}
                </ul>
                <p className="text-xs text-caption-foreground">
                    Biaya akhir {rupiahShort(project.spent)} dari anggaran {rupiahShort(project.budget)}.{closing.unproven > 0 && ` ${closing.unproven} tugas selesai tanpa bukti, dan Kepala ICT ikut melihatnya.`}
                </p>
                {ready && (
                    <Field label="Hasil proyek" error={errors.reason ?? errors.project ?? errors.type} hint="Dibaca Kepala ICT saat memeriksa. Setelah disetujui, proyek ini tidak bisa diubah lagi.">
                        {(p) => <textarea {...p} rows={3} required maxLength={1000} value={form.data.reason} onChange={(e) => form.setData('reason', e.target.value)} />}
                    </Field>
                )}
                {ready ? (
                    <FormActions onCancel={onClose} busy={form.processing}>
                        Ajukan serah terima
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
            <Modal title="Ganti manajer" onClose={onClose}>
                <Empty icon={Users} title="Belum ada manajer lain">
                    Departemen ICT baru punya satu Manajer Proyek.
                </Empty>
            </Modal>
        );
    return (
        <Modal title="Ganti manajer" onClose={onClose}>
            <form
                className="space-y-4"
                onSubmit={(e) => {
                    e.preventDefault();
                    form.patch(`/proyek/${project.id}/manajer`, { preserveScroll: true, onSuccess: onClose });
                }}
            >
                <Field label="Manajer baru" error={form.errors.manager_id} hint={`${project.manager} tetap di tim sebagai anggota, bersama tugas yang masih dipegangnya.`}>
                    {(p) => (
                        <select {...p} required value={form.data.manager_id} onChange={(e) => form.setData('manager_id', e.target.value)}>
                            <option value="">Pilih manajer</option>
                            {others.map((m) => (
                                <option key={m.id} value={m.id}>
                                    {m.name}
                                </option>
                            ))}
                        </select>
                    )}
                </Field>
                <FormActions onCancel={onClose} busy={form.processing}>
                    Ganti manajer
                </FormActions>
            </form>
        </Modal>
    );
}
