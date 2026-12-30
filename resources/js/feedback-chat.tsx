import { useForm, usePage } from '@inertiajs/react';
import clsx from 'clsx';
import { CornerUpLeft, MessageSquare, SendHorizontal, X } from 'lucide-react';
import { Fragment, useLayoutEffect, useRef, useState } from 'react';
import { date, daysBetween, time } from './format';
import type { Feedback } from './project-parts';
import type { SharedProps } from './types';
import { Avatar, Badge, Button, Empty } from './ui';

/** Satu feedback jadi satu gelembung, dan balasannya gelembung sendiri di urutan waktunya, dengan kutipan. */
function messagesOf(feedback: Feedback[]) {
    return feedback
        .flatMap((f) => [
            { key: `f${f.id}`, at: f.at, authorId: f.authorId, author: f.author, role: f.role, text: f.body, of: f, reply: false },
            ...(f.reply ? [{ key: `r${f.id}`, at: f.handledAt!, authorId: f.handlerId, author: f.handler!, role: 'Project Manager', text: f.reply, of: f, reply: true }] : []),
        ])
        .sort((a, b) => a.at.localeCompare(b.at) || a.of.id - b.of.id || Number(a.reply) - Number(b.reply));
}

/** Feedback satu project sebagai percakapan. Hanya manajernya yang bisa membalas, sekali per feedback. */
export function FeedbackChat({ projectId, feedback, canAnswer }: { projectId: number; feedback: Feedback[]; canAnswer: boolean }) {
    const { user, today } = usePage<SharedProps>().props;
    const messages = messagesOf(feedback);
    const waiting = feedback.filter((f) => f.open);
    const [replyId, setReplyId] = useState<number | null>(null);
    // Dicari di daftar terbaru, supaya feedback yang sudah dibalas tidak bisa dibalas lagi.
    const target = canAnswer ? waiting.find((f) => f.id === replyId) : undefined;
    const form = useForm({ body: '' });
    const list = useRef<HTMLDivElement>(null);
    const input = useRef<HTMLTextAreaElement>(null);
    const error = Object.values(form.errors)[0];

    // Seperti aplikasi chat: dibuka di pesan terbaru, dan turun lagi saat ada pesan baru.
    useLayoutEffect(() => {
        list.current!.scrollTop = list.current!.scrollHeight;
    }, [messages.length]);

    const day = (at: string) => {
        const ago = daysBetween(at.slice(0, 10), today);
        return ago === 0 ? 'Hari ini' : ago === 1 ? 'Kemarin' : date(at.slice(0, 10));
    };

    const send = () => {
        if (!form.data.body.trim() || form.processing) return;
        const options = {
            preserveScroll: true,
            onSuccess: () => {
                form.reset();
                setReplyId(null);
            },
        };
        form.transform(({ body }) => (target ? { reply: body } : { body }) as { body: string });
        if (target) form.patch(`/proyek/${projectId}/feedback/${target.id}`, options);
        else form.post(`/proyek/${projectId}/feedback`, options);
    };

    return (
        <section aria-label="Feedback" className="flex h-[calc(100dvh-21rem)] min-h-72 flex-col sm:h-[calc(100dvh-17rem)] sm:min-h-[28rem] overflow-hidden rounded-xl border bg-card">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3 sm:px-5">
                <h2 className="font-semibold">
                    Feedback <span className="text-sm font-normal text-caption-foreground">{feedback.length > 0 && `${feedback.length} pesan`}</span>
                </h2>
                {waiting.length > 0 && <Badge tone="warning">{waiting.length} belum dibalas</Badge>}
            </div>

            <div ref={list} role="log" aria-label="Percakapan feedback" tabIndex={0} className="flex min-h-0 flex-1 flex-col overflow-y-auto px-3 py-4 sm:px-5">
                {!messages.length && (
                    <div className="m-auto">
                        <Empty icon={MessageSquare} title="Belum ada feedback">
                            Tulis pesan pertama di bawah.
                        </Empty>
                    </div>
                )}
                {/* mt-auto: pesan yang sedikit tetap menempel di bawah, dekat kolom tulis. */}
                <ol className="mt-auto">
                    {messages.map((m, i) => {
                        const before = messages[i - 1];
                        const newDay = before?.at.slice(0, 10) !== m.at.slice(0, 10);
                        const first = newDay || before.authorId !== m.authorId;
                        const mine = m.authorId === user!.id;
                        return (
                            <Fragment key={m.key}>
                                {newDay && (
                                    <li className="my-3 flex justify-center first:mt-0">
                                        <span className="rounded-full bg-secondary px-3 py-1 text-xs font-medium text-caption-foreground">{day(m.at)}</span>
                                    </li>
                                )}
                                <li className={clsx('flex enter gap-2', first ? 'mt-3' : 'mt-1', mine && 'justify-end')}>
                                    {!mine && <span className="w-8 shrink-0">{first && <Avatar name={m.author} />}</span>}
                                    <div className={clsx('flex max-w-[85%] min-w-0 flex-col sm:max-w-[65%]', mine ? 'items-end' : 'items-start')}>
                                        <div className={clsx('max-w-full rounded-2xl border px-3.5 py-2', mine ? 'border-primary-soft-border bg-primary-soft' : 'bg-secondary', first && (mine ? 'rounded-tr-sm' : 'rounded-tl-sm'))}>
                                            {first && !mine && (
                                                <p className="text-xs">
                                                    <span className="font-semibold text-primary-text">{m.author}</span> <span className="text-caption-foreground">{m.role}</span>
                                                </p>
                                            )}
                                            {mine && <span className="sr-only">Anda: </span>}
                                            {m.reply && (
                                                <blockquote className="mt-1 mb-1.5 rounded-lg border bg-card px-2.5 py-1.5 text-xs">
                                                    <p className="font-semibold">{m.of.author}</p>
                                                    <p className="line-clamp-2 break-words text-caption-foreground">{m.of.body}</p>
                                                </blockquote>
                                            )}
                                            <p className="text-sm break-words whitespace-pre-line">{m.text}</p>
                                            <p className="text-right text-xs text-caption-foreground tabular-nums">{time(m.at)}</p>
                                        </div>
                                        {!m.reply && m.of.open && (
                                            <p className="mt-1 flex items-center gap-2 text-xs text-caption-foreground">
                                                Belum dibalas
                                                {canAnswer && (
                                                    <Button
                                                        variant="ghost"
                                                        aria-label={`Balas feedback ${m.author}`}
                                                        onClick={() => {
                                                            setReplyId(m.of.id);
                                                            input.current!.focus();
                                                        }}
                                                    >
                                                        <CornerUpLeft /> Balas
                                                    </Button>
                                                )}
                                            </p>
                                        )}
                                    </div>
                                </li>
                            </Fragment>
                        );
                    })}
                </ol>
            </div>

            <form
                className="border-t px-3 py-3 sm:px-5"
                onSubmit={(e) => {
                    e.preventDefault();
                    send();
                }}
            >
                {target && (
                    <div className="mb-2 flex items-start gap-2 rounded-lg bg-secondary py-2 pr-2 pl-3 text-xs">
                        <div className="min-w-0 flex-1">
                            <p className="font-semibold">Membalas {target.author}</p>
                            <p className="truncate text-caption-foreground">{target.body}</p>
                            <p className="mt-1 text-caption-foreground">Balasan menandai feedback sudah di-follow up dan tidak bisa di-edit.</p>
                        </div>
                        <Button icon variant="ghost" aria-label="Batal membalas" onClick={() => setReplyId(null)}>
                            <X />
                        </Button>
                    </div>
                )}
                <div className="flex items-end gap-2">
                    <textarea
                        ref={input}
                        aria-label={target ? 'Tulis balasan' : 'Tulis feedback'}
                        aria-invalid={!!error}
                        className="control max-h-32 field-sizing-content resize-none"
                        rows={1}
                        maxLength={target ? 500 : 2000}
                        placeholder={target ? 'Tulis balasan' : 'Tulis pesan'}
                        value={form.data.body}
                        onChange={(e) => form.setData('body', e.target.value)}
                        onKeyDown={(e) => {
                            // Di layar sentuh Enter tetap membuat baris baru, seperti aplikasi chat di ponsel.
                            if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing || matchMedia('(pointer: coarse)').matches) return;
                            e.preventDefault();
                            send();
                        }}
                    />
                    <Button type="submit" variant="primary" icon aria-label="Kirim" title="Kirim" disabled={form.processing || !form.data.body.trim()}>
                        <SendHorizontal />
                    </Button>
                </div>
                {error && (
                    <p role="alert" className="mt-1.5 text-xs text-destructive-text">
                        {error}
                    </p>
                )}
                <p className="mt-1.5 text-xs text-caption-foreground">Terbaca oleh semua yang bisa melihat project ini.</p>
            </form>
        </section>
    );
}
