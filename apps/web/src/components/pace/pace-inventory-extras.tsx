'use client';

import { useId, useState } from 'react';
import { Minus, PackagePlus, Plus } from 'lucide-react';
import { api } from '@/lib/trpc';
import { friendlyErrorMessage, showErrorToast, showSuccessToast } from '@/lib/notifications';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Field, SelectInput, TextInput } from '@/components/ui/field';
import { parsePaceNumberList, type ExtraStockRow } from './pace-extras-utils';

interface ExtrasSubject {
  id: string;
  code: string;
  name: string;
}

function spareLabel(count: number): string {
  return `${String(count)} ${count === 1 ? 'spare' : 'spares'}`;
}

export function PaceInventoryExtras({
  error,
  onChanged,
  rows,
  subjects,
}: {
  error: unknown;
  onChanged: () => Promise<void>;
  rows: readonly ExtraStockRow[];
  subjects: readonly ExtrasSubject[];
}) {
  const formId = useId();
  const [subjectId, setSubjectId] = useState('');
  const [paceText, setPaceText] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const selectedSubjectId = subjectId || subjects[0]?.id || '';
  const parsed = parsePaceNumberList(paceText);
  const total = rows.reduce((sum, row) => sum + row.quantity, 0);

  const addExtras = api.academicInventory.addExtras.useMutation({
    async onSuccess(_, input) {
      setPaceText('');
      setQuantity(1);
      const copies = input.paceNumbers.length * input.quantity;
      showSuccessToast(`${spareLabel(copies)} added to extras.`);
      await onChanged();
    },
    onError(mutationError) {
      showErrorToast(mutationError, 'Extras could not be added.');
    },
  });
  const setExtraQuantity = api.academicInventory.setExtraQuantity.useMutation({
    async onSettled() {
      await onChanged();
      setPendingKey(null);
    },
    onError(mutationError) {
      showErrorToast(mutationError, 'Spare count could not be updated.');
    },
  });

  const canAdd =
    selectedSubjectId !== '' &&
    parsed.error === null &&
    parsed.paceNumbers.length > 0 &&
    quantity >= 1 &&
    quantity <= 100 &&
    !addExtras.isPending;

  function adjust(row: ExtraStockRow, delta: 1 | -1): void {
    if (pendingKey) return;
    setPendingKey(`${row.subjectId}:${String(row.paceNumber)}`);
    setExtraQuantity.mutate({
      subjectId: row.subjectId,
      paceNumber: row.paceNumber,
      quantity: Math.max(0, row.quantity + delta),
    });
  }

  if (error) {
    return <EmptyState detail={friendlyErrorMessage(error)} title="Extras unavailable" />;
  }

  const groups = subjects
    .map((subject) => ({
      subject,
      rows: rows.filter((row) => row.subjectId === subject.id && row.quantity > 0),
    }))
    .filter((group) => group.rows.length > 0);

  return (
    <div className="pace-extras">
      <section aria-labelledby={`${formId}-title`} className="panel">
        <div className="panel__body">
          <div className="pace-extras__heading">
            <div>
              <h2 id={`${formId}-title`}>Add spare PACEs</h2>
              <p className="muted">
                Spares belong to no student yet. When you order for a student, any PACE held here is
                taken from extras instead of ordered again.
              </p>
            </div>
          </div>
          <form
            className="pace-extras__form"
            onSubmit={(event) => {
              event.preventDefault();
              if (!canAdd) return;
              addExtras.mutate({
                subjectId: selectedSubjectId,
                paceNumbers: parsed.paceNumbers,
                quantity,
              });
            }}
          >
            <Field label="Subject">
              <SelectInput
                disabled={subjects.length === 0 || addExtras.isPending}
                onChange={(event) => {
                  setSubjectId(event.target.value);
                }}
                value={selectedSubjectId}
              >
                {subjects.length === 0 ? <option value="">No ACE subjects</option> : null}
                {subjects.map((subject) => (
                  <option key={subject.id} value={subject.id}>
                    {subject.name}
                  </option>
                ))}
              </SelectInput>
            </Field>
            <Field
              error={paceText.trim() ? (parsed.error ?? undefined) : undefined}
              hint="Separate with commas. Use a hyphen for a run of PACEs."
              label="PACE numbers"
            >
              <TextInput
                aria-invalid={Boolean(paceText.trim() && parsed.error)}
                autoComplete="off"
                disabled={addExtras.isPending}
                inputMode="numeric"
                onChange={(event) => {
                  setPaceText(event.target.value);
                }}
                placeholder="1013, 1015-1018"
                value={paceText}
              />
            </Field>
            <Field label="Copies of each">
              <TextInput
                disabled={addExtras.isPending}
                max={100}
                min={1}
                onChange={(event) => {
                  setQuantity(Number(event.target.value));
                }}
                type="number"
                value={quantity}
              />
            </Field>
            <Button disabled={!canAdd} pending={addExtras.isPending} type="submit">
              <PackagePlus aria-hidden="true" size={16} />
              Add to extras
            </Button>
          </form>
          {parsed.paceNumbers.length > 0 && !parsed.error ? (
            <p aria-live="polite" className="pace-extras__preview">
              <span>Adding {spareLabel(parsed.paceNumbers.length * Math.max(quantity, 0))}:</span>
              <span className="pace-number-list">
                {parsed.paceNumbers.map((paceNumber) => (
                  <span className="pace-number-list__chip" key={paceNumber}>
                    #{String(paceNumber)}
                  </span>
                ))}
              </span>
            </p>
          ) : null}
        </div>
      </section>

      <section aria-labelledby={`${formId}-stock`} className="panel">
        <div className="panel__body">
          <div className="pace-extras__heading">
            <div>
              <h2 id={`${formId}-stock`}>In stock</h2>
              <p className="muted">Correct a count with the buttons. Zero removes the PACE.</p>
            </div>
            <Badge tone={total > 0 ? 'green' : 'grey'}>{spareLabel(total)}</Badge>
          </div>
          {groups.length === 0 ? (
            <EmptyState
              detail="Spares you add above show here, grouped by subject."
              title="No spare PACEs yet"
            />
          ) : (
            groups.map(({ subject, rows: subjectRows }) => {
              const subjectTotal = subjectRows.reduce((sum, row) => sum + row.quantity, 0);
              return (
                <section
                  aria-labelledby={`${formId}-${subject.id}`}
                  className="pace-extras__group"
                  key={subject.id}
                >
                  <h3 id={`${formId}-${subject.id}`}>
                    {subject.name} <span>{spareLabel(subjectTotal)}</span>
                  </h3>
                  <ul className="pace-extras__grid">
                    {subjectRows.map((row) => {
                      const key = `${row.subjectId}:${String(row.paceNumber)}`;
                      const busy = pendingKey !== null;
                      return (
                        <li
                          className="pace-extras__tile"
                          data-pending={pendingKey === key || undefined}
                          key={key}
                        >
                          <span className="pace-extras__number">#{String(row.paceNumber)}</span>
                          <span className="pace-extras__count" aria-live="polite">
                            {String(row.quantity)}
                          </span>
                          <span className="pace-extras__stepper">
                            <button
                              aria-label={`Remove one spare of PACE ${String(row.paceNumber)}`}
                              disabled={busy}
                              onClick={() => {
                                adjust(row, -1);
                              }}
                              type="button"
                            >
                              <Minus aria-hidden="true" size={14} />
                            </button>
                            <button
                              aria-label={`Add one spare of PACE ${String(row.paceNumber)}`}
                              disabled={busy || row.quantity >= 999}
                              onClick={() => {
                                adjust(row, 1);
                              }}
                              type="button"
                            >
                              <Plus aria-hidden="true" size={14} />
                            </button>
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}
