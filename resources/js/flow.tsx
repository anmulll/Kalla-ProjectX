import clsx from 'clsx';
import { useEffect, useRef, useState } from 'react';
import { shortDate } from './format';
import { isLate, taskUrl } from './project-parts';
import type { Task } from './types';
import { Card, LinkButton, stepStates } from './ui';

/** Tugas belum selesai yang tidak bisa berjalan sebelum tugas ini selesai, langsung maupun lewat tugas lain. */
export function heldBy(tasks: Task[], id: number): Task[] {
    const held = new Set<number>();
    const follow = (before: number) =>
        tasks.forEach((t) => {
            if (t.dependsOn.includes(before) && !held.has(t.id)) {
                held.add(t.id);
                follow(t.id);
            }
        });
    if (tasks.some((t) => t.id === id && t.status !== 'selesai')) follow(id);
    return tasks.filter((t) => held.has(t.id) && t.id !== id && t.status !== 'selesai');
}

const NODE = { width: 132, height: 76, gapX: 32, gapY: 14 };

/** Kolom setiap tugas: satu langkah setelah tugas terakhir yang ditunggunya. */
function columnsOf(tasks: Task[]): Task[][] {
    const byId = new Map(tasks.map((t) => [t.id, t]));
    const known = new Map<number, number>();
    const column = (t: Task): number => {
        if (!known.has(t.id)) {
            // Diisi lebih dulu, supaya data yang saling menunggu tidak berputar tanpa akhir.
            known.set(t.id, 0);
            known.set(t.id, Math.max(-1, ...t.dependsOn.flatMap((id) => byId.get(id) ?? []).map(column)) + 1);
        }
        return known.get(t.id)!;
    };
    const columns: Task[][] = [];
    tasks.forEach((t) => (columns[column(t)] ??= []).push(t));
    return Array.from(columns, (list) => list ?? []);
}

/** Setiap tugas sejajar dengan yang ditunggunya, supaya garis yang melompati satu kolom tidak lewat di balik tugas lain. */
function topsOf(columns: Task[][]): Map<number, number> {
    const step = NODE.height + NODE.gapY;
    const tops = new Map<number, number>();
    const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;
    columns.forEach((list) => {
        const wanted = (t: Task) => {
            const before = t.dependsOn.flatMap((id) => tops.get(id) ?? []);
            return before.length ? mean(before) : 0;
        };
        const sorted = list.map((t) => ({ id: t.id, top: wanted(t) })).sort((a, b) => a.top - b.top);
        const placed: number[] = [];
        sorted.forEach(({ top }, i) => placed.push(i ? Math.max(top, placed[i - 1] + step) : top));
        const shift = mean(sorted.map(({ top }, i) => top - placed[i]));
        sorted.forEach(({ id }, i) => tops.set(id, placed[i] + shift));
    });
    const highest = Math.min(...tops.values());
    return new Map([...tops].map(([id, top]) => [id, top - highest]));
}

/** Peta tugas yang saling menunggu, dari kiri ke kanan. first: tugas yang langsung terpilih. */
export function TaskFlow({ tasks: all, first, today }: { tasks: Task[]; first: number | null; today: string }) {
    const box = useRef<HTMLDivElement>(null);
    const [width, setWidth] = useState(0);
    const [picked, setPicked] = useState<number | null>(null);
    useEffect(() => {
        const watch = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
        if (box.current) watch.observe(box.current);
        return () => watch.disconnect();
    }, []);

    // Di layar sempit petanya digeser sampai tugas yang terpilih terlihat.
    const ready = width > 0;
    useEffect(() => {
        const node = box.current?.querySelector<HTMLElement>('[aria-pressed="true"]');
        if (ready && node) box.current!.scrollLeft = node.offsetLeft - (box.current!.clientWidth - node.offsetWidth) / 2;
    }, [ready]);

    const tasks = all.filter((t) => all.some((other) => t.dependsOn.includes(other.id) || other.dependsOn.includes(t.id)));
    if (!tasks.length) return null;
    const columns = columnsOf(tasks);
    const nodeWidth = Math.max(NODE.width, (width - NODE.gapX * (columns.length - 1)) / columns.length);
    const tops = topsOf(columns);
    const height = Math.max(...tops.values()) + NODE.height;
    const place = new Map(columns.flatMap((list, c) => list.map((t) => [t.id, { x: c * (nodeWidth + NODE.gapX), y: tops.get(t.id)! }] as const)));

    const selected = tasks.find((t) => t.id === picked) ?? tasks.find((t) => t.id === first) ?? tasks.find((t) => t.status !== 'selesai') ?? tasks[0];
    const held = heldBy(tasks, selected.id);
    const chain = new Set([selected.id, ...held.map((t) => t.id)]);
    const edges = tasks.flatMap((t) => t.dependsOn.filter((id) => place.has(id)).map((id) => ({ from: id, to: t.id, on: held.includes(t) && chain.has(id) })));

    return (
        <Card title="Alur tugas" note="klik tugas untuk melihat yang ikut tertahan">
            <div ref={box} className="-m-1 overflow-x-auto p-1">
                <div role="group" aria-label="Alur tugas" className="relative" style={{ height, width: columns.length * nodeWidth + (columns.length - 1) * NODE.gapX }}>
                    <svg aria-hidden className="absolute inset-0 size-full overflow-visible">
                        {/* Yang menyala digambar terakhir, supaya tidak tertutup garis lain. */}
                        {edges
                            .sort((a, b) => Number(a.on) - Number(b.on))
                            .map(({ from, to, on }) => {
                                const a = place.get(from)!;
                                const b = place.get(to)!;
                                const [x1, y1, x2, y2] = [a.x + nodeWidth, a.y + NODE.height / 2, b.x, b.y + NODE.height / 2];
                                const bend = NODE.gapX / 2;
                                return (
                                    <g key={`${from}-${to}`} className={on ? 'text-accent-text' : 'text-muted-foreground'} fill="none" stroke="currentColor" strokeWidth={on ? 2 : 1.25}>
                                        <path d={`M${x1} ${y1}C${x1 + bend} ${y1} ${x2 - bend} ${y2} ${x2 - 2} ${y2}`} />
                                        <path d={`M${x2 - 7} ${y2 - 4}L${x2 - 2} ${y2}L${x2 - 7} ${y2 + 4}`} />
                                    </g>
                                );
                            })}
                    </svg>
                    {columns.flat().map((t) => {
                        const on = t === selected;
                        const waits = held.includes(t);
                        const { label, fill } = stepStates[t.state];
                        return (
                            <button
                                key={t.id}
                                type="button"
                                aria-pressed={on}
                                onClick={() => setPicked(t.id)}
                                style={{ left: place.get(t.id)!.x, top: place.get(t.id)!.y, width: nodeWidth, height: NODE.height }}
                                className={clsx(
                                    'absolute flex flex-col justify-between rounded-lg border px-3 py-2 text-left transition-colors hover:border-foreground',
                                    // Warna kartu di bawah warna lembutnya, supaya garis di baliknya tidak tembus.
                                    waits ? 'border-accent-border bg-card bg-linear-to-b from-warning-soft to-warning-soft' : 'border-border-control bg-secondary',
                                    on && 'outline-2 outline-foreground',
                                )}
                            >
                                <span className="line-clamp-2 text-sm leading-5 font-medium">{t.title}</span>
                                <span className={clsx('flex items-center gap-1.5 text-xs', waits ? 'text-warning-soft-foreground' : t.state === 'terlambat' ? 'font-semibold text-destructive-text' : 'text-caption-foreground')}>
                                    <span aria-hidden className={clsx('size-2 shrink-0 rounded-full', waits ? 'bg-accent' : fill)} />
                                    <span className="first-letter:uppercase">{waits ? 'tertahan' : label}</span>
                                </span>
                            </button>
                        );
                    })}
                </div>
            </div>
            <div className="mt-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-border-faint pt-4">
                <div aria-live="polite">
                    <p className="text-base font-semibold">{selected.status === 'selesai' ? 'Sudah selesai, tidak menahan apa pun' : held.length ? `Menahan ${held.length} tugas sesudahnya` : 'Tidak menahan tugas lain'}</p>
                    <p className="text-caption-foreground">
                        {selected.title}, {selected.assignee}, <span className={clsx(isLate(selected, today) && 'text-destructive-text')}>tenggat {shortDate(selected.due)}</span>
                    </p>
                </div>
                <LinkButton href={taskUrl(selected)}>Buka tugas</LinkButton>
            </div>
        </Card>
    );
}
