<?php

namespace Tests\Feature;

use App\Enums\ProjectStatus;
use App\Enums\Role;
use App\Enums\TaskStatus;
use App\Models\AccountLog;
use App\Models\Notice;
use App\Models\Unit;
use App\Models\User;
use App\Support\DemoData;
use Illuminate\Database\Events\TransactionBeginning;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Hash;
use Inertia\Testing\AssertableInertia as Page;
use Tests\TestCase;

class AccountTest extends TestCase
{
    private User $keeper;

    protected function setUp(): void
    {
        parent::setUp();
        // Izinnya tidak tergantung peran.
        $this->keeper = $this->user(Role::Anggota);
        $this->keeper->forceFill(['manages_accounts' => true])->save();
    }

    private function fields(array $changes = []): array
    {
        return $changes + ['name' => 'Rina Utami', 'email' => 'rina@kalla.test', 'role' => 'anggota', 'unit_id' => $this->unit()->id, 'manages_accounts' => false];
    }

    private function fieldsOf(User $user, array $changes = []): array
    {
        return $changes + ['name' => $user->name, 'email' => $user->email, 'role' => $user->role->value, 'unit_id' => $user->unit_id, 'manages_accounts' => (bool) $user->manages_accounts];
    }

    /** Permintaan berikutnya membaca pengguna dari sesi lagi, seperti di browser. */
    private function nextRequest(): static
    {
        $this->app['auth']->forgetGuards();

        return $this;
    }

    public function test_only_account_managers_reach_the_account_pages(): void
    {
        $other = $this->user(Role::Anggota, $this->unit());
        foreach (Role::cases() as $role) {
            $this->actingAs($this->user($role, $this->unit()));
            foreach (['/akun', '/akun/unit', '/akun/riwayat'] as $url) {
                $this->get($url)->assertForbidden();
            }
            $this->post('/akun', $this->fields())->assertForbidden();
            $this->patch("/akun/$other->id", $this->fieldsOf($other, ['role' => 'kepala_ict']))->assertForbidden();
            $this->post("/akun/$other->id/sandi")->assertForbidden();
            $this->post("/akun/$other->id/nonaktif")->assertForbidden();
            $this->post("/akun/$other->id/aktif")->assertForbidden();
            $this->post('/akun/unit', ['name' => 'Baru', 'sector' => 'Energi'])->assertForbidden();
            $this->get('/proyek')->assertInertia(fn (Page $page) => $page->where('user.managesAccounts', false));
        }
        $this->actingAs($this->keeper);
        foreach (['/akun', '/akun/unit', '/akun/riwayat'] as $url) {
            $this->get($url)->assertOk();
        }
        $this->get('/akun')->assertInertia(fn (Page $page) => $page->where('user.managesAccounts', true));
    }

    public function test_a_new_account_gets_a_temporary_password_and_must_replace_it(): void
    {
        $issued = $this->actingAs($this->keeper)->postJson('/akun', $this->fields(['email' => ' Rina@Kalla.test ']))->assertOk();
        $rina = User::where('email', 'rina@kalla.test')->sole();
        $this->assertSame([Role::Anggota, null, false], [$rina->role, $rina->unit_id, $rina->manages_accounts]);
        $this->assertSame('rina@kalla.test', $issued['email']);
        $this->assertTrue(Hash::check($issued['password'], $rina->password));

        $this->post('/keluar');
        $this->nextRequest()->post('/masuk', ['email' => 'rina@kalla.test', 'password' => $issued['password']])->assertRedirect('/');
        $this->nextRequest()->get('/')->assertRedirect('/kata-sandi');
        $this->get('/kata-sandi')->assertOk();
        $this->put('/kata-sandi', ['password' => $issued['password'], 'password_confirmation' => $issued['password']])->assertSessionHasErrors('password');
        $this->put('/kata-sandi', ['password' => 'rahasia2027', 'password_confirmation' => 'rahasia2027'])->assertSessionHasNoErrors()->assertRedirect('/');
        $this->nextRequest()->get('/')->assertOk();
        $this->get('/kata-sandi')->assertRedirect('/');
    }

    public function test_account_fields_are_checked(): void
    {
        $this->actingAs($this->keeper);
        $this->post('/akun', $this->fields(['email' => $this->keeper->email]))->assertSessionHasErrors('email');
        $this->post('/akun', $this->fields(['role' => 'pengguna', 'unit_id' => null]))->assertSessionHasErrors('unit_id');
        $this->post('/akun', $this->fields(['role' => 'raja']))->assertSessionHasErrors('role');
        // Hanya Pengguna yang terikat unit.
        $this->post('/akun', $this->fields(['role' => 'pengguna']))->assertSessionHasNoErrors();
        $rina = User::where('email', 'rina@kalla.test')->sole();
        $this->assertSame($this->unit()->id, $rina->unit_id);
        $this->patch("/akun/$rina->id", $this->fieldsOf($rina, ['role' => 'manajer']))->assertSessionHasNoErrors();
        $this->assertNull($rina->fresh()->unit_id);
    }

    public function test_someone_who_still_holds_work_cannot_be_disabled_or_change_role(): void
    {
        $project = $this->project();
        $task = $this->task($project);
        $member = $task->assignee;
        $risk = $project->risks()->create(['title' => 'Hujan', 'likelihood' => 2, 'impact' => 2, 'owner_id' => $member->id, 'mitigation' => 'Terpal']);
        $this->actingAs($this->keeper);

        $this->get('/akun')->assertInertia(fn (Page $page) => $page->where('people', fn ($people) => collect($people)->firstWhere('id', $member->id)['held'] === ['projects' => [], 'tasks' => 1, 'risks' => 1]
            && collect($people)->firstWhere('id', $project->manager_id)['held'] === ['projects' => ['Gudang'], 'tasks' => 0, 'risks' => 0]));

        $this->post("/akun/$member->id/nonaktif")->assertSessionHasErrors(['account' => "$member->name masih memegang 1 task dan 1 risk. Reassign lebih dulu."]);
        $this->patch("/akun/$member->id", $this->fieldsOf($member, ['role' => 'manajer']))->assertSessionHasErrors('role');
        $this->post("/akun/$project->manager_id/nonaktif")->assertSessionHasErrors(['account' => "{$project->manager->name} masih memegang project Gudang. Reassign lebih dulu."]);
        $task->update(['status' => TaskStatus::Selesai]);
        $risk->update(['status' => 'ditutup']);
        $this->post("/akun/$member->id/nonaktif")->assertSessionHasNoErrors();
        // Proyek yang sudah selesai tidak menahan siapa pun.
        $project->update(['status' => ProjectStatus::Selesai]);
        $this->post("/akun/$project->manager_id/nonaktif")->assertSessionHasNoErrors();
        $this->assertSame(2, User::whereNotNull('disabled_at')->count());
    }

    public function test_a_disabled_account_is_signed_out_everywhere_and_can_return(): void
    {
        $member = $this->user(Role::Anggota, $this->unit());
        $this->post('/masuk', ['email' => $member->email, 'password' => 'password'])->assertRedirect('/');
        $this->nextRequest()->get('/')->assertOk();
        $member->forceFill(['disabled_at' => now()])->save();

        $this->nextRequest()->getJson('/denyut')->assertUnauthorized();
        $this->nextRequest()->get('/')->assertRedirect('/masuk');
        $this->nextRequest()->post('/masuk', ['email' => $member->email, 'password' => 'password'])->assertSessionHasErrors(['email' => 'Akun ini dinonaktifkan. Hubungi admin akun.']);
        // Tanpa kata sandi yang benar, status akunnya tidak dibocorkan.
        $this->post('/masuk', ['email' => $member->email, 'password' => 'salah'])->assertSessionHasErrors(['email' => 'Email atau password salah.']);
        $this->assertGuest();

        $this->actingAs($this->keeper)->post("/akun/$member->id/aktif")->assertSessionHasNoErrors();
        $this->post('/keluar');
        $this->nextRequest()->post('/masuk', ['email' => $member->email, 'password' => 'password'])->assertRedirect('/');
    }

    public function test_a_disabled_account_leaves_the_pickers_and_gets_no_notices(): void
    {
        $project = $this->project();
        $gone = $this->task($project, ['status' => TaskStatus::Selesai])->assignee;
        $idle = $this->user(Role::Manajer, $this->unit());
        $head = $this->user(Role::KepalaIct, $this->unit());
        User::whereKey([$gone->id, $idle->id])->update(['disabled_at' => now()]);
        $lists = fn (string $key, int $id) => fn (Page $page) => $page->where($key, fn ($list) => ! collect($list)->contains('id', $id));

        $this->actingAs($project->manager);
        $this->get("/proyek/$project->id/tim")->assertInertia($lists('candidates', $idle->id))->assertInertia($lists('project.team', $gone->id));
        $this->get('/kalender')->assertInertia($lists('people', $gone->id));
        $this->get('/cari?q='.urlencode($gone->name))->assertDontSee('"id":'.$gone->id.',"title":'.json_encode($gone->name), false);
        $this->post("/proyek/$project->id/tim", ['user_id' => $idle->id])->assertSessionHasErrors('user_id');
        $dates = ['phase' => 'Akhir', 'title' => 'Serah terima', 'start_date' => '2026-12-20', 'due_date' => '2026-12-30'];
        $this->post("/tugas/proyek/$project->id", $dates + ['assignee_id' => $gone->id])->assertSessionHasErrors('assignee_id');
        $this->post("/proyek/$project->id/risiko", ['title' => 'Hujan', 'likelihood' => 2, 'impact' => 2, 'mitigation' => 'Terpal', 'owner_id' => $gone->id])->assertSessionHasErrors('owner_id');

        $this->actingAs($head)->get('/proyek')->assertInertia($lists('managers', $idle->id));
        $this->patch("/proyek/$project->id/manajer", ['manager_id' => $idle->id])->assertSessionHasErrors('manager_id');

        Notice::send([$gone, $head], $project->manager, 'tugas', 'Kabar', null, '/');
        $this->assertSame([$head->id], Notice::pluck('user_id')->all());
        // Namanya tetap terbaca di tugas lamanya.
        $this->get("/tugas/proyek/$project->id")->assertSee(e($gone->name), false);
    }

    public function test_managers_cannot_lock_themselves_out(): void
    {
        $this->actingAs($this->keeper);
        $this->post("/akun/{$this->keeper->id}/nonaktif")->assertForbidden();
        $this->post("/akun/{$this->keeper->id}/sandi")->assertForbidden();
        $this->patch("/akun/{$this->keeper->id}", $this->fieldsOf($this->keeper, ['name' => 'Nama Baru', 'role' => 'kepala_ict', 'manages_accounts' => false]))->assertSessionHasNoErrors();
        $this->keeper->refresh();
        $this->assertSame(['Nama Baru', Role::Anggota, true], [$this->keeper->name, $this->keeper->role, $this->keeper->manages_accounts]);
    }

    public function test_one_active_head_always_remains(): void
    {
        [$first, $second] = [$this->user(Role::KepalaIct), $this->user(Role::KepalaIct)];
        $first->forceFill(['manages_accounts' => true])->save();
        // Dua Kepala ICT saling menonaktifkan bersamaan: yang lain menang tepat sebelum penulisan ini.
        Event::listen(TransactionBeginning::class, fn () => DB::table('users')->where('id', $first->id)->update(['disabled_at' => now()]));
        $this->actingAs($first);
        $this->post("/akun/$second->id/nonaktif")->assertSessionHasErrors(['account' => 'Harus ada minimal satu Kepala ICT yang aktif.']);
        $this->patch("/akun/$second->id", $this->fieldsOf($second, ['role' => 'manajer']))->assertSessionHasErrors('role');
        $this->assertNull($second->fresh()->disabled_at);
        $this->assertSame(Role::KepalaIct, $second->fresh()->role);
    }

    public function test_leaving_project_roles_leaves_open_teams(): void
    {
        [$open, $done] = [$this->project(), $this->project(['name' => 'Lama', 'status' => ProjectStatus::Selesai])];
        $member = $this->user(Role::Anggota, $this->unit());
        $open->members()->attach($member);
        $done->members()->attach($member);

        $this->keeper->forceFill(['role' => Role::KepalaIct, 'unit_id' => null])->save();
        $this->actingAs($this->keeper)->patch("/akun/$member->id", $this->fieldsOf($member, ['role' => 'kepala_ict']))->assertSessionHasNoErrors();

        $this->assertSame([$done->id], $member->projects()->pluck('projects.id')->all());
        $this->assertDatabaseHas('project_logs', ['project_id' => $open->id, 'text' => "mengeluarkan $member->name dari tim"]);
    }

    public function test_a_reset_password_signs_out_other_devices(): void
    {
        $member = $this->user(Role::Anggota, $this->unit());
        $this->post('/masuk', ['email' => $member->email, 'password' => 'password']);
        $this->nextRequest()->get('/')->assertOk();
        $member->issuePassword();
        $member->save();
        $this->nextRequest()->get('/')->assertRedirect('/masuk');

        $issued = $this->nextRequest()->actingAs($this->keeper)->postJson("/akun/$member->id/sandi")->assertOk();
        $this->assertTrue(Hash::check($issued['password'], $member->fresh()->password));
        $this->assertTrue($member->fresh()->must_change_password);
    }

    public function test_every_change_is_recorded_without_passwords(): void
    {
        $this->actingAs($this->keeper);
        $issued = $this->postJson('/akun', $this->fields())->assertOk();
        $rina = User::where('email', 'rina@kalla.test')->sole();
        $this->patch("/akun/$rina->id", $this->fieldsOf($rina, ['role' => 'manajer', 'manages_accounts' => true]));
        $this->patch("/akun/$rina->id", $this->fieldsOf($rina->fresh()));
        $this->post("/akun/$rina->id/sandi");
        $this->post("/akun/$rina->id/nonaktif");
        $this->post("/akun/$rina->id/aktif");

        $this->assertSame([
            ['menambahkan akun Rina Utami', 'rina@kalla.test, Member'],
            ['mengubah akun Rina Utami', "Role Member menjadi Project Manager\nDijadikan admin akun"],
            ['generate password sementara untuk Rina Utami', null],
            ['menonaktifkan akun Rina Utami', null],
            ['mengaktifkan lagi akun Rina Utami', null],
        ], AccountLog::orderBy('id')->get()->map(fn (AccountLog $l) => [$l->text, $l->detail])->all());
        $this->assertSame([$this->keeper->id], AccountLog::distinct()->pluck('user_id')->all());
        $this->get('/akun/riwayat')->assertInertia(fn (Page $page) => $page->has('logs', 5)->where('logs.0.text', 'mengaktifkan lagi akun Rina Utami'))->assertDontSee($issued['password']);
    }

    public function test_units_can_be_managed_and_used_units_stay(): void
    {
        $this->actingAs($this->keeper);
        $this->post('/akun/unit', ['name' => 'Kalla Baru', 'sector' => 'Energi'])->assertSessionHasNoErrors();
        $this->post('/akun/unit', ['name' => 'Kalla Baru', 'sector' => 'Energi'])->assertSessionHasErrors('name');
        $unit = Unit::where('name', 'Kalla Baru')->sole();
        $this->patch("/akun/unit/$unit->id", ['name' => 'Kalla Surya', 'sector' => 'Energi'])->assertSessionHasNoErrors();
        $this->assertSame('Kalla Surya', $unit->fresh()->name);

        $member = $this->user(Role::Pengguna, $unit);
        $this->delete("/akun/unit/$unit->id")->assertSessionHasErrors(['unit' => 'Kalla Surya masih dipakai 1 akun.']);
        $member->delete();
        $project = $this->project(['unit_id' => $unit->id]);
        $this->delete("/akun/unit/$unit->id")->assertSessionHasErrors(['unit' => 'Kalla Surya masih dipakai 1 project.']);
        $project->delete();
        $this->delete("/akun/unit/$unit->id")->assertSessionHasNoErrors();
        $this->assertModelMissing($unit);
        $this->assertSame(['menambahkan unit Kalla Baru', 'mengubah unit Kalla Baru', 'menghapus unit Kalla Surya'], AccountLog::orderBy('id')->pluck('text')->all());
    }

    public function test_the_first_account_comes_from_a_command(): void
    {
        $this->artisan('akun:pengelola', ['email' => 'ict@kalla.test'])->assertFailed();
        $this->artisan('akun:pengelola', ['email' => 'ICT@kalla.test', '--nama' => 'Tim ICT', '--peran' => 'pengguna'])->assertFailed();
        $this->artisan('akun:pengelola', ['email' => 'ICT@kalla.test', '--nama' => 'Tim ICT'])->expectsOutputToContain('Password sementara')->assertSuccessful();
        $first = User::where('email', 'ict@kalla.test')->sole();
        $this->assertSame([Role::KepalaIct, true, true], [$first->role, $first->manages_accounts, $first->must_change_password]);

        // Akun yang sudah ada hanya diberi izin. Kata sandinya tetap, kecuali diminta.
        $member = $this->user(Role::Anggota, $this->unit());
        $member->forceFill(['disabled_at' => now()])->save();
        $this->artisan('akun:pengelola', ['email' => $member->email])->assertSuccessful();
        $member->refresh();
        $this->assertTrue($member->manages_accounts && ! $member->disabled_at && Hash::check('password', $member->password));
        $this->artisan('akun:pengelola', ['email' => $member->email, '--sandi' => true])->expectsOutputToContain('Password sementara')->assertSuccessful();
        $this->assertFalse(Hash::check('password', $member->fresh()->password));
    }

    public function test_resetting_the_demo_restores_the_sample_accounts(): void
    {
        config(['projectx.demo' => true]);
        DemoData::seed();
        $this->assertSame(['rendi@projectx.test'], User::where('manages_accounts', true)->whereKeyNot($this->keeper->id)->pluck('email')->all());
        $rahmat = User::where('email', 'rahmat@projectx.test')->sole();
        $password = $rahmat->password;
        $rahmat->forceFill(['role' => Role::Pengguna, 'unit_id' => $this->unit()->id, 'disabled_at' => now()])->save();
        $this->post('/demo/masuk', ['email' => $rahmat->email])->assertNotFound();
        $this->get('/masuk')->assertInertia(fn (Page $page) => $page->where('accounts', fn ($list) => ! collect($list)->contains('email', $rahmat->email)));

        // Awalan emailnya sama dengan akun contoh, tetapi orangnya lain.
        $namesake = User::factory()->create(['email' => 'rahmat@kalla.test', 'role' => Role::Pengguna]);
        $former = User::factory()->create(['email' => 'nurhayati@projectx.test', 'role' => Role::Anggota]);
        DemoData::reset();
        $this->assertModelMissing($former);
        $rahmat->refresh();
        $this->assertFalse($namesake->managed()->exists());
        $this->assertTrue($rahmat->managed()->exists());
        $this->assertSame([Role::Manajer, null, null, $password], [$rahmat->role, $rahmat->unit_id, $rahmat->disabled_at, $rahmat->password]);
        $this->assertModelExists($this->keeper);
    }

    public function test_only_the_head_of_ict_hands_out_or_takes_over_that_role(): void
    {
        $head = $this->user(Role::KepalaIct);
        $member = $this->user(Role::Anggota);
        $this->user(Role::KepalaIct);
        $this->actingAs($this->keeper);

        // Admin akun biasa tidak bisa membuat, mengangkat, menurunkan, atau mengambil alih Kepala ICT.
        $this->postJson('/akun', $this->fields(['role' => 'kepala_ict']))->assertJsonValidationErrors('role');
        $this->patch("/akun/$member->id", $this->fieldsOf($member, ['role' => 'kepala_ict']))->assertSessionHasErrors('role');
        $this->patch("/akun/$head->id", $this->fieldsOf($head, ['role' => 'anggota']))->assertForbidden();
        $this->postJson("/akun/$head->id/sandi")->assertForbidden();
        $this->assertNull(User::where('email', 'rina@kalla.test')->first());
        $this->assertSame([Role::Anggota, Role::KepalaIct], [$member->fresh()->role, $head->fresh()->role]);
        $this->assertTrue(Hash::check('password', $head->fresh()->password));

        $boss = $this->user(Role::KepalaIct);
        $boss->forceFill(['manages_accounts' => true])->save();
        $this->actingAs($boss);
        $this->patch("/akun/$member->id", $this->fieldsOf($member, ['role' => 'kepala_ict']))->assertSessionHasNoErrors();
        $this->postJson("/akun/$head->id/sandi")->assertOk();
    }

    public function test_only_a_head_changes_a_head_account(): void
    {
        [$head, $disabled] = [$this->user(Role::KepalaIct), $this->user(Role::KepalaIct)];
        $this->user(Role::KepalaIct);
        $disabled->forceFill(['disabled_at' => now()])->save();
        $this->actingAs($this->keeper);
        // Email menentukan ke mana notifikasinya dikirim, jadi menggantinya sama dengan membaca isi proyeknya.
        $this->patch("/akun/$head->id", $this->fieldsOf($head, ['email' => 'admin.punya@kalla.test']))->assertForbidden();
        $this->post("/akun/$head->id/nonaktif")->assertForbidden();
        $this->post("/akun/$head->id/sandi")->assertForbidden();
        $this->post("/akun/$disabled->id/aktif")->assertForbidden();
        $this->assertSame([$head->email, null], [$head->fresh()->email, $head->fresh()->disabled_at]);
        $this->assertNotNull($disabled->fresh()->disabled_at);

        $head->forceFill(['manages_accounts' => true])->save();
        $this->actingAs($head);
        $this->post("/akun/$disabled->id/aktif")->assertSessionHasNoErrors();
        $this->patch("/akun/$disabled->id", $this->fieldsOf($disabled, ['name' => 'Nama Baru']))->assertSessionHasNoErrors();
        $this->post("/akun/$disabled->id/nonaktif")->assertSessionHasNoErrors();
    }
}
