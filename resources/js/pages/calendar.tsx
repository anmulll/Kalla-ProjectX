import { Head, Link, usePage } from '@inertiajs/react';
import clsx from 'clsx';
import { CalendarDays, ChevronLeft, ChevronRight, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { EventModal } from '../event-modal';
import { dayNumber, fromDayNumber, longDate, monthName, time } from '../format';
import { meetingUrl, taskUrl } from '../project-parts';
import type { CalendarEvent, Person, SharedProps, Task } from '../types';
import { Badge, Button, Card, ConfirmButton, Empty, LinkButton, Modal, PageHeader, type Tone } from '../ui';

type Props = { month: string; events: CalendarEvent[]; deadlines: Task[]; projects: { id: number; name: string }[]; canCreateGeneral: boolean; people: Person[] };
type Day = { date: string; events: CalendarEvent[]; deadlines: Task[] };

const KINDS: Record<'meeting' | 'event' | 'deadline', [Tone, string, string]> = {
    meeting: ['info', 'Meeting', 'bg-info-soft text-info-soft-foreground'],
    event: ['success', 'Event', 'bg-success-soft text-success-soft-foreground'],
    deadline: ['warning', 'Tenggat tugas', 'bg-warning-soft text-warning-soft-foreground'],
};

const shiftMonth = (month: string, step: number) => {
    const [y, m] = month.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1 + step, 1)).toISOString().slice(0, 7);
};

export default function Calendar({ month, events, deadlines, projects, canCreateGeneral, people }: Props) {
    const { today } = usePage<SharedProps>().props;
    const [open, setOpen] = useState<string | null>(null);
    const [editing, setEditing] = useState<string | CalendarEvent | null>(null);

    const first = dayNumber(`${month}-01`);
    const last = dayNumber(`${shiftMonth(month, 1)}-01`) - 1;
    const weekday = (n: number) => (n + 3) % 7; // 0 = Senin, karena 1 Januari 1970 hari Kamis
    const days: Day[] = [];
    for (let n = first - weekday(first); n <= last + 6 - weekday(last); n++) {
        const date = fromDayNumber(n);
        days.push({
            date,
            events: events.filter((e) => e.start.slice(0, 10) <= date && e.end.slice(0, 10) >= date),
            deadlines: deadlines.filter((t) => t.due === date),
        });
    }
    const busy = days.filter((d) => d.date.startsWith(month) && d.events.length + d.deadlines.length > 0);
    const opened = days.find((d) => d.date === open);
    const edit = (what: string | CalendarEvent) => {
        setOpen(null);
        setEditing(what);
    };
    const canAdd = canCreateGeneral || projects.length > 0;

    return (
        <>
            <Head title="Kalender" />
            <PageHeader
                title="Kalender"
                actions={
                    canAdd && (
                        <Button variant="primary" onClick={() => setEditing(today.startsWith(month) ? today : `${month}-01`)}>
                            <Plus /> Tambah acara
                        </Button>
                    )
                }
            >
                Meeting, event, dan tenggat tugas
            </PageHeader>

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
                <div className="flex flex-wrap gap-2 px-5 pb-4 sm:px-6">
                    {Object.values(KINDS).map(([tone, label]) => (
                        <Badge key={label} tone={tone}>
                            {label}
                        </Badge>
                    ))}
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
                            const items = [
                                ...d.events.map((e) => ({ key: `e${e.id}`, kind: e.type, text: e.start.startsWith(d.date) ? `${time(e.start)} ${e.title}` : e.title })),
                                ...d.deadlines.map((t) => ({ key: `t${t.id}`, kind: 'deadline' as const, text: t.title })),
                            ];
                            const isToday = d.date === today;
                            return (
                                <button
                                    key={d.date}
                                    type="button"
                                    onClick={() => setOpen(d.date)}
                                    aria-label={`${longDate(d.date)}, ${items.length ? `${items.length} kegiatan` : 'tidak ada kegiatan'}`}
                                    aria-current={isToday ? 'date' : undefined}
                                    className={clsx(
                                        'flex min-h-28 min-w-0 flex-col items-stretch gap-1 border-border-faint p-2 text-left transition-colors hover:bg-muted-hover focus-visible:-outline-offset-2',
                                        i % 7 && 'border-l',
                                        i > 6 && 'border-t',
                                    )}
                                >
                                    <span className={clsx('flex size-6 items-center justify-center rounded-full text-xs tabular-nums', isToday ? 'bg-accent font-bold text-accent-foreground' : d.date.startsWith(month) ? 'font-medium' : 'text-caption-foreground')}>
                                        {Number(d.date.slice(8))}
                                    </span>
                                    {items.slice(0, items.length > 3 ? 2 : 3).map((item) => (
                                        <span key={item.key} className={clsx('truncate rounded-sm px-1.5 py-0.5 text-xs', KINDS[item.kind][2])}>
                                            {item.text}
                                        </span>
                                    ))}
                                    {items.length > 3 && <span className="px-1.5 text-xs text-caption-foreground">+{items.length - 2} lagi</span>}
                                </button>
                            );
                        })}
                    </div>
                </div>

                <div className="md:hidden">
                    {busy.length ? (
                        busy.map((d) => (
                            <section key={d.date} className="border-t border-border-faint px-5 py-4">
                                <h3 className={clsx('mb-2 text-sm font-semibold', d.date === today && 'text-accent-text')}>
                                    {longDate(d.date)}
                                    {d.date === today && ' (hari ini)'}
                                </h3>
                                <DayItems day={d} onEdit={setEditing} />
                            </section>
                        ))
                    ) : (
                        <Empty icon={CalendarDays} title="Bulan ini masih kosong">
                            Belum ada meeting, event, atau tenggat tugas.
                        </Empty>
                    )}
                </div>
            </Card>

            {opened && (
                <Modal title={longDate(opened.date)} onClose={() => setOpen(null)}>
                    {opened.events.length + opened.deadlines.length ? <DayItems day={opened} onEdit={edit} /> : <p className="text-caption-foreground">Tidak ada kegiatan di hari ini.</p>}
                    {canAdd && (
                        <Button
                            variant="outline"
                            className="mt-5"
                            onClick={() => edit(opened.date)}
                        >
                            <Plus /> Tambah acara
                        </Button>
                    )}
                </Modal>
            )}
            {editing && <EventModal on={editing} projects={projects} people={people} canCreateGeneral={canCreateGeneral} onClose={() => setEditing(null)} />}
        </>
    );
}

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
                        <Button variant="ghost" icon className="-mr-2" aria-label={`Ubah ${e.title}`} onClick={() => onEdit(e)}>
                            <Pencil />
                        </Button>
                    )}
                    {e.canDelete && (
                        <ConfirmButton variant="ghost" icon aria-label={`Hapus ${e.title}`} url={`/kalender/${e.id}`} title="Hapus acara?" body={`"${e.title}" akan hilang dari kalender semua peserta.`} confirm="Hapus acara">
                            <Trash2 />
                        </ConfirmButton>
                    )}
                </li>
            ))}
            {day.deadlines.map((t) => (
                <li key={`t${t.id}`}>
                    <Badge tone="warning">Tenggat tugas</Badge>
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
