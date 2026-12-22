import type { RichText as RichTextDoc } from "@portfolio/contracts";
import {
  RichText,
  type HeadingLevel,
  type RichTextMedia,
} from "#components/rich-text";
import styles from "./RoleProblemPairs.module.scss";

export interface RoleProblemPairsProps {
  /** Role, then Problem (FR-8). */
  pairs: readonly { key: string; value: RichTextDoc }[];
  /** The values' language. */
  lang: string;
  /** The level of the heading the pairs render under. */
  headingLevel: HeadingLevel;
  newTab: string;
  media: RichTextMedia | null;
}

/**
 * The Role/Problem readout pairs of a case study's intro (DESIGN.md, V2 frame
 * 04a, story 14.2): a `dl` under a 2px frame rule, two columns divided by a
 * hairline from bp-medium, one column below it.
 */
export function RoleProblemPairs({
  pairs,
  lang,
  headingLevel,
  newTab,
  media,
}: RoleProblemPairsProps) {
  return (
    <dl className={styles.pairs}>
      {pairs.map(({ key, value }) => (
        <div key={key} className={styles.pair}>
          <dt className={styles.key}>{key}</dt>
          <dd>
            <RichText
              doc={value}
              lang={lang}
              headingLevel={headingLevel}
              newTab={newTab}
              media={media}
            />
          </dd>
        </div>
      ))}
    </dl>
  );
}
