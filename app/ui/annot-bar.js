// ui/annot-bar.js — barre de mise en forme des annotations (Carnet de notes ; reprise de Chord Scales, onglet « Annotations » du mode Jam), comme dans un traitement de texte :
// police, taille (boutons − / + et menu avec curseur), gras / italique / souligné / barré, alignement, puces, couleur du texte,
// surlignage, symboles et nuances ; boutons Texte, Portée, Dessin, Accords pour ajouter un bloc, et Supprimer pour retirer le bloc choisi. Fonctions pures : elles ne font que fabriquer le HTML ;
// les clics, la sélection du texte et les menus flottants sont dans carnet/carnet-engine.js (CarnetApp, objet global `app`).
// Chargé par index.html via <script src="app/ui/annot-bar.js"> et testé par ui/annot-bar.test.js.

const ANNOT_SIZE_MIN = 8;
const ANNOT_SIZE_MAX = 72;
const ANNOT_SIZE_DEFAULT = 15;
// Crans des boutons − / + (comme dans un traitement de texte) et tailles proposées dans le menu.
const ANNOT_SIZE_STEPS = [8, 9, 10, 11, 12, 14, 16, 18, 20, 22, 24, 28, 32, 36, 40, 48, 56, 64, 72];
const ANNOT_SIZE_PRESETS = [10, 12, 14, 16, 20, 24, 32, 48];

// Polices : libellé affiché → valeur CSS (les mêmes que NOTE_FONTS de carnet/carnet-format.js, qui ne laisse passer que celles-ci).
// « Real Book » (Kalam, la police des accords de la grille, fournie avec l'appli) est la première et la police par défaut des zones
// (voir .jam-annot-text dans style.css). Les autres sont des polices du système, avec des polices de rechange pour Mac, Windows et Linux :
// une police absente de la machine est remplacée par la suivante de sa liste.
const ANNOT_FONT_DEFAULT_CSS = 'Kalam,cursive';
const ANNOT_FONT_CHOICES = [
    { label: 'Real Book', css: ANNOT_FONT_DEFAULT_CSS },
    { label: 'Système', css: "system-ui,-apple-system,'Segoe UI',sans-serif" },
    { label: 'Arial', css: 'Arial,Helvetica,sans-serif' },
    { label: 'Verdana', css: 'Verdana,Geneva,sans-serif' },
    { label: 'Trebuchet', css: "'Trebuchet MS',sans-serif" },
    { label: 'Gill Sans', css: "'Gill Sans','Gill Sans MT',Calibri,sans-serif" },
    { label: 'Futura', css: "Futura,'Century Gothic','Trebuchet MS',sans-serif" },
    { label: 'Georgia', css: 'Georgia,serif' },
    { label: 'Times', css: "'Times New Roman',Times,serif" },
    { label: 'Palatino', css: "'Palatino Linotype',Palatino,'Book Antiqua',serif" },
    { label: 'Baskerville', css: "Baskerville,'Baskerville Old Face',Georgia,serif" },
    { label: 'Machine à écrire', css: "'Courier New',Courier,monospace" },
    { label: 'Code (Menlo)', css: "Menlo,Monaco,Consolas,'DejaVu Sans Mono',monospace" },
    { label: 'Titre (Impact)', css: "Impact,'Arial Narrow',sans-serif" },
    { label: 'Feutre (Marker Felt)', css: "'Marker Felt','Segoe Print','Comic Sans MS',cursive" },
    { label: 'Stylo (Bradley Hand)', css: "'Bradley Hand','Segoe Script','Comic Sans MS',cursive" },
    { label: 'Calligraphie', css: "'Snell Roundhand','Brush Script MT','Lucida Handwriting',cursive" }
];

const ANNOT_TEXT_COLORS = ['#0f172a', '#dc2626', '#ea580c', '#ca8a04', '#16a34a', '#0891b2', '#2563eb', '#7c3aed', '#db2777', '#6b7280'];
const ANNOT_HILITE_COLORS = ['#fef08a', '#bbf7d0', '#bfdbfe', '#fbcfe8', '#fed7aa', '#e5e7eb'];
const ANNOT_SYMBOLS = ['♭', '♯', '♮', 'Δ', 'ø', '°', '⁷', '⁹', '¹¹', '¹³', '♩', '♪', '♫', '‖', '→', '↑', '↓', '↗', '↘', '✓', '×'];
const ANNOT_NUANCES = ['p', 'mp', 'mf', 'f', 'ff', 'cresc.', 'dim.', 'rit.', 'a tempo', 'solo', 'tutti'];

// Taille suivante (dir = 1) ou précédente (dir = -1) dans les crans ; reste dans les bornes.
function nextAnnotSize(px, dir) {
    const v = Math.round(Number(px)) || ANNOT_SIZE_DEFAULT;
    if (dir > 0) { const n = ANNOT_SIZE_STEPS.find(s => s > v); return n === undefined ? ANNOT_SIZE_MAX : n; }
    const smaller = ANNOT_SIZE_STEPS.filter(s => s < v);
    return smaller.length ? smaller[smaller.length - 1] : ANNOT_SIZE_MIN;
}

function clampAnnotSize(px) {
    const v = Math.round(Number(px));
    if (!Number.isFinite(v)) return ANNOT_SIZE_DEFAULT;
    return Math.max(ANNOT_SIZE_MIN, Math.min(ANNOT_SIZE_MAX, v));
}

// Valeur CSS de police → libellé du menu (null si ce n'est pas l'une des polices proposées). Seule la première famille compte.
function annotFontLabel(cssFamily) {
    const first = String(cssFamily || '').split(',')[0].trim().replace(/^["']|["']$/g, '').toLowerCase();
    const hit = ANNOT_FONT_CHOICES.find(f => f.css.split(',')[0].replace(/^["']|["']$/g, '').toLowerCase() === first);
    return hit ? hit.label : null;
}

function annotAlignIcon(kind) {
    const x = { left: [1, 9], center: [4, 8], right: [7, 8] }[kind]; // début et longueur des lignes courtes
    return `<svg width="16" height="14" viewBox="0 0 16 14" aria-hidden="true"><path d="M1 2h14M${x[0]} 5.5h${x[1]}M1 9h14M${x[0]} 12.5h${x[1]}" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" fill="none"/></svg>`;
}

// Icônes de la barre (dessinées en SVG, comme les autres : elles prennent la couleur du texte du bouton).
// Cadre : un rectangle avec des lignes de texte. Supprimer : une corbeille.
const ANNOT_CHORDS_ICON = '<svg width="18" height="16" viewBox="0 0 18 16" aria-hidden="true"><ellipse cx="4.5" cy="12" rx="2.4" ry="1.8" transform="rotate(-20 4.5 12)" fill="currentColor"/><ellipse cx="9" cy="9" rx="2.4" ry="1.8" transform="rotate(-20 9 9)" fill="currentColor"/><ellipse cx="13.5" cy="6" rx="2.4" ry="1.8" transform="rotate(-20 13.5 6)" fill="currentColor"/><path d="M6.8 11.4V1.8M11.3 8.4V1.8M15.8 5.4V1.8" stroke="currentColor" stroke-width="1.2" fill="none"/></svg>';
const ANNOT_DRAW_ICON = '<svg width="18" height="16" viewBox="0 0 18 16" aria-hidden="true"><rect x="1.5" y="1.5" width="15" height="13" rx="2" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M4 11c1.5-5 2.8-6 4-3.5s2.3 2 3-1.5c.4-1.6 1.6-1.8 3-.2" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';
const ANNOT_INK_ICON = '<svg width="18" height="16" viewBox="0 0 18 16" aria-hidden="true"><path d="M2 12.5c2-4.5 3.6-6 4.8-3.6s2.4 2.4 3.6-1.2c.9-2.6 2.4-3 4.6-.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M12.8 2.2l2.6 2.6-5.6 5.6-3 .6.6-3z" fill="currentColor" opacity=".85"/></svg>';
const ANNOT_FRAME_ICON = '<svg width="18" height="16" viewBox="0 0 18 16" aria-hidden="true"><rect x="1.5" y="1.5" width="15" height="13" rx="2" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M4.5 5.5h9M4.5 8.5h9M4.5 11.5h5.5" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" fill="none"/></svg>';
const ANNOT_DELETE_ICON = '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 4h11M6 4V2.5h4V4M4 4l.7 9.2a1 1 0 0 0 1 .8h4.6a1 1 0 0 0 1-.8L12 4M6.6 6.5v5M9.4 6.5v5" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';

// La barre elle-même. Par défaut (mode édition, aucun cadre de texte choisi) elle ne montre que les boutons d'ajout : Texte, Portée, Dessin, Accords.
// Les réglages du texte (police, taille, style, couleurs, alignement, symboles) n'apparaissent que lorsqu'un cadre de texte est choisi ou en édition
// (classe « has-text » posée par l'appli) ; « Supprimer » n'apparaît que lorsqu'un bloc est choisi ou en édition (attribut hidden retiré par l'appli).
// opts.ink (Carnet de notes) : ajoute le bouton « Dessin libre », qui active le dessin sur toute la page, indépendamment des blocs.
function annotBarHtml(opts = {}) {
    const btn = (label, attrs, title, cls = '') => `<button type="button" class="ab-btn ${cls}" ${attrs} title="${title}" aria-label="${title}">${label}</button>`;
    const fonts = ANNOT_FONT_CHOICES.map(f => `<option value="${f.css.replace(/"/g, '&quot;')}" style="font-family:${f.css.replace(/"/g, '&quot;')}">${f.label}</option>`).join('');
    return `<div id="jam-annot-bar" class="annot-bar is-idle" role="toolbar" aria-label="Édition de la page">
        <div class="ab-text-only" role="group" aria-label="Mise en forme du texte">
            <select class="ab-sel ab-font" data-font title="Police" aria-label="Police">${fonts}</select>
            <div class="ab-grp" role="group" aria-label="Taille du texte">
                ${btn('−', 'data-size-step="-1"', 'Diminuer la taille du texte', 'ab-step')}
                ${btn(`<span data-size-label>${ANNOT_SIZE_DEFAULT}</span><small>px</small>`, 'data-menu="size" aria-haspopup="true"', 'Taille du texte : ouvrir le curseur', 'ab-size')}
                ${btn('+', 'data-size-step="1"', 'Augmenter la taille du texte', 'ab-step')}
            </div>
            <span class="ab-sep"></span>
            <div class="ab-grp" role="group" aria-label="Style">
                ${btn('<b>G</b>', 'data-cmd="bold" data-state="bold"', 'Gras (⌘B)')}
                ${btn('<i>I</i>', 'data-cmd="italic" data-state="italic"', 'Italique (⌘I)')}
                ${btn('<u>S</u>', 'data-cmd="underline" data-state="underline"', 'Souligné (⌘U)')}
                ${btn('<s>B</s>', 'data-cmd="strikeThrough" data-state="strikeThrough"', 'Barré')}
            </div>
            <span class="ab-sep"></span>
            <div class="ab-grp" role="group" aria-label="Couleurs">
                ${btn('<span class="ab-a">A</span><i class="ab-bar" data-color-bar></i>', 'data-menu="color" aria-haspopup="true"', 'Couleur du texte', 'ab-color')}
                ${btn('<span class="ab-hl">ab</span>', 'data-menu="hilite" aria-haspopup="true"', 'Surlignage', 'ab-color')}
            </div>
            <span class="ab-sep"></span>
            <div class="ab-grp" role="group" aria-label="Paragraphe">
                ${btn(annotAlignIcon('left'), 'data-cmd="justifyLeft"', 'Aligner à gauche')}
                ${btn(annotAlignIcon('center'), 'data-cmd="justifyCenter"', 'Centrer')}
                ${btn(annotAlignIcon('right'), 'data-cmd="justifyRight"', 'Aligner à droite')}
                ${btn('• Liste', 'data-cmd="insertUnorderedList" data-state="insertUnorderedList"', 'Liste à puces', 'ab-txt')}
            </div>
            <span class="ab-sep"></span>
            <div class="ab-grp" role="group" aria-label="Symboles">
                ${btn('♯ ♩ ▾', 'data-menu="insert" aria-haspopup="true"', 'Insérer un symbole ou une nuance', 'ab-txt')}
            </div>
            <span class="ab-sep"></span>
        </div>
        <div class="ab-grp ab-add" role="group" aria-label="Ajouter un bloc">
            ${btn(ANNOT_FRAME_ICON + ' Texte', 'data-insert-frame="1"', 'Ajouter un texte, dans un cadre (ou double-clic sur le fond de la zone) : on écrit dedans ; une fois sorti de l\'édition, on le déplace, et on l\'agrandit ou le réduit en tirant sur ses bords et ses coins (le texte suit)', 'ab-txt ab-frame')}
            ${btn('<svg width="18" height="16" viewBox="0 0 18 16" aria-hidden="true"><path d="M1 3h16M1 6.5h16M1 10h16M1 13.5h16" stroke="currentColor" stroke-width="1.2" fill="none"/><ellipse cx="9" cy="10" rx="2.6" ry="1.9" transform="rotate(-20 9 10)" fill="currentColor"/><path d="M11.4 9V1.5" stroke="currentColor" stroke-width="1.3"/></svg> Portée', 'data-insert-staff="1"', 'Ajouter une portée éditable (à la première place libre de la zone)', 'ab-txt ab-staff')}
            ${btn(ANNOT_DRAW_ICON + ' Dessin', 'data-insert-draw="1"', 'Ajouter un cadre de dessin libre : on dessine à la souris, au stylet ou au doigt, avec le choix de la couleur, de l\'épaisseur, du remplissage et de la gomme', 'ab-txt ab-draw')}
            ${btn(ANNOT_CHORDS_ICON + ' Accords', 'data-insert-chords="1"', 'Ajouter un bloc d\'accords jouables : on choisit chaque accord (fondamentale, qualité, tensions) et sa durée, et on l\'écoute au piano', 'ab-txt ab-chords')}
            ${opts.ink ? btn(ANNOT_INK_ICON + ' Dessin libre', 'data-ink-toggle="1" aria-pressed="false"', 'Dessin libre : dessiner partout sur la page, par-dessus les blocs et indépendamment d\'eux (un second appui arrête)', 'ab-txt ab-ink') : ''}
        </div>
        ${btn(ANNOT_DELETE_ICON + ' Supprimer', 'data-delete="1" hidden', 'Supprimer le bloc choisi (ou en édition) de la page', 'ab-txt ab-del')}
        <div id="jam-annot-staff-host" class="ab-staff-host"></div>
    </div>`;
}

// Boutons de disposition, en tête de chaque zone d'annotation : aimant (léger magnétisme entre blocs), mode « largeur » des cadres de texte,
// cadre visible / caché, premier plan, arrière-plan. L'aimant et le mode « largeur » sont des réglages de l'appli ; les trois autres s'appliquent
// aux blocs sélectionnés de la zone.
// Les boutons ne prennent pas le focus (la sélection de blocs, ou le texte en cours d'écriture, reste en place).
const ANNOT_TOOL_ICONS = {
    magnet: '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 7v1.2a5 5 0 0 0 10 0V7" fill="none" stroke="currentColor" stroke-width="3"/><path d="M3 1.8V5.4M13 1.8V5.4" fill="none" stroke="currentColor" stroke-width="3" opacity=".5"/></svg>',
    reflow: '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 5h7M4.5 8h5M4.5 11h6" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/><path d="M1 8h2M2.2 6.8 1 8l1.2 1.2M15 8h-2M13.8 6.8 15 8l-1.2 1.2" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    border: '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><rect x="2" y="2.5" width="12" height="11" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray="2.4 1.8"/><path d="M5 6.5h6M5 9.5h4" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>',
    front: '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><rect x="2" y="2" width="8" height="8" rx="1" fill="none" stroke="currentColor" stroke-width="1.3" opacity=".55"/><rect x="6" y="6" width="8" height="8" rx="1" fill="currentColor"/></svg>',
    back: '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><rect x="6" y="6" width="8" height="8" rx="1" fill="none" stroke="currentColor" stroke-width="1.3" opacity=".55"/><rect x="2" y="2" width="8" height="8" rx="1" fill="currentColor"/></svg>'
};
const ANNOT_TOOLS = [
    { act: 'magnet', title: 'Aimant : les blocs se collent légèrement les uns aux autres et aux bords quand on les déplace (Alt pour l\'ignorer le temps d\'un geste)' },
    { act: 'reflow', title: 'Cadres de texte : tirer un bord change la largeur, le texte se remet à la ligne sans changer de taille (désactivé : tirer un bord agrandit ou réduit le texte). Alt inverse le temps d\'un geste' },
    { act: 'border', title: 'Cadre visible / caché pour les blocs sélectionnés' },
    { act: 'front', title: 'Mettre les blocs sélectionnés au premier plan' },
    { act: 'back', title: 'Mettre les blocs sélectionnés à l\'arrière-plan' }
];
const ANNOT_PAGE_TOOLS = ['magnet', 'reflow']; // réglages de l'appli (toujours actifs), et non actions sur les blocs sélectionnés
function annotToolsHtml() {
    const b = ANNOT_TOOLS.map(t => `<button type="button" class="ab-btn at-btn" data-annot-act="${t.act}" title="${t.title}" aria-label="${t.title}"${ANNOT_PAGE_TOOLS.includes(t.act) ? ' aria-pressed="false"' : ' disabled'}
        onmousedown="event.preventDefault()" onclick="app.annotToolAct('${t.act}')">${ANNOT_TOOL_ICONS[t.act]}</button>`).join('');
    return `<span class="jam-annot-tools" role="group" aria-label="Disposition des blocs">${b}</span>`;
}

// ----- En-tête de chaque zone : crayon (mode édition) et zoom de lecture -----
// Le mode édition se règle page par page (une seule zone dans le Carnet de notes) ; hors édition les blocs sont figés et la page se lit, avec un zoom.
const ANNOT_PENCIL_ICON = '<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="M11.2 2.2a1.6 1.6 0 0 1 2.3 0l.3.3a1.6 1.6 0 0 1 0 2.3L5.6 13 2 14l1-3.6z" fill="currentColor"/></svg>';
const ANNOT_ZONES = ['page'];
function annotModeHtml(which) {
    const t = 'Modifier les annotations (déplacer, écrire, ajouter des blocs)';
    return `<button type="button" class="ab-btn jam-annot-pencil" data-annot-mode="${which}" aria-pressed="false" title="${t}" aria-label="${t}"
        onmousedown="event.preventDefault()" onclick="app.annotToggleMode('${which}')">${ANNOT_PENCIL_ICON}</button>`;
}
// Plein écran (faux : on masque l'en-tête du carnet, l'API plein écran n'existe pas sur iPhone) : un bouton icône en bout d'en-tête de la zone, qui reste visible dans les deux états.
const ANNOT_FS_ICONS = {
    enter: '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    exit: '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M6 2v4H2M14 6h-4V2M10 14v-4h4M2 10h4v4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>'
};
const ANNOT_FS_TITLES = { enter: 'Plein écran', exit: 'Quitter le plein écran' };
function annotFullscreenHtml(on) {
    const k = on ? 'exit' : 'enter';
    return `<button type="button" class="ab-btn at-btn jam-annot-fs" data-annot-fs aria-pressed="${on ? 'true' : 'false'}" title="${ANNOT_FS_TITLES[k]}" aria-label="${ANNOT_FS_TITLES[k]}"
        onmousedown="event.preventDefault()" onclick="app.toggleFullscreen()">${ANNOT_FS_ICONS[k]}</button>`;
}
function annotZoomHtml(which) {
    const b = (act, label, title) => `<button type="button" class="ab-btn at-btn jam-annot-zbtn" data-zoom-act="${act}" title="${title}" aria-label="${title}"
        onmousedown="event.preventDefault()" onclick="app.annotZoomAct('${which}', '${act}')">${label}</button>`;
    return `<span class="jam-annot-zoom" role="group" aria-label="Zoom de lecture">${b('out', '−', 'Dézoomer')}${b('reset', '100 %', 'Zoom à 100 % : la feuille remplit la largeur de la zone')}${b('in', '+', 'Zoomer')}</span>`;
}

// Contenu des menus flottants. state : { size } pour le menu de taille.
function annotMenuHtml(kind, state = {}) {
    const sw = (color, attr, label) => `<button type="button" class="annot-sw" ${attr}="${color}" style="background:${color}" title="${color}" aria-label="${label} ${color}"></button>`;
    const chip = (label, attrs, title, cls = '') => `<button type="button" class="jm-chip annot-chip ${cls}" ${attrs} title="${title}" aria-label="${title}">${label}</button>`;
    if (kind === 'size') {
        const size = clampAnnotSize(state.size);
        return `<div class="ab-menu-title">Taille du texte</div>
            <div class="ab-size-row">
                <input type="range" class="ab-range" min="${ANNOT_SIZE_MIN}" max="${ANNOT_SIZE_MAX}" step="1" value="${size}" data-size-range aria-label="Taille du texte, en pixels">
                <output class="ab-size-out" data-size-out>${size}</output><small>px</small>
            </div>
            <div class="jm-row ab-presets">${ANNOT_SIZE_PRESETS.map(p => chip(String(p), `data-size="${p}"`, `${p} px`)).join('')}</div>
            <div class="ab-hint">Sans texte sélectionné, la taille s'applique à ce que vous écrivez ensuite.</div>`;
    }
    if (kind === 'color') {
        return `<div class="ab-menu-title">Couleur du texte</div>
            <div class="jm-row annot-colors">${ANNOT_TEXT_COLORS.map(c => sw(c, 'data-color', 'Couleur')).join('')}
                <label class="annot-sw annot-sw-custom" title="Autre couleur…"><input type="color" data-color-custom value="#dc2626" aria-label="Autre couleur de texte"></label></div>`;
    }
    if (kind === 'hilite') {
        return `<div class="ab-menu-title">Surlignage</div>
            <div class="jm-row annot-colors">${ANNOT_HILITE_COLORS.map(c => sw(c, 'data-hilite', 'Surlignage')).join('')}
                <button type="button" class="jm-chip annot-chip annot-none" data-hilite="transparent" title="Retirer le surlignage">Aucun</button></div>`;
    }
    if (kind === 'insert') {
        return `<div class="ab-menu-title">Symboles</div>
            <div class="jm-row">${ANNOT_SYMBOLS.map(x => chip(x, `data-ins="${x}"`, `Insérer ${x}`, 'annot-sym')).join('')}</div>
            <div class="ab-menu-title ab-menu-gap">Nuances et indications</div>
            <div class="jm-row">${ANNOT_NUANCES.map(x => chip(x, `data-ins="${x}"`, `Insérer « ${x} »`, 'annot-nu')).join('')}</div>`;
    }
    return '';
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { ANNOT_SIZE_MIN, ANNOT_SIZE_MAX, ANNOT_SIZE_DEFAULT, ANNOT_SIZE_STEPS, ANNOT_FONT_DEFAULT_CSS, ANNOT_FONT_CHOICES, nextAnnotSize, clampAnnotSize, annotFontLabel, annotBarHtml, annotMenuHtml, annotToolsHtml, ANNOT_TOOLS, ANNOT_ZONES, annotModeHtml, annotZoomHtml, annotFullscreenHtml, ANNOT_FS_TITLES };
}
