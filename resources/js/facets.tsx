import clsx from 'clsx';
import type { LucideIcon } from 'lucide-react';
import type { CSSProperties } from 'react';
import { BarValue, Tip } from './ui';

type Facet<T> = { id: T; label: string; count: number; icon?: LucideIcon };

/** Saringan yang sekaligus menunjukkan perbandingan jumlahnya. value null: semua. Di bawah layar lebar menjadi deretan tombol. */
export function Facets<T extends string>({ label, items, value, onChange }: { label: string; items: Facet<T>[]; value: T | null; onChange: (value: T | null) => void }) {
    const max = Math.max(1, ...items.map((i) => i.count));
    return (
        <div role="group" aria-label={label} className="flex flex-wrap gap-2 xl:flex-col xl:flex-nowrap xl:gap-1">
            {items.map(({ id, label: name, count, icon: Icon }) => {
                const on = value === id;
                return (
                    <button
                        key={id}
                        type="button"
                        aria-pressed={on}
                        onClick={() => onChange(on ? null : id)}
                        className={clsx(
                            'min-h-9 rounded-full border px-3 text-left text-xs font-medium transition-colors xl:-mx-3 xl:rounded-lg xl:border-transparent xl:py-2',
                            on ? 'border-primary-soft-border! bg-primary-soft text-primary-text' : 'border-border-control text-secondary-foreground hover:bg-muted-hover hover:text-foreground max-xl:bg-secondary',
                        )}
                    >
                        <span className="flex items-center gap-2">
                            {Icon && <Icon aria-hidden className="size-4 shrink-0 max-xl:hidden" />}
                            <span className="min-w-0 truncate xl:flex-1">{name}</span>
                            <span className="font-semibold tabular-nums">{count}</span>
                        </span>
                        <span aria-hidden className="mt-1.5 hidden h-1.5 rounded-full bg-track xl:block">
                            <span className={clsx('block h-full grow-in rounded-full transition-[width] duration-300', 'glow-brand', !on && 'opacity-70')} style={{ width: `${(count / max) * 100}%` }} />
                        </span>
                    </button>
                );
            })}
        </div>
    );
}

/** shown: nilai yang ditulis di keterangan. over: angka pendek yang selalu tampil di atas batang. now: hari atau bulan ini. */
export type Column = { id: string; label: string; under?: string; name: string; value: number; shown: string; over?: string; now?: boolean };

/** Batang tegak yang bisa diklik. Yang kosong tetap bisa dipilih kecuali skipEmpty. */
export function Columns({ label, items, value, onChange, skipEmpty }: { label: string; items: Column[]; value: string | null; onChange: (id: string) => void; skipEmpty?: boolean }) {
    const max = Math.max(1, ...items.map((i) => i.value));
    return (
        <div role="group" aria-label={label} className="grid pt-10" style={{ gridTemplateColumns: items.map((c) => `minmax(0, ${c.label.length > 3 ? 1.8 : 1}fr)`).join(' ') }}>
            {items.map((c, i) => {
                const on = value === c.id;
                const at = (i + 0.5) / items.length;
                return (
                    <button
                        key={c.id}
                        type="button"
                        aria-pressed={on}
                        aria-label={`${c.name}, ${c.shown}`}
                        disabled={skipEmpty && !c.value}
                        onClick={() => onChange(c.id)}
                        className="group/tip relative rounded-md disabled:pointer-events-none"
                    >
                        <span className="flex h-28 items-end justify-center border-b border-border-strong px-[14%]">
                            <span
                                className={clsx('relative block w-full max-w-[34px] rise-in rounded-t-lg transition-[height] duration-300', c.value ? ['border border-b-0', value === null || on ? 'bar-active' : 'bar-idle group-hover/tip:bar-active'] : 'bg-track')}
                                style={{ height: c.value ? `${Math.max(6, (c.value / max) * 100)}%` : '3px' }}
                            >
                                {on && c.value > 0 && <BarValue>{c.shown}</BarValue>}
                                {!on && c.over && (
                                    <span aria-hidden className="absolute bottom-full left-1/2 mb-1 -translate-x-1/2 text-xs whitespace-nowrap text-secondary-foreground tabular-nums">
                                        {c.over}
                                    </span>
                                )}
                            </span>
                        </span>
                        <Tip title={c.name} className="-translate-x-(--at)! [&>:last-child]:left-(--at)" style={{ '--at': `${at * 100}%`, left: '50%' } as CSSProperties}>
                            {c.shown}
                        </Tip>
                        <span className={clsx('mt-2.5 block text-xs leading-4 tabular-nums', on ? 'font-semibold text-primary-text' : c.now ? 'font-semibold text-accent-text' : 'text-caption-foreground')}>{c.label}</span>
                        <span className="flex h-4 justify-center text-xs whitespace-nowrap text-caption-foreground">{c.under}</span>
                    </button>
                );
            })}
        </div>
    );
}
