<?php

namespace App\Enums;

enum ProjectStatus: string
{
    case Diajukan = 'diajukan';
    case Berjalan = 'berjalan';
    case Ditunda = 'ditunda';
    case Selesai = 'selesai';
    case Ditolak = 'ditolak';
    case Ditarik = 'ditarik';
    case Dibatalkan = 'dibatalkan';

    /** @return list<self> Status yang bisa diajukan manajer dari status ini. */
    public function next(): array
    {
        return match ($this) {
            self::Berjalan => [self::Ditunda, self::Dibatalkan],
            self::Ditunda => [self::Berjalan, self::Dibatalkan],
            self::Selesai, self::Dibatalkan => [self::Berjalan],
            default => [],
        };
    }
}
