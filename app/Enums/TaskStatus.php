<?php

namespace App\Enums;

enum TaskStatus: string
{
    case Belum = 'belum';
    case Berjalan = 'berjalan';
    case Terhambat = 'terhambat';
    case Selesai = 'selesai';
}
