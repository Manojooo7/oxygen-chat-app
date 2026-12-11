import { useEffect, useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export type ChoiceGroup = {
  id: string;
  label: string;
  options: string[];
  default?: string;
  // When this option is picked, show a small text box (for example, episode numbers)
  textWhen?: string;
  textPlaceholder?: string;
};

export type ChoiceSpec = {
  groups: ChoiceGroup[];
  submit?: string;
};

const START = '[[choices:';

/**
 * The agent adds one line to its reply, for example:
 * [[choices: {"groups":[{"id":"exclude","label":"Exclude any episodes?","options":["No","Yes"],"textWhen":"Yes"}],"submit":"Start"}]]
 * This splits that line from the visible text. While the line is still
 * streaming in (no closing brackets yet) it is hidden, so no raw code shows.
 */
// True once the reply has started its [[choices: line (complete or not).
export const hasChoices = (raw: string) => raw.includes(START);

export function extractChoices(raw: string): {
  text: string;
  spec: ChoiceSpec | null;
} {
  const i = raw.indexOf(START);
  if (i === -1) return { text: raw, spec: null };
  const first = raw.indexOf(']]', i);
  if (first === -1) return { text: raw.slice(0, i).trimEnd(), spec: null };
  // A label may itself contain "]]" (ISS-22), so take the first "]]" after
  // which the JSON parses. If none does, the line ends at the first "]]".
  for (let end = first; end !== -1; end = raw.indexOf(']]', end + 1)) {
    try {
      const spec: unknown = JSON.parse(raw.slice(i + START.length, end));
      const text = (raw.slice(0, i) + raw.slice(end + 2)).trim();
      return { text, spec: isChoiceSpec(spec) ? spec : null };
    } catch {}
  }
  return { text: (raw.slice(0, i) + raw.slice(first + 2)).trim(), spec: null };
}

const isStr = (v: unknown): v is string => typeof v === 'string';
const isOptStr = (v: unknown) => v === undefined || isStr(v);

// The spec comes from model output, so check its shape before rendering:
// a group without options would otherwise crash the whole chat.
function isChoiceSpec(v: unknown): v is ChoiceSpec {
  const s = v as ChoiceSpec | null;
  return (
    typeof s === 'object' &&
    s !== null &&
    isOptStr(s.submit) &&
    Array.isArray(s.groups) &&
    s.groups.length > 0 &&
    // Answers and selections are keyed by group id, so ids must be unique.
    new Set(s.groups.map((g) => g?.id)).size === s.groups.length &&
    s.groups.every(
      (g) =>
        typeof g === 'object' &&
        g !== null &&
        isStr(g.id) &&
        isStr(g.label) &&
        Array.isArray(g.options) &&
        g.options.length > 0 &&
        g.options.every(isStr) &&
        isOptStr(g.default) &&
        isOptStr(g.textWhen) &&
        isOptStr(g.textPlaceholder),
    )
  );
}

export function ChoiceForm({
  spec,
  disabled,
  onSubmit,
}: {
  spec: ChoiceSpec;
  disabled: boolean;
  onSubmit: (text: string) => void;
}) {
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      spec.groups.map((g) => [g.id, g.default ?? g.options[0] ?? '']),
    ),
  );
  const [extra, setExtra] = useState<Record<string, string>>({});
  const [sent, setSent] = useState(false);
  // Radio names must be unique per form (ISS-22): two forms with a group
  // "demo" would otherwise share one radio group on the page.
  const formId = useId();
  const locked = disabled || sent;
  // Re-enabled after a failed send (ISS-08): allow another submit, keeping
  // the selections in `values` / `extra`.
  useEffect(() => {
    if (!disabled) setSent(false);
  }, [disabled]);

  const submit = () => {
    const lines = spec.groups.map((g) => {
      const v = values[g.id];
      const t = (extra[g.id] ?? '').trim();
      return g.textWhen && v === g.textWhen && t
        ? `${g.label} ${v} (${t})`
        : `${g.label} ${v}`;
    });
    setSent(true);
    onSubmit(lines.join('\n'));
  };

  return (
    <div
      data-testid="choice-form"
      className="flex w-full max-w-md flex-col gap-4 rounded-xl border border-border bg-muted/20 p-4"
    >
      {spec.groups.map((g) => (
        <fieldset key={g.id} className="flex flex-col gap-2" disabled={locked}>
          <legend className="font-medium text-sm">{g.label}</legend>
          <div className="flex flex-wrap gap-2">
            {g.options.map((opt, i) => {
              const checked = values[g.id] === opt;
              return (
                <label
                  // The model may repeat an option label.
                  key={`${i}-${opt}`}
                  className={cn(
                    'flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-sm',
                    checked
                      ? 'border-primary bg-primary/10'
                      : 'border-border bg-background',
                    locked && 'cursor-default opacity-70',
                  )}
                >
                  <input
                    type="radio"
                    name={`${formId}-${g.id}`}
                    value={opt}
                    checked={checked}
                    onChange={() =>
                      setValues((prev) => ({ ...prev, [g.id]: opt }))
                    }
                    className="accent-primary"
                  />
                  {opt}
                </label>
              );
            })}
          </div>
          {g.textWhen && values[g.id] === g.textWhen && (
            <input
              type="text"
              value={extra[g.id] ?? ''}
              onChange={(e) =>
                setExtra((prev) => ({ ...prev, [g.id]: e.target.value }))
              }
              placeholder={g.textPlaceholder ?? 'Type here'}
              className="rounded-lg border border-border bg-background px-3 py-1.5 text-sm"
            />
          )}
        </fieldset>
      ))}
      <div>
        <Button
          type="button"
          variant="primary"
          size="default"
          disabled={locked}
          onClick={submit}
        >
          {sent ? 'Sent' : (spec.submit ?? 'Continue')}
        </Button>
      </div>
    </div>
  );
}
