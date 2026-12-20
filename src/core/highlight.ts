import Prism from "prismjs";
import "prismjs/components/prism-typescript";
import "prismjs/components/prism-jsx";
import "prismjs/components/prism-tsx";
import "prismjs/components/prism-json";
import { fileKind } from "./fileKind";
export function tokenize(path: string, line: string) {
  const language = fileKind(path).language;
  if (line.length > 1000 || language === "plain") return line;
  try {
    return Prism.tokenize(line, Prism.languages[language]);
  } catch {
    return line;
  }
}
