<?php

namespace App\Mail;

use App\Models\Notice;
use App\Models\User;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;

/** Notifikasi yang belum dibaca, digabung dalam satu email. */
class NoticeDigest extends Mailable
{
    /** Selebihnya cukup disebut jumlahnya. */
    public const SHOWN = 15;

    /** @param  Collection<int, Notice>  $notices */
    public function __construct(public User $user, public Collection $notices) {}

    public function envelope(): Envelope
    {
        $more = $this->notices->count() - 1;

        return new Envelope(subject: Str::limit($this->notices->first()->title, 80).($more ? " dan $more notifikasi lainnya" : ''));
    }

    public function content(): Content
    {
        return new Content(view: 'mail.notices', text: 'mail.notices-text', with: [
            'shown' => $this->notices->take(self::SHOWN),
            'rest' => max(0, $this->notices->count() - self::SHOWN),
        ]);
    }

    /** Mengirim yang belum dibaca selama sepuluh menit. Yang gagal terkirim dicoba lagi di putaran berikutnya, paling lama sehari. */
    public static function sendPending(): int
    {
        $sent = 0;
        // Alamat akun contoh tidak nyata.
        $users = User::active()->where('email', 'not like', '%@projectx.test')->get()
            ->reject(fn (User $u) => in_array('email', $u->muted_alerts ?? [], true));
        foreach ($users as $user) {
            $notices = Notice::where('user_id', $user->id)->whereNull('read_at')->whereNull('emailed_at')
                ->whereBetween('created_at', [now()->subDay(), now()->subMinutes(10)])->oldest()->oldest('id')->get();
            if ($notices->isEmpty()) {
                continue;
            }
            // Satu alamat yang bermasalah tidak menahan email orang lain.
            $sent += rescue(function () use ($user, $notices) {
                Mail::to($user)->send(new self($user, $notices));
                Notice::whereKey($notices->modelKeys())->update(['emailed_at' => now()]);

                return 1;
            }, 0);
        }

        return $sent;
    }
}
