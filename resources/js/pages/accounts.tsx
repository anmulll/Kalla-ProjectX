import { Head, router, useForm, useHttp, usePage, useRemember } from '@inertiajs/react';
import clsx from 'clsx';
import { Building2, Copy, History, KeyRound, Pencil, Plus, Search, SearchX, UserRoundCheck, UserRoundX } from 'lucide-react';
import { useState } from 'react';
import type { SharedProps } from '../types';
import { Avatar, Badge, Button, Card, ConfirmButton, Empty, Field, FormActions, LinkButton, Modal, PageHeader, Pill } from '../ui';
import { useUnitFilter } from '../unit-filter';

/** held: yang masih dipegang di proyek yang belum selesai. temporary: belum membuat kata sandi sendiri. */
type Person = {
    id: number;
    name: string;
    email: string;
    role: string;
    roleLabel: string;
    unitId: number | null;
    unit: string | null;
    sector: string | null;
    manages: boolean;
    active: boolean;
    temporary: boolean;
    held: { projects: string[]; tasks: number; risks: number };
};
type Unit = { id: number; name: string; sector: string };
type Role = { value: string; label: string; needsUnit: boolean };
type Issued = { name: string; email: string; password: string };

const GROUPS = {
    aktif: ['Aktif', (p: Person) => p.active],
    pengelola: ['Pengelola akun', (p: Person) => p.active && p.manages],
    sementara: ['Belum membuat kata sandi', (p: Person) => p.active && p.temporary],
    nonaktif: ['Nonaktif', (p: Person) => !p.active],
} as const;
type Group = keyof typeof GROUPS;

const heldList = ({ projects, tasks, risks }: Person['held'], named = false) =>
    [projects.length && (named ? `proyek ${projects.join(', ')}` : `${projects.length} proyek`), tasks && `${tasks} tugas`, risks && `${risks} risiko`].filter(Boolean).join(', ');

export default function Accounts({ people, units, roles }: { people: Person[]; units: Unit[]; roles: Role[] }) {
    const [group, setGroup] = useRemember<Group>('aktif', 'kelompok');
    const [search, setSearch] = useRemember('', 'cari');
    const [role, setRole] = useRemember('', 'peran');
    const filter = useUnitFilter(people);
    const [editing, setEditing] = useState<number | 'new' | null>(null);
    const [issued, setIssued] = useState<Issued | null>(null);
    const showIssued = (received: Issued) => {
        setEditing(null);
        setIssued(received);
        router.reload();
    };

    const words = search.trim().toLowerCase();
    const found = people.filter((p) => filter.matches(p) && (!role || p.role === role) && [p.name, p.email].some((text) => text.toLowerCase().includes(words)));
    const shown = found.filter(GROUPS[group][1]);
    const person = people.find((p) => p.id === editing);

    return (
        <>
            <Head title="Akun" />
            <PageHeader
                title="Akun"
                actions={
                    <>
                        <LinkButton href="/akun/riwayat">
                            <History /> Riwayat
                        </LinkButton>
                        <LinkButton href="/akun/unit">
                            <Building2 /> Kelola unit
                        </LinkButton>
                        <Button variant="primary" onClick={() => setEditing('new')}>
                            <Plus /> Tambah akun
                        </Button>
                    </>
                }
            >
                Siapa yang bisa masuk, perannya, dan unitnya
            </PageHeader>

            <div className="mb-4 flex flex-wrap items-center gap-3">
                <div className="relative w-full sm:w-72">
                    <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
                    <input type="search" aria-label="Cari akun" placeholder="Cari nama atau email" className="control pl-10!" value={search} onChange={(e) => setSearch(e.target.value)} />
                </div>
                {filter.control}
                <select aria-label="Saring menurut peran" className="control w-48! max-w-full" value={role} onChange={(e) => setRole(e.target.value)}>
                    <option value="">Semua peran</option>
                    {roles.map((r) => (
                        <option key={r.value} value={r.value}>
                            {r.label}
                        </option>
                    ))}
                </select>
            </div>
            <div role="group" aria-label="Saring menurut keadaan" className="mb-5 flex flex-wrap gap-2">
                {(Object.keys(GROUPS) as Group[]).map((id) => {
                    const count = found.filter(GROUPS[id][1]).length;
                    return (
                        <Pill key={id} on={group === id} count={count} disabled={!count && group !== id} onClick={() => setGroup(id)}>
                            {GROUPS[id][0]}
                        </Pill>
                    );
                })}
            </div>

            <Card flush className="overflow-hidden">
                {shown.length ? (
                    <ul>
                        {shown.map((p) => (
                            <li
                                key={p.id}
                                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 gap-y-2 border-t border-border-faint px-5 py-3 first:border-t-0 sm:px-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1.2fr)_minmax(0,1fr)_auto]"
                            >
                                <div className="flex min-w-0 items-center gap-3">
                                    <Avatar name={p.name} />
                                    <div className="min-w-0">
                                        <p className="truncate font-semibold">{p.name}</p>
                                        <p className="truncate text-xs text-caption-foreground">{p.email}</p>
                                    </div>
                                </div>
                                <div className="col-span-2 min-w-0 max-lg:order-1 lg:col-span-1">
                                    <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                                        {p.roleLabel}
                                        {p.manages && <Badge tone="info">Pengelola akun</Badge>}
                                        {!p.active && <Badge>Nonaktif</Badge>}
                                    </p>
                                    <p className="text-xs text-caption-foreground">{p.unit ?? 'Seluruh unit'}</p>
                                </div>
                                <p className={clsx('col-span-2 text-xs tabular-nums max-lg:order-1 lg:col-span-1', heldList(p.held) ? 'text-secondary-foreground' : 'text-caption-foreground')}>
                                    {heldList(p.held) || 'Tidak memegang pekerjaan'}
                                    {p.active && p.temporary && <span className="block text-caption-foreground">Belum membuat kata sandi sendiri</span>}
                                </p>
                                <Button variant="ghost" icon aria-label={`Ubah ${p.name}`} title="Ubah" onClick={() => setEditing(p.id)}>
                                    <Pencil />
                                </Button>
                            </li>
                        ))}
                    </ul>
                ) : (
                    <Empty
                        icon={SearchX}
                        title="Tidak ada akun yang cocok"
                        action={
                            <Button
                                onClick={() => {
                                    setSearch('');
                                    setRole('');
                                    setGroup('aktif');
                                    filter.clear();
                                }}
                            >
                                Hapus saringan
                            </Button>
                        }
                    >
                        Coba nama, unit, atau peran lain.
                    </Empty>
                )}
            </Card>

            {(editing === 'new' || person) && <AccountModal key={editing} person={person} units={units} roles={roles} onIssued={showIssued} onClose={() => setEditing(null)} />}
            {issued && <IssuedModal issued={issued} onClose={() => setIssued(null)} />}
        </>
    );
}

type ModalProps = { person?: Person; units: Unit[]; roles: Role[]; onIssued: (issued: Issued) => void; onClose: () => void };

function AccountModal({ person, units, roles, onIssued, onClose }: ModalProps) {
    const self = usePage<SharedProps>().props.user!.id === person?.id;
    const form = useForm({ name: person?.name ?? '', email: person?.email ?? '', role: person?.role ?? '', unit_id: String(person?.unitId ?? ''), manages_accounts: person?.manages ?? false });
    const { data, setData } = form;
    // Akun baru dijawab langsung dengan kata sandi sementaranya, tanpa berpindah halaman.
    const create = useHttp<typeof data, Issued>(data);
    // Kunci "account" bukan isian formulir, jadi tidak dikenal tipenya.
    const errors: Record<string, string | undefined> = { ...form.errors, ...create.errors };
    const held = person ? heldList(person.held, true) : '';
    const needsUnit = roles.find((r) => r.value === data.role)?.needsUnit;
    const sectors = [...new Set(units.map((u) => u.sector))].sort();
    return (
        <Modal title={person ? `Ubah akun ${person.name}` : 'Tambah akun'} onClose={onClose}>
            <form
                className="space-y-4"
                onSubmit={(e) => {
                    e.preventDefault();
                    if (person) return form.patch(`/akun/${person.id}`, { preserveScroll: true, onSuccess: onClose });
                    create.transform(() => data);
                    create.post('/akun', { onSuccess: onIssued }).catch(() => router.reload());
                }}
            >
                <Field label="Nama" error={errors.name}>
                    {(p) => <input {...p} required maxLength={100} autoComplete="off" value={data.name} onChange={(e) => setData('name', e.target.value)} />}
                </Field>
                <Field label="Email" error={errors.email} hint="Dipakai untuk masuk.">
                    {(p) => <input {...p} type="email" required maxLength={255} autoComplete="off" value={data.email} onChange={(e) => setData('email', e.target.value)} />}
                </Field>
                {self ? (
                    <p className="text-xs text-caption-foreground">Peran, unit, dan izin Anda hanya bisa diubah pengelola akun lain. Untuk kata sandi, tekan nama Anda di menu samping.</p>
                ) : (
                    <>
                        <Field label="Peran" error={errors.role} hint={held && `Masih memegang ${held}. Alihkan dulu sebelum mengganti peran.`}>
                            {(p) => (
                                <select {...p} required disabled={!!held} value={data.role} onChange={(e) => setData('role', e.target.value)}>
                                    <option value="">Pilih peran</option>
                                    {roles.map((r) => (
                                        <option key={r.value} value={r.value}>
                                            {r.label}
                                        </option>
                                    ))}
                                </select>
                            )}
                        </Field>
                        {needsUnit && (
                            <Field label="Unit" error={errors.unit_id} hint={person?.held.projects.length ? 'Unitnya tetap selama masih mengelola proyek.' : undefined}>
                                {(p) => (
                                    <select {...p} required disabled={!!person?.held.projects.length} value={data.unit_id} onChange={(e) => setData('unit_id', e.target.value)}>
                                        <option value="">Pilih unit</option>
                                        {sectors.map((sector) => (
                                            <optgroup key={sector} label={sector}>
                                                {units
                                                    .filter((u) => u.sector === sector)
                                                    .map((u) => (
                                                        <option key={u.id} value={u.id}>
                                                            {u.name}
                                                        </option>
                                                    ))}
                                            </optgroup>
                                        ))}
                                    </select>
                                )}
                            </Field>
                        )}
                        <label className="flex cursor-pointer items-start gap-2.5">
                            <input type="checkbox" className="checkbox mt-0.5" checked={data.manages_accounts} onChange={(e) => setData('manages_accounts', e.target.checked)} />
                            <span>
                                <span className="font-medium">Pengelola akun</span>
                                <span className="block text-xs text-caption-foreground">Bisa menambah dan mengubah semua akun dan unit, termasuk membuat kata sandi sementara untuk Direksi.</span>
                            </span>
                        </label>
                    </>
                )}
                {errors.account && (
                    <p role="alert" className="rounded-lg bg-destructive-soft px-3 py-2 text-destructive-soft-foreground">
                        {errors.account}
                    </p>
                )}
                <FormActions onCancel={onClose} busy={form.processing || create.processing}>
                    {person ? 'Simpan perubahan' : 'Tambah akun'}
                </FormActions>
            </form>
            {person && !self && (
                <div className="mt-5 flex flex-wrap items-center gap-2 border-t pt-4">
                    {person.active ? (
                        <>
                            <TemporaryPassword person={person} onIssued={onIssued} />
                            <ConfirmButton
                                method="post"
                                url={`/akun/${person.id}/nonaktif`}
                                errorKey="account"
                                disabled={!!held}
                                title="Nonaktifkan akun?"
                                body={`${person.name} langsung keluar dan tidak bisa masuk lagi. Namanya tetap ada di riwayat, dan akunnya bisa diaktifkan lagi.`}
                                confirm="Nonaktifkan"
                            >
                                <UserRoundX /> Nonaktifkan
                            </ConfirmButton>
                            {held && <p className="w-full text-xs text-caption-foreground">Akun bisa dinonaktifkan setelah pekerjaannya dialihkan.</p>}
                        </>
                    ) : (
                        <>
                            <p className="flex-1 text-xs text-caption-foreground">Akun ini nonaktif dan tidak bisa masuk.</p>
                            <Button onClick={() => router.post(`/akun/${person.id}/aktif`, {}, { preserveScroll: true, onSuccess: onClose })}>
                                <UserRoundCheck /> Aktifkan lagi
                            </Button>
                        </>
                    )}
                </div>
            )}
        </Modal>
    );
}

function TemporaryPassword({ person, onIssued }: { person: Person; onIssued: (issued: Issued) => void }) {
    const [open, setOpen] = useState(false);
    const request = useHttp<Record<string, never>, Issued>({});
    return (
        <>
            <Button onClick={() => setOpen(true)}>
                <KeyRound /> Kata sandi sementara
            </Button>
            {open && (
                <Modal title="Buat kata sandi sementara?" onClose={() => setOpen(false)}>
                    <p className="mb-4 text-caption-foreground">Kata sandi {person.name} yang sekarang tidak berlaku lagi, dan semua perangkatnya keluar.</p>
                    <div className="flex justify-end gap-2">
                        <Button onClick={() => setOpen(false)}>Batal</Button>
                        <Button variant="primary" disabled={request.processing} onClick={() => request.post(`/akun/${person.id}/sandi`, { onSuccess: onIssued }).catch(() => router.reload())}>
                            Buat kata sandi
                        </Button>
                    </div>
                </Modal>
            )}
        </>
    );
}

function IssuedModal({ issued, onClose }: { issued: Issued; onClose: () => void }) {
    const [copied, setCopied] = useState(false);
    const copy = async () => {
        await navigator.clipboard.writeText(`Email: ${issued.email}\nKata sandi sementara: ${issued.password}`);
        setCopied(true);
    };
    return (
        <Modal title="Kata sandi sementara" onClose={onClose}>
            <p className="text-caption-foreground">Sampaikan langsung kepada {issued.name}. Kata sandi ini hanya tampil sekali, dan harus diganti saat pertama kali masuk.</p>
            <dl className="mt-4 space-y-3 rounded-lg border border-input bg-field px-4 py-3">
                <div>
                    <dt className="text-xs text-caption-foreground">Email</dt>
                    <dd className="break-all select-all">{issued.email}</dd>
                </div>
                <div>
                    <dt className="text-xs text-caption-foreground">Kata sandi sementara</dt>
                    <dd className="font-mono text-lg font-semibold tracking-wide select-all">{issued.password}</dd>
                </div>
            </dl>
            <div className="mt-5 flex justify-end gap-2">
                {/* Browser hanya mengizinkan salin otomatis di alamat https atau localhost. */}
                {'clipboard' in navigator && (
                    <Button onClick={copy}>
                        <Copy /> {copied ? 'Tersalin' : 'Salin'}
                    </Button>
                )}
                <Button variant="primary" onClick={onClose}>
                    Selesai
                </Button>
            </div>
        </Modal>
    );
}
