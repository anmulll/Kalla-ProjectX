<?php

namespace Tests\Feature;

use App\Enums\Role;
use App\Support\Github;
use Illuminate\Support\Facades\Http;
use Inertia\Testing\AssertableInertia as Page;
use Tests\TestCase;

class GithubTest extends TestCase
{
    private function fakeGithub(): void
    {
        config(['cache.stores.array.serialize' => true]);
        Http::preventStrayRequests();
        Http::fake([
            'api.github.com/repos/kalla/gudang/commits*' => Http::response([[
                'sha' => 'abcdef1234', 'html_url' => 'https://github.com/x', 'author' => ['login' => 'irfan'],
                'commit' => ['message' => "Tambah pemindai\n\nrincian", 'author' => ['name' => 'Irfan', 'date' => now()->toIso8601String()]],
            ]]),
            'api.github.com/repos/kalla/gudang/pulls*' => Http::response([]),
            'api.github.com/repos/kalla/gudang/releases*' => Http::response([]),
            'api.github.com/repos/kalla/gudang' => Http::response(['full_name' => 'kalla/gudang', 'html_url' => 'https://github.com/kalla/gudang', 'private' => true]),
            '*' => Http::response([], 404),
        ]);
    }

    public function test_the_manager_links_a_repo_and_ict_sees_its_activity(): void
    {
        $this->fakeGithub();
        $manager = $this->user(Role::Manajer);
        $project = $this->project(['manager_id' => $manager->id]);

        $this->actingAs($manager)->patch("/proyek/{$project->id}/repo", ['repo' => 'https://github.com/kalla/gudang.git'])->assertSessionHasNoErrors();
        $this->assertSame('kalla/gudang', $project->fresh()->github_repo);

        // Dibuka dua kali: yang kedua dibaca dari cache.
        $this->actingAs($manager)->get("/proyek/{$project->id}")->assertInertia(fn (Page $page) => $page->loadDeferredProps(fn (Page $reload) => $reload->where('github.commits', 1)));
        $this->assertSame(1, Github::activity('kalla/gudang')['days']->{today()->toDateString()});

        $this->actingAs($this->user(Role::KepalaIct))->get("/proyek/{$project->id}")->assertInertia(fn (Page $page) => $page
            ->where('repo', 'kalla/gudang')
            ->loadDeferredProps(fn (Page $reload) => $reload
                ->where('github.commits', 1)
                ->where('github.recent.0.message', 'Tambah pemindai')
                ->where('github.authors.0.name', 'irfan')
                ->where('github.release', null)));
    }

    public function test_unit_users_receive_nothing_about_the_repo(): void
    {
        config(['cache.stores.array.serialize' => true]);
        Http::preventStrayRequests();
        $project = $this->project();
        $project->update(['github_repo' => 'kalla/gudang']);
        $viewer = $this->user(Role::Pengguna);

        $this->actingAs($viewer)->get("/proyek/{$project->id}")->assertOk()
            ->assertInertia(fn (Page $page) => $page->missing('repo')->missing('github')->missing('canLinkRepo'))
            ->assertDontSee('kalla/gudang');
        $this->actingAs($viewer)->patch("/proyek/{$project->id}/repo", ['repo' => 'a/b'])->assertForbidden();
    }

    public function test_only_github_repo_names_are_accepted_and_errors_are_explained(): void
    {
        $this->fakeGithub();
        $manager = $this->user(Role::Manajer);
        $project = $this->project(['manager_id' => $manager->id]);

        foreach (['https://evil.test/a/b', 'kalla/..', 'kalla/gudang/issues', 'kalla'] as $bad) {
            $this->actingAs($manager)->patch("/proyek/{$project->id}/repo", ['repo' => $bad])->assertSessionHasErrors('repo');
        }

        $project->update(['github_repo' => 'kalla/tidakada']);
        $this->actingAs($manager)->get("/proyek/{$project->id}")->assertInertia(fn (Page $page) => $page
            ->loadDeferredProps(fn (Page $reload) => $reload->where('github.error', 'Repo tidak ditemukan, atau token tidak punya akses ke repo ini.')));
    }

    public function test_the_server_token_only_goes_to_allowed_owners(): void
    {
        config(['services.github.token' => 'rahasia', 'services.github.allowed' => 'Kalla, orang/satu-repo']);
        Http::preventStrayRequests();
        Http::fake(['*' => Http::response([], 404)]);

        foreach (['kalla/gudang', 'orang/satu-repo', 'orang/lain', 'kalla-lain/gudang'] as $repo) {
            Github::activity($repo);
        }
        $withToken = Http::recorded()->filter(fn (array $pair) => $pair[0]->hasHeader('Authorization'))->map(fn (array $pair) => $pair[0]->url())->values()->all();

        $this->assertSame(['https://api.github.com/repos/kalla/gudang', 'https://api.github.com/repos/orang/satu-repo'], $withToken);
        // Yang lain tetap diminta tanpa token, jadi repo publik tetap terbaca.
        Http::assertSentCount(4);
    }
}
