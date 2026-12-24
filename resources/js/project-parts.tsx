import { Link } from '@inertiajs/react';
import { ExternalLink, FileText, ListChecks } from 'lucide-react';
import type { ReactNode } from 'react';
import { date, dateTime } from './format';
import type { Approval, Person, Project, Task } from './types';
import { Avatar, Empty } from './ui';

export type Document = { id: number; name: string; kind: string; url: string; adder: string; at: string };
export type Feedback = { id: number; body: string; author: string; role: string; at: string };
export type Section = 'timeline' | 'tugas' | 'tim' | 'dokumen' | 'feedback';
export type ProjectProps = {
    section: Section | null;
    project: Project & { description: string | null; managerId: number };
    tasks: Task[];
    documents: Document[];
    feedback: Feedback[];
    pending: Approval['type'][];
    candidates: Person[];
    kinds: string[];
    canManage: boolean;
};

export const phasesOf = (tasks: Task[]) => [...new Set(tasks.map((t) => t.phase))];

export const isLate = (t: Task, today: string) => t.status !== 'selesai' && t.due < today;

/** Tugas yang perlu dilihat sekarang: sudah dimulai, terhambat, atau lewat tenggat. */
export const isCurrent = (t: Task, today: string) => t.status !== 'selesai' && (t.status !== 'belum' || t.due < today);

export function SectionLink({ project, section, children }: { project: Project; section: Section; children: ReactNode }) {
    return (
        <Link href={`/proyek/${project.id}/${section}`} className="-my-2 rounded-md py-2 text-xs font-medium text-primary-text underline-offset-4 hover:underline">
            {children}
        </Link>
    );
}

export function NoTasks({ status }: { status: Project['status'] }) {
    return (
        <Empty icon={ListChecks} title="Belum ada tugas">
            {status === 'diajukan' ? 'Tugas bisa ditambahkan setelah Direksi menyetujui proyek ini.' : 'Tugas yang ditambahkan manajer proyek akan muncul di sini.'}
        </Empty>
    );
}

export function NoDocuments() {
    return (
        <Empty icon={FileText} title="Belum ada dokumen">
            Tautan kontrak, gambar, dan laporan proyek akan terkumpul di sini.
        </Empty>
    );
}

export function DocumentItem({ document: d, children }: { document: Document; children?: ReactNode }) {
    return (
        <li className="flex items-center gap-4 border-t border-border-faint px-5 py-3 sm:px-6">
            <FileText aria-hidden className="size-5 shrink-0 text-muted-foreground" />
            <div className="min-w-0 flex-1">
                <a href={d.url} target="_blank" rel="noopener noreferrer" className="inline-flex max-w-full items-center gap-1.5 font-medium underline-offset-4 hover:underline">
                    <span className="truncate">{d.name}</span>
                    <ExternalLink aria-label="buka di tab baru" className="size-3.5 shrink-0" />
                </a>
                <p className="text-xs text-caption-foreground">
                    {d.kind}, ditambahkan {d.adder}, {date(d.at)}
                </p>
            </div>
            {children}
        </li>
    );
}

export function FeedbackItem({ feedback: f }: { feedback: Feedback }) {
    return (
        <li className="flex gap-3 border-t border-border-faint px-5 py-4 sm:px-6">
            <Avatar name={f.author} />
            <div className="min-w-0">
                <p>
                    <span className="font-semibold">{f.author}</span>{' '}
                    <span className="text-xs text-caption-foreground">
                        {f.role}, {dateTime(f.at)}
                    </span>
                </p>
                <p className="mt-0.5 max-w-[70ch] break-words whitespace-pre-line">{f.body}</p>
            </div>
        </li>
    );
}
