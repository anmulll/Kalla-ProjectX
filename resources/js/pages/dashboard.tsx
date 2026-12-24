import { Head, Link, usePage } from '@inertiajs/react';
import clsx from 'clsx';
import { CheckCircle2, FolderKanban } from 'lucide-react';
import { fromDayNumber, dayNumber, longDate, rupiahShort } from '../format';
import { Timeline, type Bar } from '../timeline';
import type { Project, SharedProps } from '../types';
import { Badge, Card, Empty, PageHeader, Progress, projectState } from '../ui';

export default function Dashboard({ projects, waiting }: { projects: Project[]; waiting: number }) {
    const { user, today } = usePage<SharedProps>().props;
    const late = projects.filter((p) => p.condition === 'terlambat');
    const over = projects.filter((p) => p.overBudget);
    const attention = projects.filter((p) => p.condition !== 'sesuai' || p.overBudget).sort((a, b) => b.daysLate - a.daysLate || b.blocked - a.blocked);

    const units = [...new Set(projects.map((p) => p.unit))].sort();
    const bar = (p: Project): Bar => {
        const state = projectState(p);
        return {
            id: p.id,
            label: p.name,
            note: `${state.label}, ${p.progress}% selesai`,
            start: p.start,
            end: p.end,
            tone: state.tone,
            state: state.label,
            progress: p.progress,
            lateSince: p.daysLate ? fromDayNumber(dayNumber(today) - p.daysLate) : undefined,
            href: `/proyek/${p.id}`,
        };
    };

    const counts: [number, string, string, string?][] = [
        [projects.length, 'proyek berjalan', '/proyek?kondisi=berjalan'],
        [late.length, 'terlambat', '/proyek?kondisi=terlambat', late.length ? 'text-destructive-text' : undefined],
        [over.length, 'melebihi anggaran', '/proyek?kondisi=anggaran', over.length ? 'text-destructive-text' : undefined],
        [waiting, 'menunggu persetujuan', '/persetujuan', waiting ? 'text-accent-text' : undefined],
    ];

    return (
        <>
            <Head title="Ringkasan" />
            <PageHeader title="Ringkasan">
                {user!.unit ?? 'Seluruh unit bisnis'}, {longDate(today)}
            </PageHeader>

            <nav aria-label="Jumlah proyek" className="mb-5 grid grid-cols-2 overflow-hidden rounded-xl border bg-card sm:grid-cols-4">
                {counts.map(([n, label, href, tone], i) => (
                    <Link key={label} href={href} className={clsx('flex items-baseline gap-2.5 px-5 py-4 transition-colors hover:bg-muted-hover', i % 2 && 'border-l', i > 1 && 'border-t sm:border-t-0', i === 2 && 'sm:border-l')}>
                        <span className={clsx('text-metric-sm font-bold tracking-tight tabular-nums', tone)}>{n}</span>
                        <span className="text-caption-foreground">{label}</span>
                    </Link>
                ))}
            </nav>

            <Card title="Perlu perhatian" note={attention.length ? 'yang paling terlambat lebih dulu' : undefined} className="mb-5" flush>
                {attention.length ? (
                    <ul>
                        {attention.map((p) => {
                            const state = projectState(p);
                            return (
                                <li key={p.id} className="border-t border-border-faint">
                                    <Link href={`/proyek/${p.id}`} className="grid gap-x-6 gap-y-2 px-5 py-3.5 transition-colors last:rounded-b-xl hover:bg-secondary sm:px-6 md:grid-cols-[minmax(0,2fr)_minmax(0,1.4fr)_9rem_11rem] md:items-center">
                                        <span className="min-w-0">
                                            <span className="block font-semibold">{p.name}</span>
                                            <span className="block text-xs text-caption-foreground">
                                                {p.unit}, {p.manager}
                                            </span>
                                        </span>
                                        <span className="flex flex-wrap gap-1.5">
                                            {p.condition !== 'sesuai' && <Badge tone={state.tone}>{state.label}</Badge>}
                                            {p.blocked > 0 && p.condition === 'terlambat' && <Badge tone="warning">{p.blocked} tugas terhambat</Badge>}
                                            {p.overBudget && <Badge tone="danger">Anggaran +{Math.round((p.spent / p.budget - 1) * 100)}%</Badge>}
                                        </span>
                                        <span className="flex items-center gap-3">
                                            <Progress value={p.progress} label={`Progres ${p.name}`} className="flex-1" />
                                            <span className="w-9 text-right text-xs tabular-nums">{p.progress}%</span>
                                        </span>
                                        <span className="text-xs text-caption-foreground tabular-nums md:text-right">
                                            <span className={clsx(p.overBudget && 'font-semibold text-destructive-text')}>{rupiahShort(p.spent)}</span> dari {rupiahShort(p.budget)}
                                        </span>
                                    </Link>
                                </li>
                            );
                        })}
                    </ul>
                ) : (
                    <Empty icon={CheckCircle2} title="Tidak ada yang mendesak">
                        Semua proyek yang Anda lihat sesuai jadwal dan anggaran.
                    </Empty>
                )}
            </Card>

            <Card title="Linimasa proyek" note="bagian berwarna pekat adalah progres, arsiran adalah keterlambatan">
                {projects.length ? (
                    <Timeline today={today} groups={units.map((name) => ({ name, bars: projects.filter((p) => p.unit === name).map(bar) }))} />
                ) : (
                    <Empty icon={FolderKanban} title="Belum ada proyek berjalan">
                        Proyek muncul di sini setelah disetujui Direksi.
                    </Empty>
                )}
            </Card>
        </>
    );
}
