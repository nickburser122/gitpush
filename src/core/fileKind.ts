export function fileKind(path: string) {
  const name = path.split("/").pop()!.toLowerCase();
  const extension = name.includes(".") ? name.split(".").pop()! : "";
  return {
    extension,
    icon: extension,
    language: [
      "tsx",
      "jsx",
      "js",
      "ts",
      "json",
      "html",
      "css",
      "javascript",
      "typescript",
    ].includes(extension)
      ? extension
      : "plain",
    binary: /^(?:png|jpe?g|webp|gif|pdf|woff2?|zip|exe|mp[34])$/.test(
      extension,
    ),
  };
}
