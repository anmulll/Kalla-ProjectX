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

    public function needsUnit(): bool
    {
        return ! in_array($this, [self::Direksi, self::Pemantau], true);
    }

    /** Peran yang bisa menjadi anggota tim proyek. */
    public function joinsTeams(): bool
    {
        return in_array($this, [self::Manajer, self::Anggota], true);
    }
}
