/** What the API accepts on an item, mirrored here so the form can say so first. */
export const MAX_TAGS = 20
export const MAX_TAG_LENGTH = 50

/**
 * A comma-separated field turned into tags, or `null` when it asks for more
 * than an item can carry. Duplicates and a leading `#` are dropped, because
 * "Kerja, kerja" and "#Kerja" are all one category to the person typing.
 */
export function parseTags(value: string): string[] | null {
  const tags = [
    ...new Set(
      value
        .split(",")
        .map((tag) => tag.trim().replace(/^#/, ""))
        .filter(Boolean)
    ),
  ]

  if (tags.length > MAX_TAGS) return null
  if (tags.some((tag) => tag.length > MAX_TAG_LENGTH)) return null

  return tags
}
