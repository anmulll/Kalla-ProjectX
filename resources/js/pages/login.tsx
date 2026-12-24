import { Head, router, useForm, usePage } from '@inertiajs/react';
import { ChevronRight } from 'lucide-react';
import { AccountOptions, Brand, ThemeToggle } from '../layout';
import type { SharedProps } from '../types';
import { Avatar, Badge, Button, Field } from '../ui';

export default function Login() {
    const { demo, accounts } = usePage<SharedProps>().props;
    const form = useForm({ email: '', password: '' });
    return (
        <main className="flex min-h-dvh items-center justify-center p-4">
            <Head title="Masuk" />
            <div className="fixed top-4 right-4">
                <ThemeToggle />
            </div>
            <div className="w-full max-w-md rounded-xl border bg-card p-6 sm:p-8">
                <Brand />
                <h1 className="mt-8 text-xl font-semibold tracking-tight">Masuk ke ProjectX</h1>
                <p className="mt-1 text-caption-foreground">Pantau proyek, tugas, dan persetujuan semua unit bisnis dan departemen.</p>

                <form
                    className="mt-6 space-y-4"
                    onSubmit={(e) => {
                        e.preventDefault();
                        form.post('/masuk', { onError: () => form.reset('password') });
                    }}
                >
                    <Field label="Email" error={form.errors.email}>
                        {(p) => <input {...p} type="email" autoComplete="username" required value={form.data.email} onChange={(e) => form.setData('email', e.target.value)} />}
                    </Field>
                    <Field label="Kata sandi" error={form.errors.password}>
                        {(p) => <input {...p} type="password" autoComplete="current-password" required value={form.data.password} onChange={(e) => form.setData('password', e.target.value)} />}
                    </Field>
                    <Button type="submit" variant="primary" className="w-full" disabled={form.processing}>
                        {form.processing ? 'Memeriksa…' : 'Masuk'}
                    </Button>
                </form>

                {demo && (
                    <section className="mt-8 border-t pt-6" aria-labelledby="masuk-cepat">
                        <div className="mb-3 flex items-center justify-between">
                            <h2 id="masuk-cepat" className="font-semibold">
                                Atau masuk sebagai
                            </h2>
                            <Badge tone="warning">Data contoh</Badge>
                        </div>
                        <ul className="-mx-2">
                            {accounts.filter((a) => a.story).map((a) => (
                                <li key={a.email}>
                                    <button type="button" onClick={() => router.post('/demo/masuk', { email: a.email })} className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition-colors hover:bg-muted-hover">
                                        <Avatar name={a.name} />
                                        <span className="min-w-0 flex-1">
                                            <span className="block font-medium">{a.role}</span>
                                            <span className="block truncate text-xs text-caption-foreground">{a.unit ? `${a.name}, ${a.unit}` : a.name}</span>
                                        </span>
                                        <ChevronRight aria-hidden className="size-4 text-muted-foreground" />
                                    </button>
                                </li>
                            ))}
                        </ul>
                        <label className="mt-4 block text-xs font-medium text-caption-foreground">
                            Dari unit lain
                            <select required className="control mt-1.5" value="" onChange={(e) => router.post('/demo/masuk', { email: e.target.value })}>
                                <option value="" disabled>
                                    Pilih unit dan peran
                                </option>
                                <AccountOptions accounts={accounts.filter((a) => !a.story)} />
                            </select>
                        </label>
                    </section>
                )}
            </div>
        </main>
    );
}
