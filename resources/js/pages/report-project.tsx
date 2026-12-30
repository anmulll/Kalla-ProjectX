import { usePage } from '@inertiajs/react';
import { date, dateTime, daysBetween, dueIn, rupiahShort } from '../format';
import { isBehind, isLate, phasesOf } from '../project-parts';
import { Facts, Report, ReportSection, ReportTable, WaitingTable, type Waiting } from '../report';
import type { Project, ProjectLog, Risk, SharedProps, Task } from '../types';
import { Badge, projectState, StepBar, StepLegend, taskStates } from '../ui';

type Props = {
    at: string;
    project: Project & { description: string | null };
    tasks: Task[];
    risks: Risk[];
    waiting: Waiting[];
    meeting: { title: string; at: string; decisions: string[] } | null;
    logs: ProjectLog[];
};

/** Tugas bermasalah yang ditulis satu per satu. Sisanya dijumlahkan supaya laporan tetap satu halaman. */
const SHOWN = 6;
const RISKS = 3;

export default function ReportProject({ at, project, tasks, risks, waiting, meeting, logs }: Props) {
    const { today } = usePage<SharedProps>().props;
    const state = projectState(project);
    const plan = project.tasks ? Math.floor((project.planned / project.tasks) * 100) : 0;
    // Proyek yang tidak berjalan tidak punya tugas terlambat.
    const running = project.status === 'berjalan';
    const trouble = running ? tasks.filter((t) => isLate(t, today) || isBehind(t, today) || t.status === 'terhambat').sort((a, b) => a.due.localeCompare(b.due)) : [];
    return (
        <Report title={project.name} kind="Project report" at={at} back={`/proyek/${project.id}`} badge={<Badge tone={state.tone}>{state.label}</Badge>}>
            <p className="max-w-[75ch]">
                Unit user:  {project.unit}. PM:  {project.manager}. {project.description}
            </p>
            <Facts
                items={[
                    ['Task done', `${project.progress}%`, `${project.done} dari ${project.tasks}, plan ${plan}%. Menurut durasi task ${project.work.done}%, plan ${project.work.plan}%`],
                    ['Actual', rupiahShort(project.spent), `${Math.round((project.spent / project.budget) * 100)}% dari ${rupiahShort(project.budget)}`],
                    ['Sisa budget', project.overBudget ? `Over ${rupiahShort(project.spent - project.budget)}` : rupiahShort(project.budget - project.spent), project.overBudget ? 'Over budget' : `${100 - Math.round((project.spent / project.budget) * 100)}% belum terpakai`],
                    ['Deadline', date(project.end), project.forecastEnd ? `Estimasi selesai ${date(project.forecastEnd)}, overdue ${daysBetween(project.end, project.forecastEnd)} hari` : running ? dueIn(today, project.end) : `Mulai ${date(project.start)}`],
                ]}
            />
            {project.steps.length > 0 && (
                <div>
                    <StepBar steps={project.steps} plan={plan} label="Task done" className="mb-3" />
                    <StepLegend steps={project.steps} />
                </div>
            )}

            {tasks.length > 0 && (
                <ReportSection title="Phase">
                    <ReportTable
                        head={['Phase', 'Done', 'Mulai', 'Deadline', 'Status']}
                        rows={phasesOf(tasks).map((phase) => {
                            const list = tasks.filter((t) => t.phase === phase);
                            const done = list.filter((t) => t.status === 'selesai').length;
                            const late = running ? list.filter((t) => isLate(t, today)).length : 0;
                            const blocked = list.filter((t) => t.status === 'terhambat').length;
                            const started = done > 0 || list.some((t) => t.status !== 'belum');
                            return {
                                key: phase,
                                cells: [
                                    <span className="font-medium">{phase}</span>,
                                    `${done} dari ${list.length}`,
                                    date(list.reduce((a, t) => (t.start < a ? t.start : a), list[0].start)),
                                    date(list.reduce((a, t) => (t.due > a ? t.due : a), list[0].due)),
                                    done === list.length ? 'Done' : [late && `${late} overdue`, blocked && `${blocked} blocked`].filter(Boolean).join(', ') || (started ? 'In Progress' : 'To Do'),
                                ],
                            };
                        })}
                    />
                </ReportSection>
            )}

            {running && (
                <ReportSection title="Need attention">
                    {trouble.length ? (
                        <>
                            <ReportTable
                                head={['Task', 'PIC', 'Deadline', 'Status', 'Issue']}
                                wide={[4]}
                                rows={trouble.slice(0, SHOWN).map((t) => ({
                                    key: t.id,
                                    cells: [
                                        <span className="font-medium">{t.title}</span>,
                                        t.assignee,
                                        <span className="whitespace-nowrap">
                                            {date(t.due)}
                                            {isLate(t, today) && <span className="block text-destructive-text">Overdue {daysBetween(t.due, today)} hari</span>}
                                        </span>,
                                        taskStates[t.status].label,
                                        t.reason ?? '–',
                                    ],
                                }))}
                            />
                            {trouble.length > SHOWN && <p className="mt-2 text-caption-foreground">{trouble.length - SHOWN} task lainnya ada di halaman project.</p>}
                        </>
                    ) : (
                        <p className="text-caption-foreground">Tidak ada task yang overdue atau blocked.</p>
                    )}
                </ReportSection>
            )}

            {risks.length > 0 && (
                <ReportSection title="Risk">
                    <ReportTable
                        head={['Risk', 'Level', 'Mitigation']}
                        wide={[2]}
                        rows={risks.slice(0, RISKS).map((r) => ({
                            key: r.id,
                            cells: [
                                <span className="font-medium">{r.title}</span>,
                                <span className="whitespace-nowrap">
                                    <span className="inline-block">{{ tinggi: 'High', sedang: 'Medium', rendah: 'Low' }[r.level]}</span>
                                    {r.status === 'terjadi' && <span className="block text-destructive-text">Occurred</span>}
                                </span>,
                                r.mitigation,
                            ],
                        }))}
                    />
                    {risks.length > RISKS && <p className="mt-2 text-caption-foreground">{risks.length - RISKS} risk lainnya ada di halaman project.</p>}
                </ReportSection>
            )}

            {waiting.length > 0 && (
                <ReportSection title="Menunggu approval">
                    <WaitingTable waiting={waiting} />
                </ReportSection>
            )}

            {meeting && meeting.decisions.length > 0 && (
                <ReportSection title="Keputusan meeting terakhir" note={`${meeting.title}, ${date(meeting.at)}`}>
                    <ul className="list-disc space-y-1 pl-4">
                        {meeting.decisions.map((d) => (
                            <li key={d}>{d}</li>
                        ))}
                    </ul>
                </ReportSection>
            )}

            {logs.length > 0 && (
                <ReportSection title="Aktivitas terakhir">
                    <ReportTable
                        head={['Waktu', 'Aktivitas']}
                        wide={[1]}
                        rows={logs.map((l) => ({
                            key: l.id,
                            cells: [
                                <span className="whitespace-nowrap tabular-nums">{dateTime(l.at)}</span>,
                                <>
                                    <span className="font-medium">{l.user}</span> {l.text}
                                </>,
                            ],
                        }))}
                    />
                </ReportSection>
            )}
        </Report>
    );
}
