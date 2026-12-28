import { Head, usePage } from '@inertiajs/react';
import clsx from 'clsx';
import { ArrowLeft, LayoutTemplate, Plus, Trash2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { NavPill } from '../project-parts';
import { ProposeModal } from '../propose-modal';
import type { Person, ProjectTemplate, SharedProps } from '../types';
import { Badge, Button, ConfirmButton, Empty, PageHeader } from '../ui';

export default function Templates({ templates, managers }: { templates: ProjectTemplate[]; managers: Person[] }) {
    const user = usePage<SharedProps>().props.user!;
    const [chosen, setChosen] = useState<number | null>(null);
    return (
        <>
            <Head title="Template proyek" />
            <PageHeader title="Template proyek">Susunan tugas, anggaran, dan risiko yang siap dipakai saat mengajukan proyek</PageHeader>
            <nav aria-label="Navigasi template" className="mb-4 flex flex-wrap gap-2">
                <NavPill href="/proyek">
                    <ArrowLeft aria-hidden className="size-3.5" /> Semua proyek
                </NavPill>
            </nav>
            {/* Empat baris kartu memakai subgrid, supaya sejajar dengan kartu di sebelahnya. */}
            <ul className="grid gap-4 lg:grid-cols-2">
                {templates.map((t) => (
                    <TemplateCard key={t.id} template={t} onUse={() => setChosen(t.id)} />
                ))}
                {/* Mengisi tempat kosong di sebelah kartu terakhir bila jumlahnya ganjil. */}
                <li className={clsx('grid place-items-center rounded-xl border border-dashed border-input', templates.length % 2 ? 'row-span-4' : 'lg:col-span-2')}>
                    <Empty icon={LayoutTemplate} title="Tambah dari proyek Anda">
                        Buka Tugas di proyek yang susunannya sudah baik, lalu pilih Simpan sebagai template.
                    </Empty>
                </li>
            </ul>
            {chosen && <ProposeModal managers={managers} picksManager={user.role === 'kepala_unit'} templates={templates} templateId={chosen} onClose={() => setChosen(null)} />}
        </>
    );
}

function TemplateCard({ template: t, onUse }: { template: ProjectTemplate; onUse: () => void }) {
    return (
        <li className="row-span-4 grid grid-rows-subgrid gap-y-0 rounded-xl border bg-card p-5 text-card-foreground">
            <div>
                <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
                    <h2 className="font-semibold">{t.name}</h2>
                    <Badge tone={t.unit ? 'success' : 'neutral'}>{t.unit ?? 'Semua unit'}</Badge>
                </div>
                <p className="mt-1 text-secondary-foreground">{t.description}</p>
                <p className="mt-1 text-xs text-caption-foreground tabular-nums">
                    {t.tasks} tugas, {t.phases.length} tahap, sekitar {t.days} hari{t.creator && `. Disimpan ${t.creator}`}
                </p>
            </div>
            <ul className="mt-4 border-t border-border-faint">
                {t.phases.map((p) => (
                    <li key={p.name} className="border-b border-border-faint py-2.5">
                        <div className="flex items-baseline justify-between gap-4">
                            <p className="font-medium">{p.name}</p>
                            <p className="shrink-0 text-xs text-caption-foreground tabular-nums">
                                Hari {p.start + 1}–{Math.max(p.end, p.start + 1)}
                            </p>
                        </div>
                        <div aria-hidden className="relative my-1.5 h-1.5 rounded-full bg-track">
                            <span className="absolute inset-y-0 min-w-1.5 rounded-full bg-chart-3" style={{ left: `${(p.start / t.days) * 100}%`, width: `${((p.end - p.start) / t.days) * 100}%` }} />
                        </div>
                        <p className="text-xs text-caption-foreground">{p.tasks.join(', ')}</p>
                    </li>
                ))}
            </ul>
            <dl className="space-y-2.5 py-4 text-xs">
                <Info label="Pembagian anggaran">{t.costs.length ? t.costs.map((c) => `${c.category} ${String(c.percent).replace('.', ',')}%`).join(', ') : 'Belum ada'}</Info>
                <Info label="Risiko">{t.risks.length ? t.risks.join(', ') : 'Belum ada'}</Info>
            </dl>
            <div className="flex items-end justify-between gap-2 border-t border-border-faint pt-4">
                <Button variant="outline" onClick={onUse}>
                    <Plus /> Ajukan proyek
                </Button>
                {t.canDelete && (
                    <ConfirmButton variant="ghost" icon aria-label={`Hapus template ${t.name}`} url={`/proyek/template/${t.id}`} title="Hapus template?" body={`"${t.name}" tidak bisa dipilih lagi oleh unit Anda. Proyek yang sudah memakainya tidak berubah.`} confirm="Hapus template">
                        <Trash2 />
                    </ConfirmButton>
                )}
            </div>
        </li>
    );
}

function Info({ label, children }: { label: string; children: ReactNode }) {
    return (
        <div className="grid gap-x-4 sm:grid-cols-[8.5rem_minmax(0,1fr)]">
            <dt className="text-caption-foreground">{label}</dt>
            <dd className="text-secondary-foreground tabular-nums">{children}</dd>
        </div>
    );
}
