import Link from "next/link";
import type { WalletTag } from "@/lib/discoverTags";

export default function WalletCell({
  pubkey,
  tags = [],
}: {
  pubkey: string;
  tags?: WalletTag[];
}) {
  const short = `${pubkey.slice(0, 4)}…${pubkey.slice(-4)}`;
  return (
    <span className="wallet-cell">
      <Link href={`/trader/${pubkey}`} title={pubkey}>
        {short}
      </Link>
      {tags.map((t) => (
        <span
          key={t.label}
          className={`tag${t.kind ? ` tag-${t.kind}` : ""}`}
          title={t.title}
        >
          {t.label}
        </span>
      ))}
    </span>
  );
}
