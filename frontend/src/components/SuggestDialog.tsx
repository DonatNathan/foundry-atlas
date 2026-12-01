import { useState } from 'react';
import {
  Button,
  Callout,
  Dialog,
  DialogBody,
  DialogFooter,
  FormGroup,
  InputGroup,
  TextArea,
} from '@blueprintjs/core';
import type {
  Application,
  Relationship,
  ResourceKind,
  SuggestionInput,
  SuggestionKind,
} from '../types';
import { RELATIONSHIP_VERBS, STATUS_LABELS, TIER_LABELS } from '../data';
import { useData } from '../DataContext';
import { submitSuggestion } from '../api';
import SelectField from './SelectField';

interface SuggestDialogProps {
  isOpen: boolean;
  apps: Application[];
  initialApp: Application | null;
  onClose: () => void;
}

type Control = 'text' | 'textarea' | 'tier' | 'status' | 'bool' | 'category';

// The application columns a correction may target, with a friendly label and the
// input control to render. Mirrors the server's CORRECTABLE set.
const FIELDS: { key: string; label: string; control: Control }[] = [
  { key: 'name', label: 'Name', control: 'text' },
  { key: 'category_id', label: 'Category', control: 'category' },
  { key: 'description', label: 'Description', control: 'textarea' },
  { key: 'use_case', label: 'Use case', control: 'textarea' },
  { key: 'tier', label: 'Experience level', control: 'tier' },
  { key: 'status', label: 'Generation', control: 'status' },
  { key: 'is_core', label: 'Core application', control: 'bool' },
  { key: 'available_in_dev', label: 'Available in dev tier', control: 'bool' },
  { key: 'learning_order', label: 'Learning-path step', control: 'text' },
  { key: 'era', label: 'Era', control: 'text' },
  { key: 'docs_url', label: 'Docs URL', control: 'text' },
  { key: 'tips', label: 'Learning tip', control: 'textarea' },
];

const RELATIONSHIPS = Object.keys(RELATIONSHIP_VERBS) as Relationship[];

// Current value of a field as a string, to pre-fill the form for editing.
const fieldValue = (app: Application, key: string): string => {
  if (key === 'is_core') return app.is_core ? 'true' : 'false';
  if (key === 'learning_order') return app.learning_order == null ? '' : String(app.learning_order);
  const v = (app as unknown as Record<string, unknown>)[key];
  return v == null ? '' : String(v);
};

export default function SuggestDialog({ isOpen, apps, initialApp, onClose }: SuggestDialogProps) {
  const { categories, links } = useData();
  const sortedApps = [...apps].sort((a, b) => a.name.localeCompare(b.name));
  const appById = new Map(apps.map((a) => [a.id, a]));
  const nameOf = (id: string) => appById.get(id)?.name ?? id;
  // Only links with a stable id (from the API) can be targeted for an edit.
  const editableLinks = links.filter((l) => l.id != null);
  const linkById = new Map(editableLinks.map((l) => [l.id as number, l]));
  // When opened for a specific app, only offer that app's links to edit.
  const linkOptions = initialApp
    ? editableLinks.filter((l) => l.source_id === initialApp.id || l.target_id === initialApp.id)
    : editableLinks;

  // Empty until the user picks a type from the dropdown.
  const [kind, setKind] = useState<SuggestionKind | ''>('');
  // Correction state.
  const [appId, setAppId] = useState('');
  const [field, setField] = useState('description');
  const [value, setValue] = useState('');
  // New-link state.
  const [sourceId, setSourceId] = useState('');
  const [targetId, setTargetId] = useState('');
  const [relationship, setRelationship] = useState<Relationship>('feeds');
  const [linkDescription, setLinkDescription] = useState('');
  // Edit-link state.
  const [editLinkId, setEditLinkId] = useState<number | null>(null);
  const [editRelationship, setEditRelationship] = useState<Relationship>('feeds');
  const [editDescription, setEditDescription] = useState('');
  // Resource state (tutorial / video).
  const [resourceKind, setResourceKind] = useState<ResourceKind>('tutorial');
  const [resourceTitle, setResourceTitle] = useState('');
  const [resourceUrl, setResourceUrl] = useState('');
  // Common.
  const [comment, setComment] = useState('');
  const [submitter, setSubmitter] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [wasOpen, setWasOpen] = useState(false);

  // Initialize the form each time the dialog transitions to open (the same
  // adjust-state-on-prop-change pattern the other dialogs use).
  if (isOpen && !wasOpen) {
    setWasOpen(true);
    const start = initialApp ?? sortedApps[0] ?? null;
    // Default the edit-link picker to the first offered link (already scoped to
    // the opened app, if any).
    const startLink = linkOptions[0] ?? null;
    setKind('');
    setAppId(start?.id ?? '');
    setField('description');
    setValue(start ? fieldValue(start, 'description') : '');
    setSourceId(initialApp?.id ?? start?.id ?? '');
    setTargetId('');
    setRelationship('feeds');
    setLinkDescription('');
    setEditLinkId(startLink?.id ?? null);
    setEditRelationship(startLink?.relationship ?? 'feeds');
    setEditDescription(startLink?.description ?? '');
    setResourceKind('tutorial');
    setResourceTitle('');
    setResourceUrl('');
    setComment('');
    setSubmitter('');
    setError(null);
    setDone(false);
  } else if (!isOpen && wasOpen) {
    setWasOpen(false);
  }

  const fieldMeta = FIELDS.find((f) => f.key === field) ?? FIELDS[0];

  // Reset the proposed value to the field's current value when app/field change.
  const onAppChange = (id: string) => {
    setAppId(id);
    const a = appById.get(id);
    if (a) setValue(fieldValue(a, field));
  };
  const onFieldChange = (key: string) => {
    setField(key);
    const a = appById.get(appId);
    if (a) setValue(fieldValue(a, key));
  };
  const onEditLinkChange = (idStr: string) => {
    const id = Number(idStr);
    setEditLinkId(id);
    const l = linkById.get(id);
    if (l) {
      setEditRelationship(l.relationship);
      setEditDescription(l.description ?? '');
    }
  };

  const submit = async () => {
    setError(null);
    if (!kind) return setError('Choose a suggestion type.');
    let input: SuggestionInput;
    if (kind === 'correction') {
      if (!appId) return setError('Pick the application to correct.');
      input = { kind, app_id: appId, field, value, comment, submitter };
    } else if (kind === 'edit_link') {
      if (editLinkId == null) return setError('Pick a link to edit.');
      input = {
        kind,
        link_id: editLinkId,
        relationship: editRelationship,
        link_description: editDescription,
        comment,
        submitter,
      };
    } else if (kind === 'feature') {
      if (!comment.trim()) return setError('Describe the feature you have in mind.');
      input = { kind, comment, submitter };
    } else if (kind === 'resource') {
      if (!appId) return setError('Pick the application this is about.');
      if (!resourceTitle.trim()) return setError('Add a title.');
      if (!/^https?:\/\/\S+$/i.test(resourceUrl.trim())) {
        return setError('Add a valid URL (starting with http:// or https://).');
      }
      input = {
        kind,
        app_id: appId,
        resource_kind: resourceKind,
        title: resourceTitle,
        url: resourceUrl,
        comment,
        submitter,
      };
    } else {
      if (!sourceId || !targetId) return setError('Pick both applications for the link.');
      if (sourceId === targetId) return setError('A link must connect two different applications.');
      input = {
        kind,
        source_id: sourceId,
        target_id: targetId,
        relationship,
        link_description: linkDescription,
        comment,
        submitter,
      };
    }
    setSubmitting(true);
    try {
      await submitSuggestion(input);
      setDone(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Submission failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const renderValueControl = () => {
    switch (fieldMeta.control) {
      case 'textarea':
        return (
          <TextArea value={value} onChange={(e) => setValue(e.target.value)} fill rows={4} autoResize />
        );
      case 'tier':
        return (
          <SelectField
            label="Proposed value"
            value={value}
            options={(['beginner', 'intermediate', 'advanced'] as const).map((t) => ({ value: t, label: TIER_LABELS[t] }))}
            onChange={setValue}
          />
        );
      case 'status':
        return (
          <SelectField
            label="Proposed value"
            value={value}
            options={(['stable', 'new', 'legacy'] as const).map((s) => ({ value: s, label: STATUS_LABELS[s] }))}
            onChange={setValue}
          />
        );
      case 'bool':
        return (
          <SelectField
            label="Proposed value"
            value={value}
            options={[
              { value: 'true', label: 'Yes' },
              { value: 'false', label: 'No' },
            ]}
            onChange={setValue}
          />
        );
      case 'category':
        return (
          <SelectField
            label="Proposed value"
            value={value}
            options={categories.map((c) => ({ value: c.id, label: c.name }))}
            onChange={setValue}
          />
        );
      default:
        return (
          <InputGroup
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder={fieldMeta.key === 'learning_order' ? 'Leave blank for none' : undefined}
          />
        );
    }
  };

  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      title="Suggest a correction or new link"
      icon="lightbulb"
      className="bp6-dark suggest-dialog"
    >
      {done ? (
        <DialogBody>
          <Callout intent="success" icon="tick-circle" title="Thanks for helping!">
            Your suggestion was submitted. A maintainer will review it and, if it checks out, apply
            it to the map.
          </Callout>
          <div className="suggest-done-actions">
            <Button text="Suggest another" onClick={() => setDone(false)} />
            <Button text="Done" intent="primary" onClick={onClose} />
          </div>
        </DialogBody>
      ) : (
        <>
          <DialogBody>
            <p className="suggest-intro">
              Spotted something off, know a connection that’s missing, or have an idea for the
              project? Tell us below.
            </p>

            <FormGroup label="What would you like to suggest?">
              <SelectField
                label="Suggestion type"
                value={kind}
                options={[
                  { value: 'correction', label: 'Correct a detail' },
                  { value: 'new_link', label: 'Add a missing link' },
                  { value: 'edit_link', label: 'Edit a link', disabled: linkOptions.length === 0 },
                  { value: 'resource', label: 'Suggest a tutorial or video' },
                  { value: 'feature', label: 'Suggest a feature' },
                ]}
                onChange={(v) => setKind(v as SuggestionKind)}
                placeholder="Select a type…"
              />
            </FormGroup>

            {kind === '' ? null : kind === 'correction' ? (
              <>
                <div className="edit-row">
                  <FormGroup label="Application" className="edit-col">
                    <SelectField
                      label="Application"
                      value={appId}
                      options={sortedApps.map((a) => ({ value: a.id, label: a.name }))}
                      onChange={onAppChange}
                    />
                  </FormGroup>
                  <FormGroup label="Field" className="edit-col">
                    <SelectField
                      label="Field"
                      value={field}
                      options={FIELDS.map((f) => ({ value: f.key, label: f.label }))}
                      onChange={onFieldChange}
                    />
                  </FormGroup>
                </div>
                <FormGroup label="Proposed value">{renderValueControl()}</FormGroup>
              </>
            ) : kind === 'edit_link' ? (
              <>
                <FormGroup label="Link">
                  <SelectField
                    label="Link"
                    value={String(editLinkId ?? '')}
                    options={linkOptions.map((l) => ({
                      value: String(l.id),
                      label: `${nameOf(l.source_id)} → ${nameOf(l.target_id)} (${RELATIONSHIP_VERBS[l.relationship].out})`,
                    }))}
                    onChange={onEditLinkChange}
                  />
                </FormGroup>
                <div className="edit-row">
                  <FormGroup label="Relationship" className="edit-col">
                    <SelectField
                      label="Relationship"
                      value={editRelationship}
                      options={RELATIONSHIPS.map((r) => ({ value: r, label: RELATIONSHIP_VERBS[r].out }))}
                      onChange={setEditRelationship}
                    />
                  </FormGroup>
                </div>
                <FormGroup label="Description" labelInfo="(optional)">
                  <InputGroup
                    value={editDescription}
                    onChange={(e) => setEditDescription(e.target.value)}
                    placeholder="e.g. Streams events into the pipeline"
                  />
                </FormGroup>
              </>
            ) : kind === 'resource' ? (
              <>
                <div className="edit-row">
                  <FormGroup label="Application" className="edit-col">
                    <SelectField
                      label="Application"
                      value={appId}
                      options={sortedApps.map((a) => ({ value: a.id, label: a.name }))}
                      onChange={setAppId}
                    />
                  </FormGroup>
                  <FormGroup label="Type" className="edit-col">
                    <SelectField
                      label="Type"
                      value={resourceKind}
                      options={[
                        { value: 'tutorial', label: 'Foundry tutorial' },
                        { value: 'video', label: 'YouTube video' },
                      ]}
                      onChange={setResourceKind}
                    />
                  </FormGroup>
                </div>
                <FormGroup label="Title">
                  <InputGroup
                    value={resourceTitle}
                    onChange={(e) => setResourceTitle(e.target.value)}
                    placeholder={
                      resourceKind === 'video'
                        ? 'e.g. Pipeline Builder in 10 minutes'
                        : 'e.g. Build your first pipeline'
                    }
                  />
                </FormGroup>
                <FormGroup label="URL">
                  <InputGroup
                    value={resourceUrl}
                    onChange={(e) => setResourceUrl(e.target.value)}
                    placeholder="https://…"
                  />
                </FormGroup>
              </>
            ) : kind === 'new_link' ? (
              <>
                <div className="edit-row">
                  <FormGroup label="From" className="edit-col">
                    <SelectField
                      label="From"
                      value={sourceId}
                      options={sortedApps.map((a) => ({ value: a.id, label: a.name }))}
                      onChange={setSourceId}
                    />
                  </FormGroup>
                  <FormGroup label="Relationship" className="edit-col">
                    <SelectField
                      label="Relationship"
                      value={relationship}
                      options={RELATIONSHIPS.map((r) => ({ value: r, label: RELATIONSHIP_VERBS[r].out }))}
                      onChange={setRelationship}
                    />
                  </FormGroup>
                  <FormGroup label="To" className="edit-col">
                    <SelectField
                      label="To"
                      value={targetId}
                      options={sortedApps.map((a) => ({ value: a.id, label: a.name }))}
                      onChange={setTargetId}
                    />
                  </FormGroup>
                </div>
                <FormGroup label="Link description" labelInfo="(optional)">
                  <InputGroup
                    value={linkDescription}
                    onChange={(e) => setLinkDescription(e.target.value)}
                    placeholder="e.g. Streams events into the pipeline"
                  />
                </FormGroup>
              </>
            ) : null}

            {kind === 'feature' ? (
              <FormGroup label="Your idea" labelInfo="(required)">
                <TextArea
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  fill
                  rows={5}
                  autoResize
                  placeholder="Describe the feature you’d like to see in Foundry Atlas…"
                />
              </FormGroup>
            ) : kind === '' ? null : (
              <FormGroup label="Why / source" labelInfo="(optional)">
                <TextArea
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  fill
                  rows={2}
                  placeholder="Add context or a link to docs so a maintainer can verify it."
                />
              </FormGroup>
            )}

            {kind !== '' && (
              <FormGroup label="Your name or handle" labelInfo="(optional)">
                <InputGroup
                  value={submitter}
                  onChange={(e) => setSubmitter(e.target.value)}
                  placeholder="So we can credit you"
                />
              </FormGroup>
            )}

            {error && (
              <Callout intent="danger" compact>
                {error}
              </Callout>
            )}
          </DialogBody>
          <DialogFooter
            actions={
              <>
                <Button text="Cancel" onClick={onClose} disabled={submitting} />
                <Button
                  text="Submit suggestion"
                  intent="primary"
                  loading={submitting}
                  disabled={!kind}
                  onClick={submit}
                />
              </>
            }
          />
        </>
      )}
    </Dialog>
  );
}
