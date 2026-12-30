<?php

namespace App\Models;

/**
 * Tanggal dibaca puluhan kali per baris di halaman besar, dan menyusunnya ulang tiap kali membuat halaman lambat.
 * Hasil susunan disimpan per nilai. Yang diberikan selalu salinannya, karena Carbon bisa diubah.
 */
trait RemembersDates
{
    protected function asDate($value)
    {
        static $parsed = [];

        return is_string($value) ? clone ($parsed[$value] ??= parent::asDate($value)) : parent::asDate($value);
    }
}
