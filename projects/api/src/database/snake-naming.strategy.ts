import { DefaultNamingStrategy, type NamingStrategyInterface } from 'typeorm';

function snakeCase(value: string): string {
  return value
    .replace(/([a-z\d])([A-Z])/g, '$1_$2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1_$2')
    .toLowerCase();
}

/**
 * `dueAt` in TypeScript, `due_at` in PostgreSQL. Without this every column
 * would need an explicit `name:`, and the first one forgotten would only show
 * up as a runtime "column does not exist".
 *
 * Table names stay explicit in `@Entity('...')` — they are few, and being able
 * to grep the exact string from 03-model-data.md is worth more than the
 * inference.
 */
export class SnakeNamingStrategy
  extends DefaultNamingStrategy
  implements NamingStrategyInterface
{
  override columnName(
    propertyName: string,
    customName: string | undefined,
    embeddedPrefixes: string[],
  ): string {
    const name = customName ?? snakeCase(propertyName);
    const prefix = embeddedPrefixes.map(snakeCase).join('_');

    return prefix ? `${prefix}_${name}` : name;
  }

  override joinColumnName(
    relationName: string,
    referencedColumnName: string,
  ): string {
    return snakeCase(`${relationName}_${referencedColumnName}`);
  }
}
