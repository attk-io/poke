import { transformSync } from '@babel/core';
import { describe, expect, test } from 'bun:test';
import plugin from './babel-plugin.js';

function transform(code, filename = '/project/src/App.tsx') {
  const result = transformSync(code, {
    filename,
    plugins: [
      ['@babel/plugin-syntax-jsx'],
      [plugin, { projectRoot: '/project' }],
    ],
    configFile: false,
  });
  return result.code;
}

describe('devSourceAttributePlugin', () => {
  test('adds data-source to host elements', () => {
    const code = `const el = <div className="foo">hello</div>;`;
    const output = transform(code);
    expect(output).toContain('data-source="src/App.tsx:1"');
  });

  test('does not add data-source to component elements', () => {
    const code = `const el = <MyComponent />;`;
    const output = transform(code);
    expect(output).not.toContain('data-source');
  });

  test('skips elements that already have data-source', () => {
    const code = `const el = <div data-source="custom:99">hello</div>;`;
    const output = transform(code);
    // Should contain exactly one data-source (the existing one)
    const matches = output.match(/data-source/g);
    expect(matches).toHaveLength(1);
    expect(output).toContain('data-source="custom:99"');
  });

  test('annotates nested host elements', () => {
    const code = `const el = <div><span>text</span></div>;`;
    const output = transform(code);
    // Both div and span should get data-source
    const matches = output.match(/data-source/g);
    expect(matches).toHaveLength(2);
  });
});
