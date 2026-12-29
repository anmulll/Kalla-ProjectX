import { Link } from '@inertiajs/react';
import clsx from 'clsx';
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type DragEvent, type MouseEvent, type PointerEvent, type ReactNode, type RefObject } from 'react';
import { date, dayNumber, daysBetween, fromDayNumber, longDate, monthName, shortDate, shortMonth } from './format';
import { useTaskDrawer } from './task-drawer';
import type { Step, StepState } from './types';
import { Button, Steps, stepStates, Tip, type Tone } from './ui';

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
export const barTones: Record<Tone, string> = {
    neutral: 'border-caption-foreground/60 bg-muted',
    success: 'border-primary-soft-border bg-linear-to-r from-primary/10 to-primary/45 shadow-[0_0_10px_-2px] shadow-primary/45',
    info: 'border-info/45 bg-linear-to-r from-info/10 to-info/40 shadow-[0_0_10px_-2px] shadow-info/45',
    warning: 'border-accent/50 bg-linear-to-r from-accent/10 to-accent/40 shadow-[0_0_10px_-2px] shadow-accent/45',
    danger: 'border-destructive-hover/55 bg-linear-to-r from-destructive/10 to-destructive/45 shadow-[0_0_10px_-2px] shadow-destructive/45',
};

/** Lebar satu hari dalam piksel. 0 = seluruh rentang dimuat selebar kartu. */
const zooms = [
    { label: 'Semua', day: 0 },
    { label: 'Bulan', day: 5 },
    { label: 'Minggu', day: 24 },
    { label: 'Hari', day: 56 },
];
/** 0 = Senin. 1 Januari 1970 hari Kamis. */
const weekday = (n: number) => (n + 3) % 7;
const weekdayName = new Intl.DateTimeFormat('id-ID', { timeZone: 'UTC', weekday: 'short' });

/** Garis atau pita berulang tiap `period` hari mulai hari `first`, sebagai latar supaya tidak membuat ribuan elemen. size 0 = garis 1px. */
export function stripes(from: number, span: number, first: number, period: number, size: number, color: string) {
    const length = from + span - first;
    return (
        <span
            className="absolute inset-y-0 right-0"
            style={{ left: `${((first - from) / span) * 100}%`, backgroundImage: `repeating-linear-gradient(90deg, ${color} 0 ${size ? `${(size / length) * 100}%` : '1px'}, transparent 0 ${(period / length) * 100}%)` }}
        />
    );
}

/** Geser dengan mouse dan perbesar dengan Ctrl + roda (atau cubit di touchpad). Roda biasa tetap menggulir. Hasilnya dipasang pada wadah yang bisa digulir. */
export function usePan(scroller: RefObject<HTMLDivElement | null>, enabled: boolean, zoom: (direction: 1 | -1, x: number) => void) {
    const dragged = useRef(false);
    const turned = useRef(0);
    // Tanpa daftar ketergantungan: wadahnya bisa baru muncul, dan zoom memakai skala terbaru.
    useEffect(() => {
        const el = scroller.current;
        if (!el) return;
        const wheel = (e: WheelEvent) => {
            if (!e.ctrlKey) return;
            e.preventDefault();
            turned.current += e.deltaY;
            if (Math.abs(turned.current) < 40) return;
            zoom(turned.current < 0 ? 1 : -1, e.clientX);
            turned.current = 0;
        };
        el.addEventListener('wheel', wheel, { passive: false });
        return () => el.removeEventListener('wheel', wheel);
    });
    return {
        onPointerDown: (down: PointerEvent) => {
            dragged.current = false;
            if (!enabled || down.button !== 0 || down.pointerType !== 'mouse') return;
            const el = scroller.current!;
            const start = { x: down.clientX, y: down.clientY, left: el.scrollLeft, top: el.scrollTop };
            const move = (e: globalThis.PointerEvent) => {
                if (Math.abs(e.clientX - start.x) + Math.abs(e.clientY - start.y) > 5) dragged.current = true;
                if (!dragged.current) return;
                el.scrollLeft = start.left - (e.clientX - start.x);
                el.scrollTop = start.top - (e.clientY - start.y);
            };
            const up = () => {
                window.removeEventListener('pointermove', move);
                window.removeEventListener('pointerup', up);
            };
            window.addEventListener('pointermove', move);
            window.addEventListener('pointerup', up);
        },
        onDragStart: (e: DragEvent) => e.preventDefault(),
        onClickCapture: (e: MouseEvent) => {
            // Lepas setelah menyeret bukan klik.
            if (!dragged.current) return;
            dragged.current = false;
            e.preventDefault();
            e.stopPropagation();
        },
    };
}

/** Linimasa KALLA: kapsul di atas sumbu waktu yang sama, dengan garis emas untuk hari ini. Bisa diperbesar sampai per hari dan digeser. */
export function Timeline({ groups, today, deadline, percent }: { groups: { name?: string; note?: string; bars: Bar[] }[]; today: string; deadline?: string; percent?: boolean }) {
    const bars = groups.flatMap((g) => g.bars);
    const first = Math.min(dayNumber(today), ...bars.map((b) => dayNumber(b.start)));
    const last = Math.max(dayNumber(today), ...bars.map((b) => dayNumber(b.end)), deadline ? dayNumber(deadline) : 0);
    const pad = Math.max(3, Math.round((last - first) * 0.03));
    const from = first - pad;
    const [zoom, setZoom] = useState(0);
    const [cursor, setCursor] = useState<number | null>(null);
    const px = zooms[zoom].day;
    // Angka progres ditulis di kanan batang, jadi sumbunya diberi ruang lebih.
    const span = px ? last + pad - from + (percent ? Math.ceil(64 / px) : 0) : Math.round((last + pad - from) * (percent ? 1.08 : 1));
    const scroller = useRef<HTMLDivElement>(null);
    const track = useRef<HTMLDivElement>(null);
    /** Hari yang harus tetap di posisi x layar yang sama setelah skalanya berubah. */
    const anchor = useRef<{ day: number; x: number } | null>(null);

    const dayAt = (x: number) => {
        const r = track.current!.getBoundingClientRect();
        return from + ((x - r.left) / r.width) * span;
    };
    /** Tengah bagian sumbu yang terlihat, di luar kolom nama. */
    const middle = () => {
        const box = scroller.current!.getBoundingClientRect();
        return (Math.max(box.left, track.current!.getBoundingClientRect().left) + box.right) / 2;
    };
    const zoomTo = (next: number, x?: number) => {
        next = Math.min(zooms.length - 1, Math.max(0, next));
        if (next === zoom) return;
        const point = x ?? middle();
        // Dari tampilan penuh lewat tombol, langsung ke hari ini.
        anchor.current = { day: zoom === 0 && x === undefined ? dayNumber(today) : dayAt(point), x: point };
        setZoom(next);
    };
    useLayoutEffect(() => {
        const a = anchor.current;
        if (!a || !px) return;
        const r = track.current!.getBoundingClientRect();
        scroller.current!.scrollLeft += r.left + ((a.day - from) / span) * r.width - a.x;
        anchor.current = null;
    }, [zoom]);

    const pan = usePan(scroller, px > 0, (direction, x) => zoomTo(zoom + direction, x));
    const [openTask, drawer] = useTaskDrawer();
    const hover = (e: PointerEvent) => {
        const r = track.current!.getBoundingClientRect();
        setCursor(e.clientX >= r.left && e.clientX <= r.right ? Math.floor(dayAt(e.clientX)) : null);
    };

    const at = (d: string) => ((dayNumber(d) - from) / span) * 100;

    const months: string[] = [];
    for (let m = fromDayNumber(from).slice(0, 7); ; ) {
        const [y, mm] = m.split('-').map(Number);
        m = mm === 12 ? `${y + 1}-01` : `${y}-${String(mm + 1).padStart(2, '0')}`;
        if (dayNumber(`${m}-01`) > from + span) break;
        months.push(`${m}-01`);
    }
    const every = px ? 1 : Math.ceil(months.length / 9);
    const days = px ? Array.from({ length: span }, (_, i) => from + i).filter((n) => px > 5 || weekday(n) === 0) : [];
    const repeat = (first: number, period: number, size: number, color: string) => stripes(from, span, first, period, size, color);
    const monthStart = `${fromDayNumber(from).slice(0, 7)}-01`;

    const lines = (
        <>
            {px > 5 && repeat(from + ((5 - weekday(from) + 7) % 7), 7, 2, 'var(--color-border-faint)')}
            {px > 0 && repeat(from + ((7 - weekday(from)) % 7), px > 5 ? 1 : 7, 0, 'var(--color-border-faint)')}
            {months.map((m) => (
                <span key={m} className={clsx('absolute inset-y-0 w-px', px ? 'bg-border' : 'bg-border-faint')} style={{ left: `${at(m)}%` }} />
            ))}
            {cursor !== null && <span className="absolute inset-y-0 w-px bg-foreground/40" style={{ left: `${at(fromDayNumber(cursor))}%` }} />}
            {deadline && <span className="absolute inset-y-0 w-px border-l border-dashed border-foreground/50" style={{ left: `${at(deadline)}%` }} />}
            <span className="absolute inset-y-0 w-px bg-accent" style={{ left: `${at(today)}%` }} />
        </>
    );
    const row = clsx('grid', px ? 'grid-cols-[var(--track)] md:grid-cols-[13rem_var(--track)]' : 'md:grid-cols-[minmax(13rem,17rem)_minmax(0,1fr)] md:gap-x-5 fit:grid-cols-[14rem_minmax(0,1fr)] fit:gap-x-3');
    /** Kolom nama tetap terlihat saat sumbunya digeser. */
    const stuck = px ? 'sticky -left-px z-[5] bg-card md:pr-5' : '';

    return (
        <div>
            <div className="mb-1 flex flex-wrap items-center gap-1.5">
                <div role="group" aria-label="Skala waktu" className="flex gap-1">
                    {zooms.map((z, i) => (
                        <Button key={z.label} variant="ghost" aria-pressed={zoom === i} onClick={() => zoomTo(i)} className={clsx('fit:min-h-7 fit:px-2.5 fit:py-0.5 fit:text-xs', zoom === i && 'bg-primary-soft! text-primary-text!')}>
                            {z.label}
                        </Button>
                    ))}
                </div>
                {px > 0 && (
                    <Button
                        variant="ghost"
                        onClick={() => {
                            const r = track.current!.getBoundingClientRect();
                            scroller.current!.scrollBy({ left: r.left + (at(today) / 100) * r.width - middle(), behavior: 'smooth' });
                        }}
                    >
                        Ke hari ini
                    </Button>
                )}
                <span className="ml-auto text-xs text-caption-foreground max-md:hidden">{px ? 'Seret untuk menggeser, Ctrl + gulir untuk memperbesar' : 'Ctrl + gulir untuk memperbesar'}</span>
            </div>
            <div
                ref={scroller}
                tabIndex={px ? 0 : undefined}
                role={px ? 'region' : undefined}
                aria-label={px ? 'Linimasa, bisa digeser' : undefined}
                className={clsx(px && 'max-h-[70vh] fit:max-h-none cursor-grab overflow-auto overscroll-x-contain select-none active:cursor-grabbing')}
                {...pan}
                onPointerMove={hover}
                onPointerLeave={() => setCursor(null)}
            >
            <div className={clsx(px && 'w-max min-w-full')} style={px ? ({ '--track': `minmax(${span * px}px, 1fr)`, '--tip': cursor === null ? undefined : `${at(fromDayNumber(cursor))}%` } as CSSProperties) : undefined}>
            <div className={clsx(row, 'sticky top-0 z-10 bg-card')} aria-hidden>
                <span className={clsx('hidden md:block', stuck)} />
                <div ref={track} className={clsx('@container relative border-b text-xs text-caption-foreground', px ? 'h-[4.5rem]' : 'h-12 fit:h-10')}>
                    {px === 0 &&
                        months.map((m, i) => i % every === 0 && at(m) < 95 && (
                            <span key={m} className="absolute bottom-1.5 pl-1.5" style={{ left: `${at(m)}%` }}>
                                {shortMonth(m)}
                                {m.slice(5, 7) === '01' && <span className="hidden @md:inline"> {m.slice(0, 4)}</span>}
                            </span>
                        ))}
                    {px > 0 &&
                        [monthStart, ...months].map((m, i, all) => {
                            const left = Math.max(0, at(m));
                            return (
                                <span key={m} className="absolute top-6 h-5 font-semibold whitespace-nowrap" style={{ left: `${left}%`, width: `${(i + 1 < all.length ? at(all[i + 1]) : 100) - left}%` }}>
                                    {/* Nama bulan menempel di tepi kiri selama bulannya masih terlihat. */}
                                    <span className="sticky left-0 inline-block max-w-full truncate px-1.5 md:left-[13rem]">{monthName(m)}</span>
                                </span>
                            );
                        })}
                    {days.map((n) => (
                        <span key={n} className={clsx('absolute bottom-1 flex justify-center tabular-nums', px > 5 ? '-translate-x-0' : 'pl-1', weekday(n) > 4 && 'text-destructive-soft-foreground')} style={{ left: `${at(fromDayNumber(n))}%`, width: px > 5 ? `${100 / span}%` : undefined }}>
                            {px > 40 && `${weekdayName.format(n * 86_400_000)} `}
                            {Number(fromDayNumber(n).slice(8))}
                        </span>
                    ))}
                    <span className="absolute top-0 -translate-x-1/2 rounded-full bg-accent px-2 py-0.5 font-semibold whitespace-nowrap text-accent-foreground" style={{ left: `clamp(2rem, ${at(today)}%, calc(100% - 2rem))` }}>
                        Hari ini
                    </span>
                    {cursor !== null && (
                        <span className="absolute top-0 z-10 -translate-x-1/2 rounded-md bg-inverse px-2 py-0.5 font-semibold whitespace-nowrap text-inverse-foreground" style={{ left: `clamp(4.5rem, ${at(fromDayNumber(cursor)) + 50 / span}%, calc(100% - 4.5rem))` }}>
                            {longDate(fromDayNumber(cursor))}
                        </span>
                    )}
                </div>
            </div>
            {groups.map((group, i) => (
                <section key={group.name ?? i} aria-label={group.name}>
                    {group.name && (
                        <div className={row}>
                            <h3 className={clsx('pt-4 pb-1 text-xs font-semibold text-caption-foreground', stuck)}>
                                {group.name}
                                {group.note && <span className="font-normal">, {group.note}</span>}
                            </h3>
                            <div aria-hidden className="relative hidden md:block">{lines}</div>
                        </div>
                    )}
                    <ul>
                        {group.bars.map((bar) => (
                            <BarRow onOpen={openTask} roomy={bars.length < 4} key={bar.id} bar={bar} row={row} at={at} today={today} lines={lines} percent={percent} stuck={stuck} />
                        ))}
                    </ul>
                </section>
            ))}
            </div>
            </div>
            {deadline && (
                <p className="mt-4 flex items-center gap-2 text-xs text-caption-foreground fit:mt-1.5">
                    <span aria-hidden className="h-4 border-l border-dashed border-foreground/50" /> Tenggat proyek {date(deadline)}
                </p>
            )}
            {drawer}
        </div>
    );
}

function BarRow({ bar, row, at, today, lines, percent, stuck, roomy, onOpen }: { onOpen: (e: MouseEvent, href: string) => void; bar: Bar; row: string; at: (d: string) => number; today: string; lines: ReactNode; percent?: boolean; stuck: string; roomy: boolean }) {
    const left = at(bar.start);
    const width = at(bar.end) - left;
    const body = (
        <>
            <div className={clsx('min-w-0 py-2 fit:py-0.5 fit:*:leading-4', stuck, stuck && 'max-md:w-fit max-md:pr-3')}>
                <p className={clsx('text-sm font-medium', bar.href && 'group-hover:text-primary-text')}>{bar.label}</p>
                <p className="text-xs text-caption-foreground">{bar.note}</p>
            </div>
            <div className={clsx('relative flex min-h-11 items-center', roomy ? 'fit:min-h-[clamp(2.5rem,5.4vh,4rem)]' : 'fit:min-h-[clamp(2.125rem,4vh,2.75rem)]')}>
                <span aria-hidden>{lines}</span>
                <span aria-hidden className={clsx('absolute h-7 min-w-2 reveal-x border fit:h-6', !bar.steps && 'overflow-hidden', barTones[bar.tone], bar.lateSince === bar.end ? 'rounded-l-full' : 'rounded-full')} style={{ left: `${left}%`, width: `${width}%` }}>
                    {bar.steps ? <Steps steps={bar.steps} axis={{ left, width, openEnd: bar.lateSince === bar.end }} /> : bar.fill && <span className={clsx('block h-full', stepStates[bar.fill].bar)} />}
                </span>
                {bar.lateSince && (
                    <span
                        aria-hidden
                        className={clsx('late-hatch pointer-events-none absolute h-7 fit:h-6', bar.lateSince === bar.end && 'rounded-r-full border border-l-0 border-destructive-hover/45')}
                        style={{ left: `${at(bar.lateSince)}%`, width: `${at(today) - at(bar.lateSince)}%` }}
                    />
                )}
                {percent && (
                    <span aria-hidden className="absolute pl-2 text-xs font-semibold text-secondary-foreground tabular-nums" style={{ left: `${left + width}%` }}>
                        {bar.progress}%
                    </span>
                )}
                <Tip title={bar.label} className="mb-0 group-has-[[data-step]:hover]/tip:hidden!" style={{ left: `clamp(8rem, var(--tip, ${left + width / 2}%), calc(100% - 8rem))` }}>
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
                <Link href={bar.href} onClick={(e) => /^\/tugas\/\d+$/.test(bar.href!) && onOpen(e, bar.href!)} className={clsx(row, 'group group/tip rounded-md hover:bg-secondary')}>
                    {body}
                </Link>
            ) : (
                <div className={clsx(row, 'group/tip')}>{body}</div>
            )}
            {bar.alert && (
                <p className="sticky left-0 mb-3 max-w-[min(100%,80vw)] rounded-lg border border-accent-border bg-warning-soft px-3 py-2 text-sm text-warning-soft-foreground">
                    <strong className="font-semibold">Terhambat:</strong> {bar.alert}
                </p>
            )}
        </li>
    );
}
