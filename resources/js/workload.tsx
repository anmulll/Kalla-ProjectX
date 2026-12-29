import { Link } from '@inertiajs/react';
import clsx from 'clsx';
import { useState } from 'react';
import { date, dayNumber, longDate, shortDate } from './format';
import { TaskLink } from './project-parts';
import type { Load, LoadTask } from './types';
import { Avatar, Card, CountUp, Tip } from './ui';

const number = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 });
export const hours = (n: number) => `${number.format(n)} jam`;
const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
/** Jam kerja satu hari. */
export const daily = (p: Load) => p.weekly / 5;
/** Jam terpakai dan tersedia dalam lima hari kerja ke depan. */
export const week = (people: Pick<Load, 'booked' | 'weekly'>[]) => ({ booked: sum(people.flatMap((p) => p.booked.slice(0, 5))), capacity: sum(people.map((p) => p.weekly)) });

const weekdayName = new Intl.DateTimeFormat('id-ID', { timeZone: 'UTC', weekday: 'short' });
export const dayName = (day: string) => weekdayName.format(dayNumber(day) * 86_400_000);

/** Lima hari kerja ke depan: satu batang per hari, dengan garis batas jam kerja. */
export function WeekCard({ people, days, title = 'Lima hari kerja ke depan', className }: { people: Omit<Load, 'tasks'>[]; days: string[]; title?: string; className?: string }) {
    const { booked, capacity } = week(people);
    const limit = capacity / 5;
    const shown = days.slice(0, 5).map((day, i) => ({ day, value: sum(people.map((p) => p.booked[i])) }));
    const max = Math.max(limit, ...shown.map((d) => d.value)) * 1.1 || 1;
    const over = people.filter((p) => week([p]).booked > p.weekly);
    const unestimated = sum(people.map((p) => p.unestimated));
    return (
        <section aria-label={title} className={clsx('flex flex-col rounded-xl border bg-card p-4 sm:p-5', className)}>
            <h2 className="text-sm font-medium text-caption-foreground">{title}</h2>
            <p className="mt-1 text-metric font-bold tracking-tight tabular-nums">
                <CountUp value={number.format(booked)} />
                <span className="text-base font-medium text-caption-foreground"> dari {hours(capacity)}</span>
            </p>
            <div className="relative mt-4 h-28 min-h-28 grow border-b border-border-strong">
                <ul className="flex h-full items-end">
                    {shown.map(({ day, value }, i) => (
                        <li key={day} className="group/tip relative flex h-full flex-1 items-end justify-center">
                            <span aria-hidden className={clsx('block w-full max-w-[34px] rise-in rounded-t-lg', value ? ['border border-b-0', value > limit ? 'bar-danger' : i === 0 ? 'bar-active' : 'bar-idle group-hover/tip:bar-active'] : 'bg-track')} style={{ height: value ? `${Math.max(4, (value / max) * 100)}%` : '3px' }} />
                            <Tip title={longDate(day)} className="left-1/2">
                                <span>
                                    {hours(value)} dari {hours(limit)}
                                    {value > limit && `, lebih ${hours(value - limit)}`}
                                </span>
                            </Tip>
                            <span className="sr-only">
                                {longDate(day)}: {hours(value)} dari {hours(limit)}
                            </span>
                        </li>
                    ))}
                </ul>
                <span aria-hidden className="pointer-events-none absolute inset-x-0 border-t border-dashed border-foreground/50" style={{ bottom: `${(limit / max) * 100}%` }} />
            </div>
            <ul aria-hidden className="mt-2 flex text-center text-xs tabular-nums">
                {shown.map(({ day, value }) => (
                    <li key={day} className="flex-1">
                        <span className={clsx('block font-semibold', value > limit && 'text-destructive-text')}>{number.format(value)}</span>
                        <span className="block text-caption-foreground">{dayName(day)}</span>
                    </li>
                ))}
            </ul>
            {/* Jumlah tim bisa terlihat longgar padahal satu orang penuh. */}
            {people.length > 1 && over.length > 0 && (
                <Link href="/tim" className="mt-3 w-fit text-xs font-semibold text-destructive-text underline-offset-4 hover:underline">
                    {over.map((p) => p.name).join(', ')} melebihi jam kerja
                </Link>
            )}
            <p className="mt-auto pt-3 text-xs text-caption-foreground">
                {capacity > 0 && `${Math.round((booked / capacity) * 100)}% jam kerja terpakai, garis putus adalah batasnya.`}
                {unestimated > 0 && ` ${unestimated} tugas belum punya perkiraan jam.`}
            </p>
        </section>
    );
}

/** Warna petak menurut bagian jam kerja yang terpakai. Angkanya selalu tertulis di petak. */
const LEVELS = [
    { upTo: 0, label: 'Kosong', fill: 'bg-track text-caption-foreground' },
    { upTo: 0.5, label: 'Sampai 50%', fill: 'bg-linear-to-b from-primary/30 to-primary/10 text-foreground' },
    { upTo: 0.85, label: 'Sampai 85%', fill: 'bg-linear-to-b from-primary/60 to-primary/30 text-foreground' },
    { upTo: 1, label: 'Penuh', fill: 'bg-linear-to-b from-primary to-primary/85 text-primary-foreground shadow-[0_0_10px_-2px] shadow-primary/70' },
    { upTo: Infinity, label: 'Melebihi jam kerja', fill: 'bg-linear-to-b from-destructive to-destructive/85 text-primary-foreground shadow-[0_0_10px_-2px] shadow-destructive/70' },
];
const level = (part: number) => LEVELS.find((l) => part <= l.upTo)!;

/** Peta beban: satu baris per orang, satu petak per hari kerja. Petak diklik untuk melihat tugas yang mengisinya. */
export function HeatMap({ people, days }: { people: Load[]; days: string[] }) {
    const [picked, setPicked] = useState<{ id: number; day: string } | null>(null);
    const person = people.find((p) => p.id === picked?.id);
    const at = picked ? days.indexOf(picked.day) : -1;
    return (
        <Card title="Peta beban" note="jam per hari kerja, klik petak untuk melihat tugasnya">
            <div className="relative overflow-x-auto pb-1">
                <table className="w-full min-w-[46rem] table-fixed border-separate border-spacing-1 text-xs tabular-nums">
                    <thead>
                        <tr>
                            <th scope="col" className="w-44 text-left font-medium text-caption-foreground">
                                Orang
                            </th>
                            {days.map((d, i) => (
                                <th key={d} scope="col" className={clsx('pb-1 font-medium', i === 0 ? 'text-accent-text' : 'text-caption-foreground')}>
                                    <span className="block">{dayName(d)}</span>
                                    {shortDate(d)}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {people.map((p) => (
                            <tr key={p.id}>
                                <th scope="row" className="truncate pr-2 text-left text-sm font-medium">
                                    {p.name}
                                </th>
                                {days.map((d, i) => {
                                    const on = picked?.id === p.id && picked.day === d;
                                    const { fill, label } = level(p.booked[i] / daily(p));
                                    return (
                                        <td key={d} className="p-0">
                                            <button
                                                type="button"
                                                aria-pressed={on}
                                                aria-label={`${p.name}, ${longDate(d)}: ${hours(p.booked[i])} dari ${hours(daily(p))}, ${label.toLowerCase()}`}
                                                onClick={() => setPicked(on ? null : { id: p.id, day: d })}
                                                className={clsx('h-9 w-full rounded-md font-semibold transition-[filter] hover:brightness-110', fill, on && 'outline-2 outline-offset-1 outline-foreground')}
                                            >
                                                {number.format(p.booked[i])}
                                            </button>
                                        </td>
                                    );
                                })}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            <ul aria-label="Keterangan warna" className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-caption-foreground">
                {LEVELS.map((l) => (
                    <li key={l.label} className="inline-flex items-center gap-1.5">
                        <span aria-hidden className={clsx('size-3 rounded-sm', l.fill)} />
                        {l.label}
                    </li>
                ))}
            </ul>
            <div aria-live="polite">{person && at >= 0 && <DayTasks person={person} day={picked!.day} booked={person.booked[at]} />}</div>
        </Card>
    );
}

function DayTasks({ person: p, day, booked }: { person: Load; day: string; booked: number }) {
    const list = p.tasks.filter((t) => t.load[day]).sort((a, b) => b.load[day] - a.load[day]);
    const rest = booked - sum(list.map((t) => t.load[day]));
    return (
        <section aria-label={`Tugas ${p.name}`} className="mt-4 border-t pt-4">
            <h3 className="flex flex-wrap items-center gap-x-3 gap-y-1 font-semibold">
                <Avatar name={p.name} />
                {p.name}
                <span className="text-sm font-normal text-caption-foreground tabular-nums">
                    {longDate(day)}, {hours(booked)} dari {hours(daily(p))}
                </span>
            </h3>
            <ul className="mt-2">
                {list.map((t: LoadTask) => (
                    <li key={t.id} className="flex items-center justify-between gap-4 border-t border-border-faint py-2 first:border-t-0">
                        <div className="min-w-0">
                            <TaskLink task={t} />
                            <p className="text-xs text-caption-foreground">
                                {t.project}, tenggat {date(t.due)}
                            </p>
                        </div>
                        <span className="shrink-0 font-semibold tabular-nums">{hours(t.load[day])}</span>
                    </li>
                ))}
                {/* Pembulatan per tugas bisa menyisakan sepersekian jam. */}
                {rest > 0.3 && <li className="border-t border-border-faint py-2 text-caption-foreground first:border-t-0">{hours(rest)} di proyek lain yang tidak Anda ikuti</li>}
                {!list.length && rest <= 0.3 && <li className="py-2 text-caption-foreground">Tidak ada jam tugas di hari ini.</li>}
            </ul>
        </section>
    );
}
