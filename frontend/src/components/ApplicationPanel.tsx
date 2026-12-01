import { Button, H5, Icon, NonIdealState, NonIdealStateIconSize } from '@blueprintjs/core';
import type { Application, Filters } from '../types';
import type { StyleState } from '../styleState';
import DetailPanel from './DetailPanel';

interface ApplicationPanelProps {
  app: Application | null;
  filters: Filters;
  collapsed: boolean;
  onCollapsedChange: (collapsed: boolean) => void;
  onSelect: (id: string) => void;
  onClose: () => void;
  onSuggest: () => void;
  onOpenStyle: (state: StyleState) => void;
}

/** Collapsible right-hand section, mirroring the filter panel on the left. */
export default function ApplicationPanel({
  app,
  filters,
  collapsed,
  onCollapsedChange,
  onSelect,
  onClose,
  onSuggest,
  onOpenStyle,
}: ApplicationPanelProps) {
  if (collapsed) {
    return (
      <aside className="detail-panel collapsed bp6-dark">
        <Button
          variant="minimal"
          className="sidebar-rail"
          icon="application"
          title="Application"
          aria-label="Expand application"
          aria-expanded={false}
          onClick={() => onCollapsedChange(false)}
        />
      </aside>
    );
  }

  return (
    <aside className="detail-panel bp6-dark">
      <div className="sidebar-header">
        <Button
          variant="minimal"
          icon="chevron-right"
          aria-label="Collapse application"
          aria-expanded
          onClick={() => onCollapsedChange(true)}
        />
        <Icon icon="application" />
        <H5 className="sidebar-title">Application</H5>
      </div>
      {app ? (
        <DetailPanel
          app={app}
          filters={filters}
          onSelect={onSelect}
          onClose={onClose}
          onSuggest={onSuggest}
          onOpenStyle={onOpenStyle}
        />
      ) : (
        <NonIdealState
          icon="select"
          iconSize={NonIdealStateIconSize.SMALL}
          title="No application selected"
          description="Select an application on the map or in the table to see its details."
        />
      )}
    </aside>
  );
}
