import { Head, Link, router, usePage } from '@inertiajs/react';
import clsx from 'clsx';
import { AlarmClock, Bell, CalendarClock, CheckCheck, ClipboardCheck, FolderCheck, ListChecks, MessageSquare, ShieldAlert, Users, Wallet, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { Facets } from '../facets';
import { dayNumber, longDate, time } from '../format';
import type { SharedProps } from '../types';
import { Badge, Button, Card, Empty, PageHeader, Pill } from '../ui';

type Kind = 'pengajuan' | 'tugas' | 'tenggat' | 'meeting' | 'feedback' | 'tim' | 'status' | 'risiko' | 'anggaran';
type Notice = { id: number; kind: Kind; title: string; body: string | null; project: string | null; at: string; read: boolean };

const ICONS: Record<Kind, LucideIcon> = { pengajuan: ClipboardCheck, tugas: ListChecks, tenggat: AlarmClock, meeting: CalendarClock, feedback: MessageSquare, tim: Users, status: FolderCheck, risiko: ShieldAlert, anggaran: Wallet };

const LABELS: Record<Kind, string> = { pengajuan: 'Request', tugas: 'Task', tenggat: 'Deadline', meeting: 'Meeting', feedback: 'Feedback', tim: 'Tim', status: 'Status project', risiko: 'Risk', anggaran: 'Budget' };

export default function Notices({ notices }: { notices: Notice[] }) {
    const { user, today } = usePage<SharedProps>().props;
    const unread = user!.unread;
    const [onlyNew, setOnlyNew] = useState(false);
    const [kind, setKind] = useState<Kind | null>(null);
    const [project, setProject] = useState<string | null>(null);
    const fresh = notices.filter((n) => !onlyNew || !n.read);
    const shown = fresh.filter((n) => (!kind || n.kind === kind) && (!project || n.project === project));
    const days = [...new Set(shown.map((n) => n.at.slice(0, 10)))];
    const dayName = (d: string) => ['Hari ini', 'Kemarin'][dayNumber(today) - dayNumber(d)] ?? longDate(d);
    // Pilihan yang sedang dipakai tetap tampil walaupun jumlahnya nol, supaya bisa dilepas.
    const kinds = (Object.keys(LABELS) as Kind[]).map((id) => ({ id, label: LABELS[id], icon: ICONS[id], count: fresh.filter((n) => n.kind === id).length })).filter((k) => k.count || k.id === kind);
    const projects = [...new Set(notices.flatMap((n) => n.project ?? []))]
        .map((name) => ({ id: name, label: name, count: fresh.filter((n) => n.project === name).length }))
        .filter((p) => p.count || p.id === project)
        .sort((a, b) => b.count - a.count);
    return (
        <>
            <Head title="Notifikasi" />
            <PageHeader
                title="Notifikasi"
                actions={
                    unread > 0 && (
                        <Button variant="outline" onClick={() => router.post('/notifikasi/dibaca', {}, { preserveScroll: true })}>
                            <CheckCheck /> Mark all as read
                        </Button>
                    )
                }
            >
                Request, task, deadline, meeting, dan feedback yang terkait Anda
            </PageHeader>
            {notices.length > 0 && (
                <div role="group" aria-label="Filter notifikasi" className="mb-4 flex flex-wrap gap-2">
                    <Pill on={!onlyNew} count={notices.length} onClick={() => setOnlyNew(false)}>
                        Semua
                    </Pill>
                    <Pill on={onlyNew} count={notices.filter((n) => !n.read).length} onClick={() => setOnlyNew(true)}>
                        Unread
                    </Pill>
                </div>
            )}
            <div className={clsx('grid items-start gap-4', notices.length > 0 && 'xl:grid-cols-[minmax(0,1fr)_21rem]')}>
                {notices.length > 0 && (
                    <div className="grid gap-4 xl:sticky xl:top-4 xl:order-last">
                        <Card title="Tipe">
                            <Facets label="Filter per tipe" items={kinds} value={kind} onChange={setKind} />
                        </Card>
                        {projects.length > 1 && (
                            <Card title="Project" className="max-xl:hidden">
                                <Facets label="Filter per project" items={projects} value={project} onChange={setProject} />
                            </Card>
                        )}
                    </div>
                )}
                <Card flush className="overflow-hidden">
                    {shown.length ? (
                        days.map((day) => (
                            <section key={day} aria-label={dayName(day)} className="border-t border-border-faint first:border-t-0">
                                <h2 className="flex items-baseline gap-2 bg-secondary px-5 py-2 text-xs font-semibold text-secondary-foreground sm:px-6">
                                    {dayName(day)} <span className="font-medium tabular-nums">{shown.filter((n) => n.at.startsWith(day)).length}</span>
                                </h2>
                                <ul className="divide-y divide-border-faint">
                                    {shown
                                        .filter((n) => n.at.startsWith(day))
                                        .map((n) => {
                                            const Icon = ICONS[n.kind];
                                            return (
                                                <li key={n.id}>
                                                    <Link href={`/notifikasi/${n.id}`} className="flex items-start gap-4 px-5 py-4 transition-colors hover:bg-muted-hover focus-visible:-outline-offset-2 sm:px-6">
                                                        <Icon aria-hidden className={clsx('mt-0.5 size-5 shrink-0', n.read ? 'text-muted-foreground' : 'text-primary-icon')} />
                                                        <span className="min-w-0 flex-1">
                                                            <span className={clsx('block break-words', n.read ? 'text-secondary-foreground' : 'font-semibold')}>{n.title}</span>
                                                            {n.project && !n.title.includes(n.project) && !n.body?.includes(n.project) && <span className="block text-xs text-secondary-foreground">{n.project}</span>}
                                                            {n.body && <span className="mt-0.5 line-clamp-3 max-w-[70ch] text-xs break-words whitespace-pre-line text-caption-foreground">{n.body}</span>}
                                                        </span>
                                                        <span className="flex shrink-0 items-center gap-3 text-xs text-caption-foreground tabular-nums">
                                                            {!n.read && <Badge tone="info">Baru</Badge>}
                                                            {time(n.at)}
                                                        </span>
                                                    </Link>
                                                </li>
                                            );
                                        })}
                                </ul>
                            </section>
                        ))
                    ) : (
                        <Empty icon={Bell} title={kind || project ? 'Tidak ada yang cocok' : onlyNew ? 'Semua sudah dibaca' : 'Belum ada notifikasi'}>
                            {kind || project ? 'Lepas salah satu filter untuk melihat yang lain.' : onlyNew ? 'Notifikasi baru akan muncul di sini.' : 'Request, task baru, deadline dekat, invite meeting, dan feedback akan muncul di sini.'}
                        </Empty>
                    )}
                </Card>
            </div>
        </>
    );
}
