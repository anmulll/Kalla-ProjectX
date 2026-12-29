import { Link, router } from '@inertiajs/react';
import clsx from 'clsx';
import { X, type LucideIcon } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useRef, useState, type ComponentProps, type CSSProperties, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { date, initials, thousands } from './format';
import type { Member, Project, Step, StepState, TaskStatus } from './types';

const buttonBase =
    'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md border text-sm transition active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0';
const buttonVariants = {
    primary: 'border-transparent bg-primary font-semibold text-primary-foreground shadow-glow-action hover:bg-primary-hover',
    outline: 'border-border-green bg-card font-medium text-foreground hover:bg-muted-hover',
    secondary: 'border-border-control bg-card font-medium text-caption-foreground hover:bg-muted-hover hover:text-foreground',
    danger: 'border-transparent bg-destructive font-semibold text-primary-foreground hover:bg-destructive-hover',
    ghost: 'border-transparent font-medium text-caption-foreground hover:bg-muted-hover hover:text-foreground',
};
type Look = { variant?: keyof typeof buttonVariants; icon?: boolean };
export const buttonClass = ({ variant = 'secondary', icon }: Look) => clsx(buttonBase, buttonVariants[variant], icon ? 'size-9' : 'min-h-9 px-3.5 py-1.5');

export function Button({ variant, icon, className, type = 'button', ...props }: ComponentProps<'button'> & Look) {
    return <button type={type} className={clsx(buttonClass({ variant, icon }), className)} {...props} />;
}

export function LinkButton({ variant, icon, className, ...props }: ComponentProps<typeof Link> & Look) {
    return <Link className={clsx(buttonClass({ variant, icon }), className as string)} {...props} />;
}

export type Tone = 'neutral' | 'success' | 'warning' | 'danger' | 'info';
export const badgeTones: Record<Tone, string> = {
    neutral: 'bg-muted text-secondary-foreground',
    success: 'bg-success-soft text-success-soft-foreground',
    warning: 'bg-warning-soft text-warning-soft-foreground',
    danger: 'bg-destructive-soft text-destructive-soft-foreground',
    info: 'bg-info-soft text-info-soft-foreground',
};

export function Badge({ tone = 'neutral', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
    return (
        <span className={clsx('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold', badgeTones[tone], className)}>
            <span aria-hidden className="size-1.5 rounded-full bg-current" />
            {children}
        </span>
    );
}

export const projectStatuses: Record<Project['status'], string> = {
    draf: 'Draf',
    diajukan: 'Menunggu persetujuan',
    persiapan: 'Persiapan',
    berjalan: 'Berjalan',
    ditunda: 'Ditunda',
    selesai: 'Selesai',
    ditolak: 'Ditolak',
    ditarik: 'Ditarik',
    dibatalkan: 'Dibatalkan',
};

export function projectState(p: Pick<Project, 'status' | 'condition' | 'daysLate'>): { tone: Tone; label: string } {
    if (p.status !== 'berjalan') return { tone: p.status === 'diajukan' || p.status === 'persiapan' ? 'info' : p.status === 'ditunda' ? 'warning' : 'neutral', label: projectStatuses[p.status] };
    if (p.condition === 'terlambat') return { tone: 'danger', label: `Terlambat ${p.daysLate} hari` };
    if (p.condition === 'berisiko') return { tone: 'warning', label: 'Berisiko' };
    return { tone: 'success', label: 'Sesuai jadwal' };
}

export const taskStates: Record<TaskStatus, { tone: Tone; label: string }> = {
    belum: { tone: 'neutral', label: 'Belum mulai' },
    berjalan: { tone: 'info', label: 'Berjalan' },
    terhambat: { tone: 'warning', label: 'Terhambat' },
    selesai: { tone: 'success', label: 'Selesai' },
};

/** footer menempel di dasar kartu, juga saat kartu ikut setinggi kartu di sebelahnya. */
/** fill: isi kartu memakai seluruh tinggi kartu, supaya daftarnya bisa merenggang mengikuti kartu di sebelahnya. */
export function Card({ title, note, action, footer, children, className, flush, fill, id }: { id?: string; title?: string; note?: ReactNode; action?: ReactNode; footer?: ReactNode; children: ReactNode; className?: string; flush?: boolean; fill?: boolean }) {
    return (
        <section id={id} className={clsx('rounded-xl border bg-card text-card-foreground fit:flex fit:min-h-0 fit:min-w-0 fit:flex-col', (footer || fill) && 'flex flex-col', className)}>
            {title && (
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 pt-5 pb-4 sm:px-6 fit:min-h-12 fit:gap-y-1 fit:px-5 fit:py-2">
                    <div className="flex flex-wrap items-baseline gap-x-3">
                        <h2 className="text-base font-semibold">{title}</h2>
                        {note && <span className="text-sm text-caption-foreground">{note}</span>}
                    </div>
                    {action}
                </div>
            )}
            <div className={clsx('fit:min-h-0 fit:grow fit:basis-0 fit:overflow-y-auto fit:[scrollbar-width:thin]', flush ? 'fit:*:[ul]:*:px-5 fit:*:[ul]:*:py-1.5 fit:*:[p]:px-5' : 'px-5 pb-5 sm:px-6 sm:pb-6 fit:px-5 fit:pb-4', !flush && !title && 'pt-5 sm:pt-6 fit:pt-3', fill && 'flex grow flex-col')}>{children}</div>
            {footer && <div className="mt-auto border-t border-border-faint px-5 py-4 sm:px-6 fit:px-5 fit:py-2">{footer}</div>}
        </section>
    );
}

/** Nilai batang yang disorot, dari Chart Bar KALLA: pil terang berpanah di atasnya. */
export const BarValue = ({ children }: { children: ReactNode }) => (
    <span aria-hidden className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-2.5 -translate-x-1/2 rounded-lg bg-inverse px-2.5 py-1 text-xs font-bold whitespace-nowrap text-inverse-foreground tabular-nums shadow-card">
        {children}
        <span className="absolute top-full left-1/2 -mt-1 size-2 -translate-x-1/2 rotate-45 bg-inverse" />
    </span>
);

/** Yang berubah berpindah ke tempat barunya, bukan hilang lalu muncul. Browser yang belum mendukung langsung menampilkan hasilnya. */
export function morph(change: () => void) {
    if (!('startViewTransition' in document) || matchMedia('(prefers-reduced-motion: reduce)').matches) return change();
    document.startViewTransition(() => flushSync(change));
}

/** Angka utama berhitung dari nilai sebelumnya (nol saat halaman dibuka). Teks sesudah angkanya dibiarkan; yang tidak diawali bilangan bulat tampil apa adanya. */
export function CountUp({ value }: { value: number | string }) {
    const [, digits, rest] = String(value).match(/^(\d+)(?![.,]?\d)(.*)$/) ?? [];
    const target = Number(digits ?? 0);
    const [shown, setShown] = useState(() => (matchMedia('(prefers-reduced-motion: reduce)').matches ? target : 0));
    const last = useRef(shown);
    useEffect(() => {
        const begin = last.current;
        const start = performance.now();
        const tick = (now: number) => {
            const part = Math.min(1, Math.max(0, (now - start) / 600));
            last.current = Math.round(begin + (target - begin) * (1 - (1 - part) ** 3));
            setShown(last.current);
            if (part < 1) frame = requestAnimationFrame(tick);
        };
        let frame = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(frame);
    }, [target]);
    return digits === undefined ? <>{value}</> : <>{shown + rest}</>;
}

/** Kartu satu angka utama. */
export function Figure({ label, value, children, className }: { label: string; value: ReactNode; children: ReactNode; className?: string }) {
    return (
        <section aria-label={label} className={clsx('flex flex-col justify-between gap-4 rounded-xl border bg-card p-4 sm:p-5 fit:justify-start fit:gap-3 fit:px-5 fit:py-3.5', className)}>
            <div>
                <h2 className="text-sm font-medium text-caption-foreground">{label}</h2>
                <p className="mt-1 text-metric font-bold tracking-tight tabular-nums fit:mt-0">{typeof value === 'string' || typeof value === 'number' ? <CountUp value={value} /> : value}</p>
            </div>
            {children}
        </section>
    );
}

export function PageHeader({ title, scope, children, actions }: { title: string; scope?: string; children?: ReactNode; actions?: ReactNode }) {
    return (
        <header className="mb-6 flex flex-wrap items-start justify-between gap-4 fit:mb-0 fit:flex-nowrap fit:items-center">
            <div className="min-w-0 fit:flex fit:flex-wrap fit:items-baseline fit:gap-x-4">
                <h1 className="text-xl font-semibold tracking-tight text-balance">
                    {title}
                    {scope && <span className="font-normal text-muted-foreground"> • {scope}</span>}
                </h1>
                {children && <div className="mt-1 text-sm text-caption-foreground fit:mt-0">{children}</div>}
            </div>
            {actions && <div className="flex flex-wrap gap-2 fit:shrink-0">{actions}</div>}
        </header>
    );
}

const progressTones = { success: 'glow-brand', danger: 'glow-danger' };

/** Batang utuh untuk uang dan waktu. Untuk tugas, pakai StepBar. */
export function Progress({ value, label, tone = 'success', className }: { value: number; label: string; tone?: keyof typeof progressTones; className?: string }) {
    const shown = Math.min(100, Math.max(0, value));
    return (
        <div role="progressbar" aria-label={label} aria-valuenow={shown} aria-valuemin={0} aria-valuemax={100} aria-valuetext={`${value}%`} className={clsx('h-1.5 rounded-full bg-track', className)}>
            <div className={clsx('h-full grow-in rounded-full transition-[width] duration-300', progressTones[tone])} style={{ width: `${shown}%` }} />
        </div>
    );
}

/** Potongan kosong. Token track terlalu samar di mode gelap bila potongannya harus bisa dihitung. */
const emptyStep = 'bg-track dark:bg-muted-foreground/30';

/** fill: titik di keterangan. bar: potongan batangnya. */
export const stepStates: Record<StepState, { label: string; fill: string; bar: string; text?: string }> = {
    selesai: { label: 'selesai', fill: 'bg-primary', bar: 'glow-brand' },
    terlambat: { label: 'terlambat', fill: 'bg-destructive', bar: 'glow-danger', text: 'font-semibold text-destructive-text' },
    terhambat: { label: 'terhambat', fill: 'bg-accent', bar: 'glow-gold', text: 'font-semibold text-accent-text' },
    berjalan: { label: 'berjalan', fill: 'bg-chart-3', bar: 'glow-info' },
    belum: { label: 'belum mulai', fill: emptyStep, bar: emptyStep },
};

const groupSteps = (steps: Step[]) => (Object.keys(stepStates) as StepState[]).map((state) => steps.filter((s) => s.state === state)).filter((list) => list.length);
const NAMED = 3;

/**
 * Potongan batang: satu tugas satu potongan, dengan keterangan tugas itu saat disorot.
 * Bila tugasnya lebih dari max, tugas yang keadaannya sama digabung supaya tidak menjadi garis tipis.
 * axis: letak batang di sumbu timeline dalam persen, dipakai untuk menggeser keterangan supaya tidak keluar layar.
 */
export function Steps({ steps, max = 12, axis }: { steps: Step[]; max?: number; axis?: { left: number; width: number; openEnd: boolean } }) {
    const parts = steps.length > max ? groupSteps(steps) : steps.map((s) => [s]);
    let before = 0;
    return (
        <span aria-hidden className={clsx('flex h-full gap-0.5', !axis && 'grow-in')}>
            {!parts.length && <span className={clsx('flex-1 rounded-xs', emptyStep)} />}
            {parts.map((list, i) => {
                const { state, title, phase, due } = list[0];
                const middle = (before + list.length / 2) / steps.length;
                before += list.length;
                return (
                    <span key={i} data-step className="group/step relative min-w-0 basis-0 before:absolute before:-inset-x-px before:-inset-y-1.5" style={{ flexGrow: list.length }}>
                        <span
                            className={clsx('block h-full rounded-xs group-hover/step:brightness-125', stepStates[state].bar, i === 0 && 'rounded-l-full', !axis?.openEnd && i === parts.length - 1 && 'rounded-r-full')}
                        />
                        <Tip step title={list.length > 1 ? `${list.length} tugas ${stepStates[state].label}` : title} at={axis ? (axis.left + axis.width * middle) / 100 : middle}>
                            {list.length > 1 ? (
                                <>
                                    {list.slice(0, NAMED).map((s, n) => (
                                        <span key={n}>{s.title}</span>
                                    ))}
                                    {list.length > NAMED && <span>dan {list.length - NAMED} lainnya</span>}
                                </>
                            ) : (
                                <>
                                    <span>Tahap {phase}</span>
                                    <span>
                                        <span className="inline-block first-letter:uppercase">{stepStates[state].label}</span>, tenggat {date(due)}
                                    </span>
                                </>
                            )}
                        </Tip>
                    </span>
                );
            })}
        </span>
    );
}

/** Progres tugas. plan: garis tegak di posisi yang menurut jadwal seharusnya sudah tercapai hari ini. */
export function StepBar({ steps, plan, label, max, className }: { steps: Step[]; plan?: number; label: string; max?: number; className?: string }) {
    const counts = groupSteps(steps).map((list) => `${list.length} ${stepStates[list[0].state].label}`);
    const value = steps.length ? Math.floor((steps.filter((s) => s.state === 'selesai').length / steps.length) * 100) : 0;
    return (
        <div
            role="progressbar"
            aria-label={label}
            aria-valuenow={value}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuetext={[`${value}%`, ...counts, plan !== undefined && `rencana ${plan}%`].filter(Boolean).join(', ')}
            className={clsx('relative h-1.5', className)}
        >
            <Steps steps={steps} max={max} />
            {plan !== undefined && (
                <span className="group/step absolute -inset-y-[3px] w-0.5 -translate-x-1/2 rounded-full bg-foreground before:absolute before:-inset-x-0.5 before:-inset-y-1" style={{ left: `${plan}%` }}>
                    <Tip step title={`Rencana hari ini ${plan}%`} at={plan / 100} />
                </span>
            )}
        </div>
    );
}

export function StepLegend({ steps, className }: { steps: Step[]; className?: string }) {
    return (
        <p className={clsx('flex flex-wrap gap-x-3 gap-y-1 text-xs text-caption-foreground tabular-nums', className)}>
            {groupSteps(steps).map((list) => {
                const { label, fill, text } = stepStates[list[0].state];
                return (
                    <span key={label} className={clsx('inline-flex items-center gap-1.5 whitespace-nowrap', text)}>
                        <span aria-hidden className={clsx('size-1.5 rounded-full', fill)} />
                        {list.length} {label}
                    </span>
                );
            })}
        </p>
    );
}

export function Pill({ on, dot, count, children, ...props }: { on: boolean; dot?: string; count?: number; children: ReactNode; onClick: () => void; disabled?: boolean }) {
    return (
        <button
            type="button"
            aria-pressed={on}
            className={clsx(
                'inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 fit:min-h-8 fit:px-2.5 text-xs font-medium whitespace-nowrap transition active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50',
                on ? 'border-primary-soft-border bg-primary-soft text-primary-text' : 'border-border-control bg-secondary text-secondary-foreground hover:bg-muted-hover hover:text-foreground',
            )}
            {...props}
        >
            {dot && <span aria-hidden className={clsx('size-1.5 rounded-full', dot)} />}
            {children}
            {count !== undefined && <span className="font-semibold tabular-nums">{count}</span>}
        </button>
    );
}

/**
 * Keterangan yang muncul saat induknya (kelas `group/tip`) diarahkan atau difokus. Isinya harus juga terbaca tanpa tooltip.
 * step: untuk satu potongan batang (`group/step`). at: letak induk pada barisnya, 0 kiri sampai 1 kanan, supaya keterangan tidak keluar dari tepi.
 */
export function Tip({ title, children, className, style, step, at = 0.5 }: { title: string; children?: ReactNode; className?: string; style?: CSSProperties; step?: boolean; at?: number }) {
    return (
        <span
            aria-hidden
            // Yang letaknya ditentukan pemanggil (linimasa) tidak dipindahkan.
            data-tip={style ? undefined : ''}
            style={step ? { translate: `${-at * 100}% 0` } : style}
            className={clsx(
                'pointer-events-none absolute bottom-full z-20 mb-1.5 hidden fade-in w-max max-w-64 -translate-x-1/2 flex-col rounded-md bg-inverse px-3 py-2 text-left text-xs font-normal text-inverse-muted shadow-card',
                step ? 'left-1/2 mb-2.5! group-hover/step:flex max-sm:max-w-40' : 'group-hover/tip:flex group-focus-visible/tip:flex',
                className,
            )}
        >
            <span className="font-semibold text-inverse-foreground">{title}</span>
            {children}
            <span className="absolute top-full left-1/2 -mt-1 size-2 -translate-x-1/2 rotate-45 bg-inverse" style={step ? { left: `clamp(0.75rem, ${at * 100}%, calc(100% - 0.75rem))` } : undefined} />
        </span>
    );
}

/** Warna penanda proyek, token chart KALLA. Ditulis utuh supaya dikenali Tailwind. */
export const PROJECT_COLOURS = [
    { id: 1, label: 'Hijau', fill: 'bg-chart-1' },
    { id: 2, label: 'Emas', fill: 'bg-chart-2' },
    { id: 3, label: 'Biru', fill: 'bg-chart-3' },
    { id: 4, label: 'Hijau muda', fill: 'bg-chart-4' },
    { id: 5, label: 'Emas muda', fill: 'bg-chart-5' },
];

export function Dot({ color, className }: { color: number; className?: string }) {
    return <span aria-hidden className={clsx('size-2.5 shrink-0 rounded-full', PROJECT_COLOURS[color - 1]?.fill, className)} />;
}

/** self: pengguna yang sedang masuk, dengan gradasi hijau ke emas dari KALLA. */
export function Avatar({ name, self }: { name: string; self?: boolean }) {
    return (
        <span aria-hidden className={clsx('inline-flex size-8 shrink-0 items-center justify-center rounded-full border text-xs font-bold', self ? 'border-border-strong bg-linear-135 from-primary to-accent text-primary-foreground' : 'border-primary-soft-border bg-primary-soft')}>
            {initials(name)}
        </span>
    );
}

/** Avatar bertumpuk. Tautan atau tombol pembungkusnya wajib memakai teamLabel(), karena tumpukan ini tidak dibaca pembaca layar. */
export function AvatarStack({ people, max = 4 }: { people: Member[]; max?: number }) {
    const shown = people.length > max ? people.slice(0, max - 1) : people;
    return (
        <span aria-hidden className="flex w-max -space-x-1">
            {shown.map((p) => (
                <span key={p.id} className="group/tip relative rounded-full bg-card ring-2 ring-card hover:z-10">
                    <Avatar name={p.name} />
                    <Tip title={p.name} className="left-1/2">
                        <span>{p.role}</span>
                    </Tip>
                </span>
            ))}
            {people.length > shown.length && (
                <span className="relative inline-flex size-8 items-center justify-center rounded-full border border-border-control bg-secondary text-xs font-bold ring-2 ring-card">+{people.length - shown.length}</span>
            )}
        </span>
    );
}

export const teamLabel = (p: Pick<Project, 'name' | 'team'>) => `Tim ${p.name}: ${p.team.map((m) => m.name).join(', ')}`;

export function Empty({ icon: Icon, title, children, action }: { icon: LucideIcon; title: string; children?: ReactNode; action?: ReactNode }) {
    return (
        <div className="flex flex-col items-center px-4 py-10 text-center fit:my-auto fit:py-2">
            <span className="mb-3 flex size-10 items-center justify-center rounded-lg border border-primary-soft-border bg-primary-soft text-primary-icon">
                <Icon className="size-5" aria-hidden />
            </span>
            <p className="font-semibold">{title}</p>
            {children && <p className="mt-1 max-w-[46ch] text-balance text-caption-foreground">{children}</p>}
            {action && <div className="mt-4">{action}</div>}
        </div>
    );
}

type ControlProps = { id: string; 'aria-invalid': boolean; 'aria-describedby'?: string; className: string };

export function Field({ label, error, hint, children }: { label: string; error?: string; hint?: ReactNode; children: (props: ControlProps) => ReactNode }) {
    const id = useId();
    const described = error || hint ? `${id}-note` : undefined;
    return (
        <div>
            <label htmlFor={id} className="mb-1.5 block text-xs font-medium text-caption-foreground">
                {label}
            </label>
            {children({ id, 'aria-invalid': !!error, 'aria-describedby': described, className: 'control' })}
            {(error || hint) && (
                <p id={described} role={error ? 'alert' : undefined} className={clsx('mt-1.5 text-xs', error ? 'text-destructive-text' : 'text-caption-foreground')}>
                    {error ?? hint}
                </p>
            )}
        </div>
    );
}

/** Pilihan lebih dari satu. options: [nilai, tulisan, keterangan]. */
export function CheckList({ legend, options, value, onChange, error, hint }: { legend: string; options: [number, string, string][]; value: number[]; onChange: (value: number[]) => void; error?: string; hint?: string }) {
    return (
        <fieldset>
            <legend className="mb-1.5 text-xs font-medium text-caption-foreground">
                {legend}
                {value.length > 0 && `, ${value.length} dipilih`}
            </legend>
            <div className="max-h-44 overflow-y-auto rounded-lg border border-input bg-field p-1.5">
                {options.map(([id, label, note]) => (
                    <label key={id} className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 hover:bg-muted-hover">
                        <input type="checkbox" className="checkbox" checked={value.includes(id)} onChange={(e) => onChange(e.target.checked ? [...value, id] : value.filter((v) => v !== id))} />
                        <span className="min-w-0 flex-1 truncate">{label}</span>
                        <span className="text-xs text-caption-foreground">{note}</span>
                    </label>
                ))}
            </div>
            {(error || hint) && (
                <p role={error ? 'alert' : undefined} className={clsx('mt-1.5 text-xs', error ? 'text-destructive-text' : 'text-caption-foreground')}>
                    {error ?? hint}
                </p>
            )}
        </fieldset>
    );
}

/** Angka rupiah dengan pemisah ribuan. Nilainya string digit saja. */
export function MoneyInput({ value, onValue, ...props }: Omit<ComponentProps<'input'>, 'value' | 'onChange'> & { value: string; onValue: (digits: string) => void }) {
    return (
        <span className="relative block">
            <span aria-hidden className="absolute inset-y-0 left-3.5 flex items-center text-caption-foreground">
                Rp
            </span>
            <input {...props} inputMode="numeric" autoComplete="off" value={thousands(value)} onChange={(e) => onValue(e.target.value.replace(/\D/g, '').slice(0, 15))} className={clsx(props.className, 'pl-10 tabular-nums')} />
        </span>
    );
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
    const ref = useRef<HTMLDialogElement>(null);
    const id = useId();
    // Layout effect: dialog ditutup sebelum dilepas dari halaman, jadi fokus kembali ke tombol asalnya.
    useLayoutEffect(() => {
        const dialog = ref.current!;
        dialog.showModal();
        return () => dialog.close();
    }, []);
    return (
        <dialog
            ref={ref}
            aria-labelledby={id}
            onCancel={(e) => {
                e.preventDefault();
                onClose();
            }}
            className="w-[min(32rem,calc(100vw-2rem))] rounded-xl border border-border-green bg-popover p-0 shadow-overlay"
        >
            <div className="flex items-center justify-between gap-4 px-6 pt-5 pb-4">
                <h2 id={id} className="text-base font-semibold">
                    {title}
                </h2>
                <Button variant="ghost" icon onClick={onClose} aria-label="Tutup" className="-mr-2">
                    <X />
                </Button>
            </div>
            <div className="px-6 pb-6">{children}</div>
        </dialog>
    );
}

export function FormActions({ onCancel, busy, busyLabel = 'Menyimpan…', disabled, children, danger }: { onCancel: () => void; busy: boolean; busyLabel?: string; disabled?: boolean; children: ReactNode; danger?: boolean }) {
    return (
        <div className="flex justify-end gap-2 pt-2">
            <Button onClick={onCancel}>Batal</Button>
            <Button type="submit" variant={danger ? 'danger' : 'primary'} disabled={busy || disabled}>
                {busy ? busyLabel : children}
            </Button>
        </div>
    );
}

/** Tombol yang meminta kepastian sebelum menghapus atau mengembalikan data. */
export function ConfirmButton({
    title,
    body,
    confirm,
    method = 'delete',
    url,
    data = {},
    errorKey,
    ...button
}: Omit<ComponentProps<typeof Button>, 'title' | 'onClick'> & { title: string; body: string; confirm: string; method?: 'delete' | 'post'; url: string; data?: Record<string, boolean>; errorKey?: string }) {
    const [open, setOpen] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string>();
    const close = () => {
        setOpen(false);
        setError(undefined);
    };
    const run = () =>
        router.visit(url, {
            method,
            data,
            preserveScroll: true,
            // Sama dengan router.post dan router.delete: isian lain di halaman tidak hilang.
            preserveState: true,
            onStart: () => setBusy(true),
            onFinish: () => setBusy(false),
            onSuccess: close,
            onError: (errors) => setError((errorKey && errors[errorKey]) || Object.values(errors)[0]),
        });
    return (
        <>
            <Button {...button} onClick={() => setOpen(true)} />
            {open && (
                <Modal title={title} onClose={close}>
                    <p className="mb-4 text-caption-foreground">{body}</p>
                    {error && (
                        <p role="alert" className="mb-4 rounded-lg bg-destructive-soft px-3 py-2 text-destructive-soft-foreground">
                            {error}
                        </p>
                    )}
                    <div className="flex justify-end gap-2">
                        <Button onClick={close}>Batal</Button>
                        <Button variant={method === 'delete' ? 'danger' : 'primary'} disabled={busy} onClick={run}>
                            {confirm}
                        </Button>
                    </div>
                </Modal>
            )}
        </>
    );
}
