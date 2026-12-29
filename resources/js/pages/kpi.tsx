import { Head, Link, usePage, useRemember } from '@inertiajs/react';
import clsx from 'clsx';
import { CheckCircle2, FolderKanban, RotateCcw, TriangleAlert, X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode, type Ref } from 'react';
import { flushSync } from 'react-dom';
import { monthName, rupiahShort, shortMonth, thousands } from '../format';
import { Board, FULL, ROW, Screen, WIDE, WIDE_RIGHT } from '../project-parts';
import type { Project, SharedProps } from '../types';
import { Badge, BarValue, Button, Card, Empty, PageHeader, projectState, Tip } from '../ui';
import { useUnitFilter } from '../unit-filter';

type Measured = Pick<Project, 'id' | 'name' | 'unit' | 'sector' | 'status' | 'condition' | 'daysLate' | 'done' | 'planned' | 'budget' | 'spent' | 'overBudget'> & { due: number[]; onTime: number[] };
type Decision = { unit: string; sector: string; projectId: number; days: number };
type Targets = { on_time: number; plan: number; budget: number; approval_days: number };
type Props = { targets: Targets; months: string[]; projects: Measured[]; decisions: Decision[]; waiting: Decision[] };

type Key = keyof Targets;
/** value null: belum ada data, jadi tidak dinilai. gap: jarak dari target, 0 bila tercapai, paling besar 1. */
type Score = { value: number | null; met: boolean | null; gap: number };
type Scores = Record<Key, Score>;

const KEYS: Key[] = ['on_time', 'plan', 'budget', 'approval_days'];
const LABELS: Record<Key, string> = { on_time: 'Tepat waktu', plan: 'Dibanding rencana', budget: 'Sesuai anggaran', approval_days: 'Lama persetujuan' };
const TITLES: Record<Key, string> = { on_time: 'Tugas selesai tepat waktu', plan: 'Tugas dibanding rencana', budget: 'Proyek sesuai anggaran', approval_days: 'Rata-rata lama persetujuan' };
const MEANINGS: Record<Key, string> = {
    on_time: 'Dari tugas yang tenggatnya dalam 6 bulan terakhir, berapa yang selesai sebelum tenggat.',
    plan: 'Tugas yang sudah selesai, dibanding yang menurut jadwal harus selesai hari ini.',
    budget: 'Proyek berjalan yang realisasinya tidak melebihi anggaran.',
    approval_days: 'Waktu dari pengajuan dikirim sampai diputuskan. Makin singkat makin baik.',
};
/** Rentang simulasi target. */
const RANGES: Record<Key, [number, number]> = { on_time: [50, 100], plan: [50, 100], budget: [50, 100], approval_days: [1, 14] };

const sum = <T,>(items: T[], value: (item: T) => number) => items.reduce((total, item) => total + value(item), 0);
const total = (list: number[]) => sum(list, (n) => n);
const percent = (part: number, whole: number) => (whole ? Math.floor((part / whole) * 100) : null);
const running = (projects: Measured[]) => projects.filter((p) => p.status === 'berjalan');
const show = (key: Key, value: number | null) => (value === null ? '–' : key === 'approval_days' ? `${thousands(value)} hari` : `${value}%`);

function measure(projects: Measured[], decisions: Decision[], targets: Targets): Scores {
    const now = running(projects);
    const atLeast = (value: number | null, target: number): Score => ({ value, met: value === null ? null : value >= target, gap: value === null ? 0 : Math.max(0, (target - value) / target) });
    const days = decisions.length ? Math.round((sum(decisions, (d) => d.days) / decisions.length) * 10) / 10 : null;
    return {
        on_time: atLeast(percent(sum(projects, (p) => total(p.onTime)), sum(projects, (p) => total(p.due))), targets.on_time),
        plan: atLeast(percent(sum(now, (p) => p.done), sum(now, (p) => p.planned)), targets.plan),
        budget: atLeast(percent(now.filter((p) => !p.overBudget).length, now.length), targets.budget),
        approval_days: { value: days, met: days === null ? null : days <= targets.approval_days, gap: days === null ? 0 : Math.min(1, Math.max(0, (days - targets.approval_days) / targets.approval_days)) },
    };
}
const gap = (scores: Scores) => sum(KEYS, (k) => scores[k].gap);

/** Unit berpindah ke tempat barunya, bukan hilang lalu muncul. Browser yang belum mendukung langsung menampilkan hasilnya. */
function morph(change: () => void) {
    if (!('startViewTransition' in document) || matchMedia('(prefers-reduced-motion: reduce)').matches) return change();
    document.startViewTransition(() => flushSync(change));
}

/** false hanya sesaat setelah halaman dibuka, supaya gauge dan batang tumbuh dari nol. */
function useGrown() {
    const [grown, setGrown] = useState(false);
    useEffect(() => {
        const id = setTimeout(() => setGrown(true), 40);
        return () => clearTimeout(id);
    }, []);
    return grown;
}

const SECOND = 'Tren dan rincian KPI';

export default function Kpi({ targets: official, months, projects: all, decisions: allDecisions, waiting: allWaiting }: Props) {
    const { user } = usePage<SharedProps>().props;
    const filter = useUnitFilter(all);
    const [trial, setTrial] = useState<Partial<Targets>>({});
    const [month, setMonth] = useState<number | null>(null);
    const track = useRef<HTMLDivElement>(null);

    const targets = { ...official, ...trial };
    const projects = all.filter(filter.matches);
    const decisions = allDecisions.filter(filter.matches);
    const waiting = allWaiting.filter(filter.matches);
    const scores = measure(projects, decisions, targets);
    const scoresOf = (p: Measured) => measure([p], decisions.filter((d) => d.projectId === p.id), targets);
    // Dibuka pada KPI yang paling jauh dari target, setelah itu mengikuti pilihan pengguna.
    const [lens, setLens] = useRemember<Key>(KEYS.reduce((worst, k) => (scores[k].gap > scores[worst].gap ? k : worst)), 'kpi');

    const units = [...new Set(projects.map((p) => p.unit))];
    const byUnit = units.length > 1;
    const rows: Row[] = byUnit
        ? units.map((unit) => {
              const own = projects.filter((p) => p.unit === unit);
              return { key: unit, name: unit, about: own.length, scores: measure(own, decisions.filter((d) => d.unit === unit), targets) };
          })
        : projects.map((p) => {
              const state = projectState(p);
              return { key: String(p.id), name: p.name, about: <Badge tone={state.tone}>{state.label}</Badge>, used: p.budget ? Math.round((p.spent / p.budget) * 100) : 0, href: `/proyek/${p.id}`, scores: scoresOf(p) };
          });
    rows.sort((a, b) => b.scores[lens].gap - a.scores[lens].gap || gap(b.scores) - gap(a.scores) || a.name.localeCompare(b.name));

    const pick = (key: Key) => morph(() => setLens(key));
    const open = (unit: string) => {
        morph(() => filter.set(unit));
        // Tombol yang baru diklik sudah hilang, jadi fokus keyboard dipindahkan ke jalurnya.
        track.current?.focus({ preventScroll: true });
        track.current?.scrollIntoView({ block: 'nearest' });
    };
    const view = { rows, lens, targets, byUnit, trying: lens in trial };

    return (
        <>
            <Head title="Kinerja" />
            <Board>
                <Screen next={projects.length ? SECOND : undefined}>
                    <div className={clsx(FULL, '-mb-4 fit:mb-0 fit:shrink-0')}>
                        <PageHeader
                            title="Kinerja"
                            scope={filter.label || (user!.unit ?? 'Seluruh unit')}
                            actions={
                                <>
                                    {filter.control}
                                    {filter.value && (
                                        <Button onClick={() => morph(filter.clear)}>
                                            <X /> Hapus saringan
                                        </Button>
                                    )}
                                </>
                            }
                        >
                            {monthName(months[0])} sampai {monthName(months.at(-1)!)}. Pilih satu KPI untuk melihat siapa yang belum sampai.
                        </PageHeader>
                    </div>
                    <Gauges scores={scores} targets={targets} trial={trial} lens={lens} onPick={pick} projects={projects} decisions={decisions} waiting={waiting} query={filter.value && `?unit=${encodeURIComponent(filter.value)}`} />
                    <div className={clsx(ROW, 'fit:grid-cols-1 fit:flex-[1.6]')}>
                        {projects.length ? (
                            <Track {...view} ref={track} official={official[lens]} onTry={(value) => setTrial(({ [lens]: _, ...rest }) => (value === official[lens] ? rest : { ...rest, [lens]: value }))} onOpen={open} />
                        ) : (
                            <Card className={FULL}>
                                <Empty icon={FolderKanban} title="Belum ada yang bisa dinilai">
                                    Kinerja dihitung dari proyek yang berjalan dan yang sudah selesai.
                                </Empty>
                            </Card>
                        )}
                    </div>
                </Screen>
                {projects.length > 0 && (
                    <Screen title={SECOND}>
                        <div className={clsx(ROW, 'fit:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] fit:flex-1')}>
                            <Trend months={months} projects={projects} target={targets.on_time} note={goal('on_time', targets, 'on_time' in trial)} month={month} onMonth={setMonth} />
                            <Causes projects={projects} scoresOf={scoresOf} month={month} months={months} onClear={() => setMonth(null)} />
                        </div>
                        <div className={clsx(ROW, 'fit:grid-cols-1 fit:flex-[1.1]')}>
                            <Breakdown {...view} unit={units[0]} onPick={pick} onOpen={open} />
                        </div>
                    </Screen>
                )}
            </Board>
        </>
    );
}

/** Satu unit, atau satu proyek bila yang terlihat hanya satu unit. used: persen anggaran yang terpakai, hanya untuk proyek. */
type Row = { key: string; name: string; about: ReactNode; used?: number; href?: string; scores: Scores };
type View = { rows: Row[]; lens: Key; targets: Targets; byUnit: boolean; trying: boolean };

/** Satu proyek hanya bisa sesuai atau melebihi anggaran, jadi yang ditampilkan persen terpakainya. */
const valueOf = (row: Row, key: Key) => (key === 'budget' && row.used !== undefined && row.scores.budget.met !== null ? `${row.used}%` : show(key, row.scores[key].value));

type GaugesProps = { scores: Scores; targets: Targets; trial: Partial<Targets>; lens: Key; onPick: (key: Key) => void; projects: Measured[]; decisions: Decision[]; waiting: Decision[]; query: string };

function Gauges({ scores, targets, trial, lens, onPick, projects, decisions, waiting, query }: GaugesProps) {
    const now = running(projects);
    const over = now.filter((p) => p.overBudget).length;
    const facts: Record<Key, ReactNode> = {
        on_time: `${sum(projects, (p) => total(p.onTime))} dari ${sum(projects, (p) => total(p.due))} tugas yang jatuh tempo`,
        plan: `${sum(now, (p) => p.done)} selesai, rencana hari ini ${sum(now, (p) => p.planned)}`,
        budget: over ? `${over} dari ${now.length} proyek melebihi anggaran` : now.length ? `Semua ${now.length} proyek berjalan` : 'Tidak ada proyek berjalan',
        approval_days: decisions.length ? `Dari ${decisions.length} pengajuan` : 'Belum ada pengajuan yang diputuskan',
    };
    return (
        <div
            className="col-span-2 grid grid-cols-2 gap-4 md:col-span-6 xl:col-span-4 fit:min-h-0 fit:flex-1 fit:gap-3 transition-[grid-template-columns] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] xl:grid-cols-(--cols)"
            // Kartu yang dipilih melebar.
            style={{ '--cols': KEYS.map((k) => `minmax(0,${k === lens ? 2 : 1}fr)`).join(' ') } as CSSProperties}
        >
            {KEYS.map((key) => {
                const { value, met } = scores[key];
                const on = key === lens;
                const days = key === 'approval_days';
                return (
                    <section
                        key={key}
                        className={clsx(
                            '@container relative rounded-xl border bg-card transition-colors has-[button:focus-visible]:outline-2 has-[button:focus-visible]:outline-offset-2 has-[button:focus-visible]:outline-primary-icon',
                            on ? (met === false ? 'border-accent-border timer-glow' : 'border-primary-soft-border promo-glow') : 'hover:border-border-green hover:bg-raised',
                        )}
                    >
                        <div className="flex h-full flex-col gap-3 p-4 sm:p-5 @sm:flex-row @sm:items-center @sm:gap-6">
                            <Gauge
                                value={value === null ? 0 : days ? value / (targets[key] * 2) : value / 100}
                                met={met}
                                target={days ? 0.5 : targets[key] / 100}
                                className="order-2 mx-auto w-full max-w-40 @sm:order-none @sm:mx-0 @sm:max-w-44 @sm:shrink-0 fit:max-w-[clamp(10rem,22vh,13rem)]"
                            >
                                {show(key, value)}
                            </Gauge>
                            <div className="contents @sm:block @sm:min-w-0">
                                <h2 className="order-1 text-xs font-medium text-secondary-foreground @sm:text-base @sm:font-semibold @sm:text-foreground">
                                    <button type="button" aria-pressed={on} onClick={() => onPick(key)} className="text-left outline-none after:absolute after:inset-0 after:rounded-xl">
                                        {TITLES[key]}
                                    </button>
                                </h2>
                                <p className="order-2 hidden text-xs text-secondary-foreground @xs:block @sm:mt-1">{MEANINGS[key]}</p>
                                <div className="order-3 flex grow flex-col items-start gap-2 text-xs text-secondary-foreground tabular-nums @sm:mt-3">
                                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                                        <Verdict met={met} days={days} />
                                        <span>{goal(key, targets, key in trial)}</span>
                                    </div>
                                    <p>{facts[key]}</p>
                                    {days && waiting.length > 0 && (
                                        <Link href={`/persetujuan${query}`} className="relative z-10 text-primary-text underline-offset-4 hover:underline">
                                            {waiting.length} menunggu, terlama {Math.max(...waiting.map((w) => w.days))} hari
                                        </Link>
                                    )}
                                </div>
                            </div>
                        </div>
                    </section>
                );
            })}
        </div>
    );
}

const goal = (key: Key, targets: Targets, trying: boolean) => `${trying ? 'Simulasi' : 'Target'} ${key === 'approval_days' ? 'maks. ' : ''}${show(key, targets[key])}`;

function Verdict({ met, days }: { met: boolean | null; days: boolean }) {
    if (met === null) return <Badge>Belum dinilai</Badge>;
    return met ? <Badge tone="success">Tercapai</Badge> : <Badge tone="warning">{days ? 'Melewati target' : 'Di bawah target'}</Badge>;
}

/** Gauge KALLA dengan garis target. value dan target: 0 sampai 1. */
function Gauge({ value, target, met, className, children }: { value: number; target: number; met: boolean | null; className?: string; children: ReactNode }) {
    const shown = useGrown() ? Math.min(1, value) : 0;
    const arc = { d: 'M12 64A52 52 0 0 1 116 64', pathLength: 100, fill: 'none', strokeWidth: 10, strokeLinecap: 'round' as const };
    // Sama seperti batang: pudar di pangkal, penuh dan berpendar di ujung nilainya.
    const id = useId();
    const [core, tip] = met === false ? ['var(--gold-500)', 'var(--gold-300)'] : ['var(--green-600)', '#00c964'];
    return (
        <div className={clsx('relative', className)}>
            <svg viewBox="0 0 128 72" aria-hidden className="block w-full">
                <path {...arc} className="stroke-track" />
                <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="12" y1="0" x2={64 - 52 * Math.cos(Math.PI * shown)} y2="0">
                    <stop offset="0" stopColor={core} stopOpacity="0.45" />
                    <stop offset="1" stopColor={tip} />
                </linearGradient>
                <path
                    {...arc}
                    stroke={`url(#${id})`}
                    style={{ filter: `drop-shadow(0 0 4px color-mix(in srgb, ${core} 55%, transparent))` }}
                    className="transition-[stroke-dasharray] duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]"
                    strokeDasharray={`${shown * 100} 200`}
                    opacity={value ? 1 : 0}
                />
                <line x1="3" x2="21" y1="64" y2="64" strokeWidth="3" strokeLinecap="round" className="stroke-foreground transition-transform duration-300" style={{ transform: `rotate(${target * 180}deg)`, transformOrigin: '64px 64px' }} />
            </svg>
            <p className="absolute inset-x-0 bottom-0 text-center text-metric-sm font-bold tracking-tight tabular-nums">{children}</p>
        </div>
    );
}

type TrackProps = View & { ref: Ref<HTMLDivElement>; official: number; onTry: (value: number) => void; onOpen: (unit: string) => void };

/** Garis target sebagai garis finis: yang belum sampai ada di jalurnya masing-masing, yang sudah sampai berkumpul di seberangnya. */
function Track({ rows, lens, targets, byUnit, trying, ref, official, onTry, onOpen }: TrackProps) {
    const grown = useGrown();
    const target = targets[lens];
    const days = lens === 'approval_days';
    const behind = rows.filter((r) => r.scores[lens].met === false);
    const there = rows.filter((r) => r.scores[lens].met).sort((a, b) => a.name.localeCompare(b.name));
    const unknown = rows.length - behind.length - there.length;
    const noun = byUnit ? 'unit' : 'proyek';
    const overspend = lens === 'budget' && !byUnit;
    // Ujung kiri jalur: 0%, atau untuk lama persetujuan yang paling lambat.
    const slowest = Math.max(target * 3, ...behind.map((r) => r.scores[lens].value!));
    const place = (r: Row) => (overspend ? 100 / r.used! : days ? (slowest - r.scores[lens].value!) / (slowest - target) : r.scores[lens].value! / target) * 100;

    const ticks = days
        ? [0, 1, 2, 3].map((n) => ({ at: n * 25, label: `${thousands(Math.round((slowest - ((slowest - target) * n) / 4) * 10) / 10)} hari` }))
        : [0, 25, 50, 75].filter((v) => v < target * 0.9).map((v) => ({ at: (v / target) * 100, label: `${v}%` }));

    return (
        <Card
            title={overspend ? 'Realisasi dibanding anggaran' : `${LABELS[lens]}: siapa yang belum sampai?`}
            note={
                <span role="status">
                    {there.length} dari {there.length + behind.length} {noun} {overspend ? 'sesuai anggaran' : 'sudah sampai target'}
                </span>
            }
            className={FULL}
            fill
            action={!overspend && <TargetSlider id={lens} value={target} official={official} trying={trying} onTry={onTry} />}
        >
            <div ref={ref} tabIndex={-1} className="flex flex-col rounded-lg border border-dashed border-border-strong outline-none lg:flex-row fit:mt-2.5 fit:grow">
                <div className="relative p-3 pt-9 lg:w-3/5 lg:pr-0 fit:flex fit:flex-col">
                    {!overspend && behind.length > 0 && (
                        <div aria-hidden className="pointer-events-none absolute inset-y-0 right-3 left-3 text-xs text-caption-foreground tabular-nums lg:right-0">
                            {ticks.map(({ at, label }) => (
                                <span key={label} className="absolute inset-y-0 border-l border-border-faint pt-2.5 pl-1.5" style={{ left: `${at}%` }}>
                                    {label}
                                </span>
                            ))}
                        </div>
                    )}
                    {overspend && behind.length > 0 && <p className="absolute top-2.5 left-4 text-xs text-caption-foreground">Melebihi anggaran, makin ke kiri makin besar</p>}
                    {behind.length ? (
                        <ul className="relative flex flex-col gap-2 fit:grow fit:gap-1">
                            {behind.map((r) => (
                                <li key={r.key} className="relative flex h-10 items-center fit:h-auto fit:max-h-16 fit:min-h-9 fit:grow">
                                    <span aria-hidden className="absolute inset-y-0.5 left-0 rounded-full lane-trail transition-[width] duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]" style={{ width: grown ? `${place(r)}%` : 0 }} />
                                    <span className="relative flex max-w-full min-w-max justify-end transition-[width] duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]" style={{ width: grown ? `${place(r)}%` : 0 }}>
                                        <Runner row={r} lens={lens} onOpen={onOpen} />
                                    </span>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <Empty icon={CheckCircle2} title={there.length ? `Semua ${noun} sudah sampai target` : 'Belum ada yang bisa dinilai'}>
                            {there.length ? 'Geser targetnya untuk melihat siapa yang paling dulu tertinggal.' : 'Angkanya muncul setelah ada data untuk KPI ini.'}
                        </Empty>
                    )}
                </div>
                <div className="relative border-t-2 border-foreground p-3 pt-9 lg:w-2/5 lg:border-t-0 lg:border-l-2 lg:pl-5">
                    <span className="absolute top-0 left-3 -translate-y-1/2 rounded-md bg-inverse px-2.5 py-1 text-xs font-bold whitespace-nowrap text-inverse-foreground tabular-nums lg:left-0 lg:-translate-x-1/2">
                        {overspend ? 'Batas anggaran' : goal(lens, targets, trying)}
                    </span>
                    {there.length ? (
                        <ul className="flex flex-wrap content-start gap-1.5">
                            {there.map((r) => (
                                <li key={r.key} className="max-w-full">
                                    <Runner row={r} lens={lens} onOpen={onOpen} />
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <>
                            <p className="text-sm text-caption-foreground">Belum ada {noun} yang sampai di sini.</p>
                            {!overspend && behind.length > 0 && (
                                <div className="mt-5 max-w-sm text-xs">
                                    <h3 className="text-caption-foreground">Paling dekat ke target</h3>
                                    <ul className="mt-1">
                                        {[...behind]
                                            .sort((a, b) => place(b) - place(a))
                                            .slice(0, 5)
                                            .map((r) => {
                                                const gap = thousands(Math.round(Math.abs(target - r.scores[lens].value!) * 10) / 10);
                                                return (
                                                    <li key={r.key} className="flex justify-between gap-3 border-t border-border-faint py-2 first:border-t-0 fit:py-1.5">
                                                        <span className="min-w-0 truncate font-semibold">{r.name}</span>
                                                        <span className="shrink-0 text-caption-foreground tabular-nums">{days ? `lebih ${gap} hari` : `kurang ${gap} poin`}</span>
                                                    </li>
                                                );
                                            })}
                                    </ul>
                                </div>
                            )}
                        </>
                    )}
                    {unknown > 0 && (
                        <p className="mt-3 text-xs text-caption-foreground">
                            {unknown} {noun} belum punya data untuk KPI ini.
                        </p>
                    )}
                </div>
            </div>
        </Card>
    );
}

/** Kapsul satu unit atau proyek, dari Timeline Task KALLA. */
function Runner({ row, lens, onOpen }: { row: Row; lens: Key; onOpen: (unit: string) => void }) {
    const met = row.scores[lens].met;
    const Icon = met ? CheckCircle2 : TriangleAlert;
    const look = {
        className: clsx(
            'group/tip relative inline-flex max-w-full items-center gap-2 rounded-full border bg-raised text-left font-medium transition-colors hover:z-10 focus-visible:z-10',
            met ? 'min-h-8 border-border-control py-1 pr-3 pl-2 text-xs hover:border-primary-soft-border' : 'h-9 border-accent-border py-1 pr-1.5 pl-3 text-sm shadow-raised hover:border-accent',
        ),
        style: { viewTransitionName: `kpi-${row.key.replace(/\W+/g, '-')}`, viewTransitionClass: 'kpi' } as CSSProperties,
    };
    const inside = (
        <>
            <Icon aria-hidden className={clsx('size-3.5 shrink-0', met ? 'text-primary-icon' : 'text-accent-text')} />
            <span className="truncate">{row.name}</span>
            {met ? <span className="text-caption-foreground tabular-nums">{valueOf(row, lens)}</span> : <span className="rounded-full bg-warning-soft px-2.5 py-0.5 text-xs font-semibold text-warning-soft-foreground tabular-nums">{valueOf(row, lens)}</span>}
            <Tip title={row.name} className="left-1/2">
                {KEYS.map((k) => (
                    <span key={k} className="flex justify-between gap-6">
                        {LABELS[k]} <span className={clsx('tabular-nums', row.scores[k].met === false && 'font-semibold text-inverse-foreground')}>{valueOf(row, k)}</span>
                    </span>
                ))}
            </Tip>
        </>
    );
    return row.href ? (
        <Link href={row.href} {...look}>
            {inside}
        </Link>
    ) : (
        <button type="button" onClick={() => onOpen(row.name)} {...look}>
            {inside}
        </button>
    );
}

/** Hanya simulasi di layar ini. Target resminya tetap di config/projectx.php. */
function TargetSlider({ id, value, official, trying, onTry }: { id: Key; value: number; official: number; trying: boolean; onTry: (value: number) => void }) {
    const [min, max] = RANGES[id];
    return (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs">
            <label className="flex items-center gap-3 text-caption-foreground">
                Coba target lain
                <input
                    type="range"
                    min={min}
                    max={max}
                    value={value}
                    aria-valuetext={show(id, value)}
                    onChange={(e) => onTry(Number(e.target.value))}
                    className="slider w-36 sm:w-44"
                    style={{ '--fill': `${((value - min) / (max - min)) * 100}%` } as CSSProperties}
                />
            </label>
            <span className="w-12 font-semibold tabular-nums">{show(id, value)}</span>
            <Button icon variant="ghost" title={`Kembali ke target ${show(id, official)}`} aria-label={`Kembali ke target ${show(id, official)}`} className={clsx('-my-1.5', !trying && 'invisible max-sm:hidden')} onClick={() => onTry(official)}>
                <RotateCcw />
            </Button>
        </div>
    );
}

type TrendProps = { months: string[]; projects: Measured[]; target: number; note: string; month: number | null; onMonth: (month: number | null) => void };

function Trend({ months, projects, target, note, month, onMonth }: TrendProps) {
    const [hovered, setHovered] = useState<number | null>(null);
    const grown = useGrown();
    const data = months.map((name, i) => {
        const due = sum(projects, (p) => p.due[i]);
        const onTime = sum(projects, (p) => p.onTime[i]);
        return { name, due, onTime, value: percent(onTime, due) };
    });
    const latest = data.map((m) => m.value !== null).lastIndexOf(true);
    const active = hovered ?? month ?? latest;
    const now = data[active];
    return (
        <Card className={WIDE} fill>
            <h2 className="text-base font-semibold">Tren tugas tepat waktu</h2>
            <p className="mt-1 flex flex-wrap items-baseline gap-x-3">
                <span className="text-metric font-bold tracking-tight tabular-nums">{show('on_time', now?.value ?? null)}</span>
                <span className="text-sm text-caption-foreground tabular-nums">{now ? `${monthName(now.name)}, ${now.due ? `${now.onTime} dari ${now.due} tugas` : 'tidak ada tenggat'}` : 'Belum ada tugas yang jatuh tempo'}</span>
            </p>
            <div className="relative mt-12 min-h-48 grow fit:mt-7 fit:min-h-20">
                {[0, 25, 50, 75, 100].map((v) => (
                    <span key={v} aria-hidden className={clsx('absolute inset-x-0 border-t', v ? 'border-dashed border-border-faint' : 'border-border')} style={{ bottom: `${v}%` }} />
                ))}
                <div className="absolute inset-0 grid grid-cols-6" onMouseLeave={() => setHovered(null)}>
                    {data.map((m, i) => {
                        const on = i === active;
                        const low = m.value !== null && m.value < target;
                        return (
                            <button
                                key={m.name}
                                type="button"
                                disabled={m.value === null}
                                aria-pressed={i === month}
                                aria-label={m.value === null ? `${monthName(m.name)}: tidak ada tugas yang jatuh tempo` : `${monthName(m.name)}: ${m.value}%, ${m.onTime} dari ${m.due} tugas tepat waktu`}
                                onClick={() => onMonth(i === month ? null : i)}
                                onMouseEnter={() => setHovered(m.value === null ? null : i)}
                                onFocus={() => setHovered(i)}
                                onBlur={() => setHovered(null)}
                                className="relative flex h-full items-end justify-center rounded-md"
                            >
                                <span
                                    className={clsx('relative w-3/5 max-w-[34px] rounded-t-lg border border-b-0 transition-[height] duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]', low ? (on ? 'bar-gold' : 'bar-gold-idle') : on ? 'bar-active' : 'bar-idle', m.value === null && 'hidden')}
                                    style={{ height: grown ? `${m.value}%` : 0 }}
                                >
                                    {on && <BarValue>{m.value}%</BarValue>}
                                </span>
                            </button>
                        );
                    })}
                </div>
                <span aria-hidden className="pointer-events-none absolute inset-x-0 border-t-2 border-dashed border-foreground/60 transition-[bottom] duration-300" style={{ bottom: `${target}%` }} />
            </div>
            <div aria-hidden className="mt-2.5 grid grid-cols-6 text-center text-xs text-caption-foreground tabular-nums">
                {data.map((m, i) => (
                    <span key={m.name} className={clsx(i === active && ['font-semibold', m.value !== null && m.value < target ? 'text-accent-text' : 'text-primary-text'])}>
                        <span className="block">{shortMonth(m.name)}</span>
                        {show('on_time', m.value)}
                    </span>
                ))}
            </div>
            <p className="mt-4 text-xs text-caption-foreground fit:mt-1.5">
                <span aria-hidden className="mr-2 inline-block w-4 border-t-2 border-dashed border-foreground/60 align-middle" />
                {note}. Pilih satu bulan untuk melihat proyek yang terlambat di bulan itu. Tugas yang lewat tenggat dan belum selesai ikut dihitung tidak tepat waktu.
            </p>
        </Card>
    );
}

/** Penyebab tiap KPI yang meleset di satu proyek. */
function reasons(p: Measured, scores: Scores): string {
    const due = total(p.due);
    return [
        scores.budget.met === false && `realisasi ${rupiahShort(p.spent - p.budget)} di atas anggaran`,
        scores.on_time.met === false && `${due - total(p.onTime)} dari ${due} tugas tidak tepat waktu`,
        // Biasanya tugas yang sama, jadi cukup disebut sekali.
        scores.on_time.met !== false && scores.plan.met === false && `${p.planned - p.done} tugas dari rencana hari ini belum selesai`,
        scores.approval_days.met === false && `persetujuan rata-rata ${show('approval_days', scores.approval_days.value)}`,
    ]
        .filter(Boolean)
        .join(', ');
}

const LISTED = 5;

type CausesProps = { projects: Measured[]; scoresOf: (p: Measured) => Scores; month: number | null; months: string[]; onClear: () => void };

/** Proyek penyebab KPI meleset, atau yang terlambat di bulan yang dipilih pada grafik. */
function Causes({ projects, scoresOf, month, months, onClear }: CausesProps) {
    const [expanded, setExpanded] = useState(false);
    const list =
        month === null
            ? projects
                  .map((p) => ({ p, scores: scoresOf(p) }))
                  .filter(({ scores }) => gap(scores) > 0)
                  .sort((a, b) => gap(b.scores) - gap(a.scores) || a.p.name.localeCompare(b.p.name))
                  .map(({ p, scores }) => ({ p, text: reasons(p, scores) }))
            : projects
                  .map((p) => ({ p, late: p.due[month] - p.onTime[month] }))
                  .filter(({ late }) => late > 0)
                  .sort((a, b) => b.late - a.late || a.p.name.localeCompare(b.p.name))
                  .map(({ p, late }) => ({ p, text: `${late} dari ${p.due[month]} tugas bulan ini tidak tepat waktu` }));
    const named = new Set(projects.map((p) => p.unit)).size > 1;
    return (
        <Card
            title="Perlu diperbaiki"
            note={month === null ? list.length > 0 && `${list.length} proyek` : monthName(months[month])}
            action={
                month !== null && (
                    <Button variant="ghost" className="-my-2 px-2! text-xs" onClick={onClear}>
                        <X /> Semua bulan
                    </Button>
                )
            }
            className={WIDE_RIGHT}
            fill
            footer={
                list.length > LISTED && (
                    <Button variant="ghost" className="-my-2 w-full text-xs" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
                        {expanded ? 'Tampilkan lebih sedikit' : `Tampilkan ${list.length - LISTED} proyek lainnya`}
                    </Button>
                )
            }
        >
            {list.length ? (
                // Daftar lengkapnya digulir di dalam kartu, supaya kartu di sebelahnya tidak ikut memanjang.
                <ul className={clsx('flex grow flex-col', expanded && 'max-h-96 overflow-y-auto fit:max-h-none')}>
                    {list.slice(0, expanded ? undefined : LISTED).map(({ p, text }) => {
                        const state = projectState(p);
                        return (
                            <li key={p.id} className="relative flex grow items-center justify-between gap-4 border-t border-border-faint py-2.5 first:border-t-0 hover:bg-secondary xl:max-h-20 fit:py-1.5">
                                <div className="min-w-0">
                                    <Link href={`/proyek/${p.id}`} className="text-sm font-semibold after:absolute after:inset-0 hover:text-primary-text">
                                        {p.name}
                                    </Link>
                                    <p className="text-xs text-caption-foreground tabular-nums">
                                        {named && `${p.unit}: `}
                                        {named ? text : text.charAt(0).toUpperCase() + text.slice(1)}
                                    </p>
                                </div>
                                <Badge tone={state.tone}>{state.label}</Badge>
                            </li>
                        );
                    })}
                </ul>
            ) : (
                <Empty icon={CheckCircle2} title={month === null ? 'Semua proyek mencapai target' : 'Semua tugas bulan ini tepat waktu'}>
                    {month === null ? 'Proyek yang membuat KPI meleset akan muncul di sini.' : 'Pilih bulan lain di grafik, atau kembali ke semua bulan.'}
                </Empty>
            )}
        </Card>
    );
}

/** Keempat KPI sekaligus. Judul kolom memilih KPI, sama dengan kartu di atas. */
function Breakdown({ rows, lens, targets, byUnit, unit, onPick, onOpen }: View & { unit: string; onPick: (key: Key) => void; onOpen: (unit: string) => void }) {
    const [expanded, setExpanded] = useState(false);
    // Yang mencapai semua target disembunyikan dulu bila daftarnya panjang.
    const short = Math.max(LISTED, rows.filter((r) => gap(r.scores) > 0).length);
    const sorted = [...rows.filter((r) => gap(r.scores) > 0), ...rows.filter((r) => gap(r.scores) === 0)];
    const limit = (key: Key) => (key === 'approval_days' ? `maks. ${targets[key]} hari` : key === 'budget' && !byUnit ? 'maks. 100%' : `min. ${targets[key]}%`);
    const name = 'text-left font-semibold underline-offset-4 hover:text-primary-text hover:underline';
    const title = byUnit ? 'Semua KPI per unit' : 'Semua KPI per proyek';

    return (
        <Card
            title={title}
            note={byUnit ? 'terjauh dari target lebih dulu' : unit}
            className={FULL}
            footer={
                rows.length > short && (
                    <Button variant="ghost" className="-my-2 w-full text-xs" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
                        {expanded ? 'Tampilkan lebih sedikit' : `Tampilkan ${rows.length - short} ${byUnit ? 'unit' : 'proyek'} lain yang mencapai semua target`}
                    </Button>
                )
            }
        >
            <div tabIndex={0} role="region" aria-label={title} className="relative overflow-x-auto rounded-md">
                <table className="w-full min-w-2xl text-left text-sm tabular-nums sm:min-w-3xl">
                    <thead>
                        <tr className="text-xs text-caption-foreground">
                            <th scope="col" className="pr-4 pb-2 font-medium">
                                {byUnit ? 'Unit' : 'Proyek'}
                            </th>
                            <th scope="col" className="pr-4 pb-2 font-medium fit:pb-1.5 max-sm:hidden">
                                {byUnit ? 'Proyek' : 'Kondisi'}
                            </th>
                            {KEYS.map((k) => (
                                <th key={k} scope="col" className="pr-4 pb-2 font-medium">
                                    <button type="button" aria-pressed={k === lens} onClick={() => onPick(k)} className={clsx('text-left underline-offset-4 hover:underline', k === lens && 'font-semibold text-primary-text')}>
                                        {k === 'budget' && !byUnit ? 'Anggaran terpakai' : LABELS[k]}
                                    </button>
                                    <span className="block font-normal">{limit(k)}</span>
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {sorted.slice(0, expanded ? undefined : short).map((r) => (
                            <tr key={r.key} className="border-t border-border-faint hover:bg-secondary">
                                <th scope="row" className="py-2.5 pr-4">
                                    {r.href ? (
                                        <Link href={r.href} className={name}>
                                            {r.name}
                                        </Link>
                                    ) : (
                                        <button type="button" onClick={() => onOpen(r.name)} className={name}>
                                            {r.name}
                                        </button>
                                    )}
                                </th>
                                <td className="py-2.5 pr-4 max-sm:hidden">{r.about}</td>
                                {KEYS.map((k) => (
                                    <td key={k} className="py-2.5 pr-4">
                                        <Cell row={r} id={k} target={k === 'budget' && !byUnit ? 100 : targets[k]} />
                                    </td>
                                ))}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </Card>
    );
}

/** Ikon dan tebal hurufnya ikut berbeda, supaya penilaiannya tidak hanya lewat warna. */
function Cell({ row, id, target }: { row: Row; id: Key; target: number }) {
    const { value, met } = row.scores[id];
    if (met === null) return <span className="text-caption-foreground">–</span>;
    const Icon = met ? CheckCircle2 : TriangleAlert;
    const amount = id === 'budget' && row.used !== undefined ? row.used : value!;
    return (
        <span className="flex items-center gap-3">
            <span className={clsx('inline-flex w-16 shrink-0 items-center gap-1.5 whitespace-nowrap', !met && 'font-semibold text-accent-text')}>
                <Icon aria-hidden className={clsx('size-3.5 shrink-0', met && 'text-primary-icon')} />
                {valueOf(row, id)}
                <span className="sr-only">{met ? ', tercapai' : ', belum tercapai'}</span>
            </span>
            {id !== 'approval_days' && (
                <span aria-hidden className="relative h-1.5 max-w-24 grow rounded-full bg-track max-lg:hidden">
                    <span className={clsx('block h-full rounded-full transition-[width] duration-300', met ? 'glow-brand' : 'glow-gold')} style={{ width: `${Math.min(100, amount)}%` }} />
                    <span className="absolute -inset-y-[3px] w-0.5 -translate-x-1/2 rounded-full bg-foreground" style={{ left: `${target}%` }} />
                </span>
            )}
        </span>
    );
}
