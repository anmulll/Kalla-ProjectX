<?php

namespace App\Support;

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

    /** Isian proyek yang dibaca, dengan nama yang sama seperti di halaman draft. */
    public const TITLES = ['description' => 'Deskripsi', 'start_date' => 'Tanggal mulai', 'end_date' => 'Deadline', 'budget' => 'Budget'];

    /** Nama lain yang lazim dipakai. Nomor urut, tanda kurung, dan kata "proyek" di belakang diabaikan. */
    private const LABELS = [
        'name' => ['nama', 'project name'],
        'description' => ['ringkasan', 'deskripsi', 'summary', 'description'],
        'start_date' => ['tanggal mulai', 'mulai', 'start date', 'start'],
        'end_date' => ['tanggal selesai', 'tanggal akhir', 'tanggal target', 'target selesai', 'selesai', 'deadline', 'end date'],
        'budget' => ['anggaran', 'budget', 'biaya', 'estimasi biaya'],
    ];

    private const HEADERS = [
        'tahap' => ['tahap', 'tahapan', 'fase', 'phase'],
        'tugas' => ['tugas', 'task', 'nama tugas', 'nama task', 'aktivitas', 'kegiatan', 'pekerjaan'],
        'uraian' => ['uraian', 'deskripsi', 'keterangan', 'detail', 'description'],
        'peran' => ['peran', 'role', 'pic'],
        'hari' => ['hari', 'durasi', 'estimasi', 'lama', 'duration'],
    ];

    /** Semua ejaan per bulan. Tiga huruf pertamanya sudah cukup. */
    private const MONTHS = ['januari january', 'februari february', 'maret march', 'april', 'mei may', 'juni june', 'juli july', 'agustus august agt ags', 'september', 'oktober october', 'november nopember', 'desember december'];

    /**
     * notes berisi yang perlu diketahui pengunggah: isian yang ada tetapi tidak dikenali, dan nilai bawaan yang dipakai.
     *
     * @return array{name: ?string, description: ?string, start_date: ?string, end_date: ?string, budget: ?int, tasks: list<array{phase: string, title: string, description: ?string, days: int}>, notes: array<string, string>}
     */
    public static function read(string $path): array
    {
        $found = ['name' => null, 'description' => null, 'start_date' => null, 'end_date' => null, 'budget' => null, 'tasks' => [], 'notes' => []];
        $unread = [];
        $header = $pending = null;
        $phase = 'Umum';
        $defaults = 0;

        foreach (self::docx($path) as $line) {
            $line = trim($line);
            if (str_contains($line, '|')) {
                $pending = null;
                $cells = array_map('trim', explode('|', trim($line, '|')));
                if ($header === null) {
                    $names = array_map(self::column(...), $cells);
                    if (in_array('tugas', $names, true) && array_intersect(['tahap', 'hari'], $names)) {
                        $header = $names;
                    } elseif (isset($cells[1]) && $key = self::label($cells[0])) {
                        // Isian proyek boleh juga berupa tabel dua kolom.
                        self::put($found, $unread, $key, $cells[1]);
                    }

                    continue;
                }
                $row = [];
                foreach ($header as $i => $column) {
                    $row[$column] ??= $cells[$i] ?? '';
                }
                // Sel tahap yang digabung hanya terisi di baris pertamanya.
                $phase = ($row['tahap'] ?? '') === '' ? $phase : mb_substr(self::oneLine($row['tahap']), 0, 60);
                $title = self::oneLine($row['tugas']);
                if (trim($title, '-: ') === '' || count($found['tasks']) >= 100) {
                    continue;
                }
                $role = self::oneLine($row['peran'] ?? '');
                $days = self::days($row['hari'] ?? '');
                $defaults += $days === null ? 1 : 0;
                $found['tasks'][] = [
                    'phase' => $phase,
                    'title' => mb_substr($title, 0, 255),
                    'description' => mb_substr(trim(($row['uraian'] ?? '').($role === '' ? '' : "\n\nPeran: $role")), 0, 2000) ?: null,
                    'days' => $days ?? 5,
                ];

                continue;
            }
            $header = null;
            [$label, $value] = array_map('trim', array_pad(explode(':', $line, 2), 2, ''));
            if ($key = self::label($label)) {
                $pending = $value === '' ? $key : null;
                self::put($found, $unread, $key, $value);
            } elseif ($line !== '' && $pending) {
                // Judul "Ringkasan" lalu isinya di baris bawah. Deskripsi harus berupa kalimat, supaya judul berikutnya tidak terambil.
                if ($pending !== 'description' || preg_match('/[.!?]$/', $line)) {
                    $ignored = [];
                    self::put($found, $ignored, $pending, $line);
                }
                $pending = null;
            }
        }

        foreach ($unread as $key => $text) {
            if ($found[$key] === null) {
                $found['notes'][$key] = self::TITLES[$key].' "'.mb_substr($text, 0, 60).'" tidak dikenali.';
            }
        }
        if ($found['start_date'] && $found['end_date'] && $found['end_date'] <= $found['start_date']) {
            $found['end_date'] = null;
            $found['notes']['end_date'] = 'Deadline tidak setelah tanggal mulai, jadi tidak dipakai.';
        }
        if ($defaults) {
            $found['notes']['days'] = "$defaults task tanpa durasi yang terbaca, dipakai 5 hari.";
        }

        return $found;
    }

    /** Yang dibaca dan yang tidak, untuk ditampilkan di halaman draft. @return array{read: list<string>, problems: list<string>} */
    public static function report(array $found): array
    {
        $read = $missing = [];
        foreach (self::TITLES as $key => $title) {
            if ($found[$key] !== null) {
                $read[] = $title;
            } elseif (! isset($found['notes'][$key])) {
                $missing[] = "$title tidak ditemukan.";
            }
        }
        if ($found['tasks']) {
            $read[] = count($found['tasks']).' task';
        } else {
            $missing[] = 'Tabel task tidak ditemukan. Butuh kolom Tugas, ditambah Tahap atau Hari.';
        }

        return ['read' => $read, 'problems' => [...array_values($found['notes']), ...$missing]];
    }

    private static function oneLine(string $text): string
    {
        return trim(preg_replace('/\s+/u', ' ', $text) ?? '');
    }

    /** "1. Anggaran proyek (Rp)" menjadi "anggaran". */
    private static function plain(string $text): string
    {
        return preg_replace(['/\([^)]*\)/', '/^[^\pL]+|[^\pL]+$/u', '/ (proyek|project)$/u'], '', mb_strtolower(self::oneLine($text))) ?? '';
    }

    private static function label(string $text): ?string
    {
        $text = self::plain($text);

        return array_find_key(self::LABELS, fn (array $names) => in_array($text, $names, true));
    }

    private static function column(string $text): string
    {
        $text = self::plain($text);

        return array_find_key(self::HEADERS, fn (array $names) => in_array($text, $names, true)) ?? '';
    }

    /** Isian pertama yang terbaca dipakai. Yang ada isinya tetapi tidak dikenali dicatat di $unread. */
    private static function put(array &$found, array &$unread, string $key, string $value): void
    {
        $one = self::oneLine($value);
        if ($one === '' || $found[$key] !== null) {
            return;
        }
        $found[$key] = match ($key) {
            'start_date', 'end_date' => self::date($one),
            'budget' => self::money($one),
            'name' => mb_substr($one, 0, 255),
            default => mb_substr(trim($value), 0, 2000),
        };
        if ($found[$key] === null) {
            $unread[$key] = $one;
        }
    }

    /** Rupiah bulat, atau dengan juta/miliar. Yang bisa dibaca dua cara ("1,2 M", "1,500") dikosongkan daripada ditebak. */
    private static function money(string $value): ?int
    {
        $value = preg_replace('/^(rp|idr)\.?\s*|(\s*rupiah)?[\s.;]*$/iu', '', $value);
        if (preg_match('/^(\d+|\d{1,3}(?:([. ])\d{3})(?:\2\d{3})*|\d{1,3}(?:,\d{3}){2,})(,-|,00|\.-)?$/', $value, $m)) {
            return (int) preg_replace('/\D/', '', $m[1]);
        }
        if (preg_match('/^(\d+(?:[.,]\d{1,2})?)\s*(ribu|rb|juta|jt|miliar|milyar)$/i', $value, $m)) {
            $unit = ['ribu' => 1e3, 'rb' => 1e3, 'juta' => 1e6, 'jt' => 1e6, 'miliar' => 1e9, 'milyar' => 1e9];

            return (int) round((float) str_replace(',', '.', $m[1]) * $unit[strtolower($m[2])]);
        }

        return null;
    }

    private static function date(string $value): ?string
    {
        // Nama hari di depan dan titik atau keterangan dalam kurung di belakang dibuang.
        $value = preg_replace(['/^\pL+\s*,\s*/u', '/\s*\([^)]*\)|[\s.;]+$/u'], '', $value);
        if (preg_match('~^(\d{4})-(\d{1,2})-(\d{1,2})$~', $value, $m)) {
            [, $year, $month, $day] = $m;
        } elseif (preg_match('~^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$~', $value, $m)) {
            [, $day, $month, $year] = $m;
        } elseif (preg_match('~^(\d{1,2})[\s-]+([a-z]{3,})\.?[\s-]+(\d{4})$~i', $value, $m)) {
            [, $day, $word, $year] = $m;
            $word = strtolower($word);
            $index = array_find_key(self::MONTHS, fn (string $names) => array_any(explode(' ', $names), fn (string $name) => str_starts_with($name, $word)));
            $month = $index === null ? 0 : $index + 1;
        } else {
            return null;
        }

        return checkdate((int) $month, (int) $day, (int) $year) && $year >= 2000 && $year < 2100 ? sprintf('%04d-%02d-%02d', $year, $month, $day) : null;
    }

    /** "2 minggu" menjadi 14 hari. Rentang "3-5" diambil yang terbesar. null bila tidak ada angkanya. */
    private static function days(string $value): ?int
    {
        if (! preg_match('/^\s*(?:\d+\s*(?:-|–|s\/d)\s*)?(\d+)\s*([a-z]*)/iu', $value, $m)) {
            return null;
        }
        $unit = match (strtolower(substr($m[2], 0, 3))) {
            'min', 'mgg', 'wee' => 7,
            'bul', 'bln', 'mon' => 30,
            default => 1,
        };

        return min(365, max(1, (int) $m[1] * $unit));
    }

    /** Paragraf menjadi baris (Shift+Enter memisahkan baris), baris tabel menjadi "sel | sel". @return list<string> */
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
        // Berkas Word asli tidak pernah punya DTD, jadi yang punya ditolak.
        if ($xml === false || ! @$doc->loadXML($xml, LIBXML_NONET) || $doc->doctype) {
            return [];
        }
        $xpath = new DOMXPath($doc);
        $xpath->registerNamespace('w', 'http://schemas.openxmlformats.org/wordprocessingml/2006/main');
        $text = fn ($node) => implode('', array_map(fn ($part) => match ($part->localName) {
            't' => $part->textContent,
            'tab' => ' ',
            default => "\n",
        }, iterator_to_array($xpath->query('.//w:r/w:t | .//w:r/w:tab | .//w:r/w:br | .//w:r/w:cr', $node))));
        $cell = fn ($node) => str_replace('|', '/', implode("\n", array_filter(array_map($text, iterator_to_array($xpath->query('.//w:p', $node))))));

        $lines = [];
        // Termasuk isi yang dibungkus content control Word.
        foreach ($xpath->query('//w:body//w:p[not(ancestor::w:p) and not(ancestor::w:tbl)] | //w:body//w:tbl[not(ancestor::w:p) and not(ancestor::w:tbl)]') as $block) {
            if ($block->localName === 'p') {
                array_push($lines, ...explode("\n", $text($block)));

                continue;
            }
            foreach ($xpath->query('./w:tr | ./w:sdt/w:sdtContent/w:tr', $block) as $row) {
                $lines[] = '| '.implode(' | ', array_map($cell, iterator_to_array($xpath->query('./w:tc | ./w:sdt/w:sdtContent/w:tc', $row)))).' |';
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
            'Contoh penulisan: tanggal 12 Januari 2027, anggaran Rp 150.000.000 atau 150 juta, Hari 5 atau 2 minggu.',
            'Ringkasan: ',
            'Tanggal mulai: ',
            'Tanggal selesai: ',
            'Anggaran: ',
            '# Fitur dan tahapan',
            [self::COLUMNS, ['Analisis', 'Kumpulkan kebutuhan', 'Wawancara calon pengguna.', 'Analis', '5']],
        ];
    }
}
