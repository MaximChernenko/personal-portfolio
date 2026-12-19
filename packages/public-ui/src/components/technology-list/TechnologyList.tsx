import styles from "./TechnologyList.module.scss";

export interface TechnologyListProps {
  /** Technology names, in the Owner's order; never empty. */
  items: readonly string[];
}

/**
 * The technologies of a Project (story 8.8; EXPERIENCE.md Project
 * composition, "technology details"): a list of chips in the Owner's order,
 * each a 1px `line-strong` `sm`-chamfered outline around the name in
 * code-mono, as authored (no case change), wrapping onto more rows.
 */
export function TechnologyList({ items }: TechnologyListProps) {
  return (
    <ul className={styles.list}>
      {items.map((item) => (
        <li key={item} className={styles.chip}>
          {item}
        </li>
      ))}
    </ul>
  );
}
