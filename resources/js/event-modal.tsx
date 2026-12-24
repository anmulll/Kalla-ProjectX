import { useForm } from '@inertiajs/react';
import { useRef } from 'react';
import type { CalendarEvent, Person, Project } from './types';
import { Field, FormActions, Modal } from './ui';

const ms = (at: string) => Date.parse(`${at}Z`);

/** on: hari untuk acara baru, atau acara yang diubah. */
type Props = { on: string | CalendarEvent; people: Person[]; onClose: () => void } & ({ project: Pick<Project, 'id' | 'team'> } | { project?: undefined; projects: { id: number; name: string }[]; canCreateGeneral: boolean });

/** Formulir acara di Kalender. Dengan project, menjadi formulir meeting proyek itu dan timnya langsung dipilih sebagai peserta. */
export function EventModal({ on, people, onClose, ...props }: Props) {
    const event = typeof on === 'object' ? on : null;
    const invited = event?.attendeeIds ?? props.project?.team.map((m) => m.id) ?? [];
    // Yang sudah dipilih ditulis lebih dulu supaya langsung terlihat.
    const invitees = [...people.filter((p) => invited.includes(p.id)), ...people.filter((p) => !invited.includes(p.id))];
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
    const [title, submit] = event ? [props.project ? 'Ubah meeting' : 'Ubah acara', 'Simpan perubahan'] : props.project ? ['Jadwalkan meeting', 'Jadwalkan meeting'] : ['Tambah acara', 'Tambah acara'];
    return (
        <Modal title={title} onClose={onClose}>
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
                                    <select {...p} required={!props.canCreateGeneral} value={data.project_id} onChange={(e) => setData('project_id', e.target.value)}>
                                        <option value="">{props.canCreateGeneral ? 'Umum, bukan proyek' : 'Pilih proyek'}</option>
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
                    <Field label="Mulai" error={errors.starts_at}>
                        {(p) => <input {...p} type="datetime-local" required value={data.starts_at} onChange={(e) => changeStart(e.target.value)} />}
                    </Field>
                    <Field label="Selesai" error={errors.ends_at}>
                        {(p) => <input {...p} type="datetime-local" required value={data.ends_at} onChange={(e) => changeEnd(e.target.value)} />}
                    </Field>
                </div>
                <Field label="Lokasi atau tautan rapat" error={errors.location}>
                    {(p) => <input {...p} maxLength={255} value={data.location} onChange={(e) => setData('location', e.target.value)} />}
                </Field>
                <fieldset>
                    <legend className="mb-1.5 text-xs font-medium text-caption-foreground">Peserta{data.attendees.length > 0 && `, ${data.attendees.length} dipilih`}</legend>
                    <div className="max-h-44 overflow-y-auto rounded-lg border border-input bg-field p-1.5">
                        {invitees.map((person) => (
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
                    {submit}
                </FormActions>
            </form>
        </Modal>
    );
}
