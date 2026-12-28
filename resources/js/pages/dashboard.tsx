import { Head, Link, usePage, useRemember } from '@inertiajs/react';
import clsx from 'clsx';
import { CalendarDays, CheckCircle2, ChevronDown, ChevronRight, Circle, Clock, FolderKanban, Printer, TriangleAlert, X, type LucideIcon } from 'lucide-react';
import { useId, useRef, useState, type ReactNode } from 'react';
import { FeedbackForm } from '../feedback-form';
import { date, dayNumber, daysBetween, fromDayNumber, longDate, rupiahShort, shortDate, shortMonth, time } from '../format';
import { Timeline, type Bar } from '../timeline';
import { Board, FULL, LEFT, RIGHT, ROW, Screen, taskUrl, WIDE, WIDE_RIGHT } from '../project-parts';
import type { Approval, CalendarEvent, Condition, Project, SharedProps, Task } from '../types';
import { Avatar, Badge, BarValue, Button, buttonClass, Card, Empty, Figure, LinkButton, PageHeader, Pill, Progress, projectState, Sparkline, StepBar, StepLegend, stepStates, Tip } from '../ui';
import { useUnitFilter } from '../unit-filter';

type DueTask = Pick<Task, 'id' | 'projectId' | 'title' | 'assigneeId' | 'assignee' | 'due' | 'status' | 'reason'>;
type Worker = { id: number; name: string; unit: string | null; active: number; projectIds: number[] };
type Waiting = Pick<Approval, 'type' | 'unit' | 'sector' | 'budget' | 'canDecide'>;
type Props = { projects: Project[]; weeks: string[]; tasks: DueTask[]; overload: number; people: Worker[]; events: CalendarEvent[]; waiting: Waiting[]; history: History };

const CONDITIONS: Record<Condition, { label: string; full: string; fill: string; dot: string; icon?: LucideIcon }> = {
    sesuai: { label: 'Sesuai', full: 'Sesuai jadwal', fill: 'bg-primary text-primary-foreground', dot: 'bg-primary-icon' },
    berisiko: { label: 'Berisiko', full: 'Berisiko', fill: 'bg-accent text-accent-foreground', dot: 'bg-accent', icon: TriangleAlert },
    terlambat: { label: 'Terlambat', full: 'Terlambat', fill: 'bg-destructive text-primary-foreground', dot: 'bg-destructive-hover', icon: Clock },
};

const sum = <T,>(items: T[], value: (item: T) => number) => items.reduce((total, item) => total + value(item), 0);
const percent = (part: number, whole: number) => (whole ? Math.floor((part / whole) * 100) : 0);
const budgetPercent = (spent: number, budget: number) => (budget ? Math.round((spent / budget) * 100) : 0);
const having = (projects: Project[], condition: Condition) => projects.filter((p) => p.condition === condition);
/** Yang paling bermasalah lebih dulu. */
const byTrouble = (a: Project, b: Project) => b.daysLate - a.daysLate || b.blocked - a.blocked || Number(b.overBudget) - Number(a.overBudget);

const SECOND = 'Jadwal dan beban kerja';

export default function Dashboard({ projects: all, weeks, tasks: allTasks, overload, people, events, waiting, history }: Props) {
    const { user, today } = usePage<SharedProps>().props;
    const filter = useUnitFilter(all);
    const [condition, setCondition] = useRemember<Condition | ''>('', 'kondisi');

    const inUnit = all.filter(filter.matches);
    const projects = inUnit.filter((p) => !condition || p.condition === condition);
    const ids = new Set(projects.map((p) => p.id));
    const { by, rows } = grouping(projects, filter.value);
    const short = rows < 7;
    const tasks = allTasks.filter((t) => ids.has(t.projectId));
    const filtered = !!(filter.value || condition);
    const reset = () => {
        filter.clear();
        setCondition('');
    };
    const query = filter.value && `unit=${encodeURIComponent(filter.value)}`;
    const scope = [filter.label || (user!.unit ?? 'Seluruh unit'), condition && CONDITIONS[condition].full].filter(Boolean).join(', ');

    return (
        <>
            <Head title="Ringkasan" />
            <Board>
                <Screen next={projects.length ? SECOND : undefined}>
                    <div className={clsx(FULL, '-mb-4 fit:mb-0 fit:shrink-0')}>
                        <PageHeader
                            title="Ringkasan"
                            scope={scope}
                            actions={
                                <>
                                    <a href={`/laporan${query && `?${query}`}`} className={buttonClass({})}>
                                        <Printer /> Cetak rekap
                                    </a>
                                    {filter.control}
                                    {filtered && (
                                        <Button onClick={reset}>
                                            <X /> Hapus saringan
                                        </Button>
                                    )}
                                </>
                            }
                        >
                            <span className="mt-1 inline-flex items-center gap-1.5 rounded-full border bg-card px-2.5 py-1 text-xs">
                                <CalendarDays aria-hidden className="size-3.5 text-primary-icon" />
                                {longDate(today)}
                            </span>
                        </PageHeader>
                    </div>
                    <div className={clsx(ROW, 'fit:grid-cols-4 fit:shrink-0')}>
                        <ConditionCard projects={inUnit} value={condition} onChange={setCondition} />
                        <TaskCard projects={projects} history={history} />
                        <BudgetCard projects={projects} history={history} query={query} />
                        <WaitingCard waiting={waiting.filter(filter.matches)} decides={user!.role === 'kepala_ict'} query={query} />
                    </div>
                    <div className={clsx(ROW, 'fit:grid-cols-2 fit:flex-1')}>
                        {projects.length ? (
                            <>
                                {/* Di xl biasa, tabel yang pendek memakai satu baris penuh. Tabel yang panjang berpasangan dengan grafik tenggat. */}
                                <Breakdown projects={projects} filter={filter} by={by} className={short ? FULL : WIDE} />
                                <Attention projects={projects} tasks={tasks} today={today} className={clsx(WIDE, !short && 'xl:row-span-2')} />
                            </>
                        ) : (
                            <Card className={FULL}>
                                {filtered ? (
                                    <Empty icon={FolderKanban} title="Tidak ada proyek yang cocok" action={<Button onClick={reset}>Hapus saringan</Button>}>
                                        Tidak ada proyek berjalan dengan saringan ini.
                                    </Empty>
                                ) : (
                                    <Empty icon={FolderKanban} title="Belum ada proyek berjalan">
                                        Proyek muncul di sini setelah disetujui Kepala ICT.
                                    </Empty>
                                )}
                            </Card>
                        )}
                    </div>
                </Screen>
                {projects.length > 0 && (
                    <Screen title={SECOND}>
                        <div className={clsx(ROW, 'fit:grid-cols-3 fit:*:first:col-span-2! fit:flex-1')}>
                            <div className="contents fit:flex fit:min-h-0 fit:flex-col fit:gap-3">
                                <ProjectTimeline projects={projects} today={today} />
                                <div className={clsx(ROW, 'fit:grid-cols-2 fit:flex-1')}>
                                    <Workload people={people.filter((p) => p.projectIds.some((id) => ids.has(id)))} overload={overload} query={query} className={short ? LEFT : RIGHT} />
                                    <Agenda events={filtered ? events.filter((e) => e.project && ids.has(e.project.id)) : events} today={today} />
                                </div>
                            </div>
                            <WeekChart weeks={weeks} tasks={tasks} projects={projects} today={today} />
                        </div>
                    </Screen>
                )}
            </Board>
        </>
    );
}

function ConditionCard({ projects, value, onChange }: { projects: Project[]; value: Condition | ''; onChange: (value: Condition | '') => void }) {
    const counts = (Object.keys(CONDITIONS) as Condition[]).map((id) => [id, having(projects, id).length] as const);
    return (
        <Figure label="Proyek berjalan" value={projects.length} className="col-span-2 md:col-span-6 xl:col-span-1">
            <div className="flex grow flex-col justify-between gap-4">
                <div aria-hidden className="flex h-2.5 gap-[3px]">
                    {counts.map(([id, n]) => n > 0 && <span key={id} className={clsx('rounded-sm transition-opacity', CONDITIONS[id].fill, value && value !== id && 'opacity-30')} style={{ flexGrow: n }} />)}
                </div>
                <div role="group" aria-label="Saring menurut kondisi" className="flex flex-wrap gap-2 fit:gap-1">
                    {counts.map(([id, n]) => (
                        <Pill key={id} on={value === id} dot={CONDITIONS[id].dot} count={n} disabled={!n && value !== id} onClick={() => onChange(value === id ? '' : id)}>
                            {CONDITIONS[id].label}
                        </Pill>
                    ))}
                </div>
            </div>
        </Figure>
    );
}

/** Riwayat lima minggu tiap proyek, dijumlah menurut proyek yang sedang terlihat. */
type History = Record<number, { done: number[]; spent: number[] }>;
const trend = (projects: Project[], history: History, key: 'done' | 'spent', whole: number) =>
    [0, 1, 2, 3, 4].map((i) => percent(sum(projects, (p) => history[p.id]?.[key][i] ?? 0), whole));

function TaskCard({ projects, history }: { projects: Project[]; history: History }) {
    const total = sum(projects, (p) => p.tasks);
    const done = sum(projects, (p) => p.done);
    const value = percent(done, total);
    const plan = percent(sum(projects, (p) => p.planned), total);
    return (
        <Figure
            label="Tugas selesai"
            value={`${value}%`}
            className="md:col-span-2 xl:col-span-1"
            aside={total > 0 && <Sparkline values={trend(projects, history, 'done', total)} label={`Tugas selesai 30 hari terakhir, dari ${trend(projects, history, 'done', total)[0]}% ke ${value}%`} />}
        >
            <div className="grow text-xs text-caption-foreground tabular-nums">
                <StepBar steps={projects.flatMap((p) => p.steps)} plan={plan} label="Tugas selesai" className="mb-3" />
                <p className="text-sm text-balance text-secondary-foreground">
                    {done} dari {total} tugas
                </p>
                <p className="mt-1">Rencana hari ini {plan}%</p>
                <StepLegend steps={projects.flatMap((p) => p.steps)} className="mt-2" />
            </div>
        </Figure>
    );
}

function BudgetCard({ projects, history, query }: { projects: Project[]; history: History; query: string }) {
    const budget = sum(projects, (p) => p.budget);
    const spent = sum(projects, (p) => p.spent);
    const over = projects.filter((p) => p.overBudget).length;
    const value = budgetPercent(spent, budget);
    return (
        <Figure
            label="Anggaran terpakai"
            value={`${value}%`}
            className="md:col-span-2 xl:col-span-1"
            aside={budget > 0 && <Sparkline values={trend(projects, history, 'spent', budget)} label={`Anggaran terpakai 30 hari terakhir, dari ${trend(projects, history, 'spent', budget)[0]}% ke ${value}%`} />}
        >
            <div className="grow text-xs text-caption-foreground tabular-nums">
                <Progress value={value} tone={spent > budget ? 'danger' : 'info'} label="Anggaran terpakai" className="mb-3" />
                <p className="text-sm text-balance text-secondary-foreground">
                    {rupiahShort(spent)} dari {rupiahShort(budget)}
                </p>
                <p className="mt-1">
                    {over ? (
                        <Link href={`/proyek?${['kondisi=anggaran', query].filter(Boolean).join('&')}`} className="text-destructive-text underline-offset-4 hover:underline">
                            {over} proyek melebihi anggaran
                        </Link>
                    ) : (
                        'Tidak ada yang melebihi'
                    )}
                </p>
            </div>
        </Figure>
    );
}

function WaitingCard({ waiting, decides, query }: { waiting: Waiting[]; decides: boolean; query: string }) {
    const mine = waiting.filter((w) => w.canDecide);
    const fresh = mine.filter((w) => w.type === 'proyek_baru');
    const count = (type: Waiting['type'], label: string) => {
        const n = mine.filter((w) => w.type === type).length;
        return n ? `${n} ${label}` : '';
    };
    const text = mine.length
        ? [fresh.length && `${fresh.length} proyek baru senilai ${rupiahShort(sum(fresh, (w) => w.budget))}`, count('jadwal', 'perubahan jadwal'), count('anggaran', 'perubahan anggaran'), count('status', 'perubahan status')].filter(Boolean).join(', ')
        : waiting.length
          ? 'Diputuskan Kepala ICT'
          : 'Tidak ada pengajuan yang menunggu';
    return (
        <Figure label={decides ? 'Menunggu Anda' : 'Menunggu keputusan'} value={decides ? mine.length : waiting.length} className={clsx('col-span-2 xl:col-span-1', mine.length > 0 && 'timer-glow border-accent-border')}>
            <div className="flex grow flex-col justify-between gap-2.5">
                <p className={clsx('text-sm', mine.length ? 'text-accent-status' : 'text-caption-foreground')}>{text}</p>
                <LinkButton href={`/persetujuan${query && `?${query}`}`} variant={mine.length ? 'primary' : 'secondary'} className="w-full">
                    {mine.length ? 'Tinjau pengajuan' : 'Lihat persetujuan'}
                </LinkButton>
            </div>
        </Figure>
    );
}

type Row = { key: string; name: string; nested?: boolean; projects: Project[]; href?: string; onOpen?: () => void };

/** Sektor bila ada beberapa, lalu unit, lalu proyek. rows: jumlah baris tabelnya. */
function grouping(projects: Project[], value: string): { by: 'sektor' | 'unit' | 'proyek'; rows: number } {
    const count = (key: 'sector' | 'unit') => new Set(projects.map((p) => p[key])).size;
    if (!value && count('sector') > 1) return { by: 'sektor', rows: count('sector') };
    if (count('unit') > 1 || value.startsWith('sektor:')) return { by: 'unit', rows: count('unit') + projects.length };
    return { by: 'proyek', rows: projects.length };
}

/** Baris daftar merenggang mengisi kartu yang lebih pendek dari sebelahnya, sampai batas yang masih enak dibaca. */
const STRETCH = 'flex grow flex-col outline-none *:grow xl:*:max-h-16';

/** Sektor, lalu unit beserta proyeknya, lalu proyek. Mengikuti saringan dan apa yang boleh dilihat pengguna. */
function Breakdown({ projects, filter, by, className }: { projects: Project[]; filter: ReturnType<typeof useUnitFilter>; by: 'sektor' | 'unit' | 'proyek'; className: string }) {
    const list = useRef<HTMLUListElement>(null);
    const open = (value: string) => {
        filter.set(value);
        // Tombol yang baru diklik hilang dari daftar, jadi fokus keyboard dipindahkan ke daftarnya.
        list.current?.focus();
    };
    const groups = (key: 'sector' | 'unit') =>
        [...new Set(projects.map((p) => p[key]))]
            .map((name) => ({ name, projects: projects.filter((p) => p[key] === name).sort(byTrouble) }))
            .sort(
                (a, b) =>
                    having(b.projects, 'terlambat').length - having(a.projects, 'terlambat').length ||
                    having(b.projects, 'berisiko').length - having(a.projects, 'berisiko').length ||
                    b.projects.length - a.projects.length ||
                    a.name.localeCompare(b.name),
            );
    const projectRow = (p: Project, nested?: boolean): Row => ({ key: `proyek-${p.id}`, name: p.name, nested, projects: [p], href: `/proyek/${p.id}` });

    const sectors = groups('sector');
    const units = groups('unit');
    const bySector = by === 'sektor';
    const byUnit = by === 'unit';
    const rows: Row[] = bySector
        ? sectors.map((s) => ({ key: s.name, name: s.name, projects: s.projects, onOpen: () => open(`sektor:${s.name}`) }))
        : byUnit
          ? units.flatMap((u) => [{ key: u.name, name: u.name, projects: u.projects, onOpen: () => open(u.name) }, ...u.projects.map((p) => projectRow(p, true))])
          : units.flatMap((u) => u.projects.map((p) => projectRow(p)));
    const columns = 'grid grid-cols-[minmax(0,1fr)_auto_1rem] items-center gap-x-4 md:grid-cols-[minmax(0,1.5fr)_minmax(0,1.15fr)_6rem_6rem_1rem] fit:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_6rem_6rem_1rem]';

    const legend = (
        <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-caption-foreground fit:gap-x-2.5 fit:gap-y-0.5">
            {Object.values(CONDITIONS).map((c) => (
                <Legend key={c.full} fill={c.fill}>
                    {c.label}
                </Legend>
            ))}
            {(['berjalan', 'belum'] as const).map((id) => (
                <span key={id} className="hidden md:block">
                    <Legend fill={stepStates[id].fill}>Tugas {stepStates[id].label}</Legend>
                </span>
            ))}
            <span className="hidden items-center gap-1.5 md:flex">
                <span aria-hidden className="h-3 w-0.5 rounded-full bg-foreground" /> Rencana hari ini
            </span>
        </div>
    );

    return (
        <Card title={`Kondisi per ${by}`} note={bySector ? 'satu kotak satu proyek' : byUnit ? sectors[0].name : units[0].name} className={className} fill footer={legend}>
            <div aria-hidden className={clsx(columns, 'hidden pb-2 text-xs text-caption-foreground md:grid')}>
                <span>{bySector ? 'Sektor' : byUnit ? 'Unit dan proyek' : 'Proyek'}</span>
                <span>{bySector || byUnit ? 'Proyek' : 'Kondisi'}</span>
                <span>Tugas selesai</span>
                <span>Anggaran</span>
            </div>
            <ul ref={list} tabIndex={-1} className={STRETCH}>
                {rows.map((r) => {
                    const total = sum(r.projects, (p) => p.tasks);
                    const done = percent(sum(r.projects, (p) => p.done), total);
                    const plan = percent(sum(r.projects, (p) => p.planned), total);
                    const budget = sum(r.projects, (p) => p.budget);
                    const spent = sum(r.projects, (p) => p.spent);
                    const used = budgetPercent(spent, budget);
                    // Seluruh baris bisa diklik, tetapi kotak proyek di atasnya tetap punya tautan sendiri.
                    const target = 'text-left after:absolute after:inset-0 after:rounded-md hover:text-primary-text';
                    const name = clsx(target, r.nested ? 'text-xs text-secondary-foreground' : 'text-sm font-semibold');
                    return (
                        <li key={r.key} className={clsx(columns, 'relative min-h-10 border-t border-border-faint py-1.5 hover:bg-secondary md:py-1 fit:min-h-9 fit:py-0')}>
                            <div className={clsx('min-w-0', r.nested && 'pl-3')}>
                                {r.href ? (
                                    <Link href={r.href} className={name}>
                                        {r.name}
                                    </Link>
                                ) : (
                                    <button type="button" onClick={r.onOpen} className={name}>
                                        {r.name}
                                    </button>
                                )}
                                <p aria-hidden className="text-xs text-caption-foreground tabular-nums md:hidden">
                                    Tugas {done}%, anggaran <span className={clsx(spent > budget && 'font-semibold text-destructive-text')}>{used}%</span>
                                </p>
                            </div>
                            <div className="flex flex-wrap justify-end gap-x-[3px] md:justify-start">
                                {r.projects.map((p) => (
                                    <Block key={p.id} project={p} />
                                ))}
                            </div>
                            <Share value={done}>
                                <StepBar steps={r.projects.flatMap((p) => p.steps)} plan={plan} max={8} label={`Tugas selesai ${r.name}`} className="flex-1" />
                            </Share>
                            <Share value={used} over={spent > budget}>
                                <Progress value={used} tone={spent > budget ? 'danger' : 'info'} label={`Anggaran terpakai ${r.name}`} className="flex-1" />
                            </Share>
                            <ChevronRight aria-hidden className="size-3.5 text-caption-foreground" />
                        </li>
                    );
                })}
            </ul>
        </Card>
    );
}

function Legend({ fill, children }: { fill: string; children: ReactNode }) {
    return (
        <span className="flex items-center gap-1.5">
            <span aria-hidden className={clsx('size-2.5 rounded-xs', fill)} />
            {children}
        </span>
    );
}

function Share({ value, over, children }: { value: number; over?: boolean; children: ReactNode }) {
    return (
        <div className="hidden items-center gap-2.5 md:flex">
            {children}
            <span aria-hidden className={clsx('w-9 text-xs font-semibold tabular-nums', over ? 'text-destructive-text' : 'text-secondary-foreground')}>
                {value}%
            </span>
        </div>
    );
}

function Block({ project: p }: { project: Project }) {
    const { fill, icon: Icon } = CONDITIONS[p.condition!];
    const state = projectState(p).label;
    return (
        <Link href={`/proyek/${p.id}`} aria-label={`${p.name}, ${state}`} className="group/tip relative z-10 flex h-6 w-6 items-center md:h-7 md:max-w-10 md:grow md:basis-5">
            <span className={clsx('flex h-4 w-full items-center justify-center rounded-[5px] group-hover/tip:brightness-110', fill)}>{Icon && <Icon aria-hidden strokeWidth={2.5} className="size-2.5" />}</span>
            <Tip title={p.name}>
                <span>{state}</span>
                <span>
                    {p.done} dari {p.tasks} tugas selesai
                </span>
            </Tip>
        </Link>
    );
}

type Due = 'selesai' | 'lewat' | 'akan' | 'terhambat';
/** Urutannya sama dengan susunan batang dari bawah ke atas. */
const DUE: Record<Due, { label: string; fill: string; icon: LucideIcon; tone: string }> = {
    selesai: { label: 'Selesai', fill: 'bg-primary', icon: CheckCircle2, tone: 'text-primary-icon' },
    lewat: { label: 'Lewat tenggat', fill: 'bg-destructive', icon: Clock, tone: 'text-destructive-text' },
    akan: { label: 'Akan datang', fill: 'bar-pattern', icon: Circle, tone: 'text-caption-foreground' },
    terhambat: { label: 'Terhambat', fill: 'bg-accent', icon: TriangleAlert, tone: 'text-accent-text' },
};
const LIST_ORDER: Due[] = ['terhambat', 'lewat', 'akan', 'selesai'];
const LISTED = 5;

function WeekChart({ weeks, tasks, projects, today }: { weeks: string[]; tasks: DueTask[]; projects: Project[]; today: string }) {
    const now = weeks.filter((w) => w <= today).length - 1;
    const [selected, setSelected] = useState(now + 1);
    const [expanded, setExpanded] = useState(false);
    const names = new Map(projects.map((p) => [p.id, p.name]));
    const kind = (t: DueTask): Due => (t.status === 'selesai' ? 'selesai' : t.due < today ? 'lewat' : t.status === 'terhambat' ? 'terhambat' : 'akan');

    const data = weeks.map((start) => {
        const end = fromDayNumber(dayNumber(start) + 6);
        const items = tasks.filter((t) => t.due >= start && t.due <= end);
        const count = (id: Due) => items.filter((t) => kind(t) === id).length;
        const parts = (Object.keys(DUE) as Due[]).map((id) => [id, count(id)] as const).filter(([, n]) => n > 0);
        return { start, range: `${shortDate(start)} – ${shortDate(end)}`, items, parts };
    });
    const max = Math.max(1, ...data.map((w) => w.items.length));
    const step = Math.max(1, Math.ceil(max / 3));
    const lines = Array.from({ length: Math.floor(max / step) }, (_, i) => (i + 1) * step);
    const week = data[selected];
    const busiest = week.items.length > 0 && selected >= now && week.items.length === Math.max(...data.slice(now).map((w) => w.items.length));
    const list = [...week.items].sort((a, b) => LIST_ORDER.indexOf(kind(a)) - LIST_ORDER.indexOf(kind(b)));
    const when = selected === now ? 'minggu ini' : selected === now + 1 ? 'minggu depan' : selected === now - 1 ? 'minggu lalu' : week.range;

    return (
        <Card
            title="Tenggat tugas"
            note="per minggu, klik batang"
            className={WIDE_RIGHT}
            footer={
                list.length > LISTED && (
                    <Button variant="ghost" className="-my-2 w-full text-xs" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
                        {expanded ? 'Tampilkan lebih sedikit' : `Tampilkan ${list.length - LISTED} tugas lainnya`}
                    </Button>
                )
            }
        >
            <p aria-live="polite" className="flex flex-wrap items-baseline gap-x-2.5">
                <span className="text-metric-sm font-bold tracking-tight tabular-nums">{week.items.length} tugas</span>
                <span className="text-xs text-caption-foreground">
                    jatuh tempo {when}
                    {busiest && ', terpadat'}
                </span>
            </p>

            <div role="group" aria-label="Pilih minggu" className="relative mt-12 grid grid-cols-10 pl-4 fit:mt-7">
                <div aria-hidden className="absolute inset-x-0 top-0 h-40 border-b fit:h-[clamp(9rem,36vh,20rem)] border-border-strong">
                    {lines.map((n) => (
                        <span key={n} className="absolute inset-x-0 border-t border-dashed border-border-faint" style={{ bottom: `${(n / max) * 100}%` }}>
                            <span className="absolute top-0.5 left-0 text-xs text-caption-foreground tabular-nums">{n}</span>
                        </span>
                    ))}
                </div>
                {data.map((w, i) => {
                    const detail = w.parts.map(([id, n]) => `${n} ${DUE[id].label.toLowerCase()}`).join(', ') || 'Tidak ada tenggat';
                    const on = i === selected;
                    return (
                        <button
                            key={w.start}
                            type="button"
                            aria-pressed={on}
                            aria-label={`${w.range}: ${w.items.length} tugas. ${detail}`}
                            onClick={() => {
                                setSelected(i);
                                setExpanded(false);
                            }}
                            className="group/tip relative rounded-md"
                        >
                            <span className="flex h-40 items-end justify-center px-[12%] fit:h-[clamp(9rem,36vh,20rem)]">
                                <span className={clsx('relative flex w-full max-w-[34px] flex-col-reverse gap-0.5 rounded-t-xl transition-[height] duration-300 group-hover/tip:brightness-110', on && 'shadow-glow-bar')} style={{ height: `${(w.items.length / max) * 100}%` }}>
                                    {w.parts.map(([id, n], part) => (
                                        <span key={id} className={clsx('min-h-0 basis-0 rounded-xs', part === w.parts.length - 1 && 'rounded-t-xl', DUE[id].fill)} style={{ flexGrow: n }} />
                                    ))}
                                    {on && <BarValue>{w.items.length} tugas</BarValue>}
                                    <Tip title={w.range} className={clsx(i < 2 && 'translate-x-[-20%]! [&>:last-child]:left-[20%]', i > 7 && 'translate-x-[-80%]! [&>:last-child]:left-[80%]')}>
                                        {detail}
                                    </Tip>
                                </span>
                            </span>
                            <span className={clsx('mt-2.5 block text-xs leading-4 tabular-nums', on ? 'font-semibold text-primary-text' : i === now ? 'font-semibold text-accent-text' : 'text-caption-foreground')}>{Number(w.start.slice(8))}</span>
                            <span className={clsx('block h-4 text-xs', i === now ? 'text-accent-text' : 'text-caption-foreground')}>{i === now ? 'Kini' : (i === 0 || w.start.slice(5, 7) !== weeks[i - 1].slice(5, 7)) && shortMonth(w.start)}</span>
                        </button>
                    );
                })}
            </div>

            <div className="mt-3 flex flex-wrap gap-x-3.5 gap-y-1.5 text-xs text-caption-foreground">
                {Object.values(DUE).map((d) => (
                    <Legend key={d.label} fill={d.fill}>
                        {d.label}
                    </Legend>
                ))}
            </div>

            {/* Daftar lengkapnya digulir di dalam kartu, supaya kartu di sebelahnya tidak ikut memanjang. */}
            <ul className={clsx('mt-4 fit:mt-2.5', expanded && 'max-h-72 overflow-y-auto fit:max-h-none')}>
                {list.slice(0, expanded ? undefined : LISTED).map((t) => {
                    const { icon: Icon, label, tone } = DUE[kind(t)];
                    return (
                        <li key={t.id} className="border-t border-border-faint">
                            <Link href={taskUrl(t)} className="flex items-center gap-3 rounded-md py-1.5 hover:bg-secondary">
                                <Icon aria-label={label} role="img" className={clsx('size-4 shrink-0', tone)} />
                                <span className="min-w-0 flex-1">
                                    <span className="block text-sm font-semibold">{t.title}</span>
                                    <span className="block text-xs text-caption-foreground">
                                        {names.get(t.projectId)}, {shortDate(t.due)}
                                    </span>
                                </span>
                                <ChevronRight aria-hidden className="size-3.5 shrink-0 text-caption-foreground" />
                            </Link>
                        </li>
                    );
                })}
                {!list.length && <li className="border-t border-border-faint pt-3 text-xs text-caption-foreground">Tidak ada tugas yang jatuh tempo pada minggu ini.</li>}
            </ul>
        </Card>
    );
}

const ATTENTION: [string, string, (p: Project) => boolean][] = [
    ['semua', 'Semua', () => true],
    ['terlambat', 'Terlambat', (p) => p.condition === 'terlambat'],
    ['berisiko', 'Berisiko', (p) => p.condition === 'berisiko'],
    ['anggaran', 'Anggaran', (p) => p.overBudget],
];
const SHOWN = 5;

function Attention({ projects, tasks, today, className }: { projects: Project[]; tasks: DueTask[]; today: string; className: string }) {
    const [tab, setTab] = useState('semua');
    const [expanded, setExpanded] = useState(false);
    // undefined: belum dipilih, jadi baris pertama yang terbuka.
    const [opened, setOpened] = useState<number | null>();
    const all = projects.filter((p) => p.condition !== 'sesuai' || p.overBudget).sort(byTrouble);
    const list = all.filter(ATTENTION.find(([id]) => id === tab)![2]);
    const current = opened === undefined ? list[0]?.id : opened;

    return (
        <Card
            title="Perlu perhatian"
            className={className}
            flush
            fill
            footer={
                list.length > SHOWN && (
                    <Button variant="ghost" className="-my-2 w-full text-xs" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
                        {expanded ? 'Tampilkan lebih sedikit' : `Tampilkan ${list.length - SHOWN} proyek lainnya`}
                    </Button>
                )
            }
            action={
                all.length > 0 && (
                    <div role="group" aria-label="Saring daftar perlu perhatian" className="flex flex-wrap gap-1.5">
                        {ATTENTION.map(([id, label, match]) => {
                            const n = all.filter(match).length;
                            return (
                                <Pill
                                    key={id}
                                    on={tab === id}
                                    count={n}
                                    disabled={!n && tab !== id}
                                    onClick={() => {
                                        setTab(id);
                                        setOpened(undefined);
                                    }}
                                >
                                    {label}
                                </Pill>
                            );
                        })}
                    </div>
                )
            }
        >
            {list.length ? (
                <ul className="px-5 pb-3 sm:px-6 fit:px-0">
                    {list.slice(0, expanded ? undefined : SHOWN).map((p) => (
                        <AttentionRow key={p.id} project={p} tasks={tasks.filter((t) => t.projectId === p.id && t.status !== 'selesai')} today={today} open={p.id === current} onToggle={() => setOpened(p.id === current ? null : p.id)} />
                    ))}
                </ul>
            ) : (
                <div className="my-auto">
                    {all.length ? (
                        <Empty icon={CheckCircle2} title="Tidak ada di kelompok ini" action={<Button onClick={() => setTab('semua')}>Lihat semua</Button>} />
                    ) : (
                        <Empty icon={CheckCircle2} title="Tidak ada yang mendesak">
                            Semua proyek di sini sesuai jadwal dan anggaran.
                        </Empty>
                    )}
                </div>
            )}
        </Card>
    );
}

function AttentionRow({ project: p, tasks, today, open, onToggle }: { project: Project; tasks: DueTask[]; today: string; open: boolean; onToggle: () => void }) {
    const panel = useId();
    const [writing, setWriting] = useState(false);
    const state = projectState(p);
    const blocked = tasks.find((t) => t.status === 'terhambat');
    // Tugas dari server sudah urut tenggat, jadi yang pertama adalah yang paling lama lewat.
    const cause = p.condition === 'terlambat' ? tasks.find((t) => t.due < today) : blocked;
    const reason = cause?.reason ?? blocked?.reason;
    const left = daysBetween(today, p.end);
    const spent = budgetPercent(p.spent, p.budget);

    const [problem, detail] = cause
        ? [cause.title, `${cause.assignee}, tenggat ${shortDate(cause.due)}`]
        : p.condition === 'terlambat'
          ? ['Tenggat proyek sudah lewat', `seharusnya selesai ${shortDate(p.end)}`]
          : p.condition === 'berisiko'
            ? p.problem && p.forecastEnd
                ? [p.problem.title, `perkiraan selesai proyek ${shortDate(p.forecastEnd)}`]
                : ['Belum ada tugas', 'kemajuannya belum bisa diukur']
          : [`Terpakai ${rupiahShort(p.spent)}`, `dari anggaran ${rupiahShort(p.budget)}`];

    return (
        <li className="border-t border-border-faint">
            <h3>
                <button
                    type="button"
                    aria-expanded={open}
                    aria-controls={panel}
                    onClick={onToggle}
                    className="group grid w-full grid-cols-[minmax(0,1fr)_1rem] items-center gap-x-4 gap-y-2 rounded-md py-3 fit:py-2 text-left font-normal md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_8.25rem_1rem]"
                >
                    <span className="min-w-0">
                        <span className="block font-semibold group-hover:text-primary-text">{p.name}</span>
                        <span className="block text-xs text-caption-foreground">
                            {p.unit}, {p.manager}
                        </span>
                    </span>
                    <span className="col-start-1 min-w-0 md:col-start-2">
                        <span className="block text-xs md:text-sm">{problem}</span>
                        <span className="block text-xs text-caption-foreground">{detail}</span>
                    </span>
                    <span className="col-start-1 flex flex-wrap gap-1.5 md:col-start-3 md:justify-end">
                        {p.condition !== 'sesuai' && <Badge tone={state.tone}>{state.label}</Badge>}
                        {p.overBudget && <Badge tone="danger">Anggaran +{Math.max(1, spent - 100)}%</Badge>}
                    </span>
                    <ChevronDown aria-hidden className={clsx('col-start-2 row-span-3 row-start-1 size-4 text-caption-foreground transition-transform md:col-start-4 md:row-span-1', open && 'rotate-180')} />
                </button>
            </h3>
            <div id={panel} hidden={!open} className="mb-3 rounded-lg border border-border-faint bg-background p-4 fit:mb-2">
                <p className="mb-3 max-w-[70ch]">{reason ?? (cause ? 'Penanggung jawab belum mencatat alasannya.' : p.condition === 'berisiko' ? (p.forecastEnd ? `Tugas ini membuat proyek diperkirakan selesai ${daysBetween(p.end, p.forecastEnd)} hari lewat tenggat.` : 'Tambahkan tugas supaya kemajuannya terlihat.') : p.overBudget ? 'Realisasi sudah melewati anggaran yang disetujui.' : 'Semua tugas selesai, tetapi proyek belum ditutup.')}</p>
                <dl className="grid gap-4 text-xs text-caption-foreground sm:grid-cols-3">
                    <Fact label="Tugas selesai" value={`${p.done} dari ${p.tasks}`} note={p.planned === p.done ? 'sesuai rencana hari ini' : `rencana hari ini ${p.planned}`}>
                        <StepBar steps={p.steps} plan={percent(p.planned, p.tasks)} label="Tugas selesai" />
                    </Fact>
                    <Fact label="Anggaran" value={`${spent}%`} note={`${rupiahShort(p.spent)} dari ${rupiahShort(p.budget)}`}>
                        <Progress value={spent} tone={p.overBudget ? 'danger' : 'info'} label={`Anggaran terpakai ${p.name}`} />
                    </Fact>
                    <Fact label="Selesai proyek" value={date(p.end)} note={left < 0 ? `lewat ${-left} hari` : left ? `${left} hari lagi` : 'hari ini'} />
                </dl>
                <h4 className="mt-4 text-xs font-normal text-caption-foreground">Tim, {p.team.length} orang</h4>
                <ul className="mt-2 grid gap-x-4 gap-y-3 sm:grid-cols-2">
                    {p.team.map((m) => {
                        const held = tasks.filter((t) => t.assigneeId === m.id);
                        const stuck = held.filter((t) => t.status === 'terhambat').length;
                        const late = held.filter((t) => t.status !== 'terhambat' && t.due < today).length;
                        return (
                            <li key={m.id} className="flex items-center gap-2.5">
                                <Avatar name={m.name} />
                                <span className="min-w-0 text-xs">
                                    <span className="block font-semibold">{m.name}</span>
                                    <span className="block text-caption-foreground">{m.role}</span>
                                    {stuck > 0 && <span className="block font-medium text-warning-soft-foreground">Memegang {stuck} tugas terhambat</span>}
                                    {late > 0 && <span className="block font-medium text-destructive-text">Memegang {late} tugas lewat tenggat</span>}
                                </span>
                            </li>
                        );
                    })}
                </ul>
                {writing ? (
                    <div className="mt-4">
                        <FeedbackForm projectId={p.id} onCancel={() => setWriting(false)} onSent={() => setWriting(false)} />
                    </div>
                ) : (
                    <div className="mt-4 flex flex-wrap gap-2">
                        <LinkButton href={`/proyek/${p.id}`} variant="outline">
                            Buka proyek
                        </LinkButton>
                        <Button onClick={() => setWriting(true)}>Beri feedback</Button>
                    </div>
                )}
            </div>
        </li>
    );
}

function Fact({ label, value, note, children }: { label: string; value: string; note: string; children?: ReactNode }) {
    return (
        <div className="tabular-nums">
            <dt>{label}</dt>
            <dd className="mt-1 text-sm font-semibold text-foreground">{value}</dd>
            {children && <dd className="mt-2 max-w-40">{children}</dd>}
            <dd className="mt-2">{note}</dd>
        </div>
    );
}

function Workload({ people, overload, query, className }: { people: Worker[]; overload: number; query: string; className: string }) {
    const shown = people.slice(0, 6);
    return (
        <Card
            title="Beban tugas"
            note={`minggu ini, batas ${overload} tugas`}
            className={className}
            fill
            footer={
                people.length > shown.length && (
                    <LinkButton href={`/tugas${query && `?${query}`}`} variant="ghost" className="-my-2 w-full text-xs">
                        Lihat semua {people.length} orang
                    </LinkButton>
                )
            }
        >
            <ul className={STRETCH}>
                {shown.map((p) => {
                    const full = p.active >= overload;
                    return (
                        <li key={p.id} className="flex border-t border-border-faint">
                            <Link href={`/tugas#orang-${p.id}`} className="flex grow items-center gap-4 rounded-md py-1.5 hover:bg-secondary">
                                <span className="min-w-0 flex-1">
                                    <span className="block text-sm font-semibold">{p.name}</span>
                                    <span className="block text-xs text-caption-foreground">{p.unit}</span>
                                </span>
                                <span aria-hidden className="flex gap-[3px]">
                                    {Array.from({ length: overload }, (_, i) => (
                                        <span key={i} className={clsx('size-3.5 rounded-[4px]', i >= p.active ? 'bg-track' : full ? 'bg-destructive' : 'bg-primary')} />
                                    ))}
                                </span>
                                <span className={clsx('w-6 text-right text-xs font-semibold tabular-nums', full && 'text-destructive-text')}>
                                    {p.active}
                                    <span className="sr-only"> tugas aktif{full && ', kelebihan beban'}</span>
                                </span>
                            </Link>
                        </li>
                    );
                })}
                {!people.length && <li className="border-t border-border-faint pt-3 text-xs text-caption-foreground">Tidak ada tugas aktif minggu ini.</li>}
            </ul>
        </Card>
    );
}

function Agenda({ events, today }: { events: CalendarEvent[]; today: string }) {
    return (
        <Card
            title="Agenda"
            note="5 hari ke depan"
            className={RIGHT}
            fill
            footer={
                <LinkButton href="/kalender" variant="ghost" className="-my-2 w-full text-xs">
                    Buka kalender
                </LinkButton>
            }
        >
            <ul className={STRETCH}>
                {events.slice(0, 6).map((e) => (
                    <li key={e.id} className="flex items-center gap-4 border-t border-border-faint py-1.5">
                        <span className={clsx('w-9 shrink-0 text-center', e.start.slice(0, 10) === today && 'text-accent-text')}>
                            <span className="block text-sm font-semibold tabular-nums">{Number(e.start.slice(8, 10))}</span>
                            <span className="block text-xs">{shortMonth(e.start)}</span>
                        </span>
                        <span className="min-w-0">
                            <span className="block text-sm font-semibold">{e.title}</span>
                            <span className="block text-xs text-caption-foreground tabular-nums">{[time(e.start), e.location].filter(Boolean).join(', ')}</span>
                        </span>
                    </li>
                ))}
                {events.length > 6 && <li className="border-t border-border-faint pt-2 text-xs text-caption-foreground">{events.length - 6} acara lain ada di kalender.</li>}
                {!events.length && <li className="border-t border-border-faint pt-3 text-xs text-caption-foreground">Tidak ada meeting atau acara.</li>}
            </ul>
        </Card>
    );
}

function ProjectTimeline({ projects, today }: { projects: Project[]; today: string }) {
    const urgent = projects.filter((p) => p.condition !== 'sesuai').sort(byTrouble);
    const [everything, setEverything] = useState(false);
    const all = everything || !urgent.length;
    const units = [...new Map(projects.map((p) => [p.unit, p.sector]))].sort(([a, x], [b, y]) => x.localeCompare(y) || a.localeCompare(b));
    const bar = (p: Project): Bar => {
        const state = projectState(p);
        return {
            id: p.id,
            label: p.name,
            note: p.blocked ? `${state.label}, ${p.blocked} tugas terhambat` : state.label,
            start: p.start,
            end: p.end,
            tone: state.tone,
            state: state.label,
            tip: `${p.done} dari ${p.tasks} tugas selesai${p.blocked ? `, ${p.blocked} terhambat` : ''}`,
            progress: p.progress,
            steps: p.steps,
            lateSince: p.daysLate ? fromDayNumber(dayNumber(today) - p.daysLate) : undefined,
            href: `/proyek/${p.id}`,
        };
    };
    return (
        <Card
            title="Linimasa proyek"
            className={clsx(FULL, 'fit:flex-1')}
            note="arsiran menunjukkan keterlambatan"
            action={
                <div role="group" aria-label="Saring linimasa" className="flex flex-wrap gap-1.5">
                    <Pill on={!all} count={urgent.length} disabled={!urgent.length} onClick={() => setEverything(false)}>
                        Perlu perhatian
                    </Pill>
                    <Pill on={all} count={projects.length} onClick={() => setEverything(true)}>
                        Semua
                    </Pill>
                </div>
            }
        >
            <Timeline percent today={today} groups={all ? units.map(([name, sector]) => ({ name, note: sector, bars: projects.filter((p) => p.unit === name).map(bar) })) : [{ bars: urgent.map(bar) }]} />
        </Card>
    );
}
