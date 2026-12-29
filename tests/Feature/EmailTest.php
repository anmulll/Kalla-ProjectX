<?php

namespace Tests\Feature;

use App\Enums\Role;
use App\Mail\NoticeDigest;
use App\Models\Notice;
use App\Models\User;
use Illuminate\Console\Scheduling\Event;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Support\Facades\Mail;
use Inertia\Testing\AssertableInertia as Page;
use Tests\TestCase;

/** Pengingat terjadwal dan salinan notifikasi ke email. */
class EmailTest extends TestCase
{
    private function notice(User $user, string $title = 'Task baru: Rangka', ?string $body = null): Notice
    {
        return Notice::create(['user_id' => $user->id, 'kind' => 'tugas', 'title' => $title, 'body' => $body, 'url' => '/tugas/1']);
    }

    private function send(): void
    {
        $this->artisan('notifikasi:email')->assertSuccessful();
    }

    public function test_reminders_are_made_without_anyone_opening_the_app(): void
    {
        $task = $this->task($this->project(), ['title' => 'Rangka', 'due_date' => '2026-12-22']);
        $off = $this->task($this->project(), ['due_date' => '2026-12-22'])->assignee;
        $off->forceFill(['disabled_at' => now()])->save();

        $this->artisan('pengingat:jalankan')->assertSuccessful();
        $this->travel(1)->hours();
        $this->artisan('pengingat:jalankan')->assertSuccessful();

        $this->assertSame(1, Notice::where('user_id', $task->assignee_id)->where('title', 'Overdue: Rangka')->count(), 'tidak berulang');
        $this->assertSame(0, Notice::where('user_id', $off->id)->count());
    }

    public function test_unread_notices_are_mailed_together_once(): void
    {
        Mail::fake();
        $user = $this->user(Role::Anggota);
        $this->notice($user);
        $this->notice($user, 'Deadline dekat: Atap');
        $this->notice($user, 'Sudah dibaca')->update(['read_at' => now()]);

        $this->send();
        Mail::assertNothingSent(); // Masih ada waktu untuk membacanya di aplikasi.

        $this->travel(11)->minutes();
        $this->send();
        $this->send();
        Mail::assertSentCount(1);
        Mail::assertSent(NoticeDigest::class, fn (NoticeDigest $mail) => $mail->hasTo($user->email)
            && $mail->hasSubject('Task baru: Rangka dan 1 notifikasi lainnya')
            && $mail->notices->pluck('title')->all() === ['Task baru: Rangka', 'Deadline dekat: Atap']);
    }

    public function test_muted_disabled_and_demo_accounts_get_no_mail(): void
    {
        Mail::fake();
        $this->notice(tap($this->user(Role::Anggota))->update(['email' => 'contoh@projectx.test']));
        $this->notice(tap($this->user(Role::Anggota), fn (User $u) => $u->forceFill(['disabled_at' => now()])->save()));
        // Wakil unit juga bisa mematikannya.
        $muted = $this->user(Role::Pengguna);
        $this->actingAs($muted)->put('/pengaturan/peringatan', ['alerts' => ['rangkuman', 'tenggat', 'beban']])->assertSessionHasNoErrors();
        $this->get('/pengaturan')->assertInertia(fn (Page $p) => $p->where('alerts', ['rangkuman', 'tenggat', 'beban']));
        $this->notice($muted);

        $this->travel(11)->minutes();
        $this->send();
        Mail::assertNothingSent();
    }

    public function test_one_failing_address_does_not_stop_the_others_and_is_retried(): void
    {
        $first = $this->notice($this->user(Role::Anggota));
        $second = $this->notice($this->user(Role::Anggota));
        $this->travel(11)->minutes();

        $real = Mail::getFacadeRoot();
        Mail::shouldReceive('to')->andReturnUsing(fn (User $to) => new class($to->id === $first->user_id)
        {
            public function __construct(private bool $fails) {}

            public function send(): void
            {
                throw_if($this->fails, new \RuntimeException('Alamat ditolak'));
            }
        });
        $this->send();
        $this->assertNull($first->fresh()->emailed_at);
        $this->assertNotNull($second->fresh()->emailed_at);

        Mail::swap($real);
        Mail::fake();
        $this->travel(1)->hours();
        $this->send();
        Mail::assertSentCount(1);

        // Lewat sehari kabarnya sudah basi, jadi tidak dikirim lagi.
        $first->update(['emailed_at' => null]);
        $this->travel(1)->days();
        $this->send();
        Mail::assertSentCount(1);
    }

    public function test_the_mail_escapes_what_people_write_and_links_to_the_notice(): void
    {
        $user = $this->user(Role::Anggota);
        $notice = $this->notice($user, 'Catatan <b>baru</b>', "Baris satu\n<script>alert(1)</script>");
        $mail = new NoticeDigest($user, collect([$notice->fresh()]));

        $mail->assertSeeInHtml('Catatan <b>baru</b>');
        $mail->assertDontSeeInHtml('<script>', false);
        $mail->assertSeeInHtml(url("/notifikasi/$notice->id"));
        $mail->assertSeeInText(url("/notifikasi/$notice->id"));
        $mail->assertSeeInText('Catatan <b>baru</b>');
    }

    public function test_both_commands_are_scheduled(): void
    {
        $times = collect(app(Schedule::class)->events())->mapWithKeys(fn (Event $e) => [last(explode(' ', $e->command)) => $e->expression]);
        $this->assertSame('0 * * * *', $times['pengingat:jalankan']);
        $this->assertSame('*/5 * * * *', $times['notifikasi:email']);
    }
}
