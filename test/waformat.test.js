// Unit test: formatter WhatsApp live-vps, tanpa socket.
// Kasus diambil dari src/utils/test_waFormat.js yang sudah ada di repo,
// dipindah ke sini supaya dijalankan oleh npm test (node --test).
const test = require('node:test');
const assert = require('node:assert/strict');
const { formatWhatsAppText: f, splitWhatsAppMessage, MAX_WA_LEN } = require('../src/utils/waFormat');

test('angka Rp diformat, angka di tanggal dan versi tidak diubah', () => {
    assert.equal(f('Harganya Rp 250000, dan total 1500000.'), 'Harganya Rp 250.000, dan total 1.500.000.');
    assert.equal(
        f('Nilai 1234,5 dan versi 10.0.26300 IP 192.0.2.1 tanggal 2026-11-09 jam 07:30'),
        'Nilai 1234,5 dan versi 10.0.26300 IP 192.0.2.1 tanggal 2026-11-09 jam 07:30'
    );
});

test('bold markdown jadi *tebal* WhatsApp', () => {
    assert.equal(f('**Tugas** penting\n## Jadwal Kuliah'), '*Tugas* penting\n\n*Jadwal Kuliah*');
});

test('LaTeX jadi Unicode', () => {
    assert.equal(f('Hitung $\\frac{1}{x}$ dan $\\int f(x) dx$ di $\\mathbb{R}$'), 'Hitung (1)/(x) dan ∫ f(x) dx di ℝ');
});

test('isi blok kode tidak diubah, tag bahasa dihapus', () => {
    const code = f('```c\nint x = 1500000;\nif (a | b) { }\n```');
    assert.ok(code.includes('1500000'));
    assert.ok(code.includes('a | b'));
    assert.ok(code.startsWith('```\nint'));
    const cobol = f('```cobol\nIDENTIFICATION DIVISION.\n```');
    assert.ok(cobol.startsWith('```\nIDENTIFICATION'), cobol);
});

test('teks kosong menghasilkan string kosong', () => {
    assert.equal(f(''), '');
    assert.equal(f(null), '');
});

test('tabel utuh jadi monospace, kolom lurus', () => {
    const table = f('| p | q | p ∧ q |\n|---|---|---|\n| T | T | T |\n| T | F | F |');
    assert.ok(table.startsWith('```\n'), table);
    assert.ok(table.includes('p ∧ q'), table);
    assert.ok(!table.includes('|---|---|'), 'separator markdown harus jadi garis monospace: ' + table);
});

test('tabel rusak tetap kebaca, pangkat jadi unicode', () => {
    const broken = f('| No | Rumus | Hasil |\n|---|---|---|\n| 1 | x^2 |\n\n∫ x dx |\n──\n| 2 | x^3 | x^4/4 |');
    assert.ok(broken.includes('x²'), 'pangkat harus jadi unicode: ' + broken);
    assert.ok(broken.split('\n').filter((l) => l.startsWith('|')).length >= 2 || broken.includes('```'), broken);
});

test('kartu box dipertahankan, bold di dalamnya dirapikan', () => {
    const card = f('╭─「 📚 *TUGAS* 」\n│ 📌 **Mata Kuliah:** Matematika\n╰───');
    assert.ok(card.includes('╭─「'), card);
    assert.ok(!card.includes('**Mata Kuliah:**'), card);
});

test('format idempotent untuk contoh campuran', () => {
    const sample = '**Halo** Rp 1500000\n| a | b |\n|---|---|\n| 1 | 2 |\n```js\nlet x = 1;\n```';
    assert.equal(f(f(sample)), f(sample));
});

test('pesan panjang dipecah, tiap potongan dalam batas WA', () => {
    const chunks = splitWhatsAppMessage('a'.repeat(5000));
    assert.ok(chunks.length > 1);
    for (const chunk of chunks) assert.ok(chunk.length <= MAX_WA_LEN);
    assert.equal(splitWhatsAppMessage('halo').length, 1);
    const long = ('Paragraf penting. '.repeat(400)) + '\n```js\nlet a = 1;\n```';
    const longChunks = splitWhatsAppMessage(long);
    assert.ok(longChunks.length > 1, 'harus ter-split');
    assert.ok(longChunks.every((c) => c.length <= MAX_WA_LEN), 'chunk kepanjangan: ' + longChunks.map((c) => c.length));
});

test('nomor HP jangan diformat, harus bisa dicopy utuh', () => {
    assert.equal(f('Nomor: 6281234567890 dan 081234567890'), 'Nomor: 6281234567890 dan 081234567890');
});

test('judul tebal setelah tabel tidak ditelan jadi sel tabel', () => {
    const afterTable = f('| a | b |\n|---|---|\n| 1 | 2 |\n\n**Kode COBOL**\n```cobol\nX.\n```');
    assert.ok(afterTable.includes('*Kode COBOL*'), afterTable);
    assert.ok(!afterTable.includes('Kode COBOL* |') && !afterTable.includes('| *Kode'), afterTable);
});

test('tag think dibuang, pola kunci di scrub', () => {
    assert.ok(!f('<think>rahasia</think>Halo').includes('rahasia'));
    assert.ok(f('key ' + 'sk-' + 'x'.repeat(24)).includes('[REDACTED_API_KEY]'));
    assert.ok(f('key ' + 'AIza' + 'x'.repeat(35)).includes('[REDACTED_API_KEY]'));
});

test('placeholder bocor dihapus dari fence dan tabel', () => {
    const leakedFence = f('Siap! Ini tabelnya:\n\n```\nNo | Fungsi §§§CLARYNINLINECODE0§§§ | Hasil Integral\n---+---+---\n1 | §§§CLARYNINLINECODE2§§§ (konstanta) | §§§CLARYNINLINECODE3§§§\n```');
    assert.ok(!leakedFence.includes('CLARYN') && !leakedFence.includes('§§§') && !leakedFence.includes('\u0000'), 'placeholder bocor di fence: ' + leakedFence);
    assert.ok(leakedFence.includes('(konstanta)'), 'teks sel lain harus tetap ada: ' + leakedFence);
    const leakedTable = f('| No | Fungsi | Hasil |\n|---|---|---|\n| 1 | §§§CLARYNINLINECODE0§§§ | §§§CLARYNINLINECODE1§§§ |\n| 2 | x^2 | §§§CLARYNCODEBLOCK5§§§ |');
    assert.ok(!leakedTable.includes('CLARYN') && !leakedTable.includes('§§§'), 'placeholder bocor di tabel: ' + leakedTable);
    assert.ok(leakedTable.includes('x²'), 'rumus lain di tabel harus tetap terformat: ' + leakedTable);
    assert.ok(!f('hasil \u0000CLARYNINLINE7\u0000 selesai').includes('CLARYN'));
    assert.ok(!f('teks §§§CLARYNCODEBLOCK9§§§ akhir').includes('§§§'));
});

test('tabel integral dengan inline code jadi Unicode tanpa backtick di sel', () => {
    const tIntegral = f('| No | Fungsi | Hasil Integral |\n|---|---|---|\n| 1 | `x^2` | `∫ x dx` |\n| 2 | `e^x` | `e^x` |');
    assert.ok(tIntegral.includes('x²'), 'x^2 harus jadi x²: ' + tIntegral);
    assert.ok(tIntegral.includes('∫ x dx'), '∫ harus muncul: ' + tIntegral);
    assert.ok(tIntegral.includes('eˣ'), "e^x harus jadi eˣ: " + tIntegral);
    assert.ok(!tIntegral.includes('CLARYN') && !tIntegral.includes('§§§'), tIntegral);
    assert.ok(tIntegral.split('\n').filter((l) => !l.startsWith('```')).every((l) => !l.includes('`')), 'backtick sisa di sel tabel: ' + tIntegral);
});

test('format idempotent untuk kasus placeholder', () => {
    const leakedFence = f('Siap! Ini tabelnya:\n\n```\nNo | Fungsi §§§CLARYNINLINECODE0§§§ | Hasil Integral\n---+---+---\n1 | §§§CLARYNINLINECODE2§§§ (konstanta) | §§§CLARYNINLINECODE3§§§\n```');
    const leakedTable = f('| No | Fungsi | Hasil |\n|---|---|---|\n| 1 | §§§CLARYNINLINECODE0§§§ | §§§CLARYNINLINECODE1§§§ |\n| 2 | x^2 | §§§CLARYNCODEBLOCK5§§§ |');
    const tIntegral = f('| No | Fungsi | Hasil Integral |\n|---|---|---|\n| 1 | `x^2` | `∫ x dx` |\n| 2 | `e^x` | `e^x` |');
    assert.equal(f(f(leakedFence)), f(leakedFence));
    assert.equal(f(f(leakedTable)), f(leakedTable));
    assert.equal(f(f(tIntegral)), f(tIntegral));
});

test('split tidak membelah inline code, fence, atau placeholder', () => {
    const longCode = '`ini adalah kode inline yang sangat panjang sekali dengan banyak sekali spasi di dalamnya biar titik potong jatuh di tengah-tengah span kode ini ya teman-teman sekalian`';
    const longText = 'Pembuka. '.repeat(380) + ' Kemudian lihat ' + longCode + ' lalu penutup. '.repeat(120);
    const splitChunks = splitWhatsAppMessage(longText);
    assert.ok(splitChunks.length > 1, 'harus ter-split');
    assert.ok(splitChunks.every((c) => !c.includes('CLARYN') && !c.includes('§§§') && !c.includes('\u0000')), 'chunk bocor placeholder');
    assert.ok(splitChunks.every((c) => ((c.match(/```/g) || []).length % 2) === 0), 'chunk fence ganjil');
    const unbalancedInline = (chunk) => {
        let n = 0;
        let inF = false;
        for (const ln of chunk.split('\n')) {
            if (/^\s*```/.test(ln)) { inF = !inF; continue; }
            if (inF) continue;
            n += (ln.match(/`/g) || []).length;
        }
        return n % 2 === 1;
    };
    assert.ok(splitChunks.every((c) => !unbalancedInline(c)), 'chunk membelah inline code');
    assert.ok(splitChunks.join(' ').includes('kode inline yang sangat panjang'), 'isi kode hilang saat split');
});

test('inline code di prosa biasa tetap verbatim', () => {
    assert.ok(f('Jalankan `npm start` dulu').includes('`npm start`'));
});
