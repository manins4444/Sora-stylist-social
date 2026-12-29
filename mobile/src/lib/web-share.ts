export async function shareOnWeb(uri: string, fileName: string, mimeType: string, title: string): Promise<"handed_off" | "cancelled" | "downloaded"> {
  const response = await fetch(uri);
  const blob = await response.blob();
  const file = new File([blob], fileName, { type: mimeType });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title, text: title });
      return "handed_off";
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === "AbortError") return "cancelled";
    }
  }
  const link = document.createElement("a");
  link.href = uri;
  link.download = fileName;
  link.click();
  return "downloaded";
}
