import { Head, router, useForm, usePage } from '@inertiajs/react';
import clsx from 'clsx';
import { ArrowLeft, ChevronDown, FileSpreadsheet, MessageSquare, Pencil, Plus, Receipt, Trash2 } from 'lucide-react';
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { CostList, ExpenseModal, PlanModal } from '../costs';
import { Curve, curveNote } from '../curve';
import { Columns, Facets, type Column } from '../facets';
import { date, daysBetween, monthName, rupiah, rupiahShort, shortDate, shortMonth } from '../format';
import { FeedbackForm } from '../feedback-form';
import { DocumentModal } from '../document-modal';
import { TaskFlow } from '../flow';
import { EventModal } from '../event-modal';
import { ImportModal } from '../files';
import { DocumentItem, FeedbackItem, isCurrent, isLate, LogItem, MeetingItem, meetingUrl, NavPill, NoDocuments, NoLogs, NoMeetings, NoTasks, phasesOf, sectionUrl, SuggestButton, TaskLink, TaskNote, taskUrl, tomorrow, type Document, type Feedback, type ProjectProps, type Section } from '../project-parts';
import { byUrgency, cellOf, NoRisks, openRisks, RiskItem, RiskMap, RiskModal, type RiskCell } from '../risks';
import { TaskModal } from '../task-modal';
import { TaskStatusControl } from '../task-status';
import { Timeline, type Bar } from '../timeline';
import type { CalendarEvent, Delay, Expense, Member, Person, Project, ProjectBudget, ProjectLog, Risk, SharedProps, Task } from '../types';
import { Avatar, Badge, Button, Card, ConfirmButton, Empty, Field, FormActions, Modal, PageHeader, Pill, StepBar, StepLegend, taskStates } from '../ui';

/** Halaman detail satu bagian proyek: /proyek/22/tim, atau /tugas/proyek/22 untuk tugasnya. */
export default function ProjectSection({
    section,
    project,
    tasks,
    documents,
    feedback,
    meetings,
    logs,
    logCount,
    budget,
    expenseCount,
    curve,
    forecast,
    risks,
    people,
    canSchedule,
    candidates,
    kinds,
    canManage,
    canRun,
    canAnswer,
}: ProjectProps & { section: Section }) {
    const { today } = usePage<SharedProps>().props;
    const [modal, setModal] = useState<'task' | 'document' | 'import' | Task | null>(null);
    const [meeting, setMeeting] = useState<string | CalendarEvent | null>(null);
    const close = () => setModal(null);
    // Bagian yang sedang dibuka digeser ke tengah baris, supaya tidak tersembunyi di layar sempit.
    const tabs = useRef<HTMLElement>(null);
    useLayoutEffect(() => {
        const center = () => {
            const [row, on] = [tabs.current, tabs.current?.querySelector<HTMLElement>('[aria-current]')];
            if (row && on) row.scrollLeft = on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2;
        };
        center();
        // Lebar tombol berubah setelah huruf web selesai dimuat.
        document.fonts.ready.then(center);
    }, [section]);
    const addTask = canManage && (
        <Button variant="outline" onClick={() => setModal('task')}>
            <Plus /> Tambah task
        </Button>
    );
    const noTasks = <NoTasks status={project.status} />;
    const sections: Record<Section, [string, number?]> = {
        timeline: ['Timeline'],
        tugas: ['Task', tasks.length],
        meeting: ['Meeting', meetings.length],
        tim: ['Tim', project.team.length],
        anggaran: ['Budget', expenseCount],
        risiko: ['Risk', openRisks(risks).length],
        dokumen: ['Dokumen', documents.length],
        feedback: ['Feedback', feedback.length],
        riwayat: ['History', logCount],
    };

    return (
        <>
            <Head title={`${sections[section][0]} ${project.name}`} />
            <PageHeader title={project.name} scope={sections[section][0]}>
                Unit user:  {project.unit}. PM:  {project.manager}
            </PageHeader>
            <div className="mb-3 flex items-start gap-3">
                <NavPill href={`/proyek/${project.id}`}>
                    <ArrowLeft aria-hidden className="size-3.5" />
                    <span>
                        Overview<span className="max-sm:sr-only"> project</span>
                    </span>
                </NavPill>
                <span aria-hidden className="mt-1.5 h-6 border-l" />
                {/* Jarak dalamnya memberi ruang untuk garis fokus, yang kalau tidak terpotong area gulir. */}
                <nav ref={tabs} aria-label="Menu project" className="relative -m-1 flex min-w-0 gap-2 overflow-x-auto p-1 [scrollbar-width:thin] *:shrink-0">
                    {Object.entries(sections).map(([id, [label, count]]) => (
                        <NavPill key={id} href={sectionUrl(project.id, id as Section)} active={id === section}>
                            {label}
                            {count !== undefined && <span className="tabular-nums">{count}</span>}
                        </NavPill>
                    ))}
                </nav>
            </div>

            {section === 'timeline' && (
                <div className="space-y-4">
                    <TimelineCard project={project} tasks={tasks} delays={forecast.tasks} today={today} action={addTask} empty={noTasks} />
                    {curve.length > 0 && (
                        <Card title="S-Curve" note={project.status === 'berjalan' && curveNote(curve)}>
                            <Curve points={curve} today={today} table />
                        </Card>
                    )}
                </div>
            )}
            {section === 'tugas' && (
                <div className="grid grid-cols-1 gap-4">
                    {canManage && project.status === 'persiapan' && (
                        <SuggestButton className="justify-self-end" url={`/proyek/${project.id}`} />
                    )}
                    <TaskFlow tasks={tasks} first={project.problem?.id ?? null} today={today} />
                    <TasksCard
                        project={project}
                        tasks={tasks}
                        delays={forecast.tasks}
                        today={today}
                        canManage={canManage}
                        empty={noTasks}
                        onEdit={setModal}
                        action={
                            <div className="flex flex-wrap gap-2">
                                {canManage && (
                                    <Button onClick={() => setModal('import')}>
                                        <FileSpreadsheet /> Import Excel
                                    </Button>
                                )}
                                {addTask}
                            </div>
                        }
                    />
                </div>
            )}
            {section === 'meeting' && <MeetingsCard project={project} meetings={meetings} today={today} onAdd={canSchedule ? () => setMeeting(tomorrow(today)) : undefined} onEdit={setMeeting} />}
            {section === 'tim' && <TeamCard project={project} tasks={tasks} today={today} candidates={candidates} canManage={canManage} />}
            {section === 'anggaran' && <BudgetCards project={project} budget={budget} today={today} canManage={canManage} canRun={canRun} />}
            {section === 'risiko' && <RisksCard project={project} risks={risks} canManage={canManage} />}
            {section === 'dokumen' && <DocumentsCard project={project} documents={documents} canManage={canManage} onAdd={() => setModal('document')} />}
            {section === 'feedback' && <FeedbackCard project={project} feedback={feedback} canAnswer={canAnswer} />}

            {section === 'riwayat' && <HistoryCard logs={logs} />}

            {meeting && <EventModal project={project} people={people} on={meeting} onClose={() => setMeeting(null)} />}
            {modal === 'document' && <DocumentModal url={`/proyek/${project.id}/dokumen`} kinds={kinds} onClose={close} />}
            {modal === 'import' && <ImportModal projectId={project.id} what="tugas" onClose={close} />}
            {modal === 'task' && <TaskModal project={project} members={project.team} phases={phasesOf(tasks)} others={tasks} onClose={close} />}
            {modal && typeof modal === 'object' && <TaskModal project={project} members={project.team} phases={phasesOf(tasks)} others={tasks} task={modal} onClose={close} />}
        </>
    );
}

function TimelineCard({ project, tasks, delays, today, action, empty }: { project: Project; tasks: Task[]; delays: Record<number, Delay>; today: string; action: ReactNode; empty: ReactNode }) {
    const bar = (t: Task): Bar => {
        const delay = delays[t.id];
        const late = t.status !== 'selesai' && t.due < today;
        const state = taskStates[t.status];
        return {
            id: t.id,
            label: t.title,
            note: `${t.assignee}, ${late ? `overdue ${daysBetween(t.due, today)} hari` : state.label.toLowerCase()}${delay ? `, estimasi delay ${delay.days} hari` : ''}`,
            start: t.start,
            end: t.due,
            tone: late ? 'danger' : state.tone,
            state: state.label,
            tip: t.status !== 'selesai' && t.waitingFor.length ? `${state.label}, menunggu ${t.waitingFor.join(', ')}` : undefined,
            fill: t.state,
            lateSince: late ? t.due : undefined,
            alert: t.reason,
            href: taskUrl(t),
        };
    };
    return (
        <Card title="Timeline" action={action}>
            {tasks.length ? <Timeline today={today} deadline={project.end} groups={phasesOf(tasks).map((name) => ({ name, bars: tasks.filter((t) => t.phase === name).map(bar) }))} /> : empty}
        </Card>
    );
}

type TaskListProps = { project: Project; tasks: Task[]; delays: Record<number, Delay>; today: string; canManage: boolean; onEdit: (t: Task) => void };

function TasksCard({ tasks, action, empty, ...props }: TaskListProps & { action: ReactNode; empty: ReactNode }) {
    const done = tasks.every((t) => t.status === 'selesai');
    return (
        <Card title="Task" action={action} flush>
            {tasks.length ? phasesOf(tasks).map((name) => <PhaseTasks key={name} name={name} tasks={tasks.filter((t) => t.phase === name)} allDone={done} {...props} />) : empty}
        </Card>
    );
}

/** Tugas satu tahap, yang selesai di akhir. Tahap yang sudah selesai diringkas satu baris, kecuali seluruh proyeknya sudah selesai. */
function PhaseTasks({ name, project, tasks, delays, today, canManage, onEdit, allDone }: TaskListProps & { name: string; allDone: boolean }) {
    const open = tasks.filter((t) => t.status !== 'selesai');
    const finished = !open.length;
    const [shown, setShown] = useState<boolean>();
    const expanded = !finished || (shown ?? allDone);
    const head = (
        <>
            <span className="min-w-0 font-semibold">{name}</span>
            <span className="shrink-0 text-xs font-normal text-caption-foreground tabular-nums">
                {tasks.length - open.length} dari {tasks.length}
                <span className="max-sm:sr-only"> done</span>
            </span>
            <StepBar steps={tasks} label={`Task done di phase ${name}`} className="ml-auto w-24 shrink-0 sm:w-40" />
        </>
    );
    const layout = 'flex w-full items-center gap-3 px-5 py-2.5 text-left sm:px-6';
    return (
        <section aria-label={`Phase ${name}`} className="border-t border-border-faint">
            <h3 className="bg-secondary">
                {finished ? (
                    <button type="button" aria-expanded={expanded} onClick={() => setShown(!expanded)} className={clsx(layout, 'transition-colors hover:bg-muted-hover focus-visible:-outline-offset-2')}>
                        {head}
                        <ChevronDown aria-hidden className={clsx('size-4 shrink-0 text-caption-foreground transition-transform', expanded && 'rotate-180')} />
                    </button>
                ) : (
                    <span className={clsx(layout, 'pr-12! sm:pr-13!')}>{head}</span>
                )}
            </h3>
            {expanded && (
                <ul className="enter">
                    {[...open, ...tasks.filter((t) => t.status === 'selesai')].map((t) => {
                        const late = isLate(t, today);
                        return (
                            <li key={t.id} className="grid gap-x-5 gap-y-2 border-t border-border-faint px-5 py-3 sm:px-6 md:grid-cols-[minmax(0,1fr)_10rem_9.5rem_auto] md:items-center">
                                <div className="min-w-0">
                                    <TaskLink task={t} />
                                    <p className="text-xs text-caption-foreground">{t.assignee}</p>
                                    <TaskNote task={t} delay={delays[t.id]} />
                                </div>
                                <p className={clsx('text-xs tabular-nums', late ? 'font-semibold text-destructive-text' : 'text-caption-foreground')}>
                                    {shortDate(t.start)} – {shortDate(t.due)}
                                    {late && <span className="block">Overdue {daysBetween(t.due, today)} hari</span>}
                                </p>
                                <div>
                                    <TaskStatusControl task={t} />
                                </div>
                                {canManage && (
                                    <div className="flex gap-1 md:justify-end">
                                        <Button variant="ghost" icon aria-label={`Edit ${t.title}`} onClick={() => onEdit(t)}>
                                            <Pencil />
                                        </Button>
                                        <ConfirmButton
                                            variant="ghost"
                                            icon
                                            aria-label={`Hapus ${t.title}`}
                                            url={taskUrl(t)}
                                            title="Hapus task?"
                                            body={`"${t.title}" beserta evidence dan history-nya akan hilang dari project dan dari task list ${t.assignee}.`}
                                            confirm="Hapus task"
                                        >
                                            <Trash2 />
                                        </ConfirmButton>
                                    </div>
                                )}
                            </li>
                        );
                    })}
                </ul>
            )}
        </section>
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
                        <Field label="Tambah member" error={form.errors.user_id}>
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
                        <Field label="Role di project (opsional)" error={form.errors.duty}>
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
                    <MemberRow key={m.id} member={m} project={project} tasks={tasks.filter((t) => t.assigneeId === m.id)} today={today} canManage={canManage} onEdit={canManage && m.id !== project.managerId ? () => setEditing(m) : undefined} />
                ))}
            </ul>
            {editing && <DutyModal projectId={project.id} member={editing} onClose={() => setEditing(null)} />}
        </Card>
    );
}

/** onEdit hanya ada bila pengguna boleh mengubah atau mengeluarkan anggota ini. */
function MemberRow({ member: m, project, tasks, today, canManage, onEdit }: { member: Member; project: Project; tasks: Task[]; today: string; canManage: boolean; onEdit?: () => void }) {
    const done = tasks.filter((t) => t.status === 'selesai').length;
    const waiting = tasks.filter((t) => t.status === 'belum' && t.due >= today).length;
    const now = tasks.filter((t) => isCurrent(t, today));
    const rest = [waiting && `${waiting} task To Do`, done && `${done} task done`].filter(Boolean).join(', ');
    return (
        <li
            className={clsx(
                'grid grid-cols-[minmax(0,1fr)_auto] gap-x-5 gap-y-3 border-t border-border-faint px-5 py-4 sm:px-6',
                canManage ? 'md:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)_5rem] xl:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_minmax(0,1fr)_5rem]' : 'md:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] xl:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_minmax(0,1fr)]',
            )}
        >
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
                                    Deadline {shortDate(t.due)}
                                    {late && `, overdue ${daysBetween(t.due, today)} hari`}
                                </p>
                            </div>
                            <Badge tone={taskStates[t.status].tone}>{taskStates[t.status].label}</Badge>
                        </div>
                    );
                })}
                <p className="text-xs text-caption-foreground">
                    {!now.length && (tasks.length ? 'Tidak ada yang in progress. ' : 'Belum memegang task.')}
                    {rest && `${rest}.`}
                </p>
            </div>
            {tasks.length > 0 && (
                <div className="col-span-2 self-center md:col-span-1 md:col-start-2 xl:col-start-3 xl:row-start-1">
                    <StepBar steps={tasks} label={`Task done ${m.name}`} className="h-2!" />
                    <StepLegend steps={tasks} className="mt-2" />
                </div>
            )}
            {onEdit && (
                <div className="col-start-2 row-start-1 flex justify-end gap-1 self-start md:col-start-3 xl:col-start-4">
                    <Button variant="ghost" icon aria-label={`Edit role ${m.name}`} onClick={onEdit}>
                        <Pencil />
                    </Button>
                    <ConfirmButton variant="ghost" icon aria-label={`Remove ${m.name}`} url={`/proyek/${project.id}/tim/${m.id}`} errorKey="member" title="Remove dari tim?" body={`${m.name} tidak lagi bisa melihat project ini.`} confirm="Remove">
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
        <Modal title={`Role ${member.name}`} onClose={onClose}>
            <form
                className="space-y-4"
                onSubmit={(e) => {
                    e.preventDefault();
                    form.patch(`/proyek/${projectId}/tim/${member.id}`, { preserveScroll: true, onSuccess: onClose });
                }}
            >
                <Field label="Role di project ini (opsional)" error={form.errors.duty} hint="Boleh berbeda di project lain.">
                    {(p) => <input {...p} maxLength={60} placeholder="Misalnya Pengawas lapangan" value={form.data.duty} onChange={(e) => form.setData('duty', e.target.value)} />}
                </Field>
                <FormActions onCancel={onClose} busy={form.processing}>
                    Simpan role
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
                                <Button variant="ghost" icon aria-label={`Edit ${m.title}`} onClick={() => onEdit(m)}>
                                    <Pencil />
                                </Button>
                            )}
                            {m.canDelete && (
                                <ConfirmButton variant="ghost" icon aria-label={`Hapus ${m.title}`} url={`/kalender/${m.id}`} title="Hapus meeting?" body={`"${m.title}" akan hilang dari project ini dan dari calendar semua peserta.`} confirm="Hapus meeting">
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
        <div className={clsx('grid gap-4', past.length > 0 && 'xl:grid-cols-2')}>
            <Card
                title="Upcoming"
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

const LOG_KINDS: Record<ProjectLog['kind'], string> = { pengajuan: 'Request', status: 'Status', anggaran: 'Budget', tugas: 'Task', meeting: 'Meeting', tim: 'Tim', dokumen: 'Dokumen', feedback: 'Feedback', risiko: 'Risk' };

function HistoryCard({ logs }: { logs: ProjectLog[] }) {
    const [kind, setKind] = useState<ProjectLog['kind'] | null>(null);
    const [person, setPerson] = useState<string | null>(null);
    const kinds = (Object.keys(LOG_KINDS) as ProjectLog['kind'][]).map((id) => ({ id, label: LOG_KINDS[id], count: logs.filter((l) => l.kind === id && (!person || l.user === person)).length })).filter((k) => k.count || k.id === kind);
    const people = [...new Set(logs.map((l) => l.user))]
        .map((name) => ({ id: name, label: name, count: logs.filter((l) => l.user === name && (!kind || l.kind === kind)).length }))
        .filter((p) => p.count || p.id === person)
        .sort((a, b) => b.count - a.count);
    const shown = logs.filter((l) => (!kind || l.kind === kind) && (!person || l.user === person));
    return (
        <div className={clsx('grid items-start gap-4', logs.length > 0 && 'xl:grid-cols-[minmax(0,1fr)_21rem]')}>
            {logs.length > 0 && (
                <div className="grid gap-4 xl:sticky xl:top-4 xl:order-last">
                    <Card title="Tipe aktivitas">
                        <Facets label="Filter per tipe" items={kinds} value={kind} onChange={setKind} />
                    </Card>
                    <Card title="Actor" className="max-xl:hidden">
                        <Facets label="Filter per actor" items={people} value={person} onChange={setPerson} />
                    </Card>
                </div>
            )}
            <Card title="History" note={logs.length > 0 && (shown.length < logs.length ? `${shown.length} dari ${logs.length} aktivitas` : `${logs.length} aktivitas`)} flush>
                {logs.length ? (
                    <ul>
                        {shown.map((l) => (
                            <LogItem key={l.id} log={l} />
                        ))}
                    </ul>
                ) : (
                    <NoLogs />
                )}
            </Card>
        </div>
    );
}

const EXPENSES = 20;

function BudgetCards({ project, budget, today, canManage, canRun }: { project: Project; budget: ProjectBudget; today: string; canManage: boolean; canRun: boolean }) {
    const [modal, setModal] = useState<'plan' | 'add' | 'import' | Expense | null>(null);
    const [category, setCategory] = useState<string | null>(null);
    const [all, setAll] = useState(false);
    const close = () => setModal(null);
    const used = budget.categories.filter((c) => budget.expenses.some((e) => e.category === c));
    const [month, setMonth] = useState<string | null>(null);
    const list = budget.expenses.filter((e) => (!category || e.category === category) && (!month || e.date.startsWith(month)));
    // Urut dari yang terbaru. Bulan tanpa pengeluaran tetap digambar supaya jaraknya benar.
    const months: Column[] = [];
    if (budget.expenses.length) {
        const [y, m] = budget.expenses.at(-1)!.date.split('-').map(Number);
        const last = budget.expenses[0].date.slice(0, 7);
        for (let i = 0; !months.length || months.at(-1)!.id < last; i++) {
            const id = new Date(Date.UTC(y, m - 1 + i, 1)).toISOString().slice(0, 7);
            const value = budget.expenses.filter((e) => e.date.startsWith(id) && (!category || e.category === category)).reduce((sum, e) => sum + e.amount, 0);
            months.push({ id, label: shortMonth(`${id}-01`), under: !i || id.endsWith('-01') ? id.slice(0, 4) : '', name: monthName(`${id}-01`), value, shown: value ? rupiahShort(value) : 'tidak ada expense', over: value ? new Intl.NumberFormat('id-ID', { maximumFractionDigits: value < 1e7 ? 1 : 0 }).format(value / 1e6) : undefined, now: today.startsWith(id) });
        }
    }
    return (
        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
            <div className="space-y-4">
                <Card title="Breakdown budget" note={`${Math.round((project.spent / project.budget) * 100)}% terpakai`} flush footer={canManage && <Button onClick={() => setModal('plan')}>Atur breakdown</Button>}>
                    <CostList project={project} budget={budget} />
                </Card>
                {/* Batang yang terlalu rapat tidak bisa dibaca, jadi hanya setahun terakhir. */}
                {months.length > 1 && (
                    <Card title="Expense per bulan" note={`${month ? monthName(`${month}-01`) : 'klik bar untuk filter'}, angka dalam juta rupiah`} action={month && <Button onClick={() => setMonth(null)}>Semua bulan</Button>}>
                        <Columns label="Filter per bulan" items={months.slice(-12)} value={month} onChange={(id) => setMonth(month === id ? null : id)} skipEmpty />
                    </Card>
                )}
            </div>
            <Card
                title="Expense"
                note={budget.expenses.length > 0 && `${list.length} transaksi, ${rupiahShort(list.reduce((sum, e) => sum + e.amount, 0))}`}
                flush
                action={
                    canRun && (
                        <div className="flex flex-wrap gap-2">
                            <Button onClick={() => setModal('import')}>
                                <FileSpreadsheet /> Import Excel
                            </Button>
                            <Button variant="outline" onClick={() => setModal('add')}>
                                <Plus /> Catat expense
                            </Button>
                        </div>
                    )
                }
            >
                {used.length > 1 && (
                    <div role="group" aria-label="Filter expense" className="flex flex-wrap gap-2 px-5 pb-4 sm:px-6">
                        <Pill on={!category} count={budget.expenses.length} onClick={() => setCategory(null)}>
                            Semua
                        </Pill>
                        {used.map((c) => (
                            <Pill key={c} on={category === c} count={budget.expenses.filter((e) => e.category === c).length} onClick={() => setCategory(category === c ? null : c)}>
                                {c}
                            </Pill>
                        ))}
                    </div>
                )}
                {list.length ? (
                    <ul>
                        {list.slice(0, all ? undefined : EXPENSES).map((e) => (
                            <li key={e.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border-faint px-5 py-3 sm:px-6">
                                <div className="min-w-0 flex-1 basis-48">
                                    <p className="font-medium break-words">{e.note}</p>
                                    <p className="text-xs text-caption-foreground">
                                        {e.category}, {date(e.date)}, dicatat {e.user}
                                    </p>
                                </div>
                                <p className="font-semibold tabular-nums">{rupiah(e.amount)}</p>
                                {canRun && (
                                    <div className="flex gap-1">
                                        <Button variant="ghost" icon aria-label={`Edit ${e.note}`} onClick={() => setModal(e)}>
                                            <Pencil />
                                        </Button>
                                        <ConfirmButton
                                            variant="ghost"
                                            icon
                                            aria-label={`Hapus ${e.note}`}
                                            url={`/proyek/${project.id}/pengeluaran/${e.id}`}
                                            title="Hapus expense?"
                                            body={`"${e.note}" sebesar ${rupiah(e.amount)} tidak lagi dihitung dalam actual project.`}
                                            confirm="Hapus expense"
                                        >
                                            <Trash2 />
                                        </ConfirmButton>
                                    </div>
                                )}
                            </li>
                        ))}
                    </ul>
                ) : budget.expenses.length ? (
                    <Empty icon={Receipt} title="Tidak ada expense yang cocok">
                        Pilih bulan atau kategori lain.
                    </Empty>
                ) : (
                    <Empty icon={Receipt} title="Belum ada expense">
                        Setiap expense yang dicatat PM langsung menambah actual.
                    </Empty>
                )}
                {list.length > EXPENSES && (
                    <div className="border-t border-border-faint px-5 py-2 sm:px-6">
                        <Button variant="ghost" className="w-full text-xs" aria-expanded={all} onClick={() => setAll(!all)}>
                            {all ? 'Tampilkan lebih sedikit' : `Tampilkan ${list.length - EXPENSES} expense lainnya`}
                        </Button>
                    </div>
                )}
            </Card>
            {modal === 'import' && <ImportModal projectId={project.id} what="pengeluaran" onClose={close} />}
            {modal === 'plan' && <PlanModal project={project} budget={budget} onClose={close} />}
            {modal === 'add' && <ExpenseModal project={project} categories={budget.categories} today={today} onClose={close} />}
            {modal && typeof modal === 'object' && <ExpenseModal project={project} categories={budget.categories} today={today} expense={modal} onClose={close} />}
        </div>
    );
}

function RisksCard({ project, risks, canManage }: { project: Project; risks: Risk[]; canManage: boolean }) {
    const [modal, setModal] = useState<'add' | Risk | null>(null);
    const [picked, setPicked] = useState<RiskCell | null>(null);
    const open = openRisks(risks).length;
    // Kotak yang risikonya sudah pindah atau ditutup tidak lagi menyaring.
    const cell = openRisks(risks).some((r) => cellOf(r) === picked) ? picked : null;
    const shown = cell ? openRisks(risks).filter((r) => cellOf(r) === cell) : risks;
    return (
        <div className={clsx('grid items-start gap-4', open > 0 && 'xl:grid-cols-[21rem_minmax(0,1fr)]')}>
            {open > 0 && (
                <Card title="Risk matrix" action={cell && <Button onClick={() => setPicked(null)}>Semua risk</Button>}>
                    <RiskMap risks={openRisks(risks)} value={cell} onChange={setPicked} />
                </Card>
            )}
            <Card
                title="Risk"
                note={risks.length > 0 && [open && `${open} open`, risks.length > open && `${risks.length - open} closed`].filter(Boolean).join(', ')}
                flush
                action={
                    canManage && (
                        <Button variant="outline" onClick={() => setModal('add')}>
                            <Plus /> Tambah risk
                        </Button>
                    )
                }
            >
                {risks.length ? (
                    <ul>
                        {byUrgency(shown).map((r) => (
                            <RiskItem key={r.id} risk={r}>
                                {canManage && (
                                    <>
                                        {r.status !== 'ditutup' && (
                                            <Button
                                                aria-label={`Close risk ${r.title}`}
                                                onClick={() =>
                                                    // Server meminta isian lengkap. Bila ditolak (misalnya penanggung jawabnya sudah keluar tim), formulirnya dibuka.
                                                    router.patch(
                                                        `/proyek/${project.id}/risiko/${r.id}`,
                                                        { title: r.title, likelihood: r.likelihood, impact: r.impact, owner_id: r.ownerId, mitigation: r.mitigation, status: 'ditutup' },
                                                        { preserveScroll: true, onError: () => setModal(r) },
                                                    )
                                                }
                                            >
                                                Close risk
                                            </Button>
                                        )}
                                        <Button variant="ghost" icon aria-label={`Edit ${r.title}`} onClick={() => setModal(r)}>
                                            <Pencil />
                                        </Button>
                                        <ConfirmButton
                                            variant="ghost"
                                            icon
                                            aria-label={`Hapus ${r.title}`}
                                            url={`/proyek/${project.id}/risiko/${r.id}`}
                                            title="Hapus risk?"
                                            body={`"${r.title}" akan hilang dari list. Bila sudah tidak mungkin terjadi, risk-nya bisa di-close saja supaya tetap tercatat.`}
                                            confirm="Hapus risk"
                                        >
                                            <Trash2 />
                                        </ConfirmButton>
                                    </>
                                )}
                            </RiskItem>
                        ))}
                    </ul>
                ) : (
                    <NoRisks />
                )}
                {modal && <RiskModal project={project} members={project.team} risk={modal === 'add' ? undefined : modal} onClose={() => setModal(null)} />}
            </Card>
        </div>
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
                        <Plus /> Tambah dokumen
                    </Button>
                )
            }
        >
            {documents.length ? (
                <ul>
                    {documents.map((d) => (
                        <DocumentItem key={d.id} document={d}>
                            {canManage && (
                                <ConfirmButton
                                    variant="ghost"
                                    icon
                                    aria-label={`Hapus ${d.name}`}
                                    url={`/proyek/${project.id}/dokumen/${d.id}`}
                                    title="Hapus dokumen?"
                                    body={d.mime ? `"${d.name}" akan dihapus permanen.` : `"${d.name}" tidak lagi tampil di project ini. File aslinya tidak ikut terhapus.`}
                                    confirm="Hapus dokumen"
                                >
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
    const open = feedback.filter((f) => f.open).length;
    return (
        <div className="grid items-start gap-4 xl:grid-cols-[24rem_minmax(0,1fr)]">
            <Card title="Beri feedback" className="xl:sticky xl:top-4">
                <FeedbackForm projectId={project.id} />
            </Card>
            <Card title="Feedback" note={feedback.length > 0 && [`${feedback.length} pesan`, open && `${open} belum di-follow up`].filter(Boolean).join(', ')} flush>
                {feedback.length ? (
                    <ul>
                        {feedback.map((f) => (
                            <FeedbackItem key={f.id} feedback={f} answerUrl={canAnswer ? `/proyek/${project.id}/feedback` : undefined} />
                        ))}
                    </ul>
                ) : (
                    <div className="border-t border-border-faint">
                        <Empty icon={MessageSquare} title="Belum ada feedback">
                            Yang ditulis di sini terbaca oleh semua yang bisa melihat project ini.
                        </Empty>
                    </div>
                )}
            </Card>
        </div>
    );
}
