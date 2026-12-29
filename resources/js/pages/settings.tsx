import { Head, router, useForm, usePage } from '@inertiajs/react';
import clsx from 'clsx';
import { Check, Moon, RotateCcw, Sun } from 'lucide-react';
import { useState } from 'react';
import { setTheme, useDark } from '../layout';
import type { SharedProps } from '../types';
import { Avatar, Button, Card, ConfirmButton, Dot, Field, LinkButton, PageHeader, PROJECT_COLOURS } from '../ui';

type Member = { id: number; name: string; role: string; weekly: number };
type Props = { canAdmin: boolean; alerts: string[]; projects: { id: number; name: string; color: number }[]; members: Member[] };

const ALERTS = [
    ['rangkuman', 'Weekly digest', 'Task Anda yang harus selesai minggu itu, dikirim di hari kerja pertama.'],
    ['tenggat', 'Task overdue', 'Deadline dekat dan yang sudah overdue, milik Anda dan tim yang Anda pimpin.'],
    ['beban', 'Over capacity', 'Untuk PM dan Kepala ICT: orang yang task-nya melebihi jam kerjanya.'],
    ['email', 'Kirim ke email', 'Notifikasi yang belum dibaca dalam 10 menit, digabung dalam satu email.'],
] as const;

export default function Settings({ canAdmin, alerts, projects, members }: Props) {
    const { user, demo } = usePage<SharedProps>().props;
    const dark = useDark();
    const leads = user!.role === 'kepala_ict' || user!.role === 'manajer';
    // Wakil unit tidak memegang tugas, jadi hanya pilihan emailnya yang berlaku.
    const applies = (id: string) => id === 'email' || (user!.role !== 'pengguna' && (id !== 'beban' || leads));

    return (
        <>
            <Head title="Settings" />
            <PageHeader title="Settings">{canAdmin ? 'Tampilan, workspace, alert, dan member' : 'Tampilan dan alert untuk Anda'}</PageHeader>
            {/* Tinggi kartunya jauh berbeda, jadi dialirkan per kolom supaya tidak ada ruang kosong. */}
            <div className="gap-4 xl:columns-2 *:mb-4 *:break-inside-avoid">
                <Card title="Tampilan" note="hanya di device ini">
                    <div role="group" aria-label="Theme" className="flex gap-2">
                        {(
                            [
                                [false, 'Light', Sun],
                                [true, 'Dark', Moon],
                            ] as const
                        ).map(([value, label, Icon]) => (
                            <Button key={label} variant="ghost" aria-pressed={dark === value} className={clsx(dark === value && 'bg-primary-soft! text-primary-text!')} onClick={() => setTheme(value)}>
                                <Icon aria-hidden /> {label}
                            </Button>
                        ))}
                    </div>
                </Card>

                <Card title="Alert" note="masuk ke Notifikasi">
                    <ul className="space-y-3">
                        {ALERTS.filter(([id]) => applies(id)).map(([id, label, hint]) => (
                            <li key={id}>
                                <label className="flex items-start gap-3">
                                    <input
                                        type="checkbox"
                                        className="checkbox mt-0.5"
                                        checked={alerts.includes(id)}
                                        onChange={(e) => router.put('/pengaturan/peringatan', { alerts: e.target.checked ? [...alerts, id] : alerts.filter((a) => a !== id) }, { preserveScroll: true })}
                                    />
                                    <span>
                                        <span className="block font-medium">{label}</span>
                                        <span className="block text-sm text-caption-foreground">{hint}</span>
                                    </span>
                                </label>
                            </li>
                        ))}
                    </ul>
                </Card>

                {canAdmin && <Workspace />}

                {canAdmin && projects.length > 0 && (
                    <Card title="Warna project" note="penanda di menu, timeline, dan card" flush>
                        <ul>
                            {projects.map((p) => (
                                <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-border-faint px-5 py-3 sm:px-6">
                                    <span className="flex min-w-0 items-center gap-2 font-medium">
                                        <Dot color={p.color} /> {p.name}
                                    </span>
                                    <span role="group" aria-label={`Warna ${p.name}`} className="flex gap-1.5">
                                        {PROJECT_COLOURS.map((c) => (
                                            <button
                                                key={c.id}
                                                type="button"
                                                aria-label={c.label}
                                                title={c.label}
                                                aria-pressed={p.color === c.id}
                                                onClick={() => router.patch(`/pengaturan/proyek/${p.id}/warna`, { color: c.id }, { preserveScroll: true })}
                                                className={clsx('flex size-8 items-center justify-center rounded-lg border-2', p.color === c.id ? 'border-foreground' : 'border-transparent')}
                                            >
                                                <span className={clsx('flex size-5 items-center justify-center rounded-md', c.fill)}>{p.color === c.id && <Check aria-hidden className="size-3.5 text-background" />}</span>
                                            </button>
                                        ))}
                                    </span>
                                </li>
                            ))}
                        </ul>
                    </Card>
                )}

                {canAdmin && (
                    <Card id="anggota" className="scroll-mt-4" title="Member" note="jam kerja per minggu" flush action={user!.managesAccounts && <LinkButton href="/akun">Tambah atau nonaktifkan akun</LinkButton>}>
                        <ul>
                            {members.map((m) => (
                                <MemberRow key={`${m.id}-${m.weekly}`} member={m} />
                            ))}
                        </ul>
                    </Card>
                )}

                {demo && user!.role === 'kepala_ict' && (
                    <Card title="Data demo" note="hanya di demo mode">
                        <p className="mb-3 text-caption-foreground">Project, task, dan calendar di-reset ke kondisi awal.</p>
                        <ConfirmButton
                            variant="outline"
                            method="post"
                            url="/demo/reset"
                            title="Reset data demo?"
                            body="Semua perubahan pada project dan calendar, termasuk evidence yang di-upload, akan hilang. Akun demo kembali ke role dan unit awalnya. Akun yang Anda tambahkan tetap ada."
                            confirm="Reset"
                        >
                            <RotateCcw /> Reset data demo
                        </ConfirmButton>
                    </Card>
                )}
            </div>
        </>
    );
}

function Workspace() {
    const { workspace, weekStart } = usePage<SharedProps>().props;
    const form = useForm({ workspace, week_start: weekStart });
    return (
        <Card title="Workspace" note="berlaku untuk semua user">
            <form
                className="space-y-4"
                onSubmit={(e) => {
                    e.preventDefault();
                    form.put('/pengaturan', { preserveScroll: true });
                }}
            >
                <Field label="Nama workspace" error={form.errors.workspace} hint="Tampil di bawah logo.">
                    {(p) => <input {...p} required maxLength={60} value={form.data.workspace} onChange={(e) => form.setData('workspace', e.target.value)} />}
                </Field>
                <Field label="Minggu di timeline dimulai hari" error={form.errors.week_start}>
                    {(p) => (
                        <select {...p} value={form.data.week_start} onChange={(e) => form.setData('week_start', Number(e.target.value))}>
                            <option value={1}>Senin</option>
                            <option value={0}>Minggu</option>
                        </select>
                    )}
                </Field>
                <Button type="submit" variant="primary" disabled={form.processing}>
                    Simpan
                </Button>
            </form>
        </Card>
    );
}

function MemberRow({ member: m }: { member: Member }) {
    const [value, setValue] = useState(String(m.weekly));
    const form = useForm({});
    return (
        <li className="border-t border-border-faint px-5 py-3 sm:px-6">
            <form
                className="flex flex-wrap items-center gap-3"
                onSubmit={(e) => {
                    e.preventDefault();
                    form.transform(() => ({ weekly_hours: value }));
                    form.patch(`/tim/${m.id}/jam`, { preserveScroll: true });
                }}
            >
                <Avatar name={m.name} />
                <span className="min-w-0 flex-1">
                    <span className="block font-medium">{m.name}</span>
                    <span className="block text-sm text-caption-foreground">{m.role}</span>
                </span>
                {value !== String(m.weekly) && (
                    <Button type="submit" variant="outline" disabled={form.processing}>
                        Simpan
                    </Button>
                )}
                <input type="number" inputMode="numeric" required min={1} max={60} aria-label={`Jam kerja per minggu ${m.name}`} className="control w-20!" value={value} onChange={(e) => setValue(e.target.value)} />
                <span className="text-sm text-caption-foreground">jam</span>
                {(form.errors as Record<string, string>).weekly_hours && (
                    <p role="alert" className="w-full text-xs text-destructive-text">
                        {(form.errors as Record<string, string>).weekly_hours}
                    </p>
                )}
            </form>
        </li>
    );
}
