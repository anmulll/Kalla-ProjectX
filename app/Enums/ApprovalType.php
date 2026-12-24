<?php

namespace App\Enums;

enum ApprovalType: string
{
    case ProyekBaru = 'proyek_baru';
    case Jadwal = 'jadwal';
    case Anggaran = 'anggaran';
    case Status = 'status';

    public function label(): string
    {
        return match ($this) {
            self::ProyekBaru => 'proyek baru',
            self::Jadwal => 'perubahan jadwal',
            self::Anggaran => 'perubahan anggaran',
            self::Status => 'perubahan status',
        };
    }
}
