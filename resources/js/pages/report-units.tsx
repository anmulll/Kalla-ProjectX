import { usePage } from '@inertiajs/react';
import { date, rupiahShort } from '../format';
import { Facts, Report, ReportSection, ReportTable, WaitingTable, type Waiting } from '../report';
import type { Condition, Project, SharedProps } from '../types';
import { projectState } from '../ui';
import { useUnitFilter } from '../unit-filter';

type Row = Project & { reasons: string[] };
type Props = { at: string; projects: Row[]; waiting: (Waiting & { unit: string; sector: string })[] };

const sum = (list: Row[], value: (p: Row) => number) => list.reduce((total, p) => total + value(p), 0);
const count = (list: Row[], condition: Condition) => list.filter((p) => p.condition === condition).length;
const share = (list: Row[]) => {
    const budget = sum(list, (p) => p.budget);
    return budget ? `${Math.round((sum(list, (p) => p.spent) / budget) * 100)}%` : '–';
};
const figures = (list: Row[]) => [list.length, count(list, 'sesuai'), count(list, 'berisiko'), count(list, 'terlambat'), rupiahShort(sum(list, (p) => p.budget)), rupiahShort(sum(list, (p) => p.spent)), share(list)];

/** Rekap semua proyek berjalan yang boleh dilihat pengguna, mengikuti saringan unit dari Ringkasan. */
export default function ReportUnits({ at, projects: all, waiting }: Props) {
    const { user } = usePage<SharedProps>().props;
    const filter = useUnitFilter(all);
    const projects = all.filter(filter.matches);
    const units = [...new Set(projects.map((p) => p.unit))].sort();
    const trouble = projects.filter((p) => p.condition !== 'sesuai' || p.overBudget).sort((a, b) => b.daysLate - a.daysLate || b.blocked - a.blocked);
    const asked = waiting.filter(filter.matches);
    return (
        <Report title={filter.label || (user!.unit ?? 'Seluruh unit')} kind="Rekap proyek berjalan" at={at} back={filter.value ? `/?unit=${encodeURIComponent(filter.value)}` : '/'} controls={filter.control}>
            <Facts
                items={[
                    ['Proyek berjalan', projects.length, units.length > 1 ? `di ${units.length} unit` : 'di satu unit'],
                    ['Sesuai jadwal', count(projects, 'sesuai'), `${count(projects, 'berisiko')} berisiko, ${count(projects, 'terlambat')} terlambat`],
                    ['Tugas selesai', `${sum(projects, (p) => p.done)} dari ${sum(projects, (p) => p.tasks)}`, `Rencana hari ini ${sum(projects, (p) => p.planned)}`],
                    ['Realisasi', rupiahShort(sum(projects, (p) => p.spent)), `${share(projects)} dari ${rupiahShort(sum(projects, (p) => p.budget))}`],
                ]}
            />

            {units.length > 1 && (
                <ReportSection title="Kondisi per unit pengguna">
                    <ReportTable
                        head={['Unit pengguna', 'Proyek', 'Sesuai', 'Berisiko', 'Terlambat', 'Anggaran', 'Realisasi', 'Terpakai']}
                        right={[1, 2, 3, 4, 5, 6, 7]}
                        rows={units.map((unit) => ({ key: unit, cells: [<span className="font-medium">{unit}</span>, ...figures(projects.filter((p) => p.unit === unit))] }))}
                        foot={['Total', ...figures(projects)]}
                    />
                </ReportSection>
            )}

            <ReportSection title="Perlu perhatian" note={trouble.length > 0 && `${trouble.length} proyek`}>
                {trouble.length ? (
                    <ReportTable
                        head={['Proyek', 'Kondisi', 'Selesai', 'Terpakai', 'Tenggat', 'Penyebab']}
                        right={[2, 3]}
                        rows={trouble.map((p) => ({
                            key: p.id,
                            cells: [
                                <div className="min-w-48">
                                    <span className="font-medium">{p.name}</span>
                                    <span className="block text-caption-foreground">
                                        {units.length > 1 && `${p.unit}, `}
                                        {p.manager}
                                    </span>
                                </div>,
                                <span className="whitespace-nowrap">{projectState(p).label}</span>,
                                `${p.progress}%`,
                                share([p]),
                                <span className="whitespace-nowrap">{date(p.end)}</span>,
                                [...p.reasons, p.overBudget && `Realisasi ${rupiahShort(p.spent - p.budget)} di atas anggaran.`].filter(Boolean).join(' ') || (p.condition === 'terlambat' ? 'Ada tugas yang lewat tenggat.' : p.forecastEnd ? `Perkiraan selesai ${date(p.forecastEnd)}, karena ${p.problem?.title}.` : 'Belum ada tugas.'),
                            ],
                        }))}
                    />
                ) : (
                    <p className="text-caption-foreground">Semua proyek berjalan sesuai jadwal dan anggaran.</p>
                )}
            </ReportSection>

            {units.length <= 1 && projects.length > trouble.length && (
                <ReportSection title="Sesuai jadwal">
                    <ReportTable
                        head={['Proyek', 'Manajer', 'Selesai', 'Terpakai', 'Tenggat']}
                        right={[2, 3]}
                        rows={projects.filter((p) => !trouble.includes(p)).map((p) => ({ key: p.id, cells: [<span className="font-medium">{p.name}</span>, p.manager, `${p.progress}%`, share([p]), date(p.end)] }))}
                    />
                </ReportSection>
            )}

            {asked.length > 0 && (
                <ReportSection title="Menunggu keputusan" note={`${asked.length} pengajuan`}>
                    <WaitingTable waiting={asked} named />
                </ReportSection>
            )}
        </Report>
    );
}
