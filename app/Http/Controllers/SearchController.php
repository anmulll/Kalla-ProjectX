<?php

namespace App\Http\Controllers;

use App\Models\CalendarEvent;
use App\Models\Document;
use App\Models\Project;
use App\Models\Task;
use App\Models\User;
use App\Support\Present;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Relations\Relation;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

/** Pencarian di semua bagian. Hasilnya hanya dari proyek dan acara yang boleh dilihat pengguna. */
class SearchController extends Controller
{
    /** Hasil yang ditampilkan per bagian. */
    private const SHOWN = 10;

    /** JSON untuk kotak perintah (Ctrl+K), halaman untuk yang lain. */
    public function __invoke(Request $request): Response|JsonResponse
    {
        $q = is_string($request->query('q')) ? Str::limit(trim($request->query('q')), 100, '') : '';
        $words = array_slice(preg_split('/\s+/u', $q, -1, PREG_SPLIT_NO_EMPTY), 0, 6);

        $groups = mb_strlen($q) < 2 ? null : $this->find($words, $request->user());

        return $request->wantsJson() ? response()->json(['groups' => $groups]) : Inertia::render('search', ['q' => $q, 'groups' => $groups]);
    }

    /** @return list<array{id: string, label: string, total: int, items: mixed}> */
    private function find(array $words, User $user): array
    {
        $visible = fn (Builder|Relation $p) => $p->visibleTo($user);
        $group = function (string $id, string $label, Builder $query, array $columns, callable $item) use ($words) {
            self::match($query, $words, $columns);

            return ['id' => $id, 'label' => $label, 'total' => (clone $query)->count(), 'items' => $query->limit(self::SHOWN)->get()->map($item)];
        };

        return [
            $group('proyek', 'Proyek', Project::visibleTo($user)->withHealth()->with(['unit', 'manager'])->orderBy('name'), ['name', 'description', 'unit.name', 'manager.name'], fn (Project $p) => [
                'id' => $p->id, 'title' => $p->name, 'note' => "{$p->unit->name}, {$p->manager->name}", 'url' => "/proyek/$p->id",
                'project' => ['status' => $p->status->value, 'condition' => $p->condition(), 'daysLate' => $p->daysLate()],
            ]),
            // Yang belum selesai lebih dulu, lalu yang tenggatnya paling dekat.
            $group('tugas', 'Tugas', Task::whereHas('project', $visible)->with(['project', 'assignee'])->orderByRaw("status = 'selesai'")->orderBy('due_date'), ['title', 'phase', 'description', 'assignee.name'], fn (Task $t) => [
                'id' => $t->id, 'title' => $t->title, 'note' => "{$t->project->name}, {$t->assignee->name}", 'url' => $t->url(), 'task' => $t->status->value,
            ]),
            $group('orang', 'Orang', User::active()->whereHas('projects', $visible)->with(['unit', 'projects' => $visible])->orderBy('name'), ['name', 'unit.name'], fn (User $u) => [
                'id' => $u->id, 'title' => $u->name, 'note' => $u->role->label().($u->unit ? ", {$u->unit->name}" : ''), 'url' => null,
                'projects' => $u->projects->map->only('id', 'name'),
            ]),
            $group('acara', 'Meeting dan acara', CalendarEvent::visibleTo($user)->with('project')->orderByDesc('starts_at'), ['title', 'location', 'minutes', 'decisions'], fn (CalendarEvent $e) => [
                'id' => $e->id, 'title' => $e->title, 'note' => $e->when(),
                // Yang diundang dari luar tim tidak bisa membuka halaman meeting proyeknya.
                'url' => $e->type === 'meeting' && $e->project && $user->can('view', $e->project) ? "/proyek/$e->project_id/meeting/$e->id" : '/kalender?bulan='.$e->starts_at->format('Y-m'),
            ]),
            $group('dokumen', 'Dokumen', Document::whereHas('project', $visible)->with('project')->latest('id'), ['name', 'kind'], fn (Document $d) => [
                'id' => $d->id, 'title' => $d->name, 'note' => "$d->kind, {$d->project->name}", 'url' => Present::documentUrl($d), 'external' => true,
            ]),
        ];
    }

    /** Setiap kata harus ada di salah satu kolom. "unit.name" berarti kolom name di relasi unit. */
    private static function match(Builder $query, array $words, array $columns): void
    {
        foreach ($words as $word) {
            $like = '%'.addcslashes($word, '\\%_').'%';
            $query->where(function (Builder $q) use ($columns, $like) {
                foreach ($columns as $column) {
                    [$relation, $name] = str_contains($column, '.') ? explode('.', $column) : [null, $column];
                    $relation ? $q->orWhereRelation($relation, $name, 'like', $like) : $q->orWhere($q->qualifyColumn($name), 'like', $like);
                }
            });
        }
    }
}
