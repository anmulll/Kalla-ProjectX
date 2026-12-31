import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import laravel from 'laravel-vite-plugin';
import { defineConfig } from 'vite';

export default defineConfig({
    plugins: [laravel({ input: ['resources/css/app.css', 'resources/js/app.tsx'], refresh: true }), react(), tailwindcss()],
    // Folder yang tidak berisi sumber tampilan tidak dipantau: ribuan berkasnya membuat server lambat sekali sesudah dinyalakan.
    server: { port: 5183, watch: { ignored: ['**/storage/**', '**/vendor/**', '**/video/**', '**/.*/**'] } },
});
