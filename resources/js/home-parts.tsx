import { Link } from '@inertiajs/react';
import clsx from 'clsx';
import { ArrowUpRight, CalendarDays, CheckCircle2, MessageSquare } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Curve, CurveKey, type CurvePoint } from './curve';
import { dayNumber, daysBetween, fromDayNumber, longDate, shortDate, shortMonth, time } from './format';
import { isLate, taskUrl } from './project-parts';
import type { CalendarEvent, Load, DatedTask, Project, Task } from './types';
import { Avatar, Badge, Card, Dot, Empty, LinkButton, Progress, Stat, StepBar, StepLegend, taskStates } from './ui';
import { dayName, hours, week } from './workload';

export type Activity = { id: number; user: string; type: string; status: Task['status'] | null; taskId: number; task: string; project: string; ago: string };
export type Feedback = { id: number; body: string; reply: string | null; project: string; projectId: number };
export type Waiting = { id: number; project: string; type: string; requester: string; days: number };
export type Busy = { date: string; count: number };
export type CurveLine = { id: number; name: string; points: CurvePoint[] };

/** Kapan jatuh temponya, sependek yang masih jelas. */
function dueText(t: Task, today: string) {
    if (isLate(t, today)) return `${daysBetween(t.due, today)} hari overdue`;
    const left = daysBetween(today, t.due);
    return left === 0 ? 'hari ini' : left < 7 ? dayName(t.due) : shortDate(t.due);
}

function Head({ title, href, label }: { title: string; href: string; label: string }) {
    return (
        <div className="flex items-start justify-between gap-3">
            <h2 className="text-sm font-medium text-caption-foreground">{title}</h2>
            <LinkButton icon variant="ghost" href={href} aria-label={label} title={label} className="-mt-2 -mr-2">
                <ArrowUpRight />
            </LinkButton>
        </div>
    );
}

const PANEL = 'flex flex-col gap-3 rounded-xl border bg-card p-4 sm:p-5 fit:py-3.5';

/** Kartu utama: berapa tugas terbuka, lima yang paling mendesak, dan sebaran statusnya. */
export function OpenTasks({ tasks, today, colour, className }: { tasks: DatedTask[]; today: string; colour: (id: number) => number; className?: string }) {
    const open = tasks.filter((t) => t.status !== 'selesai').sort((a, b) => a.due.localeCompare(b.due));
    const late = open.filter((t) => isLate(t, today)).length;
    const steps = tasks.map((t) => ({ title: t.title, phase: t.phase, due: t.due, state: t.status }));
    return (
        <Stat
            title="Open task"
            value={open.length}
            className={clsx('promo-glow border-primary-soft-border', className)}
            note={
                <>
                    {late > 0 && <p className="mb-1.5 font-semibold text-destructive-text">{late} overdue</p>}
                    <StepBar steps={steps} max={0} label="Status task" />
                    <StepLegend steps={steps} className="mt-1.5" />
                </>
            }
        >
            <ul>
                {open.slice(0, 5).map((t) => (
                    <li key={t.id}>
                        <Link href={taskUrl(t)} className="flex items-center gap-2 rounded-md py-1 text-xs hover:bg-secondary">
                            <Dot color={colour(t.projectId)} />
                            <span className="min-w-0 flex-1 truncate text-secondary-foreground">{t.title}</span>
                            <span className={clsx('shrink-0 tabular-nums', isLate(t, today) ? 'font-semibold text-destructive-text' : 'text-caption-foreground')}>{dueText(t, today)}</span>
                        </Link>
                    </li>
                ))}
                {!open.length && <li className="py-1 text-xs text-caption-foreground">Tidak ada open task.</li>}
            </ul>
        </Stat>
    );
}

export function ProjectsOnTrack({ projects, className }: { projects: Project[]; className?: string }) {
    const shown = [...projects].sort((a, b) => b.daysLate - a.daysLate || b.blocked - a.blocked).slice(0, 5);
    const late = projects.filter((p) => p.daysLate > 0);
    return (
        <Stat
            title="Project on track"
            value={projects.filter((p) => p.condition === 'sesuai').length}
            unit={`/${projects.length}`}
            className={className}
            note={<p className={late.length ? 'font-semibold text-destructive-text' : 'text-caption-foreground'}>{late.length ? `${late.length} punya task overdue` : 'Tidak ada yang overdue'}</p>}
        >
            <LinkButton icon variant="ghost" href="/proyek" aria-label="Buka semua project" title="Buka semua project" className="absolute top-2 right-2">
                <ArrowUpRight />
            </LinkButton>
            <ul>
                {shown.map((p) => (
                    <li key={p.id} className="grid grid-cols-[minmax(0,1fr)_4.5rem_2.25rem] items-center gap-x-2.5 py-1 text-xs">
                        <Link href={`/proyek/${p.id}`} className={clsx('truncate hover:text-primary-text', p.daysLate > 0 ? 'text-destructive-text' : 'text-secondary-foreground')}>
                            {p.name}
                        </Link>
                        <Progress value={p.progress} tone={p.daysLate > 0 ? 'danger' : 'success'} label={`Progress ${p.name}`} />
                        <span className="text-right font-medium tabular-nums">{p.progress}%</span>
                        {/* Project-nya sedikit: ada tempat untuk keterangannya. */}
                        {shown.length <= 3 && (
                            <span className="col-span-3 mt-0.5 text-caption-foreground tabular-nums">
                                {p.done} dari {p.tasks} task done, deadline {shortDate(p.end)}
                            </span>
                        )}
                    </li>
                ))}
            </ul>
        </Stat>
    );
}

function Block({ title, footer, children, className }: { title: string; footer?: { href: string; text: string }; children: ReactNode; className?: string }) {
    return (
        <Card
            title={title}
            className={clsx('@container', className)}
            fill
            footer={
                footer && (
                    <LinkButton href={footer.href} variant="ghost" className="-my-2 w-full text-xs">
                        {footer.text}
                    </LinkButton>
                )
            }
        >
            {children}
        </Card>
    );
}

const ROW = 'flex items-center gap-3 border-t border-border-faint py-2.5 first:border-t-0 first:pt-0';
// Baris daftar mengisi tinggi kartu dan masuk berurutan. Di layar yang pas, baris yang tidak muat pindah ke kolom tak terlihat,
// jadi tidak ada baris terpotong setengah. Selengkapnya ada di halaman pada tautan kaki kartu.
const LIST = 'flex grow flex-col fit:min-h-0 fit:flex-wrap fit:overflow-hidden';
const LINE = `${ROW} w-full grow enter`;
const later = (n: number) => ({ animationDelay: `${250 + n * 70}ms` });

/** Kalimat jawaban di atas grafik sebuah kartu. */
const Answer = ({ children }: { children: ReactNode }) => <p className="mb-2.5 text-sm text-secondary-foreground">{children}</p>;

/** Grafik batang kecil, satu batang per hari, angkanya di atas. */
function Columns({ items, label, className }: { items: { key: string; top: string; bottom?: number; value: number; late?: boolean; now?: boolean }[]; label: string; className?: string }) {
    const max = Math.max(1, ...items.map((i) => i.value));
    return (
        <ol aria-label={label} className={clsx('mb-2.5 flex gap-1 text-center text-[11px] tabular-nums @max-[17rem]:gap-0', className)}>
            {items.map((i, n) => (
                <li key={i.key} title={`${[i.top, i.bottom].filter(Boolean).join(' ')}: ${i.value}`} className={clsx('flex flex-1 flex-col', i.late ? 'min-w-fit' : 'min-w-0')}>
                    <span className="flex grow flex-col items-center justify-end gap-1 border-b border-border-strong">
                        {i.value > 0 && <span className="fade-in text-xs font-semibold" style={{ animationDelay: `${500 + n * 60}ms` }}>{i.value}</span>}
                        <span
                            aria-hidden
                            className={clsx('w-4/5 max-w-[34px] shrink-0 rounded-t-lg rise-in', !i.value ? 'bg-track' : ['border border-b-0', i.late ? 'bar-danger' : 'bar-active'])}
                            style={{ height: i.value ? `${(i.value / max) * 65}%` : 4, minHeight: 4, animationDelay: `${n * 60}ms`, animationFillMode: 'backwards' }}
                        />
                    </span>
                    <span className={clsx('mt-1 leading-tight', i.now ? 'font-semibold text-accent-text' : 'text-caption-foreground')}>
                        {i.top}
                        <br />
                        {i.bottom ?? '\u00a0'}
                    </span>
                </li>
            ))}
        </ol>
    );
}

export function DueList({ tasks, today, className }: { tasks: DatedTask[]; today: string; className?: string }) {
    const until = dayNumber(today) + 7;
    const list = tasks.filter((t) => t.status !== 'selesai' && dayNumber(t.due) <= until).sort((a, b) => a.due.localeCompare(b.due));
    const late = list.filter((t) => isLate(t, today)).length;
    const days = Array.from({ length: 8 }, (_, i) => fromDayNumber(dayNumber(today) + i));
    return (
        <Block title="Deadline tujuh hari ke depan" className={className} footer={{ href: '/tugas', text: list.length > 6 ? `Lihat semua ${list.length} task` : 'Buka task' }}>
            {!list.length ? (
                <div className="my-auto">
                    <Empty icon={CheckCircle2} title="Tidak ada task jatuh tempo" />
                </div>
            ) : (
                <>
                    <Answer>
                        {late > 0 && <strong className="font-semibold text-destructive-text">{late} sudah lewat</strong>}
                        {late > 0 && list.length > late && ', '}
                        {list.length > late && `${list.length - late} akan datang`}
                    </Answer>
                    <Columns
                        label="Task jatuh tempo per hari"
                        className="min-h-24 shrink-0 grow fit:min-h-16"
                        items={[{ key: 'lewat', top: 'Lewat', value: late, late: true }, ...days.map((d) => ({ key: d, top: dayName(d), bottom: Number(d.slice(8)), value: list.filter((t) => t.due === d).length, now: d === today }))]}
                    />
                    <ul className={LIST}>
                        {list.slice(0, 6).map((t, i) => (
                            <li key={t.id} className={LINE} style={later(i)}>
                                <span className={clsx('w-9 shrink-0 text-center', isLate(t, today) && 'text-destructive-text')}>
                                    <span className="block text-sm font-semibold tabular-nums">{Number(t.due.slice(8, 10))}</span>
                                    <span className="block text-xs">{shortMonth(t.due)}</span>
                                </span>
                                <span className="min-w-0 flex-1">
                                    <Link href={taskUrl(t)} className="line-clamp-2 text-sm font-semibold hover:text-primary-text">
                                        {t.title}
                                    </Link>
                                    <span className="block truncate text-xs text-caption-foreground">
                                        {t.project}, {taskStates[t.status].label.toLowerCase()}
                                    </span>
                                </span>
                                <span className={clsx('shrink-0 text-xs tabular-nums @max-[17rem]:hidden', isLate(t, today) ? 'font-semibold text-destructive-text' : 'text-caption-foreground')}>{dueText(t, today)}</span>
                            </li>
                        ))}
                    </ul>
                </>
            )}
        </Block>
    );
}

export function TeamLoad({ people }: { people: Omit<Load, 'tasks'>[] }) {
    const sorted = [...people].sort((a, b) => week([b]).booked / b.weekly - week([a]).booked / a.weekly || a.name.localeCompare(b.name));
    const share = people.map((p) => week([p]).booked / p.weekly);
    const loads = [
        { name: 'di bawah 50%', count: share.filter((v) => v < 0.5).length, dot: 'bg-primary', bar: 'glow-brand' },
        { name: '50–100%', count: share.filter((v) => v >= 0.5 && v <= 1).length, dot: 'bg-accent', bar: 'glow-gold' },
        { name: 'over capacity', count: share.filter((v) => v > 1).length, dot: 'bg-destructive', bar: 'glow-danger' },
    ].filter((l) => l.count);
    return (
        <Block title="Workload tim, lima hari kerja" footer={{ href: '/tim', text: people.length > 5 ? `Lihat semua ${people.length} orang` : 'Buka halaman tim' }}>
            {people.length > 0 && (
                <>
                    <p className="mb-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-caption-foreground">
                        {loads.map((l) => (
                            <span key={l.name} className="inline-flex items-center gap-1.5 whitespace-nowrap">
                                <span aria-hidden className={clsx('size-1.5 rounded-full', l.dot)} />
                                <strong className="font-semibold text-foreground">{l.count} orang</strong> {l.name}
                            </span>
                        ))}
                    </p>
                    <div aria-hidden className="mb-2 flex h-1.5 shrink-0 grow-in gap-0.5">
                        {loads.filter((l) => l.count).map((l) => (
                            <span key={l.name} className={clsx('first:rounded-l-full last:rounded-r-full', l.bar)} style={{ flexGrow: l.count }} />
                        ))}
                    </div>
                </>
            )}
            <ul className={LIST}>
                {sorted.slice(0, 5).map((p, i) => {
                    const used = week([p]).booked;
                    const full = used > p.weekly;
                    return (
                        <li key={p.id} className={LINE} style={later(i)}>
                            <span className="@max-[17rem]:hidden">
                                <Avatar name={p.name} />
                            </span>
                            <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-semibold">{p.name}</span>
                                <span className="block truncate text-xs text-caption-foreground">{p.role}</span>
                            </span>
                            <span className="w-24 shrink-0">
                                <span className={clsx('block text-right text-xs font-semibold tabular-nums', full && 'text-destructive-text')}>
                                    {Math.round(used)}/{hours(p.weekly)}
                                    {full && <span className="sr-only">, over capacity</span>}
                                </span>
                                <Progress value={Math.round((used / p.weekly) * 100)} tone={full ? 'danger' : 'success'} label={`Jam kerja ${p.name}`} className="mt-1" />
                            </span>
                        </li>
                    );
                })}
                {!people.length && <li className="text-xs text-caption-foreground">Belum ada member tim.</li>}
            </ul>
        </Block>
    );
}

const DID: Record<string, string> = { catatan: 'berkomentar di', bukti: 'meng-upload evidence di', hapus: 'menghapus evidence di', ubah: 'meng-edit', kembali: 'meminta revisi', terima: 'approve' };
const MOVED: Record<Task['status'], string> = { belum: 'mengembalikan ke To Do', berjalan: 'mengerjakan', terhambat: 'menandai blocked', selesai: 'menyelesaikan' };

export function ActivityFeed({ activity, busy, today, className }: { activity: Activity[]; busy: Busy[]; today: string; className?: string }) {
    return (
        <Card title="Aktivitas" className={className} fill>
            <Answer>
                <strong className="font-semibold text-foreground">{busy.reduce((sum, d) => sum + d.count, 0)} perubahan</strong> dalam tujuh hari terakhir
            </Answer>
            <Columns label="Perubahan task per hari" className="h-28 shrink-0" items={busy.map((d) => ({ key: d.date, top: dayName(d.date), bottom: Number(d.date.slice(8)), value: d.count, now: d.date === today }))} />
            {/* Daftarnya tidak ikut menentukan tinggi baris: ia mengisi setinggi kartu di sebelahnya dan digulir di dalam. */}
            <div className="relative grow md:min-h-72">
                <ul tabIndex={0} aria-label="Aktivitas terbaru" className="md:absolute md:inset-0 md:overflow-y-auto md:mask-b-from-[calc(100%-2.5rem)] md:pr-1 md:pb-8">
                    {activity.map((a, i) => (
                        <li key={a.id} className={`${ROW} enter`} style={later(i)}>
                            <Avatar name={a.user} />
                            <span className="min-w-0 flex-1">
                                <span className="block text-sm">
                                    <strong className="font-semibold">{a.user.split(' ')[0]}</strong> {a.type === 'status' && a.status ? MOVED[a.status] : DID[a.type]}{' '}
                                    <Link href={`/tugas/${a.taskId}`} className="font-medium hover:text-primary-text">
                                        {a.task}
                                    </Link>
                                </span>
                                <span className="block truncate text-xs text-caption-foreground">
                                    {a.project}, {a.ago}
                                </span>
                            </span>
                        </li>
                    ))}
                    {!activity.length && <li className="text-xs text-caption-foreground">Belum ada aktivitas.</li>}
                </ul>
            </div>
        </Card>
    );
}

export function FeedbackList({ feedback, className }: { feedback: Feedback[]; className?: string }) {
    return (
        <section aria-label="Feedback Anda" className={clsx(PANEL, className)}>
            <Head title="Feedback Anda" href="/proyek" label="Buka project untuk menulis feedback" />
            {feedback.length ? (
                <ul>
                    {feedback.map((f) => (
                        <li key={f.id} className="border-t border-border-faint py-2 first:border-t-0 first:pt-0">
                            <p className="flex items-center justify-between gap-2">
                                <Link href={`/proyek/${f.projectId}/feedback`} className="truncate text-sm font-semibold hover:text-primary-text">
                                    {f.project}
                                </Link>
                                <Badge tone={f.reply ? 'success' : 'neutral'}>{f.reply ? 'Replied' : 'Pending'}</Badge>
                            </p>
                            <p className="truncate text-xs text-caption-foreground">{f.body}</p>
                        </li>
                    ))}
                </ul>
            ) : (
                <Empty icon={MessageSquare} title="Belum ada feedback">
                    Buka sebuah project untuk menulis pertanyaan atau arahan.
                </Empty>
            )}
        </section>
    );
}

/** Kurva-S progres semua proyek aktif, atau satu proyek pilihan. */
export function ProgressCurve({ curves, today, className }: { curves: CurveLine[]; today: string; className?: string }) {
    const [id, setId] = useState(curves[0]?.id);
    const line = curves.find((c) => c.id === id) ?? curves[0];
    const now = line?.points.filter((p) => p.done !== null).at(-1);
    const gap = now ? now.done! - now.plan : 0;
    const figure = (value: string, label: ReactNode, tone: string) => (
        <div className="flex flex-col-reverse">
            <dt className="mt-1 flex items-center gap-2 text-xs text-caption-foreground">{label}</dt>
            <dd className={clsx('text-metric font-bold tracking-tight tabular-nums [@media(height>=52rem)]:text-[2.75rem] [@media(height>=52rem)]:leading-none', tone)}>{value}</dd>
        </div>
    );
    return (
        <Card
            title="Kurva S progres"
            className={className}
            fill
            action={
                curves.length === 1 ? (
                    <span className="truncate text-xs text-caption-foreground">{line.name}</span>
                ) : curves.length > 1 && (
                    <select aria-label="Project di kurva S" className="control w-auto! max-w-56 py-1.5!" value={line.id} onChange={(e) => setId(Number(e.target.value))}>
                        {curves.map((c) => (
                            <option key={c.id} value={c.id}>
                                {c.name}
                            </option>
                        ))}
                    </select>
                )
            }
        >
            {line ? (
                <Curve
                    key={line.id}
                    points={line.points}
                    today={today}
                    area
                    head={
                        now && (
                            <dl className="flex flex-wrap gap-x-8 gap-y-2 enter">
                                {figure(
                                    `${now.done}%`,
                                    <>
                                        <CurveKey of="done" /> Realisasi
                                    </>,
                                    'text-primary-text',
                                )}
                                {figure(
                                    `${now.plan}%`,
                                    <>
                                        <CurveKey of="plan" /> Rencana sampai hari ini
                                    </>,
                                    'text-caption-foreground',
                                )}
                                {figure(gap > 0 ? `+${gap}` : `${gap}`, gap > 0 ? 'poin lebih cepat dari rencana' : gap < 0 ? 'poin di belakang rencana' : 'sesuai rencana', gap < 0 ? 'text-destructive-text' : '')}
                            </dl>
                        )
                    }
                />
            ) : (
                <div className="my-auto">
                    <Empty icon={CalendarDays} title="Belum ada progres">
                        Kurva muncul setelah project aktif punya task.
                    </Empty>
                </div>
            )}
        </Card>
    );
}

/** Request yang menunggu keputusan, yang paling lama di atas. */
export function WaitingList({ waiting, decides, className }: { waiting: Waiting[]; decides: boolean; className?: string }) {
    const longest = Math.max(1, ...waiting.map((w) => w.days));
    const age = (days: number) => (days ? `${days} hari` : 'hari ini');
    return (
        <Block title={decides ? 'Menunggu approval Anda' : 'Menunggu approval'} className={className} footer={{ href: '/persetujuan', text: decides ? 'Review request' : 'Lihat approval' }}>
            {waiting.length ? (
                <>
                    <Answer>
                        <strong className="font-semibold text-foreground">{waiting.length} request</strong>, paling lama {age(waiting[0].days)}
                    </Answer>
                    <ul className={LIST}>
                        {waiting.slice(0, 6).map((w, i) => (
                            <li key={w.id} className={LINE} style={later(i)}>
                                <span className="min-w-0 flex-1">
                                    <Link href="/persetujuan" className="line-clamp-2 text-sm font-semibold hover:text-primary-text">
                                        {w.project}
                                    </Link>
                                    <span className="block truncate text-xs text-caption-foreground">
                                        {w.type}, {w.requester.split(' ')[0]}
                                    </span>
                                </span>
                                <span className="w-1/3 shrink-0">
                                    <span className="block text-right text-xs font-semibold tabular-nums">{age(w.days)}</span>
                                    <span aria-hidden className="mt-1 block h-1.5 rounded-full bg-track">
                                        <span className="block h-full grow-in rounded-full glow-gold" style={{ width: `${(w.days / longest) * 100}%`, ...later(i), animationFillMode: 'backwards' }} />
                                    </span>
                                </span>
                            </li>
                        ))}
                    </ul>
                </>
            ) : (
                <div className="my-auto">
                    <Empty icon={CheckCircle2} title="Tidak ada request pending" />
                </div>
            )}
        </Block>
    );
}

/** Acara lima hari ke depan: harinya sekilas di atas, rinciannya di bawah. */
export function AgendaList({ events, today, className }: { events: CalendarEvent[]; today: string; className?: string }) {
    const days = Array.from({ length: 5 }, (_, i) => fromDayNumber(dayNumber(today) + i));
    // Acara beberapa hari dihitung di setiap harinya.
    const on = (day: string) => events.filter((e) => e.start.slice(0, 10) <= day && e.end.slice(0, 10) >= day).length;
    return (
        <Block title="Agenda lima hari ke depan" className={className} footer={{ href: '/kalender', text: events.length > 6 ? `Lihat semua ${events.length} acara` : 'Buka calendar' }}>
            <Answer>
                <strong className="font-semibold text-foreground">{events.length} acara</strong>
                {on(today) > 0 && `, ${on(today)} di antaranya hari ini`}
            </Answer>
            <ol className="mb-2.5 flex gap-1.5 text-center">
                {days.map((d, i) => (
                    <li key={d} aria-label={`${longDate(d)}, ${on(d)} acara`} className={clsx('min-w-0 flex-1 rounded-lg border py-1.5 enter', i ? 'border-border-faint' : 'border-accent-border')} style={{ animationDelay: `${i * 80}ms` }}>
                        <span aria-hidden className="block text-[11px] text-caption-foreground">
                            {dayName(d)}
                        </span>
                        <span aria-hidden className={clsx('block text-lg leading-tight font-bold tabular-nums', !on(d) && 'text-caption-foreground')}>
                            {Number(d.slice(8))}
                        </span>
                        <span aria-hidden className="mt-1 flex h-1.5 justify-center gap-0.5">
                            {Array.from({ length: Math.min(3, on(d)) }, (_, n) => (
                                <i key={n} className="size-1.5 rounded-full bg-accent" />
                            ))}
                        </span>
                    </li>
                ))}
            </ol>
            <ul className={LIST}>
                {events.slice(0, 6).map((e, i) => (
                    <li key={e.id} className={LINE} style={later(i)}>
                        <span className={clsx('w-9 shrink-0 text-center', e.start.slice(0, 10) === today && 'text-accent-text')}>
                            <span className="block text-sm font-semibold tabular-nums">{Number(e.start.slice(8, 10))}</span>
                            <span className="block text-xs">{shortMonth(e.start)}</span>
                        </span>
                        <span className="min-w-0 flex-1">
                            <span title={e.title} className="block truncate text-sm font-semibold">{e.title}</span>
                            <span className="block truncate text-xs text-caption-foreground tabular-nums">{[time(e.start), e.location].filter(Boolean).join(', ')}</span>
                        </span>
                    </li>
                ))}
                {!events.length && <li className="text-xs text-caption-foreground">Tidak ada meeting atau event.</li>}
            </ul>
        </Block>
    );
}
