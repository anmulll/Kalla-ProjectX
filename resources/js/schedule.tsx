import { Link, router } from '@inertiajs/react';
import clsx from 'clsx';
import { CalendarRange, Check, Diamond, Minus, Plus, TriangleAlert } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { date, dayNumber, daysBetween, fromDayNumber, shortDate } from './format';
import { isLate, taskUrl } from './project-parts';
import { useTaskDrawer } from './task-drawer';
import { barTones, stripes, usePan } from './timeline';
import type { DatedTask, Project } from './types';
import { Avatar, Button, Card, Dot, Empty, Pill, taskStates } from './ui';

type Grip = 'move' | 'start' | 'end';
type Drag = { id: number; grip: Grip; days: number };
type Person = { id: number; name: string };

/** Tanggal tugas setelah digeser sekian hari, tidak keluar dari proyeknya dan tidak terbalik. */
export function shifted(t: Pick<DatedTask, 'start' | 'due' | 'from' | 'to'>, grip: Grip, days: number): { start: string; due: string } {
    const [start, due, from, to] = [t.start, t.due, t.from, t.to].map(dayNumber);
    const clamp = (n: number, min: number, max: number) => Math.max(Math.min(min, 0), Math.min(n, Math.max(max, 0)));
    if (grip === 'move') days = clamp(days, from - start, to - due);
    if (grip === 'start') days = clamp(days, from - start, due - start);
    if (grip === 'end') days = clamp(days, start - due, to - due);
    return { start: fromDayNumber(grip === 'end' ? start : start + days), due: fromDayNumber(grip === 'start' ? due : due + days) };
}

/**
 * Linimasa per proyek: satu baris proyek, lalu satu baris per tugas. Batang tugas digeser untuk memindahkan jadwal, ujungnya ditarik untuk mengubah lama.
 * Latarnya digeser untuk melihat waktu lain, diperbesar dengan tombol atau Ctrl + gulir, dan tugas yang diklik terbuka di panel samping.
 * weeks: lebar yang terlihat pada skala awal. 0: seluruh rentang proyeknya.
 */
export function Schedule({ projects, tasks, today, weeks: asked, weekStart = 1, people = [], person = 0, onPerson, title = 'Linimasa' }: { projects: Project[]; tasks: DatedTask[]; today: string; weeks: number; weekStart?: number; people?: Person[]; person?: number; onPerson?: (id: number) => void; title?: string }) {
    const [drag, setDrag] = useState<Drag | null>(null);
    /** Kotak keterangan batang yang disorot. Letaknya di layar, di luar area gulir, supaya tidak terpotong atau tertutup. */
    const [hint, setHint] = useState<{ id: number; x: number; top: number; bottom: number } | null>(null);
    const point = (bar: Element, id: number, x?: number) => {
        const r = bar.getBoundingClientRect();
        setHint({ id, x: x ?? r.x + r.width / 2, top: r.top, bottom: r.bottom });
    };
    // Kotaknya diam di layar, jadi ditutup begitu halaman atau linimasa digulir. Lewat keyboard, ia mengikuti batang yang difokus.
    useEffect(() => {
        if (!hint) return;
        const follow = () => {
            const bar = document.activeElement;
            if (bar?.matches('[data-track] > a:focus-visible')) point(bar, hint.id);
            else setHint(null);
        };
        window.addEventListener('scroll', follow, true);
        return () => window.removeEventListener('scroll', follow, true);
    }, [hint?.id]);
    const now = dayNumber(today);
    // Hari pertama minggu itu. Nomor hari 0 jatuh di hari Kamis.
    const monday = (n: number) => n - ((n + 4 - weekStart) % 7);
    const thisWeek = monday(now);
    // Bila jendelanya beberapa minggu, sumbunya dimulai empat minggu ke belakang supaya bisa digeser mundur.
    const from = asked ? thisWeek - 28 : monday(Math.min(...projects.map((p) => dayNumber(p.start))));
    const end = Math.max(thisWeek + asked * 7, ...projects.map((p) => dayNumber(p.end) + 1), ...tasks.map((t) => dayNumber(t.due) + 1));
    const span = Math.max(1, Math.ceil((end - from) / 7)) * 7;
    const base = asked ? asked * 7 : span;
    const [factor, setFactor] = useState(1);
    /** Jumlah hari yang terlihat selebar kartu. */
    const visible = Math.min(span, Math.max(7, base / factor));

    const scroller = useRef<HTMLDivElement>(null);
    const track = useRef<HTMLDivElement>(null);
    /** Hari yang harus jatuh di posisi x layar itu setelah skalanya berubah. x null: di tepi kiri sumbu. */
    const anchor = useRef<{ day: number; x: number | null } | null>(asked ? { day: thisWeek, x: null } : null);
    const [seen, setSeen] = useState(asked);
    if (seen !== asked) {
        setSeen(asked);
        setFactor(1);
        anchor.current = { day: thisWeek, x: null };
    }
    /** Tepi kiri sumbu yang terlihat, yaitu di kanan kolom nama. */
    const edge = () => scroller.current!.getBoundingClientRect().left + track.current!.offsetLeft;
    const scrollTo = (day: number, x: number, behavior: ScrollBehavior = 'instant') => {
        const r = track.current!.getBoundingClientRect();
        scroller.current!.scrollBy({ left: r.left + ((day - from) / span) * r.width - x, behavior });
    };
    useLayoutEffect(() => {
        const a = anchor.current;
        if (!a || !track.current) return;
        scrollTo(a.day, a.x ?? edge());
        anchor.current = null;
    }, [visible, asked]);
    /** Bagian sumbu yang sudah terlewat di kiri, dalam persen. Dipakai judul batang supaya mulai dari tepi yang terlihat, tanpa render ulang. */
    const markLeft = () => {
        const [box, axis] = [scroller.current, track.current];
        if (box && axis?.offsetWidth) box.style.setProperty('--seen', String((box.scrollLeft / axis.offsetWidth) * 100));
    };
    // Lebar sumbu juga berubah saat diperbesar atau jendelanya diubah, tanpa ada yang digulir.
    useLayoutEffect(() => {
        if (!track.current) return;
        const watcher = new ResizeObserver(markLeft);
        watcher.observe(track.current);
        return () => watcher.disconnect();
    });
    const zoom = (direction: 1 | -1, x?: number) => {
        const next = Math.min(span, Math.max(7, visible * (direction > 0 ? 1 / 1.5 : 1.5)));
        if (next === visible) return;
        const point = x ?? (edge() + scroller.current!.getBoundingClientRect().right) / 2;
        const r = track.current!.getBoundingClientRect();
        anchor.current = { day: from + ((point - r.left) / r.width) * span, x: point };
        setFactor(base / next);
    };
    const pan = usePan(scroller, true, zoom);
    const [openTask, drawer, showTask] = useTaskDrawer();
    // Label minggu yang terlalu rapat diloncati. Sampai tiga minggu, setiap hari diberi angka.
    const daily = visible <= 21;
    const every = Math.ceil(visible / 70);
    const at = (n: number) => ((n - from) / span) * 100;
    const days = Array.from({ length: span }, (_, i) => from + i);
    const movable = tasks.some((t) => t.canSchedule);

    /** Letak batang. Tugas lewat tenggat dipanjangkan sampai hari ini. */
    const place = (t: DatedTask) => {
        const moved = drag?.id === t.id ? shifted(t, drag.grip, drag.days) : { start: t.start, due: t.due };
        const late = isLate({ ...t, ...moved }, today);
        const [first, solid] = [dayNumber(moved.start), dayNumber(moved.due) + 1];
        return { ...moved, late, first, solid, last: late ? Math.max(solid, now + 1) : solid };
    };
    const inView = (first: number, last: number) => last > from && first < from + span;
    const rows = projects
        .map((p) => {
            const own = tasks.filter((t) => t.projectId === p.id && (!person || t.assigneeId === person));
            return { project: p, own: own.map((task) => ({ task, ...place(task) })).filter((b) => inView(b.first, b.last)), count: own.length };
        })
        .filter((r) => !person || r.count > 0);

    const begin = (e: PointerEvent, t: DatedTask, grip: Grip) => {
        // Ctrl+klik tetap membuka tab baru.
        if (!t.canSchedule || e.button !== 0 || e.pointerType === 'touch' || e.ctrlKey || e.metaKey) return;
        e.preventDefault();
        e.stopPropagation();
        const width = e.currentTarget.closest('[data-track]')!.getBoundingClientRect().width / span;
        const x = e.clientX;
        const daysTo = (ev: globalThis.PointerEvent) => Math.round((ev.clientX - x) / width);
        const move = (ev: globalThis.PointerEvent) => {
            // Tanpa tombol: bukan bagian dari geseran ini.
            if (!ev.buttons) return;
            setDrag({ id: t.id, grip, days: daysTo(ev) });
            setHint((h) => h && { ...h, x: ev.clientX });
        };
        const stop = () => {
            window.removeEventListener('pointermove', move);
            window.removeEventListener('pointerup', up);
            window.removeEventListener('keydown', cancel);
            setHint(null);
        };
        const up = (ev: globalThis.PointerEvent) => {
            stop();
            // Tidak berpindah: dianggap klik.
            if (Math.abs(ev.clientX - x) < 4) {
                setDrag(null);
                return showTask(taskUrl(t));
            }
            const { start, due } = shifted(t, grip, daysTo(ev));
            if (start === t.start && due === t.due) return setDrag(null);
            router.patch(`${taskUrl(t)}/jadwal`, { start_date: start, due_date: due }, { preserveScroll: true, preserveState: true, onFinish: () => setDrag(null) });
        };
        const cancel = (ev: KeyboardEvent) => {
            if (ev.key !== 'Escape') return;
            stop();
            setDrag(null);
        };
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', up);
        window.addEventListener('keydown', cancel);
    };

    // Sabtu pertama, dihitung dari seminggu sebelumnya supaya hari Minggu di awal sumbu ikut terarsir.
    const saturday = from + ((5 - ((from + 3) % 7) + 7) % 7) - 7;
    const grid = (
        <span aria-hidden>
            {stripes(from, span, saturday, 7, 2, 'var(--color-border-faint)')}
            {daily && stripes(from, span, from, 1, 0, 'var(--color-border-faint)')}
            <span className="absolute inset-y-0 w-px bg-accent" style={{ left: `${at(now) + 50 / span}%` }} />
        </span>
    );
    const hinted = hint && rows.flatMap((r) => r.own).find((b) => b.task.id === hint.id);
    const stateOf = (b: NonNullable<typeof hinted>) => (b.late ? `Lewat ${daysBetween(b.due, today)} hari` : taskStates[b.task.status].label);
    const row = 'grid grid-cols-[var(--label)_minmax(0,1fr)]';
    const label = 'sticky -left-px z-10 flex min-w-0 items-center gap-2 bg-card pr-3';

    return (
        <Card title={title} note={`Geser latar untuk melihat waktu lain, klik tugas untuk rinciannya${movable ? '. Geser batang untuk memindahkan, tarik ujungnya untuk mengubah lama' : ''}`}>
            {people.length > 0 && (
                <div role="group" aria-label="Tampilkan tugas milik" className="flex flex-wrap gap-2 pb-4">
                    <Pill on={!person} onClick={() => onPerson!(0)}>
                        Semua
                    </Pill>
                    {people.map((p) => (
                        <Pill key={p.id} on={person === p.id} onClick={() => onPerson!(person === p.id ? 0 : p.id)}>
                            <span aria-hidden className="-ml-1.5 *:size-6! *:text-xs!">
                                <Avatar name={p.name} />
                            </span>
                            {p.name.split(' ')[0]}
                        </Pill>
                    ))}
                </div>
            )}
            {rows.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pb-3">
                    <Button icon onClick={() => zoom(-1)} disabled={visible >= span} aria-label="Perkecil linimasa">
                        <Minus />
                    </Button>
                    <Button icon onClick={() => zoom(1)} disabled={visible <= 7} aria-label="Perbesar linimasa">
                        <Plus />
                    </Button>
                    <Button variant="ghost" onClick={() => scrollTo(thisWeek, edge(), 'smooth')}>
                        Ke hari ini
                    </Button>
                    <span className="ml-auto text-xs text-caption-foreground tabular-nums max-md:hidden">{Math.round(visible)} hari terlihat</span>
                </div>
            )}
            {rows.length ? (
                <div ref={scroller} {...pan} onScroll={markLeft} tabIndex={0} role="region" aria-label={`${title}, bisa digeser`} className="@container max-h-[70dvh] cursor-grab overflow-auto overscroll-x-contain select-none active:cursor-grabbing">
                    {/* Di ponsel kolom namanya lebih sempit supaya batangnya kelihatan. */}
                    <div className="[--label:8rem] md:[--label:13rem]" style={{ width: `calc(var(--label) + max(100cqw - var(--label), 43rem) * ${span / visible})` }}>
                        <div className={clsx(row, 'sticky top-0 z-20 border-b bg-card')} aria-hidden>
                            <span className={clsx(label, 'text-xs text-caption-foreground')}>Proyek</span>
                            <div ref={track} className="relative h-12 text-xs text-caption-foreground tabular-nums">
                                {days.map((n) => {
                                    const first = monday(n) === n;
                                    if (!daily && !(first && ((n - from) / 7) % every === 0)) return null;
                                    const day = fromDayNumber(n);
                                    return (
                                        <span key={n} className={clsx('absolute whitespace-nowrap', daily ? 'bottom-1 text-center' : 'top-1 pl-0.5')} style={{ left: `${at(n)}%`, width: daily ? `${100 / span}%` : undefined }}>
                                            {daily && !day.endsWith('-01') && !first ? Number(day.slice(8)) : shortDate(day)}
                                        </span>
                                    );
                                })}
                                {inView(now, now + 1) && (
                                    <span className="absolute bottom-0.5 -translate-x-1/2 rounded-full bg-accent px-1.5 font-semibold text-accent-foreground" style={{ left: `${at(now) + 50 / span}%` }}>
                                        {Number(today.slice(8))}
                                    </span>
                                )}
                            </div>
                        </div>
                        <ul>
                            {rows.map(({ project: p, own }) => {
                                const [start, end] = [dayNumber(p.start), dayNumber(p.end) + 1];
                                const left = Math.max(0, at(start));
                                const right = Math.min(100, at(end));
                                return (
                                    <li key={p.id} className="border-b border-border-faint py-1.5 last:border-b-0">
                                        <div className={row}>
                                            <Link href={`/proyek/${p.id}`} className={clsx(label, 'rounded-md py-1 hover:text-primary-text')}>
                                                <Dot color={p.color} />
                                                <span className="min-w-0">
                                                    <span className="block truncate text-sm font-semibold">{p.name}</span>
                                                    <span className="block truncate text-xs text-caption-foreground">{p.unit}</span>
                                                </span>
                                            </Link>
                                            <div className="relative">
                                                {grid}
                                                {inView(start, end) && (
                                                    <span className="absolute top-1/2 flex h-6 -translate-y-1/2 items-center rounded-full bg-secondary px-2.5 text-xs font-medium whitespace-nowrap text-secondary-foreground tabular-nums" style={{ left: `${left}%`, width: `${right - left}%` }}>
                                                        <span className="sticky left-[calc(var(--label)+0.5rem)] truncate">
                                                            {p.done}/{p.tasks} selesai, {end - start} hari
                                                        </span>
                                                    </span>
                                                )}
                                                {inView(end - 1, end) && <Diamond aria-label={`Tenggat proyek ${date(p.end)}`} className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 fill-accent text-accent" style={{ left: `${right}%` }} />}
                                            </div>
                                        </div>
                                        {own.map((b) => {
                                            const t = b.task;
                                            const x = Math.max(0, at(b.first));
                                            const y = Math.min(100, at(b.last));
                                            const solid = Math.min(100, Math.max(0, at(b.solid)));
                                            const grip = 'absolute inset-y-0 w-2 cursor-ew-resize rounded-full bg-foreground/25 opacity-0 group-hover/tip:opacity-100';
                                            return (
                                                <div key={t.id} className={row}>
                                                    <Link href={taskUrl(t)} tabIndex={-1} draggable={false} onClick={(e) => openTask(e, taskUrl(t))} className={clsx(label, 'py-1 pl-4.5 text-xs text-secondary-foreground hover:text-primary-text')}>
                                                        <span className="truncate">{t.title}</span>
                                                    </Link>
                                                    {/* isolate: batang yang disorot atau digeser tetap lewat di bawah kolom nama dan baris tanggal. */}
                                                    <div data-track className="relative isolate h-8">
                                                        {grid}
                                                        <Link
                                                            href={taskUrl(t)}
                                                            draggable={false}
                                                            onPointerDown={(e) => begin(e, t, 'move')}
                                                            onClick={(e) => openTask(e, taskUrl(t))}
                                                            onPointerEnter={(e) => e.pointerType === 'mouse' && point(e.currentTarget, t.id, e.clientX)}
                                                            onPointerLeave={() => !drag && setHint(null)}
                                                            onFocus={(e) => e.currentTarget.matches(':focus-visible') && point(e.currentTarget, t.id)}
                                                            onBlur={() => setHint(null)}
                                                            // Klik dari mouse sudah ditangani saat tombolnya dilepas. Sentuhan dan keyboard tetap lewat tautan.
                                                            onClickCapture={(e) => t.canSchedule && e.detail > 0 && !e.ctrlKey && !e.metaKey && (e.nativeEvent as globalThis.PointerEvent).pointerType !== 'touch' && (e.preventDefault(), e.stopPropagation())}
                                                            className={clsx('group/tip absolute top-0.5 h-7 reveal-x rounded-full border text-xs', barTones[b.late ? 'danger' : taskStates[t.status].tone], t.canSchedule && 'cursor-grab select-none active:cursor-grabbing', drag?.id === t.id && 'shadow-card')}
                                                            style={{ left: `${x}%`, width: `${y - x}%` }}
                                                        >
                                                            {b.late && y > solid && <span aria-hidden className="late-hatch absolute inset-y-0 right-0 rounded-r-full" style={{ width: `${((y - solid) / (y - x)) * 100}%` }} />}
                                                            <span className="absolute inset-y-0 right-0 flex items-center gap-1.5 overflow-hidden rounded-full pr-2.5 pl-0.5 *:shrink-0" style={{ left: `max(0%, calc((var(--seen, 0) - ${x}) * ${100 / (y - x)}%))` }}>
                                                                <span aria-hidden className="*:size-5.5! *:text-xs!">
                                                                    <Avatar name={t.assignee} />
                                                                </span>
                                                                {t.status === 'selesai' && <Check aria-hidden className="size-3.5 text-primary-icon" />}
                                                                {t.status === 'terhambat' && <TriangleAlert aria-hidden className="size-3.5 text-accent-text" />}
                                                                <span className={clsx('shrink! truncate rounded-sm font-medium text-foreground', b.late && 'bg-card px-1')}>{t.title}</span>
                                                            </span>
                                                            <span className="sr-only">
                                                                , {t.assignee}, {stateOf(b)}, {date(b.start)} sampai {date(b.due)}
                                                            </span>
                                                            {t.canSchedule && (
                                                                <>
                                                                    {at(b.first) >= 0 && <span aria-hidden className={clsx(grip, 'left-0')} onPointerDown={(e) => begin(e, t, 'start')} />}
                                                                    {at(b.solid) > 0 && at(b.solid) <= 100 && <span aria-hidden className={grip} style={{ left: `calc(${((solid - x) / (y - x)) * 100}% - 0.5rem)` }} onPointerDown={(e) => begin(e, t, 'end')} />}
                                                                </>
                                                            )}
                                                        </Link>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </li>
                                );
                            })}
                        </ul>
                    </div>
                </div>
            ) : (
                <Empty icon={CalendarRange} title="Belum ada tugas untuk ditampilkan">
                    Tugas dari proyek yang sedang berjalan akan muncul di linimasa ini.
                </Empty>
            )}
            {hint && hinted && (
                <div
                    aria-hidden
                    className="pointer-events-none fixed z-50 flex w-max max-w-64 -translate-x-1/2 fade-in flex-col rounded-md bg-inverse px-3 py-2 text-left text-xs text-inverse-muted shadow-card"
                    // Di atas batang; bila batangnya dekat tepi atas layar, di bawahnya.
                    style={{ left: `clamp(8.5rem, ${hint.x}px, calc(100vw - 8.5rem))`, ...(hint.top > 130 ? { bottom: window.innerHeight - hint.top + 8 } : { top: hint.bottom + 8 }) }}
                >
                    <span className="font-semibold text-inverse-foreground">{hinted.task.title}</span>
                    <span>{hinted.task.assignee}</span>
                    <span className="tabular-nums">
                        {date(hinted.start)} – {date(hinted.due)}
                    </span>
                    <span>
                        {stateOf(hinted)}
                        {hinted.task.hours ? `, ${hinted.task.hours} jam` : ', belum ada perkiraan jam'}
                    </span>
                </div>
            )}
            {drawer}
        </Card>
    );
}
