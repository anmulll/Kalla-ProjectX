<?php

namespace App\Enums;

enum ApprovalStatus: string
{
    case Menunggu = 'menunggu';
    case Disetujui = 'disetujui';
    case Ditolak = 'ditolak';
    case Ditarik = 'ditarik';
}
