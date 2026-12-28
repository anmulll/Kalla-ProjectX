<?php

namespace App\Support;

use Carbon\CarbonImmutable;
use DOMDocument;
use DOMXPath;
use ZipArchive;

/**
 * Membaca PRD yang mengikuti templat: baris "Label: isi" atau tabel dua kolom, dan satu tabel tugas.
 * shortcut: aturan tetap tanpa AI, teks bebas tidak dibaca. Ganti isi read() bila sudah memakai model.
 */
class Prd
{
    public const COLUMNS = ['Tahap', 'Tugas', 'Uraian', 'Peran', 'Hari'];

    private const MONTHS = ['januari', 'februari', 'maret', 'april', 'mei', 'juni', 'juli', 'agustus', 'september', 'oktober', 'november', 'desember'];

    /** @return array{name: ?string, description: ?string, start_date: ?string, end_date: ?string, budget: ?int, tasks: list<array{phase: string, title: string, description: ?string, days: int}>} */
    public static function read(string $path): array
    {
        $lines = self::docx($path);
        $found = ['name' => null, 'description' => null, 'start_date' => null, 'end_date' => null, 'budget' => null, 'tasks' => []];
        $labels = ['nama proyek' => 'name', 'ringkasan' => 'description', 'tanggal mulai' => 'start_date', 'tanggal selesai' => 'end_date', 'anggaran' => 'budget'];
        $header = null;
        $phase = 'Umum';

        foreach ($lines as $line) {
            $line = trim($line);
            if (str_contains($line, '|')) {
                $cells = array_map('trim', explode('|', trim($line, '|')));
                // Isian proyek boleh juga berupa tabel dua kolom.
                if ($header === null && isset($cells[1], $labels[$label = mb_strtolower(rtrim($cells[0], ': '))])) {
                    $line = "$label: $cells[1]";
                } elseif ($header === null) {
                    $names = array_map('mb_strtolower', $cells);
                    $header = in_array('tahap', $names, true) && in_array('tugas', $names, true) ? $names : null;

                    continue;
                }
                if ($header !== null) {
                    $row = array_combine($header, array_slice(array_pad($cells, count($header), ''), 0, count($header)));
                    // Sel tahap yang digabung hanya terisi di baris pertamanya.
                    $phase = $row['tahap'] === '' ? $phase : mb_substr($row['tahap'], 0, 60);
                    if ($row['tugas'] === '' || trim($row['tugas'], '-: ') === '' || count($found['tasks']) >= 100) {
                        continue;
                    }
                    $role = $row['peran'] ?? '';
                    $found['tasks'][] = [
                        'phase' => $phase,
                        'title' => mb_substr($row['tugas'], 0, 255),
                        'description' => mb_substr(trim(($row['uraian'] ?? '').($role === '' ? '' : "\n\nPeran: $role")), 0, 2000) ?: null,
                        'days' => min(365, max(1, (int) ($row['hari'] ?? 0) ?: 5)),
                    ];

                    continue;
                }
            }
            $header = null;
            [$label, $value] = array_map('trim', array_pad(explode(':', $line, 2), 2, ''));
            $key = $labels[mb_strtolower(ltrim($label, '#* '))] ?? null;
            if ($key === null || $value === '') {
                continue;
            }
            $found[$key] = match ($key) {
                'start_date', 'end_date' => self::date($value),
                // Hanya angka bulat rupiah. "1,2 M" lebih baik ditandai kosong daripada ditebak.
                'budget' => preg_match('/^(Rp\.?\s*)?\d{1,3}([.\s]?\d{3})*(,-)?$/iu', $value) ? (int) preg_replace('/\D/', '', $value) : null,
                'name' => mb_substr($value, 0, 255),
                default => mb_substr($value, 0, 2000),
            };
        }

        return $found;
    }

    private static function date(string $value): ?string
    {
        if (preg_match('/^(\d{1,2})\s+([a-z]+)\s+(\d{4})$/i', $value, $m) && ($month = array_search(mb_strtolower($m[2]), self::MONTHS, true)) !== false) {
            $value = sprintf('%d-%02d-%02d', $m[3], $month + 1, $m[1]);
        }
        if (! preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $value, $m) || ! checkdate((int) $m[2], (int) $m[3], (int) $m[1]) || $m[1] < 2000 || $m[1] >= 2100) {
            return null;
        }

        return CarbonImmutable::parse($value)->toDateString();
    }

    /** Paragraf menjadi baris, baris tabel menjadi "sel | sel". @return list<string> */
    private static function docx(string $path): array
    {
        $zip = new ZipArchive;
        if ($zip->open($path) !== true) {
            return [];
        }
        $size = $zip->statName('word/document.xml')['size'] ?? 0;
        // Berkas kecil yang mengembang jadi sangat besar ditolak.
        $xml = $size > 0 && $size < 5_000_000 ? $zip->getFromName('word/document.xml') : false;
        $zip->close();
        $doc = new DOMDocument;
        if ($xml === false || ! @$doc->loadXML($xml, LIBXML_NONET)) {
            return [];
        }
        $xpath = new DOMXPath($doc);
        $xpath->registerNamespace('w', 'http://schemas.openxmlformats.org/wordprocessingml/2006/main');
        $text = fn ($node) => implode('', array_map(fn ($t) => $t->textContent, iterator_to_array($xpath->query('.//w:t', $node))));

        $lines = [];
        foreach ($xpath->query('//w:body/w:p | //w:body/w:tbl') as $block) {
            if ($block->localName === 'p') {
                $lines[] = $text($block);

                continue;
            }
            foreach ($xpath->query('./w:tr', $block) as $row) {
                $lines[] = '| '.implode(' | ', array_map(fn ($cell) => str_replace('|', '/', $text($cell)), iterator_to_array($xpath->query('./w:tc', $row)))).' |';
            }
            $lines[] = '';
        }

        return $lines;
    }

    /**
     * Berkas Word sederhana, untuk templat dan dokumen contoh.
     *
     * @param  list<string|list<list<string>>>  $blocks  Teks ("# " di depan menjadi judul) atau baris-baris tabel.
     */
    public static function write(string $path, array $blocks): void
    {
        $run = fn (string $text, bool $bold) => '<w:p><w:r>'.($bold ? '<w:rPr><w:b/><w:sz w:val="28"/></w:rPr>' : '').'<w:t xml:space="preserve">'.htmlspecialchars($text, ENT_XML1).'</w:t></w:r></w:p>';
        $border = implode('', array_map(fn ($side) => "<w:$side w:val=\"single\" w:sz=\"4\" w:color=\"999999\"/>", ['top', 'left', 'bottom', 'right', 'insideH', 'insideV']));
        $body = implode('', array_map(fn ($block) => is_string($block)
            ? $run(preg_replace('/^# /', '', $block), str_starts_with($block, '# '))
            : "<w:tbl><w:tblPr><w:tblW w:w=\"5000\" w:type=\"pct\"/><w:tblBorders>$border</w:tblBorders></w:tblPr>".implode('', array_map(
                fn (array $row) => '<w:tr>'.implode('', array_map(fn (string $cell) => '<w:tc>'.$run($cell, false).'</w:tc>', $row)).'</w:tr>', $block)).'</w:tbl>', $blocks));

        $zip = new ZipArchive;
        $zip->open($path, ZipArchive::CREATE | ZipArchive::OVERWRITE);
        $zip->addFromString('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
        $zip->addFromString('_rels/.rels', '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
        $zip->addFromString('word/document.xml', '<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'.$body.'</w:body></w:document>');
        $zip->close();
    }

    /** Isi templat yang diunduh: sudah terisi contoh, tinggal diganti. */
    public static function template(): array
    {
        return [
            '# Product Requirements Document (PRD)',
            'Isi baris "Label: isi" dan tabel tugas di bawah. Label dan judul kolom jangan diubah.',
            'Nama proyek: ',
            'Ringkasan: ',
            'Tanggal mulai: ',
            'Tanggal selesai: ',
            'Anggaran: ',
            '# Fitur dan tahapan',
            [self::COLUMNS, ['Analisis', 'Kumpulkan kebutuhan', 'Wawancara calon pengguna.', 'Analis', '5']],
        ];
    }
}
