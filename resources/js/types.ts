export type Account = { email: string; name: string; role: string; unit: string | null; story: boolean };

export type SharedProps = {
    demo: boolean;
    today: string;
    message: string | null;
    accounts: Account[];
    user: {
        id: number;
        name: string;
        role: 'direksi' | 'kepala_unit' | 'manajer' | 'anggota' | 'pemantau';
        roleLabel: string;
        unit: string | null;
        canPropose: boolean;
        toDecide: number;
        /** Notifikasi yang belum dibaca. */
        unread: number;
    } | null;
};

export type Person = { id: number; name: string; role: string };

/** role: yang ditampilkan. duty: isian manajer, null bila belum diisi. */
export type Member = { id: number; name: string; role: string; duty: string | null };

export type StepState = TaskStatus | 'terlambat';
/** Satu potongan batang progres, yaitu satu tugas. */
export type Step = { title: string; phase: string; due: string; state: StepState };

export type Condition = 'terlambat' | 'berisiko' | 'sesuai';

export type Project = {
    id: number;
    name: string;
    unit: string;
    sector: string;
    manager: string;
    team: Member[];
    status: 'diajukan' | 'berjalan' | 'ditunda' | 'selesai' | 'ditolak' | 'ditarik' | 'dibatalkan';
    condition: Condition | null;
    daysLate: number;
    progress: number;
    tasks: number;
    done: number;
    steps: Step[];
    blocked: number;
    planned: number;
    start: string;
    end: string;
    budget: number;
    spent: number;
    overBudget: boolean;
};

/** unit null: bawaan untuk semua unit. start dan end: hari sejak proyek dimulai. */
export type ProjectTemplate = {
    id: number;
    name: string;
    description: string | null;
    unit: string | null;
    creator: string | null;
    days: number;
    tasks: number;
    phases: { name: string; tasks: string[]; start: number; end: number }[];
    costs: { category: string; percent: number }[];
    risks: string[];
    canDelete: boolean;
};

export type TaskStatus = 'belum' | 'berjalan' | 'terhambat' | 'selesai';

export type Task = {
    id: number;
    projectId: number;
    project: string;
    phase: string;
    title: string;
    assigneeId: number;
    assignee: string;
    start: string;
    due: string;
    status: TaskStatus;
    state: StepState;
    reason: string | null;
    dependsOn: number[];
    /** Judul tugas yang ditunggu dan belum selesai. */
    waitingFor: string[];
    canUpdate: boolean;
};

/** Perkiraan mundurnya tugas karena tugas yang ditunggunya belum selesai. */
export type Delay = { days: number; due: string; cause: string };

export type Expense = { id: number; category: string; amount: number; date: string; note: string; user: string };
/** plan dan used: rencana dan realisasi per kategori. */
export type ProjectBudget = { categories: string[]; plan: Record<string, number>; used: Record<string, number>; expenses: Expense[] };

export type Risk = {
    id: number;
    title: string;
    likelihood: 1 | 2 | 3;
    impact: 1 | 2 | 3;
    level: 'rendah' | 'sedang' | 'tinggi';
    mitigation: string;
    status: 'terbuka' | 'terjadi' | 'ditutup';
    ownerId: number;
    owner: string;
};

export type CalendarEvent = {
    id: number;
    type: 'meeting' | 'event';
    title: string;
    start: string;
    end: string;
    past: boolean;
    location: string | null;
    project: { id: number; name: string } | null;
    creator: string;
    hasMinutes: boolean;
    attendees: string[];
    attendeeIds: number[];
    canUpdate: boolean;
    canDelete: boolean;
};

/** Satu kejadian di riwayat proyek. text dibaca setelah nama pelakunya. */
export type ProjectLog = { id: number; kind: 'pengajuan' | 'status' | 'anggaran' | 'tugas' | 'meeting' | 'tim' | 'dokumen' | 'feedback' | 'risiko'; text: string; detail: string | null; user: string; at: string };

export type Approval = {
    id: number;
    type: 'proyek_baru' | 'jadwal' | 'anggaran' | 'status';
    status: 'menunggu' | 'disetujui' | 'ditolak' | 'ditarik';
    projectId: number;
    project: string;
    unit: string;
    sector: string;
    start: string;
    end: string;
    budget: number;
    spent: number;
    tasks: number;
    done: number;
    progress: number;
    old: string | null;
    new: string | null;
    reason: string;
    requester: string;
    requestedAt: string;
    /** Persetujuan Kepala Unit masih diteruskan ke Direksi. */
    forwards: boolean;
    waitingFor: string | null;
    endorser: string | null;
    endorsedAt: string | null;
    decider: string | null;
    decidedAt: string | null;
    note: string | null;
    canDecide: boolean;
    canWithdraw: boolean;
};
