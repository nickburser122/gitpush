import { useEffect, useEffectEvent, useRef } from "react";
import { basicSetup } from "codemirror";
import { EditorView } from "@codemirror/view";
import { EditorState } from "@codemirror/state";
export default function CodeEditor({
  value,
  onChange,
}: {
  value: string;
  onChange: (s: string) => void;
}) {
  const host = useRef<HTMLDivElement>(null),
    initial = useRef(value),
    change = useEffectEvent(onChange);
  useEffect(() => {
    const editor = new EditorView({
      parent: host.current!,
      doc: initial.current,
      extensions: [
        basicSetup,
        EditorState.lineSeparator.of(
          initial.current.includes("\r\n") ? "\r\n" : "\n",
        ),
        EditorView.contentAttributes.of({ "aria-label": "File contents" }),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) change(update.state.sliceDoc());
        }),
      ],
    });
    if (!document.activeElement?.matches("input")) editor.focus();
    return () => editor.destroy();
  }, []);
  return <div ref={host} className="codehost" />;
}
