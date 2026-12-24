import { Head, Link, useForm, usePage, useRemember } from '@inertiajs/react';
import clsx from 'clsx';
import { Banknote, CalendarClock, FolderKanban, LayoutGrid, ListChecks, Plus, Rows3, Search, SearchX, Users, type LucideIcon } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { date, dueIn, rupiahShort, time } from '../format';
import { TaskLink } from '../project-parts';
import { TaskStatusControl } from '../task-status';
import type { Person, Project, SharedProps, Task } from '../types';
import { AvatarStack, Badge, Button, Card, Empty, Field, FormActions, Modal, MoneyInput, PageHeader, Pill, projectState, StepBar, StepLegend, teamLabel } from '../ui';
import { useUnitFilter } from '../unit-filter';

/** next: tiga tugas terbuka dengan tenggat terdekat. waiting: pengajuan yang menunggu keputusan. */
type Listed = Project & { description: string | null; next: Task[]; meeting: string | null; waiting: number };

const CONDITIONS: Record<string, [string, (p: Project) => boolean]> = {
    '': ['Semua', () => true],
    berjalan: ['Berjalan', (p) => p.status === 'berjalan'],
    terlambat: ['Terlambat', (p) => p.condition === 'terlambat'],
    berisiko: ['Berisiko', (p) => p.condition === 'berisiko'],
    sesuai: ['Sesuai jadwal', (p) => p.condition === 'sesuai'],
    anggaran: ['Melebihi anggaran', (p) => p.overBudget && p.status === 'berjalan'],
    diajukan: ['Menunggu', (p) => p.status === 'diajukan'],
    selesai: ['Selesai', (p) => p.status === 'selesai'],
    ditolak: ['Ditolak', (p) => p.status === 'ditolak'],
};
const VIEWS = { kartu: ['Kartu', LayoutGrid], tabel: ['Tabel', Rows3] } as const;

const planOf = (p: Project) => (p.status === 'berjalan' && p.tasks ? Math.floor((p.planned / p.tasks) * 100) : undefined);

export default function Projects({ projects, managers }: { projects: Listed[]; managers: Person[] }) {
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
                    props.user!.canPropose && (
                        <Button variant="primary" onClick={() => setProposing(true)}>
                            <Plus /> Ajukan proyek
                        </Button>
                    )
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
                <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(21rem,100%),1fr))] gap-4">
                    {shown.map((p) => (
                        <ProjectCard key={p.id} project={p} today={props.today} />
                    ))}
                </ul>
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

            {proposing && <ProposeModal managers={managers} picksManager={props.user!.role === 'kepala_unit'} onClose={() => setProposing(false)} />}
        </>
    );
}

const NOT_RUNNING = { diajukan: 'Belum dimulai', selesai: 'Sudah selesai', ditolak: 'Tidak dilanjutkan' };

/** Lima baris kartu memakai subgrid, jadi batang progres dan daftar tugas sejajar dengan kartu di sebelahnya. */
function ProjectCard({ project: p, today }: { project: Listed; today: string }) {
    const running = p.status === 'berjalan';
    const state = projectState(p);
    const late = running && p.end < today;
    const pending = [p.blocked && `${p.blocked} hambatan`, p.waiting && `${p.waiting} pengajuan`].filter(Boolean).join(', ');
    return (
        <li className="row-span-5 grid grid-rows-subgrid gap-y-0 rounded-xl border bg-card p-5 text-card-foreground">
            <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
                <div className="min-w-0">
                    <h2 className="font-semibold">
                        <Link href={`/proyek/${p.id}`} className="underline-offset-4 hover:underline">
                            {p.name}
                        </Link>
                    </h2>
                    <p className="text-xs text-caption-foreground">
                        {p.unit}, {p.manager}
                    </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                    {running && <Badge tone="info">Berjalan</Badge>}
                    {(!running || p.condition !== 'sesuai') && <Badge tone={state.tone}>{p.condition === 'terlambat' ? 'Terlambat' : state.label}</Badge>}
                </div>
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
            </div>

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
                    <p className="py-3 text-xs text-caption-foreground">{p.tasks ? 'Semua tugas sudah selesai.' : p.status === 'diajukan' ? 'Tugas ditambahkan setelah Direksi menyetujui proyek ini.' : 'Belum ada tugas.'}</p>
                )}
                {p.tasks > 0 && (
                    <Link href={`/proyek/${p.id}/tugas`} className="inline-block rounded-md py-2.5 text-xs font-medium text-primary-text underline-offset-4 hover:underline">
                        Lihat semua {p.tasks} tugas
                    </Link>
                )}
            </div>

            <dl className="space-y-2.5 self-end border-t border-border-faint pt-4">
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
        </li>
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

function ProposeModal({ managers, picksManager, onClose }: { managers: Person[]; picksManager: boolean; onClose: () => void }) {
    const form = useForm({ name: '', description: '', start_date: '', end_date: '', budget: '', manager_id: '', reason: '' });
    const { data, setData, errors } = form;
    return (
        <Modal title="Ajukan proyek baru" onClose={onClose}>
            <form
                className="space-y-4"
                onSubmit={(e) => {
                    e.preventDefault();
                    form.post('/proyek');
                }}
            >
                <Field label="Nama proyek" error={errors.name}>
                    {(p) => <input {...p} required maxLength={255} value={data.name} onChange={(e) => setData('name', e.target.value)} />}
                </Field>
                <Field label="Deskripsi singkat" error={errors.description}>
                    {(p) => <textarea {...p} rows={2} maxLength={2000} value={data.description} onChange={(e) => setData('description', e.target.value)} />}
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Tanggal mulai" error={errors.start_date}>
                        {(p) => <input {...p} type="date" required value={data.start_date} onChange={(e) => setData('start_date', e.target.value)} />}
                    </Field>
                    <Field label="Tenggat" error={errors.end_date}>
                        {(p) => <input {...p} type="date" required min={data.start_date} value={data.end_date} onChange={(e) => setData('end_date', e.target.value)} />}
                    </Field>
                </div>
                <Field label="Anggaran" error={errors.budget}>
                    {(p) => <MoneyInput {...p} required value={data.budget} onValue={(v) => setData('budget', v)} />}
                </Field>
                {picksManager && (
                    <Field label="Manajer proyek" error={errors.manager_id}>
                        {(p) => (
                            <select {...p} required value={data.manager_id} onChange={(e) => setData('manager_id', e.target.value)}>
                                <option value="">Pilih manajer</option>
                                {managers.map((m) => (
                                    <option key={m.id} value={m.id}>
                                        {m.name}
                                    </option>
                                ))}
                            </select>
                        )}
                    </Field>
                )}
                <Field label="Alasan pengajuan" error={errors.reason} hint="Dibaca Direksi saat memutuskan.">
                    {(p) => <textarea {...p} rows={3} required maxLength={1000} value={data.reason} onChange={(e) => setData('reason', e.target.value)} />}
                </Field>
                <FormActions onCancel={onClose} busy={form.processing}>
                    Ajukan ke Direksi
                </FormActions>
            </form>
        </Modal>
    );
}
