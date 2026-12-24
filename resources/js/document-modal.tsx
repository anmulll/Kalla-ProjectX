import { useForm } from '@inertiajs/react';
import { Field, FormActions, Modal } from './ui';

/** available: dokumen proyek yang bisa dipilih, bila formulir ini dibuka dari halaman tugas. */
export function DocumentModal({ url, kinds, available = [], onClose }: { url: string; kinds: string[]; available?: { id: number; name: string }[]; onClose: () => void }) {
    const form = useForm({ document_id: '', name: '', kind: kinds[0], url: '' });
    const { data, setData, errors } = form;
    return (
        <Modal title={available.length ? 'Tambah dokumen' : 'Tambah tautan dokumen'} onClose={onClose}>
            <form
                className="space-y-4"
                onSubmit={(e) => {
                    e.preventDefault();
                    form.post(url, { preserveScroll: true, onSuccess: onClose });
                }}
            >
                {available.length > 0 && (
                    <Field label="Dokumen" error={errors.document_id}>
                        {(p) => (
                            <select {...p} value={data.document_id} onChange={(e) => setData('document_id', e.target.value)}>
                                <option value="">Tautan baru</option>
                                <optgroup label="Dokumen proyek">
                                    {available.map((d) => (
                                        <option key={d.id} value={d.id}>
                                            {d.name}
                                        </option>
                                    ))}
                                </optgroup>
                            </select>
                        )}
                    </Field>
                )}
                {!data.document_id && (
                    <>
                        <Field label="Nama dokumen" error={errors.name}>
                            {(p) => <input {...p} required maxLength={255} value={data.name} onChange={(e) => setData('name', e.target.value)} />}
                        </Field>
                        <Field label="Jenis" error={errors.kind}>
                            {(p) => (
                                <select {...p} value={data.kind} onChange={(e) => setData('kind', e.target.value)}>
                                    {kinds.map((k) => (
                                        <option key={k}>{k}</option>
                                    ))}
                                </select>
                            )}
                        </Field>
                        <Field label="Tautan" error={errors.url} hint="Alamat berkas di OneDrive, Google Drive, atau tempat lain.">
                            {(p) => <input {...p} type="url" required placeholder="https://" value={data.url} onChange={(e) => setData('url', e.target.value)} />}
                        </Field>
                    </>
                )}
                <FormActions onCancel={onClose} busy={form.processing}>
                    {data.document_id ? 'Kaitkan dokumen' : 'Tambah tautan'}
                </FormActions>
            </form>
        </Modal>
    );
}
