<?php

namespace App\Models;

use App\Support\Files;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class Document extends Model
{
    public const KINDS = ['PRD', 'SRS', 'Arsitektur', 'Kontrak', 'Laporan', 'Gambar', 'Notulen', 'Lainnya'];

    public const MAX_PER_PROJECT = 200;

    protected $guarded = [];

    /** Dokumen baru dari halaman Dokumen maupun halaman tugas: berkas yang diunggah, atau tautan ke tempat lain. */
    public static function add(Request $request, Project $project): self
    {
        $data = $request->validate([
            'name' => 'required|string|max:255',
            'kind' => ['required', Rule::in(self::KINDS)],
            'file' => 'nullable|'.Files::rule(25),
            'url' => 'required_without:file|nullable|url:http,https|max:2000',
        ], ['file.max' => 'Ukuran file maksimal 25 MB.', 'url.required_without' => 'Pilih file atau isi link-nya.']);
        $file = $request->file('file');
        if ($project->documents()->count() >= self::MAX_PER_PROJECT) {
            $message = 'Satu project maksimal '.self::MAX_PER_PROJECT.' dokumen. Hapus yang tidak dipakai dulu.';
            throw ValidationException::withMessages(['file' => $message, 'url' => $message]);
        }

        return DB::transaction(function () use ($data, $file, $project, $request) {
            $document = $project->documents()->create([
                'added_by' => $request->user()->id, 'name' => $data['name'], 'kind' => $data['kind'],
                ...($file ? ['path' => $file->store("dokumen/$project->id"), 'mime' => $file->getMimeType(), 'size' => $file->getSize()] : ['url' => $data['url']]),
            ]);
            $project->log($request->user(), 'dokumen', ($file ? 'meng-upload' : 'menambahkan')." dokumen $document->name");

            return $document;
        });
    }

    /** Nama berkas saat diunduh, dengan akhiran yang sesuai isinya. */
    public function fileName(): string
    {
        $ending = '.'.pathinfo($this->path, PATHINFO_EXTENSION);
        $name = str_replace(['/', '\\'], '-', $this->name);

        return Str::endsWith(mb_strtolower($name), $ending) ? $name : $name.$ending;
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function tasks(): BelongsToMany
    {
        return $this->belongsToMany(Task::class);
    }

    public function adder(): BelongsTo
    {
        return $this->belongsTo(User::class, 'added_by');
    }
}
