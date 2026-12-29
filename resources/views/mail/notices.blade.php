{{-- Warna dari KALLA Design System, ditulis langsung karena aplikasi email tidak mengenal token CSS. --}}
<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="color-scheme" content="light">
</head>
<body style="margin:0;padding:0;background:#f4f5f6;font-family:Inter,'Segoe UI',Arial,sans-serif;color:#121614;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f5f6;">
    <tr>
        <td align="center" style="padding:32px 16px;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #d5dbd7;border-radius:16px;">
                <tr>
                    <td style="padding:28px 28px 20px;">
                        <p style="margin:0;font-size:16px;line-height:24px;font-weight:700;color:#008542;">Kalla ProjectX</p>
                        <h1 style="margin:16px 0 0;font-size:20px;line-height:28px;font-weight:600;">{{ $notices->count() === 1 ? 'Ada 1 notifikasi' : "Ada {$notices->count()} notifikasi" }} untuk Anda</h1>
                        <p style="margin:4px 0 0;font-size:14px;line-height:20px;color:#585f5a;">Halo {{ $user->name }}, ini yang belum Anda baca di ProjectX.</p>
                    </td>
                </tr>
                @foreach ($shown as $notice)
                <tr>
                    <td style="padding:14px 28px;border-top:1px solid #e2e9e4;">
                        <a href="{{ url("/notifikasi/$notice->id") }}" style="font-size:14px;line-height:20px;font-weight:600;color:#006430;text-decoration:underline;">{{ $notice->title }}</a>
                        @if ($notice->body)
                        <p style="margin:4px 0 0;font-size:13px;line-height:19px;color:#424844;">{!! nl2br(e(Str::limit($notice->body, 300))) !!}</p>
                        @endif
                        <p style="margin:4px 0 0;font-size:12px;line-height:16px;color:#585f5a;">{{ $notice->created_at->translatedFormat('j M Y, H.i') }}</p>
                    </td>
                </tr>
                @endforeach
                <tr>
                    <td style="padding:20px 28px 28px;border-top:1px solid #e2e9e4;">
                        @if ($rest)
                        <p style="margin:0 0 16px;font-size:13px;line-height:19px;color:#424844;">Masih ada {{ $rest }} notifikasi lainnya.</p>
                        @endif
                        <a href="{{ url('/notifikasi') }}" style="display:inline-block;padding:10px 18px;border-radius:8px;background:#008542;font-size:14px;line-height:20px;font-weight:600;color:#ffffff;text-decoration:none;">Buka Notifikasi</a>
                    </td>
                </tr>
            </table>
            <p style="max-width:560px;margin:16px auto 0;font-size:12px;line-height:18px;color:#585f5a;">Email ini bisa dimatikan di <a href="{{ url('/pengaturan') }}" style="color:#006430;">Settings</a>.</p>
        </td>
    </tr>
</table>
</body>
</html>
