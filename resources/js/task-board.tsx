import { Link, usePage, useRemember } from '@inertiajs/react';
import clsx from 'clsx';
import { ArrowRightLeft } from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { daysBetween, shortDate } from './format';
import { isLate, TaskLink, TaskMarks, TaskNote } from './project-parts';
import { CheckButtons, NEXT, useStatusChange, waits } from './task-status';
import type { SharedProps, Task, TaskStatus } from './types';
import { Avatar, Badge, Button, buttonClass, morph, Pill, taskStates } from './ui';

/** at: tanggal selesainya. */
type BoardTask = Task & { at?: string };

const EMPTY: Record<TaskStatus, string> = {
    belum: 'Tidak ada task To Do.',
    berjalan: 'Tidak ada task yang In Progress.',
    terhambat: 'Tidak ada task yang Blocked.',
    selesai: 'Task yang done seminggu terakhir tampil di sini.',
};

/** Papan kanban: satu kolom per status. Kartu digeser, atau statusnya dipilih di kartu (ponsel dan keyboard). */
export function TaskBoard({ tasks, done }: { tasks: Task[]; done: (Task & { at: string })[] }) {
    const { user, today } = usePage<SharedProps>().props;
    const [project, setProject] = useRemember(0, 'papan-proyek');
    // Anggota mulai dari tugasnya sendiri.
    const [person, setPerson] = useRemember(user!.role === 'anggota' ? user!.id : 0, 'papan-orang');
    const [lateOnly, setLateOnly] = useRemember(false, 'papan-lewat');
    const [urgentOnly, setUrgentOnly] = useRemember(false, 'papan-prioritas');
    const [dragged, setDragged] = useState<BoardTask | null>(null);
    const [over, setOver] = useState<TaskStatus | null>(null);
    const [move, setMove] = useState<{ task: Task; to: TaskStatus; key: number } | null>(null);

    // Nilainya diterima sudah dibaca: morph menunda pembaruan, dan saat itu React sudah mengembalikan dropdown ke nilai lama.
    const pick = (set: (id: number) => void, value: string) => morph(() => set(Number(value)));

    const all: BoardTask[] = [...tasks, ...done];
    const projects = byName(all.map((t) => [t.projectId, t.project]));
    const people = byName([[user!.id, user!.name], ...all.map((t): [number, string] => [t.assigneeId, t.assignee])]);
    const scoped = all.filter((t) => (!project || t.projectId === project) && (!person || t.assigneeId === person));
    const late = scoped.filter((t) => isLate(t, today));
    const urgent = scoped.filter((t) => t.priority === 'tinggi' && t.status !== 'selesai');
    const shown = scoped.filter((t) => (!lateOnly || late.includes(t)) && (!urgentOnly || urgent.includes(t)));

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
                <select aria-label="Filter project" className="control w-full! sm:w-64!" value={project} onChange={(e) => pick(setProject, e.target.value)}>
                    <option value={0}>Semua project</option>
                    {projects.map(([id, name]) => (
                        <option key={id} value={id}>
                            {name}
                        </option>
                    ))}
                </select>
                <select aria-label="Filter orang" className="control w-full! sm:w-56!" value={person} onChange={(e) => pick(setPerson, e.target.value)}>
                    <option value={0}>Semua orang</option>
                    {people.map(([id, name]) => (
                        <option key={id} value={id}>
                            {id === user!.id ? 'My task' : name}
                        </option>
                    ))}
                </select>
                <Pill on={lateOnly} count={late.length} disabled={!late.length && !lateOnly} onClick={() => morph(() => setLateOnly(!lateOnly))}>
                    Overdue
                </Pill>
                <Pill on={urgentOnly} count={urgent.length} disabled={!urgent.length && !urgentOnly} onClick={() => morph(() => setUrgentOnly(!urgentOnly))}>
                    High priority
                </Pill>
            </div>
            {move && <Move key={move.key} task={move.task} to={move.to} />}
            <div className="grid auto-cols-[minmax(14rem,1fr)] grid-flow-col gap-3 overflow-x-auto pb-2 relative">
                {(Object.keys(taskStates) as TaskStatus[]).map((status) => {
                    const list = shown.filter((t) => t.status === status).sort((a, b) => (status === 'selesai' ? b.at!.localeCompare(a.at!) : a.due.localeCompare(b.due)));
                    return (
                        <section
                            key={status}
                            aria-label={taskStates[status].label}
                            className={clsx('flex max-h-[75dvh] min-h-48 flex-col rounded-xl border p-2 transition-colors', over === status ? 'border-primary-soft-border bg-primary-soft' : 'border-transparent bg-secondary')}
                            onDragOver={(e) => {
                                if (!dragged || dragged.status === status) return;
                                e.preventDefault();
                                setOver(status);
                            }}
                            onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setOver(null)}
                            onDrop={(e) => {
                                e.preventDefault();
                                if (dragged) setMove({ task: dragged, to: status, key: Date.now() });
                                setOver(null);
                            }}
                        >
                            <h2 className="flex items-center justify-between gap-2 px-1 pt-1 pb-3">
                                <Badge tone={taskStates[status].tone}>{taskStates[status].label}</Badge>
                                <span className="pr-1 text-base font-bold tabular-nums">{list.length}</span>
                            </h2>
                            {/* Kolomnya digulir sendiri, jadi nama status tetap terlihat. Jarak dalamnya memberi ruang untuk garis fokus dan bayangan kartu. */}
                            <ul className="-m-0.5 min-h-0 space-y-2 overflow-y-auto p-0.5 [scrollbar-width:thin]">
                                {list.map((t) => (
                                    <BoardCard
                                        key={t.id}
                                        task={t}
                                        onDrag={(on) => {
                                            setDragged(on ? t : null);
                                            if (!on) setOver(null);
                                        }}
                                    />
                                ))}
                            </ul>
                            {!list.length && <p className="px-1 text-xs text-caption-foreground">{EMPTY[status]}</p>}
                        </section>
                    );
                })}
            </div>
        </div>
    );
}

const byName = (pairs: (readonly (number | string)[])[]) => [...new Map(pairs as [number, string][])].sort((a, b) => a[1].localeCompare(b[1]));

/** Menjalankan satu geseran. Alasan terhambat, pengembalian, dan pesan penolakan sama dengan pilihan status biasa. */
function Move({ task, to }: { task: Task; to: TaskStatus }) {
    const { change, after } = useStatusChange(task);
    const sent = useRef(false);
    useEffect(() => {
        if (sent.current) return;
        sent.current = true;
        change(to);
    }, []);
    return after;
}

function BoardCard({ task: t, onDrag }: { task: BoardTask; onDrag: (on: boolean) => void }) {
    const { user, today } = usePage<SharedProps>().props;
    const late = isLate(t, today);
    const check = t.status === 'selesai' && !t.checked && (t.canCheck || t.canSendBack);
    const { change, busy, after } = useStatusChange(t);
    const next = t.canUpdate ? NEXT[t.status] : undefined;
    return (
        <li
            draggable={t.canUpdate}
            onDragStart={(e) => {
                e.dataTransfer.setData('text/plain', t.title);
                onDrag(true);
            }}
            onDragEnd={() => onDrag(false)}
            style={{ viewTransitionName: `tugas-${t.id}`, viewTransitionClass: 'geser' } as CSSProperties}
            className={clsx('space-y-2 rounded-lg border bg-card p-3 transition hover:border-border-strong hover:shadow-card', t.canUpdate && 'cursor-grab active:cursor-grabbing')}
        >
            <div>
                <Link href={`/proyek/${t.projectId}`} className="block truncate text-xs text-primary-text underline-offset-4 hover:underline">
                    {t.project}
                </Link>
                <p>
                    <TaskLink task={t} />
                </p>
                <TaskNote task={t} />
                <TaskMarks task={t} className="mt-1.5" />
            </div>
            <div className="flex items-center gap-2">
                <Avatar name={t.assignee} self={t.assigneeId === user!.id} />
                <p className="min-w-0 flex-1 text-xs">
                    <span className="block truncate font-medium">{t.assignee}</span>
                    <span className={clsx('block tabular-nums', late ? 'font-semibold text-destructive-text' : 'text-caption-foreground')}>
                        {t.at ? `Done ${shortDate(t.at)}` : late ? `Overdue ${daysBetween(t.due, today)} hari` : `Deadline ${shortDate(t.due)}`}
                    </span>
                </p>
                {t.canUpdate && !check && (
                    // Pilihan bawaan di atas ikon, supaya tetap bisa dipakai dengan sentuhan, keyboard, dan pembaca layar.
                    <span className="relative shrink-0" title="Pindahkan">
                        <select aria-label={`Pindahkan ${t.title}`} disabled={busy} className="control peer absolute inset-0 overflow-hidden opacity-0" value={t.status} onChange={(e) => change(e.target.value as TaskStatus)}>
                            {Object.entries(taskStates).map(([key, { label }]) => (
                                <option key={key} value={key} disabled={waits(t, key as TaskStatus)}>
                                    {label}
                                </option>
                            ))}
                        </select>
                        <span aria-hidden className={clsx(buttonClass({ variant: 'ghost', icon: true }), 'pointer-events-none relative peer-hover:bg-muted-hover peer-focus-visible:outline-2')}>
                            <ArrowRightLeft />
                        </span>
                    </span>
                )}
            </div>
            {check ? (
                <CheckButtons task={t} />
            ) : (
                next &&
                !waits(t, next[0]) && (
                    <Button variant="outline" className="w-full" disabled={busy} aria-label={`${next[1]} ${t.title}`} onClick={() => change(next[0])}>
                        {next[1]}
                    </Button>
                )
            )}
            {after}
        </li>
    );
}
