<?php

namespace App\Enums;

enum ProjectStatus: string
{
    /** Belum diajukan: tim, berkas, dan tugasnya masih dilengkapi. */
    case Draf = 'draf';
    case Diajukan = 'diajukan';
    /** Sudah disetujui. Manajer melengkapi berkasnya, lalu memulai proyeknya sendiri. */
    case Persiapan = 'persiapan';
    case Berjalan = 'berjalan';
    case Ditunda = 'ditunda';
    case Selesai = 'selesai';
    case Ditolak = 'ditolak';
    case Ditarik = 'ditarik';
    case Dibatalkan = 'dibatalkan';

    public function label(): string
    {
        return match ($this) {
            self::Draf => 'Draft',
            self::Diajukan => 'Menunggu approval',
            self::Persiapan => 'Planning',
            self::Berjalan => 'In Progress',
            self::Ditunda => 'On Hold',
            self::Selesai => 'Done',
            self::Ditolak => 'Rejected',
            self::Ditarik => 'Withdrawn',
            self::Dibatalkan => 'Cancelled',
        };
    }

    /** @return list<self> Proyek yang disiapkan, dikembalikan, berjalan, ditunda, atau menunggu persetujuan. */
    public static function unfinished(): array
    {
        return [self::Draf, self::Ditolak, self::Ditarik, self::Diajukan, self::Persiapan, self::Berjalan, self::Ditunda];
    }

    /** @return list<self> Status yang bisa diajukan manajer dari status ini. */
    public function next(): array
    {
        return match ($this) {
            self::Persiapan => [self::Dibatalkan],
            self::Berjalan => [self::Ditunda, self::Dibatalkan],
            self::Ditunda => [self::Berjalan, self::Dibatalkan],
            self::Selesai, self::Dibatalkan => [self::Berjalan],
            default => [],
        };
    }
}
