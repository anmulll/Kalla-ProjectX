import clsx from 'clsx';
import { useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { date, dayNumber, daysBetween, fromDayNumber, shortMonth } from './format';

export type CurvePoint = { date: string; plan: number; done: number | null; spent: number | null };

const SERIES = [
    { key: 'plan', name: 'Progress plan', short: 'Plan', stroke: 'stroke-caption-foreground', dash: true },
    { key: 'spent', name: 'Budget terpakai', short: 'Budget', stroke: 'stroke-chart-3', fill: 'bg-chart-3' },
    { key: 'done', name: 'Progress aktual', short: 'Done', stroke: 'stroke-chart-1', fill: 'bg-chart-1' },
] as const;

/** Titik terakhir yang sudah tiba. */
const latest = (points: CurvePoint[]) => points.filter((p) => p.done !== null).length - 1;

/** Selisih pekerjaan selesai dengan rencana hari ini, dalam poin persen. */
export function curveNote(points: CurvePoint[]) {
    const now = points[latest(points)];
    if (!now) return null;
    const gap = now.done! - now.plan;
    return gap === 0 ? 'on track' : `${Math.abs(gap)} poin ${gap < 0 ? 'behind' : 'ahead'} plan`;
}

function Key({ series: s }: { series: (typeof SERIES)[number] }) {
    return (
        <svg aria-hidden className="h-0.5 w-4 shrink-0 overflow-visible">
            <line x1="0" x2="16" y1="1" y2="1" strokeWidth="2" strokeDasharray={'dash' in s ? '4 3' : undefined} className={s.stroke} />
        </svg>
    );
}

/** Garis contoh sebuah seri, untuk keterangan yang dibuat di luar kurva. */
export const CurveKey = ({ of }: { of: (typeof SERIES)[number]['key'] }) => <Key series={SERIES.find((s) => s.key === of)!} />;

/**
 * Kurva-S dengan satu sumbu persen. table: angkanya bisa dibuka, bukan hanya dibaca pembaca layar.
 * Seri tanpa satu angka pun tidak digambar. head: menggantikan keterangan di atasnya. area: bidang di bawah garis progress aktual.
 */
export function Curve({ points, today, table, head, area }: { points: CurvePoint[]; today: string; table?: boolean; head?: ReactNode; area?: boolean }) {
    const series = SERIES.filter((s) => points.some((p) => p[s.key] !== null));
    const columns = (['plan', 'done', 'spent'] as const).map((key) => series.find((s) => s.key === key)).filter((s) => s !== undefined);
    const [at, setAt] = useState<number | null>(null);
    const now = latest(points);
    const from = points[0].date;
    const span = Math.max(1, daysBetween(from, points.at(-1)!.date));
    const top = Math.max(100, Math.ceil(Math.max(...points.map((p) => p.spent ?? 0)) / 25) * 25);
    const x = (d: string) => (daysBetween(from, d) / span) * 100;
    const y = (value: number) => 100 - (value / top) * 100;

    const months: string[] = [];
    for (let n = dayNumber(from); n <= dayNumber(from) + span; n++) if (fromDayNumber(n).endsWith('-01')) months.push(fromDayNumber(n));
    const every = Math.ceil(months.length / 7);

    const follow = (e: PointerEvent<HTMLDivElement>) => {
        const box = e.currentTarget.getBoundingClientRect();
        const day = ((e.clientX - box.left) / box.width) * span;
        const away = (p: CurvePoint) => Math.abs(daysBetween(from, p.date) - day);
        setAt(points.reduce((best, p, i) => (away(p) < away(points[best]) ? i : best), 0));
    };
    const step = (e: KeyboardEvent) => {
        const move = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
        if (!move) return;
        e.preventDefault();
        setAt(Math.min(points.length - 1, Math.max(0, (at ?? now) + move)));
    };

    const current = points[now];
    const showToday = current && today <= points.at(-1)!.date;
    // Nama garis di titik hari ini. Yang berdekatan digeser supaya tidak bertumpuk.
    const labels = current ? series.filter((s) => s.key !== 'plan').map((s) => ({ ...s, y: y(current[s.key]!) })).sort((a, b) => a.y - b.y) : [];
    if (labels.length === 2 && labels[1].y - labels[0].y < 9) {
        const middle = Math.min(92, Math.max(8, (labels[0].y + labels[1].y) / 2));
        [labels[0].y, labels[1].y] = [middle - 4.5, middle + 4.5];
    }
    const picked = at === null ? null : points[at];

    const rows = (
        <table className="w-full text-left text-xs tabular-nums">
            <caption className="sr-only">S-Curve: {columns.map((s) => s.name.toLowerCase()).join(', ')} per tanggal, progress dihitung berdasarkan durasi tiap task</caption>
            <thead>
                <tr className="border-b text-caption-foreground">
                    {['Tanggal', ...columns.map((s) => s.short)].map((h, i) => (
                        <th key={h} scope="col" className={clsx('py-2 font-medium', i > 0 && 'text-right')}>
                            {h}
                        </th>
                    ))}
                </tr>
            </thead>
            <tbody>
                {points.map((p) => (
                    <tr key={p.date} className="border-b border-border-faint">
                        <th scope="row" className="py-1.5 font-normal">
                            {date(p.date)}
                            {p.date === today && ' (hari ini)'}
                        </th>
                        {columns.map((s) => (
                            <td key={s.key} className="py-1.5 text-right">
                                {p[s.key] === null ? '–' : `${p[s.key]}%`}
                            </td>
                        ))}
                    </tr>
                ))}
            </tbody>
        </table>
    );

    return (
        <div className="flex grow flex-col">
            {head ?? (
                <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-caption-foreground tabular-nums fit:gap-x-3 fit:gap-y-0.5">
                    {series.map((s) => (
                        <li key={s.key} className="inline-flex items-center gap-2 whitespace-nowrap">
                            <Key series={s} />
                            {s.name} {current && <strong className="font-semibold text-foreground">{current[s.key]}%</strong>}
                        </li>
                    ))}
                </ul>
            )}
            <div className="relative mt-6 min-h-56 grow fit:mt-3 fit:min-h-24 text-xs text-caption-foreground">
                {Array.from({ length: top / 25 + 1 }, (_, i) => i * 25).map((v) => (
                    <span key={v} aria-hidden>
                        <span className="absolute left-0 w-9 -translate-y-1/2 text-right tabular-nums" style={{ top: `${y(v)}%` }}>
                            {v}%
                        </span>
                        <span className={clsx('absolute right-0 left-11 h-px', v ? 'bg-border-faint' : 'bg-border')} style={{ top: `${y(v)}%` }} />
                    </span>
                ))}
                <div
                    role="group"
                    tabIndex={0}
                    aria-label={`S-Curve. ${series.map((s) => `${s.name} ${current?.[s.key] ?? 0}%`).join(', ')}. Tekan panah kiri atau kanan untuk membaca tanggal lain.`}
                    className="absolute inset-y-0 right-0 left-11 touch-pan-y rounded-sm"
                    onPointerMove={follow}
                    onPointerDown={follow}
                    onPointerLeave={() => setAt(null)}
                    onKeyDown={step}
                    onBlur={() => setAt(null)}
                >
                    {showToday && <span aria-hidden className="absolute inset-y-0 w-px bg-accent" style={{ left: `${x(current.date)}%` }} />}
                    <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full reveal-x overflow-visible">
                        {area && current && <polygon points={`0,100 ${points.flatMap((p) => (p.done === null ? [] : `${x(p.date)},${y(p.done)}`)).join(' ')} ${x(current.date)},100`} className="fill-chart-1" fillOpacity="0.14" />}
                        {/* Pendar garis: garis yang sama, lebih tebal dan samar, di bawahnya. */}
                        {series.map(
                            (s) =>
                                !('dash' in s) && (
                                    <polyline
                                        key={`pendar-${s.key}`}
                                        points={points.flatMap((p) => (p[s.key] === null ? [] : `${x(p.date)},${y(p[s.key]!)}`)).join(' ')}
                                        fill="none"
                                        strokeWidth="8"
                                        strokeOpacity="0.18"
                                        strokeLinejoin="round"
                                        strokeLinecap="round"
                                        vectorEffect="non-scaling-stroke"
                                        className={s.stroke}
                                    />
                                ),
                        )}
                        {series.map((s) => (
                            <polyline
                                key={s.key}
                                points={points.flatMap((p) => (p[s.key] === null ? [] : `${x(p.date)},${y(p[s.key]!)}`)).join(' ')}
                                fill="none"
                                strokeWidth="2"
                                strokeLinejoin="round"
                                strokeLinecap="round"
                                strokeDasharray={'dash' in s ? '5 5' : undefined}
                                vectorEffect="non-scaling-stroke"
                                className={s.stroke}
                            />
                        ))}
                    </svg>
                    {current &&
                        labels.map((s) => (
                            <span key={s.key} aria-hidden>
                                <span className={clsx('absolute size-2.5 -translate-1/2 rounded-full ring-2 ring-card', s.fill)} style={{ left: `${x(current.date)}%`, top: `${y(current[s.key]!)}%` }} />
                                {picked === null && (
                                    <span
                                        className={clsx('absolute -translate-y-1/2 rounded-sm bg-card px-1.5 font-medium whitespace-nowrap text-foreground', x(current.date) > 80 ? '-translate-x-full -ml-2.5' : 'ml-2.5')}
                                        style={{ left: `${x(current.date)}%`, top: `${s.y}%` }}
                                    >
                                        {s.short}
                                    </span>
                                )}
                            </span>
                        ))}
                    {picked && (
                        <>
                            <span aria-hidden className="absolute inset-y-0 w-px bg-foreground/60" style={{ left: `${x(picked.date)}%` }} />
                            {series.map(
                                (s) => picked[s.key] !== null && <span key={s.key} aria-hidden className={clsx('absolute size-2 -translate-1/2 rounded-full ring-2 ring-card', 'fill' in s ? s.fill : 'bg-caption-foreground')} style={{ left: `${x(picked.date)}%`, top: `${y(picked[s.key]!)}%` }} />,
                            )}
                            <div
                                aria-live="polite"
                                className="pointer-events-none absolute top-0 z-20 w-44 -translate-x-1/2 rounded-md bg-inverse px-3 py-2 text-inverse-muted shadow-card"
                                style={{ left: `clamp(5.5rem, ${x(picked.date)}%, calc(100% - 5.5rem))` }}
                            >
                                <p className="font-semibold text-inverse-foreground">
                                    {date(picked.date)}
                                    {picked.date === today && ', hari ini'}
                                </p>
                                {series.map(
                                    (s) =>
                                        picked[s.key] !== null && (
                                            <p key={s.key} className="flex items-center gap-2 tabular-nums">
                                                <Key series={s} />
                                                <span className="flex-1">{s.short}</span>
                                                <strong className="font-semibold text-inverse-foreground">{picked[s.key]}%</strong>
                                            </p>
                                        ),
                                )}
                            </div>
                        </>
                    )}
                </div>
            </div>
            <div aria-hidden className="relative mt-2 ml-11 h-4 text-xs text-caption-foreground">
                {months.map(
                    (m, i) =>
                        i % every === 0 &&
                        x(m) < 95 && (
                            <span key={m} className="absolute" style={{ left: `${x(m)}%` }}>
                                {shortMonth(m)}
                            </span>
                        ),
                )}
            </div>
            {table ? (
                <details className="mt-4 border-t border-border-faint pt-3">
                    <summary className="w-fit cursor-pointer rounded-md text-xs font-medium text-primary-text underline-offset-4 hover:underline">Lihat angka per tanggal</summary>
                    <div className="mt-2 max-w-xl">{rows}</div>
                </details>
            ) : (
                <div className="relative">
                    <div className="sr-only">{rows}</div>
                </div>
            )}
        </div>
    );
}
