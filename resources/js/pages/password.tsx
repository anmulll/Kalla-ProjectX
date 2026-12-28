import { Head, router, usePage } from '@inertiajs/react';
import { LogOut } from 'lucide-react';
import { Brand, ThemeToggle } from '../layout';
import { PasswordForm } from '../password-form';
import type { SharedProps } from '../types';
import { Button } from '../ui';

/** Muncul setelah masuk dengan kata sandi sementara. */
export default function Password() {
    const user = usePage<SharedProps>().props.user!;
    return (
        <main className="flex min-h-dvh items-center justify-center p-4">
            <Head title="Buat kata sandi" />
            <div className="fixed top-4 right-4">
                <ThemeToggle />
            </div>
            <div className="w-full max-w-md rounded-xl border bg-card p-6 sm:p-8">
                <Brand />
                <h1 className="mt-8 text-xl font-semibold tracking-tight">Buat kata sandi Anda</h1>
                <p className="mt-1 mb-6 text-caption-foreground">Halo, {user.name}. Kata sandi sementara hanya untuk masuk pertama kali. Buat yang hanya Anda ketahui.</p>
                <PasswordForm />
                <Button variant="ghost" className="mt-3 w-full" onClick={() => router.post('/keluar')}>
                    <LogOut /> Keluar
                </Button>
            </div>
        </main>
    );
}
