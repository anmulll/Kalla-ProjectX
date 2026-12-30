import { useForm, usePage } from '@inertiajs/react';
import { CalendarOff } from 'lucide-react';
import { useRef } from 'react';
import { longDate } from './format';
import type { CalendarEvent, Person, Project, SharedProps } from './types';
import { CheckList, Field, FormActions, Modal } from './ui';

const ms = (at: string) => Date.parse(`${at}Z`);

/** "Lama 1 jam 30 menit", atau tanpa tulisan bila waktunya belum lengkap atau terbalik. */
function lasts(length: number) {
    if (!(length > 0)) return undefined;
    const minutes = Math.round(length / 60000);
    const parts = [
        [Math.floor(minutes / 1440), 'hari'],
        [Math.floor(minutes / 60) % 24, 'jam'],
        [minutes % 60, 'menit'],
    ] as const;
    return `Durasi ${parts.flatMap(([n, unit]) => (n ? `${n} ${unit}` : [])).join(' ')}`;
}

/** on: hari untuk acara baru, atau acara yang diubah. */
type Props = { on: string | CalendarEvent; people: Person[]; onClose: () => void } & ({ project: Pick<Project, 'id' | 'team'> } | { project?: undefined; projects: { id: number; name: string; team: number[] }[]; canCreateGeneral: boolean });

/** Formulir acara di Kalender. Dengan project, menjadi formulir meeting proyek itu dan timnya langsung dipilih sebagai peserta. */
export function EventModal({ on, people, onClose, ...props }: Props) {
    const event = typeof on === 'object' ? on : null;
    const invited = event?.attendeeIds ?? props.project?.team.map((m) => m.id) ?? [];
    const form = useForm({
        type: 'meeting',
        title: event?.title ?? '',
        project_id: String(props.project?.id ?? ''),
        starts_at: event?.start.replace(' ', 'T') ?? `${on}T09:00`,
        ends_at: event?.end.replace(' ', 'T') ?? `${on}T10:00`,
        location: event?.location ?? '',
        attendees: invited,
    });
    const { data, setData, errors } = form;
    const teamOf = (id: string) => (props.project ? [] : (props.projects.find((p) => String(p.id) === id)?.team ?? []));
    // Yang sudah dipilih, atau tim proyek yang baru dipilih, ditulis lebih dulu supaya langsung terlihat.
    const first = data.project_id && !event && !props.project ? teamOf(data.project_id) : invited;
    const invitees = [...people.filter((p) => first.includes(p.id)), ...people.filter((p) => !first.includes(p.id))];
    // Tim proyek sebelumnya dilepas; yang dicentang sendiri tetap.
    const changeProject = (project_id: string) => {
        const before = teamOf(data.project_id);
        setData({ ...data, project_id, attendees: [...new Set([...data.attendees.filter((id) => !before.includes(id)), ...teamOf(project_id)])] });
    };
    // Hanya memberi tahu: meeting di hari libur kadang memang disengaja.
    const [from, to] = [data.starts_at.slice(0, 10), data.ends_at.slice(0, 10)];
    const holidays = Object.entries(usePage<SharedProps>().props.holidays).filter(([day]) => day === from || (day > from && day <= to));
    // Waktu selesai ikut bergeser saat waktu mulai diubah, sehingga lama acara tetap.
    const length = useRef(ms(data.ends_at) - ms(data.starts_at));
    const changeStart = (starts_at: string) => {
        // Isian yang belum lengkap atau tahunnya salah ketik tidak menggeser waktu selesai.
        const end = new Date(ms(starts_at) + length.current);
        setData({ ...data, starts_at, ends_at: Number.isNaN(end.getTime()) ? data.ends_at : end.toISOString().slice(0, 16) });
    };
    const changeEnd = (ends_at: string) => {
        if (ends_at > data.starts_at && data.starts_at) length.current = ms(ends_at) - ms(data.starts_at);
        setData('ends_at', ends_at);
    };
    const [title, submit] = event ? [props.project ? 'Edit meeting' : 'Edit event', 'Simpan perubahan'] : props.project ? ['Jadwalkan meeting', 'Jadwalkan meeting'] : ['Tambah event', 'Tambah event'];
    return (
        <Modal wide title={title} onClose={onClose}>
            <form
                className="space-y-4"
                onSubmit={(e) => {
                    e.preventDefault();
                    const options = { preserveScroll: true, onSuccess: onClose };
                    if (event) form.patch(`/kalender/${event.id}`, options);
                    else form.post('/kalender', options);
                }}
            >
                <Field label="Judul" error={errors.title}>
                    {(p) => <input {...p} required maxLength={255} value={data.title} onChange={(e) => setData('title', e.target.value)} />}
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                    {!event && !props.project && (
                        <>
                            <Field label="Tipe" error={errors.type}>
                                {(p) => (
                                    <select {...p} value={data.type} onChange={(e) => setData('type', e.target.value)}>
                                        <option value="meeting">Meeting</option>
                                        <option value="event">Event</option>
                                    </select>
                                )}
                            </Field>
                            <Field label="Project" error={errors.project_id}>
                                {(p) => (
                                    <select {...p} required={!props.canCreateGeneral} value={data.project_id} onChange={(e) => changeProject(e.target.value)}>
                                        <option value="">{props.canCreateGeneral ? 'General, bukan project' : 'Pilih project'}</option>
                                        {props.projects.map((project) => (
                                            <option key={project.id} value={project.id}>
                                                {project.name}
                                            </option>
                                        ))}
                                    </select>
                                )}
                            </Field>
                        </>
                    )}
                    <Field label="Mulai" error={errors.starts_at} hint={data.starts_at ? longDate(data.starts_at.slice(0, 10)) : undefined}>
                        {(p) => <input {...p} type="datetime-local" required value={data.starts_at} onChange={(e) => changeStart(e.target.value)} />}
                    </Field>
                    <Field label="Selesai" error={errors.ends_at} hint={lasts(ms(data.ends_at) - ms(data.starts_at))}>
                        {(p) => <input {...p} type="datetime-local" required value={data.ends_at} onChange={(e) => changeEnd(e.target.value)} />}
                    </Field>
                </div>
                {/* Wadahnya selalu ada supaya pembaca layar mengumumkan isinya saat muncul. */}
                <div role="status" className="empty:mb-0!">
                    {holidays.length > 0 && (
                        <p className="flex items-start gap-2.5 rounded-md bg-warning-soft px-3 py-2.5 text-warning-soft-foreground">
                            <CalendarOff aria-hidden className="mt-0.5 size-4 shrink-0" />
                            <span>
                                Libur nasional: {holidays.map(([day, name]) => `${longDate(day)} (${name})`).join(', ')}. Tetap bisa disimpan.
                            </span>
                        </p>
                    )}
                </div>
                <Field label="Lokasi atau link meeting (opsional)" error={errors.location}>
                    {(p) => <input {...p} maxLength={255} placeholder="Misalnya Meeting room lantai 2" value={data.location} onChange={(e) => setData('location', e.target.value)} />}
                </Field>
                <CheckList legend="Peserta" options={invitees.map((p) => [p.id, p.name, p.role])} value={data.attendees} onChange={(v) => setData('attendees', v)} />
                <FormActions onCancel={onClose} busy={form.processing}>
                    {submit}
                </FormActions>
            </form>
        </Modal>
    );
}
