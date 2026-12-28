<?php

namespace Tests\Feature;

use App\Enums\Role;
use App\Models\AccountLog;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class PasswordTest extends TestCase
{
    public function test_people_change_their_own_password(): void
    {
        $user = $this->user(Role::Anggota, $this->unit());
        $new = ['password' => 'rahasia2027', 'password_confirmation' => 'rahasia2027'];
        $this->post('/masuk', ['email' => $user->email, 'password' => 'password']);

        $this->put('/kata-sandi', $new)->assertSessionHasErrors('current_password');
        $this->put('/kata-sandi', $new + ['current_password' => 'salah'])->assertSessionHasErrors('current_password');
        foreach (['pendek1', 'tanpaangka', '1234567890'] as $weak) {
            $this->put('/kata-sandi', ['current_password' => 'password', 'password' => $weak, 'password_confirmation' => $weak])->assertSessionHasErrors('password');
        }
        $this->put('/kata-sandi', ['password_confirmation' => 'lain2027'] + $new + ['current_password' => 'password'])->assertSessionHasErrors('password');
        $this->assertTrue(Hash::check('password', $user->fresh()->password));

        $this->put('/kata-sandi', $new + ['current_password' => 'password'])->assertSessionHasNoErrors();
        $this->assertTrue(Hash::check('rahasia2027', $user->fresh()->password));
        // Perangkat yang dipakai mengganti tetap masuk.
        $this->app['auth']->forgetGuards();
        $this->get('/')->assertOk();
        $this->assertSame(['mengganti kata sandinya sendiri'], AccountLog::pluck('text')->all());
    }
}
