import { Head, Link, useForm } from '@inertiajs/react';
import { ArrowLeft, ClipboardList, ExternalLink, ListPlus, NotebookPen, Pencil, Trash2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { EventModal } from '../event-modal';
import { date, dateTime, longDate, time } from '../format';
import { FULL, GRID, NavPill, RIGHT, TaskLink, WIDE } from '../project-parts';
import { TaskModal } from '../task-modal';
import type { CalendarEvent, Member, Person, Task, TaskChoice } from '../types';
import { Avatar, Badge, Button, Card, ConfirmButton, Empty, Field, FormActions, Modal, PageHeader, taskStates } from '../ui';

/** revision: tanda isi notulen, dikirim balik saat menyimpan supaya tulisan orang lain tidak tertimpa. */
type FullMeeting = CalendarEvent & { minutes: string | null; revision: string | null; decisions: string[]; author: string | null; minutesAt: string | null };
type FollowUp = Task & { decision: string | null };
type Props = {
    project: { id: number; name: string; start: string; end: string; team: Member[] };
    meeting: FullMeeting;
    tasks: FollowUp[];
    phases: string[];
    others: TaskChoice[];
    people: Person[];
    canWrite: boolean;
    canManage: boolean;
};

/** Satu meeting proyek: /proyek/22/meeting/7. Keputusannya bisa langsung menjadi tugas. */
export default function MeetingPage({ project, meeting, tasks, phases, others, people, canWrite, canManage }: Props) {
    const [modal, setModal] = useState<'schedule' | 'minutes' | null>(null);
    const [decision, setDecision] = useState<string | null>(null);
    const close = () => setModal(null);
    return (
        <>
            <Head title={meeting.title} />
            <PageHeader
                title={meeting.title}
                actions={
                    <>
                        {meeting.canUpdate && (
                            <Button variant="outline" onClick={() => setModal('schedule')}>
                                <Pencil /> Ubah jadwal
                            </Button>
                        )}
                        {canWrite && (
                            <Button variant={meeting.hasMinutes ? 'outline' : 'primary'} onClick={() => setModal('minutes')}>
                                <NotebookPen /> {meeting.hasMinutes ? 'Ubah notulen' : 'Tulis notulen'}
                            </Button>
                        )}
                        {meeting.canDelete && (
                            <ConfirmButton icon aria-label="Hapus meeting" url={`/kalender/${meeting.id}`} title="Hapus meeting?" body={`"${meeting.title}" akan hilang dari proyek ini dan dari kalender semua peserta.`} confirm="Hapus meeting">
                                <Trash2 />
                            </ConfirmButton>
                        )}
                    </>
                }
            >
                {longDate(meeting.start)},{' '}
                <Link href={`/proyek/${project.id}`} className="text-primary-text underline-offset-4 hover:underline">
                    {project.name}
                </Link>
            </PageHeader>
            <nav aria-label="Navigasi meeting" className="mb-4 flex flex-wrap gap-2">
                <NavPill href={`/proyek/${project.id}/meeting`}>
                    <ArrowLeft aria-hidden className="size-3.5" /> Semua meeting proyek
                </NavPill>
            </nav>

            <div className={GRID}>
                <Card title="Notulen" note={meeting.minutesAt && `${meeting.author}, ${dateTime(meeting.minutesAt)}`} className={WIDE}>
                    {meeting.minutes ? (
                        <p className="max-w-[70ch] break-words whitespace-pre-line">{meeting.minutes}</p>
                    ) : (
                        <Empty icon={NotebookPen} title="Belum ada notulen">
                            {canWrite
                                ? 'Catat pembahasan dan keputusannya. Peserta akan diberi tahu.'
                                : meeting.past
                                  ? 'Manajer proyek atau Kepala Unit bisa menulisnya selama proyek berjalan.'
                                  : 'Notulen bisa ditulis setelah meeting dimulai.'}
                        </Empty>
                    )}
                </Card>
                <DetailCard meeting={meeting} />
                <Card title="Keputusan dan tindak lanjut" note={meeting.decisions.length > 0 && `${meeting.decisions.length} keputusan`} className={FULL} flush>
                    <Decisions meeting={meeting} tasks={tasks} onAssign={canManage ? setDecision : undefined} />
                </Card>
            </div>

            {modal === 'schedule' && <EventModal project={project} people={people} on={meeting} onClose={close} />}
            {modal === 'minutes' && <MinutesModal url={`/proyek/${project.id}/meeting/${meeting.id}/notulen`} meeting={meeting} onClose={close} />}
            {decision && <TaskModal project={project} members={project.team} phases={phases} others={others} from={{ eventId: meeting.id, decision }} onClose={() => setDecision(null)} />}
        </>
    );
}

function DetailCard({ meeting: m }: { meeting: FullMeeting }) {
    const sameDay = m.start.slice(0, 10) === m.end.slice(0, 10);
    const rows: [string, ReactNode][] = [
        ['Waktu', sameDay ? `${date(m.start)}, ${time(m.start)}–${time(m.end)}` : `${dateTime(m.start)} – ${dateTime(m.end)}`],
        [
            'Tempat',
            m.location && /^https?:\/\//i.test(m.location) ? (
                <a href={m.location} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-primary-text underline-offset-4 hover:underline">
                    Buka tautan rapat <ExternalLink aria-label="buka di tab baru" className="size-3.5 shrink-0" />
                </a>
            ) : (
                (m.location ?? 'Belum ditentukan')
            ),
        ],
        ['Penyelenggara', m.creator],
    ];
    return (
        <Card title="Jadwal dan peserta" className={RIGHT}>
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-2">
                {rows.map(([label, value]) => (
                    <div key={label} className="col-span-2 grid grid-cols-subgrid">
                        <dt className="text-caption-foreground">{label}</dt>
                        <dd className="break-words tabular-nums">{value}</dd>
                    </div>
                ))}
            </dl>
            <h3 className="mt-5 border-t border-border-faint pt-4 text-xs font-medium text-caption-foreground">{m.attendees.length ? `${m.attendees.length} peserta` : 'Belum ada peserta'}</h3>
            <ul className="mt-3 grid gap-x-4 gap-y-3 sm:grid-cols-2">
                {m.attendees.map((name) => (
                    <li key={name} className="flex min-w-0 items-center gap-2.5">
                        <Avatar name={name} />
                        <span className="min-w-0 truncate">{name}</span>
                    </li>
                ))}
            </ul>
        </Card>
    );
}

/** onAssign hanya ada bila pengguna boleh menambah tugas di proyek ini. */
function Decisions({ meeting, tasks, onAssign }: { meeting: FullMeeting; tasks: FollowUp[]; onAssign?: (decision: string) => void }) {
    // Tugas yang keputusannya sudah diubah atau dihapus dari notulen tetap ditampilkan di bawah.
    const others = tasks.filter((t) => !meeting.decisions.includes(t.decision ?? ''));
    if (!meeting.decisions.length && !others.length) {
        return (
            <Empty icon={ClipboardList} title="Belum ada keputusan">
                Keputusan yang ditulis di notulen muncul di sini, dan manajer proyek bisa menjadikannya tugas dengan penanggung jawab dan tenggat.
            </Empty>
        );
    }
    return (
        <ul>
            {meeting.decisions.map((d) => {
                const linked = tasks.filter((t) => t.decision === d);
                return (
                    <li key={d} className="grid gap-x-6 gap-y-2 border-t border-border-faint px-5 py-4 sm:px-6 md:grid-cols-2 md:items-center">
                        <p className="max-w-[70ch] font-medium break-words">{d}</p>
                        {linked.length ? (
                            <div className="space-y-2">
                                {linked.map((t) => (
                                    <FollowUpRow key={t.id} task={t} />
                                ))}
                            </div>
                        ) : (
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <span className="text-xs text-caption-foreground">{onAssign ? 'Belum menjadi tugas' : 'Belum menjadi tugas, dibuat oleh manajer proyek'}</span>
                                {onAssign && (
                                    <Button variant="outline" onClick={() => onAssign(d)}>
                                        <ListPlus /> Jadikan tugas
                                    </Button>
                                )}
                            </div>
                        )}
                    </li>
                );
            })}
            {others.map((t) => (
                <li key={t.id} className="grid gap-x-6 gap-y-2 border-t border-border-faint px-5 py-4 sm:px-6 md:grid-cols-2 md:items-center">
                    <p className="text-xs text-caption-foreground">Keputusannya sudah diubah di notulen</p>
                    <FollowUpRow task={t} />
                </li>
            ))}
        </ul>
    );
}

function FollowUpRow({ task: t }: { task: FollowUp }) {
    return (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <div className="min-w-0">
                <TaskLink task={t} />
                <p className="text-xs text-caption-foreground tabular-nums">
                    {t.assignee}, tenggat {date(t.due)}
                </p>
            </div>
            <Badge tone={taskStates[t.status].tone}>{taskStates[t.status].label}</Badge>
        </div>
    );
}

function MinutesModal({ url, meeting, onClose }: { url: string; meeting: FullMeeting; onClose: () => void }) {
    const form = useForm({ minutes: meeting.minutes ?? '', decisions: meeting.decisions.join('\n'), revision: meeting.revision });
    const errors = form.errors as Record<string, string>;
    // Kesalahan pada satu baris datang sebagai decisions.0, decisions.1, dan seterusnya.
    const line = Object.keys(errors).find((key) => key.startsWith('decisions'));
    form.transform((data) => ({
        ...data,
        decisions: data.decisions
            .split('\n')
            .map((d) => d.trim())
            .filter(Boolean),
    }));
    return (
        <Modal title={meeting.hasMinutes ? 'Ubah notulen' : 'Tulis notulen'} onClose={onClose}>
            <form
                className="space-y-4"
                onSubmit={(e) => {
                    e.preventDefault();
                    form.patch(url, { preserveScroll: true, onSuccess: onClose });
                }}
            >
                <Field label="Ringkasan pembahasan" error={errors.minutes}>
                    {(p) => <textarea {...p} rows={6} required maxLength={10000} placeholder="Apa yang dibahas dan kesimpulannya" value={form.data.minutes} onChange={(e) => form.setData('minutes', e.target.value)} />}
                </Field>
                <Field label="Keputusan (opsional), satu per baris" error={line && errors[line]} hint="Setiap keputusan bisa dijadikan tugas setelah notulen disimpan.">
                    {(p) => <textarea {...p} rows={4} placeholder={'Pesan baja dari pemasok kedua\nPercepat pengiriman panel atap'} value={form.data.decisions} onChange={(e) => form.setData('decisions', e.target.value)} />}
                </Field>
                <FormActions onCancel={onClose} busy={form.processing}>
                    Simpan notulen
                </FormActions>
            </form>
        </Modal>
    );
}
