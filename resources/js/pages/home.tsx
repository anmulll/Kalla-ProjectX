import { Head, Link, usePage, useRemember } from '@inertiajs/react';
import clsx from 'clsx';
import { Printer } from 'lucide-react';
import { useState } from 'react';
import { longDate } from '../format';
import { ActivityFeed, DueList, FeedbackList, OpenTasks, ProjectsOnTrack, TeamLoad, type Activity, type Feedback } from '../home-parts';
import { isLate } from '../project-parts';
import { Schedule } from '../schedule';
import type { Load, DatedTask, Project, SharedProps } from '../types';
import { Avatar, Button, buttonClass } from '../ui';
import { WeekCard } from '../workload';

type Props = { projects: Project[]; tasks: DatedTask[]; activity: Activity[]; days?: string[]; people?: Omit<Load, 'tasks'>[]; unchecked?: number; feedback?: Feedback[] };

const greeting = () => {
    const h = new Date().getHours();
    return h < 11 ? 'Selamat pagi' : h < 15 ? 'Selamat siang' : h < 18 ? 'Selamat sore' : 'Selamat malam';
};

/** Beranda semua peran: sapaan, tiga kartu ringkas, linimasa, lalu daftar di bawahnya. Isinya sudah disaring server menurut peran. */
export default function Home({ projects, tasks, activity, days = [], people, unchecked = 0, feedback }: Props) {
    const { user, today, weekStart, url } = { ...usePage<SharedProps>().props, url: usePage().url };
    const me = user!;
    const [weeks, setWeeks] = useRemember(6, 'linimasa-minggu');
    // ?orang= datang dari halaman Tim. Anggota mulanya melihat tugasnya sendiri.
    const [person, setPerson] = useState(() => Number(new URLSearchParams(url.split('?')[1]).get('orang')) || (me.role === 'anggota' ? me.id : 0));
    const mine = me.role === 'anggota' ? tasks.filter((t) => t.assigneeId === me.id) : tasks;
    const open = mine.filter((t) => t.status !== 'selesai');
    const late = open.filter((t) => isLate(t, today)).length;
    const colour = (id: number) => projects.find((p) => p.id === id)?.color ?? 1;
    const booked = people?.filter((p) => me.role !== 'anggota' || p.id === me.id);

    return (
        <>
            <Head title="Beranda" />
            <header className="mb-5 flex flex-wrap items-end justify-between gap-4">
                <div>
                    <h1 className="text-metric-sm font-bold tracking-tight">
                        {greeting()}, {me.name.split(' ')[0]}
                    </h1>
                    <p className="mt-1 text-sm text-caption-foreground">
                        {longDate(today)}, {open.length} tugas terbuka
                        {late > 0 && <strong className="font-semibold text-destructive-text">, {late} terlambat</strong>}
                        {unchecked > 0 && (
                            <Link href="/tugas" className="font-semibold text-accent-text underline-offset-4 hover:underline">
                                , {unchecked} perlu Anda periksa
                            </Link>
                        )}
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    {people && (
                        <Link href="/tim" className="flex items-center gap-2 rounded-full border bg-card py-1 pr-3 pl-1 text-xs font-semibold hover:bg-secondary">
                            <span aria-hidden className="flex -space-x-2">
                                {people.slice(0, 6).map((p) => (
                                    <span key={p.id} className="rounded-full bg-card ring-2 ring-card">
                                        <Avatar name={p.name} />
                                    </span>
                                ))}
                            </span>
                            {people.length} orang
                        </Link>
                    )}
                    <div role="group" aria-label="Rentang linimasa" className="flex gap-1 rounded-lg border bg-card p-1">
                        {[2, 6].map((w) => (
                            <Button key={w} variant={weeks === w ? 'outline' : 'ghost'} aria-pressed={weeks === w} onClick={() => setWeeks(w)}>
                                {w} minggu
                            </Button>
                        ))}
                    </div>
                    <a href="/laporan" className={buttonClass({})}>
                        <Printer /> Cetak rekap
                    </a>
                </div>
            </header>

            <div className="space-y-4">
                <div className="grid grid-cols-[minmax(0,1fr)] gap-4 *:min-w-0 md:grid-cols-2 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)_minmax(0,1fr)]">
                    <OpenTasks tasks={mine} today={today} colour={colour} className="md:col-span-2 xl:col-span-1" />
                    {booked ? <WeekCard people={booked} days={days} /> : <FeedbackList feedback={feedback ?? []} />}
                    <ProjectsOnTrack projects={projects} />
                </div>
                <Schedule projects={projects} tasks={tasks} today={today} weeks={weeks} weekStart={weekStart} people={people} person={person} onPerson={setPerson} />
                <div className={clsx('grid grid-cols-[minmax(0,1fr)] items-start gap-4 *:min-w-0 md:grid-cols-2', people && 'xl:grid-cols-3')}>
                    <DueList tasks={person ? tasks.filter((t) => t.assigneeId === person) : tasks} today={today} />
                    {people && <TeamLoad people={people} />}
                    <ActivityFeed activity={activity} className={clsx(people && 'md:col-span-2 xl:col-span-1')} />
                </div>
            </div>
        </>
    );
}
