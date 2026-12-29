import { Head, Link, usePage, useRemember } from '@inertiajs/react';
import clsx from 'clsx';
import { Banknote, CalendarClock, FileSpreadsheet, FolderKanban, LayoutGrid, ListChecks, Plus, Rows3, Search, SearchX, Users, type LucideIcon } from 'lucide-react';
import { useState, type CSSProperties, type ReactNode } from 'react';
import { date, dayNumber, daysBetween, dueIn, rupiahShort, time } from '../format';
import { NewTask } from '../new-task';
import { sectionUrl, TaskLink } from '../project-parts';
import { ProposeModal } from '../propose-modal';
import { TaskStatusControl } from '../task-status';
import type { Person, Project, SharedProps, StepState, Task, Unit } from '../types';
import { AvatarStack, Badge, Button, buttonClass, Card, Dot, Empty, morph, PageHeader, Pill, projectState, StepBar, StepLegend, stepStates, teamLabel } from '../ui';
import { useUnitFilter } from '../unit-filter';

/** next: tiga tugas terbuka dengan tenggat terdekat. waiting: pengajuan yang menunggu keputusan. openFeedback: feedback yang belum dijawab manajer. */
type Listed = Project & { description: string | null; next: Task[]; meeting: string | null; waiting: number; openFeedback: number; bars: { start: string; due: string; state: StepState }[]; canAddTask: boolean };

const CONDITIONS: Record<string, [string, (p: Project) => boolean]> = {
    '': ['Semua', () => true],
    berjalan: ['Berjalan', (p) => p.status === 'berjalan'],
    persiapan: ['Persiapan', (p) => p.status === 'persiapan'],
    terlambat: ['Terlambat', (p) => p.condition === 'terlambat'],
    berisiko: ['Berisiko', (p) => p.condition === 'berisiko'],
    sesuai: ['Sesuai jadwal', (p) => p.condition === 'sesuai'],
    anggaran: ['Melebihi anggaran', (p) => p.overBudget && p.status === 'berjalan'],
    ditunda: ['Ditunda', (p) => p.status === 'ditunda'],
    diajukan: ['Menunggu', (p) => p.status === 'diajukan'],
    selesai: ['Selesai', (p) => p.status === 'selesai'],
    ditolak: ['Tidak dilanjutkan', (p) => ['ditolak', 'ditarik', 'dibatalkan'].includes(p.status)],
};
const VIEWS = { kartu: ['Kartu', LayoutGrid], tabel: ['Tabel', Rows3] } as const;

const planOf = (p: Project) => (p.status === 'berjalan' && p.tasks ? Math.floor((p.planned / p.tasks) * 100) : undefined);

export default function Projects({ projects, managers, units }: { projects: Listed[]; managers: Person[]; units: Unit[] }) {
    const { url, props } = usePage<SharedProps>();
    const asked = new URLSearchParams(url.split('?')[1]).get('kondisi') ?? '';
    const [condition, setCondition] = useRemember(asked in CONDITIONS ? asked : '', 'kondisi');
    const [search, setSearch] = useRemember('', 'cari');
    const [view, setView] = useRemember<keyof typeof VIEWS>('kartu', 'tampilan');
    const filter = useUnitFilter(projects);
    const [proposing, setProposing] = useState(false);

    const words = search.trim().toLowerCase();
    const found = projects.filter((p) => filter.matches(p) && [p.name, p.unit, p.manager].some((text) => text.toLowerCase().includes(words)));
    const shown = found.filter(CONDITIONS[condition][1]);
    const running = projects.filter((p) => p.status === 'berjalan');

    return (
        <>
            <Head title="Proyek" />
            <PageHeader
                title="Proyek"
                actions={
                    <>
                        {shown.length > 0 && (
                            <a href={`/proyek/ekspor${shown.length < projects.length ? `?proyek=${shown.map((p) => p.id).join()}` : ''}`} className={buttonClass({})}>
                                <FileSpreadsheet /> Ekspor Excel
                            </a>
                        )}
                        {props.user!.canPropose && (
                            <>
                                <Button variant="primary" onClick={() => setProposing(true)}>
                                    <Plus /> {props.user!.role === 'kepala_ict' ? 'Buat proyek' : 'Ajukan proyek'}
                                </Button>
                            </>
                        )}
                    </>
                }
            >
                {running.length} berjalan, {running.filter((p) => p.condition === 'sesuai').length} sesuai jadwal, {running.filter((p) => p.steps.some((t) => t.state === 'terlambat')).length} ada tugas terlambat
            </PageHeader>

            <div className="mb-4 flex flex-wrap items-center gap-3">
                <div className="relative w-full sm:w-72">
                    <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
                    <input type="search" aria-label="Cari proyek" placeholder="Cari proyek, unit, atau manajer" className="control pl-10!" value={search} onChange={(e) => setSearch(e.target.value)} />
                </div>
                {filter.control}
                <div role="group" aria-label="Tampilan" className="ml-auto flex gap-1">
                    {(Object.keys(VIEWS) as (keyof typeof VIEWS)[]).map((id) => {
                        const [label, Icon] = VIEWS[id];
                        return (
                            <Button key={id} variant="ghost" aria-pressed={view === id} onClick={() => morph(() => setView(id))} className={clsx(view === id && 'bg-primary-soft! text-primary-text!')}>
                                <Icon /> {label}
                            </Button>
                        );
                    })}
                </div>
            </div>
            <div role="group" aria-label="Saring menurut kondisi" className="mb-5 flex flex-wrap gap-2">
                {Object.entries(CONDITIONS).map(([id, [label, match]]) => {
                    const count = found.filter(match).length;
                    return (
                        <Pill key={id} on={condition === id} count={count} disabled={!count && condition !== id} onClick={() => morph(() => setCondition(id))}>
                            {label}
                        </Pill>
                    );
                })}
            </div>

            {!shown.length ? (
                <Card>
                    {projects.length ? (
                        <Empty
                            icon={SearchX}
                            title="Tidak ada proyek yang cocok"
                            action={
                                <Button
                                    onClick={() => {
                                        setCondition('');
                                        setSearch('');
                                        filter.clear();
                                    }}
                                >
                                    Hapus saringan
                                </Button>
                            }
                        >
                            Coba kata, kondisi, atau unit lain.
                        </Empty>
                    ) : (
                        <Empty icon={FolderKanban} title="Belum ada proyek">
                            Proyek yang Anda ikuti akan muncul di sini.
                        </Empty>
                    )}
                </Card>
            ) : view === 'kartu' ? (
                <div className="space-y-6">
                    {GROUPS.map(([title, match], i) => {
                        const list = shown.filter(match);
                        return (
                            list.length > 0 && (
                                <section key={title} aria-label={title}>
                                    {/* Judul hanya perlu bila kedua kelompoknya ada. */}
                                    {shown.length > list.length && (
                                        <h2 className="mb-3 flex items-baseline gap-3 text-base font-semibold">
                                            {title} <span className="text-sm font-normal text-caption-foreground tabular-nums">{list.length} proyek</span>
                                        </h2>
                                    )}
                                    <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(21rem,100%),1fr))] gap-4">
                                        {list.map((p) => (
                                            <ProjectCard key={p.id} project={p} today={props.today} brief={i > 0} />
                                        ))}
                                    </ul>
                                </section>
                            )
                        );
                    })}
                </div>
            ) : (
                <Card flush>
                    <ul>
                        {shown.map((p) => {
                            const state = projectState(p);
                            return (
                                <li
                                    key={p.id}
                                    className="relative grid gap-x-6 gap-y-2 border-t border-border-faint px-5 py-4 transition-colors first:border-t-0 hover:bg-secondary sm:px-6 md:grid-cols-[minmax(0,1fr)_10.5rem_7.25rem] md:items-center xl:grid-cols-[minmax(0,1.5fr)_10.5rem_7.25rem_minmax(7rem,1fr)_10.5rem]"
                                >
                                    <span className="min-w-0">
                                        <Link href={`/proyek/${p.id}`} className="font-semibold after:absolute after:inset-0">
                                            {p.name}
                                        </Link>
                                        <span className="block text-xs text-caption-foreground">
                                            {p.unit}, {p.manager}
                                        </span>
                                    </span>
                                    <span>
                                        <Badge tone={state.tone}>{state.label}</Badge>
                                    </span>
                                    <Link href={`/proyek/${p.id}/tim`} aria-label={teamLabel(p)} className="relative w-max rounded-full">
                                        <AvatarStack people={p.team} />
                                    </Link>
                                    <span className="flex items-center gap-3">
                                        <StepBar steps={p.steps} plan={planOf(p)} label={`Tugas selesai ${p.name}`} className="flex-1" />
                                        <span className="w-9 text-right text-xs tabular-nums">{p.progress}%</span>
                                    </span>
                                    <span className="text-xs text-caption-foreground tabular-nums md:col-span-2 xl:col-span-1 xl:text-right">
                                        <span className="block">
                                            {date(p.start)} – {date(p.end)}
                                        </span>
                                        <span className={clsx('block', p.overBudget && 'font-semibold text-destructive-text')}>
                                            {rupiahShort(p.spent)} dari {rupiahShort(p.budget)}
                                        </span>
                                    </span>
                                </li>
                            );
                        })}
                    </ul>
                </Card>
            )}

            {proposing && <ProposeModal managers={managers} units={units} onClose={() => setProposing(false)} />}
        </>
    );
}

/** Proyek yang tidak sedang dikerjakan tidak punya tugas berikutnya, jadi kartunya lebih pendek dan dikelompokkan sendiri. */
const active = (p: Project) => p.status === 'berjalan' || p.status === 'persiapan';
const GROUPS: [string, (p: Project) => boolean][] = [
    ['Sedang dikerjakan', active],
    ['Tidak sedang dikerjakan', (p) => !active(p)],
];

const NOT_RUNNING = { draf: 'Belum diajukan', diajukan: 'Belum dimulai', persiapan: 'Menyusun rencana', ditunda: 'Sedang dihentikan', selesai: 'Sudah selesai', ditolak: 'Tidak dilanjutkan', ditarik: 'Belum diajukan lagi', dibatalkan: 'Tidak dilanjutkan' };

/** Baris kartu memakai subgrid, jadi batang progres dan daftar tugas sejajar dengan kartu di sebelahnya. brief: tanpa daftar tugas. */
function ProjectCard({ project: p, today, brief }: { project: Listed; today: string; brief: boolean }) {
    const running = p.status === 'berjalan';
    const state = projectState(p);
    const late = running && p.end < today;
    // Menjelaskan status Berisiko yang bukan karena hambatan.
    const pending = [p.condition === 'berisiko' && p.forecastEnd && `perkiraan lewat ${daysBetween(p.end, p.forecastEnd)} hari`, p.blocked && `${p.blocked} hambatan`, p.waiting && `${p.waiting} pengajuan`, p.openFeedback && `${p.openFeedback} feedback`].filter(Boolean).join(', ');
    const [adding, setAdding] = useState(false);
    return (
        <li style={{ viewTransitionName: `proyek-${p.id}`, viewTransitionClass: 'geser' } as CSSProperties} className={clsx('grid grid-rows-subgrid gap-y-0 relative rounded-xl border bg-card p-5 text-card-foreground transition hover:z-10 hover:border-border-strong hover:shadow-card has-focus-visible:z-10', brief ? 'row-span-4' : 'row-span-5')}>
            <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="inline-flex items-center gap-1.5 rounded-full border bg-secondary px-2.5 py-0.5 text-xs font-medium">
                        <Dot color={p.color} /> {p.unit}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                        {running && <Badge tone="info">Berjalan</Badge>}
                        {(!running || p.condition !== 'sesuai') && <Badge tone={state.tone}>{p.condition === 'terlambat' ? 'Terlambat' : state.label}</Badge>}
                    </div>
                </div>
                <h2 className="mt-3 font-semibold">
                    <Link href={`/proyek/${p.id}`} className="underline-offset-4 hover:underline">
                        {p.name}
                    </Link>
                </h2>
                <p className="text-xs text-caption-foreground">Manajer: {p.manager}</p>
            </div>

            <p className="mt-3 text-secondary-foreground">{p.description}</p>

            <div className="mt-5">
                <div className="mb-2.5 flex items-end justify-between gap-3 tabular-nums">
                    <p className="text-metric font-bold tracking-tight">{p.progress}%</p>
                    <p className="text-right text-xs text-caption-foreground">
                        <span className={clsx('block font-semibold', late ? 'text-destructive-text' : 'text-foreground')}>{p.status === 'berjalan' ? dueIn(today, p.end) : NOT_RUNNING[p.status]}</span>
                        {date(p.start)} – {date(p.end)}
                    </p>
                </div>
                <StepBar steps={p.steps} plan={planOf(p)} label="Tugas selesai" className="h-2!" />
                <StepLegend steps={p.steps} className="mt-2.5" />
                {!brief && p.bars.length > 0 && <MiniPlan project={p} today={today} />}
            </div>

            {!brief && (
                <div className="mt-4 border-t border-border-faint">
                    {p.next.length ? (
                        <ul>
                            {p.next.map((t) => (
                                <li key={t.id} className="flex items-center justify-between gap-3 border-b border-border-faint py-2.5">
                                    <div className="min-w-0">
                                        <TaskLink task={t} />
                                        <p className="text-xs text-caption-foreground">
                                            {t.assignee}, <span className={clsx(t.due < today && 'font-semibold text-destructive-text')}>{dueIn(today, t.due).toLowerCase()}</span>
                                        </p>
                                    </div>
                                    <div className="shrink-0">
                                        <TaskStatusControl task={t} />
                                    </div>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <p className="py-3 text-xs text-caption-foreground">{p.tasks ? 'Semua tugas sudah selesai.' : 'Belum ada tugas.'}</p>
                    )}
                    <div className="flex items-center justify-between gap-3">
                        {p.tasks > 0 && (
                            <Link href={sectionUrl(p.id, 'tugas')} className="inline-block rounded-md py-2.5 text-xs font-medium text-primary-text underline-offset-4 hover:underline">
                                Lihat semua {p.tasks} tugas
                            </Link>
                        )}
                        {p.canAddTask && (
                            <Button icon variant="ghost" className="ml-auto" aria-label={`Tambah tugas di ${p.name}`} title="Tambah tugas" onClick={() => setAdding(true)}>
                                <Plus />
                            </Button>
                        )}
                    </div>
                </div>
            )}

            <dl className={clsx('space-y-2.5 self-end border-t border-border-faint pt-4', brief && 'mt-4')}>
                <Info icon={Users} label="Tim">
                    <Link href={`/proyek/${p.id}/tim`} aria-label={teamLabel(p)} className="block rounded-full">
                        <AvatarStack people={p.team} />
                    </Link>
                </Info>
                <Info icon={CalendarClock} label="Meeting" muted={!p.meeting}>
                    <Link href={`/proyek/${p.id}/meeting`} className="underline-offset-4 hover:underline">
                        {p.meeting ? `${dueIn(today, p.meeting)}, ${time(p.meeting)}` : 'Belum dijadwalkan'}
                    </Link>
                </Info>
                <Info icon={Banknote} label="Anggaran" danger={p.overBudget}>
                    {rupiahShort(p.spent)} dari {rupiahShort(p.budget)}
                </Info>
                <Info icon={ListChecks} label="Tindak lanjut" muted={!pending}>
                    {pending || 'Tidak ada yang tertunda'}
                </Info>
            </dl>
            {adding && <NewTask initial={p.id} onClose={() => setAdding(false)} />}
        </li>
    );
}

/** Letak tiap tugas di sepanjang proyek, dengan garis hari ini. Rinciannya sudah ada di daftar dan keterangan warna kartu. */
function MiniPlan({ project: p, today }: { project: Listed; today: string }) {
    const start = dayNumber(p.start);
    const length = dayNumber(p.end) + 1 - start;
    const at = (day: number) => Math.min(100, Math.max(0, ((day - start) / length) * 100));
    return (
        <div aria-hidden className="relative mt-3 space-y-0.5 rounded-lg bg-secondary px-1.5 py-2">
            {p.bars.map((b, i) => (
                <span key={i} className="relative block h-1">
                    <span className={clsx('absolute inset-y-0 rounded-full', 'grow-in', stepStates[b.state].bar)} style={{ left: `${at(dayNumber(b.start))}%`, right: `${100 - at(dayNumber(b.due) + 1)}%` }} />
                </span>
            ))}
            <span className="absolute inset-y-1 w-px bg-accent" style={{ left: `${at(dayNumber(today))}%` }} />
        </div>
    );
}

function Info({ icon: Icon, label, muted, danger, children }: { icon: LucideIcon; label: string; muted?: boolean; danger?: boolean; children: ReactNode }) {
    return (
        <div className="flex min-h-6 items-center justify-between gap-3 text-xs">
            <dt className="flex items-center gap-2 text-caption-foreground">
                <Icon aria-hidden className="size-4" /> {label}
            </dt>
            <dd className={clsx('text-right tabular-nums', muted ? 'text-caption-foreground' : 'font-semibold', danger && 'text-destructive-text')}>{children}</dd>
        </div>
    );
}
