import { FolderKanban, Plus, TriangleAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { TaskModal } from './task-modal';
import type { Member, TaskChoice } from './types';
import { Button, Empty, Field, Modal } from './ui';

type Choice = { id: number; name: string; start: string; end: string; team: Member[]; phases: string[]; others: TaskChoice[] };

/** Formulir tugas dari halaman mana pun. Proyeknya dipilih di dalam formulir. */
export function NewTask({ onClose, initial = 0 }: { onClose: () => void; initial?: number }) {
    const [list, setList] = useState<Choice[] | null>(null);
    const [failed, setFailed] = useState(false);
    const [id, setId] = useState(initial);
    useEffect(() => {
        fetch('/tugas/pilihan', { headers: { Accept: 'application/json' } })
            .then((r) => (r.ok ? r.json() : Promise.reject()))
            .then(setList)
            .catch(() => setFailed(true));
    }, []);
    const project = list?.find((p) => p.id === id) ?? list?.[0];
    if (!project) {
        return (
            <Modal title="Tambah tugas" onClose={onClose}>
                {failed ? (
                    <Empty icon={TriangleAlert} title="Daftar proyek tidak bisa dimuat">
                        Periksa sambungan, lalu buka formulir ini lagi.
                    </Empty>
                ) : list ? (
                    <Empty icon={FolderKanban} title="Belum ada proyek untuk diisi">
                        Tugas bisa ditambahkan ke proyek Anda yang sedang disiapkan atau berjalan.
                    </Empty>
                ) : (
                    <p role="status" className="py-10 text-center text-caption-foreground">
                        Memuat proyek…
                    </p>
                )}
            </Modal>
        );
    }
    return (
        <TaskModal
            // Anggota, tahap, dan batas tanggalnya berbeda, jadi formulirnya dimulai lagi untuk tiap proyek.
            key={project.id}
            project={project}
            members={project.team}
            phases={project.phases}
            others={project.others}
            onClose={onClose}
            head={
                <Field label="Proyek">
                    {(p) => (
                        <select {...p} value={project.id} onChange={(e) => setId(Number(e.target.value))}>
                            {list!.map((c) => (
                                <option key={c.id} value={c.id}>
                                    {c.name}
                                </option>
                            ))}
                        </select>
                    )}
                </Field>
            }
        />
    );
}

export function NewTaskButton() {
    const [open, setOpen] = useState(false);
    return (
        <>
            <Button variant="primary" onClick={() => setOpen(true)}>
                <Plus /> Tugas baru
            </Button>
            {open && <NewTask onClose={() => setOpen(false)} />}
        </>
    );
}
