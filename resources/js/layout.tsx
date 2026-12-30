import { Link, router, usePage } from '@inertiajs/react';
import clsx from 'clsx';
import { Bell, CalendarDays, ClipboardCheck, FolderKanban, House, LayoutGrid, ListChecks, LogOut, Menu, Moon, Plus, RotateCcw, Search, Settings, Sun, Target, UserCog, Users, X, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { CommandBox } from './command';
import { LogoKalla } from './logo';
import { NewTask } from './new-task';
import { daysBetween, shortDate } from './format';
import { PasswordForm } from './password-form';
import type { Account, SharedProps } from './types';
import { Avatar, Badge, Button, ConfirmButton, Dot, LinkButton, Modal } from './ui';

type Page = [string, string, LucideIcon];
const NAV: Page[] = [
    ['/', 'Dashboard', House],
    ['/ringkasan', 'Overview', LayoutGrid],
    ['/proyek', 'Project', FolderKanban],
    ['/tugas', 'Task', ListChecks],
    ['/tim', 'Tim', Users],
    ['/kalender', 'Calendar', CalendarDays],
    ['/kinerja', 'Performance', Target],
    ['/persetujuan', 'Approval', ClipboardCheck],
    ['/pengaturan', 'Settings', Settings],
];
/** Halaman yang bukan urusan peran itu tidak masuk menunya. Alamatnya tetap bisa dibuka lewat tautan. */
const HIDDEN: Record<NonNullable<SharedProps['user']>['role'], string[]> = {
    kepala_ict: [],
    manajer: ['/ringkasan'],
    anggota: ['/ringkasan', '/kinerja', '/persetujuan'],
    pengguna: ['/ringkasan', '/tugas', '/tim', '/persetujuan'],
};
const ACCOUNTS: Page = ['/akun', 'Akun', UserCog];
/** Yang muat di bilah bawah ponsel. Kepala ICT lebih sering memutuskan pengajuan daripada mengubah pengaturan; Pengaturan tetap ada di menu atas. */
const bottomFor = (role: NonNullable<SharedProps['user']>['role']) => ['/', '/proyek', '/tugas', '/tim', role === 'kepala_ict' ? '/persetujuan' : '/pengaturan'];
function pagesFor(user: NonNullable<SharedProps['user']>): Page[] {
    return [...NAV.filter(([href]) => !HIDDEN[user.role].includes(href)), ...(user.managesAccounts ? [ACCOUNTS] : [])];
}
const isActive = (href: string, path: string) => (href === '/' ? path === '/' : path.startsWith(href));

// Titik klik terakhir, asal lingkaran saat ganti tema.
let pointer = { x: innerWidth, y: 0 };
addEventListener('pointerdown', (e) => (pointer = { x: e.clientX, y: e.clientY }), { capture: true, passive: true });

export function setTheme(dark: boolean) {
    const root = document.documentElement;
    const apply = () => {
        root.classList.toggle('dark', dark);
        localStorage.setItem('tema', dark ? 'gelap' : 'terang');
    };
    if (!('startViewTransition' in document) || matchMedia('(prefers-reduced-motion: reduce)').matches) return apply();
    root.style.setProperty('--tx', `${pointer.x}px`);
    root.style.setProperty('--ty', `${pointer.y}px`);
    root.classList.add('ganti-tema');
    document.startViewTransition(apply).finished.finally(() => root.classList.remove('ganti-tema'));
}

function Count({ n, label, className }: { n: number; label: string; className: string }) {
    return (
        <span key={n} className={clsx('pop rounded-full text-xs font-bold tabular-nums', className)}>
            {n > 99 ? '99+' : n}
            <span className="sr-only"> {label}</span>
        </span>
    );
}

const menuCount = 'bg-accent-soft px-2 py-px text-accent-text';

export function useDark() {
    const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'));
    // Tema juga bisa diganti dari kotak perintah.
    useEffect(() => {
        const watch = new MutationObserver(() => setDark(document.documentElement.classList.contains('dark')));
        watch.observe(document.documentElement, { attributeFilter: ['class'] });
        return () => watch.disconnect();
    }, []);
    return dark;
}

export function ThemeToggle() {
    const dark = useDark();
    return (
        <Button icon onClick={() => setTheme(!dark)} aria-label={dark ? 'Pakai light mode' : 'Pakai dark mode'} title={dark ? 'Light mode' : 'Dark mode'}>
            {dark ? <Sun /> : <Moon />}
        </Button>
    );
}

/** Akun contoh per unit. Unit yang dipakai di alur demo muncul paling atas. */
export function AccountOptions({ accounts }: { accounts: Account[] }) {
    return [...new Set(accounts.map((a) => a.unit))].map((unit) => (
        <optgroup key={unit} label={unit ?? 'Departemen ICT'}>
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
    const [path] = url.split('?');
    const [password, setPassword] = useState(false);
    return (
        <div className="flex h-full flex-col">
            <div className="relative flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-5 pt-4 not-hover:not-focus-within:[scrollbar-color:transparent_transparent]">
                <nav aria-label="Menu utama" className="space-y-1">
                    {pagesFor(user).map(([href, label, Icon]) => {
                        const active = isActive(href, path);
                        return (
                            <Link
                                key={href}
                                href={href}
                                onClick={onNavigate}
                                aria-current={active ? 'page' : undefined}
                                className={clsx(
                                    'flex items-center gap-3 rounded-lg border px-3.5 py-2 text-sm font-medium transition-colors',
                                    active ? 'border-sidebar-accent-border bg-sidebar-accent text-sidebar-accent-foreground' : 'border-transparent text-sidebar-foreground hover:bg-secondary hover:text-foreground',
                                )}
                            >
                                <Icon aria-hidden className={clsx('size-[18px] shrink-0', active && 'text-sidebar-primary')} />
                                <span className="flex-1">{label}</span>
                                {href === '/persetujuan' && user.toDecide > 0 && <Count n={user.toDecide} label="menunggu approval Anda" className={menuCount} />}
                                {active && <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-sidebar-primary shadow-glow-dot" />}
                            </Link>
                        );
                    })}
                </nav>

                <RunningProjects onNavigate={onNavigate} />

                {props.demo && (
                    <div className="mt-auto space-y-2 border-t pt-4">
                        <label className="block text-xs font-medium text-caption-foreground">
                            View as
                            <select
                                className="control mt-1.5"
                                value={props.accounts.find((a) => a.name === user.name)?.email ?? ''}
                                onChange={(e) => router.post('/demo/masuk', { email: e.target.value })}
                            >
                                <AccountOptions accounts={props.accounts} />
                            </select>
                        </label>
                        {user.role === 'kepala_ict' && (
                            <ConfirmButton
                                variant="ghost"
                                className="w-full"
                                method="post"
                                url="/demo/reset"
                                title="Reset data demo?"
                                body="Semua perubahan pada project dan calendar, termasuk evidence yang di-upload, akan hilang. Akun demo kembali ke role dan unit awalnya. Akun yang Anda tambahkan tetap ada."
                                confirm="Reset"
                            >
                                <RotateCcw /> Reset data demo
                            </ConfirmButton>
                        )}
                    </div>
                )}
            </div>
            {/* Akun dan logout selalu terlihat, menu di atasnya yang digulir. */}
            <div className="flex items-center gap-2.5 border-t border-sidebar-border px-5 py-3">
                <button type="button" title="Ganti password" aria-haspopup="dialog" onClick={() => setPassword(true)} className="-m-1.5 flex min-w-0 flex-1 items-center gap-2.5 rounded-lg p-1.5 text-left transition-colors hover:bg-secondary">
                    <Avatar name={user.name} self />
                    <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{user.name}</span>
                        <span className="block text-xs text-caption-foreground">{user.unit ? `${user.roleLabel}, ${user.unit}` : user.roleLabel}</span>
                        <span className="sr-only">Ganti password</span>
                    </span>
                </button>
                <Button variant="ghost" icon aria-label="Logout" title="Logout" onClick={() => router.post('/keluar')}>
                    <LogOut />
                </Button>
            </div>
            {password && (
                <Modal title="Ganti password" onClose={() => setPassword(false)}>
                    <PasswordForm onCancel={() => setPassword(false)} />
                </Modal>
            )}
        </div>
    );
}

function MobileMenu({ onClose }: { onClose: () => void }) {
    const ref = useRef<HTMLDialogElement>(null);
    useEffect(() => {
        ref.current!.showModal();
    }, []);
    return (
        <dialog ref={ref} aria-label="Menu" onClose={onClose} onClick={(e) => e.target === e.currentTarget && onClose()} className="open:animate-[slide-in_350ms_var(--ease-in-out)] m-0 h-dvh max-h-none w-72 border-r bg-sidebar p-0">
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

/** Proyek berjalan di menu samping, lalu yang paling dekat selesai. */
function RunningProjects({ onNavigate }: { onNavigate?: () => void }) {
    const { url, props } = usePage<SharedProps>();
    const { running, today, user } = props;
    if (!running.length) return null;
    const next = [...running].filter((p) => p.end >= today).sort((a, b) => a.end.localeCompare(b.end))[0];
    const part = next?.tasks ? Math.round((next.done / next.tasks) * 100) : 0;
    return (
        <div className="space-y-4">
            <nav aria-label="Project aktif">
                <div className="flex items-center justify-between border-t px-3.5 pt-4 pb-1">
                    <h2 className="text-xs font-medium text-caption-foreground">Project aktif</h2>
                    {user!.canPropose && (
                        <Link href="/proyek" onClick={onNavigate} aria-label="Usulkan project baru" className="-my-1.5 -mr-1.5 rounded-md p-1.5 text-caption-foreground hover:text-foreground">
                            <Plus aria-hidden className="size-4" />
                        </Link>
                    )}
                </div>
                <ul>
                    {running.slice(0, 5).map((p) => (
                        <li key={p.id}>
                            <Link href={`/proyek/${p.id}`} onClick={onNavigate} aria-current={url === `/proyek/${p.id}` ? 'page' : undefined} className="flex items-center gap-3 rounded-lg px-3.5 py-1.5 text-sm text-sidebar-foreground hover:bg-secondary hover:text-foreground aria-[current=page]:bg-secondary">
                                <Dot color={p.color} />
                                <span className="min-w-0 flex-1 truncate">{p.name}</span>
                                {p.late > 0 && <Count n={p.late} label="task overdue" className="bg-destructive-soft px-2 py-px text-destructive-soft-foreground" />}
                            </Link>
                        </li>
                    ))}
                </ul>
                {running.length > 5 && (
                    <Link href="/proyek" onClick={onNavigate} className="block rounded-md px-3.5 py-1.5 text-xs text-primary-text hover:underline">
                        Semua {running.length} project
                    </Link>
                )}
            </nav>
            {next && (
                <Link href={`/proyek/${next.id}`} onClick={onNavigate} className="flex items-center gap-3 rounded-xl border bg-card p-3 hover:bg-secondary">
                    <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-full text-xs font-bold tabular-nums" style={{ background: `radial-gradient(closest-side, var(--color-card) 76%, transparent 77%), conic-gradient(color-mix(in srgb, var(--color-primary) 45%, transparent), #00c964 ${part}%, var(--color-track) 0)`, filter: 'drop-shadow(0 0 4px color-mix(in srgb, var(--color-primary) 45%, transparent))' }}>
                        {part}%
                    </span>
                    <span className="min-w-0">
                        <span className="block text-xs text-caption-foreground">Deadline terdekat</span>
                        <span className="block truncate text-sm font-semibold">{next.name}</span>
                        <span className="block text-xs text-caption-foreground tabular-nums">
                            {shortDate(next.end)}, {daysBetween(today, next.end)} hari lagi
                            <span className="sr-only">, {part}% done</span>
                        </span>
                    </span>
                </Link>
            )}
        </div>
    );
}

function Notifications({ unread }: { unread: number }) {
    return (
        <LinkButton icon href="/notifikasi" aria-label={unread ? `Notifikasi, ${unread} unread` : 'Notifikasi'} className="relative">
            <Bell />
            {unread > 0 && <Count n={unread} label="unread" className="absolute -top-2 -right-2 bg-accent px-1.5 text-accent-foreground" />}
        </LinkButton>
    );
}

function Toast() {
    const { props, url } = usePage<SharedProps>();
    const [shown, setShown] = useState<{ at: number; text: string; undo: SharedProps['undo']; proof: string | null } | null>(null);
    // props baru di setiap kunjungan, jadi pesan yang sama dua kali tetap muncul dua kali.
    useEffect(() => {
        if (props.message) setShown({ at: Date.now(), text: props.message, undo: props.undo, proof: props.proof });
    }, [props]);
    useEffect(() => {
        if (!shown) return;
        const timer = setTimeout(() => setShown(null), shown.undo ? 8000 : 3000);
        return () => clearTimeout(timer);
    }, [shown]);
    return (
        <div role="status" className="pointer-events-none fixed inset-x-4 bottom-24 z-50 flex justify-end lg:bottom-6">
            {shown && (
                <p key={shown.at} className="relative flex enter items-center gap-2.5 rounded-xl border border-primary-soft-border bg-popover px-4 py-3 text-sm font-medium shadow-overlay">
                    {shown.undo && <span aria-hidden className="absolute inset-x-4 bottom-0 h-0.5 origin-left rounded-full bg-primary motion-reduce:hidden" style={{ animation: 'drain 8s linear forwards' }} />}
                    <span aria-hidden className="size-2 shrink-0 rounded-full bg-primary" />
                    {shown.text}
                    {/* Di halaman tugasnya sendiri kotak unggahnya sudah ada. */}
                    {shown.proof && shown.proof !== url.split('?')[0] && (
                        <Link href={shown.proof} onClick={() => setShown(null)} className="pointer-events-auto -my-2 rounded-md px-2 py-2 font-semibold text-primary-text underline-offset-4 hover:underline">
                            Upload evidence
                        </Link>
                    )}
                    {shown.undo && (
                        <button
                            type="button"
                            className="pointer-events-auto -my-2 -mr-2 rounded-md px-2 py-2 font-semibold text-primary-text underline-offset-4 hover:underline"
                            onClick={() => {
                                router.patch(shown.undo!.url, shown.undo!.data, { preserveScroll: true });
                                setShown(null);
                            }}
                        >
                            Undo
                        </button>
                    )}
                </p>
            )}
        </div>
    );
}

/**
 * Perubahan dari perangkat lain muncul tanpa memuat ulang halaman. Tiap 15 detik hanya tandanya yang ditanyakan,
 * isi halaman diambil bila tandanya berubah. Paling lama 10 menit sekali tetap diambil, karena sebagian isi mengikuti jam.
 */
function usePulse() {
    const { props } = usePage<SharedProps>();
    const shown = useRef({ pulse: props.pulse, at: 0 });
    // Penyegaran di tengah penyimpanan bisa mengambil pesan yang ditujukan untuk penyimpanan itu.
    const visits = useRef(0);
    useEffect(() => {
        const stop = [router.on('start', () => void visits.current++), router.on('finish', () => void visits.current--)];
        return () => stop.forEach((off) => off());
    }, []);
    useEffect(() => {
        shown.current = { pulse: props.pulse, at: Date.now() };
    }, [props]);
    useEffect(() => {
        const timer = setInterval(async () => {
            if (document.hidden || visits.current > 0) return;
            const response = await fetch('/denyut', { headers: { Accept: 'application/json' } }).catch(() => null);
            // Sesi yang sudah habis dibawa ke halaman masuk. Gangguan lain dicoba lagi pada putaran berikutnya.
            if (response?.status === 401) return router.reload();
            if (!response?.ok || visits.current > 0) return;
            const { pulse } = (await response.json()) as { pulse: string };
            if (pulse !== shown.current.pulse || Date.now() - shown.current.at > 600_000) router.reload();
        }, 15_000);
        return () => clearInterval(timer);
    }, []);
}

export function Layout({ children }: { children: ReactNode }) {
    const [menu, setMenu] = useState(false);
    const { url, props } = usePage<SharedProps>();
    const { user, demo, workspace } = props;
    const unread = user!.unread;
    const [box, setBox] = useState<'cari' | 'tugas' | null>(null);
    const search = () => setBox('cari');
    useEffect(() => {
        const key = (e: KeyboardEvent) => {
            if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'k') return;
            e.preventDefault();
            // Tidak menutupi formulir yang sedang diisi.
            if (!document.querySelector('dialog[open]')) search();
        };
        window.addEventListener('keydown', key);
        return () => window.removeEventListener('keydown', key);
    }, []);
    usePulse();
    return (
        <div className="lg:grid lg:grid-cols-[16rem_minmax(0,1fr)]">
            <a href="#isi" className="sr-only z-50 rounded-md bg-primary px-4 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3">
                Skip ke konten
            </a>
            <aside className="sticky top-0 hidden h-dvh flex-col border-r border-sidebar-border bg-sidebar lg:flex">
                <div className="px-6 pt-6 pb-2">
                    <Brand />
                    <p className="mt-2 truncate text-xs text-caption-foreground">{workspace}</p>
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
                        {demo && (
                            <Badge tone="warning" className="max-[26rem]:hidden">
                                Data demo
                            </Badge>
                        )}
                        <Button icon onClick={search} aria-label="Cari">
                            <Search />
                        </Button>
                        <Notifications unread={unread} />
                        <ThemeToggle />
                    </div>
                </div>
                <div className="hidden items-center gap-3 px-8 pt-5 lg:flex">
                    <button type="button" aria-haspopup="dialog" onClick={search} className="flex w-full max-w-md items-center gap-3 rounded-lg border border-input bg-field px-3.5 py-2.5 text-sm text-caption-foreground transition-colors hover:bg-muted-hover hover:text-foreground">
                        <Search aria-hidden className="size-[18px] shrink-0" />
                        <span className="flex-1 text-left">Cari atau jalankan command</span>
                        <kbd className="rounded-sm border border-border-control px-1.5 text-xs">Ctrl K</kbd>
                    </button>
                    <span className="ml-auto flex items-center gap-3">
                        {demo && <Badge tone="warning">Data demo</Badge>}
                        <Notifications unread={unread} />
                        <ThemeToggle />
                        {user!.role === 'manajer' && (
                            <Button variant="primary" onClick={() => setBox('tugas')}>
                                <Plus aria-hidden /> Task baru
                            </Button>
                        )}
                    </span>
                </div>
                <main id="isi" className="px-4 pt-4 pb-24 sm:px-6 lg:px-8 lg:pt-5 lg:pb-16">
                    {children}
                </main>
            </div>
            <nav aria-label="Menu bawah" className="fixed inset-x-3 bottom-3 z-40 flex justify-around rounded-2xl border border-sidebar-border bg-sidebar p-1.5 shadow-overlay lg:hidden">
                {pagesFor(user!)
                    .filter(([href]) => bottomFor(user!.role).includes(href))
                    .map(([href, label, Icon]) => {
                        const active = isActive(href, url.split('?')[0]);
                        return (
                            <Link key={href} href={href} aria-current={active ? 'page' : undefined} className={clsx('flex flex-1 flex-col items-center gap-1 rounded-xl border py-1.5 text-xs font-medium', active ? 'border-sidebar-accent-border bg-sidebar-accent text-sidebar-accent-foreground' : 'border-transparent text-sidebar-foreground')}>
                                <Icon aria-hidden className="size-[18px]" />
                                {label}
                            </Link>
                        );
                    })}
            </nav>
            {menu && <MobileMenu onClose={() => setMenu(false)} />}
            {box === 'cari' && <CommandBox pages={[...pagesFor(user!), ['/notifikasi', 'Notifikasi', Bell]]} onNewTask={user!.role === 'manajer' ? () => setBox('tugas') : undefined} onTheme={() => setTheme(!document.documentElement.classList.contains('dark'))} onClose={() => setBox(null)} />}
            {box === 'tugas' && <NewTask onClose={() => setBox(null)} />}
            <Toast />
        </div>
    );
}
