import { Link, router, useForm, usePage } from '@inertiajs/react';
import clsx from 'clsx';
import { ExternalLink, Pencil, Plus, X } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { date, dateTime, daysBetween, dueIn } from './format';
import { Mention, Mentioned } from './mention';
import { priorities, taskUrl } from './project-parts';
import { TaskModal } from './task-modal';
import { CheckButtons, TaskStatusPicker } from './task-status';
import type { Member, Person, SharedProps, Task, TaskChoice } from './types';
import { Avatar, Badge, Button, buttonClass, Progress, taskStates } from './ui';

type Linked = { id: number; title: string; done: boolean };
/** Bagian dari data halaman tugas yang dipakai panel. */
type Detail = {
    task: Task & { description: string | null };
    project: { id: number; name: string; unit: string; start: string; end: string; team: Member[] };
    items: { id: number; text: string; done: boolean }[];
    canEditItems: boolean;
    mentionable: Person[];
    files: unknown[];
    documents: unknown[];
    logs: { id: number; type: string; body: string | null; user: string; at: string }[];
    before: Linked[];
    after: Linked[];
    others: TaskChoice[];
    phases: string[];
    canManage: boolean;
};

/** Panel samping rincian tugas. open: untuk onClick tautan tugas; show: membuka lewat alamatnya. */
export function useTaskDrawer() {
    const [url, show] = useState<string | null>(null);
    const open = (e: MouseEvent, href: string) => {
        // Ctrl, Cmd, atau Shift + klik tetap membuka halamannya di tab atau jendela baru.
        if (e.button || e.ctrlKey || e.metaKey || e.shiftKey) return;
        e.preventDefault();
        show(href);
    };
    return [open, url ? <TaskDrawer url={url} onOpen={show} onClose={() => show(null)} /> : null, show] as const;
}

function TaskDrawer({ url, onOpen, onClose }: { url: string; onOpen: (url: string) => void; onClose: () => void }) {
    const { props } = usePage<SharedProps>();
    const ref = useRef<HTMLDialogElement>(null);
    const [data, setData] = useState<Detail | null>(null);
    const [failed, setFailed] = useState(false);
    const [editing, setEditing] = useState(false);
    useLayoutEffect(() => {
        const dialog = ref.current!;
        dialog.showModal();
        return () => dialog.close();
    }, []);
    // props berganti di setiap kunjungan, jadi isi panel ikut segar setelah status atau checklist diubah.
    useEffect(() => {
        const stop = new AbortController();
        setFailed(false);
        fetch(url, { headers: { Accept: 'application/json' }, cache: 'no-store', signal: stop.signal })
            .then((r) => (r.ok ? r.json() : Promise.reject()))
            .then(setData)
            .catch(() => !stop.signal.aborted && setFailed(true));
        return () => stop.abort();
    }, [url, props]);
    const shown = data && taskUrl(data.task) === url ? data : null;

    return (
        <dialog
            ref={ref}
            aria-label={shown ? `Task: ${shown.task.title}` : 'Detail task'}
            onCancel={(e) => {
                e.preventDefault();
                if (e.target === e.currentTarget) onClose();
            }}
            onClick={(e) => e.target === e.currentTarget && onClose()}
            className="m-0 ml-auto h-dvh max-h-none w-[min(30rem,100vw)] max-w-none cursor-auto border-l bg-popover p-0 text-left text-sm text-foreground shadow-overlay select-text open:animate-[slide-right_280ms_cubic-bezier(0.16,1,0.3,1)]"
        >
            <div className="flex min-h-full flex-col">
                <header className="sticky top-0 z-10 flex items-center gap-2 border-b bg-popover px-5 py-3">
                    {shown && (
                        <Link href={`/proyek/${shown.project.id}`} className="min-w-0 truncate rounded-full border border-primary-soft-border bg-primary-soft px-3 py-1 text-xs font-semibold text-primary-text">
                            {shown.project.name}
                        </Link>
                    )}
                    <span className="ml-auto flex shrink-0 gap-1">
                        {shown?.canManage && (
                            <Button variant="ghost" icon aria-label="Edit task" title="Edit task" onClick={() => setEditing(true)}>
                                <Pencil />
                            </Button>
                        )}
                        <Link href={url} aria-label="Buka halaman task" title="Buka halaman task" className={buttonClass({ variant: 'ghost', icon: true })}>
                            <ExternalLink />
                        </Link>
                        <Button variant="ghost" icon onClick={onClose} aria-label="Tutup">
                            <X />
                        </Button>
                    </span>
                </header>
                {shown ? (
                    <Body data={shown} onOpen={onOpen} />
                ) : (
                    <p role="status" className="px-5 py-8 text-caption-foreground">
                        {failed ? 'Detail task tidak bisa di-load. Buka halaman task-nya lewat tombol di atas.' : 'Loading detail task…'}
                    </p>
                )}
            </div>
            {editing && shown && <TaskModal project={shown.project} members={shown.project.team} phases={shown.phases} others={shown.others} task={shown.task} onClose={() => setEditing(false)} />}
        </dialog>
    );
}

function Body({ data, onOpen }: { data: Detail; onOpen: (url: string) => void }) {
    const { task, project, items, canEditItems, files, documents, logs, mentionable, before, after } = data;
    const { today, user } = usePage<SharedProps>().props;
    const url = taskUrl(task);
    const member = project.team.find((m) => m.id === task.assigneeId);
    const length = daysBetween(task.start, task.due) + 1;
    const day = daysBetween(task.start, today) + 1;
    const done = task.status === 'selesai';
    const late = !done && task.due < today;
    const checked = items.filter((i) => i.done).length;
    const notes = logs.filter((l) => l.type === 'catatan');
    const step = useForm({ text: '' });
    const note = useForm({ body: '' });
    const links = (list: Linked[]) => (
        <ul className="space-y-1">
            {list.map((t) => (
                <li key={t.id}>
                    <button type="button" onClick={() => onOpen(taskUrl(t))} className="rounded-sm text-left font-medium text-primary-text underline-offset-4 hover:underline">
                        {t.title}
                    </button>
                    {t.done && <span className="text-caption-foreground"> (done)</span>}
                </li>
            ))}
        </ul>
    );

    return (
        <div className="enter space-y-5 px-5 py-5">
            <div>
                <h2 className="text-lg font-semibold tracking-tight">{task.title}</h2>
                <p className="text-xs text-caption-foreground">
                    {project.unit}, phase  {task.phase}
                </p>
            </div>

            {task.canUpdate ? <TaskStatusPicker task={task} /> : <Badge tone={taskStates[task.status].tone}>{taskStates[task.status].label}</Badge>}
            {(task.canCheck || task.canSendBack) && done && !task.checked && <CheckButtons task={task} />}
            {task.reason && <p className="rounded-lg border border-accent-border bg-warning-soft px-3 py-2 text-warning-soft-foreground">{task.reason}</p>}
            {task.returned && <p className="text-warning-soft-foreground">Revisi dari PM:  {task.returned}</p>}

            <dl className="divide-y divide-border-faint border-y border-border-faint">
                <Row label="PIC">
                    <span className="flex items-center gap-2.5">
                        <Avatar name={task.assignee} />
                        <span>
                            <span className="block font-semibold">{task.assignee}</span>
                            {member && <span className="block text-xs text-caption-foreground">{member.role}</span>}
                        </span>
                    </span>
                </Row>
                <Row label="Tanggal">
                    <span className="block font-semibold tabular-nums">
                        {date(task.start)} – {date(task.due)}
                    </span>
                    <span className={clsx('block text-xs tabular-nums', late ? 'font-semibold text-destructive-text' : 'text-caption-foreground')}>
                        {length} hari{done ? '' : late ? `, ${dueIn(today, task.due).toLowerCase()}` : day < 1 ? `, mulai ${1 - day} hari lagi` : `, hari ke-${day} dari ${length}`}
                    </span>
                </Row>
                <Row label="Priority">
                    <Badge tone={task.priority === 'tinggi' ? 'danger' : 'neutral'}>{priorities[task.priority]}</Badge>
                </Row>
                <Row label="Jam kerja">{task.hours ? `${task.hours} jam untuk seluruh task` : <span className="text-caption-foreground">Belum diestimasi</span>}</Row>
                {before.length > 0 && <Row label="Dependency">{links(before)}</Row>}
                {after.length > 0 && <Row label="Blocking">{links(after)}</Row>}
                <Row label="Attachment">
                    {files.length} evidence, {documents.length} dokumen
                </Row>
            </dl>

            {!done && <Progress value={Math.round((Math.min(length, Math.max(0, day)) / length) * 100)} tone={late ? 'danger' : 'success'} label="Waktu terpakai" />}
            {task.description && <p className="rounded-lg bg-secondary px-3.5 py-3 whitespace-pre-line">{task.description}</p>}

            {(items.length > 0 || canEditItems) && (
                <section aria-label="Checklist">
                    <h3 className="mb-2 flex justify-between gap-3 font-semibold">
                        Checklist
                        {items.length > 0 && (
                            <span className="text-xs font-normal text-caption-foreground tabular-nums">
                                {checked} dari {items.length}
                            </span>
                        )}
                    </h3>
                    {items.length > 0 && <Progress value={Math.round((checked / items.length) * 100)} label="Step done" />}
                    <ul className="mt-1">
                        {items.map((i) => (
                            <li key={i.id}>
                                <label className={clsx('flex items-center gap-2.5 py-2', canEditItems && 'cursor-pointer')}>
                                    <input type="checkbox" className="checkbox" disabled={!canEditItems} checked={i.done} onChange={(e) => router.patch(`${url}/ceklis/${i.id}`, { done: e.target.checked }, { preserveScroll: true })} />
                                    <span className={clsx('min-w-0 break-words', i.done && 'text-caption-foreground line-through')}>{i.text}</span>
                                </label>
                            </li>
                        ))}
                    </ul>
                    {canEditItems && (
                        <Add
                            label="Step baru"
                            value={step.data.text}
                            error={step.errors.text}
                            busy={step.processing}
                            max={255}
                            onChange={(text) => step.setData('text', text)}
                            onSubmit={() => step.post(`${url}/ceklis`, { preserveScroll: true, onSuccess: () => step.reset() })}
                        />
                    )}
                </section>
            )}

            <section aria-label="Catatan">
                <h3 className="mb-2 flex justify-between gap-3 font-semibold">
                    Catatan <span className="text-xs font-normal text-caption-foreground tabular-nums">{notes.length}</span>
                </h3>
                <ul className="space-y-3">
                    {notes.map((l) => (
                        <li key={l.id} className="flex gap-2.5">
                            <Avatar name={l.user} />
                            <div className="min-w-0">
                                <p className="text-xs">
                                    <span className="font-semibold">{l.user}</span> <span className="text-caption-foreground">{dateTime(l.at)}</span>
                                </p>
                                <p className="break-words whitespace-pre-line">
                                    <Mentioned text={l.body ?? ''} people={mentionable} />
                                </p>
                            </div>
                        </li>
                    ))}
                </ul>
                {user!.role !== 'pengguna' && (
                    <Add
                        label="Tulis catatan"
                        people={mentionable}
                        value={note.data.body}
                        error={note.errors.body}
                        busy={note.processing}
                        max={2000}
                        onChange={(body) => note.setData('body', body)}
                        onSubmit={() => note.post(`${url}/catatan`, { preserveScroll: true, onSuccess: () => note.reset() })}
                    />
                )}
            </section>
        </div>
    );
}

const Row = ({ label, children }: { label: string; children: ReactNode }) => (
    <div className="flex items-center gap-3 py-3">
        <dt className="w-24 shrink-0 text-xs text-caption-foreground">{label}</dt>
        <dd className="min-w-0 flex-1">{children}</dd>
    </div>
);

function Add({ label, people = [], value, error, busy, max, onChange, onSubmit }: { label: string; people?: Person[]; value: string; error?: string; busy: boolean; max: number; onChange: (v: string) => void; onSubmit: () => void }) {
    return (
        <form
            className="mt-3"
            onSubmit={(e) => {
                e.preventDefault();
                onSubmit();
            }}
        >
            <div className="flex gap-2">
                <Mention people={people} value={value} onChange={onChange} up className="min-w-0 flex-1">
                    {(aria) => <input {...(people.length ? aria : {})} aria-label={label} placeholder={people.length ? `${label}, @ untuk menyebut orang` : label} required maxLength={max} className="control" value={value} onChange={(e) => onChange(e.target.value)} />}
                </Mention>
                <Button type="submit" icon disabled={busy} aria-label={`Tambah: ${label}`} className="size-auto! w-11!">
                    <Plus />
                </Button>
            </div>
            {error && (
                <p role="alert" className="mt-1.5 text-xs text-destructive-text">
                    {error}
                </p>
            )}
        </form>
    );
}
