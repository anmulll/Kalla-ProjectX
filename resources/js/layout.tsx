import { Link, router, usePage, usePoll } from '@inertiajs/react';
import clsx from 'clsx';
import { Bell, CalendarDays, CheckCircle2, ClipboardCheck, FolderKanban, LayoutGrid, ListChecks, LogOut, Menu, Moon, RotateCcw, Search, Sun, X, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { LogoKalla } from './logo';
import type { Account, SharedProps } from './types';
import { Avatar, Badge, Button, ConfirmButton, LinkButton } from './ui';

const NAV: [string, string, LucideIcon][] = [
    ['/', 'Ringkasan', LayoutGrid],
    ['/proyek', 'Proyek', FolderKanban],
    ['/tugas', 'Tugas', ListChecks],
    ['/kalender', 'Kalender', CalendarDays],
    ['/persetujuan', 'Persetujuan', ClipboardCheck],
    ['/notifikasi', 'Notifikasi', Bell],
];

function Count({ n, label, className }: { n: number; label: string; className?: string }) {
    return (
        <span className={clsx('rounded-full bg-accent px-2 text-xs font-bold text-accent-foreground tabular-nums', className)}>
            {n > 99 ? '99+' : n}
            <span className="sr-only"> {label}</span>
        </span>
    );
}

export function ThemeToggle() {
    const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'));
    const toggle = () => {
        document.documentElement.classList.toggle('dark', !dark);
        localStorage.setItem('tema', dark ? 'terang' : 'gelap');
        setDark(!dark);
    };
    return (
        <Button icon onClick={toggle} aria-label={dark ? 'Pakai mode terang' : 'Pakai mode gelap'} title={dark ? 'Mode terang' : 'Mode gelap'}>
            {dark ? <Sun /> : <Moon />}
        </Button>
    );
}

/** Akun contoh per unit. Unit yang dipakai di alur demo muncul paling atas. */
export function AccountOptions({ accounts }: { accounts: Account[] }) {
    return [...new Set(accounts.map((a) => a.unit))].map((unit) => (
        <optgroup key={unit} label={unit ?? 'Seluruh unit'}>
            {accounts
                .filter((a) => a.unit === unit)
                .map((a) => (
                    <option key={a.email} value={a.email}>
                        {a.role}, {a.name}
                    </option>
                ))}
        </optgroup>
    ));
}

export function Brand() {
    return (
        <span className="flex items-center gap-3">
            <LogoKalla className="h-6 w-auto" />
            <span className="border-l border-border-strong pl-3 text-base font-semibold tracking-tight">ProjectX</span>
        </span>
    );
}

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
    const { url, props } = usePage<SharedProps>();
    const user = props.user!;
    const path = url.split('?')[0];
    return (
        <div className="flex h-full flex-col justify-between gap-6 overflow-y-auto p-5">
            <nav aria-label="Menu utama" className="space-y-1.5">
                <Link
                    href="/cari"
                    onClick={onNavigate}
                    aria-current={path === '/cari' ? 'page' : undefined}
                    className="mb-3! flex items-center gap-3 rounded-lg border border-input bg-field px-3.5 py-2.5 text-sm text-caption-foreground transition-colors hover:bg-muted-hover hover:text-foreground aria-[current]:border-sidebar-accent-border aria-[current]:text-foreground"
                >
                    <Search aria-hidden className="size-[18px] shrink-0" />
                    Cari di semua proyek
                </Link>
                {NAV.map(([href, label, Icon]) => {
                    const active = href === '/' ? path === '/' : path.startsWith(href);
                    return (
                        <Link
                            key={href}
                            href={href}
                            onClick={onNavigate}
                            aria-current={active ? 'page' : undefined}
                            className={clsx(
                                'flex items-center gap-3 rounded-lg border px-3.5 py-2.5 text-sm font-medium transition-colors',
                                active ? 'border-sidebar-accent-border bg-sidebar-accent text-sidebar-accent-foreground' : 'border-transparent text-sidebar-foreground hover:bg-secondary hover:text-foreground',
                            )}
                        >
                            <Icon aria-hidden className={clsx('size-[18px] shrink-0', active && 'text-sidebar-primary')} />
                            {label}
                            {href === '/persetujuan' && user.toDecide > 0 && <Count n={user.toDecide} label="menunggu keputusan Anda" className="ml-auto" />}
                            {href === '/notifikasi' && user.unread > 0 && <Count n={user.unread} label="belum dibaca" className="ml-auto" />}
                        </Link>
                    );
                })}
            </nav>

            <div className="space-y-4">
                <div className="hidden items-center justify-between lg:flex">
                    <Badge tone="warning">Data contoh</Badge>
                    <ThemeToggle />
                </div>
                {props.demo && (
                    <div className="space-y-2 border-t pt-4">
                        <label className="block text-xs font-medium text-caption-foreground">
                            Lihat sebagai
                            <select
                                className="control mt-1.5"
                                value={props.accounts.find((a) => a.name === user.name)?.email ?? ''}
                                onChange={(e) => router.post('/demo/masuk', { email: e.target.value })}
                            >
                                <AccountOptions accounts={props.accounts} />
                            </select>
                        </label>
                        {user.role === 'direksi' && (
                            <ConfirmButton
                                variant="ghost"
                                className="w-full"
                                method="post"
                                url="/demo/reset"
                                title="Kembalikan data contoh?"
                                body="Semua perubahan pada proyek dan kalender, termasuk bukti yang diunggah, akan hilang. Akun tidak berubah."
                                confirm="Kembalikan"
                            >
                                <RotateCcw /> Kembalikan data contoh
                            </ConfirmButton>
                        )}
                    </div>
                )}
                <div className="flex items-center gap-2.5 border-t pt-4">
                    <Avatar name={user.name} />
                    <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">{user.name}</p>
                        <p className="text-xs text-caption-foreground">{user.unit ? `${user.roleLabel}, ${user.unit}` : user.roleLabel}</p>
                    </div>
                    <Button variant="ghost" icon aria-label="Keluar" title="Keluar" onClick={() => router.post('/keluar')}>
                        <LogOut />
                    </Button>
                </div>
            </div>
        </div>
    );
}

function MobileMenu({ onClose }: { onClose: () => void }) {
    const ref = useRef<HTMLDialogElement>(null);
    useEffect(() => {
        ref.current!.showModal();
    }, []);
    return (
        <dialog ref={ref} aria-label="Menu" onClose={onClose} onClick={(e) => e.target === e.currentTarget && onClose()} className="m-0 h-dvh max-h-none w-72 border-r bg-sidebar p-0">
            <div className="flex h-full flex-col">
                <div className="flex items-center justify-between px-5 pt-4">
                    <Brand />
                    <Button variant="ghost" icon onClick={onClose} aria-label="Tutup menu">
                        <X />
                    </Button>
                </div>
                <div className="min-h-0 flex-1">
                    <Sidebar onNavigate={onClose} />
                </div>
            </div>
        </dialog>
    );
}

function Toast() {
    const { props } = usePage<SharedProps>();
    const [shown, setShown] = useState<{ text: string } | null>(null);
    // props baru di setiap kunjungan, jadi pesan yang sama dua kali tetap muncul dua kali.
    useEffect(() => {
        if (props.message) setShown({ text: props.message });
    }, [props]);
    useEffect(() => {
        if (!shown) return;
        const timer = setTimeout(() => setShown(null), 4000);
        return () => clearTimeout(timer);
    }, [shown]);
    return (
        <div role="status" className="pointer-events-none fixed inset-x-4 bottom-6 z-50 flex justify-end">
            {shown && (
                <p className="flex items-center gap-2.5 rounded-xl border border-primary-soft-border bg-popover px-4 py-3 text-sm font-medium shadow-overlay">
                    <CheckCircle2 aria-hidden className="size-4 text-primary-icon" />
                    {shown.text}
                </p>
            )}
        </div>
    );
}

export function Layout({ children }: { children: ReactNode }) {
    const [menu, setMenu] = useState(false);
    const unread = usePage<SharedProps>().props.user!.unread;
    // Perubahan dari perangkat lain muncul tanpa memuat ulang halaman.
    usePoll(15_000);
    return (
        <div className="lg:grid lg:grid-cols-[16rem_minmax(0,1fr)]">
            <a href="#isi" className="sr-only z-50 rounded-md bg-primary px-4 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3">
                Langsung ke isi
            </a>
            <aside className="sticky top-0 hidden h-dvh flex-col border-r border-sidebar-border bg-sidebar lg:flex">
                <div className="px-6 pt-6 pb-2">
                    <Brand />
                </div>
                <div className="min-h-0 flex-1">
                    <Sidebar />
                </div>
            </aside>
            <div className="min-w-0">
                <div className="flex items-center justify-between gap-3 px-4 pt-4 sm:px-6 lg:hidden">
                    <div className="flex items-center gap-3">
                        <Button icon onClick={() => setMenu(true)} aria-label="Buka menu">
                            <Menu />
                        </Button>
                        <span className="font-semibold">ProjectX</span>
                    </div>
                    <div className="flex items-center gap-3">
                        <Badge tone="warning" className="max-[26rem]:hidden">
                            Data contoh
                        </Badge>
                        <LinkButton icon href="/cari" aria-label="Cari di semua proyek">
                            <Search />
                        </LinkButton>
                        <LinkButton icon href="/notifikasi" aria-label={unread ? `Notifikasi, ${unread} belum dibaca` : 'Notifikasi'} className="relative">
                            <Bell />
                            {unread > 0 && <Count n={unread} label="belum dibaca" className="absolute -top-2 -right-2 px-1.5!" />}
                        </LinkButton>
                        <ThemeToggle />
                    </div>
                </div>
                <main id="isi" className="px-4 pt-4 pb-16 sm:px-6 lg:px-8 lg:pt-8">
                    {children}
                </main>
            </div>
            {menu && <MobileMenu onClose={() => setMenu(false)} />}
            <Toast />
        </div>
    );
}
