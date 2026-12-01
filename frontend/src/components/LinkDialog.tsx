import { useMemo, useState } from 'react';
import {
  Button,
  Callout,
  Dialog,
  DialogBody,
  DialogFooter,
  FormGroup,
  InputGroup,
} from '@blueprintjs/core';
import type { Application, AppLink, Relationship } from '../types';
import { RELATIONSHIP_VERBS } from '../data';
import SelectField from './SelectField';

interface LinkDialogProps {
  link: AppLink | null;
  mode?: 'create' | 'edit';
  apps: Application[];
  onClose: () => void;
  onSave: (link: AppLink) => Promise<void>;
}

const RELATIONSHIPS = Object.keys(RELATIONSHIP_VERBS) as Relationship[];

export default function LinkDialog({
  link,
  mode = 'edit',
  apps,
  onClose,
  onSave,
}: LinkDialogProps) {
  const [draft, setDraft] = useState<AppLink | null>(link);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [prevLink, setPrevLink] = useState(link);

  // Reset the form whenever a different link is opened.
  if (link !== prevLink) {
    setPrevLink(link);
    setDraft(link);
    setError(null);
  }

  const sortedApps = useMemo(() => [...apps].sort((a, b) => a.name.localeCompare(b.name)), [apps]);

  if (!draft) return null;

  const isCreate = mode === 'create';

  const set = <K extends keyof AppLink>(key: K, value: AppLink[K]) =>
    setDraft((d) => (d ? { ...d, [key]: value } : d));

  const submit = async () => {
    if (!draft.source_id || !draft.target_id) return setError('Pick both a source and a target.');
    if (draft.source_id === draft.target_id) {
      return setError('A link cannot connect an application to itself.');
    }
    setSaving(true);
    setError(null);
    try {
      await onSave(draft);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const verb = RELATIONSHIP_VERBS[draft.relationship];

  return (
    <Dialog
      isOpen={link !== null}
      onClose={onClose}
      title={isCreate ? 'New link' : 'Edit link'}
      icon={isCreate ? 'add' : 'edit'}
      className="bp6-dark"
    >
      <DialogBody>
        <FormGroup label="Source">
          <SelectField
            label="Source"
            value={draft.source_id}
            options={sortedApps.map((a) => ({ value: a.id, label: a.name }))}
            onChange={(v) => set('source_id', v)}
          />
        </FormGroup>

        <FormGroup label="Relationship">
          <SelectField
            label="Relationship"
            value={draft.relationship}
            options={RELATIONSHIPS.map((r) => ({ value: r, label: r }))}
            onChange={(v) => set('relationship', v)}
          />
        </FormGroup>

        <FormGroup label="Target">
          <SelectField
            label="Target"
            value={draft.target_id}
            options={sortedApps.map((a) => ({ value: a.id, label: a.name }))}
            onChange={(v) => set('target_id', v)}
          />
        </FormGroup>

        {verb && (
          <Callout compact icon="arrow-right">
            {verb.out} — reads as “{verb.out.toLowerCase()}” from source to target.
          </Callout>
        )}

        <FormGroup label="Description" className="link-desc-field">
          <InputGroup
            value={draft.description ?? ''}
            placeholder="Optional — how the two relate"
            onChange={(e) => set('description', e.target.value || null)}
          />
        </FormGroup>

        {error && (
          <Callout intent="danger" compact>
            {error}
          </Callout>
        )}
      </DialogBody>
      <DialogFooter
        actions={
          <>
            <Button text="Cancel" onClick={onClose} disabled={saving} />
            <Button
              text={isCreate ? 'Create' : 'Save changes'}
              intent="primary"
              loading={saving}
              onClick={submit}
            />
          </>
        }
      />
    </Dialog>
  );
}
