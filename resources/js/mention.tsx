import { usePage } from '@inertiajs/react';
import clsx from 'clsx';
import { useId, useState, type KeyboardEvent, type ReactNode, type SyntheticEvent } from 'react';
import type { Person, SharedProps } from './types';
import { Avatar } from './ui';

type Box = HTMLInputElement | HTMLTextAreaElement;

/** Kotak tulis dengan pilihan nama setelah @. up: pilihannya muncul di atas, untuk kotak di dasar panel. */
export function Mention({ people, value, onChange, up, className, children }: { people: Person[]; value: string; onChange: (v: string) => void; up?: boolean; className?: string; children: (props: object) => ReactNode }) {
    const { user } = usePage<SharedProps>().props;
    const list = useId();
    const [typed, setTyped] = useState<{ box: Box; from: number; q: string } | null>(null);
    const [at, setAt] = useState(0);
    const found = typed ? people.filter((p) => p.id !== user!.id && ` ${p.name}`.toLowerCase().includes(` ${typed.q.toLowerCase()}`)) : [];
    const active = Math.min(at, found.length - 1);

    const look = (e: SyntheticEvent) => {
        const box = e.target as Box;
        const before = box.value.slice(0, box.selectionStart ?? 0);
        const q = /(?:^|[^\p{L}\p{N}])@([^@\n]{0,60})$/u.exec(before)?.[1];
        if (q === undefined) return setTyped(null);
        if (q !== typed?.q) setAt(0);
        setTyped({ box, from: before.length - q.length, q });
    };
    const pick = ({ name }: Person) => {
        const { box, from, q } = typed!;
        const caret = from + name.length + 1;
        onChange(`${value.slice(0, from)}${name} ${value.slice(from + q.length).replace(/^ /, '')}`);
        setTyped(null);
        // Setelah isinya diganti React, kursor kembali ke belakang namanya.
        requestAnimationFrame(() => box.setSelectionRange(caret, caret));
    };
    const move = (to: number) => {
        const next = (to + found.length) % found.length;
        setAt(next);
        document.getElementById(`${list}-${next}`)?.scrollIntoView({ block: 'nearest' });
    };
    const onKeyDown = (e: KeyboardEvent) => {
        if (!found.length || e.nativeEvent.isComposing) return;
        if (e.key === 'ArrowDown') move(active + 1);
        else if (e.key === 'ArrowUp') move(active - 1);
        else if (e.key === 'Enter' || e.key === 'Tab') pick(found[active]);
        else if (e.key === 'Escape') setTyped(null);
        else return;
        // Enter tidak mengirim formnya dan Esc tidak menutup panelnya.
        e.preventDefault();
    };

    return (
        <div className={clsx('relative', className)} onInput={look} onSelect={look} onKeyDown={onKeyDown} onBlur={() => setTyped(null)}>
            {children({ 'aria-autocomplete': 'list', 'aria-haspopup': 'listbox', 'aria-controls': found.length ? list : undefined, 'aria-activedescendant': found.length ? `${list}-${active}` : undefined, autoComplete: 'off' })}
            <span role="status" className="sr-only">
                {found.length > 0 && `${found.length} orang, panah untuk memilih, Enter untuk menyebut`}
            </span>
            {found.length > 0 && (
                <ul id={list} role="listbox" aria-label="Orang yang bisa disebut" className={clsx('absolute inset-x-0 z-20 max-h-56 max-w-sm overflow-y-auto rounded-lg border bg-popover p-1.5 shadow-overlay', up ? 'bottom-full mb-1.5' : 'top-full mt-1.5')}>
                    {found.map((p, i) => (
                        <li
                            key={p.id}
                            id={`${list}-${i}`}
                            role="option"
                            aria-selected={i === active}
                            // Fokus tetap di kotak tulis.
                            onMouseDown={(e) => e.preventDefault()}
                            onPointerMove={() => i !== active && setAt(i)}
                            onClick={() => pick(p)}
                            className={clsx('flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5', i === active && 'bg-primary-soft')}
                        >
                            <Avatar name={p.name} />
                            <span className="min-w-0">
                                <span className="block truncate font-medium">{p.name}</span>
                                <span className="block truncate text-xs text-caption-foreground">{p.role}</span>
                            </span>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}

/** Isi catatan dengan nama yang disebut ditandai. Aturannya sama dengan Project::mentioned(). */
export function Mentioned({ text, people }: { text: string; people: Person[] }) {
    if (!people.length || !text.includes('@')) return text;
    const names = people.map((p) => p.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).sort((a, b) => b.length - a.length);
    return text.split(new RegExp(`(?<![\\p{L}\\p{N}])(@(?:${names.join('|')}))(?![\\p{L}\\p{N}])`, 'iu')).map((part, i) =>
        i % 2 ? (
            <span key={i} className="font-semibold text-primary-text">
                {part}
            </span>
        ) : (
            part
        ),
    );
}
