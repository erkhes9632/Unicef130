/**
 * An e-mail address or @handle that never breaks inside a word: each part stays on one line and
 * the only allowed break is right before "@" (a long address in a narrow column). One inline box,
 * so it also wraps correctly inside flex links.
 */
export function EmailText({ value, className }: { value: string; className?: string }) {
  const at = value.indexOf("@");
  if (at <= 0)
    return (
      <span className={className ? `whitespace-nowrap ${className}` : "whitespace-nowrap"}>
        {value}
      </span>
    );
  return (
    <span className={className}>
      <span className="whitespace-nowrap">{value.slice(0, at)}</span>
      <wbr />
      <span className="whitespace-nowrap">{value.slice(at)}</span>
    </span>
  );
}
