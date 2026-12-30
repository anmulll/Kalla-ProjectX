<?php

namespace App\Support;

use DateTimeInterface;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Validation\ValidationException;
use OpenSpout\Common\Entity\Cell;
use OpenSpout\Common\Entity\Row;
use OpenSpout\Common\Entity\Style\Style;
use OpenSpout\Common\Exception\OpenSpoutException;
use OpenSpout\Reader\XLSX as Reader;
use OpenSpout\Writer\XLSX as Writer;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

/** Membaca dan menulis berkas Excel. Semua pengguna memakai format .xlsx. */
class Excel
{
    /** Baris data paling banyak dalam sekali impor. */
    public const MAX_ROWS = 500;

    /** Semua baris yang dibaca, termasuk yang kosong: berkas kecil bisa mengembang menjadi jutaan baris. */
    private const MAX_SCAN = 20000;

    /** Judul kolom dicari di beberapa baris teratas, karena banyak berkas diawali judul laporan. */
    private const HEADER_WITHIN = 15;

    /** @param array<string, array{array<string, int>, iterable<array>}> $sheets nama lembar => [judul kolom => lebarnya, baris] */
    public static function download(string $name, array $sheets): BinaryFileResponse
    {
        $path = tempnam(sys_get_temp_dir(), 'px');
        $writer = new Writer\Writer;
        $writer->openToFile($path);
        $header = (new Style)->setFontBold()->setFontColor('FFFFFF')->setBackgroundColor('008542');
        $number = (new Style)->setFormat('#,##0');
        $date = (new Style)->setFormat('dd/mm/yyyy');
        $text = (new Style)->setShouldWrapText();

        foreach (array_keys($sheets) as $i => $title) {
            [$columns, $rows] = $sheets[$title];
            $sheet = $i ? $writer->addNewSheetAndMakeItCurrent() : $writer->getCurrentSheet();
            $sheet->setName($title)->setSheetView((new Writer\Entity\SheetView)->setFreezeRow(2));
            foreach (array_values($columns) as $n => $width) {
                $sheet->setColumnWidth($width, $n + 1);
            }
            $writer->addRow(Row::fromValues(array_keys($columns), $header));
            foreach ($rows as $row) {
                $writer->addRow(new Row(array_map(fn ($value) => match (true) {
                    $value === null => new Cell\EmptyCell(null, null),
                    $value instanceof DateTimeInterface => new Cell\DateTimeCell($value, $date),
                    is_int($value) => new Cell\NumericCell($value, $number),
                    // Selalu teks, supaya isian yang diawali "=" tidak dijalankan sebagai rumus.
                    default => new Cell\StringCell((string) $value, $text),
                }, array_values($row))));
            }
        }
        $writer->close();

        return response()->download($path, "$name.xlsx", ['Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'])->deleteFileAfterSend();
    }

    /**
     * Membaca lembar pertama yang punya semua kolom wajib. Baris kosong dan kolom lain dilewati.
     *
     * @param  array<string, bool>  $columns  judul kolom => wajib ada
     * @return array<int, array<string, mixed>> nomor baris di Excel => [judul kolom => isinya]
     */
    public static function read(UploadedFile $file, array $columns): array
    {
        $options = new Reader\Options;
        $options->SHOULD_PRESERVE_EMPTY_ROWS = true; // Supaya nomor baris di pesan kesalahan sama dengan di Excel.
        $reader = new Reader\Reader($options);
        try {
            $reader->open($file->getRealPath());
            foreach ($reader->getSheetIterator() as $sheet) {
                $rows = self::rows($sheet->getRowIterator(), $columns);
                if ($rows !== null) {
                    return $rows ?: throw self::problem('Belum ada data di bawah header kolomnya.');
                }
            }
        } catch (OpenSpoutException) {
            throw self::problem('File ini tidak bisa dibaca. Buka di Excel, save ulang sebagai .xlsx, lalu coba lagi.');
        } finally {
            $reader->close();
        }

        throw self::problem('Kolom '.implode(', ', array_keys(array_filter($columns))).' harus ada di file-nya. Pakai file template supaya header kolomnya sesuai.');
    }

    /** null bila lembar ini tidak punya judul kolom yang dicari. */
    private static function rows(iterable $iterator, array $columns): ?array
    {
        $places = null;
        $rows = [];
        $number = 0;
        foreach ($iterator as $row) {
            if (++$number > self::MAX_SCAN) {
                throw self::problem('Sheet ini punya lebih dari '.self::MAX_SCAN.' baris. Hapus baris kosong di bawah data, lalu coba lagi.');
            }
            $cells = array_map(self::value(...), $row->getCells());
            if ($places === null) {
                $titles = array_map(fn ($cell) => mb_strtolower((string) $cell), $cells);
                $found = array_filter(array_map(fn (string $title) => array_search(mb_strtolower($title), $titles, true), array_combine(array_keys($columns), array_keys($columns))), is_int(...));
                if (! array_diff_key(array_filter($columns), $found)) {
                    $places = $found;
                } elseif ($number >= self::HEADER_WITHIN) {
                    return null;
                }

                continue;
            }
            $data = array_map(fn (int $place) => $cells[$place] ?? null, $places);
            if (array_filter($data, fn ($value) => $value !== null)) {
                $rows[$number] = $data + array_fill_keys(array_keys($columns), null);
            }
            if (count($rows) > self::MAX_ROWS) {
                throw self::problem('Maksimal '.self::MAX_ROWS.' baris sekali import. Bagi menjadi beberapa file.');
            }
        }

        return $places === null ? null : $rows;
    }

    private static function value(Cell $cell): string|int|null
    {
        // Teks yang diawali "=" juga terbaca sebagai FormulaCell, tetapi tanpa hasil hitungan.
        $value = $cell instanceof Cell\FormulaCell ? $cell->getComputedValue() ?? $cell->getValue() : $cell->getValue();

        return match (true) {
            $value instanceof DateTimeInterface => $value->format('Y-m-d'),
            is_float($value) => floor($value) === $value && abs($value) < PHP_INT_MAX ? (int) $value : (string) $value,
            is_int($value) => $value,
            is_string($value) => trim(preg_replace('/^\s+|\s+$/u', '', $value) ?? '') ?: null,
            default => null,
        };
    }

    /** 31/12/2026, 31-12-2026, atau angka tanggal Excel menjadi 2026-12-31. Yang tidak dikenali dibiarkan, supaya ditolak pemeriksaan isian. */
    public static function date(string|int|null $value): ?string
    {
        if (is_int($value)) {
            return $value > 0 && $value < 100_000 ? Carbon::create(1899, 12, 30)->addDays($value)->toDateString() : (string) $value;
        }
        if ($value && preg_match('~^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$~', $value, $m)) {
            return sprintf('%04d-%02d-%02d', $m[3], $m[2], $m[1]);
        }

        return $value;
    }

    /** "Rp 1.500.000" menjadi 1500000. Yang bukan rupiah bulat dibiarkan, supaya ditolak pemeriksaan isian. */
    public static function money(string|int|null $value): string|int|null
    {
        $digits = is_string($value) ? preg_replace('/^Rp\.?\s*|\s+|,00$|,-$/iu', '', $value) : $value;

        return is_string($digits) && preg_match('/^\d{1,3}(\.\d{3})+$|^\d{1,3}(,\d{3})+$|^\d+$/', $digits) ? (int) preg_replace('/\D/', '', $digits) : $value;
    }

    /** @param list<string> $lines */
    public static function reject(array $lines): never
    {
        $more = count($lines) - 8;

        throw self::problem(implode("\n", [...array_slice($lines, 0, 8), ...($more > 0 ? ["dan $more kesalahan lain."] : [])]));
    }

    private static function problem(string $message): ValidationException
    {
        return ValidationException::withMessages(['file' => $message]);
    }
}
