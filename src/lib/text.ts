// The chat shows plain text, but models sometimes write **bold** markdown anyway.
// Remove the ** marks and keep the words. A single * (as in "2 * 100") is left alone.
export function stripBold(text: string): string {
  return text.replace(/\*\*/g, "");
}
