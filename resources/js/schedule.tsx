import { Link, router } from '@inertiajs/react';
import clsx from 'clsx';
import { CalendarRange, Check, ChevronLeft, Diamond, TriangleAlert } from 'lucide-react';
import { Fragment, useEffect, useState, type PointerEvent, type ReactNode } from 'react';
import { date, dayNumber, daysBetween, fromDayNumber } from './format';
import { isLate, phasesOf, taskUrl } from './project-parts';
import { useTaskDrawer } from './task-drawer';
import { AxisDates, barTones, DAYS, GridLines, useAxis, weekOf, ZoomControls } from './timeline';
import type { DatedTask, Delay, Project } from './types';
import { Avatar, Card, Dot, Empty, taskStates } from './ui';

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
 * range: jumlah hari yang terlihat pada skala awal. phases: tugas dikelompokkan per tahap, dipakai halaman satu proyek.
 * compact: kontrolnya di baris judul (menggantikan action), supaya barisnya lebih banyak terlihat.
 */
export function Schedule({ projects, tasks, today, range = DAYS, weekStart = 1, people = [], person = 0, onPerson, title = 'Timeline', action, phases, delays, className, compact }: { projects: Project[]; tasks: DatedTask[]; today: string; range?: number; weekStart?: number; people?: Person[]; person?: number; onPerson?: (id: number) => void; title?: string; action?: ReactNode; phases?: boolean; delays?: Record<number, Delay>; className?: string; compact?: boolean }) {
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
    const thisWeek = weekOf(now, weekStart);
    // Sumbunya mencakup seluruh rentang proyek di Beranda maupun halaman proyek, paling sedikit mundur empat minggu.
    const from = weekOf(Math.min(thisWeek - 28, ...projects.map((p) => dayNumber(p.start))), weekStart);
    const end = Math.max(thisWeek + DAYS, ...projects.map((p) => dayNumber(p.end) + 1), ...tasks.map((t) => dayNumber(t.due) + 1));
    const span = Math.max(1, Math.ceil((end - from) / 7)) * 7;
    const [openTask, drawer, showTask] = useTaskDrawer();
    const at = (n: number) => ((n - from) / span) * 100;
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
            let own = tasks.filter((t) => t.projectId === p.id && (!person || t.assigneeId === person));
            if (phases) own = phasesOf(own).flatMap((name) => own.filter((t) => t.phase === name));
            return { project: p, own: own.map((task) => ({ task, ...place(task) })).filter((b) => inView(b.first, b.last)), count: own.length };
        })
        .filter((r) => !person || r.count > 0);
    const axis = useAxis({ from, span, today: now, days: range, empty: !rows.length });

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

    const hinted = hint && rows.flatMap((r) => r.own).find((b) => b.task.id === hint.id);
    const stateOf = (b: NonNullable<typeof hinted>) =>
        (b.late ? `Overdue ${daysBetween(b.due, today)} hari` : taskStates[b.task.status].label) + (delays?.[b.task.id] ? `, estimasi delay ${delays[b.task.id].days} hari` : '');
    const row = 'grid grid-cols-[var(--label)_minmax(0,1fr)]';
    const label = 'sticky -left-px z-10 flex min-w-0 items-center gap-2 bg-card pr-3';

    const controls = (rows.length > 0 || people.length > 0) && (
        <ZoomControls zoom={rows.length ? axis.zoom : undefined} flush={compact}>
            {people.length > 0 && (
                <select aria-label="Tampilkan task milik" className="control w-full! py-1.5! sm:mr-1.5 sm:w-52!" value={person} onChange={(e) => onPerson!(Number(e.target.value))}>
                    <option value={0}>Semua orang</option>
                    {people.map((p) => (
                        <option key={p.id} value={p.id}>
                            {p.name}
                        </option>
                    ))}
                </select>
            )}
        </ZoomControls>
    );

    return (
        // className: kartunya mengisi sisa tinggi layar (Overview), jadi daftarnya yang digulir, bukan kartunya.
        <Card title={title} action={compact ? controls : action} className={className} fill={!!className} note={<span className={clsx(className && 'fit:hidden')}>{`Drag background untuk melihat waktu lain, klik task untuk detailnya${movable ? '. Drag bar untuk memindahkan, drag ujungnya untuk resize' : ''}`}</span>}>
            {!compact && controls}
            {rows.length ? (
                <div {...axis.area} tabIndex={0} role="region" aria-label={`${title}, bisa di-drag`} className={clsx('max-h-[70dvh] cursor-grab overflow-auto overscroll-x-none select-none active:cursor-grabbing', className && 'fit:max-h-none fit:min-h-0 fit:grow fit:basis-0')}>
                    {/* Di ponsel kolom namanya lebih sempit supaya batangnya kelihatan. Barisnya sedikit: garis latarnya tetap sampai dasar area. */}
                    <div className="flex min-h-full flex-col [--floor:43rem] [--label:8.75rem] md:[--floor:0rem] md:[--label:14.5rem]" style={{ width: axis.width }}>
                        <div className={clsx(row, 'sticky top-0 z-20 border-b bg-card')} aria-hidden>
                            <span className={clsx(label, 'pl-3 text-xs text-caption-foreground md:pl-6')}>Project</span>
                            <div ref={axis.track} className="relative h-12 text-xs text-caption-foreground tabular-nums">
                                <AxisDates from={from} span={span} visible={axis.visible} today={now} />
                            </div>
                        </div>
                        <div className="relative grow">
                            <GridLines from={from} span={span} visible={axis.visible} today={now} />
                            <ul className="relative">
                                {rows.map(({ project: p, own }) => {
                                    const [start, end] = [dayNumber(p.start), dayNumber(p.end) + 1];
                                    const left = Math.max(0, at(start));
                                    const right = Math.min(100, at(end));
                                    return (
                                        <li key={p.id} className="border-b border-border-faint py-3 last:border-b-0">
                                            <div className={row}>
                                                <Link href={`/proyek/${p.id}`} className={clsx(label, 'rounded-md py-1 pl-3 hover:text-primary-text md:pl-6')}>
                                                    <Dot color={p.color} />
                                                    <span className="min-w-0">
                                                        <span className="block truncate text-sm font-semibold">{p.name}</span>
                                                        <span className="block truncate text-xs text-caption-foreground">{p.unit}</span>
                                                    </span>
                                                </Link>
                                                <div className="@container relative flex items-center">
                                                    {inView(start, end) && (
                                                        <span className="sticky left-(--label) flex h-6 shrink-0 items-center overflow-hidden rounded-full bg-secondary px-2.5 text-xs font-medium whitespace-nowrap text-secondary-foreground tabular-nums" style={{ marginLeft: `${left}%`, width: `max(${right}cqw - max(${left}cqw, var(--seen, 0) * 1cqw), clamp(0px, (var(--seen, 0) - ${left}) * 100cqw, 11rem))` }}>
                                                            <span aria-hidden className="flex shrink-0 overflow-hidden" style={{ width: `clamp(0px, (var(--seen, 0) - ${left}) * 100cqw, 1rem)` }}>
                                                                <ChevronLeft className="size-3.5 shrink-0" />
                                                            </span>
                                                            <span className="truncate">
                                                                {p.done}/{p.tasks} done,  {end - start} hari
                                                            </span>
                                                        </span>
                                                    )}
                                                    {inView(end - 1, end) && <Diamond aria-label={`Deadline project ${date(p.end)}`} className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 fill-accent text-accent" style={{ left: `min(${right}%, 100% - 0.5rem)`, opacity: `clamp(0, (${right} - var(--seen, 0)) * 100, 1)` }} />}
                                                </div>
                                            </div>
                                            {own.map((b, i) => {
                                                const t = b.task;
                                                const x = Math.max(0, at(b.first));
                                                const y = Math.min(100, at(b.last));
                                                const solid = Math.min(100, Math.max(0, at(b.solid)));
                                                const grip = 'absolute inset-y-0 w-2 cursor-ew-resize rounded-full bg-foreground/25 opacity-0 group-hover/tip:opacity-100';
                                                // Batang tidak pernah masuk ke bawah kolom nama: yang sudah terlewat menempel utuh di tepi kiri, bertanda panah. Menempelnya lewat sticky
                                                // supaya tidak bergetar saat digulir; `left` di bawah hanya untuk menghitung lebar dan isinya. cqw: persen lebar sumbu.
                                                const seen = 'var(--seen, 0)';
                                                const left = `max(${x}cqw, ${seen} * 1cqw)`;
                                                return (
                                                    <Fragment key={t.id}>
                                                        {phases && t.phase !== own[i - 1]?.task.phase && (
                                                            <div className={row}>
                                                                <h3 className={clsx(label, 'pt-3 pb-1 pl-3 text-xs font-semibold md:pl-6 text-caption-foreground')}>{t.phase}</h3>
                                                            </div>
                                                        )}
                                                        <div className={row}>
                                                            <Link href={taskUrl(t)} tabIndex={-1} draggable={false} onClick={(e) => openTask(e, taskUrl(t))} className={clsx(label, 'py-1 pl-7.5 text-xs md:pl-10.5 text-secondary-foreground hover:text-primary-text')}>
                                                                <span className="truncate">{t.title}</span>
                                                            </Link>
                                                            {/* isolate: batang yang disorot atau digeser tetap lewat di bawah kolom nama dan baris tanggal. */}
                                                            <div data-track className="@container relative isolate h-11">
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
                                                                    className={clsx('group/tip sticky left-(--label) mt-2 flex h-7 reveal-x items-center rounded-full border text-xs', barTones[b.late ? 'danger' : taskStates[t.status].tone], t.canSchedule && 'cursor-grab select-none active:cursor-grabbing', drag?.id === t.id && 'shadow-card')}
                                                                    style={{ marginLeft: `${x}%`, width: `max(${y}cqw - ${left}, clamp(1.75rem, (${seen} - ${x}) * 100cqw, 4.5rem))` }}
                                                                >
                                                                    {b.late && y > solid && <span aria-hidden className="late-hatch absolute inset-y-0 right-0 rounded-r-full" style={{ width: `max(0px, ${y}cqw - max(${solid}cqw, ${seen} * 1cqw))` }} />}
                                                                    <span aria-hidden className="relative flex shrink-0 justify-center overflow-hidden" style={{ width: `clamp(0px, (${seen} - ${x}) * 100cqw, 1rem)` }}>
                                                                        <ChevronLeft className="size-3.5 shrink-0" />
                                                                    </span>
                                                                    <span className="@container relative flex h-full min-w-0 flex-1 items-center gap-1.5 overflow-hidden rounded-full pr-2.5 pl-0.5 *:shrink-0">
                                                                        <span aria-hidden className="rounded-full bg-card *:size-5.5! *:text-xs!">
                                                                            <Avatar name={t.assignee} />
                                                                        </span>
                                                                        {t.status === 'selesai' && <Check aria-hidden className="size-3.5 text-primary-icon" />}
                                                                        {t.status === 'terhambat' && <TriangleAlert aria-hidden className={clsx('size-3.5 text-accent-text', b.late && 'box-content rounded-sm bg-card p-0.5')} />}
                                                                        {/* Batang pendek hanya berisi inisial dan tanda status; judulnya ada di kolom nama. */}
                                                                        <span className={clsx('shrink! truncate rounded-sm font-medium text-foreground @max-[6rem]:sr-only', b.late && 'bg-card px-1')}>{t.title}</span>
                                                                    </span>
                                                                    <span className="sr-only">
                                                                        , {t.assignee}, {stateOf(b)}, {date(b.start)} sampai {date(b.due)}
                                                                    </span>
                                                                    {t.canSchedule && (
                                                                        <>
                                                                            {at(b.first) >= 0 && <span aria-hidden className={clsx(grip, 'left-0')} style={{ width: `clamp(0px, (${x} - ${seen}) * 100cqw + 0.5rem, 0.5rem)` }} onPointerDown={(e) => begin(e, t, 'start')} />}
                                                                            {at(b.solid) > 0 && at(b.solid) <= 100 && <span aria-hidden className={grip} style={{ left: `calc(${solid}cqw - ${left} - 0.5rem)`, width: `clamp(0px, (${solid} - ${seen}) * 100cqw, 0.5rem)` }} onPointerDown={(e) => begin(e, t, 'end')} />}
                                                                        </>
                                                                    )}
                                                                </Link>
                                                            </div>
                                                        </div>
                                                    </Fragment>
                                                );
                                            })}
                                        </li>
                                    );
                                })}
                            </ul>
                        </div>
                    </div>
                </div>
            ) : (
                <div className="my-auto">
                    <Empty icon={CalendarRange} title="Belum ada task untuk ditampilkan">
                        Task dari project yang in progress akan muncul di timeline ini.
                    </Empty>
                </div>
            )}
            {hint && hinted && (
                <div
                    aria-hidden
                    className="pointer-events-none fixed z-50 flex w-max max-w-64 -translate-x-1/2 fade-in flex-col rounded-md bg-inverse px-3 py-2 text-left text-xs text-inverse-muted shadow-card"
                    // Di atas batang; bila batangnya dekat tepi atas layar, di bawahnya.
                    style={{ left: `clamp(8.5rem, ${hint.x}px, calc(100vw - 8.5rem))`, ...(hint.top > 190 ? { bottom: window.innerHeight - hint.top + 8 } : { top: hint.bottom + 8 }) }}
                >
                    <span className="font-semibold text-inverse-foreground">{hinted.task.title}</span>
                    <span>{hinted.task.assignee}</span>
                    <span className="tabular-nums">
                        {date(hinted.start)} – {date(hinted.due)}
                    </span>
                    <span>
                        {stateOf(hinted)}
                        {hinted.task.hours ? `, ${hinted.task.hours} jam` : ', belum ada estimasi jam'}
                    </span>
                    {hinted.task.reason && <span>Blocked: {hinted.task.reason}</span>}
                    {hinted.task.status !== 'selesai' && hinted.task.waitingFor.length > 0 && <span>Menunggu {hinted.task.waitingFor.join(', ')}</span>}
                </div>
            )}
            {drawer}
        </Card>
    );
}
