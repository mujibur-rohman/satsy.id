/** Convert common model Markdown without changing code or URL bytes. */
export function formatWhatsAppText(text: string): string {
  return text.split(/(```[\s\S]*?```|`[^`\n]+`|\[[^\]\n]+\]\(https?:\/\/[^\s]+\)|https?:\/\/[^\s<>]+)/g)
    .map((part, index) => {
      if (index % 2) {
        return part.startsWith('[')
          ? part.replace(/^\[([^\]\n]+)\]\((https?:\/\/[^\s]+)\)$/, '$1: $2')
          : part;
      }
      return part.replace(/\*\*([^\n]+?)\*\*/g, '*$1*')
        .replace(/^#{1,6}\s+(.+)$/gm, '*$1*');
    })
    .join('');
}
