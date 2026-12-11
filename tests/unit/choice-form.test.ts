import { expect, test } from '@playwright/test';
import { extractChoices } from '../../client/src/components/choice-form';

const GROUP = { id: 'demo', label: 'Pick a demo', options: ['P18-49', 'P2+'] };
const line = (spec: unknown) => `[[choices:${JSON.stringify(spec)}]]`;

test.describe('extractChoices', () => {
  test('no choices line: text unchanged, no spec', () => {
    expect(extractChoices('Hello')).toEqual({ text: 'Hello', spec: null });
  });

  test('valid spec: parsed and removed from the text', () => {
    const r = extractChoices(
      `Before\n${line({ groups: [GROUP], submit: 'Start' })}\nAfter`,
    );
    expect(r.spec).toEqual({ groups: [GROUP], submit: 'Start' });
    expect(r.text).toBe('Before\n\nAfter');
  });

  test('missing ]] (still streaming): line hidden, no spec', () => {
    const r = extractChoices('Before\n[[choices:{"groups":[{"id"');
    expect(r).toEqual({ text: 'Before', spec: null });
  });

  test('"]]" inside the JSON: the line still parses (ISS-22)', () => {
    const g = {
      id: 'ep',
      label: 'Episodes',
      options: ['All', 'Only [[pilot]]'],
    };
    const r = extractChoices(`Before ${line({ groups: [g] })} After`);
    expect(r.spec).toEqual({ groups: [g] });
    expect(r.text).toBe('Before  After');
  });

  test('bad JSON: no spec, line removed', () => {
    const r = extractChoices('Before [[choices:{not json}]]');
    expect(r).toEqual({ text: 'Before', spec: null });
  });

  for (const [name, spec] of [
    ['missing options', { groups: [{ id: 'a', label: 'A' }] }],
    ['empty options', { groups: [{ id: 'a', label: 'A', options: [] }] }],
    ['non-string option', { groups: [{ ...GROUP, options: ['x', 1] }] }],
    ['missing id', { groups: [{ label: 'A', options: ['x'] }] }],
    ['null group', { groups: [null] }],
    ['empty groups', { groups: [] }],
    ['no groups', {}],
    ['spec is null', null],
    ['non-string submit', { groups: [GROUP], submit: 1 }],
    ['repeated group id', { groups: [GROUP, GROUP] }],
  ] as const) {
    test(`malformed spec (${name}): no spec`, () => {
      expect(extractChoices(`Hi ${line(spec)}`).spec).toBeNull();
    });
  }
});
