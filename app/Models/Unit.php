<?php

namespace App\Models;

use App\Enums\Role;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Unit extends Model
{
    protected $guarded = [];

    public function heads(): HasMany
    {
        return $this->users()->active()->where('role', Role::KepalaUnit);
    }

    public function users(): HasMany
    {
        return $this->hasMany(User::class);
    }

    public function projects(): HasMany
    {
        return $this->hasMany(Project::class);
    }

    public function templates(): HasMany
    {
        return $this->hasMany(ProjectTemplate::class);
    }
}
