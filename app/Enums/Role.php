<?php

namespace App\Enums;

enum Role: string
{
    case Direksi = 'direksi';
    case KepalaUnit = 'kepala_unit';
    case Manajer = 'manajer';
    case Anggota = 'anggota';
    case Pemantau = 'pemantau';

    public function label(): string
    {
        return match ($this) {
            self::Direksi => 'Direksi',
            self::KepalaUnit => 'Kepala Unit',
            self::Manajer => 'Manajer Proyek',
            self::Anggota => 'Anggota',
            self::Pemantau => 'Pemantau',
        };
    }
}
