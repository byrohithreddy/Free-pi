import { useMutation, useQuery } from "@tanstack/react-query";
import { customFetch } from "./custom-fetch.js";
import type {
  UpdateUpiRotationRequest,
  UpiRotationSettings,
} from "./generated/api.schemas.js";

export const getUpiRotationQueryKey = () => ["/api/merchant/rotation"] as const;

export const getUpiRotation = (signal?: AbortSignal) =>
  customFetch<UpiRotationSettings>("/api/merchant/rotation", {
    method: "GET",
    signal,
  });

export const updateUpiRotation = (data: UpdateUpiRotationRequest) =>
  customFetch<UpiRotationSettings>("/api/merchant/rotation", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });

export function useGetUpiRotation(enabled = true) {
  return useQuery({
    queryKey: getUpiRotationQueryKey(),
    queryFn: ({ signal }) => getUpiRotation(signal),
    enabled,
  });
}

export function useUpdateUpiRotation() {
  return useMutation({
    mutationFn: (data: UpdateUpiRotationRequest) => updateUpiRotation(data),
  });
}
