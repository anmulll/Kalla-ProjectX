import { usePage, useRemember } from '@inertiajs/react';

type InUnit = { unit: string | null; sector: string | null };

/** Saringan unit, dikelompokkan per sektor. Nilai awalnya dari ?unit= supaya terbawa saat berpindah layar, lalu diingat saat pengguna menekan Kembali. */
export function useUnitFilter(items: InUnit[]) {
    const { url } = usePage();
    const [value, setValue] = useRemember(new URLSearchParams(url.split('?')[1]).get('unit') ?? '', 'unit');

    const sectors = new Map<string, Set<string>>();
    for (const { unit, sector } of items) {
        if (unit && sector) sectors.set(sector, (sectors.get(sector) ?? new Set()).add(unit));
    }
    const groups = [...sectors].map(([sector, units]) => [sector, [...units].sort()] as const).sort(([a], [b]) => a.localeCompare(b));
    const options = groups.flatMap(([sector, units]) => [`sektor:${sector}`, ...units]);
    // Pilihan yang sudah tidak ada datanya dianggap "Semua unit", bukan daftar kosong.
    const active = options.includes(value) ? value : '';

    return {
        value: active,
        label: active.replace('sektor:', 'Sektor '),
        set: setValue,
        clear: () => setValue(''),
        matches: (item: InUnit) => !active || item.unit === active || `sektor:${item.sector}` === active,
        control: options.length > 2 && (
            <select aria-label="Saring menurut unit" className="control w-60! max-w-full" value={active} onChange={(e) => setValue(e.target.value)}>
                <option value="">Tampilkan semua</option>
                {groups.map(([sector, units]) => (
                    <optgroup key={sector} label={sector}>
                        {units.length > 1 && <option value={`sektor:${sector}`}>Semua {sector}</option>}
                        {units.map((unit) => (
                            <option key={unit}>{unit}</option>
                        ))}
                    </optgroup>
                ))}
            </select>
        ),
    };
}
