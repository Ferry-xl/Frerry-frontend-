import { formatFiatEstimate, formatXlm } from "@/lib/stellar/format";
import type { PriceQuote } from "@/lib/api/types";

/** XLM amount to 7 dp, with an optional fiat line that is always labelled as an estimate. */
export function Amount({ stroops, price, className }: { stroops: string; price?: PriceQuote; className?: string }) {
  return (
    <span className={className}>
      <span className="font-mono tabular-nums">{formatXlm(stroops)}</span>
      {price && (
        <span className="text-muted-foreground block text-xs">
          {formatFiatEstimate(stroops, price.price, price.currency)} <span>(estimate)</span>
        </span>
      )}
    </span>
  );
}
