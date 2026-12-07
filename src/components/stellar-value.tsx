import { ExternalLink } from "lucide-react";
import { CopyButton } from "@/components/copy-button";
import { shorten } from "@/lib/stellar/validate";

interface StellarValueProps {
  value: string;
  /** Used for the copy button's accessible name, e.g. "end user address". */
  label: string;
  href?: string;
  full?: boolean;
}

/** Address, contract ID or hash: shortened by default, full value on hover, copy and optional explorer link. */
export function StellarValue({ value, label, href, full = false }: StellarValueProps) {
  const text = full ? value : shorten(value, 6, 6);
  return (
    <span className="inline-flex max-w-full items-center gap-1.5">
      <code title={value} className={full ? "font-mono text-xs break-all" : "font-mono text-xs whitespace-nowrap"}>
        {text}
      </code>
      <CopyButton value={value} label={label} />
      {href && (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="text-muted-foreground hover:text-foreground inline-flex size-7 shrink-0 items-center justify-center rounded-md"
        >
          <ExternalLink className="size-3.5" aria-hidden />
          <span className="sr-only">{`View ${label} on Stellar Expert (opens in a new tab)`}</span>
        </a>
      )}
    </span>
  );
}
