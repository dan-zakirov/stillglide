import hljs from 'highlight.js/lib/core';
import bash from 'highlight.js/lib/languages/bash';
import css from 'highlight.js/lib/languages/css';
import javascript from 'highlight.js/lib/languages/javascript';
import json from 'highlight.js/lib/languages/json';
import typescript from 'highlight.js/lib/languages/typescript';
import xml from 'highlight.js/lib/languages/xml';
import './site-highlight.css';
import { copyLabel } from './docs-icons';

const labels: Record<string, string> = {
  xml: 'HTML', typescript: 'TypeScript', css: 'CSS', javascript: 'JavaScript', bash: 'Shell', json: 'JSON',
};

function addCopyButton(code: HTMLElement, language: string) {
  const block = code.closest('pre');
  if (!block || block.closest('.integration-code, .code-sample') || block.previousElementSibling?.matches('.source-header')) return;
  const sample = document.createElement('div');
  sample.className = 'code-sample';
  sample.innerHTML = `<div class="code-bar"><span>${labels[language] ?? 'Code'}</span>
    <button class="copy-code" type="button">${copyLabel()}</button></div>`;
  block.before(sample);
  sample.append(block);
  const button = sample.querySelector('button')!;
  button.onclick = async () => {
    try {
      await navigator.clipboard.writeText(code.textContent ?? '');
      button.innerHTML = copyLabel(true);
      setTimeout(() => { button.innerHTML = copyLabel(); }, 1800);
    } catch {
      getSelection()?.selectAllChildren(code);
    }
  };
}

for (const [name, grammar] of Object.entries({ bash, css, javascript, json, typescript, xml })) {
  hljs.registerLanguage(name, grammar);
}

const highlighted = new WeakMap<HTMLElement, { source: string; language: string }>();

export function highlightCode(root: ParentNode = document): void {
  for (const code of root.querySelectorAll<HTMLElement>('pre code')) {
    const language = code.dataset.language ?? [...code.classList].find(name => name.startsWith('language-'))?.slice(9)
      ?? (code.id === 'html-source' ? 'xml' : code.id === 'ts-source' ? 'typescript' : undefined);
    if (!language || !hljs.getLanguage(language)) continue;
    const source = code.textContent || '';
    const previous = highlighted.get(code);
    if (previous?.source === source && previous.language === language && code.classList.contains('hljs')) continue;
    code.innerHTML = hljs.highlight(source, { language, ignoreIllegals: true }).value;
    code.classList.add('hljs');
    addCopyButton(code, language);
    highlighted.set(code, { source, language });
  }
}
