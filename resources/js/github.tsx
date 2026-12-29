import { Deferred, useForm } from '@inertiajs/react';
import clsx from 'clsx';
import { ExternalLink, GitBranch } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { date, dateTime, dayNumber, fromDayNumber, shortDate, shortMonth } from './format';
import { FULL } from './project-parts';
import type { Project } from './types';
import { Badge, Button, Card, Empty, Field, FormActions, Modal } from './ui';

export type GithubActivity =
    | { error: string }
    | {
          error?: undefined;
          name: string;
          url: string;
          private: boolean;
          commits: number;
          truncated: boolean;
          since: string;
          days: Record<string, number>;
          recent: { sha: string; message: string; author: string; at: string; url: string }[];
          authors: { name: string; count: number }[];
          pullCount: number;
          pulls: { number: number; title: string; author: string; draft: boolean; at: string; url: string }[];
          release: { name: string; at: string; url: string } | null;
      };

type Props = { project: Project; repo: string | null; github?: GithubActivity | null; canLink: boolean; today: string };

/** Hanya dipasang untuk orang ICT; server tidak mengirim datanya ke Pengguna. */
export function GithubCard({ project, repo, github, canLink, today }: Props) {
    const [linking, setLinking] = useState(false);
    const link = canLink && (
        <Button variant="ghost" onClick={() => setLinking(true)}>
            {repo ? 'Ganti repo' : 'Connect repo'}
        </Button>
    );
    return (
        <Card title="Repository" note={repo ? 'GitHub, hanya terlihat oleh ICT' : undefined} className={FULL} action={link}>
            {!repo ? (
                <Empty icon={GitBranch} title="Belum ada repo">
                    Commit, kontribusi, dan pull request tampil di sini setelah repo GitHub project di-connect.
                </Empty>
            ) : (
                <Deferred data="github" fallback={<p className="py-6 text-center text-sm text-caption-foreground">Fetching data dari GitHub…</p>}>
                    {github?.error !== undefined ? (
                        <p role="alert" className="text-sm text-destructive-text">
                            {github.error}
                        </p>
                    ) : (
                        github && <Activity data={github} today={today} />
                    )}
                </Deferred>
            )}
            {linking && <LinkModal project={project} repo={repo} onClose={() => setLinking(false)} />}
        </Card>
    );
}

const External = ({ href, children, className }: { href: string; children: ReactNode; className?: string }) => (
    <a href={href} target="_blank" rel="noreferrer" className={clsx('hover:text-primary-text hover:underline', className)}>
        {children}
    </a>
);

function Activity({ data, today }: { data: Exclude<GithubActivity, { error: string }>; today: string }) {
    const top = data.authors[0]?.count ?? 0;
    const title = 'mb-1 text-sm font-semibold';
    const row = 'border-t border-border-faint py-2 first:border-t-0';
    return (
        <div className="space-y-5">
            <p className="flex flex-wrap items-center gap-2 text-sm">
                <External href={data.url} className="inline-flex items-center gap-1.5 font-medium">
                    {data.name} <ExternalLink aria-hidden className="size-3.5" />
                </External>
                <Badge>{data.private ? 'Private' : 'Public'}</Badge>
            </p>
            {/* Tanpa bingkai: DESIGN.md melarang kartu di dalam kartu. */}
            <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                {(
                    [
                        ['Commit', data.truncated ? `${data.commits}+` : data.commits, `sejak ${date(data.since)}`],
                        ['Open pull request', data.pullCount >= 30 ? '30+' : data.pullCount, 'menunggu di-merge'],
                        ['Contributor', data.authors.length, 'pada rentang yang sama'],
                        ['Release terakhir', data.release ? <External href={data.release.url}>{data.release.name}</External> : '–', data.release ? date(data.release.at) : 'belum ada release'],
                    ] as [string, ReactNode, string][]
                ).map(([label, value, note]) => (
                    <div key={label}>
                        <dt className="text-xs text-caption-foreground">{label}</dt>
                        <dd className="text-2xl font-bold tabular-nums">{value}</dd>
                        <dd className="text-xs text-caption-foreground">{note}</dd>
                    </div>
                ))}
            </dl>
            <Contributions data={data} today={today} />
            <div className="grid gap-x-6 gap-y-5 lg:grid-cols-3">
                <section>
                    <h3 className={title}>Commit terbaru</h3>
                    <ul>
                        {data.recent.map((c) => (
                            <li key={c.sha} className={row}>
                                <External href={c.url} className="line-clamp-2 text-sm">
                                    {c.message}
                                </External>
                                <p className="text-xs text-caption-foreground">
                                    {c.author}, {dateTime(c.at)}
                                </p>
                            </li>
                        ))}
                    </ul>
                    {!data.recent.length && <p className="text-sm text-caption-foreground">Belum ada commit pada rentang ini.</p>}
                </section>
                <section>
                    <h3 className={title}>Open pull request</h3>
                    <ul>
                        {data.pulls.map((p) => (
                            <li key={p.number} className={row}>
                                <External href={p.url} className="line-clamp-2 text-sm">
                                    #{p.number} {p.title}
                                </External>
                                <p className="text-xs text-caption-foreground">
                                    {p.author}, dibuka {shortDate(p.at)}
                                    {p.draft && ', masih draft'}
                                </p>
                            </li>
                        ))}
                    </ul>
                    {!data.pulls.length && <p className="text-sm text-caption-foreground">Tidak ada pull request yang open.</p>}
                </section>
                <section>
                    <h3 className={title}>Commit per orang</h3>
                    <ul>
                        {data.authors.slice(0, 5).map((a) => (
                            <li key={a.name} className={row}>
                                <p className="flex justify-between gap-3 text-sm">
                                    <span className="truncate">{a.name}</span>
                                    <span className="font-semibold tabular-nums">{a.count}</span>
                                </p>
                                <span aria-hidden className="mt-1 block h-1.5 rounded-full bg-muted">
                                    <span className="block h-full rounded-full glow-brand" style={{ width: `${(a.count / top) * 100}%` }} />
                                </span>
                            </li>
                        ))}
                    </ul>
                    {!data.authors.length && <p className="text-sm text-caption-foreground">Belum ada kontribusi.</p>}
                </section>
            </div>
        </div>
    );
}

const levels = ['bg-muted', 'bg-primary/30', 'bg-primary/50', 'bg-primary/75', 'bg-primary'];

/** Kisi kontribusi: satu kolom per minggu (Senin di atas), makin pekat makin banyak commit. */
function Contributions({ data, today }: { data: Exclude<GithubActivity, { error: string }>; today: string }) {
    const start = dayNumber(data.since);
    const days = Array.from({ length: Math.max(0, dayNumber(today) - start + 1) }, (_, i) => fromDayNumber(start + i));
    const most = Math.max(1, ...Object.values(data.days));
    const active = Object.keys(data.days).length;
    return (
        <section>
            <h3 className="mb-2 text-sm font-semibold">Kontribusi</h3>
            {/* Bila tidak muat, yang tampil lebih dulu minggu terbaru. */}
            <div ref={(el) => void el?.scrollTo(el.scrollWidth, 0)} className="overflow-x-auto pb-1">
                <div role="img" aria-label={`${data.commits} commit pada ${active} hari sejak ${date(data.since)}.`} className="grid w-max grid-flow-col grid-rows-[auto_repeat(7,0.875rem)] gap-1">
                    {days.map((day, i) => {
                        const count = data.days[day] ?? 0;
                        const month = i % 7 === 0 && (i === 0 || day.slice(5, 7) !== days[i - 7].slice(5, 7));
                        return [
                            i % 7 === 0 && (
                                <span key={`m${day}`} className="h-4 w-3.5 text-xs whitespace-nowrap text-caption-foreground">
                                    {month && shortMonth(day)}
                                </span>
                            ),
                            <span key={day} title={`${count} commit, ${date(day)}`} className={clsx('size-3.5 rounded-sm', levels[count && Math.ceil((count / most) * 4)])} />,
                        ];
                    })}
                </div>
            </div>
            <p className="mt-1.5 flex items-center gap-1 text-xs text-caption-foreground">
                Sedikit
                {levels.map((l) => (
                    <span key={l} aria-hidden className={clsx('size-3 rounded-sm', l)} />
                ))}
                Banyak, terbanyak {Object.keys(data.days).length ? most : 0} commit sehari
            </p>
        </section>
    );
}

function LinkModal({ project, repo, onClose }: { project: Project; repo: string | null; onClose: () => void }) {
    const form = useForm({ repo: repo ?? '' });
    return (
        <Modal title="Repo GitHub project" onClose={onClose}>
            <form
                className="space-y-4"
                onSubmit={(e) => {
                    e.preventDefault();
                    form.patch(`/proyek/${project.id}/repo`, { preserveScroll: true, onSuccess: onClose });
                }}
            >
                <Field label="URL repo (opsional)" error={form.errors.repo} hint="Kosongkan untuk disconnect repo.">
                    {(props) => <input {...props} inputMode="url" value={form.data.repo} onChange={(e) => form.setData('repo', e.target.value)} placeholder="https://github.com/pemilik/nama" />}
                </Field>
                <FormActions onCancel={onClose} busy={form.processing}>
                    Simpan repo
                </FormActions>
            </form>
        </Modal>
    );
}
