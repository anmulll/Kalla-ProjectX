import { Head } from '@inertiajs/react';
import { ArrowLeft, History } from 'lucide-react';
import { LogItem } from '../project-parts';
import type { Log } from '../types';
import { Card, Empty, LinkButton, PageHeader } from '../ui';

export default function AccountHistory({ logs, limit }: { logs: Log[]; limit: number }) {
    return (
        <>
            <Head title="History akun" />
            <PageHeader
                title="History akun"
                actions={
                    <LinkButton href="/akun">
                        <ArrowLeft /> Akun
                    </LinkButton>
                }
            >
                Siapa meng-edit akun dan unit, dan kapan
            </PageHeader>
            <Card flush className="overflow-hidden">
                {logs.length ? (
                    <ul className="-mt-px">
                        {logs.map((l) => (
                            <LogItem key={l.id} log={l} />
                        ))}
                    </ul>
                ) : (
                    <Empty icon={History} title="Belum ada perubahan">
                        Setiap perubahan akun dan unit akan tercatat di sini.
                    </Empty>
                )}
            </Card>
            {logs.length === limit && <p className="mt-3 text-xs text-caption-foreground">Menampilkan {limit} perubahan terakhir.</p>}
        </>
    );
}
