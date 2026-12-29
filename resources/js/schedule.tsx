import { Link, router } from '@inertiajs/react';
import clsx from 'clsx';
import { CalendarRange, Check, Diamond, TriangleAlert } from 'lucide-react';
import { useState, type PointerEvent } from 'react';
import { date, dayNumber, daysBetween, fromDayNumber, shortDate } from './format';
import { isLate, taskUrl } from './project-parts';
import { barTones } from './timeline';
import type { DatedTask, Project } from './types';
import { Avatar, Card, Dot, Empty, Pill, taskStates, Tip } from './ui';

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

/** Linimasa per proyek: satu baris proyek, lalu satu baris per tugas. Batang tugas digeser untuk memindahkan jadwal, ujungnya ditarik untuk mengubah lama. */
export function Schedule({ projects, tasks, today, weeks: asked, weekStart = 1, people = [], person = 0, onPerson, title = 'Linimasa' }: { projects: Project[]; tasks: DatedTask[]; today: string; weeks: number; weekStart?: number; people?: Person[]; person?: number; onPerson?: (id: number) => void; title?: string }) {
    const [drag, setDrag] = useState<Drag | null>(null);
    const now = dayNumber(today);
    // Hari pertama minggu ini. Nomor hari 0 jatuh di hari Kamis.
    // weeks 0: seluruh rentang proyeknya.
    const origin = asked ? now : Math.min(...projects.map((p) => dayNumber(p.start)));
    const from = origin - ((origin + 4 - weekStart) % 7);
    const weeks = asked || Math.max(1, Math.ceil((Math.max(...projects.map((p) => dayNumber(p.end))) + 1 - from) / 7));
    const span = weeks * 7;
    // Label minggu yang terlalu rapat diloncati.
    const every = Math.ceil(weeks / 10);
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
            if (ev.buttons) setDrag({ id: t.id, grip, days: daysTo(ev) });
        };
        const stop = () => {
            window.removeEventListener('pointermove', move);
            window.removeEventListener('pointerup', up);
            window.removeEventListener('keydown', cancel);
        };
        const up = (ev: globalThis.PointerEvent) => {
            stop();
            // Tidak berpindah: dianggap klik.
            if (Math.abs(ev.clientX - x) < 4) {
                setDrag(null);
                return router.visit(taskUrl(t));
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

    const grid = (
        <span aria-hidden>
            {days.map((n) => (
                <span key={n} className={clsx('absolute inset-y-0', (n + 3) % 7 > 4 && 'bg-border-faint')} style={{ left: `${at(n)}%`, width: `${100 / span}%` }} />
            ))}
            <span className="absolute inset-y-0 w-px bg-accent" style={{ left: `${at(now) + 50 / span}%` }} />
        </span>
    );
    const row = 'grid grid-cols-[13rem_minmax(0,1fr)]';
    const label = 'sticky left-0 z-10 flex min-w-0 items-center gap-2 bg-card pr-3';

    return (
        <Card title={title} note={`${shortDate(fromDayNumber(from))} – ${shortDate(fromDayNumber(from + span - 1))}, ${weeks} minggu${movable ? '. Geser batang untuk memindahkan, tarik ujungnya untuk mengubah lama' : ''}`}>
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
            {rows.length ? (
                <div className="max-h-[70dvh] overflow-auto">
                    <div className="min-w-[56rem]">
                        <div className={clsx(row, 'sticky top-0 z-20 border-b bg-card')} aria-hidden>
                            <span className={clsx(label, 'text-xs text-caption-foreground')}>Proyek</span>
                            <div className="relative h-12 text-xs text-caption-foreground tabular-nums">
                                {days.map((n) => {
                                    const first = (n + 4 - weekStart) % 7 === 0;
                                    const wide = weeks <= 2;
                                    if (!wide && !(first && ((n - from) / 7) % every === 0)) return null;
                                    return (
                                        <span key={n} className={clsx('absolute whitespace-nowrap', wide ? 'bottom-1 text-center' : 'top-1 pl-0.5')} style={{ left: `${at(n)}%`, width: wide ? `${100 / span}%` : undefined }}>
                                            {wide ? Number(fromDayNumber(n).slice(8)) : shortDate(fromDayNumber(n))}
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
                                                        <span className="truncate">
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
                                            const state = b.late ? `Lewat ${daysBetween(b.due, today)} hari` : taskStates[t.status].label;
                                            const grip = 'absolute inset-y-0 w-2 cursor-ew-resize rounded-full bg-foreground/25 opacity-0 group-hover/tip:opacity-100';
                                            return (
                                                <div key={t.id} className={row}>
                                                    <span className={clsx(label, 'py-1 pl-4.5 text-xs text-secondary-foreground')}>
                                                        <span className="truncate">{t.title}</span>
                                                    </span>
                                                    <div data-track className="relative h-8">
                                                        {grid}
                                                        <Link
                                                            href={taskUrl(t)}
                                                            draggable={false}
                                                            onPointerDown={(e) => begin(e, t, 'move')}
                                                            // Klik dari mouse sudah ditangani saat tombolnya dilepas. Sentuhan dan keyboard tetap lewat tautan.
                                                            onClickCapture={(e) => t.canSchedule && e.detail > 0 && !e.ctrlKey && !e.metaKey && (e.nativeEvent as globalThis.PointerEvent).pointerType !== 'touch' && (e.preventDefault(), e.stopPropagation())}
                                                            className={clsx('group/tip absolute top-0.5 h-7 reveal-x rounded-full border text-xs hover:z-10', barTones[b.late ? 'danger' : taskStates[t.status].tone], t.canSchedule && 'cursor-grab select-none active:cursor-grabbing', drag?.id === t.id && 'z-10 shadow-card')}
                                                            style={{ left: `${x}%`, width: `${y - x}%` }}
                                                        >
                                                            {b.late && y > solid && <span aria-hidden className="late-hatch absolute inset-y-0 right-0 rounded-r-full" style={{ width: `${((y - solid) / (y - x)) * 100}%` }} />}
                                                            <span className="relative flex h-full items-center gap-1.5 overflow-hidden rounded-full pr-2.5 pl-0.5 *:shrink-0">
                                                                <span aria-hidden className="*:size-5.5! *:text-xs!">
                                                                    <Avatar name={t.assignee} />
                                                                </span>
                                                                {t.status === 'selesai' && <Check aria-hidden className="size-3.5 text-primary-icon" />}
                                                                {t.status === 'terhambat' && <TriangleAlert aria-hidden className="size-3.5 text-accent-text" />}
                                                                <span className={clsx('shrink! truncate rounded-sm font-medium text-foreground', b.late && 'bg-card px-1')}>{t.title}</span>
                                                            </span>
                                                            <span className="sr-only">
                                                                , {t.assignee}, {state}, {date(b.start)} sampai {date(b.due)}
                                                            </span>
                                                            {t.canSchedule && (
                                                                <>
                                                                    {at(b.first) >= 0 && <span aria-hidden className={clsx(grip, 'left-0')} onPointerDown={(e) => begin(e, t, 'start')} />}
                                                                    {at(b.solid) > 0 && at(b.solid) <= 100 && <span aria-hidden className={grip} style={{ left: `calc(${((solid - x) / (y - x)) * 100}% - 0.5rem)` }} onPointerDown={(e) => begin(e, t, 'end')} />}
                                                                </>
                                                            )}
                                                            <Tip title={t.title} className="left-1/2">
                                                                <span>{t.assignee}</span>
                                                                <span className="tabular-nums">
                                                                    {date(b.start)} – {date(b.due)}
                                                                </span>
                                                                <span>
                                                                    {state}
                                                                    {t.hours ? `, ${t.hours} jam` : ', belum ada perkiraan jam'}
                                                                </span>
                                                            </Tip>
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
        </Card>
    );
}
