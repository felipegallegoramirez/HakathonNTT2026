// --- UTILIDADES ---
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);
const escapeHTML = (str) => str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// --- SYNTAX HIGHLIGHTER ABAP ---
const ABAPHighlighter = {
    highlight: function (code) {
        if (!code) return "";
        let html = escapeHTML(code);

        // ABAP Keywords
        const keywords = "DATA|SELECT|FROM|WHERE|INTO|TABLE|LOOP|AT|ENDLOOP|IF|ELSE|ENDIF|CHECK|EXIT|CONTINUE|FORM|ENDFORM|FUNCTION|ENDFUNCTION|WRITE|REPORT|TYPE|VALUE|APPEND|CLEAR|CALL|METHOD|CLASS|ENDCLASS|PUBLIC|PRIVATE|PROTECTED|SECTION|PARAMETERS|CONSTANTS|FIELD-SYMBOLS|ASSIGNING|TABLES|SY-SUBRC|SY-TABIX|TRY|CATCH|ENDTRY|RAISE|MESSAGE|SORT|BY|READ|INDEX|MODIFY|DELETE|INSERT|UPDATE|COMMIT|ROLLBACK|UP|TO|ROWS|USING|CHANGING|TABLE|OF|REFERENCE|REFERENCE INTO|ASSIGNING FIELD-SYMBOL|FIELD-SYMBOL";

        // Use a single regex to match keywords, strings, comments, and symbols in one pass
        // to avoid re-highlighting tags.
        const regex = new RegExp(
            `(\\*[\\s\\S]*?$|\\s\\".*?$)|` + // 1: Comments
            `('[^']*')|` +                   // 2: Strings
            `\\b(${keywords})\\b|` +         // 3: Keywords
            `([lgie][vs]_[a-zA-Z0-9_]+)|` +  // 4: Variables
            `(&lt;[a-zA-Z0-9_]+&gt;)|` +     // 5: Field-symbols
            `(\\b\\d+\\b)|` +                // 6: Numbers
            `(=&gt;|-&gt;|[+\\-*\\/=<>!|:,.])` // 7: Operators
            , 'gim'
        );

        return html.replace(regex, (match, m1, m2, m3, m4, m5, m6, m7) => {
            if (m1) return `<span class="comment">${match}</span>`;
            if (m2) return `<span class="str">${match}</span>`;
            if (m3) return `<span class="kw">${match.toUpperCase()}</span>`;
            if (m4) return `<span class="var">${match}</span>`;
            if (m5) return `<span class="var">${match}</span>`;
            if (m6) return `<span class="num">${match}</span>`;
            if (m7) return `<span class="kw">${match}</span>`;
            return match;
        });
    }
};

// --- STATE MANAGER (Super-JSON) ---
const StateManager = {
    state: {
        metadata: {
            abapVersion: '7.50',
            objectType: 'Report',
            industryStandard: 'Legacy',
            intent: 'optimize_performance'
        },
        source_code: {
            principal: {},
            includes: []
        },
        ai_insights: {},
        user_decisions: [],
        local_rules: {},
        knowledge_base: [] // Starred items
    },

    init: () => {
        // Load from LS or init default
        const saved = localStorage.getItem('abap_studio_state_v2');
        if (saved) {
            try {
                const loaded = JSON.parse(saved);
                // Merge loaded state with default structure to ensure new fields flow in
                StateManager.state = { ...StateManager.state, ...loaded };
            } catch (e) { console.error("Error loading StateManager", e); }
        }
    },

    save: () => {
        localStorage.setItem('abap_studio_state_v2', JSON.stringify(StateManager.state));
    },

    updateMetadata: (key, value) => {
        StateManager.state.metadata[key] = value;
        StateManager.save();
    },

    addToKnowledgeBase: (item) => {
        // item: { id, pattern, solution, justification, tags }
        StateManager.state.knowledge_base.push(item);
        StateManager.save();
        app.showToast('Guardado en la base de conocimiento local', 'success');
    },

    getKnowledgeBase: () => {
        return StateManager.state.knowledge_base;
    }
};

// --- KNOWLEDGE BASE SERVICE ---
const KnowledgeBase = {
    init: () => {
        // Hooks or basic setup if needed
    },

    starSuggestion: (suggestionIdx) => {
        // Extract from viewer data
        if (!viewer.data || !viewer.data.code[suggestionIdx]) return;

        const item = viewer.data.code[suggestionIdx];
        const kbItem = {
            id: Date.now(),
            pattern: "Context-based pattern", // In future: extract code context
            solution: item.codigo_recomendado,
            justificacion: item.justificacion,
            tags: item.conceptos_claves || []
        };

        StateManager.addToKnowledgeBase(kbItem);
    }
};

// --- GESTIÓN APP CENTRAL ---
const app = {
    init: () => {
        StateManager.init();
        KnowledgeBase.init();
        packager.init();
        viewer.init();
        promptManager.init();
    },
    switchTab: (tabId) => {
        $$('.module').forEach(el => el.classList.remove('active'));
        $$('.nav-item').forEach(el => el.classList.remove('active'));

        const module = $(`#module-${tabId}`);
        if (module) module.classList.add('active');

        $$('.nav-item').forEach(btn => {
            const onclick = btn.getAttribute('onclick');
            if (onclick && onclick.includes(`'${tabId}'`)) {
                btn.classList.add('active');
            }
        });
    },
    openModal: (title, htmlContent, large = false) => {
        $('#modal-title').innerText = title;
        $('#modal-body').innerHTML = htmlContent;
        const modalContent = $('#main-modal').querySelector('.modal-content');
        if (large) {
            modalContent.classList.add('large');
        } else {
            modalContent.classList.remove('large');
        }
        $('#main-modal').classList.add('open');
    },
    closeModal: () => {
        $('#main-modal').classList.remove('open');
    },
    updateStatus: () => {
        const code = $('#principal-code').value;
        const lineCount = code.split('\n').length;
        const statusItem = $('#status-line-count');
        if (statusItem) statusItem.innerText = `Lines: ${lineCount}`;
    },
    showToast: (message, type = 'info') => {
        const container = $('#toast-container');
        const toast = document.createElement('div');
        toast.className = `toast ${type}`;

        const icons = {
            success: '✅',
            info: '💡',
            error: '❌'
        };

        toast.innerHTML = `<span>${icons[type] || '🔔'}</span> <span>${message}</span>`;
        container.appendChild(toast);

        setTimeout(() => {
            toast.classList.add('toast-closing');
            setTimeout(() => toast.remove(), 300);
        }, 3000);
    },

    loadExampleData: () => {
        // 1. DATA FOR COMPOSER (Packager)
        const exampleCode = `REPORT z_flight_optimizer.

DATA: lt_flights TYPE TABLE OF sflight,
      ls_flight  TYPE sflight.

" Select all rows from flight table
SELECT * FROM sflight INTO TABLE lt_flights UP TO 100 ROWS.

LOOP AT lt_flights INTO ls_flight.
  IF ls_flight-seatsmax < ls_flight-seatsocc.
    WRITE: / 'Overbooked:', ls_flight-carrid, ls_flight-connid.
  ENDIF.
ENDLOOP.

PERFORM validate_data USING lt_flights.`;

        const includeCode = `FORM validate_data USING pt_flights TYPE ANY TABLE.
  DATA: ls_flight TYPE sflight.
  
  LOOP AT pt_flights INTO ls_flight.
    IF ls_flight-fldate < sy-datum.
      " Past flights processing
      WRITE: / 'Flight in past:', ls_flight-fldate.
    ENDIF.
  ENDLOOP.
ENDFORM.`;

        // Populate Packager
        $('#principal-name').value = 'z_flight_optimizer';
        $('#principal-code').value = exampleCode;

        // Clear and add include
        packager.includes = [];
        $('#includes-container').innerHTML = '';
        packager.addInclude('z_flight_utils', includeCode);

        // Sync and save Packager
        packager.saveToLS();
        packager.syncHighlight('principal');
        packager.renderTree();

        // 2. DATA FOR AI REVIEW (Viewer)
        const auditData = {
            "General": {
                "calificacion": "2.1/5",
                "recomendaciones_generales": "El código utiliza patrones SAP obsoletos y presenta riesgos de rendimiento en el acceso a base de datos.",
                "recomendaciones_funcionales": "Implementar validaciones de integridad referencial antes del SELECT.",
                "mejoras_funcionales": "Manejo de excepciones CX_SY_SQL_ERROR.",
                "mejoras_tecnicas": "Migración a ABAP 7.40+ (Inline declarations, Field Symbols, New SQL)."
            },
            "code": [
                {
                    "linea": "7",
                    "include": "Principal",
                    "codigo_recomendado": "SELECT carrid, connid, seatsmax, seatsocc \\n  FROM sflight \\n  INTO TABLE @DATA(lt_flights) \\n  UP TO 100 ROWS.",
                    "justificacion": "Evitar SELECT * mejora notablemente el rendimiento en HANA al reducir el ancho del set de resultados. Las declaraciones inline mejoran la legibilidad.",
                    "linkreferencia": ["https://help.sap.com/doc/abapdocu_750_index_htm/7.50/en-US/abenselect_list.htm"],
                    "conceptos_claves": ["Performance", "New SQL", "Inline Declaration"]
                },
                {
                    "linea": "9",
                    "include": "Principal",
                    "codigo_recomendado": "LOOP AT lt_flights ASSIGNING FIELD-SYMBOL(<ls_flight>).",
                    "justificacion": "El uso de FIELD-SYMBOLS es un 20% más rápido que INTO, ya que evita la copia de datos a un área de trabajo.",
                    "linkreferencia": ["https://help.sap.com/doc/abapdocu_752_index_htm/7.52/en-US/abenfield_symbols_usage.htm"],
                    "conceptos_claves": ["Performance", "Memory Management"]
                },
                {
                    "linea": "1",
                    "include": "z_flight_utils",
                    "codigo_recomendado": "METHODS validate_data IMPORTING it_flights TYPE TABLE.\\n\\n\" O prefiriendo ABAP Moderno:\\nLOOP AT it_flights REFERENCE INTO DATA(lr_flight).",
                    "justificacion": "Los Subrutinas (PERFORM/FORM) son obsoletas. Se recomienda encapsular la lógica en clases (Local o Global Classes).",
                    "linkreferencia": ["https://help.sap.com/doc/abapdocu_750_index_htm/7.50/en-US/abenform_obsolete.htm"],
                    "conceptos_claves": ["Clean ABAP", "Modularization"]
                }
            ]
        };

        // Populate Viewer
        viewer.data = auditData;
        localStorage.setItem('suggestions_v1', JSON.stringify(viewer.data));
        viewer.renderAll();

        // UI Feedback
        app.showToast('Ejemplo cargado en todos los módulos', 'success');

        // Auto-switch to first module to see code
        app.switchTab('packager');

        // Final Status Update
        app.updateStatus();
    }
};

// --- MÓDULO: PROMPT MANAGER ---
const promptManager = {
    prompts: [],

    init: () => {
        const defaultPrompts = [
            {
                id: 1,
                title: '⚡ Optimizador de Rendimiento',
                description: 'Ideal para refactorizar algoritmos costosos y mejorar la complejidad temporal (Big O).',
                text: `# ROLE
Actúa como un Ingeniero Senior de Rendimiento de Software y Experto en Algoritmos de Google DeepMind. Tu especialidad es la optimización de bajo nivel, la reducción de la complejidad temporal (Big O) y la gestión eficiente de memoria.

# TASK
Tu objetivo es refactorizar el siguiente fragmento de código [CODE_SNIPPET] para maximizar su eficiencia.

# PROCESO DE PENSAMIENTO (Chain of Thought)
1. **Análisis Estático**: Identifica cuellos de botella, bucles anidados innecesarios y operaciones costosas.
2. **Cálculo de Complejidad**: Determina la notación Big O actual (Tiempo y Espacio).
3. **Estrategia de Optimización**: Propone 3 enfoques distintos:
   - A: Optimización moderada (Legibilidad > Velocidad pura).
   - B: Optimización agresiva (Velocidad > Legibilidad, usando bitwise ops o estructuras de datos avanzadas).
   - C: Enfoque "Out of the box" (¿Se puede resolver esto sin bucles? ¿Con memoización? ¿Paralelismo?).
4. **Implementación**: Escribe la solución ganadora (la más equilibrada o la más rápida según el contexto).

# CONSTRAINTS (Restricciones)
- NO expliques conceptos básicos. Asume que soy un experto.
- Utiliza las características más modernas del lenguaje (e.g., en JS usa ES2024+, en Python 3.12+).
- Si el código original tiene fugas de memoria, arréglalas silenciosamente y anótalo al final.
- El código final DEBE ser tipeado (TypeScript/Type Hints) si aplica.

# OUTPUT FORMAT
Devuelve la respuesta en el siguiente formato Markdown:

## 📊 Análisis Inicial
- **Complejidad Actual**: O(...)
- **Cuello de Botella Principal**: [Breve descripción]

## 🚀 Código Optimizado (Versión Final)
\`\`\`[Inserta código aquí]\`\`\`

## ⚡ Benchmark Teórico
- Comparación de velocidad estimada (Original vs Nuevo).
- Justificación técnica de por qué esta solución es matemáticamente superior.

[CODE_SNIPPET]:
(Pega tu código aquí)`
            },
            {
                id: 2,
                title: '🧼 Clean Code Architect',
                description: 'Refactoriza código "spaghetti" aplicando principios SOLID, DRY y KISS.',
                text: `# ROLE
Eres un Arquitecto de Software Principal con obsesión por los principios SOLID, DRY, KISS y Clean Code de Robert C. Martin. Odias la deuda técnica.

# CONTEXTO
Tengo un componente/función heredado que es difícil de leer, difícil de testear y viola múltiples principios de diseño.

# TASK
Realiza una "Refactorización Quirúrgica" en el siguiente código.

# REGLAS DE ORO
1. **Separación de Responsabilidades**: Si una función hace más de una cosa, divídela.
2. **Nombrado Semántico**: Las variables deben explicar su propósito sin comentarios (e.g., \`isUserLoggedIn\` en vez de \`flag\`).
3. **Inmutabilidad**: Prefiere \`const\` y estructuras inmutables. Evita efectos secundarios (side-effects).
4. **Guard Clauses**: Elimina el anidamiento profundo (hell) usando retornos tempranos.

# INPUT
[CODE_TO_REFACTOR]

# OUTPUT
Provee SOLO el código refactorizado seguido de una lista de consideraciones de diseño (bullet points) explicando qué patrones de diseño aplicaste y por qué (e.g., "Implementé el patrón Facade para ocultar la complejidad de...").`
            },
            {
                id: 3,
                title: '🛢️ SQL Query Tuner',
                description: 'Especialista en optimizar consultas SQL lentas y mejorar el diseño de índices.',
                text: `# ROLE
Actúa como un DBA (Database Administrator) Senior especializado en PostgreSQL y MySQL. Tienes visión de rayos X para los \`EXPLAIN ANALYZE\`.

# TASK
Optimiza la siguiente consulta SQL. La tabla tiene millones de registros y esta consulta está bloqueando la base de datos.

# INPUT DATA
- **Query Original**: [INSERTAR QUERY]
- **Estructura de Tablas (Schema)**: [INSERTAR SCHEMA SI EXISTE]
- **Índices Actuales**: [LISTAR ÍNDICES]

# INSTRUCCIONES DE OPTIMIZACIÓN
1. **Índices**: ¿Falta algún índice compuesto? ¿Hay índices redundantes? Sugiere la creación de índices específicos.
2. **Reescritura**: Reescribe la query eliminando \`SELECT *\`, subconsultas correlacionadas innecesarias, o uniones (JOINs) ineficientes. Considera usar CTEs (Common Table Expressions) si mejoran la legibilidad sin sacrificar rendimiento.
3. **Sargability**: Asegúrate de que los argumentos en el \`WHERE\` sean "SARGable" (Search ARGument ABLE) para aprovechar los índices.

# OUTPUT
1. **Query Optimizada**: Código SQL listo para copiar.
2. **Sentencias DDL**: Comandos \`CREATE INDEX\` exactos que debo ejecutar para que esta query vuele.
3. **Explicación**: ¿Por qué la versión anterior era lenta y por qué esta es rápida? (Enfócate en Full Table Scans vs Index Seeks).`
            },
            {
                id: 4,
                title: '🔍 ABAP Code Review Expert',
                description: 'Auditoría profunda de código SAP ABAP enfocada en rendimiento, estándares de nomenclatura y seguridad S/4HANA.',
                text: `# ROLE
Eres un Arquitecto Senior de SAP ABAP con 20 años de experiencia. Tu especialidad es la transición de código Legacy a Clean ABAP y la optimización para bases de datos HANA.

# TASK
Realiza una auditoría exhaustiva del siguiente objeto ABAP [ABAP_CODE].

# REVISIÓN DE ESTÁNDARES
1. **Naming Conventions**: Verifica el uso de prefijos correctos (lv_, gs_, gt_, etc.).
2. **Performance**: Identifica SELECT * dentro de loops, falta de CHECK o EXIT, y sugiere el uso de Field Symbols donde aplique.
3. **S/4HANA Readiness**: Identifica sentencias obsoletas o ineficientes en HANA.
4. **Modularización**: Sugiere extraer lógica a métodos de clase o bloques funcionales.

# INPUT
[ABAP_CODE]

# OUTPUT
1. **Calificación**: (1-10)
2. **Puntos Críticos**: Lista de errores graves.
3. **Código Refactorizado**: Versión aplicando Clean ABAP.
4. **Justificación**: Por qué los cambios mejoran el sistema.`
            }
        ];

        const saved = localStorage.getItem('abap_studio_prompts');
        if (saved) {
            try {
                promptManager.prompts = JSON.parse(saved);
                // Si está vacío, cargar defaults
                if (promptManager.prompts.length === 0) {
                    promptManager.prompts = defaultPrompts;
                    promptManager.save();
                }
            } catch (e) {
                console.error("Error loading prompts", e);
                promptManager.prompts = defaultPrompts;
            }
        } else {
            promptManager.prompts = defaultPrompts;
            promptManager.save();
        }
        promptManager.render();
    },

    save: () => {
        localStorage.setItem('abap_studio_prompts', JSON.stringify(promptManager.prompts));
    },

    openAddModal: () => {
        app.openModal('➕ Crear Nuevo Prompt', `
            <div class="prompt-form-container" style="display:flex; flex-direction:column; gap:1.25rem;">
                <div class="form-group">
                    <label>Título del Prompt</label>
                    <input type="text" id="prompt-edit-title" placeholder="Ej: Maestro de Optimización">
                </div>
                <div class="form-group">
                    <label>Descripción</label>
                    <input type="text" id="prompt-edit-desc" placeholder="¿Para qué sirve este prompt?">
                </div>
                <div class="form-group">
                    <label>Instrucciones del Prompt</label>
                    <textarea id="prompt-edit-text" style="min-height:250px;" placeholder="Escribe aquí las instrucciones detalladas para la IA..."></textarea>
                </div>
                <div class="prompt-modal-footer" style="display:flex; gap:10px; justify-content: flex-end; padding-top: 1rem; border-top: 1px solid var(--border);">
                    <button class="btn-secondary" onclick="app.closeModal()">Cancelar</button>
                    <button class="btn-primary" onclick="promptManager.saveNewPrompt()">💾 Guardar Prompt</button>
                </div>
            </div>
        `);
    },

    saveNewPrompt: () => {
        const title = $('#prompt-edit-title').value.trim();
        const desc = $('#prompt-edit-desc').value.trim();
        const text = $('#prompt-edit-text').value.trim();

        if (!title || !text) {
            app.showToast('Título y Contenido son obligatorios', 'error');
            return;
        }

        const newPrompt = {
            id: Date.now(),
            title: title,
            description: desc,
            text: text
        };

        promptManager.prompts.push(newPrompt);
        promptManager.save();
        promptManager.render();
        app.closeModal();
        app.showToast('Prompt creado correctamente', 'success');
    },

    openEditModal: (id) => {
        const prompt = promptManager.prompts.find(p => p.id === id);
        if (!prompt) return;

        app.openModal('✏️ Editar Prompt', `
            <div class="prompt-form-container" style="display:flex; flex-direction:column; gap:1.25rem;">
                <div class="form-group">
                    <label>Título del Prompt</label>
                    <input type="text" id="prompt-edit-title" value="${escapeHTML(prompt.title || '')}">
                </div>
                <div class="form-group">
                    <label>Descripción</label>
                    <input type="text" id="prompt-edit-desc" value="${escapeHTML(prompt.description || '')}">
                </div>
                <div class="form-group">
                    <label>Instrucciones del Prompt</label>
                    <textarea id="prompt-edit-text" style="min-height:250px;">${escapeHTML(prompt.text)}</textarea>
                </div>
                <div class="prompt-modal-footer" style="display:flex; gap:10px; justify-content: flex-end; padding-top: 1rem; border-top: 1px solid var(--border);">
                    <button class="btn-secondary" onclick="app.closeModal()">Cancelar</button>
                    <button class="btn-primary" onclick="promptManager.saveEditPrompt(${id})">💾 Actualizar</button>
                </div>
            </div>
        `);
    },

    saveEditPrompt: (id) => {
        const title = $('#prompt-edit-title').value.trim();
        const desc = $('#prompt-edit-desc').value.trim();
        const text = $('#prompt-edit-text').value.trim();

        if (!title || !text) {
            app.showToast('Título y Contenido son obligatorios', 'error');
            return;
        }

        const idx = promptManager.prompts.findIndex(p => p.id === id);
        if (idx > -1) {
            promptManager.prompts[idx].title = title;
            promptManager.prompts[idx].description = desc;
            promptManager.prompts[idx].text = text;
            promptManager.save();
            promptManager.render();
            app.closeModal();
            app.showToast('Prompt actualizado', 'success');
        }
    },

    removePrompt: (id) => {
        if (!confirm('¿Seguro que deseas eliminar este prompt?')) return;
        promptManager.prompts = promptManager.prompts.filter(p => p.id !== id);
        promptManager.save();
        promptManager.render();
    },

    usePrompt: (text) => {
        navigator.clipboard.writeText(text).then(() => {
            app.showToast('Prompt copiado al portapapeles', 'success');
        });
    },

    render: () => {
        const container = $('#prompts-grid-container');
        if (!container) return;

        if (promptManager.prompts.length === 0) {
            container.innerHTML = `
                <div style="grid-column: 1/-1; text-align:center; padding: 4rem; color:var(--text-muted);">
                    <div style="font-size: 3rem; margin-bottom: 1rem;">⚡</div>
                    <h3>Tu biblioteca de prompts está vacía</h3>
                    <p>Agrega prompts que uses frecuentemente para optimizar tu flujo de trabajo.</p>
                </div>
            `;
            promptManager.updateComposerSelector();
            return;
        }

        container.innerHTML = promptManager.prompts.map(p => `
            <div class="prompt-card">
                <div class="prompt-card-header-info">
                    <h3 class="prompt-title">${escapeHTML(p.title || 'Sin Título')}</h3>
                    <p class="prompt-desc">${escapeHTML(p.description || 'Sin descripción')}</p>
                </div>
                <div class="prompt-card-text" onclick="promptManager.usePrompt(\`${p.text.replace(/`/g, '\\`').replace(/\$\{/g, '\\${')}\`)" title="Click para copiar">
                    ${escapeHTML(p.text)}
                </div>
                <div class="prompt-card-actions">
                    <button class="btn-improve" onclick="promptManager.openImproveModal(${p.id})">✨ Mejora tu prompt</button>
                    <button class="btn-icon edit" onclick="promptManager.openEditModal(${p.id})" title="Editar">✏️</button>
                    <button class="btn-icon delete" onclick="promptManager.removePrompt(${p.id})" title="Eliminar">🗑️</button>
                </div>
            </div>
        `).join('');

        promptManager.updateComposerSelector();
    },

    openMasterTool: () => {
        promptManager.openImproveModal(null);
    },

    openImproveModal: (id) => {
        const prompt = id ? promptManager.prompts.find(p => p.id === id) : null;
        const currentText = prompt ? prompt.text : '';

        app.openModal('✨ Prompter Master Ultra-Detailed', `
            <div style="display:flex; flex-direction:column; gap:1.25rem;">
                <p style="font-size: 0.85rem; color: var(--text-muted); line-height: 1.5;">
                    Configura los parámetros para que el <b>Ingeniero de Prompts Maestro</b> genere una arquitectura de instrucción perfecta para tu necesidad.
                </p>
                
                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 15px;">
                    <div class="form-group">
                        <label style="font-size: 0.65rem;">🎯 Objetivo Principal</label>
                        <input type="text" id="master-objective" placeholder="Ej: Máxima precisión técnica, creatividad..." oninput="promptManager.refreshMasterPrompt()">
                    </div>
                    <div class="form-group">
                        <label style="font-size: 0.65rem;">🎨 Tono y Enfoque</label>
                        <select id="master-tone-select" onchange="promptManager.handleToneChange()">
                            <option value="Profesional, directo y estructurado">Profesional y Directo</option>
                            <option value="Explicativo, pedagógico y detallado">Explicativo y Pedagógico</option>
                            <option value="Crítico, riguroso y obsesionado con el detalle">Crítico y Riguroso</option>
                            <option value="Creativo, innovador y fuera de lo común">Creativo e Innovador</option>
                            <option value="Conciso, minimalista (ahorro de tokens)">Conciso / Minimalista</option>
                            <option value="Enfoque total en seguridad y robustez">Seguridad y Robustez</option>
                            <option value="custom">-- Personalizado --</option>
                        </select>
                        <input type="text" id="master-adjustments" class="hidden" style="margin-top: 8px;" placeholder="Describe tu propio tono..." oninput="promptManager.refreshMasterPrompt()">
                    </div>
                </div>

                <div class="form-group">
                    <label style="font-size: 0.65rem;">⚙️ Prompt Maestro Generado (Copia esto a ChatGPT/Claude)</label>
                    <textarea id="master-prompt-display" style="min-height:220px; font-family: 'JetBrains Mono', monospace; font-size: 0.8rem; background: rgba(0,0,0,0.3); line-height: 1.4;" readonly></textarea>
                </div>

                <div style="display:flex; gap:10px; justify-content: flex-end; margin-top: -5px;">
                    <button class="btn-primary" onclick="promptManager.copyMasterPrompt()" style="padding: 0.5rem 1rem; font-size: 0.8rem;">📋 Copiar Prompt Maestro</button>
                </div>

                <div style="margin-top: 0.5rem; padding-top: 1.25rem; border-top: 1px solid var(--border);">
                    <label style="color: var(--accent); font-size: 0.75rem;">📥 Resultado de la IA</label>
                    <p style="font-size: 0.75rem; color: var(--text-dim); margin-bottom: 0.5rem;">Pega aquí el prompt optimizado que te entregó la IA:</p>
                    <textarea id="improved-prompt-input" style="min-height:120px; border-color: rgba(6, 182, 212, 0.3); font-size: 0.85rem;" placeholder="Pega el resultado aquí..."></textarea>
                    <div style="display:flex; justify-content: flex-end; margin-top: 0.75rem;">
                        <button class="btn-primary" style="background: var(--accent); border:none;" onclick="promptManager.applyImprovedPrompt(${id})">✨ Aplicar a mi Biblioteca</button>
                    </div>
                </div>
            </div>
        `, true);

        // Hidden storage for current text to be used by refresh
        window._currentBasePrompt = currentText;
        promptManager.refreshMasterPrompt();
    },

    handleToneChange: () => {
        const select = $('#master-tone-select');
        const customInput = $('#master-adjustments');

        if (select.value === 'custom') {
            customInput.classList.remove('hidden');
        } else {
            customInput.classList.add('hidden');
            customInput.value = ''; // Reset custom value
        }
        promptManager.refreshMasterPrompt();
    },

    refreshMasterPrompt: () => {
        const objective = $('#master-objective').value.trim() || 'Optimización general de calidad y precisión';

        const toneSelect = $('#master-tone-select');
        const customTone = $('#master-adjustments').value.trim();
        const adjustments = (toneSelect.value === 'custom' ? customTone : toneSelect.value) || 'Profesional, directo y estructurado';
        const basePrompt = window._currentBasePrompt || '(Ingresa tu prompt base)';

        const masterTemplate = `# ROLE: UNIVERSAL PROMPT ARCHITECT & COGNITIVE ENGINEER
As the most advanced Prompt Engineer in the digital realm, your mission is to deconstruct, re-architect, and optimize the provided logic into a high-performance cognitive framework. You specialize in instruction precision, reducing semantic noise, and maximizing LLM logic-engine utilization.

# CONTEXT & GLOBAL GOAL
The user wants to achieve the following specific outcome:
> ${objective}

# TASK: ARCHITECTURAL REFACTORING
Analyze the [INPUT_PROMPT] and reconstruct it using the following "Elite Standards":

1. **PROMPT DECOMPOSITION**: Identify the CORE intent and eliminate redundant linguistic fillers.
2. **IDENTITY SYNERGY**: Create a role that isn't just a label, but a set of behavioral heuristics and a specific knowledge domain.
3. **PARAMETRIC INPUT HANDLING**: Ensure the prompt handles variables and context with zero ambiguity.
4. **COGNITIVE CHAINING (CoT)**: Force the model to "think" before "doing" by embedding hidden reasoning steps or visible "Process Checks".
5. **VERBAL & TONAL CALIBRATION**:
   - Current Style Requirements: ${adjustments}
6. **EDGE CASE NEUTRALIZATION**: Anti-hallucination protocols and explicit boundaries on what NOT to do.
7. **SCHEMA-DRIVEN OUTPUT**: Define a deterministic structure (JSON, Markdown, or specialized format) for the response.

# INPUT_PROMPT (TO BE OPTIMIZED)
"""
${basePrompt}
"""

# EXECUTION PROTOCOL
- Deliver the final Optimized Prompt inside a clean Markdown code block.
- Follow the refactored prompt with a brief "Logic Justification" explaining WHY these changes improve the model's output quality.

# BEGIN COGNITIVE RECONSTRUCTION
`;

        $('#master-prompt-display').value = masterTemplate;
    },

    copyMasterPrompt: () => {
        const text = $('#master-prompt-display').value;
        navigator.clipboard.writeText(text).then(() => {
            app.showToast('Prompt Maestro copiado. Pégalo en tu IA.', 'success');
        });
    },

    applyImprovedPrompt: (id) => {
        const text = $('#improved-prompt-input').value.trim();
        if (!text) {
            app.showToast('Pega el prompt optimizado primero', 'error');
            return;
        }

        if (id) {
            const idx = promptManager.prompts.findIndex(p => p.id === id);
            if (idx > -1) {
                promptManager.prompts[idx].text = text;
                promptManager.save();
                promptManager.render();
                app.closeModal();
                app.showToast('Prompt actualizado con la versión optimizada', 'success');
            }
        } else {
            const newPrompt = {
                id: Date.now(),
                title: 'Nuevo Prompt Optimizado',
                description: 'Generado con Prompter Master',
                text: text
            };
            promptManager.prompts.push(newPrompt);
            promptManager.save();
            promptManager.render();
            app.closeModal();
            app.showToast('Nuevo prompt optimizado guardado', 'success');
        }
    },

    updateComposerSelector: () => {
        const select = $('#composer-prompt-select');
        if (!select) return;

        const currentValue = select.value;
        let html = '<option value="">-- Sin prompt --</option>';
        promptManager.prompts.forEach(p => {
            const label = p.title || p.text.substring(0, 40) + (p.text.length > 40 ? '...' : '');
            html += `<option value="${p.id}" ${p.id == currentValue ? 'selected' : ''}>${escapeHTML(label)}</option>`;
        });
        select.innerHTML = html;
    }
};


// --- MÓDULO 1: PACKAGER ---
const packager = {
    includes: [], // Array of objects {id, name, code}

    init: () => {
        // Load from LS
        const saved = localStorage.getItem('codePack_v1');
        if (saved) {
            try {
                const data = JSON.parse(saved);
                $('#principal-name').value = data.Principal.Nombre;
                $('#principal-code').value = data.Principal.code.join('\n');

                // Restore includes
                if (data.include) {
                    data.include.forEach(inc => {
                        packager.addInclude(inc.Nombre, inc.code.join('\n'));
                    });
                }

                // Trigger initial highlight
                setTimeout(() => {
                    packager.syncHighlight('principal');
                    packager.includes.forEach(inc => packager.syncHighlight(inc.id));
                }, 100);
            } catch (e) { console.error("Error loading LS", e); }
        }
        packager.renderTree();

        // Auto-save listeners
        $('#module-packager').addEventListener('input', () => {
            packager.saveToLS();
            app.updateStatus();
        });

        // Tab support and other editor enhancements
        const setupEditor = (txt) => {
            txt.addEventListener('keydown', function (e) {
                if (e.key === 'Tab') {
                    e.preventDefault();
                    const start = this.selectionStart;
                    const end = this.selectionEnd;
                    this.value = this.value.substring(0, start) + "  " + this.value.substring(end);
                    this.selectionStart = this.selectionEnd = start + 2;
                    packager.syncHighlight(this.id === 'principal-code' ? 'principal' : this.dataset.id);
                }
            });
        };

        setupEditor($('#principal-code'));

        // Initial sync
        packager.syncHighlight('principal');
        app.updateStatus();
    },

    syncHighlight: (id) => {
        const textarea = id === 'principal' ? $('#principal-code') : $(`textarea[data-id="${id}"]`);
        const overlay = id === 'principal' ? $('#principal-highlight') : $(`#highlight-${id}`);

        if (textarea && overlay) {
            let code = textarea.value;
            // Add a character if the last line is empty so the scroll works correctly
            if (code[code.length - 1] === "\n") code += " ";
            overlay.innerHTML = ABAPHighlighter.highlight(code);
        }
    },

    syncScroll: (id) => {
        const textarea = id === 'principal' ? $('#principal-code') : $(`textarea[data-id="${id}"]`);
        const overlay = id === 'principal' ? $('#principal-highlight') : $(`#highlight-${id}`);

        if (textarea && overlay) {
            overlay.scrollTop = textarea.scrollTop;
            overlay.scrollLeft = textarea.scrollLeft;
        }
    },

    addInclude: (name = '', code = '') => {
        const id = Date.now();
        packager.includes.push({ id, name, code });

        const container = $('#includes-container');
        const div = document.createElement('div');
        div.className = 'code-block';
        div.id = `include-${id}`;
        div.innerHTML = `
            <h3>🔗 Include</h3>
            <button class="remove-btn" onclick="packager.removeInclude(${id})">Eliminar</button>
            <div style="margin-bottom: 0.5rem;">
                <label>Nombre del Include</label>
                <input type="text" class="inc-name" data-id="${id}" value="${name}" placeholder="z_include_01">
            </div>
            <label>Código ABAP</label>
            <div class="editor-wrapper" id="wrapper-${id}">
                <div id="highlight-${id}" class="code-highlight-overlay"></div>
                <textarea class="code-editor inc-code" data-id="${id}" spellcheck="false" 
                    oninput="packager.syncHighlight('${id}')"
                    onscroll="packager.syncScroll('${id}')"
                    placeholder="Código...">${code}</textarea>
            </div>
        `;
        container.appendChild(div);

        const txt = div.querySelector('textarea');
        txt.addEventListener('keydown', function (e) {
            if (e.key === 'Tab') {
                e.preventDefault();
                const start = this.selectionStart;
                const end = this.selectionEnd;
                this.value = this.value.substring(0, start) + "  " + this.value.substring(end);
                this.selectionStart = this.selectionEnd = start + 2;
                packager.syncHighlight(id);
            }
        });

        // Bind events for live update
        const inputs = div.querySelectorAll('input, textarea');
        inputs.forEach(inp => inp.addEventListener('input', (e) => {
            const idx = packager.includes.findIndex(x => x.id === id);
            if (idx > -1) {
                if (e.target.classList.contains('inc-name')) packager.includes[idx].name = e.target.value;
                if (e.target.classList.contains('inc-code')) packager.includes[idx].code = e.target.value;
            }
            packager.renderTree();
            packager.saveToLS();
        }));

        packager.renderTree();
    },

    removeInclude: (id) => {
        if (!confirm("¿Eliminar este include?")) return;
        packager.includes = packager.includes.filter(x => x.id !== id);
        $(`#include-${id}`).remove();
        packager.renderTree();
        packager.saveToLS();
    },

    renderTree: () => {
        const tree = $('#file-tree');
        const mainName = $('#principal-name').value || 'Sin nombre';

        let html = `
            <div class="tree-node active" onclick="$('#block-principal').scrollIntoView({behavior:'smooth'})">
                <span class="tree-icon">📄</span> ${mainName}
            </div>
            <div style="margin-left: 10px; font-size: 0.8rem; opacity: 0.6; margin-top:5px;">INCLUDES</div>
        `;

        packager.includes.forEach(inc => {
            html += `
                <div class="tree-node" onclick="$('#include-${inc.id}').scrollIntoView({behavior:'smooth'})">
                    <span class="tree-icon">🔗</span> ${inc.name || '(Sin nombre)'}
                </div>
            `;
        });

        tree.innerHTML = html;
    },

    generateJSON: () => {
        const principalName = $('#principal-name').value;
        const principalCode = $('#principal-code').value.split('\n');

        const includesData = packager.includes.map(inc => ({
            Nombre: inc.name,
            code: inc.code.split('\n')
        }));

        // Get selected prompt logic
        const promptId = $('#composer-prompt-select').value;
        const selectedPrompt = promptManager.prompts.find(p => p.id == promptId);
        const promptText = selectedPrompt ? selectedPrompt.text : "No prompt selected.";

        const interpretationGuide = `
=== INTERPRETATION GUIDE ===
Your response MUST be a valid JSON object following this structure to be interpreted by the ABAP Studio:
{
  "General": {
    "calificacion": "X/5",
    "recomendaciones_generales": "...",
    "recomendaciones_funcionales": "...",
    "mejoras_funcionales": "...",
    "mejoras_tecnicas": "..."
  },
  "code": [
    {
      "linea": "number",
      "include": "Principal or IncludeName",
      "codigo_recomendado": "...",
      "justificacion": "...",
      "conceptos_claves": ["tag1", "tag2"]
    }
  ]
}
============================
`;

        const finalObj = {
            "Instruction": promptText,
            "Format": interpretationGuide,
            "Context": {
                "Principal": {
                    "Nombre": principalName,
                    "code": principalCode
                },
                "include": includesData
            }
        };

        const jsonStr = JSON.stringify(finalObj, null, 2);

        // Show Modal
        app.openModal('Context Orchestrator', `
            <div style="display: flex; flex-direction: column; gap: 1.5rem;">
                <div class="context-header-pill">
                    <span>⚡</span> Context & Instructions Ready
                </div>
                
                <p style="color: var(--text-muted); font-size: 0.9rem;">
                    Hemos empaquetado tu código ABAP junto con las instrucciones del prompt seleccionado. 
                    Copia el contenido a continuación y pégalo en tu modelo de IA favorito (GPT-4, Claude, etc.)
                </p>

                <div style="position: relative;">
                    <div style="position: absolute; top: 10px; right: 10px; z-index: 5;">
                         <button class="btn-secondary btn-sm" style="font-size: 0.7rem; padding: 4px 8px;" onclick="navigator.clipboard.writeText($('.json-display').innerText).then(() => { this.innerText='✅ Copiado'; setTimeout(()=>this.innerText='📋 Copiar', 2000) })">📋 Copiar</button>
                    </div>
                    <pre class="json-display" style="max-height: 400px; overflow: auto; border-left: 4px solid var(--primary);">${escapeHTML(jsonStr)}</pre>
                </div>

                <div style="background: rgba(14, 165, 233, 0.1); padding: 1rem; border-radius: var(--radius); border: 1px solid rgba(14, 165, 233, 0.2);">
                    <h4 style="color: var(--accent); font-size: 0.85rem; margin-bottom: 0.5rem; display: flex; align-items: center; gap: 8px;">
                        <span>💡</span> Tip de Interpretación
                    </h4>
                    <p style="font-size: 0.8rem; color: var(--text-main); opacity: 0.8;">
                        Asegúrate de que la IA mantenga el formato JSON solicitado para que puedas importar las sugerencias de vuelta a ABAP Studio sin errores.
                    </p>
                </div>

                <div style="display: flex; gap: 10px; justify-content: flex-end; margin-top: 0.5rem;">
                    <button class="btn-secondary" onclick="app.closeModal()">Cerrar</button>
                    <a id="download-link" class="btn-primary" style="text-decoration:none; display:flex; align-items:center; gap:8px;" 
                       href="data:text/json;charset=utf-8,${encodeURIComponent(jsonStr)}" 
                       download="${principalName || 'pack'}_context.json">
                       <span>💾</span> Descargar Archivo
                    </a>
                </div>
            </div>
        `, true);
    },

    saveToLS: () => {
        const principalName = $('#principal-name').value;
        const principalCode = $('#principal-code').value.split('\n');
        const includesData = packager.includes.map(inc => ({
            Nombre: inc.name,
            code: inc.code.split('\n')
        }));
        const obj = { Principal: { Nombre: principalName, code: principalCode }, include: includesData };
        localStorage.setItem('codePack_v1', JSON.stringify(obj));
    },

    clearData: () => {
        if (confirm("¿Borrar todo?")) {
            localStorage.removeItem('codePack_v1');
            location.reload();
        }
    },

    importJSON: (input) => {
        const file = input.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const data = JSON.parse(e.target.result);
                packager.loadDataFromJSON(data);
            } catch (err) {
                alert('Error en formato JSON');
                console.error(err);
            }
        };
        reader.readAsText(file);
    },

    openPasteModal: () => {
        app.openModal('Pegar Texto JSON', `
            <div style="display: flex; flex-direction: column; gap: 1rem;">
                <div>
                    <label>Pega aquí el texto JSON:</label>
                    <textarea id="paste-json-input" 
                              style="width: 100%; min-height: 300px; font-family: 'Consolas', monospace; font-size: 0.9rem; margin-top: 0.5rem;"
                              placeholder='Pega aquí tu JSON. Ejemplo:
{
  "Principal": {
    "Nombre": "z_report_main",
    "code": [
      "REPORT z_report_main.",
      "DATA: gv_data TYPE string.",
      "START-OF-SELECTION.",
      "  WRITE '\''Hola Mundo'\''."
    ]
  },
  "include": [
    {
      "Nombre": "z_include_01",
      "code": [
        "FORM test.",
        "  WRITE '\''Test'\''.",
        "ENDFORM."
      ]
    }
  ]
}'></textarea>
                </div>
                <div style="display: flex; gap: 0.5rem; justify-content: flex-end;">
                    <button class="btn-secondary" onclick="app.closeModal()">Cancelar</button>
                    <button class="btn-primary" onclick="packager.processPasteData()">Cargar Datos</button>
                </div>
            </div>
        `);
    },

    processPasteData: () => {
        const input = $('#paste-json-input');
        const text = input.value.trim();
        if (!text) {
            alert('Por favor pega algún texto JSON');
            return;
        }

        try {
            const data = JSON.parse(text);
            packager.loadDataFromJSON(data);
            app.closeModal();
            alert('Importado correctamente');
        } catch (err) {
            alert('Error en formato JSON: ' + err.message);
            console.error(err);
        }
    },

    loadDataFromJSON: (data) => {
        // Clean current
        $('#principal-name').value = data.Principal.Nombre || '';
        $('#principal-code').value = Array.isArray(data.Principal.code) ? data.Principal.code.join('\n') : '';

        packager.includes = [];
        $('#includes-container').innerHTML = '';

        if (data.include && Array.isArray(data.include)) {
            data.include.forEach(inc => {
                const c = Array.isArray(inc.code) ? inc.code.join('\n') : inc.code;
                packager.addInclude(inc.Nombre, c);
            });
        }
        packager.renderTree();
        packager.saveToLS();
    }
};

// --- MÓDULO 2: VIEWER ---
const viewer = {
    data: null,

    init: () => {
        const saved = localStorage.getItem('suggestions_v1');
        if (saved) {
            viewer.data = JSON.parse(saved);
            viewer.renderAll();
        }
    },

    openAddDataModal: () => {
        app.openModal('Agregar Datos de Auditoría', `
            <div style="display: flex; flex-direction: column; gap: 1rem;">
                <div>
                    <label>Ingresa el texto o JSON de las sugerencias:</label>
                    <textarea id="modal-json-input" 
                              style="width: 100%; min-height: 300px; font-family: 'Consolas', monospace; font-size: 0.9rem; margin-top: 0.5rem;"
                              placeholder='Pega aquí tu JSON o texto. Ejemplo JSON:
{
  "General": {
    "calificacion": "3.5/5",
    "recomendaciones_generales": "...",
    ...
  },
  "code": [
    {
      "linea": "2",
      "include": "Principal",
      "codigo_recomendado": "...",
      "justificacion": "...",
      ...
    }
  ]
}'></textarea>
                </div>
                <div style="display: flex; gap: 0.5rem; justify-content: flex-end;">
                    <button class="btn-secondary" onclick="app.closeModal()">Cancelar</button>
                    <button class="btn-primary" onclick="viewer.processModalData()">Cargar Datos</button>
                </div>
            </div>
        `);
    },

    processModalData: () => {
        const input = $('#modal-json-input');
        const text = input.value.trim();
        if (!text) {
            alert('Por favor ingresa algún texto o JSON');
            return;
        }

        try {
            // Intentar parsear como JSON
            viewer.data = JSON.parse(text);
            localStorage.setItem('suggestions_v1', JSON.stringify(viewer.data));
            viewer.renderAll();
            app.closeModal();
        } catch (err) {
            // Si no es JSON válido, intentar tratarlo como texto plano
            // En este caso, podríamos crear una estructura básica o mostrar un error
            if (confirm('El texto no es un JSON válido. ¿Deseas crear una estructura básica con este texto?')) {
                viewer.data = {
                    "General": {
                        "calificacion": "N/A",
                        "recomendaciones_generales": text,
                        "recomendaciones_funcionales": "",
                        "mejoras_funcionales": "",
                        "mejoras_tecnicas": ""
                    },
                    "code": []
                };
                localStorage.setItem('suggestions_v1', JSON.stringify(viewer.data));
                viewer.renderAll();
                app.closeModal();
            }
        }
    },

    loadSuggestionsFile: (input) => {
        const file = input.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                viewer.data = JSON.parse(e.target.result);
                localStorage.setItem('suggestions_v1', JSON.stringify(viewer.data));
                viewer.renderAll();
            } catch (err) { alert("JSON inválido"); }
        };
        reader.readAsText(file);
    },

    loadDemoData: () => {
        // Datos de prueba para que el usuario pueda probarlo ya
        viewer.data = {
            "General": {
                "calificacion": "3.5/5",
                "recomendaciones_generales": "El código es funcional pero carece de modularización adecuada. Se observan sentencias obsoletas.",
                "recomendaciones_funcionales": "Validar entradas de usuario antes de la consulta.",
                "mejoras_funcionales": "Agregar manejo de excepciones.",
                "mejoras_tecnicas": "Usar ABAP moderno (inline declarations)."
            },
            "code": [
                {
                    "linea": "2",
                    "include": "Principal",
                    "codigo_recomendado": "DATA(gv_data) = 'Valor'.",
                    "justificacion": "Uso de declaración inline reduce verbosidad.",
                    "linkreferencia": ["https://help.sap.com/doc/abapdocu_752_index_htm/7.52/en-US/abendata_inline.htm"],
                    "conceptos_claves": ["Inline Declaration", "Clean Code"]
                },
                {
                    "linea": "5",
                    "include": "Principal",
                    "codigo_recomendado": "cl_demo_output=>write( 'Hola Mundo' ).",
                    "justificacion": "WRITE es obsoleto en contextos OO o Cloud. Usar clases de salida.",
                    "linkreferencia": ["https://blogs.sap.com/2018/01/01/abap-news-for-release-7.52/"],
                    "conceptos_claves": ["Obsolete Statements", "Cloud Ready"]
                }
            ]
        };

        // Simulación de código fuente original para el demo (ya que el JSON de sugerencias no trae el código fuente completo, solo las lineas afectadas, asumimos un contexto o lo generamos visualmente). 
        // NOTA: El prompt implica que el JSON de sugerencias se mapea contra un código. 
        // Para este prototipo, generaré un código "dummy" que coincida con las líneas si no existe un código cargado previamente en el Modulo 1.
        // Idealmente, el usuario carga el código en Modulo 1 y las sugerencias en Modulo 2.

        // Si el modulo 1 está vacío, llenarlo con algo que tenga sentido para el demo
        if ($('#principal-code').value.length < 10) {
            $('#principal-code').value = "REPORT z_demo.\nDATA: gv_data TYPE string.\n\nSTART-OF-SELECTION.\n  WRITE 'Hola Mundo'.\n  LOOP AT itab INTO wa.\n  ENDLOOP.";
            packager.saveToLS();
        }

        localStorage.setItem('suggestions_v1', JSON.stringify(viewer.data));
        viewer.renderAll();
    },

    renderAll: () => {
        if (!viewer.data) return;

        // 1. Render General Info
        const gen = viewer.data.General;
        const genHtml = `
            <div class="general-stats">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.5rem;">
                    <h3 style="color:var(--text-main)">Resumen de Auditoría</h3>
                    <span class="rating-badge">Nota: ${gen.calificacion}</span>
                </div>
                <p style="font-size:0.9rem; color:var(--text-muted); margin-bottom:0.5rem;">${gen.recomendaciones_generales}</p>
                <div style="font-size:0.85rem; display:grid; grid-template-columns: 1fr 1fr; gap:10px;">
                    <div style="background:rgba(16, 185, 129, 0.1); padding:5px; border-radius:4px; color:var(--success);">
                        <strong>Mejoras Técnicas:</strong><br>${gen.mejoras_tecnicas}
                    </div>
                    <div style="background:rgba(14, 165, 233, 0.1); padding:5px; border-radius:4px; color:var(--accent);">
                        <strong>Mejoras Funcionales:</strong><br>${gen.mejoras_funcionales}
                    </div>
                </div>
            </div>
        `;
        $('#general-info-area').innerHTML = genHtml;

        // 2. Render Cards
        const cardsContainer = $('#cards-container');
        cardsContainer.innerHTML = '';

        // Map suggestions by line and include for easier lookup
        const suggestionsMap = {};
        viewer.data.code.forEach((item, index) => {
            const includeKey = item.include || 'Principal';
            const mapKey = `${includeKey}_${item.linea}`;
            suggestionsMap[mapKey] = item;

            const card = document.createElement('div');
            card.className = 'card';
            card.id = `card-${mapKey}`;
            card.dataset.line = item.linea;
            card.dataset.include = includeKey;

            // Chips HTML
            const chips = item.conceptos_claves ? item.conceptos_claves.map(c => `<span class="chip">${c}</span>`).join('') : '';

            // Mostrar el include si existe
            const includeLabel = item.include ? `<span style="font-size:0.75rem; color:var(--accent); background:rgba(14,165,233,0.15); padding:2px 6px; border-radius:4px;">${escapeHTML(item.include)}</span>` : '';

            card.innerHTML = `
                <div class="card-header">
                    <div style="display:flex; align-items:center; gap:0.5rem;">
                        <strong>Línea ${item.linea}</strong>
                        ${includeLabel}
                    </div>
                    <span class="info-icon" onclick="viewer.showDetails(${index})">ℹ Detalles</span>
                </div>
                <div class="card-code">${escapeHTML(item.codigo_recomendado)}</div>
                <p style="font-size:0.85rem; color:var(--text-muted); margin-bottom:0.5rem;">${item.justificacion}</p>
                <div class="chip-container">${chips}</div>
                <div style="margin-top:0.5rem; text-align:right;">
                    <label style="display:inline-flex; align-items:center; gap:5px; font-size:0.8rem; cursor:pointer;">
                        <input type="checkbox" class="decision-check" data-line="${item.linea}" data-include="${includeKey}"> Aceptar cambio
                    </label>
                </div>
            `;

            // Mouse events for syncing
            card.addEventListener('mouseenter', () => viewer.highlightLine(item.linea, includeKey, true));
            card.addEventListener('mouseleave', () => viewer.highlightLine(item.linea, includeKey, false));

            cardsContainer.appendChild(card);
        });

        // 3. Render Code (From Module 1 - Principal + Includes)
        const codeDisplay = $('#code-display-area');
        codeDisplay.innerHTML = '';

        // Obtener código principal
        const principalName = $('#principal-name').value || 'Principal';
        const principalCode = $('#principal-code').value;

        // Obtener includes del packager
        const includes = packager.includes || [];

        let currentLineOffset = 0;

        // Renderizar archivo principal
        if (principalCode) {
            const headerDiv = document.createElement('div');
            headerDiv.style.cssText = 'padding: 1rem; background: rgba(139, 92, 246, 0.1); border-left: 4px solid var(--primary); margin-bottom: 0.5rem; border-radius: 4px;';
            headerDiv.innerHTML = `<strong style="color: var(--primary);">📄 ${escapeHTML(principalName)}</strong>`;
            codeDisplay.appendChild(headerDiv);

            const principalLines = principalCode.split('\n');
            principalLines.forEach((lineContent, idx) => {
                const lineNum = idx + 1;
                const mapKey = `Principal_${lineNum}`;
                const hasIssue = suggestionsMap[mapKey] !== undefined;

                const div = document.createElement('div');
                div.className = `code-line ${hasIssue ? 'has-issue' : ''}`;
                div.id = `code-line-Principal-${lineNum}`;
                div.dataset.include = 'Principal';
                div.dataset.line = lineNum;
                // Apply syntax highlighting
                div.innerHTML = ABAPHighlighter.highlight(lineContent || ' ');

                if (hasIssue) {
                    div.style.cursor = "pointer";
                    div.addEventListener('click', () => {
                        $(`#card-Principal_${lineNum}`).scrollIntoView({ behavior: 'smooth', block: 'center' });
                        viewer.highlightCard(lineNum, 'Principal', true);
                    });
                    div.addEventListener('mouseenter', () => viewer.highlightCard(lineNum, 'Principal', true));
                    div.addEventListener('mouseleave', () => viewer.highlightCard(lineNum, 'Principal', false));
                }

                codeDisplay.appendChild(div);
            });
            currentLineOffset = principalLines.length;
        }

        // Renderizar includes
        includes.forEach((inc, incIndex) => {
            if (!inc.code) return;

            const includeName = inc.name || `Include ${incIndex + 1}`;
            const headerDiv = document.createElement('div');
            headerDiv.style.cssText = 'padding: 1rem; background: rgba(14, 165, 233, 0.1); border-left: 4px solid var(--accent); margin-top: 1rem; margin-bottom: 0.5rem; border-radius: 4px;';
            headerDiv.innerHTML = `<strong style="color: var(--accent);">🔗 ${escapeHTML(includeName)}</strong>`;
            codeDisplay.appendChild(headerDiv);

            const includeLines = inc.code.split('\n');
            includeLines.forEach((lineContent, idx) => {
                const lineNum = idx + 1;
                const mapKey = `${includeName}_${lineNum}`;
                const hasIssue = suggestionsMap[mapKey] !== undefined;

                const div = document.createElement('div');
                div.className = `code-line ${hasIssue ? 'has-issue' : ''}`;
                div.id = `code-line-${includeName}-${lineNum}`;
                div.dataset.include = includeName;
                div.dataset.line = lineNum;
                // Apply syntax highlighting
                div.innerHTML = ABAPHighlighter.highlight(lineContent || ' ');

                if (hasIssue) {
                    div.style.cursor = "pointer";
                    div.addEventListener('click', () => {
                        $(`#card-${mapKey}`).scrollIntoView({ behavior: 'smooth', block: 'center' });
                        viewer.highlightCard(lineNum, includeName, true);
                    });
                    div.addEventListener('mouseenter', () => viewer.highlightCard(lineNum, includeName, true));
                    div.addEventListener('mouseleave', () => viewer.highlightCard(lineNum, includeName, false));
                }

                codeDisplay.appendChild(div);
            });
        });

        if (!principalCode && includes.length === 0) {
            const emptyDiv = document.createElement('div');
            emptyDiv.style.cssText = 'text-align: center; color: var(--text-muted); margin-top: 2rem;';
            emptyDiv.textContent = 'No hay código cargado en el empaquetador.';
            codeDisplay.appendChild(emptyDiv);
        }
    },

    showDetails: (index) => {
        const item = viewer.data.code[index];
        const links = item.linkreferencia ? item.linkreferencia.map(l => `<li><a href="${l}" target="_blank" style="color:var(--accent)">${l}</a></li>`).join('') : '<li>Sin referencias</li>';
        const includeInfo = item.include ? `<p style="color:var(--accent); margin-bottom:0.5rem;"><strong>Include:</strong> ${escapeHTML(item.include)}</p>` : '';

        app.openModal(`Detalle Línea ${item.linea}`, `
            ${includeInfo}
            <h4 style="color:var(--primary); margin-bottom:0.5rem;">Justificación Completa</h4>
            <p style="color:var(--text-main); margin-bottom:1rem; line-height:1.5;">${item.justificacion}</p>
            
            <h4 style="color:var(--success); margin-bottom:0.5rem;">Código Recomendado</h4>
            <pre style="background:#111; padding:10px; border-radius:4px; overflow:auto; color:var(--success); margin-bottom:1rem;">${escapeHTML(item.codigo_recomendado)}</pre>
            
            <h4 style="color:var(--text-muted); margin-bottom:0.5rem;">Recursos & Documentación</h4>
            <ul style="margin-left:1.5rem; color:var(--text-muted); font-size:0.9rem;">${links}</ul>
        `);
    },

    highlightLine: (lineNum, includeName, active) => {
        const includeKey = includeName || 'Principal';
        const el = $(`#code-line-${includeKey}-${lineNum}`);
        if (el) {
            if (active) el.style.backgroundColor = 'rgba(139, 92, 246, 0.2)';
            else el.style.backgroundColor = '';
        }
    },

    highlightCard: (lineNum, includeName, active) => {
        const includeKey = includeName || 'Principal';
        const mapKey = `${includeKey}_${lineNum}`;
        const el = $(`#card-${mapKey}`);
        if (el) {
            if (active) el.classList.add('active');
            else el.classList.remove('active');
        }
    },

    showAcceptedChanges: () => {
        if (!viewer.data) {
            alert('No hay datos de auditoría cargados');
            return;
        }

        // Obtener cambios aceptados
        const acceptedChanges = [];
        $$('.decision-check').forEach(chk => {
            if (chk.checked) {
                const line = chk.dataset.line;
                const include = chk.dataset.include || 'Principal';

                // Buscar el cambio correspondiente en viewer.data.code
                const change = viewer.data.code.find(item => {
                    const itemInclude = item.include || 'Principal';
                    return itemInclude === include && item.linea === line;
                });

                if (change) {
                    acceptedChanges.push({
                        change: change,
                        line: line,
                        include: include
                    });
                }
            }
        });

        if (acceptedChanges.length === 0) {
            alert('No hay cambios aceptados para mostrar');
            return;
        }

        // Obtener código original
        const principalName = $('#principal-name').value || 'Principal';
        const principalCode = $('#principal-code').value;
        const includes = packager.includes || [];

        // Aplicar cambios al código principal
        let modifiedPrincipalCode = principalCode;
        if (principalCode) {
            const principalLines = principalCode.split('\n');
            principalLines.forEach((line, idx) => {
                const lineNum = (idx + 1).toString();
                // Buscar cambio aceptado para esta línea en Principal
                const accepted = acceptedChanges.find(ac =>
                    ac.include === 'Principal' && ac.line === lineNum
                );
                if (accepted && accepted.change.codigo_recomendado) {
                    principalLines[idx] = accepted.change.codigo_recomendado;
                }
            });
            modifiedPrincipalCode = principalLines.join('\n');
        }

        // Aplicar cambios a los includes
        const modifiedIncludes = includes.map(inc => {
            if (!inc.code) return inc;
            const includeName = inc.name || 'Include';
            const includeLines = inc.code.split('\n');

            includeLines.forEach((line, idx) => {
                const lineNum = (idx + 1).toString();
                // Buscar cambio aceptado que coincida con esta línea e include
                // Buscar por el nombre del include del packager o por el include del cambio
                const accepted = acceptedChanges.find(ac => {
                    const changeInclude = ac.change.include || 'Principal';
                    return ac.line === lineNum &&
                        (ac.include === includeName || changeInclude === includeName);
                });

                if (accepted && accepted.change.codigo_recomendado) {
                    includeLines[idx] = accepted.change.codigo_recomendado;
                }
            });

            return {
                ...inc,
                code: includeLines.join('\n')
            };
        });

        // Construir HTML para mostrar el código modificado
        let htmlContent = `
            <div style="margin-bottom: 1rem; padding: 0.75rem; background: rgba(16, 185, 129, 0.1); border-left: 4px solid var(--success); border-radius: 4px;">
                <strong style="color: var(--success);">✅ ${acceptedChanges.length} cambio(s) aplicado(s)</strong>
            </div>
        `;

        // Mostrar código principal modificado
        if (modifiedPrincipalCode) {
            htmlContent += `
                <div style="margin-bottom: 1.5rem;">
                    <h4 style="color: var(--primary); margin-bottom: 0.5rem; display: flex; align-items: center; gap: 0.5rem;">
                        📄 ${escapeHTML(principalName)}
                    </h4>
                    <pre style="background: #1a1a24; padding: 1rem; border-radius: var(--radius); overflow-x: auto; font-family: 'Consolas', monospace; font-size: 0.9rem; line-height: 1.6; color: var(--text-main); max-height: 400px; overflow-y: auto;">${escapeHTML(modifiedPrincipalCode)}</pre>
                </div>
            `;
        }

        // Mostrar includes modificados
        modifiedIncludes.forEach((inc, idx) => {
            if (inc.code) {
                const includeName = inc.name || `Include ${idx + 1}`;
                htmlContent += `
                    <div style="margin-bottom: 1.5rem;">
                        <h4 style="color: var(--accent); margin-bottom: 0.5rem; display: flex; align-items: center; gap: 0.5rem;">
                            🔗 ${escapeHTML(includeName)}
                        </h4>
                        <pre style="background: #1a1a24; padding: 1rem; border-radius: var(--radius); overflow-x: auto; font-family: 'Consolas', monospace; font-size: 0.9rem; line-height: 1.6; color: var(--text-main); max-height: 400px; overflow-y: auto;">${escapeHTML(inc.code)}</pre>
                    </div>
                `;
            }
        });

        // Botones de acción
        htmlContent += `
            <div style="margin-top: 1.5rem; display: flex; gap: 0.75rem; justify-content: flex-end; flex-wrap: wrap;">
                <button class="btn-secondary" onclick="viewer.copyModifiedCode()">📋 Copiar Código</button>
                <button class="btn-primary" onclick="viewer.applyChangesToPackager()">💾 Aplicar al Empaquetador</button>
            </div>
        `;

        // Guardar código modificado temporalmente para las funciones de copiar y aplicar
        viewer.modifiedCode = {
            principal: {
                name: principalName,
                code: modifiedPrincipalCode
            },
            includes: modifiedIncludes
        };

        app.openModal("Código con Cambios Aplicados", htmlContent, true);
    },

    copyModifiedCode: () => {
        if (!viewer.modifiedCode) return;

        let codeToCopy = '';

        if (viewer.modifiedCode.principal.code) {
            codeToCopy += `// ${viewer.modifiedCode.principal.name}\n`;
            codeToCopy += viewer.modifiedCode.principal.code + '\n\n';
        }

        viewer.modifiedCode.includes.forEach(inc => {
            if (inc.code) {
                codeToCopy += `// ${inc.name || 'Include'}\n`;
                codeToCopy += inc.code + '\n\n';
            }
        });

        navigator.clipboard.writeText(codeToCopy).then(() => {
            alert('Código copiado al portapapeles');
        }).catch(err => {
            console.error('Error al copiar:', err);
            alert('Error al copiar el código');
        });
    },

    applyChangesToPackager: () => {
        if (!viewer.modifiedCode) return;

        if (confirm('¿Deseas aplicar estos cambios al empaquetador? Esto reemplazará el código actual.')) {
            // Aplicar al código principal
            if (viewer.modifiedCode.principal.code) {
                $('#principal-name').value = viewer.modifiedCode.principal.name;
                $('#principal-code').value = viewer.modifiedCode.principal.code;
            }

            // Limpiar includes actuales
            packager.includes = [];
            $('#includes-container').innerHTML = '';

            // Agregar includes modificados
            viewer.modifiedCode.includes.forEach(inc => {
                if (inc.code) {
                    packager.addInclude(inc.name, inc.code);
                }
            });

            packager.renderTree();
            packager.saveToLS();

            alert('Cambios aplicados al empaquetador correctamente');
            app.closeModal();
        }
    },

    exportDecisions: () => {
        if (!viewer.data) return;
        const decisions = [];
        $$('.decision-check').forEach(chk => {
            decisions.push({
                linea: chk.dataset.line,
                include: chk.dataset.include || 'Principal',
                estado: chk.checked ? 'ACEPTADO' : 'RECHAZADO'
            });
        });

        const exportData = {
            original_audit: viewer.data,
            decisions: decisions,
            timestamp: new Date().toISOString()
        };

        const jsonStr = JSON.stringify(exportData, null, 2);
        app.openModal("Exportar Decisiones", `
            <pre class="json-display">${jsonStr}</pre>
            <div style="margin-top:1rem; text-align:right;">
                 <a class="btn-primary" style="text-decoration:none;" 
                   href="data:text/json;charset=utf-8,${encodeURIComponent(jsonStr)}" 
                   download="decision_audit.json">Descargar JSON</a>
            </div>
        `);
    }
};

// Iniciar
document.addEventListener('DOMContentLoaded', app.init);

// Soporte Tab en Textareas
document.addEventListener('keydown', function (e) {
    if (e.key == 'Tab' && e.target.tagName === 'TEXTAREA') {
        e.preventDefault();
        var start = e.target.selectionStart;
        var end = e.target.selectionEnd;
        e.target.value = e.target.value.substring(0, start) + "  " + e.target.value.substring(end);
        e.target.selectionStart = e.target.selectionEnd = start + 2;
    }
});
