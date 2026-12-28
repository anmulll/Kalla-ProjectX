import { useForm } from '@inertiajs/react';
import { useState } from 'react';
import { DOCUMENTS, FileDrop } from './files';
import { fileSize } from './format';
import { Field, FormActions, Modal } from './ui';

/** available: dokumen proyek yang bisa dipilih, bila formulir ini dibuka dari halaman tugas. */
export function DocumentModal({ url, kinds, available = [], onClose }: { url: string; kinds: string[]; available?: { id: number; name: string }[]; onClose: () => void }) {
    /** berkas, tautan, atau nomor dokumen proyek yang sudah ada. */
    const [source, setSource] = useState('berkas');
    const [problem, setProblem] = useState<string>();
    const form = useForm<{ document_id: string; name: string; kind: string; url: string; file: File | null }>({ document_id: '', name: '', kind: kinds[0], url: '', file: null });
    const { data, setData, errors } = form;
    const upload = source === 'berkas';
    const existing = !upload && source !== 'tautan';
    form.transform(({ name, kind, file, url }) => (existing ? { document_id: source } : upload ? { name, kind, file } : { name, kind, url }) as unknown as typeof data);
    const fileError = problem ?? (upload ? (errors.file ?? errors.url) : undefined);
    return (
        <Modal title="Tambah dokumen" onClose={onClose}>
            <form
                className="space-y-4"
                onSubmit={(e) => {
                    e.preventDefault();
                    form.post(url, { preserveScroll: true, onSuccess: onClose });
                }}
            >
                <Field label="Sumber" error={errors.document_id}>
                    {(p) => (
                        <select
                            {...p}
                            value={source}
                            onChange={(e) => {
                                form.clearErrors();
                                setSource(e.target.value);
                            }}
                        >
                            <option value="berkas">Unggah berkas</option>
                            <option value="tautan">Tautan ke tempat lain</option>
                            {available.length > 0 && (
                                <optgroup label="Dokumen proyek">
                                    {available.map((d) => (
                                        <option key={d.id} value={d.id}>
                                            {d.name}
                                        </option>
                                    ))}
                                </optgroup>
                            )}
                        </select>
                    )}
                </Field>
                {upload && (
                    <div>
                        <FileDrop
                            accept={DOCUMENTS}
                            megabytes={25}
                            label="Berkas dokumen"
                            disabled={form.processing}
                            onPick={([file], message) => {
                                form.clearErrors();
                                setProblem(message);
                                // Nama berkas menjadi usulan nama dokumen.
                                form.setData((old) => ({ ...old, file: file ?? null, name: old.name || (file?.name.replace(/\.[^.]+$/, '') ?? '') }));
                            }}
                        />
                        {data.file && (
                            <p className="mt-2 flex gap-2 text-xs">
                                <span className="min-w-0 truncate font-medium">{data.file.name}</span>
                                <span className="shrink-0 text-caption-foreground">{fileSize(data.file.size)}</span>
                            </p>
                        )}
                        {fileError && (
                            <p role="alert" className="mt-1.5 text-xs text-destructive-text">
                                {fileError}
                            </p>
                        )}
                    </div>
                )}
                {!existing && (
                    <>
                        {!upload && (
                            <Field label="Tautan" error={errors.url} hint="Alamat berkas di OneDrive, Google Drive, atau tempat lain.">
                                {(p) => <input {...p} type="url" required placeholder="https://" value={data.url} onChange={(e) => setData('url', e.target.value)} />}
                            </Field>
                        )}
                        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_10rem]">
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
                        </div>
                    </>
                )}
                <FormActions onCancel={onClose} busy={form.processing} busyLabel={upload ? `Mengunggah… ${form.progress?.percentage ?? 0}%` : undefined} disabled={upload && !data.file}>
                    {existing ? 'Kaitkan dokumen' : upload ? 'Unggah dokumen' : 'Tambah tautan'}
                </FormActions>
            </form>
        </Modal>
    );
}
