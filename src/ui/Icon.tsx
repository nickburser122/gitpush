import { fileKind } from "../core/fileKind";
import { SiReact, SiTypescript, SiCss, SiMarkdown } from "react-icons/si";
import { File, Braces } from "lucide-react";
export function Icon({ path }: { path: string }) {
  const ext = fileKind(path).icon;
  return ext === "tsx" || ext === "jsx" ? (
    <SiReact color="#65d7fa" />
  ) : ext === "ts" ? (
    <SiTypescript color="#539cf6" size={14} />
  ) : ext === "css" ? (
    <SiCss color="#ae8bfc" size={14} />
  ) : ext === "md" ? (
    <SiMarkdown color="#8bbef9" size={18} />
  ) : ext === "json" ? (
    <Braces color="#f3c765" />
  ) : (
    <File />
  );
}
