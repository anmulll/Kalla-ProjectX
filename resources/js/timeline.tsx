import { Link, usePage } from '@inertiajs/react';
import clsx from 'clsx';
import { ChevronLeft, Minus, Plus } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type DragEvent, type MouseEvent, type PointerEvent, type ReactNode, type RefObject } from 'react';
import { date, dayNumber, daysBetween, fromDayNumber, longDate, shortDate } from './format';
import { useTaskDrawer } from './task-drawer';
import type { SharedProps, Step, StepState } from './types';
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

/** Garis tepi dan dasar batang. Dasarnya pekat supaya garis latar tidak mencoret judulnya. */
export const barTones: Record<Tone, string> = {
    neutral: 'border-caption-foreground/60 bg-muted',
    success: 'border-primary-soft-border bg-card bg-linear-to-r from-primary/10 to-primary/45 shadow-[0_0_10px_-2px] shadow-primary/45',
    info: 'border-info/45 bg-card bg-linear-to-r from-info/10 to-info/40 shadow-[0_0_10px_-2px] shadow-info/45',
    warning: 'border-accent/50 bg-card bg-linear-to-r from-accent/10 to-accent/40 shadow-[0_0_10px_-2px] shadow-accent/45',
    danger: 'border-destructive-hover/55 bg-card bg-linear-to-r from-destructive/10 to-destructive/45 shadow-[0_0_10px_-2px] shadow-destructive/45',
};

/** 0: Senin, 6: Minggu. */
const weekday = (n: number) => (n + 3) % 7;

/** Hari yang terlihat selebar kartu pada awalnya, di semua linimasa. */
export const DAYS = 53;

/** Hari pertama minggu itu. Nomor hari 0 jatuh di hari Kamis. */
export const weekOf = (n: number, weekStart: number) => n - ((n + 4 - weekStart) % 7);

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
function usePan(scroller: RefObject<HTMLDivElement | null>, enabled: boolean, zoom: (direction: 1 | -1, x: number) => void) {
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

type Zoom = { onOut: () => void; onIn: () => void; canOut: boolean; canIn: boolean; onToday: () => void; note: string };

/** Skala dan geseran kedua linimasa. Sumbunya mulai hari `from` sepanjang `span` hari dan dibuka dengan hari ini (`today`) di tengah, supaya yang sudah lewat kelihatan. days: yang terlihat pada awalnya. */
export function useAxis({ from, span, today, days = DAYS, empty = false }: { from: number; span: number; today: number; days?: number; empty?: boolean }) {
    const scroller = useRef<HTMLDivElement>(null);
    const track = useRef<HTMLDivElement>(null);
    const [factor, setFactor] = useState(1);
    const visible = Math.min(span, Math.max(7, days / factor));
    /** Hari yang harus jatuh di posisi x layar itu setelah skalanya berubah. x null: di tengah sumbu yang terlihat. */
    const home = { day: today + 0.5, x: null };
    const anchor = useRef<{ day: number; x: number | null } | null>(home);
    const [seen, setSeen] = useState({ days, from });
    if (seen.days !== days || seen.from !== from) {
        setSeen({ days, from });
        if (seen.days !== days) setFactor(1);
        anchor.current = home;
    }
    // Linimasa yang muncul lagi setelah kosong dibuka di hari ini, bukan di awal sumbu.
    if (empty) anchor.current = home;

    /** Tepi kiri sumbu yang terlihat, yaitu di kanan kolom nama. */
    const edge = () => scroller.current!.getBoundingClientRect().left + track.current!.offsetLeft;
    const middle = () => (edge() + scroller.current!.getBoundingClientRect().right) / 2;
    const scrollTo = (day: number, x: number, behavior: ScrollBehavior = 'instant') => {
        const r = track.current!.getBoundingClientRect();
        scroller.current!.scrollBy({ left: r.left + ((day - from) / span) * r.width - x, behavior });
    };
    useLayoutEffect(() => {
        const a = anchor.current;
        if (!a || !track.current) return;
        scrollTo(a.day, a.x ?? middle());
        anchor.current = null;
    }, [visible, days, from, empty]);
    /** Tepi kiri dan kanan yang terlihat, dalam persen sumbu. Batang dan angka menempel di sana lewat CSS, tanpa render ulang. */
    const markEdges = () => {
        const [box, axis] = [scroller.current, track.current];
        if (!box || !axis?.offsetWidth) return;
        box.style.setProperty('--seen', String((box.scrollLeft / axis.offsetWidth) * 100));
        box.style.setProperty('--until', String(((box.scrollLeft + box.clientWidth - axis.offsetLeft) / axis.offsetWidth) * 100));
    };
    // Lebar sumbu juga berubah saat diperbesar atau jendelanya diubah, tanpa ada yang digulir.
    useLayoutEffect(() => {
        if (!track.current) return;
        const watcher = new ResizeObserver(markEdges);
        watcher.observe(track.current);
        return () => watcher.disconnect();
    });
    const zoom = (direction: 1 | -1, x?: number) => {
        const next = Math.min(span, Math.max(7, visible * (direction > 0 ? 1 / 1.5 : 1.5)));
        if (next === visible) return;
        const point = x ?? middle();
        const r = track.current!.getBoundingClientRect();
        anchor.current = { day: from + ((point - r.left) / r.width) * span, x: point };
        setFactor(days / next);
    };
    const pan = usePan(scroller, true, zoom);
    return {
        track,
        visible,
        /** Dipasang pada wadah yang digulir. */
        area: { ref: scroller, ...pan, onScroll: markEdges },
        zoom: { onOut: () => zoom(-1), onIn: () => zoom(1), canOut: visible < span, canIn: visible > 7, onToday: () => scrollTo(today + 0.5, middle(), 'smooth'), note: `${Math.round(visible)} hari terlihat` } satisfies Zoom,
        /** Lebar isi wadah. --label: kolom nama. --floor: lebar sumbu paling sempit di ponsel. */
        width: `calc(var(--label) + max(100% - var(--label), var(--floor)) * ${span / visible})`,
    };
}

const faded = (percent: number) => `color-mix(in srgb, var(--color-foreground) ${percent}%, transparent)`;

/**
 * Garis latar kedua linimasa: satu garis tiap awal minggu, arsiran tipis akhir pekan dan libur nasional selama masih lega, garis harian saat dekat, dan garis hari ini. from: awal minggu.
 * Satu lapisan untuk seluruh daftar supaya tidak putus antarbaris. Bagian yang sudah terlewat dipotong supaya tidak muncul di kolom nama.
 */
export function GridLines({ from, span, visible, today, children }: { from: number; span: number; visible: number; today: number; children?: ReactNode }) {
    const { holidays } = usePage<SharedProps>().props;
    const saturday = from + ((5 - weekday(from) + 7) % 7) - 7;
    return (
        <span aria-hidden className="pointer-events-none absolute inset-y-0 right-0 left-(--label)" style={{ clipPath: 'inset(0 0 0 calc(var(--seen, 0) * 1%))' }}>
            {visible <= 63 && stripes(from, span, saturday, 7, 2, faded(3))}
            {visible <= 63 &&
                Object.keys(holidays)
                    .map(dayNumber)
                    .filter((n) => n >= from && n < from + span && weekday(n) < 5)
                    .map((n) => <span key={n} className="absolute inset-y-0" style={{ left: `${((n - from) / span) * 100}%`, width: `${100 / span}%`, background: faded(3) }} />)}
            {visible <= 21 && stripes(from, span, from, 1, 0, faded(5))}
            {stripes(from, span, from, visible <= 210 ? 7 : 7 * Math.ceil(visible / 70), 0, faded(10))}
            <span className="absolute inset-y-0 w-px bg-accent" style={{ left: `${((today - from + 0.5) / span) * 100}%` }} />
            {children}
        </span>
    );
}

/** Tanggal di atas sumbu, sama di kedua linimasa. */
export function AxisDates({ from, span, visible, today }: { from: number; span: number; visible: number; today: number }) {
    const { holidays } = usePage<SharedProps>().props;
    // Label minggu yang terlalu rapat diloncati. Sampai tiga minggu, setiap hari diberi angka.
    const daily = visible <= 21;
    const every = Math.ceil(visible / 70);
    const at = (n: number) => ((n - from) / span) * 100;
    // Tanggal yang sudah tergeser lewat tepi kiri disembunyikan utuh, bukan terpotong separuh. Kelonggaran 0,3% untuk pembulatan posisi gulir.
    const shown = (percent: number) => `clamp(0, (${percent} - var(--seen, 0)) * 100 + 30, 1)`;
    return (
        <>
            {Array.from({ length: span }, (_, i) => from + i).map((n) => {
                const first = (n - from) % 7 === 0;
                const day = fromDayNumber(n);
                const holiday = holidays[day];
                // Label di ujung kanan yang tidak muat akan melebarkan sumbu, sehingga diperkecil penuh pun masih bisa bergeser.
                if (!daily && !(first && ((n - from) / 7) % every === 0 && from + span - n >= visible / 18)) return null;
                return (
                    <span key={n} title={daily ? holiday : undefined} className={clsx('absolute whitespace-nowrap', daily && holiday && 'font-semibold text-destructive-text', daily ? 'bottom-1 text-center' : 'top-1 pl-1')} style={{ left: `${at(n)}%`, width: daily ? `${100 / span}%` : undefined, opacity: shown(at(n)) }}>
                        {daily && !day.endsWith('-01') && !first ? Number(day.slice(8)) : shortDate(day)}
                    </span>
                );
            })}
            {/* Belum sampai per hari, libur ditandai titik; namanya muncul saat diarahkan. */}
            {!daily &&
                visible <= 63 &&
                Object.entries(holidays)
                    .map(([day, name]) => [dayNumber(day), name] as const)
                    .filter(([n]) => n >= from && n < from + span && n !== today)
                    .map(([n, name]) => <span key={n} title={`${longDate(fromDayNumber(n))}, ${name}`} className="absolute bottom-1 size-2 -translate-x-1/2 rounded-full bg-destructive" style={{ left: `${at(n + 0.5)}%`, opacity: shown(at(n)) }} />)}
            {today >= from && today < from + span && (
                <span className="absolute bottom-0.5 -translate-x-1/2 rounded-full bg-accent px-1.5 font-semibold text-accent-foreground" style={{ left: `${at(today + 0.5)}%`, opacity: shown(at(today)) }}>
                    {Number(fromDayNumber(today).slice(8))}
                </span>
            )}
        </>
    );
}

/** Kontrol skala yang sama untuk kedua linimasa. children: saringan di depan tombolnya. zoom kosong: tidak ada yang bisa diperbesar. */
export function ZoomControls({ zoom, children }: { zoom?: Zoom; children?: ReactNode }) {
    const icon = 'fit:size-7';
    return (
        <div className="flex flex-wrap items-center gap-1.5 pb-3 fit:pb-1">
            {children}
            {zoom && (
                <>
                    <Button icon className={icon} onClick={zoom.onOut} disabled={!zoom.canOut} aria-label="Zoom out timeline" title="Zoom out (Ctrl + scroll)">
                        <Minus />
                    </Button>
                    <Button icon className={icon} onClick={zoom.onIn} disabled={!zoom.canIn} aria-label="Zoom in timeline" title="Zoom in (Ctrl + scroll)">
                        <Plus />
                    </Button>
                    <Button variant="ghost" className="fit:min-h-7 fit:py-0.5 fit:text-xs" onClick={zoom.onToday} disabled={!zoom.onToday}>
                        Ke hari ini
                    </Button>
                    <span className="ml-auto text-xs text-caption-foreground tabular-nums max-md:hidden">{zoom.note}</span>
                </>
            )}
        </div>
    );
}

/** Linimasa KALLA: kapsul di atas sumbu waktu yang sama, dengan garis emas untuk hari ini. Bisa diperbesar sampai per hari dan digeser. */
export function Timeline({ groups, today, deadline, percent }: { groups: { name?: string; note?: string; bars: Bar[] }[]; today: string; deadline?: string; percent?: boolean }) {
    const { weekStart = 1, holidays } = usePage<SharedProps>().props;
    const bars = groups.flatMap((g) => g.bars);
    const now = dayNumber(today);
    const thisWeek = weekOf(now, weekStart);
    const from = weekOf(Math.min(thisWeek - 28, ...bars.map((b) => dayNumber(b.start))), weekStart);
    const end = Math.max(thisWeek + DAYS, ...bars.map((b) => dayNumber(b.end) + 1), deadline ? dayNumber(deadline) + 1 : 0);
    // Angka progres ditulis di kanan batang, jadi sumbunya diberi ruang lebih.
    const span = Math.ceil(((end - from) * (percent ? 1.08 : 1)) / 7) * 7;
    const axis = useAxis({ from, span, today: now });
    const [cursor, setCursor] = useState<number | null>(null);
    const [openTask, drawer] = useTaskDrawer();
    const hover = (e: PointerEvent) => {
        const r = axis.track.current!.getBoundingClientRect();
        setCursor(e.clientX >= r.left && e.clientX <= r.right ? Math.floor(from + ((e.clientX - r.left) / r.width) * span) : null);
    };

    const at = (d: string) => ((dayNumber(d) - from) / span) * 100;
    const row = 'grid grid-cols-[minmax(0,1fr)] md:grid-cols-[var(--label)_minmax(0,1fr)]';
    /** Kolom nama tetap terlihat saat sumbunya digeser. */
    const stuck = 'sticky -left-px z-[5] bg-card md:pr-5';

    return (
        <div>
            <ZoomControls zoom={axis.zoom} />
            <div
                {...axis.area}
                tabIndex={0}
                role="region"
                aria-label="Timeline, bisa di-drag"
                className="@container max-h-[70vh] cursor-grab overflow-auto overscroll-x-contain select-none active:cursor-grabbing fit:max-h-none"
                onPointerMove={hover}
                onPointerLeave={() => setCursor(null)}
            >
                {/* Di ponsel nama ada di atas batangnya, jadi tidak ada kolom nama. */}
                <div className="[--floor:43rem] [--label:0rem] md:[--floor:0rem] md:[--label:13rem] fit:[--label:14rem]" style={{ width: axis.width, '--tip': cursor === null ? undefined : `${at(fromDayNumber(cursor))}%` } as CSSProperties}>
                    <div className={clsx(row, 'sticky top-0 z-10 bg-card')} aria-hidden>
                        <span className={clsx('hidden md:block', stuck)} />
                        <div ref={axis.track} className="relative h-12 border-b text-xs text-caption-foreground tabular-nums fit:h-10">
                            <AxisDates from={from} span={span} visible={axis.visible} today={now} />
                            {cursor !== null && (
                                <span className="absolute top-0 z-10 -translate-x-1/2 rounded-md bg-inverse px-2 py-0.5 font-semibold whitespace-nowrap text-inverse-foreground" style={{ left: `clamp(4.5rem, ${at(fromDayNumber(cursor)) + 50 / span}%, calc(100% - 4.5rem))` }}>
                                    {[longDate(fromDayNumber(cursor)), holidays[fromDayNumber(cursor)]].filter(Boolean).join(', ')}
                                </span>
                            )}
                        </div>
                    </div>
                    <div className="relative">
                        <GridLines from={from} span={span} visible={axis.visible} today={now}>
                            {cursor !== null && <span className="absolute inset-y-0 w-px bg-foreground/40" style={{ left: `${at(fromDayNumber(cursor))}%` }} />}
                            {deadline && <span className="absolute inset-y-0 w-px border-l border-dashed border-foreground/50" style={{ left: `${at(deadline)}%` }} />}
                        </GridLines>
                        <div className="relative">
                            {groups.map((group, i) => (
                                <section key={group.name ?? i} aria-label={group.name}>
                                    {group.name && (
                                        <div className={row}>
                                            <h3 className={clsx('pt-4 pb-1 text-xs font-semibold text-caption-foreground max-md:w-[calc(100cqw-1rem)] max-md:pr-3', stuck)}>
                                                {group.name}
                                                {group.note && <span className="font-normal">, {group.note}</span>}
                                            </h3>
                                        </div>
                                    )}
                                    <ul>
                                        {group.bars.map((bar) => (
                                            <BarRow onOpen={openTask} roomy={bars.length < 4} key={bar.id} bar={bar} row={row} at={at} today={today} percent={percent} stuck={stuck} />
                                        ))}
                                    </ul>
                                </section>
                            ))}
                        </div>
                    </div>
                </div>
            </div>
            {deadline && (
                <p className="mt-4 flex items-center gap-2 text-xs text-caption-foreground fit:mt-1.5">
                    <span aria-hidden className="h-4 border-l border-dashed border-foreground/50" /> Deadline project {date(deadline)}
                </p>
            )}
            {drawer}
        </div>
    );
}

function BarRow({ bar, row, at, today, percent, stuck, roomy, onOpen }: { onOpen: (e: MouseEvent, href: string) => void; bar: Bar; row: string; at: (d: string) => number; today: string; percent?: boolean; stuck: string; roomy: boolean }) {
    const left = at(bar.start);
    const width = at(bar.end) - left;
    /** Titik yang, bila sudah terlewat di kiri, berarti batangnya tidak terlihat sama sekali. */
    const gone = bar.lateSince ? at(today) : left + width;
    // Yang sudah terlewat dipotong membulat di tepi kiri sumbu, tidak tersisa separuh di bawah kolom nama.
    const cut = (start: number) => `inset(0 0 0 max(0px, var(--seen, 0) * 1cqw - ${start}cqw) round 9999px)`;
    const body = (
        <>
            <div className={clsx('min-w-0 py-2 max-md:w-[calc(100cqw-1rem)] max-md:pr-3 fit:py-0.5 fit:*:leading-4', stuck)}>
                <p className={clsx('text-sm font-medium', bar.href && 'group-hover:text-primary-text')}>{bar.label}</p>
                <p className="text-xs text-caption-foreground">{bar.note}</p>
            </div>
            <div className={clsx('@container relative flex min-h-11 items-center', roomy ? 'fit:min-h-[clamp(2.5rem,5.4vh,4rem)]' : 'fit:min-h-[clamp(2.125rem,4vh,2.75rem)]')}>
                <span aria-hidden className={clsx('absolute h-7 min-w-2 reveal-x border fit:h-6', !bar.steps && 'overflow-hidden', barTones[bar.tone], bar.lateSince === bar.end ? 'rounded-l-full' : 'rounded-full')} style={{ left: `${left}%`, width: `${width}%`, clipPath: cut(left) }}>
                    {bar.steps ? <Steps steps={bar.steps} axis={{ left, width, openEnd: bar.lateSince === bar.end }} /> : bar.fill && <span className={clsx('block h-full', stepStates[bar.fill].bar)} />}
                </span>
                {bar.lateSince && (
                    <span
                        aria-hidden
                        className={clsx('late-hatch pointer-events-none absolute h-7 fit:h-6', bar.lateSince === bar.end && 'rounded-r-full border border-l-0 border-destructive-hover/45')}
                        style={{ left: `${at(bar.lateSince)}%`, width: `${at(today) - at(bar.lateSince)}%`, clipPath: cut(at(bar.lateSince)) }}
                    />
                )}
                {percent && (
                    // Selama batangnya masih berlanjut ke kanan, angkanya menempel di tepi kanan yang terlihat.
                    <span aria-hidden className="absolute ml-1 rounded-full bg-card px-1.5 text-xs font-semibold text-secondary-foreground tabular-nums" style={{ left: `max(${left}cqw, min(${left + width}cqw, var(--until, 100) * 1cqw - 3.5rem))` }}>
                        {bar.progress}%
                    </span>
                )}
                {/* Batang yang seluruhnya sudah terlewat meninggalkan penanda di tepi kiri. */}
                <span aria-hidden className="absolute flex h-6 items-center overflow-hidden rounded-full bg-secondary text-xs whitespace-nowrap text-caption-foreground tabular-nums" style={{ left: 'calc(var(--seen, 0) * 1cqw)', width: `clamp(0px, (var(--seen, 0) - ${gone}) * 100cqw, 5.5rem)` }}>
                    <ChevronLeft className="size-3.5 shrink-0" />
                    <span className="pr-2">{shortDate(bar.end)}</span>
                </span>
                <Tip title={bar.label} className="mb-0 group-has-[[data-step]:hover]/tip:hidden!" style={{ left: `clamp(8rem, var(--tip, ${left + width / 2}%), calc(100% - 8rem))` }}>
                    <span>
                        {date(bar.start)} – {date(bar.end)}
                    </span>
                    <span>{bar.tip ?? bar.state}</span>
                </Tip>
                <span className="sr-only">
                    {percent && `${bar.progress}% done. `}
                    {bar.state}. {shortDate(bar.start)} sampai {date(bar.end)}
                    {bar.lateSince && `, overdue ${daysBetween(bar.lateSince, today)} hari`}.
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
                <p className="sticky left-0 mb-3 w-fit max-w-[min(36rem,80vw)] rounded-lg border border-accent-border bg-warning-soft px-3 py-2 text-sm text-warning-soft-foreground">
                    <strong className="font-semibold">Blocked:</strong> {bar.alert}
                </p>
            )}
        </li>
    );
}
