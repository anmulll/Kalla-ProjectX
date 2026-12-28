import { useForm, usePage } from '@inertiajs/react';
import type { SharedProps } from './types';
import { Button, Field, FormActions } from './ui';

/** onCancel kosong: pengguna masih memakai kata sandi sementara, jadi harus membuat yang baru dan tidak ditanya kata sandi lamanya. */
export function PasswordForm({ onCancel }: { onCancel?: () => void }) {
    const { demo } = usePage<SharedProps>().props;
    const form = useForm({ current_password: '', password: '', password_confirmation: '' });
    const input = (key: keyof typeof form.data, label: string, autoComplete: string, hint?: string) => (
        <Field label={label} error={form.errors[key]} hint={hint}>
            {(p) => <input {...p} type="password" autoComplete={autoComplete} required maxLength={72} value={form.data[key]} onChange={(e) => form.setData(key, e.target.value)} />}
        </Field>
    );
    return (
        <form
            className="space-y-4"
            onSubmit={(e) => {
                e.preventDefault();
                form.put('/kata-sandi', { preserveScroll: true, onSuccess: onCancel, onError: () => form.reset() });
            }}
        >
            {onCancel && input('current_password', 'Kata sandi sekarang', 'current-password', demo ? 'Akun contoh memakai kata sandi dari pengaturan server.' : undefined)}
            {input('password', 'Kata sandi baru', 'new-password', 'Minimal 8 karakter, berisi huruf dan angka.')}
            {input('password_confirmation', 'Ulangi kata sandi baru', 'new-password')}
            {onCancel ? (
                <FormActions onCancel={onCancel} busy={form.processing}>
                    Ganti kata sandi
                </FormActions>
            ) : (
                <Button type="submit" variant="primary" className="w-full" disabled={form.processing}>
                    {form.processing ? 'Menyimpan…' : 'Simpan dan lanjutkan'}
                </Button>
            )}
        </form>
    );
}
