import { Head, usePage } from '@inertiajs/react';
import clsx from 'clsx';
import { ArrowLeft, Printer } from 'lucide-react';
import type { ReactNode } from 'react';
import { date, dateTime } from './format';
import { LogoKalla } from './logo';
import type { SharedProps } from './types';
import { Button, buttonClass } from './ui';

export type Waiting = { id: number; project: string; title: string; change: string; since: string };

/** Lembar laporan. Di layar tampil sebagai kertas, saat dicetak hanya isinya. back memuat ulang halaman supaya mode warna pengguna kembali. */
export function Report({ title, kind, at, back, controls, badge, children }: { title: string; kind: string; at: string; back: string; controls?: ReactNode; badge?: ReactNode; children: ReactNode }) {
    const { user, demo } = usePage<SharedProps>().props;
    return (
        <div className="mx-auto max-w-[210mm] px-4 py-6 sm:px-6 print:max-w-none print:p-0">
            <Head title={`${kind} ${title}`} />
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
                <a href={back} className={buttonClass({})}>
                    <ArrowLeft /> Kembali
                </a>
                <div className="flex flex-wrap items-center gap-2">
                    {controls}
                    <Button variant="primary" onClick={() => window.print()}>
                        <Printer /> Print / Save PDF
                    </Button>
                </div>
            </div>
            <main className="rounded-xl border bg-card p-5 text-xs text-card-foreground sm:p-8 print:rounded-none print:border-0 print:p-0">
                <header className="mb-5 flex flex-wrap items-start justify-between gap-x-6 gap-y-3 border-b pb-4 print:mb-3 print:pb-3">
                    <div className="min-w-0">
                        <h1 className="text-xl font-semibold tracking-tight text-balance">{title}</h1>
                        <p className="mt-0.5 text-caption-foreground">
                            {kind}, {dateTime(at)}
                        </p>
                    </div>
                    <div className="flex items-center gap-3">
                        {badge}
                        <LogoKalla className="h-6 w-auto" />
                    </div>
                </header>
                <div className="space-y-5 print:space-y-4">{children}</div>
                <footer className="mt-6 border-t pt-3 print:mt-4 print:pt-2 text-caption-foreground">
                    Generated dari ProjectX oleh  {user!.name}, {user!.roleLabel}.{demo && ' Memakai data demo.'}
                </footer>
            </main>
        </div>
    );
}

export function ReportSection({ title, note, children }: { title: string; note?: ReactNode; children: ReactNode }) {
    return (
        <section>
            <h2 className="mb-2 break-after-avoid text-sm font-semibold">
                {title}
                {note && <span className="ml-2 text-xs font-normal text-caption-foreground">{note}</span>}
            </h2>
            {children}
        </section>
    );
}

/** Angka utama laporan. */
export function Facts({ items }: { items: [string, ReactNode, ReactNode][] }) {
    return (
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4 print:grid-cols-4">
            {items.map(([label, value, note]) => (
                <div key={label}>
                    <dt className="text-caption-foreground">{label}</dt>
                    <dd className="mt-0.5 text-base font-semibold tabular-nums">{value}</dd>
                    <dd className="text-caption-foreground tabular-nums">{note}</dd>
                </div>
            ))}
        </dl>
    );
}

/** right: kolom angka, rata kanan. wide: kolom berisi kalimat, selebar kartu di ponsel. */
export function ReportTable({ head, rows, right = [], wide = [], foot }: { head: string[]; rows: { key: string | number; cells: ReactNode[] }[]; right?: number[]; wide?: number[]; foot?: ReactNode[] }) {
    const align = (i: number) => clsx('py-1.5 pr-3 align-top print:py-1 last:pr-0', right.includes(i) && 'text-right tabular-nums max-sm:text-left');
    // Di ponsel tiap baris ditumpuk tiga kolom dengan nama kolomnya, supaya tidak ada yang terpotong di kanan.
    const stacked = 'max-sm:grid max-sm:grid-cols-3 max-sm:gap-x-3 max-sm:gap-y-1.5 max-sm:py-2.5';
    const cell = (i: number) =>
        clsx(align(i), 'max-sm:min-w-0 max-sm:p-0', i === 0 || wide.includes(i) ? 'max-sm:col-span-3' : '', i > 0 && 'max-sm:before:block max-sm:before:font-normal max-sm:before:text-caption-foreground max-sm:before:content-[attr(data-label)]');
    return (
        <div>
            <table className="w-full border-collapse text-left max-sm:block">
                <thead className="max-sm:sr-only">
                    <tr className="border-b border-border-strong text-caption-foreground">
                        {head.map((h, i) => (
                            <th key={h} scope="col" className={clsx(align(i), 'font-medium')}>
                                {h}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody className="max-sm:block">
                    {rows.map((r) => (
                        <tr key={r.key} className={clsx('break-inside-avoid border-b border-border-faint', stacked)}>
                            {r.cells.map((c, i) => (
                                <td key={i} data-label={head[i]} className={cell(i)}>
                                    {c}
                                </td>
                            ))}
                        </tr>
                    ))}
                </tbody>
                {foot && (
                    <tfoot className="table-row-group font-semibold max-sm:block">
                        <tr className={clsx('break-inside-avoid', stacked)}>
                            {foot.map((c, i) => (
                                <td key={i} data-label={head[i]} className={cell(i)}>
                                    {c}
                                </td>
                            ))}
                        </tr>
                    </tfoot>
                )}
            </table>
        </div>
    );
}

export function WaitingTable({ waiting, named }: { waiting: Waiting[]; named?: boolean }) {
    return (
        <ReportTable
            head={[...(named ? ['Project'] : []), 'Request', 'Detail', 'Pending sejak']}
            wide={[named ? 2 : 1]}
            rows={waiting.map((w) => ({ key: w.id, cells: [...(named ? [<span className="font-medium">{w.project}</span>] : []), w.title, w.change.replaceAll('Rp ', 'Rp\u00a0'), <span className="whitespace-nowrap">{date(w.since)}</span>] }))}
        />
    );
}
