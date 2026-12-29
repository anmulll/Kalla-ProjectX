<?php

namespace Tests\Feature;

use App\Enums\TaskStatus;
use App\Models\Notice;
use App\Models\Project;
use App\Models\User;
use App\Support\Workload;
use Illuminate\Support\Facades\Cache;
use Inertia\Testing\AssertableInertia as Page;
use Tests\TestCase;

/** Libur nasional. Jumat 25 Desember 2026 Natal, Jumat 1 Januari 2027 Tahun Baru, Senin 8 Maret 2027 Nyepi. */
class HolidayTest extends TestCase
{
    /** Judul pengingat yang ada setelah pemeriksaan pada waktu itu. */
    private function remind(User $user, string $at): array
    {
        $this->travelTo("$at 08:00:00");
        Cache::flush();
        $this->artisan('pengingat:jalankan')->assertSuccessful();

        return Notice::where('user_id', $user->id)->orderBy('id')->pluck('title')->all();
    }

    public function test_the_list_holds_the_official_number_of_days(): void
    {
        $years = array_count_values(array_map(fn (string $d) => substr($d, 0, 4), array_keys(config('holidays'))));
        $this->assertSame([2026 => 17, 2027 => 18], $years);
        foreach (array_keys(config('holidays')) as $day) {
            $this->assertSame($day, date('Y-m-d', strtotime($day)));
        }
    }

    public function test_holidays_carry_no_hours(): void
    {
        $project = $this->project();
        $load = fn (string $from, string $to) => Workload::spread($this->task($project, ['start_date' => $from, 'due_date' => $to, 'hours' => 12, 'status' => TaskStatus::Berjalan]), Workload::days(5));

        $this->assertSame(['2026-12-23', '2026-12-24', '2026-12-28', '2026-12-29', '2026-12-30'], Workload::days(5)->all());
        $this->assertEquals(['2026-12-24' => 6, '2026-12-28' => 6], $load('2026-12-24', '2026-12-28'));
        // Seluruhnya di hari libur: hari kerja berikutnya.
        $this->assertEquals(['2026-12-28' => 12], $load('2026-12-25', '2026-12-25'));
    }

    public function test_reminders_wait_for_the_next_working_day(): void
    {
        $user = $this->task($this->project(), ['title' => 'Rangka', 'start_date' => '2026-12-24', 'due_date' => '2026-12-24', 'status' => TaskStatus::Belum])->assignee;
        Notice::query()->delete();
        $this->assertSame([], $this->remind($user, '2026-12-25'));
        $this->assertSame([], $this->remind($user, '2026-12-26'));
        $this->assertSame(['Overdue: Rangka', 'Weekly digest: 1 task perlu selesai'], $this->remind($user, '2026-12-28'));
    }

    public function test_a_deadline_after_a_long_weekend_is_reminded_before_it(): void
    {
        // Dua hari kerja sebelum Selasa 29 Desember adalah Kamis 24, karena Jumat libur.
        $user = $this->task($this->project(), ['title' => 'Atap', 'due_date' => '2026-12-29', 'status' => TaskStatus::Belum])->assignee;
        $this->assertSame([], $this->remind($user, '2026-12-23'));
        $this->assertSame(['Deadline dekat: Atap'], $this->remind($user, '2026-12-24'));
    }

    public function test_the_weekly_digest_moves_when_monday_is_a_holiday(): void
    {
        $user = $this->task($this->project(), ['start_date' => '2027-03-01', 'due_date' => '2027-03-12', 'status' => TaskStatus::Belum])->assignee;
        $digest = fn (string $at) => count(array_filter($this->remind($user, $at), fn (string $t) => str_starts_with($t, 'Weekly digest')));
        $this->assertSame(0, $digest('2027-03-08'));
        $this->assertSame(1, $digest('2027-03-09'));
        $this->assertSame(1, $digest('2027-03-12'));
    }

    public function test_a_meeting_on_a_holiday_is_still_saved(): void
    {
        $this->actingAs($this->project()->manager)->post('/kalender', [
            'project_id' => Project::sole()->id, 'type' => 'meeting', 'title' => 'Rapat darurat', 'starts_at' => '2027-01-01T09:00', 'ends_at' => '2027-01-01T10:00',
        ])->assertSessionHasNoErrors();
        $this->assertDatabaseHas('events', ['title' => 'Rapat darurat']);
    }

    public function test_every_page_knows_the_holidays(): void
    {
        $this->actingAs($this->project()->manager)->get('/kalender?bulan=2027-01')->assertInertia(fn (Page $p) => $p->where('holidays', config('holidays')));
    }
}
