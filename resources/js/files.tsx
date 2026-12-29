import { useForm } from '@inertiajs/react';
import clsx from 'clsx';
import { Download, FileSpreadsheet, FileText, Image, Presentation, Upload, type LucideIcon } from 'lucide-react';
import { useRef, useState } from 'react';
import { fileSize } from './format';
import { Button, buttonClass, FormActions, Modal } from './ui';

/** Jenis berkas yang diterima untuk bukti dan dokumen. */
export const DOCUMENTS = '.jpg,.jpeg,.png,.webp,.pdf,.docx,.xlsx,.pptx';
const KINDS: Record<string, string> = { [DOCUMENTS]: 'Foto, PDF, Word, Excel, atau PowerPoint', '.xlsx': 'Excel .xlsx', '.docx': 'Word .docx' };

export const fileIcon = (mime: string): LucideIcon => (mime.startsWith('image/') ? Image : mime.includes('sheet') ? FileSpreadsheet : mime.includes('presentation') ? Presentation : FileText);

/** Tempat memilih atau menarik berkas. onPick menerima berkas yang jenis dan ukurannya sesuai, serta pesan bila ada yang dilewati. */
export function FileDrop({ accept, megabytes, multiple, label, disabled, onPick }: { accept: string; megabytes: number; multiple?: boolean; label: string; disabled?: boolean; onPick: (files: File[], problem?: string) => void }) {
    const input = useRef<HTMLInputElement>(null);
    const [over, setOver] = useState(false);
    const limit = `${KINDS[accept]}, maksimal ${megabytes} MB`;
    const pick = (list: FileList | null) => {
        const files = [...(list ?? [])].slice(0, multiple ? undefined : 1);
        const good = files.filter((f) => f.size <= megabytes * 1024 * 1024 && accept.split(',').some((ending) => f.name.toLowerCase().endsWith(ending)));
        onPick(good, good.length < files.length ? `${files.length > 1 ? 'Sebagian file di-skip' : 'File ini tidak bisa dipakai'}. Gunakan ${limit}.` : undefined);
    };
    return (
        <div
            onDragOver={(e) => {
                e.preventDefault();
                setOver(true);
            }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => {
                e.preventDefault();
                setOver(false);
                if (!disabled) pick(e.dataTransfer.files);
            }}
            className={clsx('flex flex-wrap items-center gap-x-4 gap-y-3 rounded-lg border border-dashed p-4 transition-colors', over ? 'border-primary bg-primary-soft' : 'border-input bg-field')}
        >
            <Button variant="outline" disabled={disabled} onClick={() => input.current!.click()}>
                <Upload /> Pilih file
            </Button>
            <p className="min-w-0 flex-1 basis-52 text-xs text-caption-foreground">
                atau drag ke sini. {limit}
                {multiple && ' per file'}.
            </p>
            <input
                ref={input}
                type="file"
                multiple={multiple}
                hidden
                accept={accept}
                aria-label={label}
                onChange={(e) => {
                    pick(e.target.files);
                    e.target.value = '';
                }}
            />
        </div>
    );
}

/** what: tugas atau pengeluaran, sama dengan akhiran alamatnya. */
export function ImportModal({ projectId, what, onClose }: { projectId: number; what: 'tugas' | 'pengeluaran'; onClose: () => void }) {
    const form = useForm<{ file: File | null }>({ file: null });
    const [problem, setProblem] = useState<string>();
    const noun = what === 'tugas' ? 'task' : 'expense';
    const url = what === 'tugas' ? `/tugas/proyek/${projectId}/impor/tugas` : `/proyek/${projectId}/impor/${what}`;
    const { file } = form.data;
    const error = problem ?? form.errors.file;
    return (
        <Modal title={`Import ${noun} dari Excel`} onClose={onClose}>
            <form
                className="space-y-4"
                onSubmit={(e) => {
                    e.preventDefault();
                    form.post(url, { preserveScroll: true, onSuccess: onClose });
                }}
            >
                <p className="text-secondary-foreground">
                    Isi file template, lalu upload di sini. {what === 'tugas' ? 'Semua task masuk dengan status To Do.' : 'Actual project langsung dihitung ulang.'} Yang sudah ada di project akan di-skip, dan bila ada baris yang error, tidak ada yang disimpan.
                </p>
                <a href={url} className={buttonClass({})}>
                    <Download /> Download template
                </a>
                <FileDrop
                    accept=".xlsx"
                    megabytes={5}
                    label={`File ${noun}`}
                    disabled={form.processing}
                    onPick={([picked], message) => {
                        form.clearErrors();
                        setProblem(message);
                        form.setData('file', picked ?? null);
                    }}
                />
                {file && (
                    <p className="flex items-center gap-2 text-xs">
                        <FileSpreadsheet aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                        <span className="min-w-0 truncate font-medium">{file.name}</span>
                        <span className="shrink-0 text-caption-foreground">{fileSize(file.size)}</span>
                    </p>
                )}
                {error && (
                    <p role="alert" className="max-h-48 overflow-y-auto rounded-lg bg-destructive-soft px-3 py-2 text-xs break-words whitespace-pre-line text-destructive-soft-foreground">
                        {error}
                    </p>
                )}
                <FormActions onCancel={onClose} busy={form.processing} disabled={!file}>
                    Import {noun}
                </FormActions>
            </form>
        </Modal>
    );
}
