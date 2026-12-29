import { Head } from '@inertiajs/react';
import { Brand } from '../layout';
import { LinkButton } from '../ui';

const MESSAGES: Record<number, [string, string]> = {
    403: ['Anda tidak punya akses', 'Halaman atau action ini tidak tersedia untuk role Anda.'],
    404: ['Halaman tidak ditemukan', 'URL-nya salah, datanya sudah dihapus, atau project ini bukan untuk Anda.'],
    500: ['Terjadi error', 'Server gagal memproses request. Coba lagi sebentar lagi.'],
    503: ['Sedang maintenance', 'ProjectX akan kembali sebentar lagi.'],
};

export default function ErrorPage({ status }: { status: number }) {
    const [title, body] = MESSAGES[status] ?? MESSAGES[500];
    return (
        <main className="flex min-h-dvh items-center justify-center p-4">
            <Head title={title} />
            <div className="w-full max-w-md rounded-xl border bg-card p-6 sm:p-8">
                <Brand />
                <h1 className="mt-8 text-xl font-semibold tracking-tight">{title}</h1>
                <p className="mt-1 mb-6 text-caption-foreground">{body}</p>
                <LinkButton href="/" variant="primary">
                    Ke Dashboard
                </LinkButton>
            </div>
        </main>
    );
}
