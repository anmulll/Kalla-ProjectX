export type Account = { email: string; name: string; role: string; unit: string | null; story: boolean };

export type SharedProps = {
    demo: boolean;
    today: string;
    workspace: string;
    weekStart: number;
    /** Tanggal => nama libur nasional. */
    holidays: Record<string, string>;
    running: Running[];
    /** Berubah setiap kali ada data yang disimpan. Lihat usePulse di layout. */
    pulse: string | null;
    message: string | null;
    /** Permintaan yang mengurungkan perubahan barusan. Datang bersama message. */
    /** Halaman tugas yang baru diselesaikan tanpa bukti. */
    proof: string | null;
    undo: { url: string; data: Record<string, string | boolean | null> } | null;
    accounts: Account[];
    user: {
        id: number;
        name: string;
        role: 'kepala_ict' | 'manajer' | 'anggota' | 'pengguna';
        roleLabel: string;
        unit: string | null;
        canPropose: boolean;
        managesAccounts: boolean;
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

export type Running = { id: number; name: string; color: number; tasks: number; done: number; late: number; end: string };

export type Project = {
    id: number;
    name: string;
    color: number;
    unit: string;
    sector: string;
    manager: string;
    team: Member[];
    status: 'draf' | 'diajukan' | 'persiapan' | 'berjalan' | 'ditunda' | 'selesai' | 'ditolak' | 'ditarik' | 'dibatalkan';
    condition: Condition | null;
    daysLate: number;
    /** Tugas yang membuat proyek terlambat atau berisiko. */
    problem: Pick<Task, 'id' | 'title' | 'status'> | null;
    /** Hanya bila perkiraan selesainya lewat tenggat proyek. */
    forecastEnd: string | null;
    /** Persen jumlah tugas yang selesai. */
    progress: number;
    /** Persen pekerjaan menurut lama tiap tugas. */
    work: { done: number; plan: number };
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

export type Unit = { id: number; name: string };

export type Priority = 'tinggi' | 'normal' | 'rendah';
/** load: jam per tanggal. from dan to: batas tanggal proyeknya. */
/** from dan to: batas menggeser jadwalnya. */
export type DatedTask = Task & { from: string; to: string };
export type LoadTask = DatedTask & { load: Record<string, number> };
/** Beban satu orang. booked: jam per hari kerja, sejajar dengan days. hidden: tugas di proyek yang tidak boleh dilihat. */
export type Load = { id: number; name: string; role: string; weekly: number; booked: number[]; open: number; hidden: number; unestimated: number; tasks: LoadTask[] };

export type TaskStatus = 'belum' | 'berjalan' | 'terhambat' | 'selesai';

/** Tugas lain yang bisa ditunggu. */
export type TaskChoice = Pick<Task, 'id' | 'title' | 'phase' | 'due' | 'status'>;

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
    /** Tenggat rencana. Keterlambatan proyek diukur dari sini, walaupun tenggat tugasnya sudah digeser. */
    plannedDue: string;
    status: TaskStatus;
    state: StepState;
    reason: string | null;
    /** Sudah berapa hari terhambat. */
    blockedDays: number | null;
    /** Sudah berapa hari dikerjakan tanpa kabar, bila sudah lama. */
    quietDays: number | null;
    /** Hari sejak seharusnya dimulai, bila belum juga dimulai. */
    startOverdue: number | null;
    dependsOn: number[];
    /** Judul tugas yang ditunggu dan belum selesai. */
    waitingFor: string[];
    /** Alasan manajer mengembalikan tugas ini, sampai selesai lagi. */
    returned: string | null;
    /** Perkiraan jam kerja seluruh tugas, null bila belum diperkirakan. */
    hours: number | null;
    priority: Priority;
    /** Jumlah checklist, yang sudah dicentang, dan catatan. null bila halamannya tidak memuatnya. */
    items: number | null;
    itemsDone: number | null;
    notes: number | null;
    /** Jadwalnya boleh digeser pengguna ini. */
    canSchedule: boolean;
    canUpdate: boolean;
    /** Hasilnya sudah diterima manajer. */
    checked: boolean;
    canCheck: boolean;
    canSendBack: boolean;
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

/** Satu kejadian di riwayat. text dibaca setelah nama pelakunya. */
export type Log = { id: number; text: string; detail: string | null; user: string; at: string };
export type ProjectLog = Log & { kind: 'pengajuan' | 'status' | 'anggaran' | 'tugas' | 'meeting' | 'tim' | 'dokumen' | 'feedback' | 'risiko' };

/** Yang masih harus dibereskan sebelum serah terima. unproven, tugas selesai tanpa bukti, tidak menahan. */
export type Closing = { tasks: number; unchecked: number; risks: number; feedback: number; pending: number; unproven: number };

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
    initialEnd: string;
    /** Hanya untuk serah terima yang masih menunggu. */
    closing: Closing | null;
    /** Hanya untuk proyek baru yang masih menunggu. */
    proposal: { people: number; documents: { id: number; name: string; url: string }[] } | null;
    /** Tenggat baru yang ikut diajukan saat melanjutkan proyek. */
    newEnd: string | null;
    old: string | null;
    new: string | null;
    reason: string;
    requester: string;
    requestedAt: string;
    decider: string | null;
    decidedAt: string | null;
    note: string | null;
    canDecide: boolean;
    canWithdraw: boolean;
};
