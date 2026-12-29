import { router } from '@inertiajs/react';
import clsx from 'clsx';
import { ExternalLink, Moon, Plus, Search, type LucideIcon } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';

export type Command = { id: string; group: string; title: string; note?: string; icon?: LucideIcon; run: () => void };
type Found = { id: string; label: string; items: { id: number; title: string; note: string; url: string | null; external?: boolean }[] }[];

/** Kotak perintah (Ctrl+K): membuka halaman, menjalankan perintah, dan mencari di semua proyek. */
export function CommandBox({ pages, onNewTask, onTheme, onClose }: { pages: [string, string, LucideIcon][]; onNewTask?: () => void; onTheme: () => void; onClose: () => void }) {
    const dialog = useRef<HTMLDialogElement>(null);
    const list = useId();
    const [text, setText] = useState('');
    const [found, setFound] = useState<{ q: string; groups: Found } | null>(null);
    const [failed, setFailed] = useState(false);
    const [at, setAt] = useState(0);
    const q = text.trim();

    useLayoutEffect(() => {
        const el = dialog.current!;
        el.showModal();
        return () => el.close();
    }, []);
    useEffect(() => {
        setAt(0);
        setFailed(false);
        if (q.length < 2) return setFound(null);
        const stop = new AbortController();
        const timer = setTimeout(() => {
            fetch(`/cari?q=${encodeURIComponent(q)}`, { headers: { Accept: 'application/json' }, signal: stop.signal })
                .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
                .then(({ groups }) => setFound({ q, groups: groups ?? [] }))
                .catch(() => !stop.signal.aborted && setFailed(true));
        }, 200);
        return () => {
            clearTimeout(timer);
            stop.abort();
        };
    }, [q]);

    const go = (url: string) => () => {
        onClose();
        router.visit(url);
    };
    const act = (run: () => void) => () => {
        onClose();
        run();
    };
    const fixed: Command[] = [
        ...(onNewTask ? [{ id: 'tugas-baru', group: 'Perintah', title: 'Tugas baru', icon: Plus, run: act(onNewTask) }] : []),
        { id: 'tema', group: 'Perintah', title: 'Ganti mode terang atau gelap', icon: Moon, run: act(onTheme) },
        ...pages.map(([href, title, icon]) => ({ id: href, group: 'Buka halaman', title, icon, run: go(href) })),
    ];
    const results = (found?.groups ?? []).flatMap((g) =>
        g.items.slice(0, 5).map(
            (i): Command => ({
                id: `${g.id}-${i.id}`,
                group: g.label,
                title: i.title,
                note: i.note,
                icon: i.external ? ExternalLink : undefined,
                // Orang tidak punya halaman sendiri, jadi dibuka lewat pencarian namanya.
                run: i.external ? act(() => window.open(i.url!, '_blank', 'noopener')) : go(i.url ?? `/cari?q=${encodeURIComponent(i.title)}`),
            }),
        ),
    );
    const items = [
        ...fixed.filter((c) => c.title.toLowerCase().includes(q.toLowerCase())),
        ...(q.length > 1 ? results : []),
        ...(q.length > 1 ? [{ id: 'semua', group: 'Pencarian', title: `Lihat semua hasil untuk "${q}"`, icon: Search, run: go(`/cari?q=${encodeURIComponent(q)}`) }] : []),
    ];
    const active = Math.min(at, items.length - 1);
    const move = (to: number) => {
        const next = (to + items.length) % items.length;
        setAt(next);
        document.getElementById(`${list}-${next}`)?.scrollIntoView({ block: 'nearest' });
    };

    return (
        <dialog
            ref={dialog}
            aria-label="Cari dan jalankan perintah"
            onCancel={(e) => {
                e.preventDefault();
                onClose();
            }}
            onClick={(e) => e.target === e.currentTarget && onClose()}
            className="mt-[12vh] w-[min(38rem,calc(100vw-2rem))] rounded-xl border border-border-green bg-popover p-0 shadow-overlay"
        >
            <div className="relative border-b">
                <Search aria-hidden className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground" />
                <input
                    autoFocus
                    role="combobox"
                    aria-expanded="true"
                    aria-controls={list}
                    aria-activedescendant={items.length ? `${list}-${active}` : undefined}
                    aria-label="Cari halaman, perintah, proyek, tugas, atau orang"
                    placeholder="Cari halaman, proyek, tugas, atau orang"
                    maxLength={100}
                    className="w-full bg-transparent py-4 pr-4 pl-11 text-sm outline-none placeholder:text-placeholder"
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    onKeyDown={(e) => {
                        if (!items.length) return;
                        if (e.key === 'ArrowDown') move(active + 1);
                        else if (e.key === 'ArrowUp') move(active - 1);
                        else if (e.key === 'Enter') items[active].run();
                        else return;
                        e.preventDefault();
                    }}
                />
            </div>
            <ul id={list} role="listbox" aria-label="Hasil" className="max-h-[min(26rem,55vh)] overflow-y-auto p-2">
                {items.map((c, i) => (
                    <li key={c.id} role="presentation">
                        {c.group !== items[i - 1]?.group && (
                            <p role="presentation" className="px-3 pt-3 pb-1 text-xs text-caption-foreground">
                                {c.group}
                            </p>
                        )}
                        <div
                            id={`${list}-${i}`}
                            role="option"
                            aria-selected={i === active}
                            onPointerMove={() => i !== active && setAt(i)}
                            onClick={c.run}
                            className={clsx('flex cursor-pointer items-center gap-3 rounded-md px-3 py-2', i === active && 'bg-primary-soft')}
                        >
                            {c.icon && <c.icon aria-hidden className="size-4 shrink-0 text-caption-foreground" />}
                            <span className="min-w-0 flex-1">
                                <span className="block truncate font-medium">{c.title}</span>
                                {c.note && <span className="block truncate text-xs text-caption-foreground">{c.note}</span>}
                            </span>
                        </div>
                    </li>
                ))}
            </ul>
            <p role="status" className="flex flex-wrap justify-between gap-2 border-t px-4 py-2.5 text-xs text-caption-foreground">
                <span>{failed ? 'Pencarian gagal. Periksa sambungan, lalu coba lagi.' : q.length > 1 && found?.q !== q ? 'Mencari…' : q.length > 1 && !results.length ? 'Tidak ada proyek, tugas, atau orang yang cocok' : 'Panah untuk memilih, Enter untuk membuka'}</span>
                <span className="max-sm:hidden">Esc untuk menutup</span>
            </p>
        </dialog>
    );
}
