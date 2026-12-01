import { Tag } from '@blueprintjs/core';

interface CountTagProps {
  /** Singular noun; pluralized with an "s" unless `plural` is given. */
  noun: string;
  plural?: string;
  total: number;
  /** How many match the current filters. Omit where nothing can be filtered. */
  filtered?: number;
}

/** A count as a tag: "7 / 64 applications", highlighted while filters hide some. */
export default function CountTag({ noun, plural = `${noun}s`, total, filtered }: CountTagProps) {
  const unit = total === 1 ? noun : plural;
  const isFiltered = filtered !== undefined && filtered < total;

  return (
    <Tag
      minimal
      className="count-tag"
      intent={isFiltered ? 'primary' : 'none'}
      title={filtered === undefined ? undefined : `${filtered} of ${total} ${unit} shown`}
    >
      {filtered === undefined ? total : `${filtered} / ${total}`} {unit}
    </Tag>
  );
}
