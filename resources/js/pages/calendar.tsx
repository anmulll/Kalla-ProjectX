import { Head, Link, usePage } from '@inertiajs/react';
import clsx from 'clsx';
import { CalendarDays, ChevronLeft, ChevronRight, Pencil, Plus, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { EventModal } from '../event-modal';
import { dayNumber, dueIn, fromDayNumber, longDate, monthName, shortMonth, time } from '../format';
import { meetingUrl, taskUrl } from '../project-parts';
import type { CalendarEvent, Person, SharedProps, Task } from '../types';
import { Badge, Button, Card, ConfirmButton, Empty, LinkButton, PageHeader, Pill, type Tone } from '../ui';

type Props = { month: string; events: CalendarEvent[]; deadlines: Task[]; projects: { id: number; name: string; team: number[] }[]; canCreateGeneral: boolean; people: Person[] };
/** Banyaknya acara mendatang di samping kalender. */
const NEXT = 6;

type Day = { date: string; holiday?: string; events: CalendarEvent[]; deadlines: Task[] };

type Kind = 'meeting' | 'event' | 'deadline';
const KINDS: Record<Kind, [Tone, string, string, string]> = {
    meeting: ['info', 'Meeting', 'bg-info-soft text-info-soft-foreground', 'bg-chart-3'],
    event: ['success', 'Event', 'bg-success-soft text-success-soft-foreground', 'bg-primary-icon'],
    deadline: ['warning', 'Deadline task', 'bg-warning-soft text-warning-soft-foreground', 'bg-accent'],
};

const shiftMonth = (month: string, step: number) => {
    const [y, m] = month.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1 + step, 1)).toISOString().slice(0, 7);
};

export default function Calendar({ month, events: allEvents, deadlines: allDeadlines, projects, canCreateGeneral, people }: Props) {
    const { today, holidays } = usePage<SharedProps>().props;
    const [picked, setPicked] = useState<string | null>(null);
    const [kind, setKind] = useState<Kind | null>(null);
    const agenda = useRef<HTMLDivElement>(null);
    const [past, setPast] = useState(false);
    const events = allEvents.filter((e) => !kind || e.type === kind);
    const deadlines = allDeadlines.filter(() => !kind || kind === 'deadline');
    const [editing, setEditing] = useState<string | CalendarEvent | null>(null);

    const first = dayNumber(`${month}-01`);
    const last = dayNumber(`${shiftMonth(month, 1)}-01`) - 1;
    const weekday = (n: number) => (n + 3) % 7; // 0 = Senin, karena 1 Januari 1970 hari Kamis
    const days: Day[] = [];
    for (let n = first - weekday(first); n <= last + 6 - weekday(last); n++) {
        const date = fromDayNumber(n);
        days.push({
            date,
            holiday: holidays[date],
            events: events.filter((e) => e.start.slice(0, 10) <= date && e.end.slice(0, 10) >= date),
            deadlines: deadlines.filter((t) => t.due === date),
        });
    }
    const busy = days.filter((d) => d.date.startsWith(month) && (d.events.length + d.deadlines.length > 0 || (d.holiday && !kind)));
    // Di ponsel daftarnya mulai dari hari ini; hari yang sudah lewat dibuka bila diminta.
    const earlier = today.startsWith(month) ? busy.filter((d) => d.date < today).length : 0;
    const listed = past ? busy : busy.slice(earlier);
    // Hari yang dipilih. Setelah pindah bulan, kembali ke hari ini atau hari pertama yang ada isinya.
    const opened = days.find((d) => d.date === picked) ?? days.find((d) => d.date === today && today.startsWith(month)) ?? busy[0] ?? days.find((d) => d.date === `${month}-01`)!;
    const next = days
        .filter((d) => d.date >= today && d.date !== opened.date)
        .flatMap((d) => [
            ...d.events.filter((e) => e.start.startsWith(d.date)).map((e) => ({ key: `e${e.id}`, date: d.date, kind: e.type as Kind, title: e.title, note: [time(e.start), e.project?.name ?? e.location].filter(Boolean).join(', ') })),
            ...d.deadlines.map((t) => ({ key: `t${t.id}`, date: d.date, kind: 'deadline' as Kind, title: t.title, note: `${t.assignee}, ${t.project}` })),
        ])
        .slice(0, NEXT);
    const open = (date: string) => {
        setPicked(date);
        // Di layar sempit agendanya ada di bawah kalender.
        requestAnimationFrame(() => agenda.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
    };
    const canAdd = canCreateGeneral || projects.length > 0;

    return (
        <>
            <Head title="Calendar" />
            <PageHeader
                title="Calendar"
                actions={
                    canAdd && (
                        <Button variant="primary" onClick={() => setEditing(today.startsWith(month) ? today : `${month}-01`)}>
                            <Plus /> Tambah event
                        </Button>
                    )
                }
            >
                Meeting, event, dan deadline task
            </PageHeader>

            <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_21rem]">
                <Card
                    title={monthName(`${month}-01`)}
                    flush
                    action={
                        <div className="flex gap-2">
                            <LinkButton icon href={`/kalender?bulan=${shiftMonth(month, -1)}`} preserveScroll aria-label="Bulan sebelumnya">
                                <ChevronLeft />
                            </LinkButton>
                            <LinkButton href="/kalender" preserveScroll>
                                Hari ini
                            </LinkButton>
                            <LinkButton icon href={`/kalender?bulan=${shiftMonth(month, 1)}`} preserveScroll aria-label="Bulan berikutnya">
                                <ChevronRight />
                            </LinkButton>
                        </div>
                    }
                >
                    <div role="group" aria-label="Filter per tipe" className="flex flex-wrap gap-2 px-5 pb-4 sm:px-6">
                        {(Object.keys(KINDS) as Kind[]).map((id) => {
                            const count = id === 'deadline' ? allDeadlines.filter((t) => t.due.startsWith(month)).length : allEvents.filter((e) => e.type === id && e.start.slice(0, 7) <= month && e.end.slice(0, 7) >= month).length;
                            return (
                                <Pill key={id} on={kind === id} dot={KINDS[id][3]} count={count} disabled={!count && kind !== id} onClick={() => setKind(kind === id ? null : id)}>
                                    {KINDS[id][1]}
                                </Pill>
                            );
                        })}
                    </div>

                    <div className="hidden md:block">
                        <div aria-hidden className="grid grid-cols-7 border-y text-xs font-medium text-caption-foreground">
                            {['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'].map((d) => (
                                <span key={d} className="px-2.5 py-2">
                                    {d}
                                </span>
                            ))}
                        </div>
                        <div className="grid grid-cols-7">
                            {days.map((d, i) => {
                                const items = [...d.events.map((e) => ({ key: `e${e.id}`, kind: e.type, text: e.start.startsWith(d.date) ? `${time(e.start)} ${e.title}` : e.title })), ...d.deadlines.map((t) => ({ key: `t${t.id}`, kind: 'deadline' as const, text: t.title }))];
                                const isToday = d.date === today;
                                return (
                                    <button
                                        key={d.date}
                                        type="button"
                                        aria-pressed={d.date === opened.date}
                                        onClick={() => open(d.date)}
                                        aria-label={`${longDate(d.date)}, ${d.holiday ? `libur nasional ${d.holiday}, ` : ''}${items.length ? `${items.length} agenda` : 'tidak ada agenda'}`}
                                        aria-current={isToday ? 'date' : undefined}
                                        className={clsx(
                                            'flex min-h-28 xl:min-h-36 min-w-0 flex-col items-stretch gap-1 border-border-faint p-2 text-left transition-colors hover:bg-muted-hover focus-visible:-outline-offset-2',
                                            i % 7 && 'border-l',
                                            i > 6 && 'border-t',
                                            d.date === opened.date && 'bg-secondary ring-1 ring-primary-icon ring-inset',
                                        )}
                                    >
                                        <span className={clsx('flex size-6 items-center justify-center rounded-full text-xs tabular-nums', isToday ? 'bg-accent font-bold text-accent-foreground' : d.holiday ? 'font-semibold text-destructive-text' : d.date.startsWith(month) ? 'font-medium' : 'text-caption-foreground')}>
                                            {Number(d.date.slice(8))}
                                        </span>
                                        {d.holiday && <span className="line-clamp-2 px-1.5 text-xs text-destructive-text">{d.holiday}</span>}
                                        {items.slice(0, items.length > 3 ? 2 : 3).map((item) => (
                                            // Jarak dan pemotongan dipisah: kalau satu elemen, baris ketiga mengintip di jarak bawahnya.
                                            <span key={item.key} title={item.text} className={clsx('rounded-sm px-1.5 py-0.5 text-xs', KINDS[item.kind][2])}>
                                                <span className="line-clamp-2 break-words">{item.text}</span>
                                            </span>
                                        ))}
                                        {items.length > 3 && <span className="px-1.5 text-xs text-caption-foreground">+{items.length - 2} lagi</span>}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    <div className="md:hidden">
                        {earlier > 0 && (
                            <Button variant="ghost" aria-expanded={past} className="w-full text-xs" onClick={() => setPast(!past)}>
                                {past ? 'Sembunyikan' : 'Tampilkan'} {earlier} hari yang sudah lewat
                            </Button>
                        )}
                        {listed.length ? (
                            listed.map((d) => (
                                <section key={d.date} className="border-t border-border-faint px-5 py-4">
                                    <h3 className={clsx('mb-2 text-sm font-semibold', d.date === today && 'text-accent-text')}>
                                        {longDate(d.date)}
                                        {d.date === today && ' (hari ini)'}
                                    </h3>
                                    <Holiday name={d.holiday} />
                                    <DayItems day={d} onEdit={setEditing} />
                                </section>
                            ))
                        ) : busy.length ? (
                            <p className="border-t border-border-faint px-5 py-4 text-caption-foreground">Tidak ada agenda lagi bulan ini.</p>
                        ) : (
                            <Empty icon={CalendarDays} title="Bulan ini masih kosong">
                                Belum ada meeting, event, atau deadline task.
                            </Empty>
                        )}
                    </div>
                </Card>

                <div ref={agenda} className="scroll-m-4 space-y-4 max-md:hidden xl:sticky xl:top-4">
                    <Card
                        title={longDate(opened.date)}
                        footer={
                            canAdd && (
                                <Button variant="outline" onClick={() => setEditing(opened.date)}>
                                    <Plus /> Tambah event
                                </Button>
                            )
                        }
                    >
                        <div aria-live="polite" className="max-h-[28rem] overflow-y-auto">
                            <Holiday name={opened.holiday} />
                            {opened.events.length + opened.deadlines.length ? <DayItems day={opened} onEdit={setEditing} /> : <p className="text-caption-foreground">Tidak ada agenda di hari ini.</p>}
                        </div>
                    </Card>
                    {next.length > 0 && (
                        <Card title="Berikutnya" flush>
                            <ul>
                                {next.map((n) => (
                                    <li key={n.key} className="border-t border-border-faint">
                                        <button type="button" onClick={() => open(n.date)} className="flex w-full items-center gap-4 px-5 py-2.5 text-left transition-colors hover:bg-muted-hover focus-visible:-outline-offset-2 sm:px-6">
                                            <span className="w-8 shrink-0 text-center">
                                                <span className="block font-semibold tabular-nums">{Number(n.date.slice(8))}</span>
                                                <span className="block text-xs text-caption-foreground">{shortMonth(n.date)}</span>
                                            </span>
                                            <span className="min-w-0 flex-1 text-xs text-caption-foreground">
                                                <span className="block truncate text-sm font-medium text-foreground">{n.title}</span>
                                                <span className="block truncate">{n.note}</span>
                                                <span className="flex items-center gap-1.5">
                                                    <span aria-hidden className={clsx('size-1.5 rounded-full', KINDS[n.kind][3])} />
                                                    {KINDS[n.kind][1]}, {dueIn(today, n.date).toLowerCase()}
                                                </span>
                                            </span>
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        </Card>
                    )}
                </div>
            </div>

            {editing && <EventModal on={editing} projects={projects} people={people} canCreateGeneral={canCreateGeneral} onClose={() => setEditing(null)} />}
        </>
    );
}

const Holiday = ({ name }: { name?: string }) => name && <p className="mb-3 font-medium text-destructive-text">Libur nasional: {name}</p>;

function DayItems({ day, onEdit }: { day: Day; onEdit: (event: CalendarEvent) => void }) {
    return (
        <ul className="space-y-4">
            {day.events.map((e) => (
                <li key={`e${e.id}`} className="flex items-start gap-3">
                    <div className="min-w-0 flex-1">
                        <Badge tone={KINDS[e.type][0]}>{KINDS[e.type][1]}</Badge>
                        {e.type === 'meeting' && e.project ? (
                            <Link href={meetingUrl(e.project.id, e.id)} className="mt-1.5 block w-fit font-semibold underline-offset-4 hover:underline">
                                {e.title}
                            </Link>
                        ) : (
                            <p className="mt-1.5 font-semibold">{e.title}</p>
                        )}
                        <p className="text-caption-foreground tabular-nums">
                            {e.start.slice(0, 10) === e.end.slice(0, 10) ? `${time(e.start)}–${time(e.end)}` : `${longDate(e.start)} ${time(e.start)} – ${longDate(e.end)} ${time(e.end)}`}
                            {e.location && `, ${e.location}`}
                        </p>
                        {e.project && (
                            <Link href={`/proyek/${e.project.id}`} className="text-primary-text underline-offset-4 hover:underline">
                                {e.project.name}
                            </Link>
                        )}
                        {e.attendees.length > 0 && <p className="mt-1 text-xs text-caption-foreground">Peserta: {e.attendees.join(', ')}</p>}
                    </div>
                    {e.canUpdate && (
                        <Button variant="ghost" icon className="-mr-2" aria-label={`Edit ${e.title}`} onClick={() => onEdit(e)}>
                            <Pencil />
                        </Button>
                    )}
                    {e.canDelete && (
                        <ConfirmButton variant="ghost" icon aria-label={`Hapus ${e.title}`} url={`/kalender/${e.id}`} title="Hapus event?" body={`"${e.title}" akan hilang dari calendar semua peserta.`} confirm="Hapus event">
                            <Trash2 />
                        </ConfirmButton>
                    )}
                </li>
            ))}
            {day.deadlines.map((t) => (
                <li key={`t${t.id}`}>
                    <Badge tone="warning">Deadline task</Badge>
                    <Link href={taskUrl(t)} className="mt-1.5 block w-fit font-semibold underline-offset-4 hover:underline">
                        {t.title}
                    </Link>
                    <p className="text-caption-foreground">
                        {t.assignee},{' '}
                        <Link href={`/proyek/${t.projectId}`} className="text-primary-text underline-offset-4 hover:underline">
                            {t.project}
                        </Link>
                    </p>
                </li>
            ))}
        </ul>
    );
}
