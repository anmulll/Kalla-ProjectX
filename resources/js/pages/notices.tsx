import { Head, Link, router, usePage } from '@inertiajs/react';
import clsx from 'clsx';
import { AlarmClock, Bell, CalendarClock, CheckCheck, ClipboardCheck, FolderCheck, ListChecks, MessageSquare, ShieldAlert, Users, Wallet, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { dateTime } from '../format';
import type { SharedProps } from '../types';
import { Badge, Button, Card, Empty, PageHeader, Pill } from '../ui';

type Kind = 'pengajuan' | 'tugas' | 'tenggat' | 'meeting' | 'feedback' | 'tim' | 'status' | 'risiko' | 'anggaran';
type Notice = { id: number; kind: Kind; title: string; body: string | null; project: string | null; at: string; read: boolean };

const ICONS: Record<Kind, LucideIcon> = { pengajuan: ClipboardCheck, tugas: ListChecks, tenggat: AlarmClock, meeting: CalendarClock, feedback: MessageSquare, tim: Users, status: FolderCheck, risiko: ShieldAlert, anggaran: Wallet };

export default function Notices({ notices }: { notices: Notice[] }) {
    const unread = usePage<SharedProps>().props.user!.unread;
    const [onlyNew, setOnlyNew] = useState(false);
    const shown = notices.filter((n) => !onlyNew || !n.read);
    return (
        <>
            <Head title="Notifikasi" />
            <PageHeader
                title="Notifikasi"
                actions={
                    unread > 0 && (
                        <Button variant="outline" onClick={() => router.post('/notifikasi/dibaca', {}, { preserveScroll: true })}>
                            <CheckCheck /> Tandai semua dibaca
                        </Button>
                    )
                }
            >
                Pengajuan, tugas, tenggat, meeting, dan feedback yang menyangkut Anda
            </PageHeader>
            {notices.length > 0 && (
                <div role="group" aria-label="Saring notifikasi" className="mb-4 flex flex-wrap gap-2">
                    <Pill on={!onlyNew} count={notices.length} onClick={() => setOnlyNew(false)}>
                        Semua
                    </Pill>
                    <Pill on={onlyNew} count={notices.filter((n) => !n.read).length} onClick={() => setOnlyNew(true)}>
                        Belum dibaca
                    </Pill>
                </div>
            )}
            <Card flush className="overflow-hidden">
                {shown.length ? (
                    <ul className="divide-y divide-border-faint">
                        {shown.map((n) => {
                            const Icon = ICONS[n.kind];
                            return (
                                <li key={n.id}>
                                    <Link href={`/notifikasi/${n.id}`} className="flex items-start gap-4 px-5 py-4 transition-colors hover:bg-muted-hover focus-visible:-outline-offset-2 sm:px-6">
                                        <Icon aria-hidden className={clsx('mt-0.5 size-5 shrink-0', n.read ? 'text-muted-foreground' : 'text-primary-icon')} />
                                        <span className="min-w-0 flex-1">
                                            <span className={clsx('block break-words', n.read ? 'text-secondary-foreground' : 'font-semibold')}>{n.title}</span>
                                            {n.project && !n.title.includes(n.project) && !n.body?.includes(n.project) && <span className="block text-xs text-secondary-foreground">{n.project}</span>}
                                            {n.body && <span className="mt-0.5 line-clamp-3 max-w-[70ch] text-xs break-words whitespace-pre-line text-caption-foreground">{n.body}</span>}
                                            <span className="mt-1 block text-xs text-caption-foreground tabular-nums">{dateTime(n.at)}</span>
                                        </span>
                                        {!n.read && <Badge tone="info">Baru</Badge>}
                                    </Link>
                                </li>
                            );
                        })}
                    </ul>
                ) : (
                    <Empty icon={Bell} title={onlyNew ? 'Semua sudah dibaca' : 'Belum ada notifikasi'}>
                        {onlyNew ? 'Notifikasi baru akan muncul di sini.' : 'Pengajuan, tugas baru, tenggat dekat, undangan meeting, dan feedback akan muncul di sini.'}
                    </Empty>
                )}
            </Card>
        </>
    );
}
