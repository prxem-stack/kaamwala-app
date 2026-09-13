import { useEffect, useState } from "react";
import { Platform } from "react-native";
import { Image, ImageProps } from "expo-image";
import { authHeaders, fileUrl } from "../api";

/** Authentication headers are sent only to this app's own uploaded-file endpoint. */
export function PrivateImage({ uri, ...props }: Omit<ImageProps, "source"> & { uri: string }) {
  const [blobUri, setBlobUri] = useState<string | null>(null);
  const ownFile = uri.startsWith("/api/files/");
  const resolved = fileUrl(uri);
  useEffect(() => {
    if (Platform.OS !== "web" || !ownFile) return;
    const abort = new AbortController();
    let objectUrl: string | null = null;
    setBlobUri(null);
    fetch(resolved, { headers: authHeaders(), signal: abort.signal })
      .then(response => { if (!response.ok) throw new Error("Image unavailable"); return response.blob(); })
      .then(blob => {
        if (abort.signal.aborted) return;
        objectUrl = URL.createObjectURL(blob);
        setBlobUri(objectUrl);
      }).catch(() => {});
    return () => { abort.abort(); if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [resolved, ownFile]);
  const source = ownFile && Platform.OS === "web"
    ? (blobUri ? { uri: blobUri } : null)
    : { uri: resolved, ...(ownFile ? { headers: authHeaders() } : {}) };
  return <Image {...props} source={source} cachePolicy={ownFile ? "none" : "memory-disk"} />;
}
