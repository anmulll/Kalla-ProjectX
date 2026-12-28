import { Head, useForm } from '@inertiajs/react';
import { ArrowLeft, Building2, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button, Card, ConfirmButton, Empty, Field, FormActions, LinkButton, Modal, PageHeader } from '../ui';

/** uses: yang masih memakai unit ini, misalnya "3 akun dan 1 proyek". Kosong bila bisa dihapus. */
type Unit = { id: number; name: string; sector: string; people: number; projects: number; uses: string };

const NEW_SECTOR = '+';

export default function Units({ units }: { units: Unit[] }) {
    const [editing, setEditing] = useState<Unit | 'new' | null>(null);
    const sectors = [...new Set(units.map((u) => u.sector))];
    return (
        <>
            <Head title="Kelola unit" />
            <PageHeader
                title="Kelola unit"
                actions={
                    <>
                        <LinkButton href="/akun">
                            <ArrowLeft /> Akun
                        </LinkButton>
                        <Button variant="primary" onClick={() => setEditing('new')}>
                            <Plus /> Tambah unit
                        </Button>
                    </>
                }
            >
                Unit bisnis dan departemen, dikelompokkan per sektor
            </PageHeader>
            {!units.length ? (
                <Card>
                    <Empty icon={Building2} title="Belum ada unit">
                        Tambahkan unit lebih dulu, lalu akun untuk Kepala Unit, Manajer Proyek, dan Anggota.
                    </Empty>
                </Card>
            ) : (
                <div className="grid items-start gap-4 lg:grid-cols-2">
                    {sectors.map((sector) => (
                        <Card key={sector} title={sector} flush className="overflow-hidden">
                            <ul>
                                {units
                                    .filter((u) => u.sector === sector)
                                    .map((u) => (
                                        <li key={u.id} className="flex items-center gap-3 border-t border-border-faint px-5 py-3 sm:px-6">
                                            <div className="min-w-0 flex-1">
                                                <p className="font-semibold break-words">{u.name}</p>
                                                <p className="text-xs text-caption-foreground tabular-nums">
                                                    {u.people} akun aktif, {u.projects} proyek
                                                </p>
                                            </div>
                                            {!u.uses && (
                                                <ConfirmButton variant="ghost" icon aria-label={`Hapus ${u.name}`} url={`/akun/unit/${u.id}`} errorKey="unit" title="Hapus unit?" body={`${u.name} belum dipakai akun, proyek, atau template apa pun.`} confirm="Hapus unit">
                                                    <Trash2 />
                                                </ConfirmButton>
                                            )}
                                            <Button variant="ghost" icon aria-label={`Ubah ${u.name}`} onClick={() => setEditing(u)}>
                                                <Pencil />
                                            </Button>
                                        </li>
                                    ))}
                            </ul>
                        </Card>
                    ))}
                </div>
            )}
            {editing && <UnitModal unit={editing === 'new' ? undefined : editing} sectors={sectors} onClose={() => setEditing(null)} />}
        </>
    );
}

function UnitModal({ unit, sectors, onClose }: { unit?: Unit; sectors: string[]; onClose: () => void }) {
    const form = useForm({ name: unit?.name ?? '', sector: unit?.sector ?? '' });
    const [fresh, setFresh] = useState(!sectors.length);
    return (
        <Modal title={unit ? 'Ubah unit' : 'Tambah unit'} onClose={onClose}>
            <form
                className="space-y-4"
                onSubmit={(e) => {
                    e.preventDefault();
                    const options = { preserveScroll: true, onSuccess: onClose };
                    if (unit) form.patch(`/akun/unit/${unit.id}`, options);
                    else form.post('/akun/unit', options);
                }}
            >
                <Field label="Nama unit" error={form.errors.name}>
                    {(p) => <input {...p} required maxLength={100} value={form.data.name} onChange={(e) => form.setData('name', e.target.value)} />}
                </Field>
                {sectors.length > 0 && (
                    <Field label="Sektor" error={fresh ? undefined : form.errors.sector}>
                        {(p) => (
                            <select
                                {...p}
                                required
                                value={fresh ? NEW_SECTOR : form.data.sector}
                                onChange={(e) => {
                                    const isNew = e.target.value === NEW_SECTOR;
                                    setFresh(isNew);
                                    form.setData('sector', isNew ? '' : e.target.value);
                                }}
                            >
                                <option value="">Pilih sektor</option>
                                {sectors.map((s) => (
                                    <option key={s}>{s}</option>
                                ))}
                                <option value={NEW_SECTOR}>Sektor baru…</option>
                            </select>
                        )}
                    </Field>
                )}
                {fresh && (
                    <Field label="Nama sektor" error={form.errors.sector}>
                        {(p) => <input {...p} required maxLength={60} placeholder="Misalnya Konstruksi" value={form.data.sector} onChange={(e) => form.setData('sector', e.target.value)} />}
                    </Field>
                )}
                <FormActions onCancel={onClose} busy={form.processing}>
                    {unit ? 'Simpan perubahan' : 'Tambah unit'}
                </FormActions>
            </form>
        </Modal>
    );
}
