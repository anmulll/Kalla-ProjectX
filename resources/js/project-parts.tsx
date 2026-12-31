import { Link, useForm } from '@inertiajs/react';
import clsx from 'clsx';
import { CalendarClock, ChevronDown, ChevronsDown, ChevronsUp, Clock, ExternalLink, FileText, History, Link2, ListChecks, MessageSquare, Users, type LucideIcon } from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';
import { fileIcon } from './files';
import type { GithubActivity } from './github';
import { date, dateTime, dayNumber, daysBetween, dueIn, fileSize, fromDayNumber, longDate, shortDate, time } from './format';
import type { CurvePoint } from './curve';
import type { Approval, CalendarEvent, Closing, DatedTask, Delay, Person, Priority, Project, ProjectBudget, Log, ProjectLog, Risk, Task } from './types';
import { Avatar, Badge, Button, ConfirmButton, Empty, Field, FormActions, Modal } from './ui';

export type Document = { id: number; name: string; kind: string; url: string; mime: string | null; size: number | null; adder: string; at: string };
export type Feedback = { id: number; body: string; authorId: number; handlerId: number | null; author: string; role: string; at: string; reply: string | null; handler: string | null; handledAt: string | null; open: boolean };
export type Section = 'timeline' | 'tugas' | 'meeting' | 'tim' | 'anggaran' | 'risiko' | 'dokumen' | 'feedback' | 'riwayat';
export type ProjectProps = {
    hours: Record<number, number> | null;
    section: Section | null;
    /** Tiga isian repo hanya ada di ringkasan proyek, untuk orang ICT. github menyusul setelah halaman tampil. */
    repo?: string | null;
    canLinkRepo?: boolean;
    github?: GithubActivity | null;
    project: Project & { description: string | null; managerId: number; initialEnd: string };
    /** null bila bukan manajernya. */
    closing: Closing | null;
    /** Yang masih kurang sebelum proyek dalam persiapan bisa dimulai. */
    startProblem: string | null;
    tasks: DatedTask[];
    documents: Document[];
    feedback: Feedback[];
    meetings: CalendarEvent[];
    logs: ProjectLog[];
    logCount: number;
    budget: ProjectBudget;
    expenseCount: number;
    curve: CurvePoint[];
    /** tasks: tugas yang mundur karena tugas lain. end: perkiraan selesai, hanya bila lewat tenggat proyek. */
    forecast: { tasks: Record<number, Delay>; end: string | null };
    risks: Risk[];
    people: Person[];
    canSchedule: boolean;
    pending: (Approval['type'] | 'serah_terima')[];
    candidates: Person[];
    kinds: string[];
    canManage: boolean;
    /** Sudah berjalan, jadi pengeluaran bisa dicatat. */
    canRun: boolean;
    pausedAt: string | null;
    canAnswer: boolean;
    nextStatuses: Project['status'][];
    canAssignManager: boolean;
    managers: Person[];
};

/** Yang bermasalah lebih dulu: paling lama overdue, lalu at risk, blocked, dan over budget. */
export const byTrouble = (a: Project, b: Project) =>
    b.daysLate - a.daysLate || Number(b.condition === 'berisiko') - Number(a.condition === 'berisiko') || b.blocked - a.blocked || Number(b.overBudget) - Number(a.overBudget);

export const phasesOf = (tasks: Task[]) => [...new Set(tasks.map((t) => t.phase))];

export const isLate = (t: Task, today: string) => t.status !== 'selesai' && t.due < today;

/** Lewat dari rencana awal, walaupun tenggatnya sudah digeser. Inilah yang membuat proyeknya terlambat. */
export const isBehind = (t: Task, today: string) => t.status !== 'selesai' && t.plannedDue < today;

/** Tugas yang perlu dilihat sekarang: sudah dimulai, terhambat, atau lewat tenggat. */
export const isCurrent = (t: Task, today: string) => t.status !== 'selesai' && (t.status !== 'belum' || t.due < today);

export function SectionLink({ project, section, children }: { project: Project; section: Section; children: ReactNode }) {
    return (
        <Link href={sectionUrl(project.id, section)} className="-my-2 rounded-md py-2 text-sm font-medium text-primary-text underline-offset-4 hover:underline">
            {children}
        </Link>
    );
}

/** Letak kartu di grid Ringkasan, halaman proyek, dan halaman tugas. Layar lebar: kiri dan kanan berpasangan per baris. Tablet: yang lebar satu baris, yang lain berdua. */
export const GRID = 'grid grid-flow-dense grid-cols-2 gap-4 md:grid-cols-6 xl:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))]';
export const WIDE = 'col-span-2 md:col-span-6 xl:col-span-2 xl:col-start-1';
export const LEFT = 'col-span-2 md:col-span-3 xl:col-span-2 xl:col-start-1';
export const WIDE_RIGHT = 'col-span-2 md:col-span-6 xl:col-span-2 xl:col-start-3';
export const FULL = 'col-span-2 md:col-span-6 xl:col-span-4';
export const RIGHT = 'col-span-2 md:col-span-3 xl:col-span-2 xl:col-start-3';

/** Satu baris kartu di dalam Screen. Kolomnya ditentukan baris ini, bukan kartunya: baris dalam satu Screen memakai pembagian yang sama supaya tepi kartunya sejajar. Di layar kecil pembungkus ini hilang dan kartunya langsung mengikuti GRID. */
export const ROW = 'contents empty:hidden! fit:grid fit:auto-rows-[minmax(0,1fr)] fit:min-h-0 fit:gap-3 fit:*:col-auto! fit:*:row-auto! fit:*:only:col-span-full!';

/** Halaman dua layar: isinya dua Screen. off: tetap satu halaman yang digulir. */
export const Board = ({ children, off }: { children: ReactNode; off?: boolean }) => (
    <div className={clsx(!off && 'board')}>
        <div className={clsx(GRID, 'fit:block')}>{children}</div>
    </div>
);

/** Satu bagian setinggi layar. title: judul bagian kedua. next: judul bagian berikutnya, sebagai tombol di dasar bagian pertama. */
export function Screen({ title, next, children }: { title?: string; next?: string; children: ReactNode }) {
    const box = useRef<HTMLDivElement>(null);
    return (
        <div
            ref={box}
            className={clsx(
                'contents fit:flex fit:snap-start fit:snap-always fit:flex-col fit:gap-3 fit:overflow-hidden fit:px-[calc(2rem/var(--skala))] fit:pt-4 fit:pb-3',
                // Layar pertama berbagi jendela dengan bilah atas (3.875rem): tingginya dikurangi itu dan titik tempelnya di puncak halaman.
                title ? 'fit:h-[calc(100dvh/var(--skala))]' : 'fit:h-[calc((100dvh-3.875rem)/var(--skala))] fit:scroll-mt-[calc(3.875rem/var(--skala))]',
            )}
        >
            {title && <h2 className="hidden text-lg font-semibold tracking-tight fit:block">{title}</h2>}
            {children}
            {next && (
                <Button variant="ghost" className="-my-1.5 hidden! self-center text-xs fit:inline-flex!" onClick={() => box.current!.nextElementSibling!.scrollIntoView({ behavior: 'smooth' })}>
                    {next} <ChevronDown aria-hidden />
                </Button>
            )}
        </div>
    );
}

export const taskUrl = (t: Pick<Task, 'id'>) => `/tugas/${t.id}`;
/** Halaman satu bagian proyek. Daftar tugasnya berakar di /tugas. */
export const sectionUrl = (projectId: number, section: Section) => (section === 'tugas' ? `/tugas/proyek/${projectId}` : `/proyek/${projectId}/${section}`);

export const meetingUrl = (projectId: number, id: number) => `/proyek/${projectId}/meeting/${id}`;

export function TaskLink({ task }: { task: Task }) {
    return (
        <Link href={taskUrl(task)} className="font-medium underline-offset-4 hover:text-primary-text hover:underline">
            {task.title}
        </Link>
    );
}

export const priorities: Record<Priority, string> = { tinggi: 'High', normal: 'Normal', rendah: 'Low' };

/** Tanda kecil di kartu tugas: prioritas selain normal, checklist, catatan, dan perkiraan jam. */
export function TaskMarks({ task: t, className }: { task: Task; className?: string }) {
    const marks: [LucideIcon, string, string, string?][] = [];
    if (t.priority !== 'normal') marks.push([t.priority === 'tinggi' ? ChevronsUp : ChevronsDown, priorities[t.priority], `Priority ${t.priority}`, t.priority === 'tinggi' ? 'font-semibold text-destructive-text' : undefined]);
    if (t.items) marks.push([ListChecks, `${t.itemsDone}/${t.items}`, `${t.itemsDone} dari ${t.items} step done`]);
    if (t.notes) marks.push([MessageSquare, String(t.notes), `${t.notes} catatan`]);
    if (t.hours) marks.push([Clock, `${t.hours} jam`, `Estimasi ${t.hours} jam`]);
    if (!marks.length) return null;
    return (
        <p className={clsx('flex flex-wrap gap-x-3 gap-y-1 text-xs text-caption-foreground tabular-nums', className)}>
            {marks.map(([Icon, text, name, tone]) => (
                <span key={name} title={name} className={clsx('inline-flex items-center gap-1 whitespace-nowrap', tone)}>
                    <Icon aria-hidden className="size-3.5" />
                    <span aria-hidden>{text}</span>
                    <span className="sr-only">{name}</span>
                </span>
            ))}
        </p>
    );
}

/** Yang perlu diketahui tentang tugas ini: tenggat yang digeser dari rencana, alasan terhambat, dikembalikan manajer, atau tugas lain yang belum selesai. */
export function TaskNote({ task: t, delay }: { task: Task; delay?: Delay }) {
    return (
        <>
            {t.status !== 'selesai' && t.due > t.plannedDue && (
                <p className="mt-1 text-xs text-caption-foreground">
                    Delay {daysBetween(t.plannedDue, t.due)} hari dari plan {shortDate(t.plannedDue)}
                </p>
            )}
            {t.startOverdue && <p className="mt-1 text-sm font-medium text-warning-soft-foreground">Seharusnya mulai {t.startOverdue} hari lalu</p>}
            <TaskState task={t} delay={delay} />
            {t.quietDays && <p className="mt-1 text-xs text-caption-foreground">Belum ada update {t.quietDays} hari</p>}
        </>
    );
}

function TaskState({ task: t, delay }: { task: Task; delay?: Delay }) {
    if (t.reason) return <p className="mt-1 text-xs text-warning-soft-foreground">{`Blocked${t.blockedDays ? ` ${t.blockedDays} hari` : ''}: ${t.reason}`}</p>;
    if (t.returned) return <p className="mt-1 text-xs text-warning-soft-foreground">Revisi:  {t.returned}</p>;
    if (!t.waitingFor.length) return t.status === 'selesai' && !t.checked ? <p className="mt-1 text-xs text-caption-foreground">Belum di-review PM</p> : null;
    if (t.status === 'selesai') return <p className="mt-1 text-xs text-warning-soft-foreground">Perlu dicek lagi, {t.waitingFor.join(', ')} belum done</p>;
    return (
        <p className="mt-1 text-xs text-caption-foreground">
            Menunggu {t.waitingFor.join(', ')}
            {delay && <span className="text-warning-soft-foreground">, estimasi delay {delay.days} hari</span>}
        </p>
    );
}

export function NavPill({ href, active, children }: { href: string; active?: boolean; children: ReactNode }) {
    return (
        <Link
            href={href}
            aria-current={active ? 'page' : undefined}
            className={clsx(
                'inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-medium whitespace-nowrap transition-colors',
                active ? 'border-primary-soft-border bg-primary-soft text-primary-text' : 'border-border-control bg-secondary text-caption-foreground hover:bg-muted-hover hover:text-foreground',
            )}
        >
            {children}
        </Link>
    );
}

/** Membagikan lagi semua tugas yang belum dimulai. */
export function SuggestButton({ url, className }: { url: string; className?: string }) {
    return (
        <ConfirmButton className={className} method="post" url={`${url}/usulkan-pembagian`} title="Auto-assign task?" body="Task yang belum dimulai di-assign ulang berdasarkan role dan workload tim. PIC yang sudah Anda pilih akan diganti." confirm="Assign">
            <Users /> Auto-assign
        </ConfirmButton>
    );
}

export function NoTasks({ status }: { status: Project['status'] }) {
    return (
        <Empty icon={ListChecks} title="Belum ada task">
            {status === 'diajukan' ? 'Task bisa ditambahkan setelah Kepala ICT approve project ini.' : 'Task yang ditambahkan PM akan muncul di sini.'}
        </Empty>
    );
}

export function NoDocuments() {
    return (
        <Empty icon={FileText} title="Belum ada dokumen">
            Kontrak, gambar, dan report project akan terkumpul di sini.
        </Empty>
    );
}

export function NoLogs() {
    return (
        <Empty icon={History} title="Belum ada history">
            Request, approval, task, meeting, dan perubahan lain di project ini akan tercatat di sini.
        </Empty>
    );
}

/** Meeting baru diusulkan untuk besok, supaya jamnya tidak sudah lewat. */
export const tomorrow = (today: string) => fromDayNumber(dayNumber(today) + 1);

export function NoMeetings({ status }: { status: Project['status'] }) {
    return (
        <Empty icon={CalendarClock} title="Belum ada meeting terjadwal">
            {status === 'berjalan' || status === 'persiapan' ? 'Meeting project yang dijadwalkan akan muncul di sini dan di Calendar.' : 'Meeting hanya bisa dijadwalkan selama project planning atau in progress.'}
        </Empty>
    );
}

/** href: halaman meetingnya. names: tulis nama semua peserta, bukan hanya jumlahnya. */
export function MeetingItem({ meeting: m, href, today, names, children }: { meeting: CalendarEvent; href: string; today: string; names?: boolean; children?: ReactNode }) {
    const sameDay = m.start.slice(0, 10) === m.end.slice(0, 10);
    const link = m.location && /^https?:\/\//i.test(m.location);
    return (
        <li className={clsx('flex items-start gap-4 border-t border-border-faint px-5 py-3 sm:px-6', children && 'max-sm:flex-wrap max-sm:gap-y-1')}>
            <CalendarClock aria-hidden className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
            <div className="min-w-0 flex-1 text-xs text-caption-foreground">
                <Link href={href} className="text-sm font-medium text-foreground underline-offset-4 hover:text-primary-text hover:underline">
                    {m.title}
                </Link>
                <p className="tabular-nums">
                    {longDate(m.start)},{' '}
                    <span className={clsx(sameDay && 'whitespace-nowrap')}>
                        {time(m.start)}–{!sameDay && `${longDate(m.end)}, `}
                        {time(m.end)}
                    </span>
                </p>
                {m.location && (
                    <p className="break-words">
                        {link ? (
                            <a href={m.location} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-primary-text underline-offset-4 hover:underline">
                                Buka link meeting <ExternalLink aria-label="buka di tab baru" className="size-3.5 shrink-0" />
                            </a>
                        ) : (
                            m.location
                        )}
                    </p>
                )}
                {m.attendees.length > 0 && <p>{names ? `Peserta: ${m.attendees.join(', ')}` : `${m.attendees.length} peserta`}</p>}
            </div>
            {/* Di ponsel, label hari dan tombol turun ke baris sendiri supaya teksnya tidak terjepit. */}
            <div className={clsx('flex shrink-0 items-start gap-4', children && 'max-sm:w-full max-sm:items-center max-sm:pl-9')}>
                {m.past && <Badge tone={m.hasMinutes ? 'success' : 'neutral'}>{m.hasMinutes ? 'Ada MoM' : names ? 'Belum ada MoM' : 'Sudah lewat'}</Badge>}
                {!m.past && <Badge tone={m.start.slice(0, 10) <= today ? 'warning' : 'info'}>{m.start.slice(0, 10) <= today ? 'Hari ini' : dueIn(today, m.start)}</Badge>}
                {children}
            </div>
        </li>
    );
}

export function LogItem({ log: l }: { log: Log }) {
    return (
        <li className="flex gap-3 border-t border-border-faint px-5 py-3 sm:px-6">
            <Avatar name={l.user} />
            <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                    <p className="min-w-0 break-words">
                        <span className="font-semibold">{l.user}</span> {l.text}
                    </p>
                    <p className="text-xs text-caption-foreground tabular-nums">{dateTime(l.at)}</p>
                </div>
                {l.detail && <p className="mt-0.5 max-w-[70ch] text-xs break-words whitespace-pre-line text-caption-foreground">{l.detail}</p>}
            </div>
        </li>
    );
}

export function DocumentItem({ document: d, children }: { document: Document; children?: ReactNode }) {
    const Icon = d.mime ? fileIcon(d.mime) : Link2;
    return (
        <li className="flex items-center gap-4 border-t border-border-faint px-5 py-3 sm:px-6">
            <Icon aria-hidden className="size-5 shrink-0 text-muted-foreground" />
            <div className="min-w-0 flex-1">
                <a href={d.url} target="_blank" rel="noopener noreferrer" className="inline-flex max-w-full items-center gap-1.5 font-medium underline-offset-4 hover:underline">
                    <span className="truncate">{d.name}</span>
                    <ExternalLink aria-label="buka di tab baru" className="size-3.5 shrink-0" />
                </a>
                <p className="text-xs text-caption-foreground">
                    {d.kind}
                    {d.size !== null && `, ${fileSize(d.size)}`}, ditambahkan {d.adder}, {date(d.at)}
                </p>
            </div>
            {children}
        </li>
    );
}

/** answerUrl: hanya ada bila pengguna mengelola proyeknya, jadi boleh menandai feedback sudah ditindaklanjuti. */
export function FeedbackItem({ feedback: f, answerUrl }: { feedback: Feedback; answerUrl?: string }) {
    const [answering, setAnswering] = useState(false);
    return (
        <li className="flex gap-3 border-t border-border-faint px-5 py-4 sm:px-6">
            <Avatar name={f.author} />
            <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                    <p>
                        <span className="font-semibold">{f.author}</span>{' '}
                        <span className="text-xs text-caption-foreground">
                            {f.role}, {dateTime(f.at)}
                        </span>
                    </p>
                    {f.open && <Badge tone="warning">Belum di-follow up</Badge>}
                    {f.handledAt && <Badge tone="success">Sudah di-follow up</Badge>}
                </div>
                <p className="mt-0.5 max-w-[70ch] break-words whitespace-pre-line">{f.body}</p>
                {f.reply && (
                    <div className="mt-3 rounded-lg bg-secondary px-3.5 py-2.5">
                        <p className="text-xs text-caption-foreground">
                            Reply {f.handler}, {dateTime(f.handledAt!)}
                        </p>
                        <p className="mt-0.5 max-w-[70ch] break-words whitespace-pre-line">{f.reply}</p>
                    </div>
                )}
                {f.open && answerUrl && (
                    <Button className="mt-3" onClick={() => setAnswering(true)}>
                        Tandai sudah follow up
                    </Button>
                )}
            </div>
            {answering && <AnswerModal feedback={f} url={`${answerUrl}/${f.id}`} onClose={() => setAnswering(false)} />}
        </li>
    );
}

function AnswerModal({ feedback: f, url, onClose }: { feedback: Feedback; url: string; onClose: () => void }) {
    const form = useForm({ reply: '' });
    return (
        <Modal title="Tandai sudah follow up" onClose={onClose}>
            <form
                className="space-y-4"
                onSubmit={(e) => {
                    e.preventDefault();
                    form.patch(url, { preserveScroll: true, onSuccess: onClose });
                }}
            >
                <p className="break-words whitespace-pre-line text-secondary-foreground">
                    <span className="font-semibold text-foreground">{f.author}:</span> {f.body}
                </p>
                <Field label="Reply singkat" error={form.errors.reply} hint="Jelaskan apa yang sudah dilakukan. Reply tidak bisa di-edit setelah disimpan.">
                    {(p) => <textarea {...p} rows={3} required maxLength={500} value={form.data.reply} onChange={(e) => form.setData('reply', e.target.value)} />}
                </Field>
                <FormActions onCancel={onClose} busy={form.processing}>
                    Simpan reply
                </FormActions>
            </form>
        </Modal>
    );
}
