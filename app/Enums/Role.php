<?php

namespace App\Enums;

enum Role: string
{
    case KepalaIct = 'kepala_ict';
    case Manajer = 'manajer';
    case Anggota = 'anggota';
    /** Wakil unit bisnis yang memakai hasil proyek. Hanya melihat dan memberi feedback. */
    case Pengguna = 'pengguna';

    public function label(): string
    {
        return match ($this) {
            self::KepalaIct => 'Kepala ICT',
            self::Manajer => 'Manajer Proyek',
            self::Anggota => 'Anggota',
            self::Pengguna => 'Pengguna',
        };
    }

    public function needsUnit(): bool
    {
        return $this === self::Pengguna;
    }

    /** Peran yang bisa menjadi anggota tim proyek. */
    public function joinsTeams(): bool
    {
        return in_array($this, [self::Manajer, self::Anggota], true);
    }
}
