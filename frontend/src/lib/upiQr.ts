import jsQR from "jsqr";

const UPI_ID_REGEX = /^[a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+$/;

export const PERSONAL_QR_DISCLAIMER =
  "This looks like a personal UPI QR code (missing a 4-digit merchant category code). " +
  "Please use your bank or PSP-issued merchant/business QR code so customer payments carry " +
  "your registered payee name and merchant category.";

export type ParsedUpiQr = {
  pa: string;
  pn: string | null;
  mc: string | null;
  am: string | null;
  cu: string;
  tr: string | null;
  tn: string | null;
  isMerchantQr: boolean;
};

export type ParseUpiQrResult =
  | { ok: true; data: ParsedUpiQr }
  | { ok: false; code: string; error: string };

function normalizePayeeName(raw: string): string {
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 99);
}

/**
 * Client-side preview mirror of backend/src/lib/upi.js.
 * The server always re-parses and makes the authoritative decision.
 */
export function parseUpiQrPayloadClient(raw: string): ParseUpiQrResult {
  if (!raw || !raw.trim()) {
    return {
      ok: false,
      code: "EMPTY_PAYLOAD",
      error: "Paste the text behind your QR code or upload a QR image.",
    };
  }

  const trimmed = raw.trim();

  if (/^https?:\/\//i.test(trimmed)) {
    return {
      ok: false,
      code: "NOT_UPI_QR",
      error: "That is a website link, not a UPI payment QR.",
    };
  }

  let queryString = "";
  if (/^upi:\/\/pay\?/i.test(trimmed)) {
    queryString = trimmed.slice(trimmed.indexOf("?") + 1);
  } else if (trimmed.includes("?")) {
    return {
      ok: false,
      code: "INVALID_PAYLOAD",
      error: "This does not look like a UPI QR payload. It should start with upi://pay?",
    };
  } else if (trimmed.includes("=")) {
    queryString = trimmed;
  } else {
    return {
      ok: false,
      code: "INVALID_PAYLOAD",
      error: "This does not look like a UPI QR payload. It should start with upi://pay?",
    };
  }

  if (!queryString.trim()) {
    return {
      ok: false,
      code: "INVALID_PAYLOAD",
      error: "This does not look like a UPI QR payload. It should start with upi://pay?",
    };
  }

  const params = new URLSearchParams(queryString);
  const rawPa = (params.get("pa") || "").trim();

  if (!rawPa) {
    return {
      ok: false,
      code: "MISSING_VPA",
      error: "The QR payload has no payee address (pa).",
    };
  }

  if (rawPa.length < 3 || rawPa.length > 100 || !UPI_ID_REGEX.test(rawPa)) {
    return {
      ok: false,
      code: "INVALID_VPA",
      error: `Invalid payee address (pa) in QR code: ${rawPa}`,
    };
  }

  const rawPn = params.get("pn");
  const pn = rawPn ? normalizePayeeName(rawPn) || null : null;

  const rawMc = (params.get("mc") || "").trim();
  const isMerchantQr = /^\d{4}$/.test(rawMc) && rawMc !== "0000";
  const mc = isMerchantQr ? rawMc : null;

  return {
    ok: true,
    data: {
      pa: rawPa,
      pn,
      mc,
      am: (params.get("am") || "").trim() || null,
      cu: (params.get("cu") || "INR").trim() || "INR",
      tr: (params.get("tr") || "").trim() || null,
      tn: (params.get("tn") || "").trim() || null,
      isMerchantQr,
    },
  };
}

/**
 * Decode a QR code image locally in the browser using a canvas and jsQR.
 * Nothing is uploaded to the server during decoding.
 */
export async function decodeQrImage(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Please select an image file (PNG, JPG, or WebP).");
  }

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    throw new Error("Could not initialize image decoder in this browser.");
  }

  let width = 0;
  let height = 0;
  let drawSource: CanvasImageSource | null = null;
  let cleanup: (() => void) | null = null;

  try {
    if (typeof createImageBitmap === "function") {
      const bitmap = await createImageBitmap(file);
      width = bitmap.width;
      height = bitmap.height;
      drawSource = bitmap;
      cleanup = () => bitmap.close();
    } else {
      const objectUrl = URL.createObjectURL(file);
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("Could not read that image file."));
        el.src = objectUrl;
      });
      width = img.naturalWidth || img.width;
      height = img.naturalHeight || img.height;
      drawSource = img;
      cleanup = () => URL.revokeObjectURL(objectUrl);
    }

    if (!width || !height || !drawSource) {
      throw new Error("The selected image appears to be empty.");
    }

    // Scale very large photos down so jsQR stays snappy without losing QR module clarity
    const maxDim = 1400;
    const scale = Math.max(width, height) > maxDim ? maxDim / Math.max(width, height) : 1;
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    ctx.drawImage(drawSource, 0, 0, canvas.width, canvas.height);

    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
      inversionAttempts: "attemptBoth",
    });

    if (!decoded || !decoded.data?.trim()) {
      throw new Error(
        "No readable QR code found in that image. Try a sharper screenshot or paste the upi://pay?... text directly."
      );
    }

    return decoded.data.trim();
  } finally {
    cleanup?.();
  }
}
