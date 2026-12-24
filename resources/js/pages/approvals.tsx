import { Head, Link, useForm } from '@inertiajs/react';
import { ArrowRight, Check, ClipboardCheck, X } from 'lucide-react';
import { useState } from 'react';
import { date, dateTime, daysBetween, rupiah, rupiahShort } from '../format';
import type { Approval } from '../types';
import { Badge, Button, Card, Empty, Field, FormActions, Modal, PageHeader, type Tone } from '../ui';
import { useUnitFilter } from '../unit-filter';

const TYPES = { proyek_baru: 'Proyek baru', jadwal: 'Perubahan jadwal', anggaran: 'Perubahan anggaran' };
const STATES: Record<Approval['status'], [Tone, string]> = { menunggu: ['info', 'Menunggu'], disetujui: ['success', 'Disetujui'], ditolak: ['danger', 'Ditolak'] };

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
                        Proyek baru serta perubahan jadwal dan anggaran akan muncul di sini.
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

function Change({ a }: { a: Approval }) {
    if (a.type === 'proyek_baru')
        return (
            <>
                {rupiahShort(a.budget)}, {date(a.start)} – {date(a.end)}
            </>
        );
    const show = (v: string) => (a.type === 'jadwal' ? date(v) : rupiahShort(Number(v)));
    return (
        <span className="inline-flex flex-wrap items-center gap-1.5">
            {show(a.old!)} <ArrowRight aria-label="menjadi" className="size-3.5" /> <strong className="font-semibold text-foreground">{show(a.new!)}</strong>
        </span>
    );
}

/** Persetujuan Kepala Unit pada perubahan anggaran. */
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
                            {TYPES[a.type]}, {a.unit}, dari {a.requester}, {dateTime(a.requestedAt)}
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
                    <div className="md:justify-self-end">
                        <Badge tone={STATES[a.status][0]}>{a.waitingFor ? `Menunggu ${a.waitingFor}` : STATES[a.status][1]}</Badge>
                    </div>
                </li>
            ))}
        </ul>
    );
}

function Decision({ approval: a }: { approval: Approval }) {
    const [rejecting, setRejecting] = useState(false);
    const form = useForm({ approve: true, note: '' });
    const facts: [string, string][] =
        a.type === 'jadwal'
            ? [
                  ['Tenggat sekarang', date(a.old!)],
                  ['Tenggat baru', date(a.new!)],
                  ['Perubahan', `mundur ${daysBetween(a.old!, a.new!)} hari`],
              ]
            : a.type === 'anggaran'
              ? [
                    ['Anggaran sekarang', rupiah(Number(a.old))],
                    ['Anggaran baru', rupiah(Number(a.new))],
                    ['Perubahan', `${Number(a.new) > Number(a.old) ? 'naik' : 'turun'} ${Math.abs(Math.round((Number(a.new) / Number(a.old) - 1) * 100))}%`],
                ]
              : [
                    ['Anggaran', rupiah(a.budget)],
                    ['Jadwal', `${date(a.start)} – ${date(a.end)}`],
                    ['Lama', `${daysBetween(a.start, a.end)} hari`],
                ];
    const error = Object.values(form.errors)[0];
    return (
        <Card>
            <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                    <p className="text-xs text-caption-foreground">
                        {TYPES[a.type]}, {a.unit}
                    </p>
                    <h2 className="text-base font-semibold">
                        <Link href={`/proyek/${a.projectId}`} className="underline-offset-4 hover:underline">
                            {a.project}
                        </Link>
                    </h2>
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
            <dl className="mt-4 flex flex-wrap gap-x-10 gap-y-3">
                {facts.map(([label, value]) => (
                    <div key={label}>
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
            {a.type === 'anggaran' && !a.endorser && <p className="mt-3 text-xs text-caption-foreground">Bila disetujui, pengajuan diteruskan ke Direksi untuk keputusan akhir.</p>}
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
