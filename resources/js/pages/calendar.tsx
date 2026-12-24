import { Head, Link, useForm, usePage } from '@inertiajs/react';
import clsx from 'clsx';
import { CalendarDays, ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { dayNumber, fromDayNumber, longDate, monthName, time } from '../format';
import type { CalendarEvent, Person, SharedProps, Task } from '../types';
import { Badge, Button, Card, ConfirmButton, Empty, Field, FormActions, LinkButton, Modal, PageHeader, type Tone } from '../ui';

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
    const [adding, setAdding] = useState<string | null>(null);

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
    const canAdd = canCreateGeneral || projects.length > 0;

    return (
        <>
            <Head title="Kalender" />
            <PageHeader
                title="Kalender"
                actions={
                    canAdd && (
                        <Button variant="primary" onClick={() => setAdding(today.startsWith(month) ? today : `${month}-01`)}>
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
                                <DayItems day={d} />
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
                    {opened.events.length + opened.deadlines.length ? <DayItems day={opened} /> : <p className="text-caption-foreground">Tidak ada kegiatan di hari ini.</p>}
                    {canAdd && (
                        <Button
                            variant="outline"
                            className="mt-5"
                            onClick={() => {
                                setOpen(null);
                                setAdding(opened.date);
                            }}
                        >
                            <Plus /> Tambah acara
                        </Button>
                    )}
                </Modal>
            )}
            {adding && <EventModal day={adding} projects={projects} people={people} canCreateGeneral={canCreateGeneral} onClose={() => setAdding(null)} />}
        </>
    );
}

function DayItems({ day }: { day: Day }) {
    return (
        <ul className="space-y-4">
            {day.events.map((e) => (
                <li key={`e${e.id}`} className="flex items-start gap-3">
                    <div className="min-w-0 flex-1">
                        <Badge tone={KINDS[e.type][0]}>{KINDS[e.type][1]}</Badge>
                        <p className="mt-1.5 font-semibold">{e.title}</p>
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
                    <p className="mt-1.5 font-semibold">{t.title}</p>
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

function EventModal({ day, projects, people, canCreateGeneral, onClose }: { day: string; projects: Props['projects']; people: Person[]; canCreateGeneral: boolean; onClose: () => void }) {
    const form = useForm({ type: 'meeting', title: '', project_id: '', starts_at: `${day}T09:00`, ends_at: `${day}T10:00`, location: '', attendees: [] as number[] });
    const { data, setData, errors } = form;
    const changeStart = (starts_at: string) => {
        // Waktu selesai ikut bergeser satu jam setelah mulai bila jadi lebih awal.
        const ends_at = starts_at && data.ends_at <= starts_at ? new Date(Date.parse(`${starts_at}Z`) + 3_600_000).toISOString().slice(0, 16) : data.ends_at;
        setData({ ...data, starts_at, ends_at });
    };
    return (
        <Modal title="Tambah acara" onClose={onClose}>
            <form
                className="space-y-4"
                onSubmit={(e) => {
                    e.preventDefault();
                    form.post('/kalender', { preserveScroll: true, onSuccess: onClose });
                }}
            >
                <Field label="Judul" error={errors.title}>
                    {(p) => <input {...p} required maxLength={255} value={data.title} onChange={(e) => setData('title', e.target.value)} />}
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Jenis" error={errors.type}>
                        {(p) => (
                            <select {...p} value={data.type} onChange={(e) => setData('type', e.target.value)}>
                                <option value="meeting">Meeting</option>
                                <option value="event">Event</option>
                            </select>
                        )}
                    </Field>
                    <Field label="Proyek" error={errors.project_id}>
                        {(p) => (
                            <select {...p} required={!canCreateGeneral} value={data.project_id} onChange={(e) => setData('project_id', e.target.value)}>
                                <option value="">{canCreateGeneral ? 'Umum, bukan proyek' : 'Pilih proyek'}</option>
                                {projects.map((project) => (
                                    <option key={project.id} value={project.id}>
                                        {project.name}
                                    </option>
                                ))}
                            </select>
                        )}
                    </Field>
                    <Field label="Mulai" error={errors.starts_at}>
                        {(p) => <input {...p} type="datetime-local" required value={data.starts_at} onChange={(e) => changeStart(e.target.value)} />}
                    </Field>
                    <Field label="Selesai" error={errors.ends_at}>
                        {(p) => <input {...p} type="datetime-local" required value={data.ends_at} onChange={(e) => setData('ends_at', e.target.value)} />}
                    </Field>
                </div>
                <Field label="Lokasi atau tautan rapat" error={errors.location}>
                    {(p) => <input {...p} maxLength={255} value={data.location} onChange={(e) => setData('location', e.target.value)} />}
                </Field>
                <fieldset>
                    <legend className="mb-1.5 text-xs font-medium text-caption-foreground">Peserta{data.attendees.length > 0 && `, ${data.attendees.length} dipilih`}</legend>
                    <div className="max-h-44 overflow-y-auto rounded-lg border border-input bg-field p-1.5">
                        {people.map((person) => (
                            <label key={person.id} className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 hover:bg-muted-hover">
                                <input
                                    type="checkbox"
                                    className="size-4 accent-primary"
                                    checked={data.attendees.includes(person.id)}
                                    onChange={(e) => setData('attendees', e.target.checked ? [...data.attendees, person.id] : data.attendees.filter((id) => id !== person.id))}
                                />
                                <span className="min-w-0 flex-1 truncate">{person.name}</span>
                                <span className="text-xs text-caption-foreground">{person.role}</span>
                            </label>
                        ))}
                    </div>
                </fieldset>
                <FormActions onCancel={onClose} busy={form.processing}>
                    Tambah acara
                </FormActions>
            </form>
        </Modal>
    );
}
