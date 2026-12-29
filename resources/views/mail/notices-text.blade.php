Halo {!! $user->name !!}, ini yang belum Anda baca di ProjectX.

@foreach ($shown as $notice)
- {!! $notice->title !!}
@if ($notice->body)
  {!! Str::limit(str_replace("\n", ' ', $notice->body), 300) !!}
@endif
  {!! url("/notifikasi/$notice->id") !!}

@endforeach
@if ($rest)
Masih ada {{ $rest }} notifikasi lainnya.

@endif
Semua notifikasi: {!! url('/notifikasi') !!}
Matikan email ini di Settings: {!! url('/pengaturan') !!}
