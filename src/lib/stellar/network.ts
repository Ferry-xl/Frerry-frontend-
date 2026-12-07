export type StellarNetwork = "public" | "testnet";

export const STELLAR_NETWORK: StellarNetwork = process.env.NEXT_PUBLIC_STELLAR_NETWORK === "public" ? "public" : "testnet";

export function stellarExpertTxUrl(hash: string, network: StellarNetwork = STELLAR_NETWORK) {
  return `https://stellar.expert/explorer/${network}/tx/${hash}`;
}

export function stellarExpertAccountUrl(address: string, network: StellarNetwork = STELLAR_NETWORK) {
  return `https://stellar.expert/explorer/${network}/account/${address}`;
}
