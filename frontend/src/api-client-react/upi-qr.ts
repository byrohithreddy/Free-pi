import { useMutation } from "@tanstack/react-query";
import { customFetch } from "./custom-fetch.js";
import type {
  MerchantProfile,
  UpdateUpiQrRequest,
} from "./generated/api.schemas.js";

export const getUpdateUpiQrUrl = () => "/api/merchant/upi-qr";

export const updateUpiQr = (data: UpdateUpiQrRequest) =>
  customFetch<MerchantProfile>(getUpdateUpiQrUrl(), {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });

export function useUpdateUpiQr() {
  return useMutation({
    mutationFn: (data: UpdateUpiQrRequest) => updateUpiQr(data),
  });
}
