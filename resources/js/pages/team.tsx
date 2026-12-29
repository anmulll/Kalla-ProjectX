import { Head, Link, useForm, usePage } from '@inertiajs/react';
import clsx from 'clsx';
import { CalendarRange, Pencil, Users } from 'lucide-react';
import { useState } from 'react';
import { isLate, taskUrl } from '../project-parts';
import type { Load, SharedProps } from '../types';
import { Avatar, Badge, Button, Card, Empty, Field, FormActions, LinkButton, Modal, PageHeader, Progress } from '../ui';
import { HeatMap, hours, week } from '../workload';

/** Beban kerja tim dalam jam: peta per hari, lalu tiap orang. Jadwalnya ada di linimasa Beranda. */
export default function Team({ days, people: all, canSetHours }: { days: string[]; people: Load[]; canSetHours: boolean }) {
    const { user, today } = usePage<SharedProps>().props;
    const [editing, setEditing] = useState<Load | null>(null);
    const part = (p: Load) => week([p]).booked / p.weekly;
    // Yang paling penuh lebih dulu.
    const people = [...all].sort((a, b) => part(b) - part(a) || a.name.localeCompare(b.name));
    const over = people.filter((p) => part(p) > 1).length;
    const { booked, capacity } = week(people);
    return (
        <>
            <Head title="Tim" />
            <PageHeader title="Tim" actions={canSetHours && <LinkButton href="/pengaturan#anggota"><Users aria-hidden /> Kelola anggota</LinkButton>}>
                {people.length} orang, {hours(booked)} dari {hours(capacity)} terpakai dalam lima hari kerja ke depan
                {over > 0 && <strong className="font-semibold text-destructive-text">, {over} orang melebihi jam kerjanya</strong>}
            </PageHeader>
            {people.length ? (
                <div className="space-y-4">
                    <HeatMap people={people} days={days} />
                    <h2 className="pt-2 text-base font-semibold">Beban per orang, lima hari kerja ke depan</h2>
                    <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                        {people.map((p) => {
                            const used = week([p]).booked;
                            const full = used > p.weekly;
                            const late = p.tasks.filter((t) => isLate(t, today)).length;
                            const blocked = p.tasks.filter((t) => t.status === 'terhambat').length;
                            return (
                                <li key={p.id} className="flex flex-col gap-3 rounded-xl border bg-card p-4 sm:p-5">
                                    <div className="flex items-center gap-3">
                                        <Avatar name={p.name} self={p.id === user!.id} />
                                        <div className="min-w-0 flex-1">
                                            <h3 className="truncate font-semibold">{p.name}</h3>
                                            <p className="text-xs text-caption-foreground">{p.role}</p>
                                        </div>
                                        {canSetHours && (
                                            <Button variant="ghost" icon aria-label={`Ubah jam kerja ${p.name}`} title="Ubah jam kerja" onClick={() => setEditing(p)}>
                                                <Pencil />
                                            </Button>
                                        )}
                                    </div>
                                    <div>
                                        <p className="mb-2 flex items-baseline justify-between gap-3 tabular-nums">
                                            <span>
                                                <span className={clsx('text-lg font-bold', full && 'text-destructive-text')}>{hours(used)}</span>
                                                <span className="text-caption-foreground"> dari {hours(p.weekly)}</span>
                                            </span>
                                            <span className="text-xs text-caption-foreground">{Math.round((used / p.weekly) * 100)}%</span>
                                        </p>
                                        <Progress value={Math.round((used / p.weekly) * 100)} tone={full ? 'danger' : 'success'} label={`Jam kerja ${p.name} yang terpakai`} />
                                    </div>
                                    <div className="flex flex-wrap gap-1.5 empty:hidden">
                                        {full && <Badge tone="danger">Lebih {hours(used - p.weekly)}</Badge>}
                                        {late > 0 && <Badge tone="danger">{late} lewat tenggat</Badge>}
                                        {blocked > 0 && <Badge tone="warning">{blocked} terhambat</Badge>}
                                    </div>
                                    <p className="grow text-xs text-caption-foreground">
                                        {p.open} tugas terbuka
                                        {p.hidden > 0 && `, ${p.hidden} di proyek lain`}
                                        {p.unestimated > 0 && `, ${p.unestimated} tanpa perkiraan jam`}
                                    </p>
                                    {p.tasks.length > 0 && (
                                        <ul aria-label={`Tugas terbuka ${p.name}`} className="flex flex-wrap gap-1.5">
                                            {p.tasks.slice(0, 3).map((t) => (
                                                <li key={t.id} className="max-w-full">
                                                    <Link href={taskUrl(t)} className="block truncate rounded-full border bg-secondary px-2.5 py-1 text-xs hover:bg-muted-hover">
                                                        {t.title}
                                                    </Link>
                                                </li>
                                            ))}
                                        </ul>
                                    )}
                                    <div className="flex flex-wrap gap-2">
                                        <LinkButton href={`/?orang=${p.id}`}>
                                            <CalendarRange aria-hidden /> Tampilkan di linimasa
                                        </LinkButton>
                                        <Link href={`/tugas#orang-${p.id}`} className="self-center rounded-md px-1 py-1.5 text-sm font-medium text-primary-text underline-offset-4 hover:underline">
                                            Daftar tugas
                                        </Link>
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                </div>
            ) : (
                <Card>
                    <Empty icon={Users} title="Belum ada anggota tim">
                        Manajer proyek dan anggota muncul di sini setelah akunnya dibuat.
                    </Empty>
                </Card>
            )}
            {editing && <HoursModal person={editing} onClose={() => setEditing(null)} />}
        </>
    );
}

function HoursModal({ person, onClose }: { person: Load; onClose: () => void }) {
    const form = useForm({ weekly_hours: String(person.weekly) });
    return (
        <Modal title={`Jam kerja ${person.name}`} onClose={onClose}>
            <form
                className="space-y-4"
                onSubmit={(e) => {
                    e.preventDefault();
                    form.patch(`/tim/${person.id}/jam`, { preserveScroll: true, onSuccess: onClose });
                }}
            >
                <Field label="Jam kerja per minggu" error={form.errors.weekly_hours} hint="Dibagi rata ke lima hari kerja, Senin sampai Jumat.">
                    {(p) => <input {...p} type="number" inputMode="numeric" required min={1} max={60} value={form.data.weekly_hours} onChange={(e) => form.setData('weekly_hours', e.target.value)} />}
                </Field>
                <FormActions onCancel={onClose} busy={form.processing}>
                    Simpan jam kerja
                </FormActions>
            </form>
        </Modal>
    );
}
