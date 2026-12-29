<?php

namespace App\Enums;

enum TaskStatus: string
{
    case Belum = 'belum';
    case Berjalan = 'berjalan';
    case Terhambat = 'terhambat';
    case Selesai = 'selesai';

    public function label(): string
    {
        return match ($this) {
            self::Belum => 'To Do',
            self::Berjalan => 'In Progress',
            self::Terhambat => 'Blocked',
            self::Selesai => 'Done',
        };
    }
}
