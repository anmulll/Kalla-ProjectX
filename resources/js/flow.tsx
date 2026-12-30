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

/** track: tinggi jalur kosong untuk garis yang melompati kolom. lane: jarak antargaris tegak di celah antarkolom. */
const NODE = { width: 132, height: 76, gapX: 56, gapY: 20, track: 12, lane: 12, radius: 8 };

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

/** Isi kolom: kartu tugas, atau jalur kosong untuk garis yang melompatinya. */
type Slot = { key: string; height: number; before: string[] };
type Step = { gap: number; a: string; b: string; y1: number; y2: number; lane: number; lanes: number };

/** Letak atas setiap isi kolom: sejajar dengan yang ditunggunya, tanpa saling menimpa. */
function topsOf(columns: Slot[][]): Map<string, number> {
    const tops = new Map<string, number>();
    const middle = new Map<string, number>();
    const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;
    columns.forEach((list) => {
        const wanted = (slot: Slot) => (slot.before.length ? mean(slot.before.map((key) => middle.get(key)!)) : 0) - slot.height / 2;
        const sorted = list.map((slot) => ({ slot, top: wanted(slot) })).sort((a, b) => a.top - b.top);
        const placed: number[] = [];
        sorted.forEach(({ top }, i) => placed.push(i ? Math.max(top, placed[i - 1] + sorted[i - 1].slot.height + NODE.gapY) : top));
        const shift = mean(sorted.map(({ top }, i) => top - placed[i]));
        sorted.forEach(({ slot }, i) => {
            tops.set(slot.key, placed[i] + shift);
            middle.set(slot.key, placed[i] + shift + slot.height / 2);
        });
    });
    const highest = Math.min(...tops.values());
    return new Map([...tops].map(([key, top]) => [key, top - highest]));
}

/**
 * Letak kartu dan jalan setiap garis. Garis dipecah per celah antarkolom; yang melompati kolom mendapat jalur sendiri di sana, supaya tidak lewat di balik kartu.
 * Di kartu, tiap garis keluar dan masuk di titiknya sendiri, dan tiap belokan tegak punya lajurnya sendiri, supaya tidak ada garis yang menimpa garis lain.
 */
function layout(tasks: Task[]) {
    const columns = columnsOf(tasks);
    const column = new Map(columns.flatMap((list, c) => list.map((t) => [t.id, c] as const)));
    const slots: Slot[][] = columns.map((list) => list.map((t) => ({ key: `${t.id}`, height: NODE.height, before: [] })));
    const edges: { from: number; to: number; steps: Step[] }[] = [];
    tasks.forEach((t) =>
        t.dependsOn.forEach((from) => {
            const [first, last] = [column.get(from), column.get(t.id)!];
            // Data yang saling menunggu bisa menunjuk ke belakang; garisnya tidak digambar.
            if (first === undefined || first >= last) return;
            const steps: Step[] = [];
            let a = `${from}`;
            for (let c = first + 1; c <= last; c++) {
                const b = c === last ? `${t.id}` : `${from}-${t.id}-${c}`;
                if (c < last) slots[c].push({ key: b, height: NODE.track, before: [] });
                slots[c].find((slot) => slot.key === b)!.before.push(a);
                steps.push({ gap: c - 1, a, b, y1: 0, y2: 0, lane: 0, lanes: 0 });
                a = b;
            }
            edges.push({ from, to: t.id, steps });
        }),
    );

    const tops = topsOf(slots);
    const size = new Map(slots.flat().map((slot) => [slot.key, slot.height]));
    const middle = (key: string) => tops.get(key)! + size.get(key)! / 2;
    const steps = edges.flatMap((e) => e.steps);
    // Titik keluar diurutkan menurut tujuannya, titik masuk menurut asalnya, supaya garis dari satu kartu tidak bersilangan.
    const spread = (end: 'a' | 'b', order: (step: Step) => number, set: (step: Step, y: number) => void) =>
        size.forEach((_, key) => {
            const own = steps.filter((step) => step[end] === key).sort((x, y) => order(x) - order(y));
            const apart = Math.min(18, 44 / Math.max(1, own.length - 1));
            own.forEach((step, i) => set(step, middle(key) + (i - (own.length - 1) / 2) * apart));
        });
    spread('a', (step) => middle(step.b), (step, y) => (step.y1 = y));
    spread('b', (step) => step.y1, (step, y) => (step.y2 = y));

    let lanes = 0;
    columns.forEach((_, gap) => {
        // Yang turun di lajur kiri (asal terbawah paling kiri), yang naik di kanan (asal teratas paling kiri).
        const bent = steps.filter((step) => step.gap === gap && Math.abs(step.y2 - step.y1) >= 1);
        const order = (step: Step) => (step.y2 > step.y1 ? -step.y1 : step.y1 + 1e6);
        bent.sort((x, y) => order(x) - order(y)).forEach((step, i) => Object.assign(step, { lane: i + 1, lanes: bent.length }));
        lanes = Math.max(lanes, bent.length);
    });

    const height = Math.max(...slots.flat().map((slot) => tops.get(slot.key)! + slot.height));
    return { columns, edges, tops, height, gapX: Math.max(NODE.gapX, 28 + NODE.lane * lanes) };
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

    // Di layar sempit petanya digeser sampai tugas yang terpilih terlihat, berhenti di tepi kolom supaya tidak ada kartu yang terbelah di kiri.
    const ready = width > 0;
    useEffect(() => {
        const node = box.current?.querySelector<HTMLElement>('[aria-pressed="true"]');
        if (!ready || !node) return;
        // Kolom sebelumnya ikut ditampilkan bila muat, karena dari sanalah panahnya datang.
        const before = [...box.current!.querySelectorAll<HTMLElement>('button')].map((b) => b.offsetLeft).filter((x) => x < node.offsetLeft);
        const previous = before.length ? Math.max(...before) : node.offsetLeft;
        box.current!.scrollLeft = node.offsetLeft + node.offsetWidth - previous <= box.current!.clientWidth ? previous : node.offsetLeft;
    }, [ready]);

    const tasks = all.filter((t) => all.some((other) => t.dependsOn.includes(other.id) || other.dependsOn.includes(t.id)));
    if (!tasks.length) return null;
    const { columns, edges, tops, height, gapX } = layout(tasks);
    // Di ponsel kartunya dirampingkan supaya dua kolom muat utuh berdampingan.
    const narrowest = width ? Math.min(NODE.width, (width - gapX) / 2) : NODE.width;
    const nodeWidth = Math.max(narrowest, (width - gapX * (columns.length - 1)) / columns.length);
    const left = (c: number) => c * (nodeWidth + gapX);
    const place = new Map(columns.flatMap((list, c) => list.map((t) => [t.id, { x: left(c), y: tops.get(`${t.id}`)! }] as const)));

    const selected = tasks.find((t) => t.id === picked) ?? tasks.find((t) => t.id === first) ?? tasks.find((t) => t.status !== 'selesai') ?? tasks[0];
    const held = heldBy(tasks, selected.id);
    const chain = new Set([selected.id, ...held.map((t) => t.id)]);
    /** 2: ikut tertahan. 1: menempel langsung pada tugas terpilih. */
    const rank = ({ from, to }: { from: number; to: number }) => (chain.has(from) && held.some((t) => t.id === to) ? 2 : from === selected.id || to === selected.id ? 1 : 0);

    /** Garis satu celah: mendatar, belok membulat di lajurnya, lalu mendatar lagi sampai tujuan atau menyeberangi kolom yang dilompati. */
    const route = ({ gap, y1, y2, lane, lanes }: Step, last: boolean) => {
        const x1 = left(gap) + nodeWidth;
        const end = last ? left(gap + 1) - 8 : left(gap + 1) + nodeWidth;
        if (!lane) return `M${x1} ${y1}L${end} ${y2}`;
        const x = x1 + 10 + ((gapX - 26) * lane) / (lanes + 1);
        const down = Math.sign(y2 - y1);
        const r = Math.min(NODE.radius, Math.abs(y2 - y1) / 2);
        return `M${x1} ${y1}H${x - r}Q${x} ${y1} ${x} ${y1 + down * r}V${y2 - down * r}Q${x} ${y2} ${x + r} ${y2}H${end}`;
    };

    return (
        <Card title="Task flow" note="panah menuju task yang menunggu; klik task untuk melihat dampaknya">
            <div ref={box} className="-m-1 overflow-x-auto p-1">
                <div role="group" aria-label="Task flow" className="relative" style={{ height, width: left(columns.length) - gapX }}>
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
                                    'absolute flex flex-col justify-between rounded-lg border px-3 py-2 text-left max-sm:px-2 transition-colors hover:border-foreground',
                                    waits ? 'border-accent-border bg-card bg-linear-to-b from-warning-soft to-warning-soft' : 'border-border-control bg-secondary',
                                    on && 'outline-2 outline-foreground',
                                )}
                            >
                                <span className="line-clamp-2 text-sm leading-5 font-medium">{t.title}</span>
                                <span className={clsx('flex items-center gap-1.5 text-xs', waits ? 'text-warning-soft-foreground' : t.state === 'terlambat' ? 'font-semibold text-destructive-text' : 'text-caption-foreground')}>
                                    <span aria-hidden className={clsx('size-2 shrink-0 rounded-full', waits ? 'bg-accent' : fill)} />
                                    <span className="first-letter:uppercase">{waits ? 'waiting' : label}</span>
                                </span>
                            </button>
                        );
                    })}
                    {/* Sesudah kartu di dokumen, supaya titik asal dan ujung panah tidak tertutup tepi kartu. */}
                    <svg aria-hidden className="pointer-events-none absolute inset-0 size-full overflow-visible">
                        {/* Yang menyala digambar terakhir, supaya tidak tertutup garis lain. */}
                        {edges
                            .sort((a, b) => rank(a) - rank(b))
                            .map((edge) => {
                                const level = rank(edge);
                                const head = edge.steps[edge.steps.length - 1];
                                const [x2, y2] = [left(head.gap + 1), head.y2];
                                return (
                                    <g key={`${edge.from}-${edge.to}`} data-edge={`${edge.from}-${edge.to}`} className={['text-muted-foreground', 'text-foreground', 'text-accent-text'][level]}>
                                        <path d={edge.steps.map((step) => route(step, step === head)).join('')} fill="none" stroke="currentColor" strokeWidth={level ? 2 : 1.5} />
                                        <circle cx={left(edge.steps[0].gap) + nodeWidth} cy={edge.steps[0].y1} r={3} fill="currentColor" />
                                        <path d={`M${x2 - 10} ${y2 - 5.5}L${x2 - 1} ${y2}L${x2 - 10} ${y2 + 5.5}Z`} fill="currentColor" />
                                    </g>
                                );
                            })}
                    </svg>
                </div>
            </div>
            <div className="mt-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-border-faint pt-4">
                <div aria-live="polite">
                    <p className="text-base font-semibold">{selected.status === 'selesai' ? 'Sudah done, tidak blocking task lain' : held.length ? `Blocking ${held.length} task berikutnya` : 'Tidak blocking task lain'}</p>
                    <p className="text-caption-foreground">
                        {selected.title}, {selected.assignee}, <span className={clsx(isLate(selected, today) && 'text-destructive-text')}>deadline {shortDate(selected.due)}</span>
                    </p>
                </div>
                <LinkButton href={taskUrl(selected)}>Buka task</LinkButton>
            </div>
        </Card>
    );
}
