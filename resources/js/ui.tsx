import { Link, router } from '@inertiajs/react';
import clsx from 'clsx';
import { X, type LucideIcon } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useRef, useState, type ComponentProps, type CSSProperties, type FormEvent, type ReactNode } from 'react';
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
    draf: 'Draft',
    diajukan: 'Menunggu approval',
    persiapan: 'Planning',
    berjalan: 'In Progress',
    ditunda: 'On Hold',
    selesai: 'Done',
    ditolak: 'Rejected',
    ditarik: 'Withdrawn',
    dibatalkan: 'Cancelled',
};

export function projectState(p: Pick<Project, 'status' | 'condition' | 'daysLate'>): { tone: Tone; label: string } {
    if (p.status !== 'berjalan') return { tone: p.status === 'diajukan' || p.status === 'persiapan' ? 'info' : p.status === 'ditunda' ? 'warning' : 'neutral', label: projectStatuses[p.status] };
    if (p.condition === 'terlambat') return { tone: 'danger', label: `Overdue ${p.daysLate} hari` };
    if (p.condition === 'berisiko') return { tone: 'warning', label: 'At Risk' };
    return { tone: 'success', label: 'On Track' };
}

export const taskStates: Record<TaskStatus, { tone: Tone; label: string }> = {
    belum: { tone: 'neutral', label: 'To Do' },
    berjalan: { tone: 'info', label: 'In Progress' },
    terhambat: { tone: 'warning', label: 'Blocked' },
    selesai: { tone: 'success', label: 'Done' },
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
    // change() berjalan belakangan: baca nilai dari event sebelum memanggil morph.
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
            const part = Math.min(1, Math.max(0, (now - start) / 800));
            const eased = part < 0.5 ? 4 * part ** 3 : 1 - (2 - 2 * part) ** 3 / 2;
            last.current = Math.round(begin + (target - begin) * eased);
            setShown(last.current);
            if (part < 1) frame = requestAnimationFrame(tick);
        };
        let frame = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(frame);
    }, [target]);
    return digits === undefined ? <>{value}</> : <>{shown + rest}</>;
}

/** Bilangannya besar, satuannya kecil, supaya angkanya yang terbaca pertama. */
function Amount({ value }: { value: number | string }) {
    const [number, ...unit] = String(value).split(' ');
    return (
        <>
            <CountUp value={number} />
            {unit.length > 0 && <span className="text-base font-medium tracking-normal text-caption-foreground"> {unit.join(' ')}</span>}
        </>
    );
}

/** Kartu satu angka utama. hero: angkanya jawaban halaman itu, seperti di dasbor. */
export function Figure({ label, value, children, className, hero }: { label: string; value: ReactNode; children: ReactNode; className?: string; hero?: boolean }) {
    return (
        <section aria-label={label} className={clsx('flex flex-col justify-between gap-4 rounded-xl border bg-card p-4 sm:p-5 fit:justify-start fit:gap-3 fit:px-5 fit:py-3.5', className)}>
            <div>
                <h2 className="text-sm font-medium text-caption-foreground">{label}</h2>
                <p className={clsx('mt-1 font-bold tracking-tight tabular-nums fit:mt-0', hero ? 'text-hero' : 'text-metric')}>{typeof value === 'string' || typeof value === 'number' ? <Amount value={value} /> : value}</p>
            </div>
            {children}
        </section>
    );
}

/** Kartu di Dashboard: angkanya titik fokus, keterangan di sebelahnya, rinciannya di bawah garis. */
export function Stat({ title, value, unit, note, children, className }: { title: string; value: number | string; unit?: string; note?: ReactNode; children: ReactNode; className?: string }) {
    return (
        <section aria-label={title} className={clsx('relative flex flex-col rounded-xl border bg-card p-4 sm:px-5 fit:py-3.5', className)}>
            <h2 className="text-sm font-medium text-caption-foreground">{title}</h2>
            <div className="mt-1.5 flex items-end gap-4">
                <p className="shrink-0 text-focus font-bold tracking-tight tabular-nums">
                    <CountUp value={value} />
                    {unit && <span className="text-xl font-medium tracking-normal text-caption-foreground">{unit}</span>}
                </p>
                <div className="min-w-0 flex-1 text-xs">{note}</div>
            </div>
            <div className="mt-3 flex grow flex-col border-t border-border-faint pt-2">{children}</div>
        </section>
    );
}

export function PageHeader({ title, scope, children, actions }: { title: string; scope?: string; children?: ReactNode; actions?: ReactNode }) {
    return (
        <header className="mb-6 flex flex-wrap items-start justify-between gap-4 fit:mb-0 fit:flex-nowrap fit:items-center">
            <div className="min-w-0 fit:flex fit:flex-wrap fit:items-baseline fit:gap-x-4">
                <h1 className="text-metric-sm font-bold tracking-tight text-balance">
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
    selesai: { label: 'done', fill: 'bg-primary', bar: 'glow-brand' },
    terlambat: { label: 'overdue', fill: 'bg-destructive', bar: 'glow-danger', text: 'font-semibold text-destructive-text' },
    terhambat: { label: 'blocked', fill: 'bg-accent', bar: 'glow-gold', text: 'font-semibold text-accent-text' },
    berjalan: { label: 'in progress', fill: 'bg-chart-3', bar: 'glow-info' },
    belum: { label: 'to do', fill: emptyStep, bar: emptyStep },
};

const groupSteps = (steps: Step[]) => (Object.keys(stepStates) as StepState[]).map((state) => steps.filter((s) => s.state === state)).filter((list) => list.length);
const NAMED = 3;

/**
 * Potongan batang: satu tugas satu potongan, dengan keterangan tugas itu saat disorot.
 * Bila tugasnya lebih dari max, tugas yang keadaannya sama digabung supaya tidak menjadi garis tipis.
 */
export function Steps({ steps, max = 12 }: { steps: Step[]; max?: number }) {
    const parts = steps.length > max ? groupSteps(steps) : steps.map((s) => [s]);
    let before = 0;
    return (
        <span aria-hidden className="flex h-full grow-in gap-0.5">
            {!parts.length && <span className={clsx('flex-1 rounded-xs', emptyStep)} />}
            {parts.map((list, i) => {
                const { state, title, phase, due } = list[0];
                const middle = (before + list.length / 2) / steps.length;
                before += list.length;
                return (
                    <span key={i} data-step className="group/step relative min-w-0 basis-0 before:absolute before:-inset-x-px before:-inset-y-1.5" style={{ flexGrow: list.length }}>
                        <span
                            className={clsx('block h-full rounded-xs group-hover/step:brightness-125', stepStates[state].bar, i === 0 && 'rounded-l-full', i === parts.length - 1 && 'rounded-r-full')}
                        />
                        <Tip step title={list.length > 1 ? `${list.length} task ${stepStates[state].label}` : title} at={middle}>
                            {list.length > 1 ? (
                                <>
                                    {list.slice(0, NAMED).map((s, n) => (
                                        <span key={n}>{s.title}</span>
                                    ))}
                                    {list.length > NAMED && <span>dan {list.length - NAMED} lainnya</span>}
                                </>
                            ) : (
                                <>
                                    <span>Phase {phase}</span>
                                    <span>
                                        <span className="inline-block first-letter:uppercase">{stepStates[state].label}</span>, deadline {date(due)}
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
            aria-valuetext={[`${value}%`, ...counts, plan !== undefined && `plan ${plan}%`].filter(Boolean).join(', ')}
            className={clsx('relative h-1.5', className)}
        >
            <Steps steps={steps} max={max} />
            {plan !== undefined && (
                <span className="group/step absolute -inset-y-[3px] w-0.5 -translate-x-1/2 rounded-full bg-foreground before:absolute before:-inset-x-0.5 before:-inset-y-1" style={{ left: `${plan}%` }}>
                    <Tip step title={`Plan hari ini ${plan}%`} at={plan / 100} />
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

/** Kotak, bukan bulat: titik bulat di aplikasi ini selalu berarti status. */
export function Dot({ color, className }: { color: number; className?: string }) {
    return <span aria-hidden className={clsx('size-2.5 shrink-0 rounded-[3px]', PROJECT_COLOURS[color - 1]?.fill, className)} />;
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

type ControlProps = { id: string; 'aria-invalid': boolean; 'aria-describedby'?: string; className: string; onInvalid: (e: FormEvent<HTMLElement>) => void; onInput: (e: FormEvent<HTMLElement>) => void; onBlur: (e: FormEvent<HTMLElement>) => void };
type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

/** Pesan isian yang belum benar, pengganti balon bawaan browser yang memakai bahasa browsernya. */
function problem(el: Control) {
    const { validity } = el;
    const limit = (value: string) => (el.type === 'date' ? date(value) : value);
    if (validity.valueMissing) return el.tagName === 'SELECT' ? 'Pilih salah satu.' : 'Wajib diisi.';
    if (validity.typeMismatch) return el.type === 'email' ? 'Format email belum valid.' : 'Link harus lengkap, diawali https://.';
    if (validity.rangeUnderflow) return `Paling ${el.type === 'date' ? 'awal' : 'sedikit'} ${limit((el as HTMLInputElement).min)}.`;
    if (validity.rangeOverflow) return `Paling ${el.type === 'date' ? 'lambat' : 'banyak'} ${limit((el as HTMLInputElement).max)}.`;
    return 'Input belum valid.';
}

export function Field({ label, error, hint, children }: { label: string; error?: string; hint?: ReactNode; children: (props: ControlProps) => ReactNode }) {
    const id = useId();
    const box = useRef<HTMLDivElement>(null);
    const [invalid, setInvalid] = useState<string>();
    const [count, setCount] = useState<string>();
    const shown = error ?? invalid;
    const note = shown ?? hint;
    const described = note ? `${id}-note` : undefined;
    // Kesalahan dari server: fokus pindah ke isian pertama yang ditolak.
    useEffect(() => {
        const first = error ? box.current?.closest('form')?.querySelector<HTMLElement>('[aria-invalid="true"]') : null;
        if (first && box.current!.contains(first)) first.focus();
    }, [error]);
    const recheck = (e: FormEvent<HTMLElement>) => {
        if (invalid && (e.currentTarget as Control).validity.valid) setInvalid(undefined);
    };
    return (
        <div ref={box}>
            <label htmlFor={id} className="mb-1.5 block text-sm font-medium">
                {label}
            </label>
            {children({
                id,
                'aria-invalid': !!shown,
                'aria-describedby': described,
                className: 'control',
                onInvalid: (e) => {
                    e.preventDefault();
                    const el = e.currentTarget as Control;
                    setInvalid(problem(el));
                    if (el.form?.querySelector('input:invalid, select:invalid, textarea:invalid') === el) el.focus();
                },
                onInput: (e) => {
                    recheck(e);
                    const el = e.currentTarget as HTMLTextAreaElement;
                    // Sisa huruf baru disebut saat batasnya sudah dekat.
                    if (el.maxLength > 0 && el.tagName === 'TEXTAREA') setCount(el.value.length >= el.maxLength * 0.8 ? `${el.value.length} dari ${el.maxLength} karakter` : undefined);
                },
                onBlur: recheck,
            })}
            {(note || count) && (
                <div className="mt-1.5 flex justify-between gap-3 text-xs">
                    <p id={described} role={shown ? 'alert' : undefined} className={shown ? 'font-medium text-destructive-text' : 'text-caption-foreground'}>
                        {note}
                    </p>
                    {count && <p className="ml-auto shrink-0 text-caption-foreground tabular-nums">{count}</p>}
                </div>
            )}
        </div>
    );
}

/** Pilihan lebih dari satu. options: [nilai, tulisan, keterangan]. Bila banyak, bisa dicari. */
export function CheckList({ legend, options, value, onChange, error, hint }: { legend: string; options: [number, string, string][]; value: number[]; onChange: (value: number[]) => void; error?: string; hint?: string }) {
    const [query, setQuery] = useState('');
    const wanted = query.trim().toLowerCase();
    const shown = options.filter(([, label, note]) => `${label} ${note}`.toLowerCase().includes(wanted));
    return (
        <fieldset className="min-w-0">
            <legend className="mb-1.5 text-sm font-medium">
                {legend}
                {value.length > 0 && <span className="font-normal text-caption-foreground">, {value.length} dipilih</span>}
            </legend>
            <div className="rounded-lg border border-input bg-field p-1.5">
                {options.length > 8 && (
                    <input
                        type="search"
                        aria-label={`Cari di ${legend}`}
                        placeholder="Cari…"
                        className="control mb-1.5 py-1.5!"
                        value={query}
                        // Mencari bukan mengisi, jadi tidak membuat formulirnya dianggap berubah.
                        onChange={(e) => {
                            e.stopPropagation();
                            setQuery(e.target.value);
                        }}
                        onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
                    />
                )}
                <div className="max-h-44 overflow-y-auto">
                    {shown.map(([id, label, note]) => (
                        <label key={id} className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 hover:bg-muted-hover has-checked:bg-muted">
                            <input type="checkbox" className="checkbox" checked={value.includes(id)} onChange={(e) => onChange(e.target.checked ? [...value, id] : value.filter((v) => v !== id))} />
                            <span className="min-w-0 flex-1 truncate">{label}</span>
                            <span className="text-xs text-caption-foreground">{note}</span>
                        </label>
                    ))}
                    {!shown.length && <p className="px-2 py-1.5 text-caption-foreground">Tidak ada yang cocok.</p>}
                </div>
            </div>
            {(error || hint) && (
                <p role={error ? 'alert' : undefined} className={clsx('mt-1.5 text-xs', error ? 'font-medium text-destructive-text' : 'text-caption-foreground')}>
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

/**
 * Pop up: judul dan tombol simpan tetap terlihat saat isinya digulir, kursor langsung di isian pertama, dan Escape atau tombol tutup
 * bertanya dulu bila isiannya sudah diubah. Di ponsel menempel di bawah layar.
 */
export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
    const ref = useRef<HTMLDialogElement>(null);
    const id = useId();
    const dirty = useRef(false);
    const [asking, setAsking] = useState(false);
    // Layout effect: dialog ditutup sebelum dilepas dari halaman, jadi fokus kembali ke tombol asalnya.
    useLayoutEffect(() => {
        const dialog = ref.current!;
        dialog.showModal();
        // Di layar sentuh tidak, supaya papan ketik tidak langsung menutupi formulirnya.
        if (matchMedia('(pointer: fine)').matches) dialog.querySelector<HTMLElement>('form :is(input:not([type=checkbox], [type=file], [type=search]), select, textarea):enabled')?.focus();
        return () => dialog.close();
    }, []);
    const dismiss = () => (dirty.current ? setAsking(true) : onClose());
    return (
        <dialog
            ref={ref}
            aria-labelledby={id}
            // Pop up di dalam pop up: tombol Escape hanya menutup yang paling atas.
            onCancel={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (e.target === e.currentTarget) dismiss();
            }}
            // Escape dua kali berturut-turut menutup dialog tanpa bisa dicegah.
            onClose={(e) => e.target === e.currentTarget && !ref.current!.open && onClose()}
            className={clsx(
                // m-auto di sini juga, karena space-y milik pembungkusnya menghapus margin atas dan dialognya menempel di atas layar.
                'm-auto max-h-[min(92dvh,52rem)] overflow-y-auto overscroll-contain rounded-xl border border-border-green bg-popover p-0 shadow-overlay max-sm:mb-0 max-sm:w-full max-sm:max-w-full max-sm:rounded-b-none',
                wide ? 'w-[min(40rem,calc(100vw-2rem))]' : 'w-[min(32rem,calc(100vw-2rem))]',
            )}
        >
            <div className="sticky top-0 z-20 border-b border-border-faint bg-popover px-6 py-3.5">
                <div className="flex items-center justify-between gap-4">
                    <h2 id={id} className="text-lg font-semibold text-balance">
                        {title}
                    </h2>
                    <Button variant="ghost" icon onClick={dismiss} aria-label="Tutup" className="-mr-2 shrink-0">
                        <X />
                    </Button>
                </div>
                {asking && (
                    <div role="alert" className="mt-3 flex flex-wrap items-center justify-end gap-2 rounded-lg bg-warning-soft px-3 py-2 text-warning-soft-foreground">
                        <p className="mr-auto font-medium">Perubahan belum disimpan. Discard?</p>
                        <Button autoFocus onClick={() => setAsking(false)}>
                            Lanjut edit
                        </Button>
                        <Button variant="danger" onClick={onClose}>
                            Discard
                        </Button>
                    </div>
                )}
            </div>
            <div className="px-6 pt-5 pb-6" onChange={() => (dirty.current = true)}>
                {children}
            </div>
        </dialog>
    );
}

export function FormActions({ onCancel, busy, busyLabel = 'Menyimpan…', disabled, children, danger }: { onCancel: () => void; busy: boolean; busyLabel?: string; disabled?: boolean; children: ReactNode; danger?: boolean }) {
    return (
        // Menempel di dasar pop up, supaya tombol simpan tidak perlu dicari pada formulir panjang.
        <div className="sticky bottom-0 z-10 -mx-6 flex justify-end gap-2 border-t border-border-faint bg-popover px-6 py-4 max-sm:*:flex-1 [form:last-child>&]:-mb-6">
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
