import { Link, usePage, useRemember } from '@inertiajs/react';
import clsx from 'clsx';
import { ArrowDown, ArrowUp, ListChecks } from 'lucide-react';
import { date, dayNumber, shortDate } from './format';
import { isLate, TaskLink, TaskMarks, priorities } from './project-parts';
import { TaskStatusControl } from './task-status';
import type { SharedProps, Task } from './types';
import { Avatar, Card, Dot, Empty, Pill, stepStates, taskStates } from './ui';

const RANK = { tinggi: 0, normal: 1, rendah: 2 };
const STATUS = ['terhambat', 'berjalan', 'belum', 'selesai'];
const GROUPS = {
    status: ['Status', (t: Task) => taskStates[t.status].label, (t: Task) => STATUS.indexOf(t.status)],
    proyek: ['Project', (t: Task) => t.project, undefined],
    prioritas: ['Priority', (t: Task) => `Priority ${priorities[t.priority].toLowerCase()}`, (t: Task) => RANK[t.priority]],
    orang: ['PIC', (t: Task) => t.assignee, undefined],
    '': ['Tanpa grup', () => '', undefined],
} as const;
type GroupBy = keyof typeof GROUPS;

const SORTS = {
    judul: ['Task', (a: Task, b: Task) => a.title.localeCompare(b.title)],
    orang: ['PIC', (a: Task, b: Task) => a.assignee.localeCompare(b.assignee)],
    mulai: ['Plan', (a: Task, b: Task) => a.start.localeCompare(b.start)],
    tenggat: ['Deadline', (a: Task, b: Task) => a.due.localeCompare(b.due)],
    jam: ['Jam', (a: Task, b: Task) => (b.hours ?? 0) - (a.hours ?? 0)],
    status: ['Status', (a: Task, b: Task) => STATUS.indexOf(a.status) - STATUS.indexOf(b.status)],
} as const;
type SortBy = keyof typeof SORTS;

/** Tugas terbuka dan yang baru selesai dalam satu tabel yang bisa disaring, diurutkan, dan dikelompokkan. */
export function TaskTable({ tasks }: { tasks: Task[] }) {
    const { today, running } = usePage<SharedProps>().props;
    const [group, setGroup] = useRemember<GroupBy>('status', 'tabel-kelompok');
    const [sort, setSort] = useRemember<{ by: SortBy; up: boolean }>({ by: 'tenggat', up: true }, 'tabel-urut');
    const [project, setProject] = useRemember(0, 'tabel-proyek');
    const [owner, setOwner] = useRemember(0, 'tabel-orang');
    const [lateOnly, setLateOnly] = useRemember(false, 'tabel-lewat');

    const projects = [...new Map(tasks.map((t) => [t.projectId, t.project]))].sort((a, b) => a[1].localeCompare(b[1]));
    const owners = [...new Map(tasks.map((t) => [t.assigneeId, t.assignee]))].sort((a, b) => a[1].localeCompare(b[1]));
    const scoped = tasks.filter((t) => (!project || t.projectId === project) && (!owner || t.assigneeId === owner));
    const late = scoped.filter((t) => isLate(t, today));
    const shown = [...(lateOnly ? late : scoped)].sort((a, b) => SORTS[sort.by][1](a, b) * (sort.up ? 1 : -1) || a.due.localeCompare(b.due));
    const [, of, rank] = GROUPS[group];
    const names = [...new Set(shown.map(of))].sort((a, b) => (rank ? rank(shown.find((t) => of(t) === a)!) - rank(shown.find((t) => of(t) === b)!) : a.localeCompare(b)));

    // Semua batang rencana memakai rentang yang sama, supaya bisa dibandingkan.
    const from = Math.min(...shown.map((t) => dayNumber(t.start)));
    const length = Math.max(...shown.map((t) => dayNumber(t.due))) + 1 - from;
    const at = (day: number) => Math.min(100, Math.max(0, ((day - from) / length) * 100));

    return (
        <Card flush>
            <div className="space-y-3 px-5 py-4 sm:px-6">
                <div role="group" aria-label="Filter project" className="flex flex-wrap gap-2">
                    <Pill on={!project} onClick={() => setProject(0)}>
                        Semua project
                    </Pill>
                    {projects.map(([id, name]) => (
                        <Pill key={id} on={project === id} onClick={() => setProject(project === id ? 0 : id)}>
                            {running.some((p) => p.id === id) && <Dot color={running.find((p) => p.id === id)!.color} />} {name}
                        </Pill>
                    ))}
                </div>
                <div className="flex flex-wrap items-center gap-3">
                    <select aria-label="Filter PIC" className="control w-full! sm:w-56!" value={owner} onChange={(e) => setOwner(Number(e.target.value))}>
                        <option value={0}>Semua orang</option>
                        {owners.map(([id, name]) => (
                            <option key={id} value={id}>
                                {name}
                            </option>
                        ))}
                    </select>
                    <Pill on={lateOnly} count={late.length} disabled={!late.length && !lateOnly} onClick={() => setLateOnly(!lateOnly)}>
                        Overdue
                    </Pill>
                    <select aria-label="Group by" className="control w-full! sm:ml-auto sm:w-64!" value={group} onChange={(e) => setGroup(e.target.value as GroupBy)}>
                        {Object.entries(GROUPS).map(([id, [label]]) => (
                            <option key={id} value={id}>
                                {id ? `Grup: ${label}` : label}
                            </option>
                        ))}
                    </select>
                </div>
            </div>
            {shown.length ? (
                <div className="relative overflow-x-auto">
                    {/* Di ponsel tiap task jadi satu blok: judul, lalu PIC, deadline, jam, dan status, tanpa geser ke samping. */}
                    <table className="w-full text-left max-sm:block sm:min-w-[60rem]">
                        <thead className="max-sm:block">
                            <tr className="border-t border-border-faint text-xs text-caption-foreground max-sm:flex max-sm:flex-wrap max-sm:px-3">
                                {(Object.keys(SORTS) as SortBy[]).map((by) => {
                                    const on = sort.by === by;
                                    const Icon = sort.up ? ArrowUp : ArrowDown;
                                    return (
                                        <th key={by} scope="col" aria-sort={on ? (sort.up ? 'ascending' : 'descending') : undefined} className="font-medium first:pl-3 last:pr-3 sm:first:pl-4">
                                            <button type="button" onClick={() => setSort({ by, up: on ? !sort.up : true })} className={clsx('inline-flex items-center gap-1 rounded-md px-2 py-2.5 hover:text-foreground', on && 'font-semibold text-foreground')}>
                                                {SORTS[by][0]}
                                                {on && <Icon aria-hidden className="size-3.5" />}
                                            </button>
                                        </th>
                                    );
                                })}
                            </tr>
                        </thead>
                        {names.map((name) => {
                            const list = shown.filter((t) => of(t) === name);
                            return (
                                <tbody key={name} className="max-sm:block">
                                    {name && (
                                        <tr className="max-sm:block">
                                            <th colSpan={6} scope="rowgroup" className="border-t border-border-faint bg-secondary px-5 py-2 text-xs font-semibold text-secondary-foreground max-sm:block sm:px-6">
                                                {name} <span className="font-medium tabular-nums">{list.length}</span>
                                            </th>
                                        </tr>
                                    )}
                                    {list.map((t) => (
                                        <tr key={t.id} className="border-t border-border-faint hover:bg-secondary max-sm:flex max-sm:flex-wrap max-sm:items-center max-sm:gap-x-3 max-sm:gap-y-2 max-sm:px-5 max-sm:py-3 sm:*:px-2 sm:*:py-2.5 sm:*:first:pl-6 sm:*:last:pr-5">
                                            <td className="max-w-80 max-sm:basis-full">
                                                <TaskLink task={t} />
                                                {group !== 'proyek' && (
                                                    <Link href={`/proyek/${t.projectId}`} className="block w-fit text-xs text-primary-text underline-offset-4 hover:underline">
                                                        {t.project}
                                                    </Link>
                                                )}
                                                {/* Jam punya kolomnya sendiri. */}
                                                <TaskMarks task={{ ...t, hours: null }} className="mt-1" />
                                            </td>
                                            <td>
                                                <span className="flex items-center gap-2">
                                                    <Avatar name={t.assignee} /> {t.assignee}
                                                </span>
                                            </td>
                                            <td className="w-32 max-sm:hidden">
                                                <span aria-hidden title={`${shortDate(t.start)} – ${shortDate(t.due)}`} className="relative block h-2 w-28 rounded-full bg-track">
                                                    <span className={clsx('absolute inset-y-0 min-w-1 rounded-full', stepStates[t.state].bar)} style={{ left: `${at(dayNumber(t.start))}%`, right: `${100 - at(dayNumber(t.due) + 1)}%` }} />
                                                    <span className="absolute -inset-y-1 w-px bg-accent" style={{ left: `${at(dayNumber(today))}%` }} />
                                                </span>
                                                <span className="sr-only">Mulai {date(t.start)}</span>
                                            </td>
                                            <td className={clsx('whitespace-nowrap tabular-nums', isLate(t, today) && 'font-semibold text-destructive-text')}>
                                                {shortDate(t.due)}
                                                {isLate(t, today) && <span className="sr-only">, overdue</span>}
                                            </td>
                                            <td className="tabular-nums max-sm:text-caption-foreground">
                                                {t.hours ?? '–'}
                                                <span className="sm:hidden"> jam</span>
                                            </td>
                                            <td className="max-sm:basis-full">
                                                <TaskStatusControl task={t} quick />
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            );
                        })}
                    </table>
                </div>
            ) : (
                <div className="border-t border-border-faint">
                    <Empty icon={ListChecks} title="Tidak ada task yang cocok">
                        Longgarkan filter untuk melihat task lain.
                    </Empty>
                </div>
            )}
        </Card>
    );
}
