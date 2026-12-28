import { useForm, usePage } from '@inertiajs/react';
import type { Person, SharedProps, Unit } from './types';
import { Field, FormActions, Modal } from './ui';

/** Awal pengajuan proyek. Isian lainnya dilengkapi di halaman draf. */
export function ProposeModal({ managers, units, onClose }: { managers: Person[]; units: Unit[]; onClose: () => void }) {
    // Kepala ICT memilih manajer yang melengkapi drafnya.
    const decides = usePage<SharedProps>().props.user!.role === 'kepala_ict';
    const form = useForm({ name: '', unit_id: '', manager_id: '' });
    const { data, setData, errors } = form;
    return (
        <Modal title="Draf proyek baru" onClose={onClose}>
            <form
                className="space-y-4"
                onSubmit={(e) => {
                    e.preventDefault();
                    form.post('/proyek', { onSuccess: onClose });
                }}
            >
                <p className="text-secondary-foreground">Buat drafnya dulu. Setelah itu undang tim, unggah PRD, periksa hasilnya, lalu ajukan.</p>
                <Field label="Nama proyek" error={errors.name}>
                    {(p) => <input {...p} required maxLength={255} value={data.name} onChange={(e) => setData('name', e.target.value)} />}
                </Field>
                <Field label="Unit pengguna" error={errors.unit_id} hint="Unit yang akan memakai hasilnya. Orang dari unit ini bisa melihat proyek setelah disetujui.">
                    {(p) => (
                        <select {...p} required value={data.unit_id} onChange={(e) => setData('unit_id', e.target.value)}>
                            <option value="">Pilih unit</option>
                            <option value="0">Semua unit</option>
                            {units.map((u) => (
                                <option key={u.id} value={u.id}>
                                    {u.name}
                                </option>
                            ))}
                        </select>
                    )}
                </Field>
                {decides && (
                    <Field label="Manajer proyek" error={errors.manager_id}>
                        {(p) => (
                            <select {...p} required value={data.manager_id} onChange={(e) => setData('manager_id', e.target.value)}>
                                <option value="">Pilih manajer</option>
                                {managers.map((m) => (
                                    <option key={m.id} value={m.id}>
                                        {m.name}
                                    </option>
                                ))}
                            </select>
                        )}
                    </Field>
                )}
                <FormActions onCancel={onClose} busy={form.processing}>
                    Buat draf
                </FormActions>
            </form>
        </Modal>
    );
}
