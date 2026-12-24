@echo off
rem Menjalankan ProjectX dengan OPcache, sekitar tiga kali lebih cepat dari "php artisan serve".
rem Hanya bisa dibuka dari komputer ini.
cd /d "%~dp0public"
echo ProjectX berjalan di http://localhost:8010 (Ctrl+C untuk berhenti)
php -d zend_extension=opcache -d opcache.enable_cli=1 -d opcache.revalidate_freq=0 -S localhost:8010 ../vendor/laravel/framework/src/Illuminate/Foundation/resources/server.php
