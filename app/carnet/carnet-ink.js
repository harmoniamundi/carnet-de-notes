// carnet/carnet-ink.js — dessin libre sur toute la page du Carnet, indépendamment des blocs.
// Un calque <svg class="annot-ink"> est posé sur le canevas de la page affichée (#cn-page), au-dessus des blocs, et zoomé comme eux (style.css).
// Au repos, il laisse passer les clics : les blocs restent utilisables et le dessin se lit par-dessus. Le bouton « Dessin libre » de la barre l'active :
// le stylet, la souris ou le doigt dessinent alors partout sur la page (avec un stylet, le doigt fait défiler la page), avec la même fenêtre d'outils que les
// cadres de dessin (crayon, surligneur, remplissage, gomme, couleurs, épaisseur, lissage, pression).
// Le dessin est enregistré à part des blocs, dans la page elle-même (`page.ink`, voir inkParse dans ui/draw-notes.js et sanitizeCarnetPage dans
// carnet-format.js) : il ne compte ni dans les limites de blocs ni dans le texte de la page, et n'est jamais pris dans une sélection de blocs.
// Le tracé, la gomme et la fenêtre d'outils sont ceux de ui/draw-block.js (méthodes reprises de DrawBlockView) ; ici, seulement le calque.
// Chargé par index.html via <script src="app/carnet/carnet-ink.js"> (après ui/draw-block.js, avant carnet/carnet-engine.js).

const INK_NS = 'http://www.w3.org/2000/svg';
const INK_PAD = 60;          // marge autour du dessin et de la partie visible (pixels de la page) : on peut toujours dessiner un peu plus loin
const INK_FILL_WIN = 2400;   // côté maximal de l'image analysée pour un remplissage (pixels de la page) : la partie visible, au plus

// opts (donnés par l'appli) : zone() → la zone de la page (#cn-page) ; editable() ; onChange(texte) après chaque modification ;
//   onActivate() / onDeactivate() ; extent() → { w, h } du canevas utile (feuilles, blocs) en pixels de la page.
class InkLayer {
    constructor(opts) {
        this.opts = opts;
        this.st = inkEmpty();
        this.undoStack = []; this.redoStack = [];
        this.active = false;
        this._penSeen = false;
        this._ring = null;
        const svg = document.createElementNS(INK_NS, 'svg');
        svg.setAttribute('class', 'annot-ink');
        svg.setAttribute('aria-hidden', 'true');
        svg.setAttribute('contenteditable', 'false');
        this.svg = svg;
        this.el = svg;   // nom attendu par les méthodes reprises de DrawBlockView
        svg.addEventListener('pointerdown', (ev) => {
            if (ev.pointerType === 'pen' && !this._penSeen) this._penSeen = true;
            if (ev.pointerType === 'touch' && this._penSeen) { this._fingerPan(ev); return; }   // un stylet a servi : le doigt fait défiler (sans jamais dessiner)
            this._penDown(ev);
        });
        svg.addEventListener('pointermove', (ev) => this._ringAt(ev));
        svg.addEventListener('pointerleave', () => this._ringHide());
        svg.addEventListener('dblclick', (ev) => { if (this.active) { ev.preventDefault(); ev.stopPropagation(); } });
    }

    get isActive() { return this.active; }

    get editable() { return !!this.opts.editable(); }

    _zone() { return this.opts.zone(); }

    // La page affichée a changé (ou son contenu a été réécrit) : le calque est remis dans la zone avec le dessin de la page.
    attach(text) {
        const ed = this._zone();
        if (!ed) return;
        const canon = typeof text === 'string' ? text : '';
        if (canon !== inkFormat(this.st)) { this.st = inkParse(canon); this.undoStack = []; this.redoStack = []; }
        if (this.svg.parentNode !== ed) ed.appendChild(this.svg);
        this._render();
        if (this.active && !this.editable) this.deactivate();
    }

    // La zone a été vidée par l'appli (page sans bloc) : le calque y revient, sans changer le dessin.
    ensureAttached() {
        const ed = this._zone();
        if (ed && this.svg.parentNode !== ed) { ed.appendChild(this.svg); this._render(); }
    }

    // Rectangle occupé par le dessin (pixels de la page), ou null.
    bounds() { return inkBounds(this.st); }

    text() { return inkFormat(this.st); }

    // ----- Affichage -----

    // Taille du calque (pixels de la page) : le dessin, et, en mode dessin, toute la partie visible et tout le canevas utile, pour dessiner partout.
    _size() {
        const ed = this._zone(), b = this.bounds();
        let w = b ? b.x + b.w + 4 : 1, h = b ? b.y + b.h + 4 : 1;
        if (this.active && ed) {
            const z = acZoomOf(ed), ox = acOffsetX(ed), ext = this.opts.extent ? this.opts.extent() : null;
            w = Math.max(w + INK_PAD, (ed.scrollLeft + ed.clientWidth - ox) / z, ext ? ext.w : 0);
            h = Math.max(h + INK_PAD, (ed.scrollTop + ed.clientHeight) / z + INK_PAD, ext ? ext.h : 0);
        }
        return { w: Math.max(1, Math.ceil(w)), h: Math.max(1, Math.ceil(h)) };
    }

    _resize() {
        const { w, h } = this._size();
        if (this.st.w === w && this.st.h === h) return;
        this.st.w = w; this.st.h = h;
        this.svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
        this.svg.setAttribute('width', String(w));
        this.svg.setAttribute('height', String(h));
    }

    _render() {
        this.st.w = 0; this.st.h = 0;
        this._resize();
        const has = this.st.strokes.length > 0 || this.st.fills.length > 0;
        this.svg.innerHTML = drawSvgInner(this.st) + '<circle class="annot-ink-ring" cx="0" cy="0" r="1"/>';
        this._ring = this.svg.lastChild;
        this.svg.classList.toggle('has-ink', has);
    }

    // ----- Enregistrement -----

    commit() { if (this.opts.onChange) this.opts.onChange(inkFormat(this.st)); }

    // ----- Outils -----

    // Remplissage : on n'analyse que la partie visible de la page (au plus INK_FILL_WIN pixels de côté), autour du point touché.
    _fillAt(x, y, color) {
        const ed = this._zone();
        if (!ed) return null;
        const z = acZoomOf(ed), ox = acOffsetX(ed);
        let x0 = Math.max(0, Math.floor((ed.scrollLeft - ox) / z)), y0 = Math.max(0, Math.floor(ed.scrollTop / z));
        let w = Math.ceil(ed.clientWidth / z), h = Math.ceil(ed.clientHeight / z);
        if (w > INK_FILL_WIN) { x0 = Math.max(0, Math.floor(x - INK_FILL_WIN / 2)); w = INK_FILL_WIN; }
        if (h > INK_FILL_WIN) { y0 = Math.max(0, Math.floor(y - INK_FILL_WIN / 2)); h = INK_FILL_WIN; }
        if (x < x0 || y < y0 || x >= x0 + w || y >= y0 + h) return null;
        const win = { x: x0, y: y0, w, h };
        return drawFillAt(this.st, this._barrier(win), w, h, x, y, color, x0, y0);
    }

    // Rond de la gomme : un cercle du calque, au diamètre de la gomme (il suit le zoom de la page).
    _ringAt(ev) {
        const r = this._ring;
        if (!r) return;
        if (!this.active || DRB_PEN.tool !== 'eraser') { this._ringHide(); return; }
        const [x, y] = this._pt(ev);
        r.setAttribute('cx', String(x)); r.setAttribute('cy', String(y)); r.setAttribute('r', String(DRB_PEN.eraser / 2));
        r.style.display = 'block';
    }

    _ringHide() { if (this._ring) this._ring.style.display = 'none'; }

    // ----- Mode « Dessin libre » -----

    activate() {
        if (this.active || !this.editable) return;
        if (typeof DRB_ACTIVE !== 'undefined' && DRB_ACTIVE) DRB_ACTIVE.deactivate();
        if (typeof CHB_ACTIVE !== 'undefined' && CHB_ACTIVE) CHB_ACTIVE.deactivate();
        if (typeof NTF_ACTIVE !== 'undefined' && NTF_ACTIVE) NTF_ACTIVE.deactivate();
        if (typeof NSE_ACTIVE !== 'undefined' && NSE_ACTIVE) NSE_ACTIVE.deactivate();
        const ed = this._zone();
        if (ed && ed.__canvas) ed.__canvas.clearSelection(true);
        this.active = true;
        this.undoStack = []; this.redoStack = [];
        this.svg.classList.add('is-inking');
        if (ed) ed.classList.add('is-inking-page');
        this._render();
        this._popOpen();
        this._touchLock(true);
        if (ed && !this._onScroll) { this._onScroll = () => this._resize(); ed.addEventListener('scroll', this._onScroll, { passive: true }); }
        if (!this._escKey) {
            this._escKey = (ev) => {
                if (ev.key !== 'Escape' || !this.active) return;
                ev.preventDefault(); ev.stopPropagation();
                this.deactivate();
            };
            document.addEventListener('keydown', this._escKey, true);
        }
        if (this.opts.onActivate) this.opts.onActivate();
    }

    deactivate() {
        if (!this.active) return;
        this.active = false;
        const ed = this._zone();
        this.svg.classList.remove('is-inking', 'is-eraser', 'is-fill');
        if (ed) ed.classList.remove('is-inking-page');
        this._ringHide();
        if (this._escKey) { document.removeEventListener('keydown', this._escKey, true); this._escKey = null; }
        if (this._onScroll && ed) ed.removeEventListener('scroll', this._onScroll);
        this._onScroll = null;
        this._touchLock(false);
        this._popClose();
        this._render();
        if (this.opts.onDeactivate) this.opts.onDeactivate();
    }

    toggle() { if (this.active) this.deactivate(); else this.activate(); }

    // Pendant le dessin, le navigateur ne fait JAMAIS défiler la page sous le stylet ni sous le doigt (touch-action: none sur le calque, et touchstart /
    // touchmove annulés : sur iPad, le stylet est un « toucher » pour Safari, et le laisser défiler ferait bouger la zone en plein trait).
    // Le défilement au doigt, quand un stylet a servi, est fait par l'appli elle-même (_fingerPan) : il ne peut pas être déclenché par le stylet.
    _touchLock(on) {
        if (on) {
            if (this._touchBlock) return;
            this._touchBlock = (ev) => { if (ev.cancelable && this.active && this.svg.contains(ev.target)) ev.preventDefault(); };
            document.addEventListener('touchmove', this._touchBlock, { passive: false });
            this.svg.addEventListener('touchstart', this._touchBlock, { passive: false });
        } else if (this._touchBlock) {
            document.removeEventListener('touchmove', this._touchBlock);
            this.svg.removeEventListener('touchstart', this._touchBlock);
            this._touchBlock = null;
        }
    }

    // Défilement au doigt (seulement quand un stylet a servi) : la zone suit le doigt ; un second doigt (pincement pour zoomer) arrête le défilement.
    _fingerPan(ev) {
        const ed = this._zone();
        if (!ed || !this.active) return;
        ev.preventDefault(); ev.stopPropagation();
        if (this._pan) { this._pan.stop(); return; }   // deux doigts : on laisse le pincement (zoom) à la zone
        const svg = this.svg, id = ev.pointerId;
        let x = ev.clientX, y = ev.clientY;
        try { svg.setPointerCapture(id); } catch (e) { /* non pris en charge */ }
        const move = (e2) => {
            if (e2.pointerId !== id) return;
            ed.scrollLeft -= e2.clientX - x; ed.scrollTop -= e2.clientY - y;
            x = e2.clientX; y = e2.clientY;
        };
        const stop = () => {
            svg.removeEventListener('pointermove', move); svg.removeEventListener('pointerup', stop); svg.removeEventListener('pointercancel', stop);
            try { svg.releasePointerCapture(id); } catch (e) { /* déjà relâché */ }
            this._pan = null;
        };
        this._pan = { stop };
        svg.addEventListener('pointermove', move); svg.addEventListener('pointerup', stop); svg.addEventListener('pointercancel', stop);
    }

    _popRender() {
        if (!this.pop) return;
        this.pop.classList.toggle('is-collapsed', DRB_COLLAPSED);
        this.pop.classList.add('cn-ink-pop');
        this.pop.setAttribute('aria-label', 'Outils du dessin libre');
        this.pop.innerHTML = drawEditorHtml({ ink: true, pen: DRB_PEN, bg: 't', collapsed: DRB_COLLAPSED, canUndo: this.undoStack.length > 0, canRedo: this.redoStack.length > 0, hasStrokes: this.st.strokes.length > 0 || this.st.fills.length > 0 })
            + (DRB_COLLAPSED ? '' : '<div class="dr-hint" role="status"></div>');
        this.svg.classList.toggle('is-eraser', DRB_PEN.tool === 'eraser');
        this.svg.classList.toggle('is-fill', DRB_PEN.tool === 'fill');
        if (DRB_PEN.tool !== 'eraser') this._ringHide();
        this._popPosition();
    }

    // En haut à droite de la page (déplaçable par son bandeau) ; téléphone : bandeau collé au bas de l'écran.
    _popPosition() {
        const pop = this.pop;
        if (!pop) return;
        const phone = typeof acIsPhone === 'function' && acIsPhone();
        pop.classList.toggle('jm-sheet', phone);
        if (phone) { pop.style.left = ''; pop.style.top = ''; return; }
        if (acPopManual(pop)) return;
        const ed = this._zone(), r = ed ? ed.getBoundingClientRect() : { right: window.innerWidth, top: 8 };
        const x = Math.max(8, Math.min(window.innerWidth - pop.offsetWidth - 8, r.right - pop.offsetWidth - 18));
        const y = Math.max(8, Math.min(window.innerHeight - pop.offsetHeight - 8, r.top + 10));
        pop.style.left = `${x}px`;
        pop.style.top = `${y}px`;
    }

    _popClick(ev) {
        const b = ev.target.closest('[data-dr]');
        if (!b || b.disabled) return;
        const act = b.dataset.dr;
        if (act === 'fold') { DRB_COLLAPSED = !DRB_COLLAPSED; this._popRender(); return; }
        if (act === 'clear') {
            if (!confirm('Effacer tout le dessin libre de cette page ? (↶ le rétablit)')) return;
            this._apply(drawClear(this.st));
            return;
        }
        DrawBlockView.prototype._popClick.call(this, ev);
    }
}

// Tracé, gomme, annuler / rétablir et fenêtre d'outils : ceux des cadres de dessin (ui/draw-block.js), qui ne dépendent que de this.svg, this.st, this.pop,
// this._pt et des méthodes ci-dessus.
['_pt', '_penDown', '_barrier', '_apply', '_undo', '_redo', '_hint', '_popOpen', '_popClose', '_popInput', '_popChange'].forEach((k) => {
    if (!InkLayer.prototype[k]) InkLayer.prototype[k] = DrawBlockView.prototype[k];
});
