const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function createPage(options = {}) {
    const elements = {};
    for (const id of ['prefixes', 'inputText', 'outputText', 'organize', 'copy', 'status']) {
        elements[id] = {
            value: '', textContent: '', disabled: false, handlers: {},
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
        window: { isSecureContext: !!options.secure }
    };
    const html = fs.readFileSync('handover.html', 'utf8');
    vm.runInNewContext(html.match(/<script>([\s\S]*?)<\/script>/)[1], context);
    return { elements, organize: context.organizeHandover };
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
        'ABC texto\n\nAB outro\n\nSem prefixo');
    assert.equal(organize('', '  \n\n '), '');
    assert.equal(organize('', '12 doze\n\n3 três\n\nSem'), '3 três\n\n12 doze\n\nSem');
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
