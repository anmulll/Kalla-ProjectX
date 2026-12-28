import { Head, Link, useForm, usePage } from '@inertiajs/react';
import clsx from 'clsx';
import { ArrowRight, Check, CheckCircle2, ClipboardCheck, FileText, ListChecks, TriangleAlert, X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { date, dateTime, daysBetween, rupiah, rupiahShort, shortDate } from '../format';
import type { Approval, Project, SharedProps } from '../types';
import { Badge, Button, buttonClass, Card, ConfirmButton, Empty, Field, FormActions, LinkButton, Modal, PageHeader, Pill, projectStatuses, type Tone } from '../ui';
import { useUnitFilter } from '../unit-filter';

const TYPES = { proyek_baru: 'Proyek baru', jadwal: 'Perubahan jadwal', anggaran: 'Perubahan anggaran', status: 'Perubahan status' };
const isHandover = (a: Approval) => a.type === 'status' && a.new === 'selesai';
const isPlan = (a: Approval) => a.type === 'status' && a.old === 'persiapan' && a.new === 'berjalan';
const typeName = (a: Approval) => (isHandover(a) ? 'Serah terima' : isPlan(a) ? 'Rencana proyek' : TYPES[a.type]);
const STATES: Record<Approval['status'], [Tone, string]> = { menunggu: ['info', 'Menunggu'], disetujui: ['success', 'Disetujui'], ditolak: ['danger', 'Ditolak'], ditarik: ['neutral', 'Ditarik'] };

type Running = { id: number; name: string; start: string; end: string; budget: number };

export default function Approvals({ approvals: all, running }: { approvals: Approval[]; running: Running[] }) {
    const [state, setState] = useState<Approval['status'] | null>(null);
    const filter = useUnitFilter(all);
    const approvals = all.filter(filter.matches);
    const mine = approvals.filter((a) => a.canDecide);
    const others = approvals.filter((a) => a.status === 'menunggu' && !a.canDecide);
    const history = approvals.filter((a) => a.status !== 'menunggu');
    return (
        <>
            <Head title="Persetujuan" />
            <PageHeader title="Persetujuan" actions={filter.control}>
                {mine.length ? `${mine.length} pengajuan menunggu keputusan Anda` : 'Tidak ada yang menunggu keputusan Anda'}
            </PageHeader>

            {approvals.length === 0 && (
                <Card>
                    <Empty icon={ClipboardCheck} title="Belum ada pengajuan">
                        Proyek baru serta perubahan jadwal, anggaran, dan status akan muncul di sini.
                    </Empty>
                </Card>
            )}
            <div className="space-y-5">
                {mine.map((a) => (
                    <Decision key={a.id} approval={a} running={running} />
                ))}
                {others.length > 0 && (
                    <Card title="Menunggu Kepala ICT" flush>
                        <Rows items={others} />
                    </Card>
                )}
                {history.length > 0 && (
                    <Card
                        title="Riwayat"
                        flush
                        action={
                            <div role="group" aria-label="Saring menurut keputusan" className="flex flex-wrap gap-2">
                                {(['disetujui', 'ditolak', 'ditarik'] as const).map((id) => {
                                    const count = history.filter((a) => a.status === id).length;
                                    return (
                                        <Pill key={id} on={state === id} count={count} disabled={!count && state !== id} onClick={() => setState(state === id ? null : id)}>
                                            {STATES[id][1]}
                                        </Pill>
                                    );
                                })}
                            </div>
                        }
                    >
                        <Rows items={history.filter((a) => !state || a.status === state)} />
                    </Card>
                )}
            </div>
        </>
    );
}

const statusName = (v: string) => projectStatuses[v as Project['status']];

function Change({ a }: { a: Approval }) {
    if (a.type === 'proyek_baru')
        return (
            <>
                {rupiahShort(Number(a.new ?? a.budget))}
                {a.status === 'menunggu' && `, ${date(a.start)} – ${date(a.end)}`}
            </>
        );
    const show = (v: string) => (a.type === 'jadwal' ? date(v) : a.type === 'status' ? statusName(v) : rupiahShort(Number(v)));
    return (
        <span className="inline-flex flex-wrap items-center gap-1.5">
            {show(a.old!)} <ArrowRight aria-label="menjadi" className="size-3.5" /> <strong className="font-semibold text-foreground">{show(a.new!)}</strong>
            {a.newEnd && <span>, tenggat {date(a.newEnd)}</span>}
        </span>
    );
}

function Rows({ items }: { items: Approval[] }) {
    return (
        <ul>
            {items.map((a) => (
                <li key={a.id} className="grid gap-x-6 gap-y-1.5 border-t border-border-faint px-5 py-4 sm:px-6 md:grid-cols-[minmax(0,1.6fr)_minmax(0,1.2fr)_11rem] md:items-start">
                    <div className="min-w-0">
                        <Link href={`/proyek/${a.projectId}`} className="font-semibold underline-offset-4 hover:underline">
                            {a.project}
                        </Link>
                        <p className="text-xs text-caption-foreground">
                            {typeName(a)}, {a.unit}, dari {a.requester}, {dateTime(a.requestedAt)}
                        </p>
                        <p className="mt-1 max-w-[70ch]">{a.reason}</p>
                    </div>
                    <div className="text-caption-foreground tabular-nums">
                        <Change a={a} />
                        {a.decider && (
                            <p className="mt-1 text-xs">
                                Diputuskan {a.decider}, {dateTime(a.decidedAt!)}
                            </p>
                        )}
                        {a.note && <p className="mt-1 text-foreground">Catatan: {a.note}</p>}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 md:flex-col md:items-end">
                        <Badge tone={STATES[a.status][0]}>{STATES[a.status][1]}</Badge>
                        {a.canWithdraw && (
                            <ConfirmButton
                                variant="ghost"
                                url={`/persetujuan/${a.id}`}
                                errorKey="approval"
                                title="Tarik pengajuan?"
                                body={a.type === 'proyek_baru' ? `"${a.project}" tidak lagi menunggu keputusan. Anda bisa memperbaiki dan mengajukannya lagi dari halaman proyek.` : `Pengajuan untuk "${a.project}" tidak lagi menunggu keputusan. Anda bisa mengajukannya lagi.`}
                                confirm="Tarik pengajuan"
                            >
                                Tarik pengajuan
                            </ConfirmButton>
                        )}
                    </div>
                </li>
            ))}
        </ul>
    );
}

/** Batang waktu atau uang pada satu skala, supaya sebelum dan sesudahnya bisa dibandingkan. */
function Scale({ label, value, from = 0, to, extra, tone = 'info' }: { label: string; value: string; from?: number; to: number; extra?: number; tone?: 'info' | 'neutral' | 'danger' }) {
    const fill = { info: 'bg-chart-3', neutral: 'bg-muted-foreground', danger: 'bg-destructive-hover' }[tone];
    return (
        <li>
            <p className="flex justify-between gap-3 text-xs">
                <span className="min-w-0 truncate text-secondary-foreground">{label}</span>
                <span className="shrink-0 text-caption-foreground tabular-nums">{value}</span>
            </p>
            <span aria-hidden className="relative mt-1.5 block h-2 overflow-hidden rounded-full bg-track">
                <span className={clsx('absolute inset-y-0 grow-in rounded-full', fill)} style={{ left: `${from}%`, width: `${Math.max(1, to - from)}%` }} />
                {extra !== undefined && extra > to && <span className="absolute inset-y-0 grow-in rounded-r-full bg-accent" style={{ left: `${to}%`, width: `${extra - to}%` }} />}
            </span>
        </li>
    );
}

const OVERLAPS = 2;

/** Akibat keputusannya, digambar. Setiap jenis pengajuan punya pertanyaannya sendiri. */
function Impact({ a, running, today }: { a: Approval; running: Running[]; today: string }) {
    if (a.type === 'jadwal') {
        const from = a.initialEnd < a.old! ? a.initialEnd : a.old!;
        const last = [a.old!, a.new!, today].sort().at(-1)!;
        const at = (d: string) => (daysBetween(a.start, d) / Math.max(1, daysBetween(a.start, last))) * 100;
        return (
            <Panel title="Lama proyek" note={`Terpakai ${Math.max(0, daysBetween(a.start, today))} hari sejak ${date(a.start)}`}>
                {from !== a.old && <Scale label="Rencana awal" value={`${daysBetween(a.start, from)} hari`} to={at(from)} tone="neutral" />}
                <Scale label="Sekarang" value={`${daysBetween(a.start, a.old!)} hari`} to={at(a.old!)} />
                <Scale label="Bila disetujui" value={`${daysBetween(a.start, a.new!)} hari`} to={at(a.new! < a.old! ? a.new! : a.old!)} extra={at(a.new!)} />
            </Panel>
        );
    }
    if (a.type === 'anggaran') {
        const [now, next] = [Number(a.old), Number(a.new)];
        const at = (n: number) => (n / Math.max(now, next, a.spent)) * 100;
        const left = next - a.spent;
        return (
            <Panel title="Anggaran" note={left < 0 ? `Realisasinya tetap lebih ${rupiahShort(-left)} dari anggaran baru` : `Bila disetujui, sisa ${rupiahShort(left)}`}>
                <Scale label="Realisasi" value={rupiahShort(a.spent)} to={at(a.spent)} tone={a.spent > now ? 'danger' : 'neutral'} />
                <Scale label="Sekarang" value={rupiahShort(now)} to={at(now)} />
                <Scale label="Bila disetujui" value={rupiahShort(next)} to={at(Math.min(now, next))} extra={at(next)} />
            </Panel>
        );
    }
    if (a.type === 'proyek_baru') {
        const same = running.filter((p) => p.start <= a.end && p.end >= a.start);
        const shown = same.slice(-OVERLAPS);
        const first = [a.start, ...shown.map((p) => (p.start > today ? p.start : today))].sort()[0];
        const last = [a.end, ...shown.map((p) => p.end)].sort().at(-1)!;
        const at = (d: string) => Math.max(0, (daysBetween(first, d) / Math.max(1, daysBetween(first, last))) * 100);
        const total = running.reduce((sum, p) => sum + p.budget, 0);
        return (
            <Panel title={same.length ? `Bersamaan dengan ${same.length} proyek lain` : 'Tidak bersamaan dengan proyek lain'} note={`Anggaran proyek berjalan menjadi ${rupiahShort(total + a.budget)}, dari ${rupiahShort(total)}`}>
                <Scale label={a.project} value={`${shortDate(a.start)} – ${date(a.end)}`} from={at(a.start)} to={at(a.end)} />
                {shown.map((p) => (
                    <Scale key={p.id} label={p.name} value={`sampai ${date(p.end)}`} from={at(p.start)} to={at(p.end)} tone="neutral" />
                ))}
                {same.length > shown.length && <li className="text-xs text-caption-foreground">{same.length - shown.length} proyek lain selesai lebih dulu.</li>}
            </Panel>
        );
    }
    const checks: [boolean, string][] = a.closing
        ? [
              [!a.closing.tasks, a.closing.tasks ? `${a.closing.tasks} tugas belum selesai` : 'Semua tugas selesai'],
              [!a.closing.unchecked, a.closing.unchecked ? `${a.closing.unchecked} tugas belum diperiksa` : 'Semua tugas sudah diperiksa'],
              [!a.closing.unproven, a.closing.unproven ? `${a.closing.unproven} tugas tanpa bukti` : 'Semua tugas punya bukti'],
              [!a.closing.risks, a.closing.risks ? `${a.closing.risks} risiko masih terbuka` : 'Semua risiko ditutup'],
              [!a.closing.feedback, a.closing.feedback ? `${a.closing.feedback} feedback belum dijawab` : 'Semua feedback dijawab'],
          ]
        : a.plan
          ? [
                [a.tasks > 0, a.tasks ? `${a.tasks} tugas disusun` : 'Belum ada tugas'],
                [a.plan.people > 1, a.plan.people > 1 ? `${a.plan.people} orang di tim` : 'Belum ada anggota tim'],
                [a.plan.budget === a.budget, a.plan.budget === a.budget ? 'Anggaran sudah dirinci' : a.plan.budget < a.budget ? `${rupiahShort(a.budget - a.plan.budget)} belum dirinci` : `Rincian lebih ${rupiahShort(a.plan.budget - a.budget)}`],
                [a.plan.risks > 0, a.plan.risks ? `${a.plan.risks} risiko dicatat` : 'Belum ada risiko dicatat'],
            ]
          : [];
    if (checks.length)
        return (
            <Panel title="Kelengkapan" note={`${checks.filter(([ok]) => ok).length} dari ${checks.length} sudah lengkap`}>
                {checks.map(([ok, text]) => (
                    <li key={text} className="flex items-center gap-2.5 text-xs">
                        {ok ? <CheckCircle2 aria-label="Lengkap" role="img" className="size-4 shrink-0 text-primary-icon" /> : <TriangleAlert aria-label="Belum lengkap" role="img" className="size-4 shrink-0 text-accent-text" />}
                        <span className={clsx(!ok && 'font-semibold')}>{text}</span>
                    </li>
                ))}
            </Panel>
        );
    const share = (n: number) => Math.min(100, Math.max(0, Math.round(n * 100)));
    const passed = share(daysBetween(a.start, today) / Math.max(1, daysBetween(a.start, a.end)));
    return (
        <Panel title="Keadaan proyek" note={`${date(a.start)} – ${date(a.end)}`}>
            <Scale label="Waktu berjalan" value={`${passed}%`} to={passed} />
            <Scale label="Anggaran terpakai" value={`${Math.round((a.spent / a.budget) * 100)}%`} to={share(a.spent / a.budget)} tone={a.spent > a.budget ? 'danger' : 'info'} />
        </Panel>
    );
}

function Panel({ title, note, children }: { title: string; note: string; children: ReactNode }) {
    return (
        <section aria-label={title} className="border-t border-border-faint pt-4 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6">
            <h3 className="text-xs font-semibold">{title}</h3>
            <ul className="mt-3 space-y-3">{children}</ul>
            <p className="mt-3 text-xs text-caption-foreground tabular-nums">{note}</p>
        </section>
    );
}

function Decision({ approval: a, running }: { approval: Approval; running: Running[] }) {
    const [rejecting, setRejecting] = useState(false);
    const form = useForm({ approve: true, note: '' });
    const { today } = usePage<SharedProps>().props;
    const waited = daysBetween(a.requestedAt, today);
    const facts: [string, string][] =
        a.type === 'jadwal'
            ? [
                  ['Tenggat sekarang', date(a.old!)],
                  ['Tenggat baru', date(a.new!)],
                  ['Perubahan', `mundur ${daysBetween(a.old!, a.new!)} hari`],
                  // Tenggat yang sudah pernah mundur dibandingkan juga dengan rencana awalnya.
                  ...(a.initialEnd < a.old! ? [['Rencana awal', `${date(a.initialEnd)}, total mundur ${daysBetween(a.initialEnd, a.new!)} hari`] as [string, string]] : []),
              ]
            : a.type === 'anggaran'
              ? [
                    ['Anggaran sekarang', rupiah(Number(a.old))],
                    ['Anggaran baru', rupiah(Number(a.new))],
                    ['Perubahan', `${Number(a.new) > Number(a.old) ? 'naik' : 'turun'} ${Math.abs(Math.round((Number(a.new) / Number(a.old) - 1) * 100))}%`],
                ]
              : a.closing
                ? [
                      ['Tenggat', a.end < today ? `${date(a.end)}, lewat ${daysBetween(a.end, today)} hari` : date(a.end)],
                      ['Tenggat awal', date(a.initialEnd)],
                      ['Bukti', a.closing.unproven ? `${a.closing.unproven} tugas tanpa bukti` : 'Semua tugas punya bukti'],
                  ]
                : a.plan
                  ? [
                        ['Jadwal', `${date(a.start)} – ${date(a.end)}`],
                        ['Tugas', `${a.tasks} tugas, ${a.plan.people} orang di tim`],
                        ['Anggaran dirinci', `${Math.round((a.plan.budget / a.budget) * 100)}% dari ${rupiahShort(a.budget)}`],
                        ['Risiko dicatat', a.plan.risks ? `${a.plan.risks} risiko` : 'Belum ada'],
                    ]
                  : a.type === 'status'
                    ? [['Status sekarang', statusName(a.old!)], ['Status baru', statusName(a.new!)], ...(a.newEnd ? [['Tenggat baru', `${date(a.newEnd)}, mundur ${daysBetween(a.end, a.newEnd)} hari`] as [string, string]] : [])]
                    : [
                          ['Anggaran', rupiah(a.budget)],
                          ['Jadwal', `${date(a.start)} – ${date(a.end)}`],
                          ['Lama', `${daysBetween(a.start, a.end)} hari`],
                          ...(a.proposal ? [['Tugas', `${a.tasks} tugas, ${a.proposal.people} orang di tim`] as [string, string]] : []),
                      ];
    // Keadaan proyek sekarang, supaya bisa memutuskan tanpa membuka halamannya. Proyek baru belum punya.
    const state: [string, string][] =
        a.type === 'proyek_baru' || a.plan
            ? []
            : [
                  ['Realisasi', `${rupiahShort(a.spent)}, ${Math.round((a.spent / a.budget) * 100)}% anggaran`],
                  ['Progres', a.tasks ? `${a.progress}%, ${a.done} dari ${a.tasks} tugas` : 'Belum ada tugas'],
              ];
    const error = Object.values(form.errors)[0];
    return (
        <Card>
            <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                    <p className="text-xs text-caption-foreground">
                        {typeName(a)}, {a.unit}
                    </p>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <h2 className="text-base font-semibold">
                            <Link href={`/proyek/${a.projectId}`} className="underline-offset-4 hover:underline">
                                {a.project}
                            </Link>
                        </h2>
                        <Badge tone="info">{waited > 0 ? `Menunggu ${waited} hari` : 'Masuk hari ini'}</Badge>
                    </div>
                </div>
                <div className="flex gap-2">
                    <Button onClick={() => setRejecting(true)} disabled={form.processing}>
                        <X /> Tolak
                    </Button>
                    <Button variant="primary" disabled={form.processing} onClick={() => form.post(`/persetujuan/${a.id}`, { preserveScroll: true })}>
                        <Check /> Setujui
                    </Button>
                </div>
            </div>
            <div className="mt-4 grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
                <div>
                    <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-3">
                        {[...facts, ...state].map(([label, value], i) => (
                            <div key={label} className={clsx(i === facts.length && 'sm:col-start-1')}>
                                <dt className="text-xs text-caption-foreground">{label}</dt>
                                <dd className="font-semibold tabular-nums">{value}</dd>
                            </div>
                        ))}
                    </dl>
                    {a.proposal && (
                        <p className="mt-3 flex flex-wrap gap-2">
                            {a.proposal.documents.map((d) => (
                                <a key={d.id} href={d.url} target="_blank" rel="noopener noreferrer" className={buttonClass({})}>
                                    <FileText /> {d.name}
                                </a>
                            ))}
                            <LinkButton href={`/tugas/proyek/${a.projectId}`}>
                                <ListChecks /> Lihat tugas
                            </LinkButton>
                        </p>
                    )}
                    <p className="mt-4 max-w-[70ch]">{a.reason}</p>
                    <p className="mt-1 text-xs text-caption-foreground">
                        Diajukan {a.requester}, {dateTime(a.requestedAt)}
                    </p>
                    {a.type === 'jadwal' && <p className="mt-3 text-xs text-caption-foreground">Bila disetujui, tenggat semua tugas yang belum selesai ikut mundur.</p>}
                    {a.plan && <p className="mt-3 text-xs text-caption-foreground">Bila disetujui, proyek mulai berjalan dan setiap penanggung jawab dikabari. Keterlambatan diukur dari rencana ini.</p>}
                    {a.closing && <p className="mt-3 text-xs text-caption-foreground">Bila disetujui, proyek selesai dan tidak bisa diubah lagi.</p>}
                    {a.type === 'status' && a.new === 'dibatalkan' && <p className="mt-3 text-xs text-caption-foreground">Bila disetujui, pengajuan lain untuk proyek ini ikut ditarik.</p>}
                </div>
                <Impact a={a} running={running} today={today} />
            </div>
            {error && !rejecting && (
                <p role="alert" className="mt-3 text-destructive-text">
                    {error}
                </p>
            )}
            {rejecting && <RejectModal id={a.id} project={a.project} onClose={() => setRejecting(false)} />}
        </Card>
    );
}

function RejectModal({ id, project, onClose }: { id: number; project: string; onClose: () => void }) {
    const form = useForm({ approve: false, note: '' });
    const errors: Record<string, string | undefined> = form.errors;
    return (
        <Modal title="Tolak pengajuan" onClose={onClose}>
            <form
                className="space-y-4"
                onSubmit={(e) => {
                    e.preventDefault();
                    form.post(`/persetujuan/${id}`, { preserveScroll: true, onSuccess: onClose });
                }}
            >
                <Field label={`Catatan untuk ${project}`} error={errors.note ?? errors.approval} hint="Jelaskan apa yang perlu diperbaiki.">
                    {(p) => <textarea {...p} rows={3} required maxLength={1000} value={form.data.note} onChange={(e) => form.setData('note', e.target.value)} />}
                </Field>
                <FormActions onCancel={onClose} busy={form.processing} danger>
                    Tolak pengajuan
                </FormActions>
            </form>
        </Modal>
    );
}
