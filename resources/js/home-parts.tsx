import { Link } from '@inertiajs/react';
import clsx from 'clsx';
import { ArrowUpRight, MessageSquare, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { dayNumber, daysBetween, shortDate, shortMonth } from './format';
import { isLate, taskUrl } from './project-parts';
import type { Load, DatedTask, Project, Task } from './types';
import { Avatar, Badge, Card, CountUp, Dot, Empty, LinkButton, Progress, StepBar, StepLegend, taskStates } from './ui';
import { dayName, hours, week } from './workload';

export type Activity = { id: number; user: string; type: string; status: Task['status'] | null; taskId: number; task: string; project: string; ago: string };
export type Feedback = { id: number; body: string; reply: string | null; project: string; projectId: number };

/** Kapan jatuh temponya, sependek yang masih jelas. */
function dueText(t: Task, today: string) {
    if (isLate(t, today)) return `${daysBetween(t.due, today)} hari lewat`;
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

const PANEL = 'flex flex-col gap-3 rounded-xl border bg-card p-4 sm:p-5';

/** Kartu utama: berapa tugas terbuka, tiga yang paling mendesak, dan sebaran statusnya. */
export function OpenTasks({ tasks, today, colour, className }: { tasks: DatedTask[]; today: string; colour: (id: number) => number; className?: string }) {
    const open = tasks.filter((t) => t.status !== 'selesai').sort((a, b) => a.due.localeCompare(b.due));
    const late = open.filter((t) => isLate(t, today)).length;
    const steps = tasks.map((t) => ({ title: t.title, phase: t.phase, due: t.due, state: t.status }));
    return (
        <section aria-label="Tugas terbuka" className={clsx(PANEL, 'promo-glow border-primary-soft-border', className)}>
            <div className="flex items-center justify-between gap-3">
                <h2 className="text-sm font-medium text-caption-foreground">Tugas terbuka</h2>
                {late > 0 && (
                    <Badge tone="danger">
                        <TriangleAlert aria-hidden className="size-3.5" /> {late} terlambat
                    </Badge>
                )}
            </div>
            <div className="flex gap-4">
                <p className="text-metric font-bold tracking-tight tabular-nums">
                    <CountUp value={open.length} />
                </p>
                <ul className="min-w-0 flex-1 space-y-1.5">
                    {open.slice(0, 3).map((t) => (
                        <li key={t.id}>
                            <Link href={taskUrl(t)} className="flex items-center gap-2.5 rounded-lg bg-secondary px-3 py-2 text-sm hover:bg-muted-hover">
                                <Dot color={colour(t.projectId)} />
                                <span className="min-w-0 flex-1 truncate font-medium">{t.title}</span>
                                <span className={clsx('shrink-0 text-xs tabular-nums', isLate(t, today) ? 'font-semibold text-destructive-text' : 'text-caption-foreground')}>{dueText(t, today)}</span>
                            </Link>
                        </li>
                    ))}
                    {!open.length && <li className="py-2 text-sm text-caption-foreground">Tidak ada tugas terbuka.</li>}
                </ul>
            </div>
            <div className="mt-auto">
                <StepBar steps={steps} max={0} label="Keadaan tugas" />
                <StepLegend steps={steps} className="mt-2" />
            </div>
        </section>
    );
}

export function ProjectsOnTrack({ projects, className }: { projects: Project[]; className?: string }) {
    const shown = [...projects].sort((a, b) => b.daysLate - a.daysLate || b.blocked - a.blocked).slice(0, 5);
    const late = projects.filter((p) => p.daysLate > 0);
    return (
        <section aria-label="Proyek sesuai jadwal" className={clsx(PANEL, className)}>
            <Head title="Proyek sesuai jadwal" href="/proyek" label="Buka semua proyek" />
            <p className="-mt-3 text-metric font-bold tracking-tight tabular-nums">
                <CountUp value={projects.filter((p) => p.condition === 'sesuai').length} />
                <span className="text-base font-medium text-caption-foreground">/{projects.length}</span>
            </p>
            <ul className="space-y-2">
                {shown.map((p) => (
                    <li key={p.id} className="grid grid-cols-[minmax(0,1fr)_6rem_2.5rem] items-center gap-3 text-xs">
                        <Link href={`/proyek/${p.id}`} className={clsx('truncate font-medium hover:text-primary-text', p.daysLate > 0 && 'text-destructive-text')}>
                            {p.name}
                        </Link>
                        <Progress value={p.progress} tone={p.daysLate > 0 ? 'danger' : 'success'} label={`Kemajuan ${p.name}`} />
                        <span className="text-right tabular-nums">{p.progress}%</span>
                    </li>
                ))}
            </ul>
            <p className="mt-auto text-xs text-caption-foreground">{late.length ? `${late[0].name}${late.length > 1 ? ` dan ${late.length - 1} lainnya` : ''} punya pekerjaan terlambat` : 'Tidak ada yang terlambat'}</p>
        </section>
    );
}

function Block({ title, footer, children, className }: { title: string; footer?: { href: string; text: string }; children: ReactNode; className?: string }) {
    return (
        <Card
            title={title}
            className={className}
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

export function DueList({ tasks, today }: { tasks: DatedTask[]; today: string }) {
    const until = dayNumber(today) + 7;
    const list = tasks.filter((t) => t.status !== 'selesai' && dayNumber(t.due) <= until).sort((a, b) => a.due.localeCompare(b.due));
    return (
        <Block title="Jatuh tempo tujuh hari ke depan" footer={{ href: '/tugas', text: list.length > 6 ? `Lihat semua ${list.length} tugas` : 'Buka tugas' }}>
            <ul>
                {list.slice(0, 6).map((t) => (
                    <li key={t.id} className={ROW}>
                        <span className={clsx('w-9 shrink-0 text-center', isLate(t, today) && 'text-destructive-text')}>
                            <span className="block text-sm font-semibold tabular-nums">{Number(t.due.slice(8, 10))}</span>
                            <span className="block text-xs">{shortMonth(t.due)}</span>
                        </span>
                        <span className="min-w-0 flex-1">
                            <Link href={taskUrl(t)} className="block truncate text-sm font-semibold hover:text-primary-text">
                                {t.title}
                            </Link>
                            <span className="block truncate text-xs text-caption-foreground">
                                {t.project}, {taskStates[t.status].label.toLowerCase()}
                            </span>
                        </span>
                        <span className={clsx('shrink-0 text-xs tabular-nums', isLate(t, today) ? 'font-semibold text-destructive-text' : 'text-caption-foreground')}>{dueText(t, today)}</span>
                    </li>
                ))}
                {!list.length && <li className="text-xs text-caption-foreground">Tidak ada tugas yang jatuh tempo.</li>}
            </ul>
        </Block>
    );
}

export function TeamLoad({ people }: { people: Omit<Load, 'tasks'>[] }) {
    const sorted = [...people].sort((a, b) => week([b]).booked / b.weekly - week([a]).booked / a.weekly || a.name.localeCompare(b.name));
    return (
        <Block title="Beban tim, lima hari kerja" footer={{ href: '/tim', text: people.length > 6 ? `Lihat semua ${people.length} orang` : 'Buka halaman tim' }}>
            <ul>
                {sorted.slice(0, 6).map((p) => {
                    const used = week([p]).booked;
                    const full = used > p.weekly;
                    return (
                        <li key={p.id} className={ROW}>
                            <Avatar name={p.name} />
                            <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-semibold">{p.name}</span>
                                <span className="block truncate text-xs text-caption-foreground">{p.role}</span>
                            </span>
                            <span className="w-24 shrink-0">
                                <span className={clsx('block text-right text-xs font-semibold tabular-nums', full && 'text-destructive-text')}>
                                    {Math.round(used)}/{hours(p.weekly)}
                                    {full && <span className="sr-only">, melebihi jam kerja</span>}
                                </span>
                                <Progress value={Math.round((used / p.weekly) * 100)} tone={full ? 'danger' : 'success'} label={`Jam kerja ${p.name}`} className="mt-1" />
                            </span>
                        </li>
                    );
                })}
                {!people.length && <li className="text-xs text-caption-foreground">Belum ada anggota tim.</li>}
            </ul>
        </Block>
    );
}

const DID: Record<string, string> = { catatan: 'berkomentar di', bukti: 'mengunggah bukti di', hapus: 'menghapus bukti di', ubah: 'mengubah', kembali: 'mengembalikan', terima: 'menerima' };
const MOVED: Record<Task['status'], string> = { belum: 'mengembalikan ke belum mulai', berjalan: 'mengerjakan', terhambat: 'menandai terhambat', selesai: 'menyelesaikan' };

export function ActivityFeed({ activity, className }: { activity: Activity[]; className?: string }) {
    return (
        <Card title="Aktivitas" className={className} fill>
            {/* Daftarnya tidak ikut menentukan tinggi baris: ia mengisi setinggi kartu di sebelahnya dan digulir di dalam. */}
            <div className="relative grow md:min-h-80">
                <ul tabIndex={0} aria-label="Aktivitas terbaru" className="md:absolute md:inset-0 md:overflow-y-auto md:pr-1 md:[scrollbar-width:thin]">
                    {activity.map((a) => (
                        <li key={a.id} className={ROW}>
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
            <Head title="Feedback Anda" href="/proyek" label="Buka proyek untuk menulis feedback" />
            {feedback.length ? (
                <ul>
                    {feedback.map((f) => (
                        <li key={f.id} className="border-t border-border-faint py-2 first:border-t-0 first:pt-0">
                            <p className="flex items-center justify-between gap-2">
                                <Link href={`/proyek/${f.projectId}/feedback`} className="truncate text-sm font-semibold hover:text-primary-text">
                                    {f.project}
                                </Link>
                                <Badge tone={f.reply ? 'success' : 'neutral'}>{f.reply ? 'Dijawab' : 'Menunggu'}</Badge>
                            </p>
                            <p className="truncate text-xs text-caption-foreground">{f.body}</p>
                        </li>
                    ))}
                </ul>
            ) : (
                <Empty icon={MessageSquare} title="Belum ada feedback">
                    Buka sebuah proyek untuk menulis pertanyaan atau arahan.
                </Empty>
            )}
        </section>
    );
}
