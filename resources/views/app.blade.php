<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="color-scheme" content="dark light">
    <link rel="icon" href="/favicon.svg" type="image/svg+xml">
    <script>
        // Dipasang sebelum halaman digambar supaya mode warna tidak berkedip.
        (function () {
            var t = localStorage.getItem('tema');
            var dark = t ? t === 'gelap' : matchMedia('(prefers-color-scheme: dark)').matches;
            // Laporan untuk dicetak selalu terang.
            document.documentElement.classList.toggle('dark', dark && !/\/laporan$/.test(location.pathname));
        })();
    </script>
    @viteReactRefresh
    @vite(['resources/css/app.css', 'resources/js/app.tsx'])
    @inertiaHead
</head>
<body>
    @inertia
</body>
</html>
