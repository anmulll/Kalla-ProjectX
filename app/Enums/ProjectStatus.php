<?php

namespace App\Enums;

enum ProjectStatus: string
{
    case Diajukan = 'diajukan';
    case Berjalan = 'berjalan';
    case Selesai = 'selesai';
    case Ditolak = 'ditolak';
}
