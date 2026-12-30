<?php

namespace Tests\Feature;

use App\Providers\AppServiceProvider;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use Tests\TestCase;

/** Pengaturan yang menentukan keamanan saat aplikasi dipasang di server. */
class ServerTest extends TestCase
{
    public function test_the_session_cookie_is_secure_in_production(): void
    {
        $before = $_SERVER['APP_ENV'] ?? null;
        foreach (['production' => true, 'local' => false] as $environment => $secure) {
            $_SERVER['APP_ENV'] = $environment;
            $this->assertSame($secure, (require config_path('session.php'))['secure'], $environment);
        }
        $_SERVER['APP_ENV'] = $before;
    }

    public function test_the_visitor_address_is_read_only_from_a_listed_proxy(): void
    {
        config(['projectx.trusted_proxies' => '10.0.0.1']);
        (new AppServiceProvider($this->app))->boot();
        Route::get('/uji-alamat', fn (Request $request) => $request->ip());
        $from = fn (string $address) => $this->call('GET', '/uji-alamat', server: ['REMOTE_ADDR' => $address, 'HTTP_X_FORWARDED_FOR' => '203.0.113.9'])->getContent();

        $this->assertSame('203.0.113.9', $from('10.0.0.1'));
        $this->assertSame('10.0.0.2', $from('10.0.0.2'));
    }
}
