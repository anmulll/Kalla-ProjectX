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
        return $this === self::Belum ? 'Belum mulai' : ucfirst($this->value);
    }
}
