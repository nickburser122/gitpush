import React from "react";
import type Prism from "prismjs";
import { tokenize } from "../core/highlight";
function render(token: Prism.TokenStream, key = 0): React.ReactNode {
  if (typeof token === "string") return token;
  if (Array.isArray(token)) return token.map(render);
  const aliases =
    typeof token.alias === "string" ? [token.alias] : (token.alias ?? []);
  return React.createElement(
    "span",
    { key, className: ["token", token.type, ...aliases].join(" ") },
    render(token.content),
  );
}
export function highlight(path: string, line: string) {
  return render(tokenize(path, line));
}
