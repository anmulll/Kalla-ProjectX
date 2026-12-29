import { Head, Link, router } from '@inertiajs/react';
import clsx from 'clsx';
import { ExternalLink, Search, SearchX } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { Project, TaskStatus } from '../types';
import { Avatar, Badge, Card, Empty, PageHeader, projectState, taskStates } from '../ui';

type Item = {
    id: number;
    title: string;
    note: string;
    url: string | null;
    external?: boolean;
    project?: Pick<Project, 'status' | 'condition' | 'daysLate'>;
    task?: TaskStatus;
    /** Hanya untuk orang: proyek yang diikutinya dan boleh dilihat pengguna. */
    projects?: { id: number; name: string }[];
};
type Group = { id: string; label: string; total: number; items: Item[] };

/** groups null: kata pencariannya belum cukup. */
export default function SearchPage({ q, groups }: { q: string; groups: Group[] | null }) {
    const [text, setText] = useState(q);
    const first = useRef(true);
    useEffect(() => {
        if (first.current) {
            first.current = false;
            return;
        }
        const timer = setTimeout(() => router.get('/cari', text.trim() ? { q: text.trim() } : {}, { preserveState: true, preserveScroll: true, replace: true }), 300);
        return () => clearTimeout(timer);
    }, [text]);

    const found = groups?.filter((g) => g.total > 0) ?? [];
    const total = found.reduce((sum, g) => sum + g.total, 0);
    return (
        <>
            <Head title={q ? `Cari ${q}` : 'Cari'} />
            <PageHeader title="Cari">Project, task, orang, meeting, dan dokumen yang boleh Anda lihat</PageHeader>
            <div className="relative mb-4 max-w-2xl">
                <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
                <input type="search" autoFocus maxLength={100} aria-label="Cari di semua project" placeholder="Misalnya pondasi, granit, atau nama orang" className="control pl-10!" value={text} onChange={(e) => setText(e.target.value)} />
            </div>
            <p role="status" className="sr-only">
                {groups && `${total} hasil untuk ${q}`}
            </p>
            {!groups ? (
                <Card>
                    <Empty icon={Search} title="Ketik minimal dua karakter">
                        Beberapa keyword sekaligus mempersempit hasil, misalnya "pondasi gudang".
                    </Empty>
                </Card>
            ) : !total ? (
                <Card>
                    <Empty icon={SearchX} title={`Tidak ada hasil untuk "${q}"`}>
                        Coba keyword yang lebih pendek atau cek ejaannya. Project di luar akses Anda tidak ikut dicari.
                    </Empty>
                </Card>
            ) : (
                <div className={clsx('*:mb-4 *:break-inside-avoid', found.length > 1 && 'gap-4 xl:columns-2')}>
                    {found.map((g) => (
                        <Card key={g.id} title={g.label} note={g.total > g.items.length ? `${g.items.length} dari ${g.total}, tambah keyword untuk mempersempit` : `${g.total} hasil`} flush className="overflow-hidden">
                            <ul>
                                {g.items.map((i) => (
                                    <Result key={i.id} item={i} />
                                ))}
                            </ul>
                        </Card>
                    ))}
                </div>
            )}
        </>
    );
}

function Result({ item: i }: { item: Item }) {
    const state = i.project ? projectState(i.project) : i.task && taskStates[i.task];
    const link = 'font-medium after:absolute after:inset-0';
    return (
        <li className="relative flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border-faint px-5 py-3 transition-colors has-[>div>a]:hover:bg-secondary sm:px-6">
            {i.projects && <Avatar name={i.title} />}
            <div className="min-w-0 flex-1 basis-52">
                {i.url === null ? (
                    <p className="font-medium">{i.title}</p>
                ) : i.external ? (
                    <a href={i.url} target="_blank" rel="noopener noreferrer" className={link}>
                        {i.title} <ExternalLink aria-label="buka di tab baru" className="inline size-3.5" />
                    </a>
                ) : (
                    <Link href={i.url} className={link}>
                        {i.title}
                    </Link>
                )}
                <p className="text-xs text-caption-foreground">{i.note}</p>
                {i.projects && (
                    <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs">
                        {i.projects.map((p) => (
                            <Link key={p.id} href={`/proyek/${p.id}/tim`} className="text-primary-text underline-offset-4 hover:underline">
                                {p.name}
                            </Link>
                        ))}
                    </p>
                )}
            </div>
            {state && <Badge tone={state.tone}>{state.label}</Badge>}
        </li>
    );
}
