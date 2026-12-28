import { Head, Link, useForm, usePage } from '@inertiajs/react';
import clsx from 'clsx';
import { ArrowRight, Check, ClipboardCheck, X } from 'lucide-react';
import { useState } from 'react';
import { date, dateTime, daysBetween, rupiah, rupiahShort } from '../format';
import type { Approval, Project, SharedProps } from '../types';
import { Badge, Button, Card, ConfirmButton, Empty, Field, FormActions, Modal, PageHeader, projectStatuses, type Tone } from '../ui';
import { useUnitFilter } from '../unit-filter';

const TYPES = { proyek_baru: 'Proyek baru', jadwal: 'Perubahan jadwal', anggaran: 'Perubahan anggaran', status: 'Perubahan status' };
const isHandover = (a: Approval) => a.type === 'status' && a.new === 'selesai';
const isPlan = (a: Approval) => a.type === 'status' && a.old === 'persiapan' && a.new === 'berjalan';
const typeName = (a: Approval) => (isHandover(a) ? 'Serah terima' : isPlan(a) ? 'Rencana proyek' : TYPES[a.type]);
const STATES: Record<Approval['status'], [Tone, string]> = { menunggu: ['info', 'Menunggu'], disetujui: ['success', 'Disetujui'], ditolak: ['danger', 'Ditolak'], ditarik: ['neutral', 'Ditarik'] };

export default function Approvals({ approvals: all }: { approvals: Approval[] }) {
    const filter = useUnitFilter(all);
    const approvals = all.filter(filter.matches);
    const mine = approvals.filter((a) => a.canDecide);
    const others = approvals.filter((a) => a.status === 'menunggu' && !a.canDecide);
    const history = approvals.filter((a) => a.status !== 'menunggu');
    return (
        <>
            <Head title="Persetujuan" />
            <PageHeader title="Persetujuan" actions={filter.control}>{mine.length ? `${mine.length} pengajuan menunggu keputusan Anda` : 'Tidak ada yang menunggu keputusan Anda'}</PageHeader>

            {approvals.length === 0 && (
                <Card>
                    <Empty icon={ClipboardCheck} title="Belum ada pengajuan">
                        Proyek baru serta perubahan jadwal, anggaran, dan status akan muncul di sini.
                    </Empty>
                </Card>
            )}
            <div className="space-y-5">
                {mine.map((a) => (
                    <Decision key={a.id} approval={a} />
                ))}
                {others.length > 0 && (
                    <Card title="Menunggu pihak lain" flush>
                        <Rows items={others} />
                    </Card>
                )}
                {history.length > 0 && (
                    <Card title="Riwayat" flush>
                        <Rows items={history} />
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

/** Persetujuan Kepala Unit pada pengajuan yang diteruskan ke Direksi. */
function Endorsed({ a }: { a: Approval }) {
    return (
        a.endorser && (
            <p className="mt-1 text-xs text-caption-foreground">
                Disetujui Kepala Unit {a.endorser}, {dateTime(a.endorsedAt!)}
            </p>
        )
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
                        <Endorsed a={a} />
                        {a.decider && (
                            <p className="mt-1 text-xs">
                                Diputuskan {a.decider}, {dateTime(a.decidedAt!)}
                            </p>
                        )}
                        {a.note && <p className="mt-1 text-foreground">Catatan: {a.note}</p>}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 md:flex-col md:items-end">
                        <Badge tone={STATES[a.status][0]}>{a.waitingFor ? `Menunggu ${a.waitingFor}` : STATES[a.status][1]}</Badge>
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

function Decision({ approval: a }: { approval: Approval }) {
    const [rejecting, setRejecting] = useState(false);
    const form = useForm({ approve: true, note: '' });
    const { today } = usePage<SharedProps>().props;
    const waited = daysBetween(a.endorsedAt ?? a.requestedAt, today);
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
                ? [
                      ['Status sekarang', statusName(a.old!)],
                      ['Status baru', statusName(a.new!)],
                      ...(a.newEnd ? [['Tenggat baru', `${date(a.newEnd)}, mundur ${daysBetween(a.end, a.newEnd)} hari`] as [string, string]] : []),
                  ]
                : [
                    ['Anggaran', rupiah(a.budget)],
                    ['Jadwal', `${date(a.start)} – ${date(a.end)}`],
                    ['Lama', `${daysBetween(a.start, a.end)} hari`],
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
            <dl className="mt-4 grid max-w-3xl gap-x-6 gap-y-3 sm:grid-cols-3">
                {[...facts, ...state].map(([label, value], i) => (
                    <div key={label} className={clsx(i === facts.length && 'sm:col-start-1')}>
                        <dt className="text-xs text-caption-foreground">{label}</dt>
                        <dd className="font-semibold tabular-nums">{value}</dd>
                    </div>
                ))}
            </dl>
            <p className="mt-4 max-w-[70ch]">{a.reason}</p>
            <p className="mt-1 text-xs text-caption-foreground">
                Diajukan {a.requester}, {dateTime(a.requestedAt)}
            </p>
            <Endorsed a={a} />
            {a.type === 'jadwal' && <p className="mt-3 text-xs text-caption-foreground">Bila disetujui, tenggat semua tugas yang belum selesai ikut mundur.</p>}
            {a.forwards && <p className="mt-3 text-xs text-caption-foreground">Bila disetujui, pengajuan diteruskan ke Direksi untuk keputusan akhir.</p>}
            {a.plan && <p className="mt-3 text-xs text-caption-foreground">Bila disetujui, proyek mulai berjalan dan setiap penanggung jawab dikabari. Keterlambatan diukur dari rencana ini.</p>}
            {a.closing && <p className="mt-3 text-xs text-caption-foreground">Bila disetujui, proyek selesai dan tidak bisa diubah lagi. Direksi ikut diberi tahu.</p>}
            {a.type === 'status' && a.new === 'dibatalkan' && <p className="mt-3 text-xs text-caption-foreground">Bila disetujui, pengajuan lain untuk proyek ini ikut ditarik.</p>}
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
