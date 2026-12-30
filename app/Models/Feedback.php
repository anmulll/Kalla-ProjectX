<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Feedback extends Model
{
    /** Feedback satu orang di satu proyek yang boleh menunggu balasan sekaligus. */
    public const MAX_OPEN = 10;

    protected $table = 'feedback';

    protected $guarded = [];

    protected function casts(): array
    {
        return ['handled_at' => 'datetime'];
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    /** Mencatat feedback atau jawabannya di riwayat proyek dan memberi tahu lawan bicaranya. */
    public function record(string $step, User $by, ?\DateTimeInterface $at = null): void
    {
        [$text, $body, $to, $title] = $step === 'kirim'
            ? ['memberi feedback', $this->body, $this->project->manager_id, "Feedback baru dari $by->name"]
            : ["follow up feedback {$this->author->name}", $this->reply, $this->author_id, 'Feedback Anda sudah di-follow up'];
        $this->project->log($by, 'feedback', $text, $body, $at);
        Notice::send([$to], $by, 'feedback', $title, $body, "/proyek/$this->project_id/feedback", $this->project, $at);
    }

    public function author(): BelongsTo
    {
        return $this->belongsTo(User::class, 'author_id');
    }

    public function handler(): BelongsTo
    {
        return $this->belongsTo(User::class, 'handled_by');
    }
}
