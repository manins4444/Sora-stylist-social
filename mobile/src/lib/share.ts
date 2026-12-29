export function downloadHeaders(tokenHeaders: Record<string, string>): Record<string, string> {
  const authorization = tokenHeaders.Authorization;
  return authorization ? { Authorization: authorization } : {};
}

export function shareSheetOptions(
  fileName: string,
  mimeType: string,
  dialogTitle = "Share to Instagram",
): { mimeType?: string; UTI?: string; dialogTitle: string } {
  const hasExtension = /\.[a-z0-9]+$/i.test(fileName);
  return {
    dialogTitle,
    // On iOS, passing mimeType or UTI when the file already has an extension can append a second suffix.
    ...(hasExtension
      ? {}
      : mimeType.startsWith("video/")
        ? { mimeType, UTI: "public.mpeg-4" }
        : { mimeType, UTI: "public.jpeg" }),
  };
}
