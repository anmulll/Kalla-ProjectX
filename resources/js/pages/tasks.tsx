import { Head, Link, usePage, useRemember } from '@inertiajs/react';
import clsx from 'clsx';
import { CheckCircle2, ChevronDown, ListChecks, Search } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Columns, type Column } from '../facets';
import { dayNumber, dueIn, fromDayNumber, longDate, shortDate, shortMonth, weekEnd } from '../format';
import { isLate, TaskLink, TaskNote } from '../project-parts';
import { CheckButtons, TaskStatusControl } from '../task-status';
import type { Person, SharedProps, Task } from '../types';
import { Avatar, Badge, Card, Empty, PageHeader, Pill, Steps, taskStates } from '../ui';
import { useUnitFilter } from '../unit-filter';

type Worker = Person & { unit: string | null; sector: string | null; active: number; hidden: number; tasks: Task[] };
/** at: tanggal selesainya. */
type Finished = Task & { at: string };
/** proof: jumlah buktinya. */
type Unchecked = Finished & { proof: number };

/** Tim sekecil ini langsung terbuka semua. */
const SMALL_TEAM = 4;

export default function Tasks({ people: all, finished, unchecked, overload }: { people: Worker[]; finished: Finished[]; unchecked: Unchecked[]; overload: number }) {
    const { user, today } = usePage<SharedProps>().props;
    const me = all.find((p) => p.id === user!.id);
    const team = all.filter((p) => p !== me);
    const works = !!me || finished.length > 0 || user!.role === 'anggota' || user!.role === 'manajer';
    const mine = me?.tasks ?? [];
    const late = mine.filter((t) => isLate(t, today)).length;

    return (
        <>
            <Head title="Tugas" />
            <PageHeader title="Tugas">
                {works ? (mine.length ? `${mine.length} tugas Anda belum selesai${late ? `, ${late} lewat tenggat` : ''}` : 'Tidak ada tugas Anda yang belum selesai') : `${team.length} orang memegang tugas yang belum selesai`}
            </PageHeader>
            <div className="space-y-4">
                <DueCard tasks={all.flatMap((p) => p.tasks)} names={team.length > 0} today={today} />
                {works && <MyTasks id={user!.id} tasks={mine} finished={finished} active={me?.active ?? 0} overload={overload} today={today} />}
                {unchecked.length > 0 && <UncheckedTasks tasks={unchecked} />}
                {(team.length > 0 || !works) && <Team people={team} overload={overload} today={today} />}
            </div>
        </>
    );
}

const AHEAD = 14;

/** Tenggat hari ini sampai dua minggu ke depan. Yang sudah lewat menjadi satu batang di depan. names: tulis penanggung jawabnya. */
function DueCard({ tasks, names, today }: { tasks: Task[]; names: boolean; today: string }) {
    const [picked, setPicked] = useState<string | null>(null);
    const on = (id: string) => tasks.filter((t) => (id === 'lewat' ? isLate(t, today) : t.due === id)).sort((a, b) => a.due.localeCompare(b.due));
    const count = (n: number) => (n ? `${n} tugas` : 'tidak ada tenggat');
    const days = Array.from({ length: AHEAD }, (_, i) => fromDayNumber(dayNumber(today) + i));
    const late = on('lewat').length;
    const columns: Column[] = [
        { id: 'lewat', label: 'Lewat', name: 'Lewat tenggat', value: late, shown: count(late), fill: 'bg-destructive' },
        ...days.map((d, i) => {
            const n = on(d).length;
            return { id: d, label: String(Number(d.slice(8))), under: i === 0 ? 'Kini' : d.endsWith('-01') ? shortMonth(d) : '', name: longDate(d), value: n, shown: count(n), now: i === 0 };
        }),
    ];
    if (!columns.some((c) => c.value)) return null;
    // Belum dipilih: hari pertama yang ada isinya, dimulai dari yang sudah lewat.
    const selected = columns.find((c) => c.id === picked) ?? columns.find((c) => c.value)!;
    const list = on(selected.id);
    return (
        <Card title="Tenggat dua minggu ke depan" note="klik batang untuk melihat tugasnya">
            <div className="grid gap-x-8 gap-y-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
                <Columns label="Pilih hari" items={columns} value={selected.id} onChange={setPicked} />
                <section aria-label={selected.name} aria-live="polite" className="min-w-0">
                    <h3 className="pb-2 font-semibold">
                        {selected.name} <span className="text-xs font-normal text-caption-foreground">{count(list.length)}</span>
                    </h3>
                    {/* Tingginya tetap, supaya halaman tidak bergeser saat hari lain dipilih. */}
                    <ul className="h-40 overflow-y-auto">
                        {list.map((t) => (
                            <li key={t.id} className="flex items-center justify-between gap-3 border-t border-border-faint py-2">
                                <div className="min-w-0">
                                    <TaskLink task={t} fromTasks />
                                    <p className="truncate text-xs text-caption-foreground">
                                        {names && `${t.assignee}, `}
                                        {t.project}
                                        {selected.id === 'lewat' && <span className="font-semibold text-destructive-text">, {dueIn(today, t.due).toLowerCase()}</span>}
                                    </p>
                                </div>
                                <Badge tone={taskStates[t.status].tone}>{taskStates[t.status].label}</Badge>
                            </li>
                        ))}
                        {!list.length && <li className="border-t border-border-faint pt-3 text-xs text-caption-foreground">Tidak ada tugas yang jatuh tempo di hari ini.</li>}
                    </ul>
                </section>
            </div>
        </Card>
    );
}

function MyTasks({ id, tasks, finished, active, overload, today }: { id: number; tasks: Task[]; finished: Finished[]; active: number; overload: number; today: string }) {
    const sunday = weekEnd(today);
    // Setiap tugas masuk satu kelompok saja, yang pertama cocok.
    const groupOf = (t: Task) => (isLate(t, today) ? 'late' : t.status === 'belum' && t.waitingFor.length ? 'waiting' : t.status !== 'belum' || t.start <= sunday ? 'week' : 'next');
    const groups = [
        ['late', 'Lewat tenggat'],
        ['week', 'Dikerjakan minggu ini'],
        ['next', 'Berikutnya'],
        ['waiting', 'Menunggu tugas lain'],
    ] as const;
    return (
        <Card
            id={`orang-${id}`}
            className="scroll-mt-4"
            title="Tugas saya"
            note={active > 0 && `${active} aktif minggu ini`}
            action={active >= overload && <Badge tone="danger">Kelebihan beban</Badge>}
            flush
        >
            {groups.map(([group, label]) => {
                const list = tasks.filter((t) => groupOf(t) === group);
                return (
                    list.length > 0 && (
                        <Group key={group} label={label} count={list.length} danger={group === 'late'}>
                            {list.map((t) => (
                                <TaskRow key={t.id} task={t} today={today} quick />
                            ))}
                        </Group>
                    )
                );
            })}
            {!tasks.length && (
                <div className="border-t border-border-faint">
                    <Empty icon={CheckCircle2} title="Tidak ada tugas yang menunggu Anda">
                        Tugas baru dari manajer proyek akan muncul di sini dan di Notifikasi.
                    </Empty>
                </div>
            )}
            {finished.length > 0 && (
                <Group label="Baru selesai" count={finished.length}>
                    {finished.map((t) => (
                        <TaskRow key={t.id} task={t} today={today} doneAt={t.at} quick />
                    ))}
                </Group>
            )}
        </Card>
    );
}

/** Hasil tim yang menunggu keputusan manajer. Proyek baru bisa diserahterimakan setelah daftar ini kosong. */
function UncheckedTasks({ tasks }: { tasks: Unchecked[] }) {
    return (
        <Card title="Belum diperiksa" note={`${tasks.length} tugas selesai menunggu Anda`} flush>
            <ul>
                {tasks.map((t) => (
                    <li key={t.id} className="grid gap-x-5 gap-y-2 border-t border-border-faint px-5 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:px-6 xl:grid-cols-[minmax(0,1fr)_9rem_16.5rem]">
                        <div className="min-w-0">
                            <TaskLink task={t} fromTasks />
                            <p className="text-xs text-caption-foreground">
                                {t.assignee}, {t.project}
                            </p>
                        </div>
                        <p className="text-xs text-caption-foreground tabular-nums sm:text-right xl:text-left">
                            Selesai {shortDate(t.at)}
                            <span className={clsx('sm:block', !t.proof && 'text-warning-soft-foreground')}>
                                <span className="sm:hidden">, </span>
                                {t.proof ? `${t.proof} bukti` : 'belum ada bukti'}
                            </span>
                        </p>
                        <div className="sm:col-span-2 xl:col-span-1">
                            <CheckButtons task={t} />
                        </div>
                    </li>
                ))}
            </ul>
        </Card>
    );
}

function Group({ label, count, danger, children }: { label: string; count: number; danger?: boolean; children: ReactNode }) {
    return (
        <section aria-label={label}>
            <h3 className={clsx('flex items-baseline gap-2 border-t border-border-faint bg-secondary px-5 py-2 text-xs font-semibold sm:px-6', danger ? 'text-destructive-text' : 'text-secondary-foreground')}>
                {label} <span className="font-medium tabular-nums">{count}</span>
            </h3>
            <ul>{children}</ul>
        </section>
    );
}

function TaskRow({ task, today, doneAt, quick }: { task: Task; today: string; doneAt?: string; quick?: boolean }) {
    const late = isLate(task, today);
    return (
        <li
            className={clsx(
                'grid gap-x-5 gap-y-2 border-t border-border-faint px-5 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:px-6',
                quick ? 'xl:grid-cols-[minmax(0,1fr)_9rem_16.5rem]' : 'xl:grid-cols-[minmax(0,1fr)_9rem_9.5rem]',
            )}
        >
            <div className="min-w-0">
                <TaskLink task={task} fromTasks />
                <Link href={`/proyek/${task.projectId}`} className="block w-fit text-xs text-primary-text underline-offset-4 hover:underline">
                    {task.project}
                </Link>
                <TaskNote task={task} />
            </div>
            <p className={clsx('text-xs tabular-nums sm:text-right xl:text-left', late ? 'font-semibold text-destructive-text' : 'text-caption-foreground')}>
                {doneAt ? (
                    `Selesai ${shortDate(doneAt)}`
                ) : (
                    <>
                        Tenggat {shortDate(task.due)}
                        <span className="sm:block">
                            <span className="sm:hidden">, </span>
                            {dueIn(today, task.due).toLowerCase()}
                        </span>
                    </>
                )}
            </p>
            <div className="sm:col-span-2 xl:col-span-1">
                <TaskStatusControl task={task} quick={quick} />
            </div>
        </li>
    );
}

type Row = Worker & { late: Task[]; blocked: Task[] };

/** Saringan keadaan. Jumlahnya orang, bukan tugas. */
const STATES = {
    semua: ['Semua', () => true],
    lewat: ['Lewat tenggat', (p: Row) => p.late.length > 0],
    terhambat: ['Terhambat', (p: Row) => p.blocked.length > 0],
    beban: ['Kelebihan beban', (p: Row, overload: number) => p.active >= overload],
} as const;
type State = keyof typeof STATES;

function Team({ people, overload, today }: { people: Worker[]; overload: number; today: string }) {
    const [search, setSearch] = useRemember('', 'cari');
    const [state, setState] = useRemember<State>('semua', 'keadaan');
    const [toggled, setToggled] = useRemember<Record<number, boolean>>({}, 'terbuka');
    const filter = useUnitFilter(people);

    // Tautan ke satu orang (/tugas#orang-5) membuka barisnya, walaupun saringan sebelumnya menyembunyikannya.
    const [target] = useState(() => Number(window.location.hash.match(/^#orang-(\d+)$/)?.[1]));
    useEffect(() => {
        if (!people.some((p) => p.id === target)) return;
        setSearch('');
        setState('semua');
        filter.clear();
        setToggled((old) => ({ ...old, [target]: true }));
        requestAnimationFrame(() => document.getElementById(`orang-${target}`)?.scrollIntoView());
    }, [target]);

    const words = search.trim().toLowerCase();
    const has = (text: string) => text.toLowerCase().includes(words);
    const found: Row[] = people.filter(filter.matches).flatMap((p) => {
        // Nama yang cocok menampilkan semua tugasnya, selain itu hanya tugas yang cocok.
        const tasks = has(p.name) ? p.tasks : p.tasks.filter((t) => has(t.title) || has(t.project));
        return tasks.length ? [{ ...p, tasks, late: tasks.filter((t) => isLate(t, today)), blocked: tasks.filter((t) => t.status === 'terhambat') }] : [];
    });
    const shown = found.filter((p) => STATES[state][1](p, overload)).sort((a, b) => b.late.length - a.late.length || b.blocked.length - a.blocked.length || b.active - a.active || a.name.localeCompare(b.name));

    return (
        <Card title="Tugas tim" note={`${people.length} orang`} flush>
            {people.length > SMALL_TEAM && (
                <div className="space-y-3 px-5 pb-5 sm:px-6">
                    <div className="flex flex-wrap items-center gap-3">
                        <div className="relative w-full sm:w-72">
                            <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
                            <input type="search" aria-label="Cari di tugas tim" placeholder="Cari orang, tugas, atau proyek" className="control pl-10!" value={search} onChange={(e) => setSearch(e.target.value)} />
                        </div>
                        {filter.control}
                    </div>
                    <div role="group" aria-label="Saring orang menurut keadaan" className="flex flex-wrap gap-2">
                        {(Object.keys(STATES) as State[]).map((id) => {
                            const count = found.filter((p) => STATES[id][1](p, overload)).length;
                            return (
                                <Pill key={id} on={state === id} count={count} disabled={!count && state !== id} onClick={() => setState(id)}>
                                    {STATES[id][0]}
                                </Pill>
                            );
                        })}
                    </div>
                </div>
            )}
            {shown.length ? (
                <ul>
                    {shown.map((p) => (
                        <PersonRow
                            key={p.id}
                            person={p}
                            overload={overload}
                            today={today}
                            // Yang disaring atau dicari langsung terlihat, sisanya di balik tombol.
                            first={state === 'lewat' ? p.late : state === 'terhambat' ? p.blocked : words && !has(p.name) ? p.tasks : p.tasks.filter((t) => p.late.includes(t) || p.blocked.includes(t))}
                            open={toggled[p.id] ?? people.length <= SMALL_TEAM}
                            onToggle={(open) => setToggled({ ...toggled, [p.id]: open })}
                        />
                    ))}
                </ul>
            ) : (
                <div className="border-t border-border-faint">
                    {people.length ? (
                        <Empty icon={Search} title="Tidak ada yang cocok">
                            Coba kata lain atau longgarkan saringannya.
                        </Empty>
                    ) : (
                        <Empty icon={ListChecks} title="Tidak ada tugas yang terbuka">
                            Tugas dari proyek yang sedang berjalan akan muncul di sini.
                        </Empty>
                    )}
                </div>
            )}
        </Card>
    );
}

/** first: tugas yang selalu terlihat. Tugas lainnya muncul setelah barisnya dibuka. */
function PersonRow({ person: p, first, overload, today, open, onToggle }: { person: Row; first: Task[]; overload: number; today: string; open: boolean; onToggle: (open: boolean) => void }) {
    const rest = p.tasks.length - first.length;
    const list = open ? p.tasks : first;
    // Tugas dari server sudah urut tenggat.
    const next = p.tasks.find((t) => !isLate(t, today));
    const head = (
        <>
            <Avatar name={p.name} />
            <span className="min-w-0 flex-1">
                <span className="block font-semibold">{p.name}</span>
                <span className="block text-xs font-normal text-caption-foreground">{p.unit ? `${p.role}, ${p.unit}` : p.role}</span>
                <span className="mt-1 block text-xs font-normal text-secondary-foreground tabular-nums">
                    {p.active} aktif minggu ini{p.hidden > 0 && `, ${p.hidden} lagi di proyek lain`}
                </span>
            </span>
            <span className="hidden w-72 shrink-0 text-xs font-normal text-caption-foreground lg:block">
                <span className="block h-1.5">
                    <Steps steps={p.tasks} />
                </span>
                <span className="mt-2 block truncate">{next ? `Berikutnya ${next.title}, ${dueIn(today, next.due).toLowerCase()}` : 'Tidak ada tenggat berikutnya'}</span>
            </span>
            {/* Di ponsel labelnya turun ke bawah nama. */}
            <span className="flex flex-wrap gap-1.5 max-lg:empty:hidden max-sm:order-last max-sm:basis-full max-sm:pl-12 sm:justify-end lg:w-64 lg:shrink-0">
                {p.late.length > 0 && <Badge tone="danger">{p.late.length} lewat tenggat</Badge>}
                {p.blocked.length > 0 && <Badge tone="warning">{p.blocked.length} terhambat</Badge>}
                {p.active >= overload && <Badge tone="danger">Kelebihan beban</Badge>}
            </span>
        </>
    );
    const layout = 'flex w-full items-center gap-x-3 gap-y-2 px-5 py-3 text-left max-sm:flex-wrap sm:px-6';
    return (
        <li id={`orang-${p.id}`} className="scroll-mt-4 border-t border-border-faint">
            <h3>
                {rest > 0 ? (
                    <button type="button" aria-expanded={open} onClick={() => onToggle(!open)} className={clsx(layout, 'transition-colors hover:bg-muted-hover focus-visible:-outline-offset-2')}>
                        {head}
                        <span className="flex shrink-0 items-center justify-end gap-1 text-xs font-medium text-caption-foreground tabular-nums lg:w-24">
                            <span className="max-sm:sr-only">{open ? 'Ringkas' : `${rest} tugas${first.length ? ' lagi' : ''}`}</span>
                            <ChevronDown aria-hidden className={clsx('size-4 transition-transform', open && 'rotate-180')} />
                        </span>
                    </button>
                ) : (
                    <span className={layout}>
                        {head}
                        <span className="w-24 shrink-0 max-lg:hidden" />
                    </span>
                )}
            </h3>
            {list.length > 0 && (
                <ul className="sm:pl-11">
                    {list.map((t) => (
                        <TaskRow key={t.id} task={t} today={today} />
                    ))}
                </ul>
            )}
        </li>
    );
}
