<?php

namespace App\Enums;

enum ApprovalType: string
{
    case ProyekBaru = 'proyek_baru';
    case Jadwal = 'jadwal';
    case Anggaran = 'anggaran';
    case Status = 'status';
}
