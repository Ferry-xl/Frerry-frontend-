import { StrKey } from "@stellar/stellar-base";
import { z } from "zod";

/** G… account address (ed25519 public key with valid checksum). */
export const isAccountAddress = (v: string) => StrKey.isValidEd25519PublicKey(v);
/** M… muxed account address. */
export const isMuxedAddress = (v: string) => StrKey.isValidMed25519PublicKey(v);
/** C… Soroban contract ID. */
export const isContractId = (v: string) => StrKey.isValidContract(v);
/** 64-char hex transaction hash. */
export const isTxHash = (v: string) => /^[0-9a-f]{64}$/i.test(v);

export const accountAddressSchema = z
  .string()
  .trim()
  .toUpperCase()
  .refine(isAccountAddress, "Enter a valid Stellar account address (starts with G, 56 characters).");

export const contractIdSchema = z.string().trim().toUpperCase().refine(isContractId, "Enter a valid contract ID (starts with C, 56 characters).");

/** Shorten for display: GABC…WXYZ. Always pair with a full value in title or copy. */
export function shorten(value: string, head = 4, tail = 4): string {
  return value.length <= head + tail + 1 ? value : `${value.slice(0, head)}…${value.slice(-tail)}`;
}
