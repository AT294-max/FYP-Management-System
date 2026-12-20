/**
 * Minimal className combiner (dependency-free stand-in for clsx).
 * Accepts strings, arrays, and { className: condition } maps.
 */
export type ClassValue = string | number | null | false | undefined | ClassValue[] | Record<string, boolean | null | undefined>;

export function clsx(...inputs: ClassValue[]): string {
  const out: string[] = [];
  const walk = (value: ClassValue): void => {
    if (!value) return;
    if (typeof value === "string" || typeof value === "number") {
      out.push(String(value));
    } else if (Array.isArray(value)) {
      value.forEach(walk);
    } else {
      for (const key in value) if (value[key]) out.push(key);
    }
  };
  inputs.forEach(walk);
  return out.join(" ");
}
