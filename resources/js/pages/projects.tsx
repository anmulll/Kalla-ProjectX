import { Head, Link, usePage, useRemember } from '@inertiajs/react';
import clsx from 'clsx';
import { Banknote, CheckCircle2, Clock, FileSpreadsheet, FolderKanban, Hourglass, LayoutGrid, LayoutTemplate, ListChecks, MessageSquare, Plus, Rows3, Search, SearchX, TriangleAlert, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { date, dueIn, rupiahShort } from '../format';
import { ProposeModal } from '../propose-modal';
import type { Person, Project, ProjectTemplate, SharedProps, Task, Unit } from '../types';
import { AvatarStack, Badge, Button, buttonClass, Card, Empty, LinkButton, PageHeader, Pill, projectState, StepBar, teamLabel } from '../ui';
import { useUnitFilter } from '../unit-filter';

/** problem: tugas yang membuat proyek terlambat atau berisiko. waiting: pengajuan yang menunggu keputusan. openFeedback: feedback yang belum dijawab manajer. */
type Listed = Project & { problem: Pick<Task, 'id' | 'title' | 'status'> | null; waiting: number; openFeedback: number };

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

export default function Projects({ projects, managers, units, templates }: { projects: Listed[]; managers: Person[]; units: Unit[]; templates: ProjectTemplate[] }) {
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
                                <LinkButton href="/proyek/template">
                                    <LayoutTemplate /> Template
                                </LinkButton>
                                <Button variant="primary" onClick={() => setProposing(true)}>
                                    <Plus /> {props.user!.role === 'kepala_ict' ? 'Buat proyek' : 'Ajukan proyek'}
                                </Button>
                            </>
                        )}
                    </>
                }
            >
                Status, manajer, dan tenggat setiap proyek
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
                            <Button key={id} variant="ghost" aria-pressed={view === id} onClick={() => setView(id)} className={clsx(view === id && 'bg-primary-soft! text-primary-text!')}>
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
                        <Pill key={id} on={condition === id} count={count} disabled={!count && condition !== id} onClick={() => setCondition(id)}>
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
                    {GROUPS.map(([title, match]) => {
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
                                            <ProjectCard key={p.id} project={p} today={props.today} />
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

            {proposing && <ProposeModal managers={managers} units={units} templates={templates} onClose={() => setProposing(false)} />}
        </>
    );
}

const active = (p: Project) => p.status === 'berjalan' || p.status === 'persiapan';
const GROUPS: [string, (p: Project) => boolean][] = [
    ['Sedang dikerjakan', active],
    ['Tidak sedang dikerjakan', (p) => !active(p)],
];

const NOT_RUNNING = { diajukan: 'Belum dimulai', persiapan: 'Menyusun rencana', ditunda: 'Sedang dihentikan', selesai: 'Sudah selesai', ditolak: 'Tidak dilanjutkan', ditarik: 'Belum diajukan lagi', dibatalkan: 'Tidak dilanjutkan' };

/** Satu hal yang paling perlu diketahui tentang proyek ini. */
function mainIssue(p: Listed): null | { icon: LucideIcon; tone: string; text: string; href?: string } {
    const danger = 'font-medium text-destructive-text';
    const warning = 'font-medium text-warning-soft-foreground';
    if (p.problem)
        return p.problem.status === 'terhambat'
            ? { icon: TriangleAlert, tone: warning, text: `Terhambat: ${p.problem.title}`, href: `/proyek/${p.id}/tugas/${p.problem.id}` }
            : { icon: Clock, tone: danger, text: `Belum selesai: ${p.problem.title}`, href: `/proyek/${p.id}/tugas/${p.problem.id}` };
    if (p.condition === 'terlambat') return { icon: Clock, tone: danger, text: 'Tenggat proyek sudah lewat' };
    if (p.overBudget) return { icon: Banknote, tone: danger, text: `Melebihi anggaran ${rupiahShort(p.spent - p.budget)}`, href: `/proyek/${p.id}/anggaran` };
    if (p.waiting) return { icon: Hourglass, tone: 'text-secondary-foreground', text: `${p.waiting} pengajuan menunggu keputusan`, href: '/persetujuan' };
    if (p.openFeedback) return { icon: MessageSquare, tone: warning, text: `${p.openFeedback} feedback belum ditindaklanjuti`, href: `/proyek/${p.id}/feedback` };
    if (p.condition === 'berisiko') return { icon: ListChecks, tone: warning, text: 'Belum ada tugas' };
    // Yang ditunda, selesai, atau ditolak sudah dijelaskan statusnya.
    if (p.status !== 'berjalan' && p.status !== 'persiapan') return null;
    return { icon: CheckCircle2, tone: 'text-caption-foreground', text: 'Tidak ada masalah' };
}

/** Kondisi, kemajuan, tenggat, dan satu masalah utama. Baris kartu memakai subgrid, jadi isinya sejajar dengan kartu di sebelahnya. */
function ProjectCard({ project: p, today }: { project: Listed; today: string }) {
    const state = projectState(p);
    const issue = mainIssue(p);
    const line = issue && (
        <>
            <issue.icon aria-hidden className="mt-0.5 size-4 shrink-0" /> {issue.text}
        </>
    );
    return (
        <li className="relative row-span-3 grid grid-rows-subgrid gap-y-0 rounded-xl border bg-card p-5 text-card-foreground transition-colors hover:border-border-strong hover:bg-secondary">
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                    <h3 className="text-base font-semibold">
                        <Link href={`/proyek/${p.id}`} className="after:absolute after:inset-0 after:rounded-xl">
                            {p.name}
                        </Link>
                    </h3>
                    <p className="text-sm text-caption-foreground">{p.unit}</p>
                </div>
                <Badge tone={state.tone}>{state.label}</Badge>
            </div>

            <div className="mt-5">
                <div className="mb-2.5 flex items-end justify-between gap-3 tabular-nums">
                    <p className="text-metric font-bold tracking-tight">{p.progress}%</p>
                    <p className={clsx('text-sm', p.status === 'berjalan' && p.end < today ? 'font-semibold text-destructive-text' : 'text-secondary-foreground')}>{p.status === 'berjalan' ? dueIn(today, p.end) : NOT_RUNNING[p.status]}</p>
                </div>
                <StepBar steps={p.steps} plan={planOf(p)} label="Tugas selesai" className="z-10 h-2.5!" />
            </div>

            <div className="mt-5 flex items-center justify-between gap-3 border-t border-border-faint pt-4">
                <p className={clsx('min-w-0 text-sm', issue?.tone)}>
                    {issue?.href ? (
                        <Link href={issue.href} className="relative z-10 flex gap-2 underline-offset-4 hover:underline">
                            {line}
                        </Link>
                    ) : (
                        <span className="flex gap-2">{line}</span>
                    )}
                </p>
                <Link href={`/proyek/${p.id}/tim`} aria-label={teamLabel(p)} className="relative z-10 shrink-0 rounded-full">
                    <AvatarStack people={p.team} />
                </Link>
            </div>
        </li>
    );
}
