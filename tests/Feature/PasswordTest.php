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
        $this->assertSame(['mengganti password-nya sendiri'], AccountLog::pluck('text')->all());
    }

    public function test_the_current_password_cannot_be_guessed_without_limit(): void
    {
        $user = $this->user(Role::Anggota, $this->unit());
        $try = fn (string $current) => $this->actingAs($user)->put('/kata-sandi', ['current_password' => $current, 'password' => 'rahasia2027', 'password_confirmation' => 'rahasia2027']);
        for ($i = 0; $i < 5; $i++) {
            $try("salah$i")->assertSessionHasErrors(['current_password']);
        }
        $try('password')->assertSessionHasErrors('current_password');
        $this->assertTrue(Hash::check('password', $user->fresh()->password));

        $this->travel(61)->seconds();
        $try('password')->assertSessionHasNoErrors();
    }

    public function test_guessing_one_account_from_many_addresses_is_stopped(): void
    {
        $user = $this->user(Role::Anggota, $this->unit());
        $other = $this->user(Role::Anggota, $this->unit());
        $try = function (string $address, string $email, string $password) {
            $this->serverVariables = ['REMOTE_ADDR' => $address];
            $this->app['auth']->forgetGuards();

            return $this->post('/masuk', ['email' => $email, 'password' => $password]);
        };
        for ($i = 0; $i < 20; $i++) {
            $try('10.0.1.'.$i, $i % 2 ? strtoupper($user->email) : $user->email, 'salah')->assertSessionHasErrors('email');
        }
        $try('10.0.2.1', $user->email, 'password')->assertSessionHasErrors('email');
        $this->assertGuest();
        $try('10.0.2.1', $other->email, 'password')->assertSessionHasNoErrors();

        $this->travel(11)->minutes();
        $try('10.0.2.2', $user->email, 'password')->assertSessionHasNoErrors();
    }
}
