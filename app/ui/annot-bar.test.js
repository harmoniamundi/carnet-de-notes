// Tests de la barre de mise en forme des annotations (ui/annot-bar.js) : tailles, polices, HTML de la barre et des menus. Lancer : node --test
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const B = require('./annot-bar.js');
const F = require('../carnet/carnet-format.js');

describe('tailles', () => {
    test('nextAnnotSize : cran suivant ou précédent, bornes respectées', () => {
        assert.equal(B.nextAnnotSize(15, 1), 16);
        assert.equal(B.nextAnnotSize(15, -1), 14);
        assert.equal(B.nextAnnotSize(12, 1), 14);
        assert.equal(B.nextAnnotSize(8, -1), B.ANNOT_SIZE_MIN);
        assert.equal(B.nextAnnotSize(72, 1), B.ANNOT_SIZE_MAX);
        assert.equal(B.nextAnnotSize(43, 1), 48);
        assert.equal(B.nextAnnotSize(43, -1), 40);
        assert.equal(B.nextAnnotSize('abc', 1), 16, 'valeur illisible : on part de la taille normale');
    });
    test('clampAnnotSize : entier dans les bornes', () => {
        assert.deepEqual([3, 8, 15.4, 15.6, 72, 200].map(B.clampAnnotSize), [8, 8, 15, 16, 72, 72]);
        assert.equal(B.clampAnnotSize('x'), B.ANNOT_SIZE_DEFAULT);
        assert.equal(B.clampAnnotSize(undefined), B.ANNOT_SIZE_DEFAULT);
    });
    test('les crans sont croissants et dans les bornes', () => {
        const s = B.ANNOT_SIZE_STEPS;
        assert.ok(s.every((v, i) => i === 0 || v > s[i - 1]));
        assert.equal(s[0], B.ANNOT_SIZE_MIN);
        assert.equal(s[s.length - 1], B.ANNOT_SIZE_MAX);
    });
    test('toute taille du curseur passe le nettoyage des annotations (8 à 72 px)', () => {
        for (const px of [B.ANNOT_SIZE_MIN, 15, 43, B.ANNOT_SIZE_MAX]) {
            assert.equal(F.sanitizeNoteHtml(`<span style="font-size: ${px}px;">x</span>`), `<span style="font-size:${px}px">x</span>`);
        }
    });
});

describe('polices', () => {
    test('chaque police proposée est acceptée telle quelle par le nettoyage des annotations', () => {
        for (const f of B.ANNOT_FONT_CHOICES) {
            const out = F.sanitizeNoteHtml(`<span style="font-family:${f.css}">x</span>`);
            assert.equal(out, `<span style="font-family:${f.css}">x</span>`, f.label);
        }
    });
    test('les polices proposées sont exactement celles que le nettoyage accepte', () => {
        assert.deepEqual(B.ANNOT_FONT_CHOICES.map(f => f.css).sort(), Object.values(F.NOTE_FONTS).sort());
    });
    test('« Real Book » (Kalam, la police des accords de la grille) est la première police et la police par défaut', () => {
        assert.equal(B.ANNOT_FONT_CHOICES[0].label, 'Real Book');
        assert.equal(B.ANNOT_FONT_CHOICES[0].css, B.ANNOT_FONT_DEFAULT_CSS);
        assert.equal(B.ANNOT_FONT_DEFAULT_CSS, 'Kalam,cursive');
        const css = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'style.css'), 'utf8');
        assert.match(css, /\.jam-annot-text \{[^}]*font: 400 15px\/1\.45 Kalam, cursive/, 'les zones d\'annotation s\'écrivent par défaut en Real Book');
    });
    test('plus de polices qu\'avant : au moins 15, sans doublon de libellé ni de première famille', () => {
        const list = B.ANNOT_FONT_CHOICES;
        assert.ok(list.length >= 15);
        assert.equal(new Set(list.map(f => f.label)).size, list.length);
        const first = (css) => css.split(',')[0].replace(/^["']|["']$/g, '').toLowerCase();
        assert.equal(new Set(list.map(f => first(f.css))).size, list.length, 'deux polices ne peuvent pas avoir la même première famille (le nettoyage les confondrait)');
    });
    test('chaque police finit par une famille générique (un repli existe toujours)', () => {
        for (const f of B.ANNOT_FONT_CHOICES) assert.match(f.css, /(sans-serif|serif|monospace|cursive)$/, f.label);
    });
    test('annotFontLabel : retrouve le libellé depuis la valeur calculée par le navigateur', () => {
        assert.equal(B.annotFontLabel('Georgia, serif'), 'Georgia');
        assert.equal(B.annotFontLabel('"Times New Roman", Times, serif'), 'Times');
        assert.equal(B.annotFontLabel("system-ui, -apple-system, 'Segoe UI', sans-serif"), 'Système');
        assert.equal(B.annotFontLabel('Kalam, cursive'), 'Real Book');
        assert.equal(B.annotFontLabel('"Palatino Linotype", Palatino, serif'), 'Palatino');
        assert.equal(B.annotFontLabel('Menlo'), 'Code (Menlo)');
        assert.equal(B.annotFontLabel('Comic Sans MS'), null);
        assert.equal(B.annotFontLabel(''), null);
    });
});

describe('HTML de la barre et des menus', () => {
    const bar = B.annotBarHtml();
    test('la barre contient ce qu’index.html utilise', () => {
        for (const needle of ['id="jam-annot-bar"', 'data-font', 'data-size-step="-1"', 'data-size-step="1"', 'data-size-label', 'data-menu="size"', 'data-menu="color"',
            'data-menu="hilite"', 'data-menu="insert"', 'data-cmd="bold"', 'data-cmd="italic"', 'data-cmd="underline"', 'data-cmd="strikeThrough"',
            'data-cmd="justifyLeft"', 'data-cmd="justifyCenter"', 'data-cmd="justifyRight"', 'data-cmd="insertUnorderedList"', 'data-insert-staff', 'data-insert-frame', 'data-insert-draw', 'data-insert-chords', 'data-delete',
            'id="jam-annot-staff-host"', 'data-color-bar']) {
            assert.ok(bar.includes(needle), needle);
        }
    });
    test('plus de bouton « Coller portée » ni « Effacer la mise en forme » ; « Texte » est un bouton à icône et libellé', () => {
        assert.ok(!bar.includes('data-paste-staff'));
        assert.ok(!bar.includes('Coller portée'));
        assert.ok(!bar.includes('data-clear') && !bar.includes('Effacer la mise en forme'));
        assert.ok(/data-insert-frame="1"[^>]*>[^<]*<svg[\s\S]*?<\/svg> Texte<\/button>/.test(bar), 'bouton Texte : icône puis libellé');
    });
    test('par défaut seuls Texte, Portée, Dessin, Accords sont visibles, dans cet ordre ; les réglages du texte sont à part', () => {
        const textOnly = /<div class="ab-text-only"[\s\S]*?<div class="ab-grp ab-add"/.exec(bar);
        assert.ok(textOnly, 'groupe des réglages du texte');
        for (const n of ['data-font', 'data-size-step', 'data-menu="color"', 'data-cmd="bold"', 'data-cmd="justifyLeft"', 'data-menu="insert"']) assert.ok(textOnly[0].includes(n), n);
        const add = /<div class="ab-grp ab-add"[\s\S]*?<\/div>/.exec(bar)[0];
        const order = ['data-insert-frame', 'data-insert-staff', 'data-insert-draw', 'data-insert-chords'].map(k => add.indexOf(k));
        assert.ok(order.every(i => i > 0) && order.every((v, i) => i === 0 || v > order[i - 1]), 'Texte, Portée, Dessin, Accords');
        for (const n of ['data-insert-staff', 'data-insert-frame', 'data-insert-draw', 'data-insert-chords']) assert.ok(!textOnly[0].includes(n), n + ' hors des réglages du texte');
    });
    test('« Supprimer » : une corbeille avec libellé, cachée tant qu\'aucun bloc n\'est choisi', () => {
        const del = /<button[^>]*data-delete="1"[^>]*>([\s\S]*?)<\/button>/.exec(bar);
        assert.ok(del, 'bouton Supprimer présent');
        assert.ok(/data-delete="1" hidden/.test(bar), 'caché au départ');
        assert.ok(del[1].startsWith('<svg') && del[1].endsWith(' Supprimer'), 'icône puis libellé');
    });
    test('toutes les polices sont dans la liste déroulante', () => {
        B.ANNOT_FONT_CHOICES.forEach(f => assert.ok(bar.includes(`>${f.label}</option>`), f.label));
    });
    test('menu de taille : curseur de 8 à 72, valeur bornée, tailles rapides', () => {
        const m = B.annotMenuHtml('size', { size: 43 });
        assert.ok(m.includes('type="range"') && m.includes('min="8"') && m.includes('max="72"') && m.includes('value="43"'));
        assert.ok(m.includes('data-size="12"') && m.includes('data-size="48"'));
        assert.ok(B.annotMenuHtml('size', { size: 500 }).includes('value="72"'));
        assert.ok(B.annotMenuHtml('size', {}).includes(`value="${B.ANNOT_SIZE_DEFAULT}"`));
    });
    test('menus couleur, surlignage, symboles et nuances', () => {
        assert.ok(B.annotMenuHtml('color').includes('data-color="#dc2626"') && B.annotMenuHtml('color').includes('data-color-custom'));
        assert.ok(B.annotMenuHtml('hilite').includes('data-hilite="transparent"'));
        const ins = B.annotMenuHtml('insert');
        assert.ok(ins.includes('data-ins="♯"') && ins.includes('data-ins="cresc."'));
        assert.equal(B.annotMenuHtml('inconnu'), '');
    });
});

describe('boutons de disposition des blocs : annotToolsHtml', () => {
    const html = B.annotToolsHtml();
    test('cinq boutons : aimant, mode largeur, cadre visible, premier plan, arrière-plan', () => {
        assert.deepEqual(B.ANNOT_TOOLS.map(t => t.act), ['magnet', 'reflow', 'border', 'front', 'back']);
        B.ANNOT_TOOLS.forEach(t => assert.ok(html.includes(`data-annot-act="${t.act}"`), t.act));
        assert.equal((html.match(/<button/g) || []).length, 5);
    });
    test('l\'aimant et le mode largeur sont des interrupteurs (aria-pressed) toujours disponibles ; les autres attendent une sélection', () => {
        ['magnet', 'reflow'].forEach((a) => {
            const b = html.match(new RegExp(`<button[^>]*data-annot-act="${a}"[^>]*>`))[0];
            assert.ok(b.includes('aria-pressed="false"') && !b.includes('disabled'), a);
        });
        ['border', 'front', 'back'].forEach(a => assert.ok(html.match(new RegExp(`<button[^>]*data-annot-act="${a}"[^>]*>`))[0].includes('disabled'), a));
    });
    test('chaque bouton a un titre, une icône et ne prend pas le focus', () => {
        B.ANNOT_TOOLS.forEach(t => assert.ok(t.title.length > 10, t.act));
        assert.equal((html.match(/<svg/g) || []).length, 5);
        assert.equal((html.match(/onmousedown="event\.preventDefault\(\)"/g) || []).length, 5);
        assert.ok(html.includes("app.annotToolAct('magnet')"));
    });
    test('le bouton « Texte » de la barre ne parle plus du curseur', () => {
        assert.ok(!B.annotBarHtml().includes('à l\'endroit du curseur'));
    });
});

describe('en-tête des zones : crayon du mode édition et zoom de lecture', () => {
    test('annotModeHtml : un interrupteur par zone, avec titre et sans prise de focus', () => {
        B.ANNOT_ZONES.forEach((z) => {
            const h = B.annotModeHtml(z);
            assert.ok(h.includes(`data-annot-mode="${z}"`) && h.includes('aria-pressed="false"'));
            assert.ok(h.includes(`app.annotToggleMode('${z}')`) && h.includes('onmousedown="event.preventDefault()"'));
            assert.ok(/title="[^"]{10,}"/.test(h) && h.includes('<svg'));
        });
        assert.deepEqual(B.ANNOT_ZONES, ['page']);
    });
    test('annotZoomHtml : −, 100 %, + reliés à la zone', () => {
        const h = B.annotZoomHtml('page');
        ['out', 'reset', 'in'].forEach(a => { assert.ok(h.includes(`data-zoom-act="${a}"`), a); assert.ok(h.includes(`app.annotZoomAct('page', '${a}')`), a); });
        assert.equal((h.match(/<button/g) || []).length, 3);
        assert.equal((h.match(/onmousedown="event\.preventDefault\(\)"/g) || []).length, 3);
    });
});

describe('plein écran : annotFullscreenHtml', () => {
    test('un bouton icône (sans texte), qui appelle app.toggleFullscreen, avec son état', () => {
        const off = B.annotFullscreenHtml(false), on = B.annotFullscreenHtml(true);
        assert.match(off, /data-annot-fs aria-pressed="false" title="Plein écran"/);
        assert.match(on, /data-annot-fs aria-pressed="true" title="Quitter le plein écran"/);
        assert.ok(off.includes('app.toggleFullscreen()') && off.includes('onmousedown="event.preventDefault()"'));
        assert.match(off, />\s*<svg[\s\S]*<\/svg><\/button>$/);
        assert.notEqual(off.match(/<svg[\s\S]*<\/svg>/)[0], on.match(/<svg[\s\S]*<\/svg>/)[0]);
    });
});
