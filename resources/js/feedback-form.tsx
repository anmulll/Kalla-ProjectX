import { useForm } from '@inertiajs/react';
import { Button, Field } from './ui';

export function FeedbackForm({ projectId, onCancel, onSent }: { projectId: number; onCancel?: () => void; onSent?: () => void }) {
    const form = useForm({ body: '' });
    return (
        <form
            className="space-y-3"
            onSubmit={(e) => {
                e.preventDefault();
                form.post(`/proyek/${projectId}/feedback`, {
                    preserveScroll: true,
                    onSuccess: () => {
                        form.reset();
                        onSent?.();
                    },
                });
            }}
        >
            <Field label="Tulis feedback" error={form.errors.body}>
                {(p) => (
                    <textarea
                        {...p}
                        rows={3}
                        required
                        autoFocus={!!onCancel}
                        maxLength={2000}
                        value={form.data.body}
                        onChange={(e) => form.setData('body', e.target.value)}
                        placeholder="Pertanyaan atau arahan untuk tim project"
                    />
                )}
            </Field>
            <div className="flex justify-end gap-2">
                {onCancel && <Button onClick={onCancel}>Batal</Button>}
                <Button type="submit" variant="primary" disabled={form.processing}>
                    {form.processing ? 'Mengirim…' : 'Kirim feedback'}
                </Button>
            </div>
        </form>
    );
}
