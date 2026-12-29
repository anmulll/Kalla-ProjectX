import { useForm } from '@inertiajs/react';
import clsx from 'clsx';
import { Wallet } from 'lucide-react';
import { longDate, rupiah, rupiahShort } from './format';
import type { Expense, Project, ProjectBudget } from './types';
import { Empty, Field, FormActions, Modal, MoneyInput, Progress } from './ui';

const sum = (amounts: Record<string, number>) => Object.values(amounts).reduce((a, b) => a + b, 0);

/** Rencana dan realisasi per kategori. Hanya kategori yang sudah punya salah satunya. */
export function CostList({ project, budget }: { project: Project; budget: ProjectBudget }) {
    const shown = budget.categories.filter((c) => budget.plan[c] || budget.used[c]);
    const planned = sum(budget.plan);
    const left = project.budget - planned;
    if (!shown.length)
        return (
            <Empty icon={Wallet} title="Belum ada breakdown budget">
                Plan dan expense per kategori biaya akan muncul di sini.
            </Empty>
        );
    return (
        <>
            <ul className="pb-2.5">
                {shown.map((c) => {
                    const plan = budget.plan[c] ?? 0;
                    const used = budget.used[c] ?? 0;
                    const over = plan > 0 && used > plan;
                    return (
                        <li key={c} className="border-t border-border-faint px-5 py-2.5 sm:px-6">
                            <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                                <p className="font-medium">{c}</p>
                                <p className={clsx('text-xs tabular-nums', over ? 'font-semibold text-destructive-text' : 'text-caption-foreground')}>
                                    {plan ? `${rupiahShort(used)} dari ${rupiahShort(plan)}${over ? `, over ${rupiahShort(used - plan)}` : ''}` : `${rupiahShort(used)}, belum ada plan`}
                                </p>
                            </div>
                            {plan > 0 && <Progress value={Math.round((used / plan) * 100)} tone={over ? 'danger' : 'success'} label={`${c} terpakai`} className="mt-1.5" />}
                        </li>
                    );
                })}
            </ul>
            {left !== 0 && (
                <p className={clsx('border-t border-border-faint px-5 py-3 text-xs tabular-nums sm:px-6', left < 0 ? 'text-destructive-text' : 'text-caption-foreground')}>
                    {left > 0 ? `${rupiahShort(left)} dari budget belum di-breakdown.` : `Breakdown melebihi budget ${rupiahShort(-left)}.`}
                </p>
            )}
        </>
    );
}

export function PlanModal({ project, budget, onClose }: { project: Project; budget: ProjectBudget; onClose: () => void }) {
    const form = useForm<{ amounts: Record<string, string> }>({ amounts: Object.fromEntries(budget.categories.map((c) => [c, String(budget.plan[c] ?? '')])) });
    const { amounts } = form.data;
    const left = project.budget - budget.categories.reduce((total, c) => total + Number(amounts[c]), 0);
    return (
        <Modal title="Atur breakdown budget" onClose={onClose}>
            <form
                className="space-y-4"
                onSubmit={(e) => {
                    e.preventDefault();
                    form.put(`/proyek/${project.id}/anggaran`, { preserveScroll: true, onSuccess: onClose });
                }}
            >
                <p className="text-secondary-foreground">Kosongkan kategori yang tidak dipakai.</p>
                <div className="grid gap-4 sm:grid-cols-2">
                    {budget.categories.map((c) => (
                        <Field key={c} label={c}>
                            {(p) => <MoneyInput {...p} placeholder="0" value={amounts[c]} onValue={(v) => form.setData('amounts', { ...amounts, [c]: v })} />}
                        </Field>
                    ))}
                </div>
                <p role="status" className={clsx('text-xs tabular-nums', left < 0 ? 'font-semibold text-destructive-text' : 'text-caption-foreground')}>
                    {left < 0 ? `Over ${rupiah(-left)} dari budget ${rupiah(project.budget)}. Kurangi breakdown-nya, atau request perubahan budget.` : `Belum di-breakdown ${rupiah(left)} dari budget ${rupiah(project.budget)}.`}
                </p>
                {form.errors.amounts && left >= 0 && (
                    <p role="alert" className="text-xs text-destructive-text">
                        {form.errors.amounts}
                    </p>
                )}
                <FormActions onCancel={onClose} busy={form.processing}>
                    Simpan breakdown
                </FormActions>
            </form>
        </Modal>
    );
}

/** expense: pengeluaran yang diubah, kosong untuk pengeluaran baru. */
export function ExpenseModal({ project, categories, today, expense, onClose }: { project: Project; categories: string[]; today: string; expense?: Expense; onClose: () => void }) {
    const form = useForm({ category: expense?.category ?? '', amount: String(expense?.amount ?? ''), spent_on: expense?.date ?? today, note: expense?.note ?? '' });
    const { data, setData, errors } = form;
    const total = project.spent - (expense?.amount ?? 0) + Number(data.amount);
    return (
        <Modal title={expense ? 'Edit expense' : 'Catat expense'} onClose={onClose}>
            <form
                className="space-y-4"
                onSubmit={(e) => {
                    e.preventDefault();
                    const options = { preserveScroll: true, onSuccess: onClose };
                    if (expense) form.patch(`/proyek/${project.id}/pengeluaran/${expense.id}`, options);
                    else form.post(`/proyek/${project.id}/pengeluaran`, options);
                }}
            >
                <Field label="Untuk apa" error={errors.note}>
                    {(p) => <input {...p} required maxLength={255} placeholder="Misalnya sewa alat angkat dua minggu" value={data.note} onChange={(e) => setData('note', e.target.value)} />}
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Kategori" error={errors.category}>
                        {(p) => (
                            <select {...p} required value={data.category} onChange={(e) => setData('category', e.target.value)}>
                                <option value="">Pilih kategori</option>
                                {categories.map((c) => (
                                    <option key={c}>{c}</option>
                                ))}
                            </select>
                        )}
                    </Field>
                    <Field label="Tanggal" error={errors.spent_on} hint={data.spent_on ? longDate(data.spent_on) : undefined}>
                        {(p) => <input {...p} type="date" required max={today} value={data.spent_on} onChange={(e) => setData('spent_on', e.target.value)} />}
                    </Field>
                </div>
                <Field label="Jumlah" error={errors.amount} hint={`Total actual menjadi ${rupiah(total)} dari budget ${rupiah(project.budget)}${total > project.budget ? ', over budget' : ''}.`}>
                    {(p) => <MoneyInput {...p} required value={data.amount} onValue={(v) => setData('amount', v)} />}
                </Field>
                <FormActions onCancel={onClose} busy={form.processing}>
                    {expense ? 'Simpan perubahan' : 'Catat expense'}
                </FormActions>
            </form>
        </Modal>
    );
}
