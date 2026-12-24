import { Head, Link, usePage } from '@inertiajs/react';
import clsx from 'clsx';
import { ListChecks } from 'lucide-react';
import { daysBetween, shortDate } from '../format';
import { TaskLink } from '../project-parts';
import { TaskStatusControl } from '../task-status';
import type { Person, SharedProps, Task } from '../types';
import { Avatar, Badge, Card, Empty, PageHeader } from '../ui';
import { useUnitFilter } from '../unit-filter';

type Worker = Person & { unit: string | null; sector: string | null; active: number; hidden: number; tasks: Task[] };

export default function Tasks({ people: all, overload }: { people: Worker[]; overload: number }) {
    const { user, today } = usePage<SharedProps>().props;
    const filter = useUnitFilter(all);
    const people = all.filter(filter.matches);
    const busy = people.filter((p) => p.active >= overload).length;
    return (
        <>
            <Head title="Tugas" />
            <PageHeader title="Tugas per orang" actions={filter.control}>
                {people.length} orang memegang tugas yang belum selesai{busy > 0 && `, ${busy} kelebihan beban`}
            </PageHeader>

            {people.length === 0 && (
                <Card>
                    <Empty icon={ListChecks} title="Tidak ada tugas yang terbuka">
                        Tugas dari proyek yang sedang berjalan akan muncul di sini.
                    </Empty>
                </Card>
            )}
            <div className="space-y-4">
                {people.map((person) => (
                    <Card key={person.id} id={`orang-${person.id}`} className="scroll-mt-4" flush>
                        <div className="lg:grid lg:grid-cols-[17rem_minmax(0,1fr)]">
                            <div className="flex items-start gap-3 px-5 pt-5 pb-3 sm:px-6 lg:pb-5">
                                <Avatar name={person.name} />
                                <div className="min-w-0">
                                    <h2 className="text-base font-semibold">
                                        {person.name}
                                        {person.id === user!.id && ' (Anda)'}
                                    </h2>
                                    <p className="text-xs text-caption-foreground">{person.unit ? `${person.role}, ${person.unit}` : person.role}</p>
                                    <p className="mt-2">
                                        <strong className="font-semibold tabular-nums">{person.active}</strong> tugas aktif minggu ini
                                    </p>
                                    {person.active >= overload && (
                                        <Badge tone="danger" className="mt-1.5">
                                            Kelebihan beban
                                        </Badge>
                                    )}
                                    {person.hidden > 0 && <p className="mt-1.5 text-xs text-caption-foreground">+{person.hidden} tugas di proyek lain</p>}
                                </div>
                            </div>
                            <ul className="border-t border-border-faint lg:border-t-0 lg:border-l">
                                {person.tasks.map((task) => {
                                    const late = daysBetween(task.due, today);
                                    return (
                                        <li key={task.id} className="grid gap-x-5 gap-y-2 border-t border-border-faint px-5 py-3 first:border-t-0 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:px-6 xl:grid-cols-[minmax(0,1fr)_11rem_9.5rem]">
                                            <div className="min-w-0">
                                                <TaskLink task={task} />
                                                <Link href={`/proyek/${task.projectId}`} className="block w-fit text-xs text-primary-text underline-offset-4 hover:underline">
                                                    {task.project}
                                                </Link>
                                                {task.reason && <p className="mt-1 text-xs text-warning-soft-foreground">Terhambat: {task.reason}</p>}
                                            </div>
                                            <p className={clsx('text-xs tabular-nums sm:text-right xl:text-left', late > 0 ? 'font-semibold text-destructive-text' : 'text-caption-foreground')}>
                                                Tenggat {shortDate(task.due)}
                                                {late > 0 && `, lewat ${late} hari`}
                                            </p>
                                            <div className="sm:col-start-2 sm:justify-self-end xl:col-start-3">
                                                <TaskStatusControl task={task} />
                                            </div>
                                        </li>
                                    );
                                })}
                            </ul>
                        </div>
                    </Card>
                ))}
            </div>
        </>
    );
}
