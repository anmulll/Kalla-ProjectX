import { Link } from '@inertiajs/react';
import clsx from 'clsx';
import type { ReactNode } from 'react';
import { date, dayNumber, daysBetween, fromDayNumber, shortDate, shortMonth } from './format';
import type { Step, StepState } from './types';
import { Steps, stepStates, Tip, type Tone } from './ui';

export type Bar = {
    id: number;
    label: string;
    note: ReactNode;
    start: string;
    end: string;
    tone: Tone;
    state: string;
    /** Baris terakhir tooltip. Tanpa ini, tooltip memakai state. */
    tip?: string;
    /** Tenggat yang sudah lewat. Arsiran digambar dari sini sampai hari ini. */
    lateSince?: string;
    /** Angka di kanan batang, bila percent. */
    progress?: number;
    /** Isi batang, dipotong per tugas. */
    steps?: Step[];
    /** Isi batang untuk satu tugas: penuh, dengan warna yang sama seperti potongannya di steps. */
    fill?: StepState;
    href?: string;
    alert?: string | null;
};

/** Garis tepi dan dasar batang. */
const barTones: Record<Tone, string> = {
    neutral: 'border-caption-foreground/60 bg-muted',
    success: 'border-primary-soft-border bg-primary-soft',
    info: 'border-info/45 bg-info-soft',
    warning: 'border-accent/50 bg-warning-soft',
    danger: 'border-destructive-hover/55 bg-destructive-soft',
};

/** Linimasa KALLA: kapsul di atas sumbu bulan yang sama, dengan garis emas untuk hari ini. */
export function Timeline({ groups, today, deadline, percent }: { groups: { name?: string; note?: string; bars: Bar[] }[]; today: string; deadline?: string; percent?: boolean }) {
    const bars = groups.flatMap((g) => g.bars);
    const first = Math.min(dayNumber(today), ...bars.map((b) => dayNumber(b.start)));
    const last = Math.max(dayNumber(today), ...bars.map((b) => dayNumber(b.end)), deadline ? dayNumber(deadline) : 0);
    const pad = Math.max(3, Math.round((last - first) * 0.03));
    const from = first - pad;
    // Angka progres ditulis di kanan batang, jadi sumbunya diberi ruang lebih.
    const span = Math.round((last + pad - from) * (percent ? 1.08 : 1));
    const at = (d: string) => ((dayNumber(d) - from) / span) * 100;

    const months: string[] = [];
    for (let m = fromDayNumber(from).slice(0, 7); ; ) {
        const [y, mm] = m.split('-').map(Number);
        m = mm === 12 ? `${y + 1}-01` : `${y}-${String(mm + 1).padStart(2, '0')}`;
        if (dayNumber(`${m}-01`) > from + span) break;
        months.push(`${m}-01`);
    }
    const every = Math.ceil(months.length / 9);

    const lines = (
        <>
            {months.map((m) => (
                <span key={m} className="absolute inset-y-0 w-px bg-border-faint" style={{ left: `${at(m)}%` }} />
            ))}
            {deadline && <span className="absolute inset-y-0 w-px border-l border-dashed border-foreground/50" style={{ left: `${at(deadline)}%` }} />}
            <span className="absolute inset-y-0 w-px bg-accent" style={{ left: `${at(today)}%` }} />
        </>
    );
    const row = 'grid md:grid-cols-[minmax(13rem,17rem)_minmax(0,1fr)] md:gap-x-5';

    return (
        <div>
            <div className={clsx(row, 'sticky top-0 z-10 bg-card')} aria-hidden>
                <span className="hidden md:block" />
                <div className="@container relative h-12 border-b text-xs text-caption-foreground">
                    {months.map((m, i) => i % every === 0 && at(m) < 95 && (
                        <span key={m} className="absolute bottom-1.5 pl-1.5" style={{ left: `${at(m)}%` }}>
                            {shortMonth(m)}
                            {m.slice(5, 7) === '01' && <span className="hidden @md:inline"> {m.slice(0, 4)}</span>}
                        </span>
                    ))}
                    <span className="absolute top-0 -translate-x-1/2 rounded-full bg-accent px-2 py-0.5 font-semibold whitespace-nowrap text-accent-foreground" style={{ left: `clamp(2rem, ${at(today)}%, calc(100% - 2rem))` }}>
                        Hari ini
                    </span>
                </div>
            </div>
            {groups.map((group, i) => (
                <section key={group.name ?? i} aria-label={group.name}>
                    {group.name && (
                        <div className={row}>
                            <h3 className="pt-4 pb-1 text-xs font-semibold text-caption-foreground">
                                {group.name}
                                {group.note && <span className="font-normal">, {group.note}</span>}
                            </h3>
                            <div aria-hidden className="relative hidden md:block">{lines}</div>
                        </div>
                    )}
                    <ul>
                        {group.bars.map((bar) => (
                            <BarRow key={bar.id} bar={bar} row={row} at={at} today={today} lines={lines} percent={percent} />
                        ))}
                    </ul>
                </section>
            ))}
            {deadline && (
                <p className="mt-4 flex items-center gap-2 text-xs text-caption-foreground">
                    <span aria-hidden className="h-4 border-l border-dashed border-foreground/50" /> Tenggat proyek {date(deadline)}
                </p>
            )}
        </div>
    );
}

function BarRow({ bar, row, at, today, lines, percent }: { bar: Bar; row: string; at: (d: string) => number; today: string; lines: ReactNode; percent?: boolean }) {
    const left = at(bar.start);
    const width = at(bar.end) - left;
    const body = (
        <>
            <div className="min-w-0 py-2">
                <p className={clsx('text-sm font-medium', bar.href && 'group-hover:text-primary-text')}>{bar.label}</p>
                <p className="text-xs text-caption-foreground">{bar.note}</p>
            </div>
            <div className="relative flex min-h-11 items-center">
                <span aria-hidden>{lines}</span>
                <span aria-hidden className={clsx('absolute h-7 min-w-2 border', !bar.steps && 'overflow-hidden', barTones[bar.tone], bar.lateSince === bar.end ? 'rounded-l-full' : 'rounded-full')} style={{ left: `${left}%`, width: `${width}%` }}>
                    {bar.steps ? <Steps steps={bar.steps} axis={{ left, width, openEnd: bar.lateSince === bar.end }} /> : bar.fill && <span className={clsx('block h-full', stepStates[bar.fill].fill)} />}
                </span>
                {bar.lateSince && (
                    <span
                        aria-hidden
                        className={clsx('late-hatch pointer-events-none absolute h-7', bar.lateSince === bar.end && 'rounded-r-full border border-l-0 border-destructive-hover/45')}
                        style={{ left: `${at(bar.lateSince)}%`, width: `${at(today) - at(bar.lateSince)}%` }}
                    />
                )}
                {percent && (
                    <span aria-hidden className="absolute pl-2 text-xs font-semibold text-secondary-foreground tabular-nums" style={{ left: `${left + width}%` }}>
                        {bar.progress}%
                    </span>
                )}
                <Tip title={bar.label} className="mb-0 group-has-[[data-step]:hover]/tip:hidden!" style={{ left: `clamp(8rem, ${left + width / 2}%, calc(100% - 8rem))` }}>
                    <span>
                        {date(bar.start)} – {date(bar.end)}
                    </span>
                    <span>{bar.tip ?? bar.state}</span>
                </Tip>
                <span className="sr-only">
                    {percent && `${bar.progress}% selesai. `}
                    {bar.state}. {shortDate(bar.start)} sampai {date(bar.end)}
                    {bar.lateSince && `, lewat ${daysBetween(bar.lateSince, today)} hari`}.
                </span>
            </div>
        </>
    );
    return (
        <li className="border-t border-border-faint first:border-t-0">
            {bar.href ? (
                <Link href={bar.href} className={clsx(row, 'group group/tip rounded-md hover:bg-secondary')}>
                    {body}
                </Link>
            ) : (
                <div className={clsx(row, 'group/tip')}>{body}</div>
            )}
            {bar.alert && (
                <p className="mb-3 rounded-lg border border-accent-border bg-warning-soft px-3 py-2 text-sm text-warning-soft-foreground">
                    <strong className="font-semibold">Terhambat:</strong> {bar.alert}
                </p>
            )}
        </li>
    );
}
