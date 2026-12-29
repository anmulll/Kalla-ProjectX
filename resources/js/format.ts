const DAY = 86_400_000;

/** Tanggal dari server selalu Y-m-d. Dihitung sebagai UTC supaya zona waktu perangkat tidak menggesernya. */
export const dayNumber = (date: string) => Date.parse(date.slice(0, 10)) / DAY;
export const fromDayNumber = (n: number) => new Date(n * DAY).toISOString().slice(0, 10);
export const daysBetween = (from: string, to: string) => dayNumber(to) - dayNumber(from);

/** Hari Minggu di minggu yang sama. 1 Januari 1970 hari Kamis. */
export const weekEnd = (day: string) => fromDayNumber(dayNumber(day) + 6 - ((dayNumber(day) + 3) % 7));

const format = (options: Intl.DateTimeFormatOptions) => {
    const f = new Intl.DateTimeFormat('id-ID', { timeZone: 'UTC', ...options });
    return (date: string) => f.format(Date.parse(date.slice(0, 10)));
};
export const date = format({ day: 'numeric', month: 'short', year: 'numeric' });
export const shortDate = format({ day: 'numeric', month: 'short' });
export const longDate = format({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
export const monthName = format({ month: 'long', year: 'numeric' });
export const shortMonth = format({ month: 'short' });

export const time = (dateTime: string) => dateTime.slice(11, 16).replace(':', '.');
export const dateTime = (value: string) => `${date(value)}, ${time(value)}`;

/** Lewat 8 hari, Hari ini, Besok, atau 10 hari lagi. */
export const dueIn = (today: string, due: string) => {
    const days = daysBetween(today, due);
    return days < 0 ? `Overdue ${-days} hari` : days === 0 ? 'Hari ini' : days === 1 ? 'Besok' : `${days} hari lagi`;
};

const number = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 });
export const thousands = (n: number | string) => (n === '' ? '' : number.format(Number(n)));
export const rupiah = (n: number) => `Rp ${thousands(n)}`;
/** Rp 8,4 M (miliar) atau Rp 950 jt. */
/** Spasi di dalamnya tidak bisa putus, supaya angka dan satuannya selalu sebaris. */
export const rupiahShort = (n: number) =>
    n >= 1e12 ? `Rp\u00a0${number.format(n / 1e12)}\u00a0T` : n >= 1e9 ? `Rp\u00a0${number.format(n / 1e9)}\u00a0M` : n >= 1e6 ? `Rp\u00a0${number.format(n / 1e6)}\u00a0jt` : rupiah(n);

/** 850 KB atau 2,4 MB. */
export const fileSize = (bytes: number) => (bytes >= 1e6 ? `${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 }).format(bytes / 1e6)} MB` : `${Math.max(1, Math.round(bytes / 1e3))} KB`);

export const initials = (name: string) =>
    name
        .split(' ')
        .slice(0, 2)
        .map((w) => w[0])
        .join('')
        .toUpperCase();
