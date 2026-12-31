import { usePage } from '@inertiajs/react';
import clsx from 'clsx';
import { Minus, Plus } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type DragEvent, type MouseEvent, type PointerEvent, type ReactNode, type RefObject } from 'react';
import { dayNumber, fromDayNumber, longDate, shortDate } from './format';
import type { SharedProps } from './types';
import { Button, type Tone } from './ui';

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

/** Hari yang terlihat selebar kartu pada awalnya. */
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

/** Skala dan geseran linimasa. Sumbunya mulai hari `from` sepanjang `span` hari dan dibuka dengan hari ini (`today`) di tengah, supaya yang sudah lewat kelihatan. days: yang terlihat pada awalnya. */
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
    /** Tepi kiri yang terlihat, dalam persen sumbu. Batang menempel di sana lewat CSS, tanpa render ulang. */
    const markEdges = () => {
        const [box, axis] = [scroller.current, track.current];
        if (!box || !axis?.offsetWidth) return;
        box.style.setProperty('--seen', String((box.scrollLeft / axis.offsetWidth) * 100));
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
 * Garis latar linimasa: satu garis tiap awal minggu, arsiran tipis akhir pekan dan libur nasional selama masih lega, garis harian saat dekat, dan garis hari ini. from: awal minggu.
 * Satu lapisan untuk seluruh daftar supaya tidak putus antarbaris. Bagian yang sudah terlewat dipotong supaya tidak muncul di kolom nama.
 */
export function GridLines({ from, span, visible, today }: { from: number; span: number; visible: number; today: number }) {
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
        </span>
    );
}

/** Tanggal di atas sumbu. */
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

/** Kontrol skala. children: saringan di depan tombolnya. zoom kosong: tidak ada yang bisa diperbesar. flush: tanpa jarak bawah, untuk di baris judul kartu. */
export function ZoomControls({ zoom, children, flush }: { zoom?: Zoom; children?: ReactNode; flush?: boolean }) {
    const icon = 'fit:size-7';
    return (
        <div className={clsx('flex flex-wrap items-center gap-1.5', !flush && 'pb-3 fit:pb-1')}>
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
