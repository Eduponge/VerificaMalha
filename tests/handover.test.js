const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function createPage(options = {}) {
    const elements = {};
    for (const id of ['prefixes', 'inputText', 'outputText', 'organize', 'copy', 'clear', 'status']) {
        elements[id] = {
            value: '', textContent: '', disabled: id === 'copy', handlers: {}, style: {},
            scrollHeight: 200, offsetHeight: 202, clientHeight: 200,
            addEventListener(event, handler) { this.handlers[event] = handler; },
            select() { this.selected = true; }
        };
    }
    const context = {
        document: {
            getElementById(id) { return elements[id]; },
            execCommand: options.execCommand || (() => true)
        },
        navigator: options.navigator || {},
        window: {
            isSecureContext: !!options.secure, confirm: options.confirm || (() => true),
            handlers: {}, addEventListener(event, handler) { this.handlers[event] = handler; }
        },
        localStorage: options.localStorage || createStorage()
    };
    const html = fs.readFileSync('handover.html', 'utf8');
    vm.runInNewContext(html.match(/<script>([\s\S]*?)<\/script>/)[1], context);
    return { elements, window: context.window, organize: context.organizeHandover };
}

function createStorage() {
    const data = new Map();
    return {
        getItem(key) { return data.get(key) ?? null; },
        setItem(key, value) { data.set(key, value); },
        removeItem(key) { data.delete(key); }
    };
}

test('agrupa por prefixos, ordena números e mantém os demais', () => {
    const { organize } = createPage();
    const input = [
        'Outro primeiro', '10 dez', 'def início\ncontinuação', '002 dois',
        'ABC primeiro', 'Outro segundo', 'abc segundo', '2 empate',
        '999999999999999999999999 grande', '1000000000000000000000000 maior'
    ].join('\r\n\r\n');
    assert.equal(organize(' ABC \r\nDEF', input), [
        'ABC primeiro', 'abc segundo', 'def início\ncontinuação', '002 dois',
        '2 empate', '10 dez', '999999999999999999999999 grande',
        '1000000000000000000000000 maior', 'Outro primeiro', 'Outro segundo'
    ].join('\n\n'));
});

test('usa o primeiro prefixo correspondente e ignora linhas vazias', () => {
    const { organize } = createPage();
    assert.equal(organize('AB\n\nABC', 'ABC texto\n\nAB outro\n\n  \n\nSem prefixo'),
        'ABC texto\n\nAB outro\n\nABC - Sem relatos\n\nSem prefixo');
    assert.equal(organize('', '  \n\n '), '');
    assert.equal(organize('', '12 doze\n\n3 três\n\nSem'), '3 três\n\n12 doze\n\nSem');
});

test('inclui prefixos sem relatos na ordem original, inclusive sem texto', () => {
    const { organize } = createPage();
    assert.equal(organize('Abc\nDEF\nGHI', 'def relato\n\n3 voo\n\nOutro'),
        'Abc - Sem relatos\n\ndef relato\n\nGHI - Sem relatos\n\n3 voo\n\nOutro');
    assert.equal(organize('ABC\nDEF', ''), 'ABC - Sem relatos\n\nDEF - Sem relatos');
});

test('separa relatos consecutivos por prefixo e preserva linhas de continuação', () => {
    const { organize } = createPage();
    assert.equal(organize('ECV\nJCV\nVCA\nVCL',
        'JCV 121234\nVCL/1114 ALTER\nECV ROTA'),
        'ECV ROTA\n\nJCV 121234\n\nVCA - Sem relatos\n\nVCL/1114 ALTER');
    assert.equal(organize('AB\nABC\nDEF',
        'Outro início\r\ncontinuação\r\n  abc primeiro\r\nmais detalhes\r\nAB segundo\r\ndef relato'),
        'abc primeiro\nmais detalhes\n\nAB segundo\n\nABC - Sem relatos\n\ndef relato\n\nOutro início\ncontinuação');
});

test('organiza pela interface e invalida resultado ao editar', () => {
    const { elements } = createPage();
    elements.prefixes.value = 'B\nA';
    elements.inputText.value = 'A texto\n\nB texto';
    elements.organize.handlers.click();
    assert.equal(elements.outputText.value, 'B texto\n\nA texto');
    assert.equal(elements.copy.disabled, false);
    elements.inputText.handlers.input();
    assert.equal(elements.copy.disabled, true);
    assert.match(elements.status.textContent, /Organize novamente/);
});

test('ajusta a altura do resultado ao organizar, redimensionar e apagar', () => {
    const { elements, window } = createPage();
    assert.equal(elements.outputText.style.height, '202px');
    elements.outputText.scrollHeight = 1200;
    elements.inputText.value = 'Relato';
    elements.organize.handlers.click();
    assert.equal(elements.outputText.style.height, '1202px');
    elements.outputText.scrollHeight = 1500;
    window.handlers.resize();
    assert.equal(elements.outputText.style.height, '1502px');
    elements.outputText.scrollHeight = 200;
    elements.clear.handlers.click();
    assert.equal(elements.outputText.style.height, '202px');
});

test('mantém campos e resultado ao reabrir, inclusive resultado desatualizado', () => {
    const localStorage = createStorage();
    const first = createPage({ localStorage }).elements;
    first.prefixes.value = 'ABC\nDEF';
    first.prefixes.handlers.input();
    first.inputText.value = 'ABC relato';
    first.inputText.handlers.input();
    first.organize.handlers.click();
    let restored = createPage({ localStorage }).elements;
    assert.equal(restored.prefixes.value, 'ABC\nDEF');
    assert.equal(restored.inputText.value, 'ABC relato');
    assert.equal(restored.outputText.value, 'ABC relato\n\nDEF - Sem relatos');
    assert.equal(restored.copy.disabled, false);

    restored.inputText.value = 'ABC alterado';
    restored.inputText.handlers.input();
    restored = createPage({ localStorage }).elements;
    assert.equal(restored.inputText.value, 'ABC alterado');
    assert.equal(restored.outputText.value, 'ABC relato\n\nDEF - Sem relatos');
    assert.equal(restored.copy.disabled, true);
    assert.match(restored.status.textContent, /Organize novamente/);
});

test('apaga os registros somente após confirmação', () => {
    const localStorage = createStorage();
    const first = createPage({ localStorage, confirm: () => false }).elements;
    first.prefixes.value = 'ABC';
    first.prefixes.handlers.input();
    first.organize.handlers.click();
    first.clear.handlers.click();
    assert.equal(createPage({ localStorage }).elements.outputText.value, 'ABC - Sem relatos');

    const page = createPage({ localStorage }).elements;
    page.clear.handlers.click();
    assert.equal(page.prefixes.value, '');
    assert.equal(page.inputText.value, '');
    assert.equal(page.outputText.value, '');
    assert.equal(page.copy.disabled, true);
    assert.equal(createPage({ localStorage }).elements.prefixes.value, '');
});

test('informa falhas de persistência e não apaga campos se não conseguir excluir', () => {
    const localStorage = {
        getItem() { return null; },
        setItem() { throw new Error('indisponível'); },
        removeItem() { throw new Error('indisponível'); }
    };
    const { elements } = createPage({ localStorage });
    elements.inputText.value = 'Relato';
    elements.inputText.handlers.input();
    assert.match(elements.status.textContent, /Não foi possível salvar/);
    elements.clear.handlers.click();
    assert.equal(elements.inputText.value, 'Relato');
    assert.match(elements.status.textContent, /Não foi possível apagar/);
});

test('informa falha de cópia e permite copiar manualmente', async () => {
    const { elements } = createPage({ execCommand: () => false });
    elements.outputText.value = 'Texto';
    await elements.copy.handlers.click();
    assert.equal(elements.outputText.selected, true);
    assert.match(elements.status.textContent, /manualmente/);
});

test('copia usando a API de área de transferência quando disponível', async () => {
    let copied;
    const { elements } = createPage({
        secure: true,
        navigator: { clipboard: { async writeText(text) { copied = text; } } }
    });
    elements.outputText.value = 'Resultado';
    await elements.copy.handlers.click();
    assert.equal(copied, 'Resultado');
    assert.equal(elements.status.textContent, 'Resultado copiado.');
});
